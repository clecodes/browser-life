/** Did a retained signal actually change this observed turn? All interventions on seed 1 only. */
import { strict as assert } from 'node:assert';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
import { samples, tileOf } from './steering-two-meals.ts';
import { camera } from './steering-window.ts';
import { disk } from './steering-refills.ts';
import { read, save, schedule } from './steering-travel.ts';
const w = steeringWorld(1, 48, .3, true, false, 2000, 'short', 1, schedule(-2));
const id = 15591, start = 92523, span = 170, s = read('check-14729');
assert.deepEqual(s.previous, s.net.with(1, 63));
assert.deepEqual(s.net, s.innovator);
while (w.step < start) {
  w.stepOnce();
  if (w.step % 128 === 0) w.checkInvariants();
}
const c = find(w, id), view = { x: 60, y: 13, wide: true };
assert(w.events.births.includes(c));
const v = copy(w), readings = [], resets = [];
for (let dt = 0; dt <= 99; dt++) {
  const tiles = samples(v, c), food = tiles.map((k) => v.food[k]);
  const a = v.sigA[c];
  readings.push({ dt, a, food, tiles, heading: v.heading[c], tile: tileOf(v, c), bite: v.ateFromGround(c) });
  if (a && !food[0] && !food[1] && dt < 99) {
    const fork = copy(v);
    fork.sigA[c] = 0;
    let ate = 0, births = 0;
    while (fork.step < start + span) {
      fork.stepOnce();
      if (fork.cid[c] === id && tileOf(fork, c) === s.sequences[0].b.tile) ate += fork.ateFromGround(c);
      if (fork.events.birthParents.includes(id)) births++;
    }
    fork.checkInvariants();
    resets.push({ dt, ate, births });
  }
  if (dt < 99) v.stepOnce();
}
const at = resets[0]?.dt;
const clips = Object.fromEntries(['intact', 'undo', 'repair', 'missing', 'clear'].map((mode) => {
  let moved = false;
  const clip = camera(w, view, id, span, (world, i) => {
    if (!i && (mode === 'undo' || mode === 'repair')) world.setPulse(c, s.previous);
    if (!i && mode === 'repair') world.setPulse(c, s.net);
    if (mode === 'clear' && i === at) world.sigA[c] = 0;
    if (mode === 'missing') {
      for (const p of world.events.portions) {
        if (p.born === 92520 && p.part === 1) {
          assert.equal(p.units, 200);
          assert.equal(p.radius, 1);
          const other = disk(p.x + 32, p.y);
          disk(p.x, p.y).forEach((tile, j) => {
            assert(world.food[tile] >= 40);
            world.food[tile] -= 40;
            world.food[other[j]] += 40;
          });
          moved = true;
        }
      }
    }
  });
  if (mode === 'missing') assert(moved);
  return [mode, clip] as const;
}));
assert.deepEqual(clips.intact, clips.repair);
w.advance(span);
w.checkInvariants();
assert.equal(w.digest(), clips.intact.digest);
assert.deepEqual(clips.intact.births.map((b) => b.child), [15611, 15619, 15622]);
save('close', clips);
save('readings', { readings, resets });
console.log('sensed', readings.filter((r) => r.food.some(Boolean)).map((r) => r.dt).join(','));
console.log('resets', resets.length, resets.map((r) => [r.dt, r.ate, r.births].join('/')).join(' '));
console.log(Object.entries(clips).map(([k, a]) => [k, a.births.length]));
