/** Check archived birth IDs, paired outcomes, unedited films and the two physical settings. */
import { strict as assert } from 'node:assert';
import { argv } from 'node:process';
import { readFileSync, writeFileSync } from 'node:fs';
import { jobs, read, type Record, type Score } from './steering-bites.ts';
import { select, stepOf, type Test } from './steering-bites-checks.ts';
import type { Take } from './steering-bites-film.ts';
import { recover } from './steering-contest.ts';
import { wins } from './steering-two-meals-contest.ts';
import { refill } from './steering-uturn-score.ts';

const worlds = jobs.map(({ seed, bite }, j) => {
  const s: Score = read('score-' + j), t: Record = read('tank-' + j), tests: Test[] = read('checks-' + j);
  assert.deepEqual([t.seed, t.bite, t.steps, t.residual, t.patchRefill], [seed, bite, 96000, 0, refill]);
  assert.equal(s.info.digest, t.digest);
  assert.equal(t.funded, t.delivered + t.prepaid);
  assert.equal(t.births.length - 1 - t.deaths.length, s.info.live);
  assert.deepEqual(tests.map((v) => v.e), select(s));
  for (const test of tests) {
    const { e, intact, repair, n, old, m } = test;
    assert.deepEqual(n, recover(t, e.id));
    assert.deepEqual(n, recover(t, e.root));
    assert.deepEqual(old, recover(t, m.parent));
    assert.deepEqual(n.with(m.index, old[m.index]), old);
    assert.deepEqual(intact, repair);
    if ('tile' in e) {
      assert(e.step - e.exit >= 8 && e.step - e.first <= 170);
      assert.equal(intact.visits[0], e.step - e.first);
      assert.equal(intact.firstAmount, e.amount);
    } else assert(intact.reached && intact.blank >= 256);
    for (const [k, id] of intact.births.entries()) {
      assert.deepEqual([t.births[id].parent, t.births[id].step], [e.id, stepOf(e) + intact.times[k]]);
    }
    if (test.payoff) {
      for (const [a, b] of [[intact, test.undo], [test.fixed, test.fixedUndo]]) {
        const start = 'tile' in e ? a.visits[0] : a.reached;
        assert(start > 0 && a.times.some((t) => t >= start) && !b.dead && !b.times.length);
      }
    }
  }
  const inherited = s.returns.filter((e) => e.root && e.id !== e.root && e.children.length);
  const roles = (visits: boolean) => {
    const subset = tests.filter((x) => ('tile' in x.e) === visits);
    return {
      cases: subset.length,
      reverted: subset.filter((v) => v.kept).length,
      payoff: subset.filter((v) => v.payoff).map((v) => v.e.id),
      movingCost: subset.filter((v) => v.payoff && v.moved && !v.moved.births.length && !v.moved.dead).map((v) =>
        v.e.id
      ),
    };
  };
  return {
    ...s.info,
    uniqueChildren: new Set(inherited.flatMap((e) => e.children)).size,
    uniqueSwimmers: new Set(inherited.map((e) => e.id)).size,
    turnChecks: roles(false),
    visitChecks: roles(true),
  };
});
const films = ['shots-0-14729', 'shots-2-9106'].map((tag) => {
  const takes: Take[] = read(tag);
  for (const v of takes) {
    const lanes = read(v.file);
    assert.equal(lanes.intact.digest, v.summary[0].digest);
    assert.equal(lanes.undo.digest, v.summary[1].digest);
    assert.equal(lanes.clear.digest, v.summary[2].digest);
    assert.deepEqual(v.n.with(v.m.index, v.old[v.m.index]), v.old);
    const row = (read('checks-' + v.j) as Test[]).find((x) => x.e.id === v.id && stepOf(x.e) === v.at);
    if (row) {
      const arms = [row.intact, row.undo, row.clear, row.fixed, row.fixedUndo, ...(row.moved ? [row.moved] : [])];
      assert.deepEqual(arms.map((a) => a.digest), v.summary.map((a) => a.digest));
    }
  }
  return takes.map(({ j, id, at, file, summary }) => ({ j, id, at, file, summary }));
});
const origin = read('origin'), value = read('value');
assert.equal(origin.intact.digest, worlds[2].digest);
const { intact, unpaid, evidence } = value;
const shared = read('shots-2-9106-69116-9627-return').intact;
assert.equal(shared.digest, intact.clip.digest);
assert.equal(shared.bites.length, 12);
assert(shared.bites.every(([step, tile]: number[], i: number) => step === 69138 + i && tile === 909));
assert.equal(shared.bites.reduce((n: number, b: number[]) => n + b[2], 0), 23);
assert.equal(evidence.digests[0], evidence.digests[2]);
assert.equal(evidence.store, 127);
assert.deepEqual(
  intact.path.slice(0, 36).map((a: number[]) => a.slice(0, 3)),
  unpaid.path.slice(0, 36).map((a: number[]) => a.slice(0, 3)),
);
assert.deepEqual(evidence.births[0].map((b: { child: number }) => b.child), [9746]);
assert.equal(evidence.births[1].length, 0);
const races = [2, 4].map((bite) => {
  const a = read('race-2-9106-' + bite);
  assert.deepEqual([a.newNet, a.oldNet], [origin.n, origin.prev]);
  assert.equal(a.records.length, 20);
  for (const [i, r] of a.records.entries()) {
    assert.deepEqual([r.seed, r.bite, r.offset, r.rule, r.newNet, r.oldNet], [
      1 + Math.floor(i / 10),
      bite,
      i % 10,
      refill,
      origin.n,
      origin.prev,
    ]);
    for (const q of [r.natural, r.fixed]) {
      assert.equal(q.won, wins(q));
      assert.equal(q.neutral.residual, 0);
      assert.equal(q.test.residual, 0);
    }
  }
  return { bite, rows: a.rows };
});
const result = { worlds, films, origin, evidence, races };
const file = 'experiments/softroam/steering-bites-results.json';
if (argv[2] === 'export') writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
assert.deepEqual(result, JSON.parse(readFileSync(file, 'utf8')));
console.log('Verified eight worlds, all recorded interventions and forty matched placements.');
