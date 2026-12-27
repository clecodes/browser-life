/** Mutation-free rarity test with paired all-resident controls and a thrust clamp. */
import { strict as assert } from 'node:assert';
import { argv } from 'node:process';
import { contest, recover } from './steering-contest.ts';
import { wins } from './steering-two-meals-contest.ts';
import { name, read, save, schedule, type Travel } from './steering-travel.ts';
const [seed, d, origin, job] = argv.slice(2).map(Number);
assert([1, 2].includes(seed) && Math.abs(d) >= 1 && Math.abs(d) <= 3 && Number.isInteger(d));
const history: Travel = read(name(seed, d));
const birth = history.births[origin];
assert(birth.parent && birth.index >= 0);
const a = recover(history, origin), b = recover(history, birth.parent);
assert.deepEqual(a.with(birth.index, b[birth.index]), b);
const clamp = (n: number[]) => n.slice().fill(0, 20, 30).with(20, 64);
const tag = 'contest-' + seed + '-' + d + '-' + origin;
const settings = d < 0 ? [d] : [d, 0, -d];
const jobs = settings.flatMap((spacing) =>
  [1, 2].flatMap((environment) => Array.from({ length: 10 }, (_, offset) => ({ environment, spacing, offset })))
);
function play({ environment, spacing, offset }: typeof jobs[number]) {
  const swim = (x: number[], y: number[]) =>
    contest(environment, x, y, offset, 4000, 48, true, false, 2000, 'short', 1, schedule(spacing));
  const round = (rare: number[], resident: number[]) => {
    const r = { test: swim(rare, resident), neutral: swim(resident, resident) };
    return { ...r, won: wins(r) };
  };
  const natural = round(a, b);
  const same = clamp(a).join() === a.join() && clamp(b).join() === b.join();
  const fixed = same ? natural : round(clamp(a), clamp(b));
  return { environment, spacing, offset, seed, d, origin, digest: history.digest, a, b, natural, fixed, same };
}
if (argv[5] === 'summary') {
  const records = jobs.map((j, i) => {
    const r: ReturnType<typeof play> = read(tag + '-' + i);
    const { natural, fixed, same, ...key } = r;
    assert.deepEqual(key, { ...j, seed, d, origin, digest: history.digest, a, b });
    assert.equal(same, clamp(a).join() === a.join() && clamp(b).join() === b.join());
    if (same) assert.deepEqual(natural, fixed);
    for (const pair of [r.natural, r.fixed]) {
      for (const h of [pair.test, pair.neutral]) {
        assert.equal(h.seed, j.environment);
        assert.equal(h.offset, j.offset);
        assert.equal(h.residual, 0);
        assert.equal(h.steps, 4000);
      }
      assert.equal(wins(pair), pair.won);
    }
    return r;
  });
  const outcomes = settings.map((spacing) => {
    const scores = [1, 2].map((environment) => {
      const r = records.filter((c) => c.spacing === spacing && c.environment === environment);
      for (const key of ['natural', 'fixed'] as const) {
        assert.equal(new Set(r.map((c) => c[key].neutral.digest)).size, 1);
      }
      return {
        environment,
        natural: r.filter((c) => c.natural.won).length,
        fixed: r.filter((c) => c.fixed.won).length,
      };
    });
    return { spacing, scores };
  });
  save(tag, { origin, birth, a, b, outcomes, records });
  console.log(JSON.stringify(outcomes));
} else {
  assert(jobs[job]);
  const r = play(jobs[job]);
  if (argv[6] === 'verify') {
    const old = read(tag + '-' + job);
    assert.deepEqual(r.natural, old.natural);
    assert.deepEqual(r.fixed, old.fixed);
  }
  save(tag + '-' + job, r);
}
