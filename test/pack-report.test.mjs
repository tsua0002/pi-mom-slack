import { test, expect } from "vitest";
import { singlePack } from "../scripts/pack-report.mjs";

const pack = { name: "pi-mom-slack", version: "0.2.3", filename: "pi-mom-slack-0.2.3.tgz" };

test("accepts npm 11 array and npm 12 package-keyed reports", () => {
  expect(singlePack([pack])).toBe(pack);
  expect(singlePack({ "pi-mom-slack": pack })).toBe(pack);
});

test("rejects malformed, ambiguous or mismatched pack reports", () => {
  for (const value of [null, "", {}, [], [pack, pack], { wrong: pack }, { a: pack, b: pack }, [null], [[]], [{}]]) {
    expect(() => singlePack(value)).toThrow();
  }
});
