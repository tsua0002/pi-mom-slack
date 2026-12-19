import { describe, expect, it, vi } from "vitest";
import {
	createPeerAskGuard,
	fetchThreadReplies,
	formatThreadMessages,
	MAX_PEER_ASKS,
	peerTools,
} from "../src/peer.ts";
import type { SlackApi } from "../src/slack.ts";

describe("peer ask guard", () => {
	it("allows up to MAX_PEER_ASKS then blocks", () => {
		const g = createPeerAskGuard(MAX_PEER_ASKS, 60_000);
		for (let i = 0; i < MAX_PEER_ASKS; i++) {
			expect(g.allow("t1")).toBe(true);
			g.record("t1");
		}
		expect(g.allow("t1")).toBe(false);
		expect(g.allow("t2")).toBe(true);
	});
});

describe("thread formatting", () => {
	it("formats human and bot lines", () => {
		expect(formatThreadMessages([
			{ ts: "1.0", user: "U1", text: "hi", bot: false },
			{ ts: "1.1", user: "UPEER", text: "pong", bot: true },
		])).toBe("[1.0] U1: hi\n[1.1] bot:UPEER: pong");
	});
});

describe("fetchThreadReplies", () => {
	it("maps Slack replies including bots", async () => {
		const api = {
			web: {
				conversations: {
					replies: vi.fn().mockResolvedValue({
						messages: [
							{ ts: "1.0", user: "U1", text: "q" },
							{ ts: "1.1", user: "UPEER", bot_id: "B1", text: "a" },
						],
					}),
				},
			},
		} as unknown as SlackApi;
		const msgs = await fetchThreadReplies(api, "C1", "1.0", { limit: 10 });
		expect(msgs).toEqual([
			{ ts: "1.0", user: "U1", text: "q", bot: false },
			{ ts: "1.1", user: "UPEER", text: "a", bot: true },
		]);
	});
});

describe("ask_peer tool", () => {
	it("posts a mention and returns the peer reply", async () => {
		let calls = 0;
		const post = vi.fn().mockResolvedValue("9.9");
		const api = {
			post,
			web: {
				conversations: {
					replies: vi.fn().mockImplementation(async () => {
						calls += 1;
						if (calls === 1) return { messages: [{ ts: "1.0", user: "U1", text: "start" }] };
						return {
							messages: [
								{ ts: "1.0", user: "U1", text: "start" },
								{ ts: "1.2", user: "UME", bot_id: "BME", text: "<@UPEER> need X" },
								{ ts: "1.3", user: "UPEER", bot_id: "BPEER", text: "here is X" },
							],
						};
					}),
				},
			},
		} as unknown as SlackApi;

		const tools = peerTools({
			api,
			channel: "C1",
			threadTs: "1.0",
			threadKey: "C1-1_0",
			botUserId: "UME",
			peerBotUserId: "UPEER",
			guard: createPeerAskGuard(),
			sleep: async () => {},
			now: (() => {
				let t = 0;
				return () => {
					t += 3_000;
					return t;
				};
			})(),
		});
		const ask = tools.find((t) => t.name === "ask_peer")!;
		const result = await ask.execute("1", { question: "need X" }, undefined, undefined, undefined as never);
		expect(post).toHaveBeenCalledWith("C1", "1.0", "<@UPEER> need X");
		expect(result.content[0]).toMatchObject({ type: "text" });
		expect(String((result.content[0] as { text: string }).text)).toContain("here is X");
	});

	it("refuses when no peer is configured", async () => {
		const tools = peerTools({
			api: { post: vi.fn(), web: { conversations: { replies: vi.fn() } } } as unknown as SlackApi,
			channel: "C1",
			threadTs: "1.0",
			threadKey: "k",
			botUserId: "UME",
			guard: createPeerAskGuard(),
		});
		const ask = tools.find((t) => t.name === "ask_peer")!;
		const result = await ask.execute("1", { question: "x" }, undefined, undefined, undefined as never);
		expect(String((result.content[0] as { text: string }).text)).toContain("No peer bot configured");
	});
});
