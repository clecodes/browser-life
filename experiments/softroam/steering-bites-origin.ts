/** Swap the novel self-connection at its original birth, before the descendants' surroundings diverge. */
import { strict as assert } from 'node:assert';
import { read, type Record, save, tank } from './steering-bites.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
import { recover } from './steering-contest.ts';
import { bend, carried } from './steering-memory.ts';
const t: Record = read('tank-2'), w = tank(t.seed, t.bite), root = 9106;
const m = t.births[root], n = recover(t, root), prev = recover(t, m.parent);
assert.deepEqual(n.with(1, 63), prev);
assert.equal(n[1], 79);
assert(!carried(prev) && carried(n));
for (const id of [9218, 9627, 9746]) assert.deepEqual(recover(t, id), n);
while (w.step < m.step) {
  w.stepOnce();
  if (w.step % 128 === 0) w.checkInvariants();
}
const c = find(w, root);
assert(w.events.births.includes(c));
const undo = copy(w);
undo.setPulse(c, prev);
w.setPulse(c, prev);
w.setPulse(c, n);
function trace(a: typeof w) {
  const ids = new Set([root]), births: number[][] = [];
  let last = 0;
  while (a.step < t.steps) {
    a.stepOnce();
    if (a.step % 128 === 0) a.checkInvariants();
    for (const d of a.events.deaths) if (ids.has(d.cid)) last = a.step;
    a.events.births.forEach((q, i) => {
      const j = a.events.birthParents[i];
      if (ids.has(j)) {
        ids.add(a.cid[q]);
        births.push([a.step, j, a.cid[q]]);
      }
    });
  }
  a.checkInvariants();
  assert.equal(a.census().residual, 0);
  return {
    births,
    last,
    living: Array.from(a.cid).filter((k, i) => a.alive[i] && ids.has(k)),
    digest: a.digest(),
  };
}
const intact = trace(w), lost = trace(undo);
assert.equal(intact.digest, t.digest);
const turns = [prev, n].map((v) => [-1, 1].map((side) => [bend(v, side, false), bend(v, side, true)]));
save('origin', { root, m, n, prev, intact, lost, turns });
console.log({ turns }, [intact, lost].map((x) => [x.births.length, x.living.length, x.last]));
