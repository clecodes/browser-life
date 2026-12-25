/**
 * Can copying carry a dance, and can it reach a new one from the plain circle? Nothing is selected here.
 *
 *   deno run -A --no-lock experiments/dance/mutants.ts [settings as JSON]
 *
 * 1. Hand-overs. Sixteen different dances (seven hand-made, nine scribbles). Each is handed from flyer to flyer four
 *    times, two perches alone in a meadow. How far is the learned dance from the first one after one, two and four
 *    hand-overs, beside how far unrelated dances are from each other? And can you still tell which dance a copy came
 *    from: is it nearer its own original than any of the other fifteen? If likeness is gone in two hand-overs, nothing
 *    can be inherited.
 * 2. The founder's nearest variants. In this world the only variants are imperfect copies, and the first copy of the
 *    plain circle is always the same (every newcomer in a meadow of identical circles sees the same thing). So the
 *    variants are what copying alone makes in the first four lifetimes: seeds 5 and 6, 16,000 steps, with the control
 *    switched on so that nothing is chosen for how it looks. How many of the dances learned differ from the circle
 *    enough to see (1 square or more, 2 or more)? And of those, how many still work, meaning the difference is passed
 *    on: a pupil of the variant, taught alone, ends nearer the variant than a pupil of the plain circle, taught the
 *    same way, does.
 *
 * Distances are in squares (apps/lab/src/dance/measure.ts). The plain circle is about 23 squares wide.
 */
import { DANCE, DanceWorld, founderDance } from '../../apps/lab/src/dance/kernel.ts';
import { apart, type Figure, figureOf, width } from '../../apps/lab/src/dance/measure.ts';
import { panel } from './_panel.ts';

const over = JSON.parse(Deno.args[0] ?? '{}');
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
const sorted = (v: number[]) => [...v].sort((a, b) => a - b);
const at = (v: number[], q: number) => sorted(v)[Math.min(v.length - 1, Math.floor(q * v.length))] ?? NaN;
const run = (w: DanceWorld, steps: number) => { for (let t = 0; t < steps; t++) w.stepOnce(); };

/** Hand a dance on `times` times between two perches; the dance after each hand-over. It stops short if a pupil never
 *  learns, which happens when the teacher moves too little to drive the eye at all. */
function chain(dance: number[], times: number): number[][] {
  const w = new DanceWorld({ ...over, cols: 2, rows: 1, turnover: 1_000_000 });
  const c = w.cfg, round = c.beats * c.beatSteps;
  w.flyers[0]!.dance = [...dance];
  run(w, 4 * round);
  const got: number[][] = [];
  for (let k = 0; k < times; k++) {
    const pupil = (k + 1) % 2;
    w.retire(pupil);
    run(w, (c.watch + c.follow) * c.beatSteps + 3 * round);
    if (w.census().residual !== 0) throw new Error('glow lost');
    if (w.flyers[pupil]!.mode !== DANCE) break;
    got.push([...w.flyers[pupil]!.dance]);
  }
  return got;
}

const cfg = new DanceWorld(over).cfg;
const fig = (d: number[]) => figureOf(cfg, d);
const circle = fig(founderDance(cfg.beats));
console.log(`settings: ${JSON.stringify(over)}; the plain circle is ${width(circle).toFixed(1)} squares wide`);

// 1. Hand-overs.
const dances = panel();
const originals = dances.map((d) => fig(d.dance));
const unrelated: number[] = [];
for (let a = 0; a < originals.length; a++) for (let b = a + 1; b < originals.length; b++) unrelated.push(apart(originals[a]!, originals[b]!));
console.log(`\n1. Hand-overs, ${dances.length} dances. Unrelated originals are ${mean(unrelated).toFixed(2)} squares apart on average (nearest pair ${Math.min(...unrelated).toFixed(2)}).`);
console.log('   dance            width   after 1   after 2   after 4   (squares from the original; * = still nearest its own original)');
const far: number[][] = [[], [], []], told = [0, 0, 0], shrink: number[] = [];
let failed = 0;
dances.forEach((d, i) => {
  if (d.dance.some((act) => !Number.isInteger(act) || act < 0 || act > 63)) throw new Error(`${d.name} is not a legal dance`);
  const copies = chain(d.dance, 4);
  if (copies.length < 4) { failed++; console.log(`   ${d.name.padEnd(14)} could not be handed on four times: after ${copies.length} the pupil saw nothing move`); return; }
  const cells = [0, 1, 3].map((k, slot) => {
    const f = fig(copies[k]!);
    const own = apart(f, originals[i]!);
    const nearest = originals.every((o, j) => j === i || apart(f, o) > own);
    far[slot]!.push(own);
    if (nearest) told[slot]!++;
    return `${own.toFixed(2)}${nearest ? '*' : ' '}`;
  });
  shrink.push(width(fig(copies[3]!)) / width(originals[i]!));
  console.log(`   ${d.name.padEnd(14)} ${width(originals[i]!).toFixed(1).padStart(6)}   ${cells.map((s) => s.padStart(7)).join('   ')}`);
});
console.log(`   mean distance from the original: ${far.map((v) => mean(v).toFixed(2)).join(', ')} after 1, 2, 4 hand-overs (${failed} of ${dances.length} dances could not be handed on and are left out)`);
console.log(`   still nearest its own original: ${told.join(', ')} of ${dances.length} after 1, 2, 4 hand-overs`);
console.log(`   width after 4 hand-overs, as a share of the original's: mean ${mean(shrink).toFixed(2)}`);
console.log(`   nine tenths of single hand-overs land within ${at(far[0]!, 0.9).toFixed(2)} squares of the teacher`);

// 2. The founder's nearest variants: what copying alone makes of the plain circle in four lifetimes.
const firsts: { dance: number[]; d: number; gen: number }[] = [];
for (const seed of [5, 6]) {
  const w = new DanceWorld({ ...over, seed, control: true });
  w.onLearned = (p) => { const f = w.flyers[p]!; firsts.push({ dance: [...f.dance], d: apart(fig(f.dance), circle), gen: f.gen }); };
  run(w, 16_000);
  if (w.census().residual !== 0) throw new Error('glow lost');
}
console.log(`\n2. ${firsts.length} dances learned in the first 16,000 steps of two control meadows (seeds 5 and 6).`);
for (const g of [1, 2, 3, 4]) {
  const v = firsts.filter((f) => (g < 4 ? f.gen === g : f.gen >= 4)).map((f) => f.d);
  if (v.length) console.log(`   ${g < 4 ? g : '4 or more'} hand-over${g === 1 ? '' : 's'} from the circle: ${v.length} dances, middle ${at(v, 0.5).toFixed(2)}, farthest ${Math.max(...v).toFixed(2)} squares from it`);
}
const visible = firsts.filter((f) => f.d >= 1);
let passed = 0, unseen = 0;
const pupilFar: number[] = [], plainFar: number[] = [];
const plainPupil = fig(chain(founderDance(cfg.beats), 1)[0]!);
for (const v of visible) {
  const learnt = chain(v.dance, 1)[0];
  if (!learnt) { unseen++; continue; }
  const pupil = fig(learnt), self: Figure = fig(v.dance);
  const own = apart(pupil, self);
  pupilFar.push(own);
  plainFar.push(apart(plainPupil, self));
  if (own < apart(plainPupil, self)) passed++;
}
console.log(`   ${visible.length} of ${firsts.length} differ from the circle by 1 square or more; ${firsts.filter((f) => f.d >= 2).length} by 2 or more; ${firsts.filter((f) => f.d >= 4).length} by 4 or more.`);
console.log(`   Of the ${visible.length}, ${passed} are passed on: their own pupil is nearer to them (mean ${mean(pupilFar).toFixed(2)} squares) than a pupil of the plain circle is (mean ${mean(plainFar).toFixed(2)}). ${unseen} move too little to be seen at all, so nobody can learn them.`);
