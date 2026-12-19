import { spawnSync } from "node:child_process";
import { readFileSync, appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { stableVersion, assertReleaseVersion } from "./release-guard.mjs";

// Only an explicit registry E404 means absent. Authentication, transport and
// malformed responses must never be treated as permission to publish.
export function npmVersion(spec, run) {
  const result = run("npm", ["view", spec, "version", "--json"]);
  let value;
  try { value = JSON.parse(result.stdout); } catch { throw new Error("Invalid npm registry response"); }
  if (result.status !== 0) {
    if (!result.error && result.status !== null && value?.error?.code === "E404") return null;
    throw new Error("npm registry lookup failed");
  }
  if (Array.isArray(value) && value.length === 1) value = value[0];
  stableVersion(value);
  return value;
}

export function recoverRelease(pkg, run) {
  stableVersion(pkg.version);
  const published = npmVersion(`${pkg.name}@${pkg.version}`, run);
  if (published === pkg.version) return "";
  if (published !== null) throw new Error("Unexpected registry package version");
  const latest = npmVersion(`${pkg.name}@latest`, run);
  const tag = `v${pkg.version}`;
  assertReleaseVersion(pkg.version, tag, latest);
  const commit = (ref) => {
    const result = run("git", ["rev-parse", "--verify", ref]);
    if (result.status !== 0 || !result.stdout.trim()) throw new Error("Release tag or HEAD is missing");
    return result.stdout.trim();
  };
  if (commit(`refs/tags/${tag}^{commit}`) !== commit("HEAD")) {
    throw new Error("Recovery tag must point to main HEAD");
  }
  return tag;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const tag = recoverRelease(pkg, (cmd, args) => spawnSync(cmd, args, { encoding: "utf8" }));
  if (tag) appendFileSync(process.env.GITHUB_OUTPUT, `tag=${tag}\n`);
}
