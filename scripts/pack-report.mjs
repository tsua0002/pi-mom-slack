import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// npm 11 returns an array; npm 12 returns an object keyed by package name.
export function singlePack(report) {
  assert(report && typeof report === "object", "Expected npm pack JSON");
  const entries = Array.isArray(report) ? report : Object.values(report);
  assert.equal(entries.length, 1, "Expected one npm pack entry");
  const pack = entries[0];
  assert(pack && typeof pack === "object" && !Array.isArray(pack), "Invalid npm pack entry");
  assert.equal(typeof pack.name, "string", "Missing packed name");
  assert.equal(typeof pack.filename, "string", "Missing packed filename");
  if (!Array.isArray(report)) assert.equal(Object.keys(report)[0], pack.name, "Invalid npm pack key");
  return pack;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length, 3, "Expected npm pack JSON file");
  const pack = singlePack(JSON.parse(readFileSync(process.argv[2], "utf8")));
  assert.equal(pack.filename, `pi-mom-slack-${pack.version}.tgz`);
  assert(/^\d+\.\d+\.\d+$/.test(pack.version), "Expected stable package version");
  console.log(pack.filename);
}
