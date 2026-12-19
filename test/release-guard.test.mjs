import { test } from "vitest";
import assert from "node:assert/strict";
import { stableVersion, assertReleaseVersion, assertMetadata, assertPiUpdate } from "../scripts/release-guard.mjs";

test("only canonical stable versions are accepted", () => {
  for (const value of ["", "v1.2.3", "1.2", "01.2.3", "1.2.3-beta", "1.2.3+build", "^1.2.3", "1.2.3\n", undefined]) {
    assert.throws(() => stableVersion(value));
  }
  assert.deepEqual(stableVersion("0.10.123"), [0n, 10n, 123n]);
});

test("latest can only advance, comparing numeric components", () => {
  for (const [next, latest] of [["1.0.0", "0.99.99"], ["0.10.0", "0.9.9"], ["1.2.10", "1.2.9"]]) {
    assertReleaseVersion(next, `v${next}`, latest);
  }
  for (const latest of ["1.2.3", "1.2.4", "1.3.0", "2.0.0", "", "1.2.2-beta"]) {
    assert.throws(() => assertReleaseVersion("1.2.3", "v1.2.3", latest));
  }
  assert.throws(() => assertReleaseVersion("1.2.3", "v1.2.4", "1.2.2"));
});

function metadata() {
  const dependencies = { "@earendil-works/pi-coding-agent": "1.10.0", "@earendil-works/pi-ai": "1.10.0", typebox: "1.3.27" };
  const pkg = { name: "example", version: "1.2.3", dependencies };
  const lock = { name: pkg.name, version: pkg.version, packages: {
    "": structuredClone(pkg),
    ...Object.fromEntries(Object.entries(dependencies).map(([name, version]) => [`node_modules/${name}`, { version }]))
  } };
  const pi = { version: "1.10.0", dependencies: { ...dependencies } };
  return [pkg, lock, pi];
}

test("package, lockfile and installed pi metadata agree", () => {
  assertMetadata(...metadata());
  for (const mutate of [
    ([pkg]) => { pkg.version = "1.2.4"; },
    ([, lock]) => { lock.name = "other"; },
    ([, lock]) => { lock.packages[""].version = "1.2.2"; },
    ([, lock]) => { lock.packages[""].dependencies.typebox = "1.0.0"; },
    ([, lock]) => { lock.packages["node_modules/typebox"].version = "1.0.0"; },
    ([,, pi]) => { pi.dependencies.typebox = "1.0.0"; },
    ([,, pi]) => { pi.version = "1.9.0"; },
  ]) {
    const args = metadata();
    mutate(args);
    assert.throws(() => assertMetadata(...args));
  }
});


test("pi latest can advance or stay equal but cannot roll back", () => {
  assertPiUpdate("1.9.9", "1.10.0");
  assertPiUpdate("1.10.0", "1.10.0");
  assert.throws(() => assertPiUpdate("1.10.0", "1.9.9"));
  assert.throws(() => assertPiUpdate("1.10.0", "1.11.0-beta"));
  assert.throws(() => assertPiUpdate("^1.10.0", "1.11.0"));
});

test("expected registry pi latest must match coherent local metadata", () => {
  assertMetadata(...metadata(), "1.10.0");
  assert.throws(() => assertMetadata(...metadata(), "1.11.0"));
  assert.throws(() => assertMetadata(...metadata(), "1.9.0"));
  assert.throws(() => assertMetadata(...metadata(), ""));
});
