import { isDeepStrictEqual } from "node:util";
import { Study } from "../../apps/lab/src/succession/study.ts";
import {
  SWITCH,
  LATE,
  END,
  type Arm,
} from "../../apps/lab/src/succession/weather.ts";
import { runArm, score } from "./survey.ts";

function state(r: Study) {
  // Exclude the treatment name. Include the actual water, cooling queue,
  // in-flight and landed packets, film buckets, bids and observer histories.
  const { cfg, ...medium } = r.water;
  const { film, cfg: trial, ...tank } = r.tank;
  return { tank, medium, history: r.history };
}
function equal(x: unknown, y: unknown, where: string) {
  if (!isDeepStrictEqual(x, y)) throw Error("State mismatch " + where);
}
for (const shared of [false, true])
  for (const seed of [6, 12, 101, 129]) {
    for (const [t, all] of [
      [SWITCH, ["blocked", "inert", "fixed", "transient", "redraw", "freeze"]],
      [LATE, ["revert", "resetLinks", "resetSignals", "shuffle", "sham"]],
      [END, ["sham"]],
    ] as const) {
      const x = new Study({ seed, shared }).run(t);
      for (const arm of all) {
        const y = new Study({ seed, shared, arm: arm as Arm }).run(t);
        equal(state(x), state(y), seed + " " + arm + " " + t);
        y.tank.check();
      }
    }
  }
console.log(
  "Common histories and sham controls matched through their boundaries.",
);
for (const file of Deno.args) {
  const rows = Deno.readTextFileSync(file)
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
  let count = 0;
  for (const i of [0, Math.floor(rows.length / 2), rows.length - 1]) {
    const { seed, runs, shared } = rows[i];
    for (const [name, expected] of Object.entries(runs)) {
      const x = runArm(seed, name, shared);
      for (const t of [72, SWITCH, 557, LATE, 1500, END]) {
        x.run(t);
        x.tank.check();
      }
      equal(score(x, shared), expected, seed + " " + name);
      count++;
    }
  }
  console.log(count + " segmented trials agree with " + file);
}
