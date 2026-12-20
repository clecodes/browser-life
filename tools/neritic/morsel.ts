// Post hoc ablation of a single transfer. No alternative target.
import { pool } from "../../apps/lab/src/estuary/pool.ts";
import assert from "node:assert/strict";
function trial(skip: boolean) {
  const marks: number[][] = [];
  const records: number[][] = [];
  const g = pool(60, 6001, "live", (action, a, t, b, v) => {
    if (
      t >= 17450 &&
      b &&
      [456, 410].some((id) => id === a.id || id === b.id) &&
      ["strip", "birth"].includes(action)
    )
      marks.push([t, action === "strip" ? 0 : 1, a.id, b.id, v ?? 0]);
  });
  if (skip) g.omitTransfer(17450, 456, 410);
  while (g.t < 18410) {
    g.step();
    g.check();
    if (g.t >= 17449 && (g.t < 17480 || g.t % 40 === 0 || g.t === 18410)) {
      for (const a of g.nodes)
        if (a.id === 456 || a.id === 410)
          records.push([g.t, a.id, a.stock, a.fuel, a.x, a.y, a.links.length]);
    }
  }
  return {
    skip,
    marks,
    records,
    balance: [g.initial, g.matter(), g.charge, g.light, g.spent, g.energy()],
  };
}
const runs = [trial(false), trial(true)];
assert.deepEqual(runs[0].records.slice(0, 2), runs[1].records.slice(0, 2));
console.log(JSON.stringify(runs));
