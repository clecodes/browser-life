/** Render synchronized recorded paths. Intro uses the previous standard blank swim. */
import { strict as assert } from 'node:assert';
import { read, save } from './steering-travel.ts';
import { bend } from './steering-memory.ts';
const family = read('family');
function blank(id: number, net: number[]) {
  const path: number[][] = [];
  const turn = bend(net, 0, false, path);
  assert.equal(turn, family.still.find((e: { id: number }) => e.id === id).turn);
  return {
    births: [],
    frames: path.map(([x, y], step) => ({ step, cells: [[id, x / 1024 - 8.7, y / 1024 - 5, 1]], food: [] })),
  };
}
function example(
  seed: number,
  id: number,
  start: number,
  opening: number,
  mode: string,
  heading: string,
  sub: string,
  note: string,
  right: string,
) {
  const clips = read('clip-' + start);
  assert.deepEqual(clips.intact, clips.repair);
  return {
    seed,
    id,
    start,
    opening,
    heading,
    sub,
    note,
    labels: ['Inherited network', right],
    left: clips.intact,
    right: clips[mode],
  };
}
const start = 21961;
const first = example(
  1,
  3616,
  start,
  start,
  'undo',
  'Four meals in four places',
  'Each new portion lands one tile to the right. Watch the family arrive from above.',
  'Swimmer 3616 divides at +70. Its daughter 3690 divides at +133 and +231 on successive fresh portions. Daughter 3719 then divides on the fifth portion at +293. There are also births away from those four meals. On the right the original input to signal B is restored in 3616 at the opening. Both tanks keep all neighbors and the same food rules.',
  'Earlier input restored',
);
const origin = {
  seed: 1,
  id: 3616,
  start: 0,
  scale: 103,
  swim: true,
  empty: true,
  heading: 'A bend without a food cue',
  sub: 'The parent and its copy start in the same direction. One copying error separates them.',
  note:
    'A constant input to signal B changed from zero to −16. Feedback and a connection from B to the motor were already present. This simple comparison removes food, other swimmers and signal interruptions. In the real tank the signal is interrupted, so a bend can alternate with a straighter swim.',
  labels: ['Parent 3435', 'Innovator 3616'],
  left: blank(3435, family.parent),
  right: blank(3616, family.newborn),
};
const daughter = example(
  1,
  3690,
  22031,
  start,
  'undo',
  'One daughter, two outcomes',
  'The same newborn starts in the same place. On the right, one inherited input is set back to zero.',
  'On the left, 3690 has three daughters in 230 steps. Those daughters produce two more births. On the right, the newborn has none. The camera stays on the patch. Both bodies use the same thrust.',
  'Input removed',
);
const late = example(
  1,
  3719,
  22192,
  start,
  'undo',
  'The next daughter still divides',
  'The same intervention has a different effect just one generation later.',
  'Both versions of 3719 divide once in this interval. The mutation helped the earlier swimmer in one particular encounter. It did not guarantee reproductive success everywhere.',
  'Input removed',
);
const control = example(
  1,
  3690,
  22031,
  start,
  'sight',
  'What if it cannot see the food?',
  'The inherited bend remains on both sides. On the right, the food inputs to steering are silent.',
  'The two feelers normally affect the motor directly. With those connections removed, 3690 still divides twice. Chance and the starting position can help the family even when it cannot see food.',
  'Food inputs removed',
);
const repair = example(
  1,
  3690,
  22031,
  start,
  'repair',
  'Repair the same input',
  'Set the input back before the first movement. Every frame and birth agrees.',
  'Both copies run the complete physical world. Agreement includes the final state digest after 230 steps.',
  'Input repaired',
);
const r = read('check-14729'), close = read('close');
assert.deepEqual(close.intact, close.repair);
function steering(id: number, n: number[]) {
  const path: number[][] = [];
  bend(n, -1, false, path);
  return {
    births: [],
    frames: path.map(([x, y], step) => ({
      step,
      cells: [[id, x / 1024 - 8.7, y / 1024 - 5, 1]],
      food: step < 4 ? [7, 8, 9, 10].map((u) => [u + .5 - 8.7, 5.5 - 5, 34]) : [],
    })),
  };
}
const swim = {
  seed: 1,
  id: r.root,
  start: 0,
  scale: 105,
  swim: true,
  heading: 'The turn outlasts the food',
  sub: 'One brief cue, then empty water. Both swimmers start with the same heading.',
  note:
    'Parent 14561 and daughter 14729 differ in one feedback weight. After the food disappears, the parent turns another 8 degrees. The daughter turns 133 degrees. This controlled swim removes other cells and interruptions. The next scenes show the physical tank.',
  labels: ['Parent 14561', 'Innovator 14729'],
  left: steering(14561, r.previous),
  right: steering(14729, r.innovator),
};
const turn = {
  seed: 1,
  id: 15591,
  start: 92523,
  opening: 92521,
  scale: 37,
  heading: 'A U-turn back to the food',
  sub: 'Watch the swimmer heading up the screen. The turn starts before the next food arrives.',
  note:
    'The first feeler reading at +44 came from a different tile. The new portion lands at +58. The left swimmer doubles back and divides at +99. Its daughter divides at +137. The original swimmer divides again at +151. At right the ancestral feedback strength is restored at birth. That swimmer has no offspring in this interval.',
  labels: ['Inherited feedback', 'Earlier feedback'],
  left: close.intact,
  right: close.undo,
};
const missing = {
  ...turn,
  heading: 'Same turn, one meal moved',
  sub: 'The swimmer keeps its network. On the right only the portion at +58 moves across the tank.',
  note:
    'The swimmer starts the same turn on both sides. The initial cue did not come from that portion. Moving the later food removes all three births in this window. The return could have been lucky.',
  labels: ['Food arrives', 'One portion moved'],
  right: close.missing,
};
const restored = {
  ...turn,
  heading: 'Put the change back',
  sub: 'Repair the feedback before the first swim. The same three births return.',
  note: 'The repaired branch matches every frame, every recorded birth and the final digest.',
  labels: ['Inherited feedback', 'Feedback repaired'],
  right: close.repair,
};
const clear = {
  ...turn,
  heading: 'A second chance',
  sub: 'Clear the internal signal at the first empty reading, 45 steps after birth.',
  note:
    'The right swimmer recovers and divides later. The timing matters. Clearing the same signal separately at each of steps +49 through +71 prevented direct births through +170.',
  labels: ['Unchanged', 'Signal cleared once'],
  right: close.clear,
};
const alternate = example(
  2,
  12467,
  73620,
  73601,
  'undo',
  'Another family gets there either way',
  'A different inherited change, tested on the other development seed.',
  'Both copies of 12467 divide at the same step. Seeing a family eat at successive positions cannot tell us whether it needed its memory.',
  'Earlier connection',
);
const scenes = [turn, swim, missing, restored, clear, alternate, first, origin, daughter, late, control, repair];
save('scenes', scenes);
save('notes', {
  record: [0, 1, 2, 4, 3, 6, 8],
  title: 'A MOVING MEAL',
  context: 'DEVELOPMENT WORLDS 1 & 2',
  method:
    'Selected examples from development only. The first family appeared where refills jumped back and forth on a line. Its new feedback strength left 14 living descendants at the last census in that history. It won only 2 of 20 placements against its parent. Each scene describes what was changed. Controlled swims use recovered networks in empty tanks.',
});
