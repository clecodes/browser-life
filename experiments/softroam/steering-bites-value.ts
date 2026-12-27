/** Isolate the nutrition from a particular return, preserving every sensory reading up to swallowing. */
import { strict as assert } from 'node:assert';
import { read, type Record, save, tank } from './steering-bites.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
import { tileOf } from './steering-two-meals.ts';
import { camera } from './steering-window.ts';

const t: Record = read('tank-2'), w = tank(t.seed, t.bite), id = 9627;
const event = t.returns.find((e) => e.id === id && e.first === 69116)!;
assert.deepEqual([event.left, event.tile, event.step], [23, 909, 69138]);
const begin = 69080, end = event.first + 170;
while (w.step < begin) {
  w.stepOnce();
  if (w.step % 128 === 0) w.checkInvariants();
}
const c = find(w, id), view = { x: 13, y: 14, wide: true, follow: false };
function record(mode: 'intact' | 'unpaid' | 'repair') {
  let total = 0, count = 0, store = 0, applied = false;
  const path: number[][] = [];
  const clip = camera(w, view, id, end - begin, (a) => {
    if (a.step < event.step || !a.alive[c] || a.cid[c] !== id) return;
    const ate = a.ateFromGround(c);
    if (ate && !applied) {
      assert.equal(tileOf(a, c), event.tile);
      assert.equal(a.step, event.step + count);
      total += ate;
      count++;
      if (total === event.left) {
        assert.equal(a.food[event.tile], 0);
        store = a.store[c];
        assert(store - total >= a.cfg.minStore);
        if (mode !== 'intact') {
          a.store[c] -= total;
          a.reservoir += total;
          a.checkInvariants();
          if (mode === 'repair') {
            a.store[c] += total;
            a.reservoir -= total;
          }
        }
        applied = true;
      }
    }
    path.push([a.step, a.x[c], a.y[c], a.store[c], ate]);
  });
  assert(applied && count === 12);
  return { clip, path, count, store, total };
}
const intact = record('intact'), unpaid = record('unpaid'), restore = record('repair');
assert.deepEqual(restore, intact);
const check = copy(w);
check.advance(end - begin);
check.checkInvariants();
assert.equal(check.digest(), intact.clip.digest);
const equalPath: number[] = [];
for (const [i, [s, x, y]] of intact.path.entries()) {
  if (unpaid.path[i]?.[1] !== x || unpaid.path[i]?.[2] !== y) break;
  equalPath.push(s);
}
const evidence = {
  id,
  begin,
  end,
  event,
  units: intact.total,
  count: intact.count,
  store: intact.store,
  matchUntil: equalPath.at(-1),
  births: [intact.clip.births, unpaid.clip.births],
  digests: [intact, unpaid, restore].map((a) => a.clip.digest),
};
save('value', { intact, unpaid, evidence });
console.log(evidence);
