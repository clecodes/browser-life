/** Show the first pre-specified example. No changes feed back into the scorer. */
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { dir, report, tank } from './steering-uturn.ts';
import { edit, type Mode, world } from './steering-uturn-score.ts';
import { find } from './steering-two-meals-encounters.ts';
import { bend } from './steering-memory.ts';
import { camera, stationary } from './steering-window.ts';
import { samples } from './steering-two-meals.ts';
import { recover } from './steering-contest.ts';

type Case = ReturnType<typeof report>['tests'][number];
const list = Array.from({ length: 16 }, (_, i) => report(i).tests.map((v) => ({ i, v }))).flat();
const first = list.find(({ v }) => v.benefit) ?? list.find(({ v }) => v.genetic) ?? list[0];
assert(first, 'No case to show');
export function controlled(id: number, n: number[], side: number) {
  const path: number[][] = [];
  const units = bend(n, side, false, path);
  const x0 = 8.4, y0 = 6.5 + side * 1.5;
  return {
    units,
    births: [],
    frames: path.map(([x, y], step) => ({
      step,
      cells: [[id, x / 1024 - x0, y / 1024 - y0, 1]],
      food: step < 4 ? [7, 8, 9, 10].map((u) => [u + .5 - x0, 6.5 + side - y0, 34]) : [],
    })),
  };
}
const worlds = new Map<number, ReturnType<typeof world>>();
function scene(i: number, v: Case) {
  const t = tank(i), { seed } = t, { h, m, n, old } = v, { id, start, root, side } = h;
  const path = [id];
  while (path[0] !== root) path.unshift(t.births[path[0]].parent);
  const w = worlds.get(i) ?? world(seed), begin = Math.max(t.births[id].step, start - 14);
  assert(w.step <= begin);
  worlds.set(i, w);
  while (w.step < begin) {
    w.stepOnce();
    if (!(w.step % 128)) w.checkInvariants();
  }
  const c = find(w, id), center = { x: w.x[c] >>> 10, y: w.y[c] >>> 10, wide: true, follow: true };
  function lane(mode: Mode) {
    const shot = camera(w, center, id, start + 170 - begin, (a) => {
      if (a.step === start - 1) {
        const [l, r] = samples(a, c);
        assert(side === -1 ? a.food[l] && !a.food[r] : a.food[r] && !a.food[l]);
      }
      if (a.step === start) edit(a, c, mode, n, old);
    });
    assert.equal(shot.digest, v[mode].digest);
    assert.deepEqual(
      shot.births.filter((b) => b.step > start && b.parent === id).map((b) => b.child),
      v[mode].births,
    );
    return shot;
  }
  const intact = lane('intact'), undo = lane('undo'), clear = lane('clear'), repair = lane('repair');
  assert.deepEqual(intact, repair);
  const base = { seed: i + 1, start: begin, id, scale: 48, left: intact };
  const note = 'World ' + (i + 1) + ' in draw order, seed ' + seed + '. Swimmer ' + id +
    ' inherited the exact network from ' + root + ' through ' + (path.length - 1) +
    (path.length === 2 ? ' birth. At step ' : ' births. At step ') + start +
    ' both feelers read zero. We change one weight on the right, keeping the existing signals and every neighbor. Over the next 170 steps the focal swimmer has ' +
    v.intact.births.length +
    (v.intact.births.length === 1 ? ' direct birth on the left and ' : ' direct births on the left and ') +
    v.undo.births.length +
    ' on the right. The counters also include other births in the family.';
  const first = {
    ...base,
    ...stationary(
      structuredClone(intact),
      structuredClone(undo),
      id,
      Math.min(185, start - begin + Math.max(78, ...v.intact.births.map((j) => t.births[j].step - start + 13))),
    ),
    heading: 'After the glimpse',
    sub: 'Watch the same swimmer as the food leaves both feelers.',
    note,
    labels: ['Inherited', 'Weight reverted'],
  };
  const reset = {
    ...base,
    right: clear,
    heading: 'One instant without memory',
    sub: 'On the right both signals are cleared once. The network stays intact.',
    note: 'The intervention happens at step ' + start +
      '. Food can come into view again. Maximum turn toward the cue in 60 steps was ' +
      Math.round(v.intact.max * 360 / 1024) + '° intact and ' + Math.round(v.clear.max * 360 / 1024) +
      '° after the reset.',
    labels: ['Intact', 'Signals cleared'],
  };
  const restored = {
    ...base,
    right: repair,
    heading: 'The same path returns',
    sub: 'On the right the earlier weight is restored, then the mutation is put back.',
    note:
      'The replay reproduces every frame, all births and the final tank digest. It checks the intervention machinery. The same tank is counted only once.',
    labels: ['Intact', 'Repaired'],
  };
  const parent = controlled(m.parent, old, side), daughter = controlled(root, n, side);
  const ancestry = {
    seed: i + 1,
    id: root,
    swim: true,
    start: 0,
    scale: 88,
    left: parent,
    right: daughter,
    heading: 'A single copying error',
    sub: 'Four steps of food on one side, then empty water.',
    note: 'Parent ' + m.parent + ' and newborn ' + root + ' differ at weight ' + m.index + ' (' + old[m.index] +
      ' to ' + n[m.index] +
      '). Both begin with empty signals. The next swimmer in the film has inherited this same wiring.',
    labels: ['Parent ' + m.parent, 'Newborn ' + root],
  };
  const descendant = {
    ...ancestry,
    heading: 'Inherited across ' + (path.length - 1) + ' births',
    left: daughter,
    right: controlled(id, recover(t, id), side),
    labels: ['First carrier', 'Descendant ' + id],
    note: 'The same short cue is given to each swimmer separately. The family path is ' + path.join(' → ') +
      '. Identical movement here cannot show a competitive advantage.',
  };
  console.log(i + 1, id, root, path, first.note);
  return [first, ancestry, descendant, reset, restored] as const;
}
const [opening, ancestry, descendant, reset, restored] = scene(first.i, first.v);
assert.equal(opening.id, 10827);
const clips = [
  {
    ...opening,
    heading: 'The birth comes first',
    sub: 'The weight affects both outcomes. The swimmer divides before completing the turn.',
    note: opening.note +
      ' The birth is 22 steps after cue loss. The first quarter turn takes 35 steps, and the full reversal takes 48.',
  },
  ancestry,
  descendant,
  reset,
  restored,
];
const captions = new Map([
  [10899, [
    'A later member of the family',
    'This swimmer turns the other way and divides 59 steps after crossing 135°.',
  ]],
  [7679, ['A parent turns back', 'The reverted swimmer still bends 134°. The left swimmer goes on to divide.']],
  [7743, [
    'The daughter turns left',
    'Born in the previous scene, 7743 inherited the same weights and also turns back.',
  ]],
]);
for (const { i, v } of list.filter((x) => x.v.benefit && x !== first)) {
  const [s] = scene(i, v);
  const [heading, sub] = captions.get(s.id)!;
  clips.push({ ...s, heading, sub });
}
// Post-hoc illustration of the same cue assay in the recorded pedigree. No scores change.
const family = tank(13);
for (
  const [id, heading, sub, note] of [
    [
      3566,
      'An ability appears',
      'A cue on the right. Only the daughter keeps turning once it is gone.',
      'The new right input strengthens the turn after cue loss from zero to 97 degrees. All 278 swimmers alive at the final census descend from 3566. Only 106 then pass the two-sided test.',
    ],
    [
      4520,
      'The response fades',
      'Later on this branch the right response drops from 97 degrees to 8.',
      'A new direct connection from the right feeler to the motor changes the swim. The sensory connection inherited from 3566 is still present.',
    ],
    [
      7473,
      'A different change brings it back',
      'The rightward turn after cue loss grows from 8 degrees to 133.',
      'Stronger feedback restores the two-sided response. Swimmer 7473 is the parent of 7679 in scene 7. This branch eventually dies out. These three scenes were selected after inspecting the saved pedigree.',
    ],
  ] as const
) {
  const { parent } = family.births[id];
  clips.push({
    ...ancestry,
    seed: 14,
    id,
    heading,
    sub,
    note,
    labels: ['Parent ' + parent, 'Newborn ' + id],
    left: controlled(parent, recover(family, parent), 1),
    right: controlled(id, recover(family, id), 1),
  });
}
const info = {
  title: 'AFTER A GLIMPSE',
  context: '16 FRESH WORLDS',
  method:
    'The opening case follows the locked selection rule. Scenes 6–8 show the other cases where the same edit removed a turn above the cutoff and a birth. The final three scenes illustrate a pedigree selected after inspection. The two lanes in the live scenes start from the same complete tank. Controlled swims remove other swimmers, wear and interruptions. A successful encounter can depend on chance placement.',
};
for (const [file, data] of [['notes', info], ['scenes', clips]]) {
  writeFileSync(dir + file + '.json', JSON.stringify(data) + '\n');
}
