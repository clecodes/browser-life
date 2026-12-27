/** Ten disjoint placements in each of the same two tanks. No selection on a label or a score. */
import { strict as assert } from 'node:assert';
import { argv } from 'node:process';
import { jobs, read, type Record, save } from './steering-bites.ts';
import { contest, recover } from './steering-contest.ts';
import { wins } from './steering-two-meals-contest.ts';
import { full, refill } from './steering-uturn-score.ts';
const [j, origin, bite] = argv.slice(2, 5).map(Number);
const t: Record = read('tank-' + j), m = t.births[origin];
assert.equal(jobs[j].seed, t.seed);
assert.equal(jobs[j].bite, t.bite);
assert([1, 2, 3, 4].includes(bite) && m.index >= 0);
const newNet = recover(t, origin), oldNet = recover(t, m.parent);
assert.deepEqual(newNet.with(m.index, oldNet[m.index]), oldNet);
const label = 'race-' + [j, origin, bite].join('-');
function play(i: number) {
  const seed = 1 + Math.floor(i / 10), offset = i % 10;
  assert(seed === 1 || seed === 2);
  const swim = (a: number[], b: number[]) =>
    contest(seed, a, b, offset, 4000, 48, true, false, 2000, 'short', 1, refill, bite);
  function pair(n: number[], old: number[]) {
    const p = { test: swim(n, old), neutral: swim(old, old) };
    for (const r of Object.values(p)) assert.equal(r.residual, 0);
    return { ...p, won: wins(p) };
  }
  const natural = pair(newNet, oldNet);
  const same = full(newNet).join() === newNet.join() && full(oldNet).join() === oldNet.join();
  const fixed = same ? natural : pair(full(newNet), full(oldNet));
  return { j, origin, bite, seed, offset, digest: t.digest, rule: refill, newNet, oldNet, natural, fixed };
}
if (argv[5] === 'summary') {
  const records = Array.from({ length: 20 }, (_, i) => {
    const v: ReturnType<typeof play> = read(label + '-' + i);
    const { natural, fixed, ...meta } = v;
    const seed = 1 + Math.floor(i / 10), offset = i % 10;
    assert.deepEqual(meta, { j, origin, bite, seed, offset, digest: t.digest, rule: refill, newNet, oldNet });
    for (const p of [natural, fixed]) {
      assert.equal(p.won, wins(p));
      for (const r of [p.test, p.neutral]) {
        assert.deepEqual([r.seed, r.offset, r.residual, r.steps], [seed, offset, 0, 4000]);
      }
    }
    return v;
  });
  const rows = [1, 2].map((seed) => {
    const a = records.filter((v) => v.seed === seed);
    for (const key of ['natural', 'fixed'] as const) {
      assert.equal(new Set(a.map((v) => v[key].neutral.digest)).size, 1);
      assert.equal(a.reduce((s, v) => s + v[key].neutral.count, 0), a[0][key].neutral.total);
    }
    return {
      seed,
      natural: a.filter((v) => v.natural.won).length,
      fixed: a.filter((v) => v.fixed.won).length,
      both: a.filter((v) => v.natural.won && v.fixed.won).length,
    };
  });
  save(label, { j, origin, bite, newNet, oldNet, rows, records });
  console.log(label, rows);
} else {
  const i = Number(argv[5]);
  assert(Number.isInteger(i) && i >= 0 && i < 20);
  save(label + '-' + i, play(i));
}
