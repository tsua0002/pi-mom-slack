#!/usr/bin/env node
// Usage: npm pack --dry-run --json > /tmp/pi-mom-pack.json
//        node scripts/check-package.mjs /tmp/pi-mom-pack.json
// Checks npm's actual file listing and the local build, not an installed tarball.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

try {
  assert(process.argv.length === 3, "Usage: node scripts/check-package.mjs <npm-pack.json>");
  const root = new URL("../", import.meta.url);
  const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
  const packs = JSON.parse(await readFile(resolve(process.argv[2]), "utf8"));
  assert(Array.isArray(packs) && packs.length === 1, "Expected one npm pack JSON entry");
  const pack = packs[0];
  assert.equal(pack.name, pkg.name, "Packed name differs from package.json");
  assert.equal(pack.version, pkg.version, "Packed version differs from package.json");
  assert(Array.isArray(pack.files), "Missing npm pack file listing");
  const files = new Set(pack.files.map((file) => file.path));
  const requireFile = (path) => {
    assert.equal(typeof path, "string", "Missing package entry point");
    const normalized = path.replace(/^\.\//, "");
    assert(files.has(normalized), `Missing packed file: ${normalized}`);
  };

  for (const path of [
    "package.json", "dist/cli.js", "dist/desk-cli.js", "dist/index.js",
    "dist/cli.d.ts", "dist/desk-cli.d.ts", "dist/index.d.ts",
    "README.md", "LICENSE", "manifest.json", "CHANGELOG.md",
  ]) requireFile(path);
  for (const path of files) {
    assert.equal(typeof path, "string", "Invalid packed file path");
    assert(!path.split("/").some((part) =>
      /^(?:src|test|tests|data|node_modules)$/.test(part) || /^\.env(?:\.|$)/.test(part)
    ), `Private or development file in package: ${path}`);
    assert(!path.endsWith(".ts") || path.endsWith(".d.ts"), `TypeScript source in package: ${path}`);
  }
  assert.equal(pkg.bin?.["pi-mom-slack"], "dist/cli.js");
  assert.equal(pkg.bin?.["pi-mom-desk"], "dist/desk-cli.js");
  for (const path of Object.values(pkg.bin)) requireFile(path);
  assert.equal(pkg.main, "./dist/index.js");
  assert.equal(pkg.types, "./dist/index.d.ts");
  assert.equal(pkg.exports?.["."]?.import, pkg.main);
  assert.equal(pkg.exports?.["."]?.types, pkg.types);
  for (const path of [pkg.main, pkg.types, pkg.exports["./package.json"]]) requireFile(path);

  const api = await import(new URL(pkg.exports["."].import, root).href);
  for (const name of [
    "createSlackBot", "configFromEnv", "configsFromEnv", "loadEnvFile",
    "createDeskBot", "deskBotOptions", "deskConfigFromEnv",
  ]) assert.equal(typeof api[name], "function", `Missing public function: ${name}`);
  assert.equal(typeof api.DESK_SYSTEM_NOTE, "string", "Missing desk system note");
  assert.equal(api.VERSION, pkg.version, "Public VERSION differs from package.json");
  console.log(`Package checks passed: ${pack.name}@${pack.version} (${files.size} files; ${fileURLToPath(root)})`);
} catch (error) {
  console.error(`Package check failed: ${error.message}`);
  process.exitCode = 1;
}
