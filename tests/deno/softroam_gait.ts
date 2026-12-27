/** No held-out simulations. deno run -A --no-lock tests/deno/softroam_gait.ts */
import { deepStrictEqual as same, ok, throws } from 'node:assert/strict';
import { gained, improves, labels, majority, panel, rivals, score, times, validate } from '../../experiments/softroam/steering-gait-confirm.ts';
import { cycle } from '../../experiments/softroam/steering-gait.ts';
import type { RecordRun } from '../../experiments/softroam/steering.ts';
import results from '../../experiments/softroam/steering-ground-results.json' with { type: 'json' };

same(new Set(panel.map(([seed]) => seed)).size, 16);
ok(panel.every(([seed, offset]) => seed > 2 && seed < 2 ** 32 && offset >= 0 && offset < 10));
for (const label of labels) {
  const c = results.contests.find(r => r.label === label)!;
  same(rivals[label], [c.rare, c.resident]);
}
const steady = cycle(rivals.matched[1])!;
same(steady.left, 2 * steady.period);
same(steady.right, 0);

const race = (count: number, total = 100) => ({ count, total, seed: 2, offset: 0, steps: 4000, digest: 1, residual: 0 });
const pair = { test: race(11), neutral: race(8) };
ok(gained(pair));
ok(!gained({ ...pair, test: race(10) }));
ok(!gained({ ...pair, neutral: race(22, 200) }));
ok(!gained({ ...pair, neutral: race(0, 0) }));
ok(!majority(race(50)) && !majority(race(0, 0)));
ok(improves(race(51), race(101, 200)) && !improves(race(51), race(102, 200)));
const fixed = { full: pair, parent: pair, unplugged: pair, matched: pair };
const block = { fixed, fresh: null, bothCut: race(8) };
validate(block, 2, 0, null);
throws(() => validate({ ...block, bothCut: race(7) }, 2, 0, null), /disconnected/);
throws(() => validate({ ...block, bothCut: { ...race(8), residual: 1 } }, 2, 0, null), /invalid contest/);

// Compress out unchanged births along the recorded development line. Use artificial serials
// and census times to check that a lost family is retained and its first mutation is recovered.
const births = Array.from({ length: 31 }, () => ({ parent: 0, index: -1, value: 0, step: 0 }));
let parent = 1, origin = 0;
for (const b of results.branch) {
  if (b.index === -1) continue;
  births.push({ parent, step: births.length, index: b.index, value: b.value });
  parent = births.length - 1;
  if (b.id === 6443) origin = parent;
  if (b.id === 7564) break;
}
const run: RecordRun = {
  seed: 2, mutation: 0.6, turn: 48, trace: true, ground: true, steps: 96000, residual: 0, digest: 1,
  births, samples: [{ step: 0, live: Array.from({ length: 30 }, (_, i) => i + 1) },
    ...times.map((step, i) => ({ step, live: i === 0 ? [1, parent] : [1] }))],
};
const s = score(run, 2, true);
same(s.first?.id, origin);
same(s.first?.old, 16);
same(s.first?.value, 32);
same(s.counts[0].inherited, 1);
same(s.counts[1].family, 0);
throws(() => score({ ...run, residual: 1 }, 2, true), /incorrect tank/);
console.log('Gait panel checks passed on development data.');
