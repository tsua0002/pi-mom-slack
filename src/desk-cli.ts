#!/usr/bin/env node
/**
 * npx pi-mom-desk — same package as pi-mom-slack, desk mode (AGENT.md + MEMORY + peer).
 */
import { resolve } from "node:path";
import { recordCrash } from "./bot.ts";
import { loadEnvFile } from "./config.ts";
import { createDeskBot } from "./desk.ts";
import { deskConfigFromEnv } from "./desk-config.ts";
import { PI_VERSION, VERSION } from "./version.ts";

const HELP = `pi-mom-desk ${VERSION} (pi ${PI_VERSION})

Desk mode of pi-mom-slack: one session per Slack thread, shared AGENT.md + MEMORY,
named identity, optional peer bot in the same thread.

Usage: npx pi-mom-desk

Environment (or a .env file):
  SLACK_APP_TOKEN              app-level token, xapp-…
  SLACK_BOT_TOKEN              bot token, xoxb-…
  PI_SLACK_ALLOWED_USERS       Slack member IDs, or *
  PI_SLACK_AGENT_NAME          desk identity string
  PI_SLACK_PEER_BOT_USER_ID    Slack user id of the peer desk bot (U…), optional
  PI_SLACK_DATA_DIR            data root (AGENT.md, memory/, threads/)
  PI_SLACK_PRUNE_THREAD_DAYS   prune inactive threads older than N days (default 14, 0=off)
  PI_SLACK_ENV_FILE            env file (default ./.env)

Put AGENT.md under PI_SLACK_DATA_DIR. MEMORY notes go in memory/ via memory_update.

Setup: https://github.com/tsua0002/pi-mom-slack#desk-mode`;

const arg = process.argv[2];
if (arg === "--help" || arg === "-h") {
	console.log(HELP);
	process.exit(0);
}
if (arg === "--version" || arg === "-v") {
	console.log(VERSION);
	process.exit(0);
}

const secretNames = loadEnvFile(resolve(process.env.PI_SLACK_ENV_FILE ?? ".env"));
let config: ReturnType<typeof deskConfigFromEnv>;
try {
	config = deskConfigFromEnv(process.env, secretNames);
} catch (e) {
	console.error(`pi-mom-desk: configuration incomplete\n${e instanceof Error ? e.message : e}\n\nRun \`npx pi-mom-desk --help\``);
	process.exit(1);
}

const bot = createDeskBot({
	appToken: config.appToken,
	botToken: config.botToken,
	allowedUsers: config.allowedUsers,
	dataDir: config.dataDir,
	secretNames: config.secretNames,
	agentName: config.agentName,
	peerBotUserId: config.peerBotUserId,
	pruneThreadDays: config.pruneThreadDays,
});

const crash = (kind: string) => (err: unknown) => {
	console.error(`[pi-mom-desk] ${kind}: ${err instanceof Error ? err.message : err}`);
	if (process.env.PI_SLACK_DEBUG) console.error(err);
	recordCrash(config.dataDir, err);
	process.exit(1);
};
process.on("uncaughtException", crash("uncaughtException"));
process.on("unhandledRejection", crash("unhandledRejection"));
for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.on(signal, () => {
		console.log(`[pi-mom-desk] ${signal}, stopping…`);
		void bot.stop(signal).finally(() => process.exit(0));
	});
}

await bot.start().catch(crash("Slack connection failed"));
console.log(`[pi-mom-desk] ${config.agentName} ready · data ${config.dataDir}`);
