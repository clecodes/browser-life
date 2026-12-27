/** Follow two observed feeding lines with surviving descendants. Replay every intervention from identical physical state. */
import { argv } from 'node:process';
import { strict as assert } from 'node:assert';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { copy, find } from './steering-two-meals-encounters.ts';
import { name, rate, read, save, schedule, type Travel } from './steering-travel.ts';
import { camera } from './steering-window.ts';
import { traits } from './steering-refills.ts';
import { carried } from './steering-memory.ts';

const options = [[1, -2, 14729, 15312, 15591, 15611, 15619], [2, -3, 11632, 12231, 12467, 12487]];
const [seed, d, root, ...line] = options[+argv[2]];
const t: Travel = read(name(seed, d)), { nets, masks } = traits(t);
const mutation = t.births[root], previous = nets[mutation.parent], j = mutation.index;
assert.deepEqual(nets[root].with(j, previous[j]), previous);
assert(!masks[mutation.parent]);
assert(masks[root]);
const sequences = rate(t).sequences.filter((s) =>
  s.a.fresh && s.b.fresh && s.changed && line.includes(s.a.id) && line.includes(s.b.child)
);
assert.equal(sequences.length, line.length - 2);
const event = sequences[0], patch = t.drops[event.a.drop], at = patch.born + 1;
const ids = [];
for (let p = line.at(-1)!; p; p = t.births[p].parent) ids.unshift(p);
assert(ids.includes(root));
assert.deepEqual(ids.slice(-line.length), line);
assert(ids.slice(ids.indexOf(root)).every((k) => masks[k]));
const pedigree = ids.map((id) => ({ id, ...t.births[id], mode: masks[id] }));
const net = nets[line[0]];
for (const id of line) assert.deepEqual(nets[id], net);
const change = (n: number[]) => n.with(j, previous[j]);
const w = steeringWorld(seed, 48, .3, true, false, 2000, 'short', 1, schedule(d));
const check = new Map<number, number>();
function advance(step: number) {
  while (w.step < step) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    if (check.has(w.step)) assert.equal(check.get(w.step), w.digest());
  }
}
advance(mutation.step);
const old = copy(w), slot = find(w, root);
assert(w.events.births.includes(slot));
old.setPulse(slot, previous);
w.setPulse(slot, previous);
w.setPulse(slot, nets[root]);
const altered = new Set([root]);
const clips = [];
for (const [start, id] of [[at, line[0]], ...line.slice(1, -1).map((k) => [t.births[k].step, k])]) {
  advance(start);
  const c = find(w, id), span = at + 300 - start;
  const point = { x: patch.x, y: patch.y, follow: true };
  const arms = Object.fromEntries(
    ([
      ['intact', net],
      ['undo', change(net)],
      ['repair', net],
      ['blind', net.with(3, 0).with(4, 0).with(13, 0).with(14, 0).with(33, 0).with(34, 0)],
      ['full', net.slice().fill(0, 20, 30).with(20, 64)],
      ['undoFull', change(net).fill(0, 20, 30).with(20, 64)],
    ] as const).map(([key, v]) => {
      const result = camera(w, point, id, span, (world, i) => {
        if (i) return;
        if (key === 'repair') world.setPulse(c, change(net));
        world.setPulse(c, v as number[]);
      });
      return [key, result] as const;
    }),
  );
  assert.deepEqual(arms.intact, arms.repair);
  check.set(start + span, arms.intact.digest);
  const outcome = Object.fromEntries(
    Object.entries(arms).map(([k, a]) => [k, {
      births: a.births.length,
      direct: a.births.filter((b) => b.parent === id).length,
      digest: a.digest,
    }]),
  );
  clips.push({ id, start, outcome });
  save('clip-' + start, arms);
  console.log(start, id, Object.entries(outcome).map(([k, a]) => [k, a.births, a.direct].join('/')).join(' '));
}
advance(t.steps);
w.checkInvariants();
assert.equal(w.digest(), t.digest);
while (old.step < t.steps) {
  old.stepOnce();
  if (old.step % 128 === 0) old.checkInvariants();
  old.events.births.forEach((c, i) => {
    if (altered.has(old.events.birthParents[i])) altered.add(old.cid[c]);
  });
}
old.checkInvariants();
const living = (id: number) => {
  const kin = new Set([id]);
  for (let i = id + 1; i < t.births.length; i++) if (kin.has(t.births[i].parent)) kin.add(i);
  return { births: kin.size - 1, living: t.samples.at(-1)!.live.filter((i) => kin.has(i)).length };
};
const loss = {
  births: altered.size - 1,
  living: Array.from(old.cid).filter((id) => altered.has(id)).length,
  digest: old.digest(),
  residual: old.census().residual,
};
const data = {
  seed,
  d,
  root,
  line,
  mutation,
  previous,
  innovator: nets[root],
  pedigree,
  net,
  lostMemory: !carried(change(net)),
  sequences,
  at,
  clips,
  intact: living(root),
  descendant: living(line.at(-1)!),
  loss,
  digest: w.digest(),
  residual: w.census().residual,
};
console.log(root, data.lostMemory, data.intact, data.descendant, loss);
save('check-' + root, data);
