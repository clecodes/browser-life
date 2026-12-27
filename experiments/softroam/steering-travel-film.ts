/** Matched interventions on a development family on the one-tile path. */
import { strict as assert } from 'node:assert';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { PULSE_W } from '../../apps/lab/src/softroam/kernel.ts';
import { find } from './steering-two-meals-encounters.ts';
import { recover } from './steering-contest.ts';
import { camera } from './steering-window.ts';
import { bend } from './steering-memory.ts';
import { name, rate, read, save, schedule, type Travel } from './steering-travel.ts';
import { argv } from 'node:process';
const t: Travel = read(name(1, 1)), root = 3616, child = 3690;
const parent = recover(t, 3435), newborn = recover(t, root);
assert.deepEqual(newborn.with(10, 0), parent);
assert.deepEqual(newborn, recover(t, child));
const openings = rate(t).sequences.filter((s) =>
  s.a.fresh && s.b.fresh && s.changed && (s.a.id === child || s.b.id === child)
);
assert.equal(openings.length, 2);
const episodes = openings.flatMap((s) => [s.a, s.b]);
assert.deepEqual(episodes.map((e) => t.drops[e.drop].part), [1, 2, 3, 4]);
assert(episodes.every((e) => t.drops[e.drop].born === 21960));
const families = [root, child, 3699, 3719, 3728].map((id) => {
  const ids = new Set([id]);
  for (let i = id + 1; i < t.births.length; i++) if (ids.has(t.births[i].parent)) ids.add(i);
  const living = t.samples.at(-1)!.live.filter((i) => ids.has(i)).length;
  return {
    id,
    birth: t.births[id],
    net: recover(t, id),
    descendants: ids.size - 1,
    living,
    lastDeath: living ? null : Math.max(...t.deaths.filter((e) => ids.has(e[0])).map((e) => e[1])),
  };
});
const altered = new Map<string, number[]>([
  ['intact', newborn],
  ['undo', parent],
  ['repair', newborn],
  ['sight', newborn.with(33, 0).with(34, 0)],
  ['feedback', newborn.with(12, 0)],
  ['exit', newborn.with(32, 0)],
]);
const w = steeringWorld(1, 48, .3, true, false, 2000, 'short', 1, schedule(1));
const moments = [[t.births[root].step, root, 650], [21961, root, 300], [22031, child, 230], [22192, 3719, 100]];
const clips = [], checks = new Map<number, number>();
const count = (id: number, start: number, span: number) => {
  const kin = new Set([id]);
  const kids = [];
  for (let i = id + 1; i < t.births.length; i++) {
    const b = t.births[i];
    if (b.step > start && b.step <= start + span && kin.has(b.parent)) {
      kin.add(i);
      kids.push(i);
    }
  }
  return kids;
};
function advance(end: number) {
  while (w.step < end) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    if (checks.has(w.step)) assert.equal(w.digest(), checks.get(w.step));
  }
}
for (const [at, id, span] of moments) {
  advance(at);
  const c = find(w, id), n = recover(t, id);
  assert.deepEqual(n, Array.from(w.pulseW.subarray(c * PULSE_W, (c + 1) * PULSE_W)));
  const frame = { x: 54, y: 10, follow: at === t.births[root].step };
  const arms = Object.fromEntries([...altered].map(([mode, mask]) => {
    const net = n.map((z, i) => mask[i] === newborn[i] ? z : mask[i]);
    const clip = camera(w, frame, id, span, (v, dt) => {
      if (dt) return;
      if (mode === 'repair') v.setPulse(c, n.with(10, 0));
      v.setPulse(c, net);
    });
    return [mode, clip];
  }));
  assert.deepEqual(arms.repair, arms.intact);
  assert.deepEqual(arms.intact.births.map((b) => b.child), count(id, at, span));
  checks.set(at + span, arms.intact.digest);
  const outcomes = Object.fromEntries(
    Object.entries(arms).map(([key, v]) => [key, { births: v.births, deaths: v.deaths, digest: v.digest }]),
  );
  console.log(
    at,
    id,
    Object.entries(arms).map(([k, v]) => [k, v.births.length, v.births.filter((b) => b.parent === id).length].join('/'))
      .join(' '),
  );
  clips.push({ at, id, span, outcomes });
  save('clip-' + at, arms);
}
advance(Math.max(...checks.keys()));
w.checkInvariants();
const still = [3435, root, child, 3719, 3728].map((id) => ({ id, turn: bend(recover(t, id), 0, false) }));
save('family', { families, episodes, still, clips, parent, newborn, world: t.digest });
console.log(families.map((v) => [v.id, v.descendants, v.living, v.lastDeath]), still);
if (argv[2] === 'end') {
  const a = steeringWorld(1, 48, .3, true, false, 2000, 'short', 1, schedule(1));
  while (a.step < t.births[root].step) a.stepOnce();
  a.setPulse(find(a, root), parent);
  const kin = new Set([root]);
  let lastDeath = 0;
  while (a.step < t.steps) {
    a.stepOnce();
    if (a.step % 128 === 0) a.checkInvariants();
    for (const e of a.events.deaths) if (kin.has(e.cid)) lastDeath = a.step;
    a.events.births.forEach((c, i) => {
      if (kin.has(a.events.birthParents[i])) kin.add(a.cid[c]);
    });
    if (a.step === t.births[root].step + 650) assert.equal(a.digest(), clips[0].outcomes.undo.digest);
  }
  a.checkInvariants();
  let living = 0;
  for (let c = 0; c < a.cap; c++) if (a.alive[c] && kin.has(a.cid[c])) living++;
  const result = { births: kin.size - 1, living, lastDeath, residual: a.census().residual, digest: a.digest() };
  save('reverted', result);
  console.log('reverted', result);
}
