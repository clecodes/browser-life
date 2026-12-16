// Optional inclusive range for parallel execution. Compare every policy
// byte-for-byte at the fork, then reproduce each final panel record.
import { observe } from "../../../../apps/lab/src/programme/measure.ts";
import { relay, spec } from "../../../../apps/lab/src/programme/rounds/11.ts";
import type { Row } from "../../stats.ts";
import { deepStrictEqual, strictEqual } from "node:assert/strict";
const panel = Deno.readTextFileSync(new URL("panel.jsonl", import.meta.url))
  .trim().split("\n");
const first = Number(Deno.args[0] ?? spec.first),
  last = Number(Deno.args[1] ?? spec.first + spec.n - 1);
strictEqual(panel.length, spec.n);
if (
  !Number.isInteger(first) || !Number.isInteger(last) || first < spec.first ||
  last >= spec.first + spec.n || first > last
) throw Error("Invalid range");
for (let seed = first; seed <= last; seed++) {
  const saved: Row = JSON.parse(panel[seed - spec.first]);
  strictEqual(saved.seed, seed);
  let intact: string[] | undefined;
  for (const arm of spec.arms) {
    const snapshot: string[] = [];
    const row = observe(
      {
        ...spec,
        create: (s, a) => relay(s, a, undefined, (text) => snapshot.push(text)),
      },
      seed,
      arm,
    );
    strictEqual(snapshot.length, 2);
    if (arm === "intact") intact = snapshot;
    if (!intact || snapshot.some((text, i) => text !== intact![i])) {
      throw Error("Pre-intervention state mismatch at " + seed + " " + arm);
    }
    deepStrictEqual(row, saved.arms[arm]);
  }
  console.log(
    seed + " · " + spec.arms.length +
      " matched pre-intervention states and reproduced outcomes",
  );
}
