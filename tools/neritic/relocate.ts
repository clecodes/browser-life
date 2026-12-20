// Counterbalance where the groves sit on a second, unexamined set of seeds.
import { pool } from "../../apps/lab/src/estuary/pool.ts";
import { stripSide } from "../../apps/lab/src/estuary/meadow.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
import assert from "node:assert/strict";
const seed = Number(process.argv[2]);
assert(Number.isSafeInteger(seed) && seed > 0);
function run(shift: -480 | 480) {
  const exposure = [0, 0],
    entrants = [0, 0],
    successful = [0, 0];
  const cohort = new Map<number, number[]>();
  const g = pool(
    61,
    seed,
    "live",
    (action, a, t, b) => {
      if (action !== "birth" || !b || t <= 16 * DAY) return;
      const parent = cohort.get(a.id);
      if (parent && !parent[6] && t <= parent[1] + 2 * DAY) {
        parent[6] = t;
        successful[parent[2]]++;
      }
      const i = stripSide(b);
      if (i >= 0 && t <= 22 * DAY) {
        entrants[i]++;
        cohort.set(b.id, [b.id, t, i, b.x, b.y, b.root, 0]);
      }
    },
    false,
    false,
    false,
    false,
    Infinity,
    { shift },
  );
  while (g.t < 24 * DAY) {
    if (g.t >= 16 * DAY && g.t < 22 * DAY)
      for (const a of g.nodes) {
        const i = stripSide(a);
        if (i >= 0) exposure[i]++;
      }
    g.step();
    g.check();
  }
  return {
    seed,
    shift,
    exposure,
    entrants,
    successful,
    cohort: [...cohort.values()],
    balance: [g.initial, g.matter(), g.charge, g.light, g.spent, g.energy()],
  };
}
console.log(JSON.stringify([run(-480), run(480)]));
