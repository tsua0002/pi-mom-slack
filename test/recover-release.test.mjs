import { test } from "vitest";
import assert from "node:assert/strict";
import { npmVersion, recoverRelease } from "../scripts/recover-release.mjs";

const ok = (value) => ({ status: 0, stdout: JSON.stringify(value) });
const missing = { status: 1, stdout: JSON.stringify({ error: { code: "E404" } }) };
const pkg = { name: "example", version: "1.2.3" };
function runner(responses) {
  const calls = [];
  return Object.assign((cmd, args) => {
    calls.push([cmd, args]);
    assert.ok(responses.length, "unexpected command");
    return responses.shift();
  }, { calls });
}

test("an already published version is a no-op", () => {
  const run = runner([ok("1.2.3")]);
  assert.equal(recoverRelease(pkg, run), "");
  assert.deepEqual(run.calls, [["npm", ["view", "example@1.2.3", "version", "--json"]]]);
});

test("npm 12 singleton arrays are accepted without accepting ambiguous results", () => {
  assert.equal(npmVersion("example@1.2.3", runner([ok(["1.2.3"])])), "1.2.3");
  assert.equal(recoverRelease(pkg, runner([ok(["1.2.3"])])), "");
  assert.throws(() => npmVersion("example", runner([ok(["1.2.3", "1.2.4"])])));
});

test("missing newer version recovers only the existing tag at HEAD", () => {
  const run = runner([missing, ok("1.2.2"), { status: 0, stdout: "abc\n" }, { status: 0, stdout: "abc\n" }]);
  assert.equal(recoverRelease(pkg, run), "v1.2.3");
  assert.deepEqual(run.calls.slice(1), [
    ["npm", ["view", "example@latest", "version", "--json"]],
    ["git", ["rev-parse", "--verify", "refs/tags/v1.2.3^{commit}"]],
    ["git", ["rev-parse", "--verify", "HEAD"]],
  ]);
});

test("registry errors and malformed output fail closed", () => {
  for (const result of [
    { status: 1, stdout: "network failed" },
    { status: 1, stdout: JSON.stringify({ error: { code: "E401" } }) },
    { status: 1, stdout: JSON.stringify({ error: { code: "E500" } }) },
    { ...missing, status: null, error: new Error("spawn failed") },
    ok(null), ok([]), ok("1.2.3-beta"),
  ]) assert.throws(() => npmVersion("example@1.2.3", runner([result])));
});

test("recovery rejects old versions, missing latest, mismatched and missing tags", () => {
  for (const latest of [ok("1.2.3"), ok("1.2.4"), missing]) {
    assert.throws(() => recoverRelease(pkg, runner([missing, latest])));
  }
  for (const gitResults of [
    [{ status: 1, stdout: "" }],
    [{ status: 0, stdout: "abc" }, { status: 0, stdout: "def" }],
  ]) assert.throws(() => recoverRelease(pkg, runner([missing, ok("1.2.2"), ...gitResults])));
  assert.throws(() => recoverRelease(pkg, runner([ok("1.2.4")])));
});
