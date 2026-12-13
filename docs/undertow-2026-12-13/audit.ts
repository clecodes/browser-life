import { deepStrictEqual, strictEqual } from "node:assert/strict";
import {
  type Series,
  series,
  settings,
} from "../../apps/lab/src/undertow/series.ts";
import { measure, Study } from "../../apps/lab/src/undertow/study.ts";
import { FORK, SWITCH } from "../../apps/lab/src/undertow/tide.ts";
type Result = ReturnType<typeof measure>;
function read<T>(name: string): T[] {
  return Deno.readTextFileSync(new URL(name + ".jsonl", import.meta.url)).trim()
    .split("\n").map((s) => JSON.parse(s));
}
function state(u: Study) {
  const t = u.tide;
  return [
    t.s,
    t.rate,
    t.depth,
    t.landed,
    t.bit,
    t.variantId,
    t.until,
    t.copies,
    t.votes,
    t.actions,
    u.tank.w.bonds,
  ];
}
for (const set of ["main", "transfer", "fork"] as Series[]) {
  const rows = read<{ seed: number; arms: Record<string, Result> }>(set);
  const boundary = set === "fork" ? FORK : SWITCH;
  let runs = 0;
  for (const { seed, arms } of [rows[0], rows[1], rows.at(-1)!]) {
    const base = new Study(settings(set, series[set][0], seed)).run(boundary);
    for (const name of series[set]) {
      const x = new Study(settings(set, name, seed)).run(72).run(boundary);
      deepStrictEqual(state(x), state(base));
      const m = x.tide.mutations;
      x.run(1500).run();
      if (set === "fork") strictEqual(x.tide.mutations, m);
      deepStrictEqual(measure(x), arms[name]);
      runs++;
    }
  }
  console.log(set, runs, "segmented runs and common states matched");
}
const main = read<{ seed: number; arms: { inherit: Result } }>("main");
const trails = read<
  {
    seed: number;
    rims: number;
    transmissions: number[][];
    actions: [number, string, ...number[]][];
    same: number[][];
    traced: number[][];
  }
>("trail");
strictEqual(main.length, trails.length);
for (const [i, a] of trails.entries()) {
  const r = main[i].arms.inherit;
  strictEqual(main[i].seed, a.seed);
  strictEqual(a.rims, r.rims);
  strictEqual(a.transmissions.length, r.transmissions);
  strictEqual(a.same.length, r.same);
  strictEqual(new Set(a.same.map((x) => x[0])).size, r.continuous);
  strictEqual(a.traced.length, r.traced);
  strictEqual(a.traced.filter((p) => p[4]).length, r.tracedOn);
  const counts = {
    join: "joined",
    redirect: "redirected",
    dissolve: "dissolved",
    failed: "failed",
    hit: "protectedHits",
    shear: "shear",
    brace: "braced",
  } as const;
  for (const [event, k] of Object.entries(counts)) {
    strictEqual(
      a.actions.filter((x) => x[1] === event).length,
      r.loads[0][k] + r.loads[1][k],
    );
  }
}
console.log(trails.length, "inherited action histories agree");
