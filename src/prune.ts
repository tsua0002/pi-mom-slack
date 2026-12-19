/**
 * Delete inactive thread workspaces under dataDir/threads to avoid unbounded disk growth.
 */
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

export interface PruneResult {
	removed: string[];
	kept: number;
}

/**
 * Remove `dataDir/threads/<key>` directories whose mtime is older than `maxAgeDays`.
 * Never touches AGENT.md, MEMORY, or other top-level data.
 */
export function pruneOldThreads(dataDir: string, maxAgeDays: number, now = Date.now()): PruneResult {
	if (!Number.isFinite(maxAgeDays) || maxAgeDays <= 0) throw new Error("maxAgeDays must be a positive number");
	const root = join(dataDir, "threads");
	if (!existsSync(root)) return { removed: [], kept: 0 };
	const cutoff = now - maxAgeDays * 86_400_000;
	const removed: string[] = [];
	let kept = 0;
	for (const name of readdirSync(root)) {
		const path = join(root, name);
		let st;
		try {
			st = statSync(path);
		} catch {
			continue;
		}
		if (!st.isDirectory()) {
			kept += 1;
			continue;
		}
		if (st.mtimeMs < cutoff) {
			rmSync(path, { recursive: true, force: true });
			removed.push(name);
		} else {
			kept += 1;
		}
	}
	return { removed, kept };
}
