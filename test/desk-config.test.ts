import { describe, expect, it } from "vitest";
import { deskConfigFromEnv } from "../src/desk-config.ts";

const base = {
	SLACK_APP_TOKEN: "xapp-1",
	SLACK_BOT_TOKEN: "xoxb-1",
	PI_SLACK_ALLOWED_USERS: "U1",
	PI_SLACK_DATA_DIR: "/tmp/desk",
};

describe("deskConfigFromEnv", () => {
	it("requires agent name and accepts peer + prune", () => {
		expect(() => deskConfigFromEnv(base)).toThrow("PI_SLACK_AGENT_NAME");
		const c = deskConfigFromEnv({
			...base,
			PI_SLACK_AGENT_NAME: "desk-alpha",
			PI_SLACK_PEER_BOT_USER_ID: "UPEER1",
			PI_SLACK_PRUNE_THREAD_DAYS: "7",
		});
		expect(c.agentName).toBe("desk-alpha");
		expect(c.peerBotUserId).toBe("UPEER1");
		expect(c.pruneThreadDays).toBe(7);
	});

	it("defaults prune to 14 and allows 0", () => {
		expect(deskConfigFromEnv({ ...base, PI_SLACK_AGENT_NAME: "desk-beta" }).pruneThreadDays).toBe(14);
		expect(deskConfigFromEnv({ ...base, PI_SLACK_AGENT_NAME: "desk-beta", PI_SLACK_PRUNE_THREAD_DAYS: "0" }).pruneThreadDays).toBe(0);
	});
});
