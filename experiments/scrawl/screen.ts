/**
 * A liveness screen over settings, on seeds 5 and 6 only. It asks whether a world is alive, never whether it is good.
 *
 *   deno run -A --no-lock experiments/scrawl/screen.ts <seed> [rows of carpet, default 30000]   one seed, every setting
 *   deno run -A --no-lock experiments/scrawl/screen.ts gather                                  both seeds, and the pick
 *
 * Every setting draws the same length of carpet, so a slower sheet runs for more steps.
 *
 * Alive, for one run, means all three of:
 *   not extinct      pens are still drawing at the end;
 *   turning over     in the last fifth of the run pens inked squares, forked, and were lost;
 *   not frozen       no pen drawing at the end had been made by half time. In a frozen carpet the same few old pens
 *                    draw for ever and only their short-lived branches come and go.
 * The run is cut into 50 equal parts, so half time and the last fifth fall exactly on the 25th and 40th readings.
 *
 * The pick is the setting alive on both seeds that is nearest the council's numbers (stretch 96, a row every 4 steps,
 * 384 across, straight founders), counting each halving or doubling, and each step along the list of founder bends, as
 * one step away; ties go to the earlier line of the grid. If no setting is alive
 * on both seeds the pick is the council's own numbers, and the screen says so.
 */
import { ScrawlWorld } from '../../apps/lab/src/scrawl/kernel.ts';
import { OUT, run } from './look.ts';

/** The grid. Stretch, scroll and width are the council's numbers and their halvings or multiples; the bends in a
 *  founder's stretch are a start condition the council left open (0 is its "plain founding strokes"). */
const STRETCH = [96, 48, 24];
const SCROLL = [4, 16];
const WIDTH = [384, 1536];
const BENDS = [0, 2, 8];
const GRID = BENDS.flatMap((founderTurns) => WIDTH.flatMap((width) => STRETCH.flatMap((stretch) => SCROLL.map((scrollEvery) => ({ stretch, scrollEvery, width, founderTurns })))));
const SEEDS = [5, 6];

interface Line { setting: (typeof GRID)[number]; seed: number; steps: number; pens: number; madeByHalf: number; oldest: number; generationHalf: number; generationEnd: number; forks: number; lost: number; meanPens: number; onSheet: number; dry: number; alive: boolean; why: string }

if (Deno.args[0] === 'gather') {
  const lines: Line[] = SEEDS.flatMap((s) => JSON.parse(Deno.readTextFileSync(`${OUT}screen-seed-${s}.json`)));
  const steps = (v: number, council: number) => Math.abs(Math.log2(v / council));
  let pick: (typeof GRID)[number] | null = null, best = Infinity;
  console.log(`${GRID.length} settings tried on seeds ${SEEDS.join(' and ')}.`);
  for (const g of GRID) {
    const mine = lines.filter((l) => JSON.stringify(l.setting) === JSON.stringify(g));
    const alive = mine.length === SEEDS.length && mine.every((l) => l.alive);
    const far = steps(g.stretch, 96) + steps(g.scrollEvery, 4) + steps(g.width, 384) + BENDS.indexOf(g.founderTurns);
    if (alive && far < best) { best = far; pick = g; }
    console.log(`stretch ${g.stretch} scroll ${g.scrollEvery} width ${g.width} founder bends ${g.founderTurns}: ${alive ? 'ALIVE' : 'no'}  ` + mine.map((l) => `seed ${l.seed}: pens ${l.pens} (mean ${l.meanPens}), oldest pen is number ${l.oldest} and ${l.madeByHalf} had been made by half time, generation ${l.generationHalf} then ${l.generationEnd}, forks ${l.forks} lost ${l.lost} late, ink out ${l.onSheet}, dry ${l.dry}${l.alive ? '' : `, ${l.why}`}`).join(' | '));
  }
  console.log(pick ? `PICK: ${JSON.stringify(pick)}` : 'PICK: none alive on both seeds, so the council\'s own numbers: {}');
  Deno.writeTextFileSync(`${OUT}screen.json`, JSON.stringify({ tried: GRID.length, seeds: SEEDS, pick: pick ?? {}, anyAlive: pick !== null, lines }, null, 1));
} else {
  const seed = Number(Deno.args[0]), rows = Number(Deno.args[1] ?? 30_000);
  if (!SEEDS.includes(seed)) throw new Error('the screen runs on seeds 5 and 6 only');
  const lines: Line[] = [];
  for (const setting of GRID) {
    const steps = rows * setting.scrollEvery;
    if (steps % 50) throw new Error('the carpet must cut into 50 equal parts');
    const r = run(new ScrawlWorld({ ...setting, seed }), steps, false, 256);
    const p = r.points;
    if (p.length !== 50 || p[24].step !== steps / 2 || p[39].step !== steps * 0.8) throw new Error('readings are not where they should be');
    const half = p[24], end = p[49], late = p.slice(40);
    const sum = (k: string) => late.reduce((s, x) => s + Number(x[k]), 0);
    const forks = sum('forks'), lost = sum('stops') + sum('carried') + sum('left'), moves = sum('moves');
    const generationHalf = Number(half.generation), generationEnd = Number(end.generation);
    const why = Number(end.pens) === 0 ? 'extinct' : !(forks > 0 && lost > 0 && moves > 0) ? 'not turning over' : Number(end.oldest) < Number(half.made) ? 'frozen' : '';
    lines.push({ setting, seed, steps, pens: Number(end.pens), madeByHalf: Number(half.made), oldest: Number(end.oldest), generationHalf, generationEnd, forks, lost, meanPens: Math.round(p.reduce((s, x) => s + Number(x.pens), 0) / p.length),
      onSheet: Number(end.onSheet), dry: p.reduce((s, x) => s + Number(x.dry), 0), alive: why === '', why });
    console.log(`seed ${seed} stretch ${setting.stretch} scroll ${setting.scrollEvery} width ${setting.width} founder bends ${setting.founderTurns}: ${why || 'alive'} (pens ${end.pens}, oldest pen number ${end.oldest}, ${half.made} made by half time)`);
  }
  Deno.mkdirSync(OUT, { recursive: true });
  Deno.writeTextFileSync(`${OUT}screen-seed-${seed}.json`, JSON.stringify(lines));
}
