/**
 * Can copying reach anything? Two parts. Nothing is selected in either.
 *
 *   deno run -A --no-lock experiments/heirloom/mutants.ts [steps, default 150000] [settings as JSON]
 *
 * Part 1, the founder's nearest variants. A shape here changes only by a knock, so the nearest variants of the round
 * founder are the founder after one knock (seven stone weights; every place is the same on a circle) and after two
 * (each pair of weights, the second stone aimed 0 to 16 pieces round from the first). For each: can it be seen (unlike
 * the founder by 0.5% or more), does it still work (alive, and out of its shell alive whichever side it leaves by), and
 * is it harder to crush than the founder (lives through more of 32 middling stones, weight 3)?
 *
 * Part 2, does a dent last in a family? One dent a quarter of the radius deep is knocked into piece 0 of five founders.
 * Rule for "still shows it", written before any run: piece 0 stands below the line between its two neighbours by an
 * eighth of the mean piece or more (half of what was knocked in).
 *  a. The copying alone: the dented outline is put through 2,000 exits and regrowths with no stones.
 *  b. In a tank with stones, seeds 5 and 6: the five founders' descendants, by how many births they are from the
 *     dented founder, counted every 2,000 steps. Beside it the same founders' families with no dent knocked in, the
 *     rest of the tank, and the same again in the control (newborns set in a stranger's shape).
 */
import { type Animal, contact, dentDepth, exitTest, HeirloomWorld, R0, regrow, roundShell, TAIL, TEAR_LIMIT } from '../../apps/lab/src/heirloom/kernel.ts';
import { proof, shapeOf, unlike } from '../../apps/lab/src/heirloom/measure.ts';

const steps = Number(Deno.args[0] ?? 150_000);
const settings = JSON.parse(Deno.args[1] ?? '{}');
const blow: number = new HeirloomWorld({ ...settings, founders: 0 }).cfg.blow;

// Part 1.
const round = roundShell(), roundShape = shapeOf(round), roundProof = proof(round, blow, 3);
/** Knock r with a stone of this weight coming straight at piece `at`. False if it kills. */
const knockAt = (r: number[], at: number, weight: number): boolean => {
  const j = contact(r, (at + 16) & 31, 0), depth = dentDepth(r, j, blow, weight);
  if (depth >= r[j]) return false;
  r[j] -= depth;
  return true;
};
const judge = (variants: (number[] | null)[]) => {
  const alive = variants.filter((v): v is number[] => v !== null);
  const seen = alive.filter((v) => unlike(shapeOf(v), roundShape) >= 0.005);
  const out = alive.filter((v) => exitTest(v, 0).n <= TEAR_LIMIT && exitTest(v, 16).n <= TEAR_LIMIT);
  const whole = out.filter((v) => exitTest(v, 0).n === 0 && exitTest(v, 16).n === 0);
  const tougher = out.filter((v) => proof(v, blow, 3) > roundProof), toughest = out.filter((v) => proof(v, blow, TAIL) > proof(round, blow, TAIL));
  return `${variants.length} variants: ${alive.length} live through the knocks, ${seen.length} can be seen, ${out.length} get out of the shell alive (${whole.length} without tearing), ${tougher.length} stand more middling stones than the founder, ${toughest.length} stand more of the heaviest`;
};
const one: (number[] | null)[] = [], two: (number[] | null)[] = [];
for (let w1 = 0; w1 <= TAIL; w1++) {
  const a = roundShell();
  const ok = knockAt(a, 0, w1);
  one.push(ok ? a : null);
  for (let w2 = 0; w2 <= TAIL; w2++) for (let turn = 0; turn <= 16; turn++) {
    if (!ok) { two.push(null); continue; }
    const b = a.slice();
    two.push(knockAt(b, turn, w2) ? b : null);
  }
}
console.log(`Part 1. Blow ${blow}. The founder stands ${(roundProof * 100).toFixed(0)}% of middling stones and ${(proof(round, blow, TAIL) * 100).toFixed(0)}% of the heaviest.`);
console.log(`  one knock: ${judge(one)}`);
console.log(`  two knocks: ${judge(two)}`);

// Part 2.
const DENT = R0 >> 2;
const shows = (r: number[]): boolean => { const s = shapeOf(r); return (s[31] + s[1]) / 2 - s[0] >= 0.125; };
const dented = roundShell();
dented[0] -= DENT;
let r = dented, torn = 0;
for (let g = 0; g < 2000; g++) { const out = exitTest(r, g); torn += out.n; r = regrow(out.torn); }
console.log(`Part 2a. After 2,000 exits and regrowths with no stones: the dent ${shows(r) ? 'still shows' : 'is gone'}, ${torn} pieces tore, the outline is unlike the first by ${(unlike(shapeOf(r), shapeOf(dented)) * 100).toFixed(4)}%.`);

const PLANTED = 5, MAXGEN = 12;
for (const seed of [5, 6]) {
  for (const control of [false, true]) {
    const tally = (dent: boolean) => {
      const w = new HeirloomWorld({ ...settings, seed, control });
      for (let i = 0; i < PLANTED; i++) { const a = w.animals[i * 20]; a.mark = 1; if (dent) w.chip(a, 0, DENT); }
      // [family by births from the dented founder: seen, showing], then the rest of the tank
      const fam = Array.from({ length: MAXGEN + 1 }, () => [0, 0]), rest = [0, 0];
      for (let t = 1; t <= steps; t++) {
        w.stepOnce();
        if (t % 2000) continue;
        if (w.census().residual !== 0) throw new Error('not conserved');
        for (const a of w.animals as Animal[]) {
          const cell = a.mark ? fam[Math.min(a.gen, MAXGEN)] : rest;
          cell[0]++;
          if (shows(a.r)) cell[1]++;
        }
      }
      return { fam, rest, left: w.animals.filter((a) => a.mark).length, gen: w.animals.map((a) => a.gen).sort((p, q) => p - q)[w.animals.length >> 1] };
    };
    const share = (c: number[]) => (c[0] ? `${Math.round((100 * c[1]) / c[0])}% of ${c[0]}` : '-');
    const yes = tally(true), no = tally(false);
    console.log(`Part 2b. Seed ${seed}${control ? ', control' : ''}, ${steps} steps (middle generation ${yes.gen}); ${yes.left} of the family alive at the end. Animals counted every 2,000 steps that show the dent:`);
    for (let g = 0; g <= MAXGEN; g++) {
      if (!yes.fam[g][0] && !no.fam[g][0]) continue;
      console.log(`  ${g === MAXGEN ? `${g}+` : g} births from the founder: dented family ${share(yes.fam[g])}; same family, no dent ${share(no.fam[g])}`);
    }
    console.log(`  rest of the tank: ${share(yes.rest)}`);
  }
}
