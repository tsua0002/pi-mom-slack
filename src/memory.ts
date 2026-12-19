/**
 * Shared agent memory: AGENT.md + a light MEMORY store with lexical smart_insert.
 * Never dumps the whole store into the prompt; only top-k chunks under a hard size cap.
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineTool } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

/** Soft cap for AGENT.md injected into a run (~2k tokens). */
export const MAX_AGENT_CHARS = 8_000;
/** Hard cap for MEMORY chunks injected into a run (~1.5k tokens). */
export const MAX_MEMORY_INSERT_CHARS = 6_000;
/** Max chunks returned by smart_insert. */
export const SMART_INSERT_TOP_K = 5;
/** Max chunks returned by memory_search. */
export const SEARCH_TOP_K = 8;
/** Max characters per memory note written by memory_update. */
export const MAX_NOTE_CHARS = 2_000;

export interface MemoryChunk {
	id: string;
	title: string;
	text: string;
	source: string;
}

export interface SmartInsertOptions {
	dataDir: string;
	agentName?: string;
	/** User / thread text used to retrieve MEMORY chunks. */
	query: string;
	maxAgentChars?: number;
	maxMemoryChars?: number;
	topK?: number;
}

export function agentMdPath(dataDir: string): string {
	return join(dataDir, "AGENT.md");
}

export function memoryDir(dataDir: string): string {
	return join(dataDir, "memory");
}

export function memoryMdPath(dataDir: string): string {
	return join(dataDir, "MEMORY.md");
}

/** Split markdown into chunks on ## headings (or the whole file if none). */
export function chunkMarkdown(source: string, text: string): MemoryChunk[] {
	const trimmed = text.replace(/\r\n/g, "\n").trim();
	if (!trimmed) return [];
	let parts = trimmed.split(/(?=^## )/m).map((p) => p.trim()).filter(Boolean);
	// Drop a leading H1-only preamble when real ## sections follow.
	if (parts.length > 1 && !parts[0]!.startsWith("## ")) {
		const body = parts[0]!.replace(/^#\s[^\n]*\n?/, "").trim();
		if (!body) parts = parts.slice(1);
	}
	return parts.map((part, i) => {
		const first = part.split("\n")[0] ?? "";
		const title = first.startsWith("## ") ? first.slice(3).trim() : (parts.length === 1 ? source : `section-${i + 1}`);
		const id = `${source}#${slug(title) || String(i + 1)}`;
		return { id, title, text: part, source };
	});
}

function slug(s: string): string {
	return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

/** Load all MEMORY chunks from MEMORY.md and memory/*.md. */
export function loadMemoryChunks(dataDir: string): MemoryChunk[] {
	const out: MemoryChunk[] = [];
	const monolith = memoryMdPath(dataDir);
	if (existsSync(monolith)) {
		out.push(...chunkMarkdown("MEMORY.md", readFileSync(monolith, "utf8")));
	}
	const dir = memoryDir(dataDir);
	if (existsSync(dir)) {
		for (const name of readdirSync(dir).filter((n) => n.endsWith(".md")).sort()) {
			out.push(...chunkMarkdown(`memory/${name}`, readFileSync(join(dir, name), "utf8")));
		}
	}
	return out;
}

/** Read AGENT.md, truncated to maxChars. */
export function readAgentMd(dataDir: string, maxChars = MAX_AGENT_CHARS): string {
	const path = agentMdPath(dataDir);
	if (!existsSync(path)) return "";
	const text = readFileSync(path, "utf8").trim();
	if (text.length <= maxChars) return text;
	return `${text.slice(0, maxChars)}\n\n…[AGENT.md truncated]`;
}

const STOP = new Set([
	"a", "an", "the", "and", "or", "to", "of", "in", "on", "for", "is", "are", "was", "were", "be", "with", "at", "by",
	"it", "this", "that", "from", "as", "if", "not", "but", "so", "do", "does", "did", "have", "has", "had", "will",
	"can", "could", "would", "should", "i", "you", "we", "they", "he", "she", "my", "your", "our", "me", "us",
	"le", "la", "les", "un", "une", "des", "du", "de", "et", "ou", "pour", "dans", "sur", "avec", "pas", "qui", "que",
	"est", "sont", "une", "ce", "cette", "ces", "il", "elle", "nous", "vous", "je", "tu", "mon", "ton", "son",
]);

/** Lowercase alphanumeric tokens, stopwords removed. */
export function tokenize(text: string): string[] {
	return text
		.toLowerCase()
		.split(/[^a-z0-9àâäéèêëïîôùûüç_+.-]+/i)
		.map((t) => t.trim())
		.filter((t) => t.length >= 2 && !STOP.has(t));
}

/** Lexical overlap score: sum of query-term hits (with light title boost). */
export function scoreChunk(queryTokens: string[], chunk: MemoryChunk): number {
	if (!queryTokens.length) return 0;
	const titleToks = new Set(tokenize(chunk.title));
	const bodyToks = tokenize(chunk.text);
	const bodyCount = new Map<string, number>();
	for (const t of bodyToks) bodyCount.set(t, (bodyCount.get(t) ?? 0) + 1);
	let score = 0;
	for (const t of queryTokens) {
		if (titleToks.has(t)) score += 3;
		const n = bodyCount.get(t) ?? 0;
		if (n) score += Math.min(2, 1 + Math.log2(n));
	}
	return score;
}

export function rankChunks(query: string, chunks: MemoryChunk[], topK: number): MemoryChunk[] {
	const q = tokenize(query);
	if (!q.length || !chunks.length) return [];
	return chunks
		.map((chunk) => ({ chunk, score: scoreChunk(q, chunk) }))
		.filter((x) => x.score > 0)
		.sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id))
		.slice(0, topK)
		.map((x) => x.chunk);
}

/** Pack chunks under a character budget, preserving rank order. */
export function packChunks(chunks: MemoryChunk[], maxChars: number): MemoryChunk[] {
	const out: MemoryChunk[] = [];
	let used = 0;
	for (const chunk of chunks) {
		const cost = chunk.text.length + 24;
		if (out.length && used + cost > maxChars) break;
		if (!out.length && cost > maxChars) {
			out.push({ ...chunk, text: `${chunk.text.slice(0, Math.max(0, maxChars - 40))}\n…[truncated]` });
			break;
		}
		out.push(chunk);
		used += cost;
	}
	return out;
}

/**
 * Build the shared context block for a run: identity + AGENT.md (bounded) + relevant MEMORY only.
 */
export function smartInsert(options: SmartInsertOptions): string {
	const {
		dataDir,
		agentName,
		query,
		maxAgentChars = MAX_AGENT_CHARS,
		maxMemoryChars = MAX_MEMORY_INSERT_CHARS,
		topK = SMART_INSERT_TOP_K,
	} = options;
	const parts: string[] = [];
	if (agentName?.trim()) parts.push(`You are ${agentName.trim()}.`);
	const agent = readAgentMd(dataDir, maxAgentChars);
	if (agent) parts.push(`AGENT.md:\n${agent}`);
	const ranked = rankChunks(query, loadMemoryChunks(dataDir), topK);
	const packed = packChunks(ranked, maxMemoryChars);
	if (packed.length) {
		parts.push(
			`Relevant memory (smart_insert, ${packed.length} chunk(s); use memory_search if you need more):\n`
				+ packed.map((c) => `### ${c.title}\n${c.text}`).join("\n\n"),
		);
	}
	return parts.join("\n\n");
}

/** Append a short dated note under memory/. Returns the file path relative to dataDir. */
export function updateMemory(dataDir: string, note: string, title?: string): string {
	const text = note.trim();
	if (!text) throw new Error("note is empty");
	if (text.length > MAX_NOTE_CHARS) throw new Error(`note too long (max ${MAX_NOTE_CHARS} chars)`);
	const dir = memoryDir(dataDir);
	mkdirSync(dir, { recursive: true });
	const day = new Date().toISOString().slice(0, 10);
	const heading = (title?.trim() || "note").slice(0, 80);
	const file = join(dir, `${day}.md`);
	const block = `\n## ${heading}\n${text}\n`;
	if (existsSync(file)) appendFileSync(file, block);
	else writeFileSync(file, `# Memory ${day}\n${block}`);
	return `memory/${day}.md`;
}

export function memorySearchTools(dataDir: string) {
	return [
		defineTool({
			name: "memory_search",
			label: "Search shared memory",
			description:
				"Search the agent's shared MEMORY store (not the Slack thread). Returns only the most relevant short chunks. Use when smart_insert was not enough.",
			promptSnippet: "memory_search: find relevant notes in shared MEMORY",
			parameters: Type.Object({
				query: Type.String({ description: "Keywords or short question" }),
			}),
			execute: async (_id, { query }) => {
				const packed = packChunks(rankChunks(query, loadMemoryChunks(dataDir), SEARCH_TOP_K), MAX_MEMORY_INSERT_CHARS);
				const text = packed.length
					? packed.map((c) => `### ${c.title} (${c.source})\n${c.text}`).join("\n\n")
					: "No matching memory.";
				return { content: [{ type: "text", text }], details: { hits: packed.length } };
			},
		}),
		defineTool({
			name: "memory_update",
			label: "Update shared memory",
			description:
				"Append a short durable note to shared MEMORY (facts, access details, decisions). Keep it brief. Do not dump logs or secrets.",
			promptSnippet: "memory_update: append a short note to shared MEMORY",
			parameters: Type.Object({
				note: Type.String({ description: "Short fact to remember" }),
				title: Type.Optional(Type.String({ description: "Short heading for the note" })),
			}),
			execute: async (_id, { note, title }) => {
				const rel = updateMemory(dataDir, note, title);
				return { content: [{ type: "text", text: `Saved to ${rel}.` }], details: { path: rel } };
			},
		}),
	];
}
