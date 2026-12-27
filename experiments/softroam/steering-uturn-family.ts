/** Post-hoc reading of the fixed pedigrees. No new worlds or edits. */
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { panel, report, tank } from './steering-uturn.ts';
import { traits } from './steering-refills.ts';
import { bend } from './steering-memory.ts';
const rows = panel().flatMap(([seed], i) => {
  const r = report(i), first = r.tests.find((v) => v.genetic);
  if (!first) return [];
  const t = tank(i), { masks, nets } = traits(t), live = t.samples.at(-1)!.live;
  const cases = [...new Set([first.h.root, ...r.tests.filter((v) => v.benefit).map((v) => v.h.root)])];
  return cases.map((origin) => {
    const m = t.births[origin],
      from = new Set([origin]),
      carriers = new Set([origin]),
      continuous = new Set([origin]);
    for (let id = origin + 1; id < t.births.length; id++) {
      const p = t.births[id].parent;
      if (from.has(p)) from.add(id);
      if (carriers.has(p) && nets[id][m.index] === m.value) carriers.add(id);
      if (continuous.has(p) && masks[id]) continuous.add(id);
    }
    const path = [];
    for (let id = origin; id; id = t.births[id].parent) {
      const { step, index, value } = t.births[id];
      if (index >= 0) {
        path.unshift({
          id,
          step,
          index,
          value,
          passes: !!masks[id],
          turns: [-1, 1].map((side) => bend(nets[id], side, false)),
        });
      }
    }
    const winner = first.h.root === origin && r.novel?.won;
    const result = {
      world: i + 1,
      seed,
      origin,
      m,
      winner,
      descendants: from.size - 1,
      live: live.length,
      kin: live.filter((id) => from.has(id)).length,
      keptWeight: live.filter((id) => carriers.has(id)).length,
      unbroken: live.filter((id) => continuous.has(id)).length,
      now: live.filter((id) => from.has(id) && masks[id]).length,
      path,
    };
    if (i === 13) console.log({ ...result, path: path.slice(-5) });
    return result;
  });
});
assert.equal(rows.filter((v) => v.winner).length, 1);
writeFileSync('experiments/softroam/steering-uturn-family.json', JSON.stringify(rows, null, 2) + '\n');
