// The pure parts of tools/ci/typecheck-tests.mjs (the test-code typecheck ratchet), plus a shape check of its committed
// baseline. Nothing here runs tsc.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compare, globalErrors, normalise } from "../ci/typecheck-tests.mjs";

const BASELINE = fileURLToPath(new URL("../ci/typecheck-tests-baseline.txt", import.meta.url));

describe("normalise", () => {
  it("drops line and column", () => {
    const out = normalise(
      "a/b.test.ts(3,5): error TS2322: Type 'x' is not assignable.\na/b.test.ts(40,1): error TS2322: Type 'x' is not assignable.\n",
    );
    expect(out).toEqual(["a/b.test.ts: TS2322: Type 'x' is not assignable.", "a/b.test.ts: TS2322: Type 'x' is not assignable."]);
  });

  it("ignores lines that are not errors", () => {
    const out = normalise("\n  Type 'a' is not assignable to type 'b'.\nFound 1 error in a.ts\na.ts(1,1): error TS1000: bad\n");
    expect(out).toEqual(["a.ts: TS1000: bad"]);
  });

  it("returns entries sorted", () => {
    const out = normalise("z.ts(1,1): error TS1: z\na.ts(1,1): error TS1: a\n");
    expect(out).toEqual(["a.ts: TS1: a", "z.ts: TS1: z"]);
  });
});

describe("normalise with a root", () => {
  it("gives the same entries from checkouts at different paths", () => {
    const line = (root: string) =>
      `t/a.test.ts(1,1): error TS7016: Could not find a declaration file. '${root}/tools/x.mjs' implicitly has an 'any' type.\n`;
    const a = normalise(line("/home/u/one"), "/home/u/one");
    const b = normalise(line("/srv/two"), "/srv/two/");
    expect(a).toEqual(b);
    expect(a[0]).toContain("'<root>/tools/x.mjs'");
  });
});

describe("globalErrors", () => {
  it("finds errors without a file position only", () => {
    const out = "error TS2688: Cannot find type definition file for 'x'.\na.ts(1,1): error TS1: y\n";
    expect(globalErrors(out)).toEqual(["error TS2688: Cannot find type definition file for 'x'."]);
  });
});

describe("compare", () => {
  it("is empty both ways for identical lists", () => {
    expect(compare(["a: TS1: x", "b: TS2: y"], ["a: TS1: x", "b: TS2: y"])).toEqual({ added: [], fixed: [] });
  });

  it("counts duplicates", () => {
    const r = compare(["a: TS1: x", "a: TS1: x", "a: TS1: x"], ["a: TS1: x", "a: TS1: x"]);
    expect(r).toEqual({ added: ["a: TS1: x"], fixed: [] });
  });

  it("reports fixed when current has fewer", () => {
    expect(compare(["a: TS1: x"], ["a: TS1: x", "b: TS2: y"])).toEqual({ added: [], fixed: ["b: TS2: y"] });
  });
});

describe("committed baseline", () => {
  it("is well-formed, sorted and newline-terminated", () => {
    const text = readFileSync(BASELINE, "utf8");
    expect(text.endsWith("\n")).toBe(true);
    const lines = text.slice(0, -1).split("\n");
    for (const l of lines) expect(l).toMatch(/^[^:]+: TS\d+: .+$/);
    expect(lines).toEqual([...lines].sort());
  });
});
