import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pruneOldThreads } from "../src/prune.ts";

describe("pruneOldThreads", () => {
	it("removes only old thread directories", () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pi-prune-"));
		const threads = join(dataDir, "threads");
		mkdirSync(join(threads, "old"), { recursive: true });
		mkdirSync(join(threads, "new"), { recursive: true });
		writeFileSync(join(dataDir, "AGENT.md"), "keep");
		const now = Date.now();
		utimesSync(join(threads, "old"), now / 1000 - 20 * 86_400, now / 1000 - 20 * 86_400);
		utimesSync(join(threads, "new"), now / 1000, now / 1000);
		const result = pruneOldThreads(dataDir, 14, now);
		expect(result.removed).toEqual(["old"]);
		expect(result.kept).toBe(1);
	});

	it("rejects non-positive maxAgeDays", () => {
		expect(() => pruneOldThreads("/tmp", 0)).toThrow(/positive/);
	});
});
