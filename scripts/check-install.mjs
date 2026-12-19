#!/usr/bin/env node
// Networked release/CI check, deliberately separate from the offline unit tests.
// Install the exact tarball as a consumer: root overrides/lockfiles do not apply.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

let cwd;
try {
  assert(process.argv.length === 3, "Usage: node scripts/check-install.mjs <npm-pack.json>");
  const packs = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8"));
  assert(Array.isArray(packs) && packs.length === 1, "Expected one packed tarball");
  const { filename, name, version } = packs[0];
  assert.equal(name, "pi-mom-slack");
  assert.equal(filename, `pi-mom-slack-${version}.tgz`);
  const tarball = resolve(filename);
  cwd = mkdtempSync(join(tmpdir(), "pi-mom-install-"));
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ private: true, name: "pi-mom-install-check", version: "0.0.0" }));
  const run = (command, args) => {
    const result = spawnSync(command, args, { cwd, stdio: "inherit" });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, `Installed-package check failed: ${command} ${args.join(" ")}`);
  };
  run("npm", ["install", "--omit=dev", "--ignore-scripts", "--engine-strict", "--no-audit", "--no-fund", "--save-exact", tarball]);
  run("npm", ["audit", "--omit=dev", "--audit-level=high"]);
  // Detect dependency trees that happen to pass audit but violate their metadata.
  run("npm", ["ls", "--omit=dev", "--all"]);
  run(process.execPath, ["--input-type=module", "-e", `
    import assert from 'node:assert/strict';
    import { createRequire } from 'node:module';
    const require = createRequire(process.cwd() + '/package.json');
    const pkg = require('pi-mom-slack/package.json');
    assert.equal(pkg.version, ${JSON.stringify(version)});
    const api = await import('pi-mom-slack');
    for (const name of ['createSlackBot', 'createDeskBot', 'deskConfigFromEnv']) {
      assert.equal(typeof api[name], 'function', 'Missing installed API: ' + name);
    }
  `]);
  for (const cli of ["cli.js", "desk-cli.js"]) {
    for (const flag of ["--version", "--help"]) {
      run(process.execPath, [join(cwd, "node_modules/pi-mom-slack/dist", cli), flag]);
    }
  }
  console.log(`Consumer installation verified: ${name}@${version} (no high/critical audit findings)`);
} catch (error) {
  console.error(`Consumer installation check failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (cwd) rmSync(cwd, { recursive: true, force: true });
}
