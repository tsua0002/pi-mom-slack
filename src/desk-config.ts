/**
 * Desk CLI configuration on top of the base Slack env.
 */
import { resolve } from "node:path";
import { type CliConfig, configFromEnv } from "./config.ts";

export interface DeskCliConfig extends CliConfig {
	agentName: string;
	peerBotUserId?: string;
	pruneThreadDays: number;
}

/** Reads desk identity and peer from the environment. */
export function deskConfigFromEnv(env: NodeJS.ProcessEnv = process.env, secretNames: string[] = []): DeskCliConfig {
	const base = configFromEnv(env, secretNames);
	const agentName = env.PI_SLACK_AGENT_NAME?.trim() ?? "";
	if (!agentName) throw new Error("PI_SLACK_AGENT_NAME is required (desk identity string)");
	if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(agentName)) {
		throw new Error("PI_SLACK_AGENT_NAME must start with a letter or digit and contain only letters, digits, underscores or hyphens");
	}
	const peerBotUserId = env.PI_SLACK_PEER_BOT_USER_ID?.trim() || undefined;
	if (peerBotUserId && !/^U[A-Z0-9]+$/i.test(peerBotUserId)) {
		throw new Error("PI_SLACK_PEER_BOT_USER_ID must be a Slack user id (U…)");
	}
	const rawPrune = env.PI_SLACK_PRUNE_THREAD_DAYS?.trim();
	const pruneThreadDays = rawPrune === undefined || rawPrune === "" ? 14 : Number(rawPrune);
	if (!Number.isFinite(pruneThreadDays) || pruneThreadDays < 0) {
		throw new Error("PI_SLACK_PRUNE_THREAD_DAYS must be a number >= 0 (0 disables prune)");
	}
	return {
		...base,
		dataDir: resolve(base.dataDir),
		agentName,
		peerBotUserId,
		pruneThreadDays,
	};
}
