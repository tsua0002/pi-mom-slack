import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
	chunkMarkdown,
	loadMemoryChunks,
	MAX_MEMORY_INSERT_CHARS,
	packChunks,
	rankChunks,
	readAgentMd,
	smartInsert,
	tokenize,
	updateMemory,
} from "../src/memory.ts";

describe("memory chunking and retrieval", () => {
	it("splits MEMORY.md on ## headings", () => {
		const chunks = chunkMarkdown("MEMORY.md", "# Root\n\n## VPN\nuse wireguard\n\n## DNS\n1.1.1.1\n");
		expect(chunks.map((c) => c.title)).toEqual(["VPN", "DNS"]);
		expect(chunks[0]?.text).toContain("wireguard");
	});

	it("ranks by lexical overlap and packs under a hard cap", () => {
		const chunks = [
			{ id: "a", title: "VPN", text: "wireguard endpoint on central", source: "a" },
			{ id: "b", title: "Cooking", text: "pasta recipe unrelated", source: "b" },
			{ id: "c", title: "Workers", text: "worker pool and wireguard mesh", source: "c" },
		];
		const ranked = rankChunks("wireguard on workers", chunks, 5);
		expect(ranked.map((c) => c.id)).toEqual(["c", "a"]);
		const packed = packChunks(
			[{ id: "x", title: "Big", text: "y".repeat(10_000), source: "x" }],
			100,
		);
		expect(packed[0]?.text.length).toBeLessThan(200);
		expect(packed[0]?.text).toContain("truncated");
	});

	it("smart_insert stays under the memory cap and skips irrelevant notes", () => {
		const dir = mkdtempSync(join(tmpdir(), "pi-mem-"));
		writeFileSync(join(dir, "AGENT.md"), "Manages the workers fleet.");
		mkdirSync(join(dir, "memory"));
		writeFileSync(join(dir, "memory", "2026-01-01.md"), "## Kubernetes\nkubectl context workers\n\n## Cake\nchocolate recipe\n");
		writeFileSync(join(dir, "MEMORY.md"), "## Unrelated\nlorem ipsum dolor\n");
		const text = smartInsert({ dataDir: dir, agentName: "desk-beta", query: "kubectl pod crash on workers" });
		expect(text).toContain("desk-beta");
		expect(text).toContain("AGENT.md");
		expect(text).toContain("Kubernetes");
		expect(text).not.toContain("chocolate");
		expect(text.length).toBeLessThan(MAX_MEMORY_INSERT_CHARS + 12_000);
	});

	it("updateMemory appends a dated note and loadMemoryChunks finds it", () => {
		const dir = mkdtempSync(join(tmpdir(), "pi-mem-"));
		const rel = updateMemory(dir, "Grafana is at https://example.invalid", "Observability");
		expect(rel).toMatch(/^memory\/\d{4}-\d{2}-\d{2}\.md$/);
		const chunks = loadMemoryChunks(dir);
		expect(chunks.some((c) => c.text.includes("Grafana"))).toBe(true);
		expect(readAgentMd(dir)).toBe("");
	});

	it("tokenize drops stopwords", () => {
		expect(tokenize("the VPN on the workers")).toEqual(["vpn", "workers"]);
	});
});
