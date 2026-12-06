/**
 * Desk mode: named agent, AGENT.md + smart MEMORY, peer tools.
 * Same package for every host; identity and peer come from the environment.
 */
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { DEFAULT_SYSTEM_NOTE, type ThreadInfo } from "./agent.ts";
import { createSlackBot, type Command, type SlackBotHandle, type SlackBotHooks, type SlackBotOptions } from "./bot.ts";
import { memorySearchTools, smartInsert } from "./memory.ts";
import { createPeerAskGuard, peerTools } from "./peer.ts";
import { pruneOldThreads } from "./prune.ts";
import type { SlackApi } from "./slack.ts";

export interface DeskOptions {
	appToken: string;
	botToken: string;
	allowedUsers: string[];
	dataDir: string;
	/** Display / prompt identity for this desk instance. */
	agentName: string;
	/** Slack user id of an optional peer desk bot. */
	peerBotUserId?: string;
	/** Extra system note after the desk contract. */
	systemNote?: string;
	/** Extra tools on top of memory + peer tools. */
	customTools?: (thread: ThreadInfo) => ToolDefinition[] | Promise<ToolDefinition[]>;
	commands?: Record<string, Command>;
	hooks?: SlackBotHooks;
	secretNames?: string[];
	notifyOnStart?: boolean;
	/** Prune thread workspaces older than this many days at startup. 0 disables. Default 14. */
	pruneThreadDays?: number;
}

export const DESK_SYSTEM_NOTE = [
	DEFAULT_SYSTEM_NOTE,
	"You are a desk ops agent: diagnose, fix, and report. Your shell is the OS user of this service: act on everything that user can access. Do not invent access you do not have.",
	"Shared knowledge: AGENT.md (role and scope) and MEMORY (durable notes). Only a small relevant MEMORY slice is injected each turn; use memory_search / memory_update when needed. Never paste secrets into Slack or MEMORY.",
	"When another desk bot is in the same thread, use thread_read to see its replies and ask_peer to mention it with a complete question. Do not loop ask_peer.",
].join("\n");

/** Build createSlackBot options for a desk agent. */
export function deskBotOptions(options: DeskOptions): SlackBotOptions {
	const agentName = options.agentName.trim();
	if (!agentName) throw new Error("agentName is required");
	const peerBotUserId = options.peerBotUserId?.trim() || undefined;
	const pruneDays = options.pruneThreadDays ?? 14;
	const guard = createPeerAskGuard();
	const runtime: { api?: SlackApi; botUserId: string } = { botUserId: "" };
	const userTools = options.customTools;
	const userHooks = options.hooks;

	return {
		appToken: options.appToken,
		botToken: options.botToken,
		allowedUsers: options.allowedUsers,
		dataDir: options.dataDir,
		secretNames: options.secretNames,
		notifyOnStart: options.notifyOnStart,
		peerBotUserIds: peerBotUserId ? [peerBotUserId] : [],
		commands: options.commands,
		systemNote: [DESK_SYSTEM_NOTE, `You are ${agentName}.`, options.systemNote?.trim()].filter(Boolean).join("\n"),
		customTools: async (thread) => {
			const tools: ToolDefinition[] = [...memorySearchTools(options.dataDir)];
			if (runtime.api && runtime.botUserId) {
				tools.push(
					...peerTools({
						api: runtime.api,
						channel: thread.channel,
						threadTs: thread.threadTs,
						threadKey: thread.key,
						botUserId: runtime.botUserId,
						peerBotUserId,
						guard,
					}),
				);
			}
			if (userTools) tools.push(...(await userTools(thread)));
			return tools;
		},
		hooks: {
			beforeRun: async (ctx) => {
				const injected = smartInsert({ dataDir: options.dataDir, agentName, query: ctx.text });
				const withMemory = injected ? `${injected}\n\n---\n\n${ctx.text}` : ctx.text;
				const replaced = await userHooks?.beforeRun?.({ ...ctx, text: withMemory });
				return typeof replaced === "string" ? replaced : withMemory;
			},
			afterRun: userHooks?.afterRun,
			onStart: async (info) => {
				runtime.api = info.api;
				runtime.botUserId = info.botUserId;
				if (pruneDays > 0) {
					const result = pruneOldThreads(options.dataDir, pruneDays);
					if (result.removed.length) {
						console.log(`[pi-mom-desk] pruned ${result.removed.length} old thread workspace(s), kept ${result.kept}`);
					}
				}
				await userHooks?.onStart?.(info);
			},
		},
	};
}

/** Start a desk bot (one binary, identity from options / env). */
export function createDeskBot(options: DeskOptions): SlackBotHandle {
	return createSlackBot(deskBotOptions(options));
}
