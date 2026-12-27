/** Keep a fixed camera during the reversals so the path can be seen without trails. */
import { strict as assert } from 'node:assert';
import { dir, read, type Record, save } from './steering-bites.ts';
import { swim, type Take } from './steering-bites-film.ts';
import { type Footage, stationary } from './steering-window.ts';

const family: Take[] = read('shots-0-14729'), first = family[0];
const records: Record = read('tank-0');
const line = family.filter((v) => 'side' in v.e);
const degree = (u: number) => Math.round(360 * u / 1024);
assert.equal(line.length, 6);
line.forEach((v, i) => {
  assert.deepEqual(v.n, first.n);
  if (i) assert.equal(records.births[v.id].parent, line[i - 1].id);
});
const ancestry = {
  id: first.id,
  seed: 1,
  start: 0,
  scale: 88,
  swim: true,
  left: swim(first.m.parent, first.old, -1),
  right: swim(first.id, first.n, -1),
  heading: 'A glimpse on the left',
  sub: 'Four steps with food, then the same empty water.',
  labels: ['Parent 14561', 'Daughter 14729'],
  note:
    'This is the controlled swim. A single copying error strengthened feedback from 63 to 79. Both swimmers start with empty signals. In the next six scenes, follow successive generations in the development tank. On the right we restore 63 after the cue disappears.',
};
function pair(
  tag: string,
  v: Take,
  mode: 'undo' | 'moved' | 'clear',
  length: number,
  heading: string,
  sub: string,
  note: string,
) {
  const clips = read(v.file);
  assert(v.file.startsWith(tag + '-'));
  const a: Footage = clips.intact, b: Footage = clips[mode];
  assert.equal(a.digest, v.summary[0].digest);
  assert.equal(b.digest, v.summary[mode === 'undo' ? 1 : mode === 'moved' ? 5 : 2].digest);
  const lanes = length ? stationary(a, b, v.id, length) : { left: a, right: b, scale: 50 };
  return {
    ...lanes,
    id: v.id,
    seed: v.seed,
    start: v.begin,
    labels: ['Intact', mode === 'undo' ? 'Weight reverted' : mode === 'clear' ? 'Signals cleared' : 'Food moved'],
    heading,
    sub,
    note,
  };
}
const descriptions = [
  ['The first carrier', '14729 curves back. Her parent’s weight also allows a shorter turn.'],
  ['The first daughter', '14955 turns farther with the stronger feedback. Neither version divides here.'],
  ['A close call', '15278 still turns 134° on the right, just under the 135° cutoff.'],
  ['Turning the other way', '15312 sees food on the right. Both versions later divide.'],
  ['The clearest difference', '15591 curves back to the meal. Its other self carries on.'],
  ['Another near miss', '15611 still turns 134° on the right. Neither version finds a meal here.'],
];
const tag = 'shots-0-14729';
const turns = line.map((v, i) => {
  const [a, b] = v.summary;
  return pair(
    tag,
    v,
    'undo',
    i === 4 ? 106 : 81,
    descriptions[i][0],
    descriptions[i][1],
    'Generation ' + (i + 1) + ' of six. This is the first detected U-turn of swimmer ' + v.id + '. At step ' +
      v.at + ' both feelers read zero. In the next 60 steps, the maximum turn toward the cue is ' + degree(a.max) +
      '° intact and ' + degree(b.max) +
      '° after restoring the ancestral weight. The frame shows the turn. The full 170 steps after cue loss yield ' +
      a.kids.length + ' direct births intact and ' + b.kids.length +
      ' with the earlier weight. The next generation in the sequence can be born at another time.',
  );
});
const x = family.find((v) => v.at === 90386)!, y = family.find((v) => v.at === 90547)!;
const extras = [
  pair(
    tag,
    x,
    'undo',
    0,
    'The parent returns',
    '14955 leaves a tile and eats there again 52 steps later.',
    'No food landed on this tile between bites. The parent divides one step after the return. Restoring the earlier weight just after the last bite of the first visit prevents the return, but leaves a division elsewhere 109 steps later.',
  ),
  pair(
    tag,
    x,
    'moved',
    0,
    'Take the leftovers away',
    'Only the food left on that one tile moves across the tank.',
    'The parent has no offspring in this version. Moving the remaining 38 units also changes the food signals. It cannot isolate the nutritional effect from steering.',
  ),
  pair(
    tag,
    y,
    'undo',
    0,
    'Her daughter comes back too',
    '15278 leaves a different tile and eats there again 115 steps later.',
    'The daughter divides 20 steps after her return. Reverting the weight at the end of the first visit prevents the return and division in this window, even at equal full thrust.',
  ),
  pair(
    tag,
    y,
    'moved',
    0,
    'A different route still works',
    'Moving the 36 remaining units leaves the birth intact.',
    'The inherited change mattered to the path. The leftover meal was dispensable in this particular encounter. Swimmer 15278 takes 69 units from other tiles and divides four steps earlier.',
  ),
];
const more = 'shots-2-9106';
const family2: Take[] = read(more);
const cue = family2.find((r) => r.id === 9627 && 'side' in r.e)!;
const visit = family2.find((r) => r.id === 9627 && 'tile' in r.e)!;
const early = family2.find((r) => r.id === 9106)!;
const later = family2.find((r) => r.id === 9746)!;
const base = pair(
  more,
  cue,
  'undo',
  108,
  'The second mouthful',
  'Both reach the tile. Watch who comes back for the rest.',
  'Seed 1, two units per bite. On the left, 9627 eats 12 units from one tile, leaves and returns to eat the other 23. It divides at step 69,173. Reverting a single inherited weight when both feelers go blank still allows a bend of 134 degrees. That swimmer eats 16 units on its first pass and does not return within the window.',
);
const ancestor = {
  ...ancestry,
  id: 9106,
  heading: 'One change in a different family',
  sub: 'The feedback from signal A back to itself rises from 63 to 79.',
  labels: ['Parent 8690', 'Daughter 9106'],
  left: swim(8690, early.old, -1),
  right: swim(9106, early.n, -1),
  note:
    'These are recovered networks in the same empty tank after the strip goes away. The new weight appeared at step 64,903. The same change appeared in a different network on this development seed with four-unit bites.',
};
const innovator = pair(
  more,
  early,
  'undo',
  86,
  'The first carrier in the tank',
  '9106 and the same swimmer with its earlier feedback.',
  'Both versions begin with identical signals. The maximum turn toward the cue is ' +
    degree(early.summary[0].max) + '° intact and ' + degree(early.summary[1].max) +
    '° reverted. Neither divides here.',
);
const daughter = pair(
  more,
  later,
  'undo',
  86,
  'Her daughter turns too',
  '9746 inherited the network intact. This time the cue is on the right.',
  'The chain is 9106, 9218, 9627, 9746. Neither version of 9746 divides in these 170 steps. The lineage eventually goes extinct.',
);
const remove = pair(
  more,
  visit,
  'undo',
  96,
  'After the first visit',
  'Restore the earlier weight after the first six bites. No other state changes.',
  'On the original path 9627 returns after 22 steps. With the old feedback the swimmer never takes that second meal. The same result holds when both versions use full thrust.',
);
const redirect = pair(
  more,
  visit,
  'moved',
  96,
  'Move the remaining food',
  'Only the 23 units left on that one tile move across the tank.',
  'The right side produces zero direct births in 170 steps. Moving food changes its sensory cue as well as its nutritional value.',
);
const { intact, unpaid, evidence } = read('value');
assert.equal(evidence.units, 23);
const value = {
  ...base,
  ...stationary(intact.clip, unpaid.clip, 9627, 110),
  start: evidence.begin,
  heading: 'Same swim, same bites',
  sub: 'On the right the second meal goes back into the reservoir after the last bite.',
  labels: ['Meal retained', 'Meal deducted'],
  note:
    'The swimmer has already swallowed all 23 remaining units at step 69,149. On the right we subtract just those units from its store and put them back in the reservoir. The previous food and sensory history are unchanged. The positions match through step ' +
    evidence.matchUntil + '.',
};
const scenes = [base, ancestor, innovator, remove, redirect, value, daughter, ancestry, ...turns, ...extras];
save('notes', {
  record: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13],
  halfSpeed: [0],
  title: 'A SECOND MOUTHFUL',
  context: 'DEVELOPMENT SEED 1',
  method:
    'Selected examples. The first seven comparisons use two units per bite. Then the original four-unit setting shows six consecutive members of another family. The weight is restored at the first blank reading of each turn or immediately after the last bite of a first visit. Each clip has its own clock. The panels compare starting from the same physical history, with one change on the right. Controlled swims only show the inherited ability.',
});
save('scenes', scenes);
