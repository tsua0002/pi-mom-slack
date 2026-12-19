/**
 * Cross-agent helpers: read a Slack thread (including other bots) and ask a peer bot in the same thread.
 */
import { defineTool } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import type { SlackApi } from "./slack.ts";

/** Max ask_peer calls per thread within the window. */
export const MAX_PEER_ASKS = 3;
/** Sliding window for the anti-loop guard (ms). */
export const PEER_ASK_WINDOW_MS = 15 * 60_000;
/** Default wait when ask_peer waits for a reply. */
export const DEFAULT_PEER_WAIT_MS = 120_000;
/** Poll interval while waiting for a peer reply. */
export const PEER_POLL_MS = 2_500;
/** Max messages returned by thread_read. */
export const MAX_THREAD_MESSAGES = 50;

export interface ThreadMessage {
	ts: string;
	user: string;
	text: string;
	bot: boolean;
}

export interface PeerAskGuard {
	/** Returns false when the thread has hit the ask_peer limit. */
	allow(threadKey: string): boolean;
	/** Record a successful ask_peer post. */
	record(threadKey: string): void;
}

/** In-memory anti-loop guard for ask_peer. */
export function createPeerAskGuard(maxAsks = MAX_PEER_ASKS, windowMs = PEER_ASK_WINDOW_MS): PeerAskGuard {
	const hits = new Map<string, number[]>();
	const prune = (key: string, now: number) => {
		const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
		hits.set(key, list);
		return list;
	};
	return {
		allow(threadKey) {
			return prune(threadKey, Date.now()).length < maxAsks;
		},
		record(threadKey) {
			const now = Date.now();
			const list = prune(threadKey, now);
			list.push(now);
			hits.set(threadKey, list);
		},
	};
}

export async function fetchThreadReplies(
	api: SlackApi,
	channel: string,
	threadTs: string,
	opts: { limit?: number; oldest?: string } = {},
): Promise<ThreadMessage[]> {
	const limit = Math.min(Math.max(opts.limit ?? 30, 1), MAX_THREAD_MESSAGES);
	const messages: ThreadMessage[] = [];
	let cursor: string | undefined;
	do {
		const r = await api.web.conversations.replies({
			channel,
			ts: threadTs,
			limit,
			cursor,
			oldest: opts.oldest,
			inclusive: true,
		});
		for (const m of r.messages ?? []) {
			const raw = m as { text?: string; user?: string; bot_id?: string; ts?: string; subtype?: string };
			const text = typeof raw.text === "string" ? raw.text : "";
			const user = typeof raw.user === "string" ? raw.user : typeof raw.bot_id === "string" ? raw.bot_id : "?";
			messages.push({
				ts: String(raw.ts ?? ""),
				user,
				text,
				bot: Boolean(raw.bot_id) || raw.subtype === "bot_message",
			});
		}
		cursor = r.response_metadata?.next_cursor || undefined;
		if (messages.length >= limit) break;
	} while (cursor);
	return messages.slice(-limit);
}

export function formatThreadMessages(messages: ThreadMessage[]): string {
	if (!messages.length) return "No messages in this thread.";
	return messages
		.map((m) => {
			const who = m.bot ? `bot:${m.user}` : m.user;
			return `[${m.ts}] ${who}: ${m.text || "(empty)"}`;
		})
		.join("\n");
}

export function peerTools(options: {
	api: SlackApi;
	channel: string;
	threadTs: string;
	threadKey: string;
	botUserId: string;
	peerBotUserId?: string;
	guard: PeerAskGuard;
	waitMs?: number;
	sleep?: (ms: number) => Promise<void>;
	now?: () => number;
}) {
	const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
	const now = options.now ?? Date.now;
	const waitMs = options.waitMs ?? DEFAULT_PEER_WAIT_MS;

	return [
		defineTool({
			name: "thread_read",
			label: "Read Slack thread",
			description:
				"Read recent messages in this Slack thread, including other bots. Use after a peer replies, or to catch up without asking the human to paste.",
			promptSnippet: "thread_read: read this Slack thread including peer bots",
			parameters: Type.Object({
				limit: Type.Optional(Type.Number({ description: `Max messages (1-${MAX_THREAD_MESSAGES})` })),
				oldest: Type.Optional(Type.String({ description: "Only messages at or after this Slack ts" })),
			}),
			execute: async (_id, { limit, oldest }) => {
				const messages = await fetchThreadReplies(options.api, options.channel, options.threadTs, { limit, oldest });
				return { content: [{ type: "text", text: formatThreadMessages(messages) }], details: { count: messages.length } };
			},
		}),
		defineTool({
			name: "ask_peer",
			label: "Ask peer bot",
			description:
				"Mention the peer desk bot in this thread with a clear question, then wait briefly for its reply. Use when you need information or action only the peer can do. Do not loop: ask once with a complete question.",
			promptSnippet: "ask_peer: mention the peer bot in this thread and wait for its reply",
			parameters: Type.Object({
				question: Type.String({ description: "Question for the peer, complete and self-contained" }),
				wait_seconds: Type.Optional(Type.Number({ description: "Seconds to wait for a reply (default 120, max 300)" })),
			}),
			execute: async (_id, { question, wait_seconds }) => {
				const empty = { ok: false, limited: false, count: 0, timeout: false };
				const peer = options.peerBotUserId?.trim();
				if (!peer) {
					return {
						content: [{ type: "text", text: "No peer bot configured (PI_SLACK_PEER_BOT_USER_ID)." }],
						details: empty,
					};
				}
				const q = question.trim();
				if (!q) throw new Error("question is empty");
				if (!options.guard.allow(options.threadKey)) {
					return {
						content: [{ type: "text", text: `ask_peer limit reached (${MAX_PEER_ASKS} per ${Math.round(PEER_ASK_WINDOW_MS / 60_000)} min). Read the thread or wait.` }],
						details: { ...empty, limited: true },
					};
				}
				const before = await fetchThreadReplies(options.api, options.channel, options.threadTs, { limit: 5 });
				const afterTs = before.at(-1)?.ts ?? options.threadTs;
				await options.api.post(options.channel, options.threadTs, `<@${peer}> ${q}`);
				options.guard.record(options.threadKey);

				const budget = Math.min(Math.max((wait_seconds ?? waitMs / 1000) * 1000, 5_000), 300_000);
				const deadline = now() + budget;
				while (now() < deadline) {
					await sleep(PEER_POLL_MS);
					const all = await fetchThreadReplies(options.api, options.channel, options.threadTs, {
						limit: MAX_THREAD_MESSAGES,
						oldest: afterTs,
					});
					// Peer's chat.postMessage shows up with user = peer bot user id.
					const chosen = all.filter((m) => m.ts > afterTs && m.user === peer && m.user !== options.botUserId);
					if (chosen.length) {
						return {
							content: [{ type: "text", text: `Peer replied:\n${formatThreadMessages(chosen)}` }],
							details: { ok: true, limited: false, count: chosen.length, timeout: false },
						};
					}
				}
				return {
					content: [{
						type: "text",
						text: "No peer reply within the wait window. Use thread_read later, or ask the human to mention the peer again.",
					}],
					details: { ...empty, timeout: true },
				};
			},
		}),
	];
}
