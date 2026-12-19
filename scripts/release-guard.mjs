import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Deliberately only accept stable releases, not ranges, prereleases or build metadata.
export function stableVersion(version) {
  if (typeof version !== "string" || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error("Expected a stable x.y.z version");
  }
  return version.split(".").map(BigInt);
}

export function assertPiUpdate(current, latest) {
  const previous = stableVersion(current);
  const next = stableVersion(latest);
  for (let i = 0; i < next.length; i++) {
    if (next[i] > previous[i]) return;
    if (next[i] < previous[i]) throw new Error("Refusing a pi latest downgrade");
  }
}

export function assertReleaseVersion(version, tag, latest) {
  const next = stableVersion(version);
  const previous = stableVersion(latest);
  if (tag !== `v${version}`) throw new Error("Tag and package version must agree");
  for (let i = 0; i < next.length; i++) {
    if (next[i] > previous[i]) return;
    if (next[i] < previous[i]) break;
  }
  throw new Error("Release version must be greater than npm latest");
}

export function assertMetadata(pkg, lock, installedPi, expectedPi) {
  stableVersion(pkg.version);
  const root = lock.packages?.[""];
  if (!pkg.name || lock.name !== pkg.name || root?.name !== pkg.name ||
      lock.version !== pkg.version || root.version !== pkg.version) {
    throw new Error("Package and lockfile name/version must agree");
  }
  const pi = "@earendil-works/pi-coding-agent";
  if (expectedPi !== undefined) {
    stableVersion(expectedPi);
    if (pkg.dependencies?.[pi] !== expectedPi) throw new Error("Package pi must equal registry latest");
  }
  for (const name of [pi, "@earendil-works/pi-ai", "typebox"]) {
    const version = pkg.dependencies?.[name];
    stableVersion(version);
    if (root.dependencies?.[name] !== version || lock.packages[`node_modules/${name}`]?.version !== version) {
      throw new Error(`Package and lockfile dependency must agree: ${name}`);
    }
    if (name !== pi && installedPi.dependencies?.[name] !== version) {
      throw new Error(`Dependency must match pi metadata: ${name}`);
    }
  }
  if (installedPi.version !== pkg.dependencies[pi]) throw new Error("Installed pi version must agree");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const json = (path) => JSON.parse(readFileSync(path, "utf8"));
  const pkg = json("package.json");
  assertMetadata(pkg, json("package-lock.json"), json("node_modules/@earendil-works/pi-coding-agent/package.json"), process.env.EXPECTED_PI);
  if (process.argv.length > 2) {
    if (process.argv.length !== 4) throw new Error("Expected tag and npm latest version");
    assertReleaseVersion(pkg.version, process.argv[2], process.argv[3]);
  }
}
