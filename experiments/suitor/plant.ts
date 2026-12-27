/**
 * Can selection see a liked crest if we plant one?
 *
 *   deno run -A --no-lock experiments/suitor/plant.ts [lifetimes, default 40] [seeds, default 5,6]
 *
 * The founders like nothing, so no crest scores best on their taste. For this assay only, every animal is given one
 * hand-made taste (a thin upright line with nothing beside it), and one animal in twenty is given the short crest
 * program that scores best on that taste. Copy errors are off, so only mating and the crest's cost move it.
 *
 * Three questions, each against its own fair share:
 *   picks   when a chooser's own four held both the planted outline and another, how often did she pick the planted
 *           one, against how often a blind pick from those same four would have?
 *   births  what share of children had a father wearing the planted outline, against his share of standing suitors?
 *   spread  the share of suitors wearing exactly the planted outline, and of all animals carrying exactly the planted
 *           program. Mixing with the empty program makes shorter crests too; they are counted apart as "other crest".
 * The same plant is run with the control setting, where the pick is random, and there it should not spread.
 */
import { CELLS, crestOf, grow, liking, OPS, score, SCRAP, SCRAPS, STAND, SUITOR, SuitorWorld } from '../../apps/lab/src/suitor/kernel.ts';
import { hex, RUNS } from './_lib.ts';

const lifetimes = Number(Deno.args[0] ?? 40);
const seeds = (Deno.args[1] ?? '5,6').split(',').map(Number);
const EARLY = 3; // lifetimes over which picks and births are counted, while both kinds are still about

// The hand-made taste: four pixels in a column, with blank wanted beside the middle two.
const taste = new Array<number>(SCRAPS * CELLS).fill(0);
for (let i = 1; i <= 4; i++) taste[i * SCRAP + 2] = 1;
for (const [i, j] of [[2, 1], [3, 1], [2, 3], [3, 3]]) taste[i * SCRAP + j] = -1;

// The crest that scores best on it, among all programs of one or two instructions; of equals, the smallest.
const probe = new SuitorWorld();
const likes = liking(taste);
let best = { program: [] as number[], score: score(likes, probe.plain), crest: 0 };
const plainScore = best.score;
for (let a = 0; a < OPS; a++) for (let b = -1; b < OPS; b++) {
  const program = b < 0 ? [a] : [a, b];
  const rows = grow(program, probe.cfg.flesh, probe.cfg.core);
  const s = score(likes, rows), crest = crestOf(rows, probe.plain);
  if (s > best.score || (s === best.score && crest < best.crest)) best = { program, score: s, crest };
}
const planted = hex(grow(best.program, probe.cfg.flesh, probe.cfg.core));
console.log(`the planted crest: program [${best.program}], ${best.crest} crest pixels, scores ${best.score} where a plain animal scores ${plainScore}`);

const pc = (v: number) => `${(100 * v).toFixed(1)}%`;
const out: Record<string, unknown> = { taste, planted: best, plainScore, early: EARLY, runs: [] };
for (const seed of seeds) for (const randomMate of [false, true]) {
  const w = new SuitorWorld({ seed, randomMate, crestErr: 0, tasteErr: 0 });
  for (const a of w.animals) {
    a.taste = taste.slice();
    if ((a.id >> 1) % 20 === 0) a.program = best.program.slice();
    w.express(a);
  }
  const isPlanted = (id: number) => { const a = w.get(id); return !!a && hex(a.rows) === planted; };
  const shares = () => {
    const suitors = w.animals.filter((a) => a.sex === SUITOR);
    const exact = suitors.filter((a) => hex(a.rows) === planted).length;
    return {
      planted: exact / Math.max(1, suitors.length),
      otherCrest: (suitors.filter((a) => a.crest > 0).length - exact) / Math.max(1, suitors.length),
      program: w.animals.filter((a) => a.program.join() === best.program.join()).length / Math.max(1, w.animals.length),
    };
  };
  // Picks from mixed fours, against a blind pick from the same four.
  let mixed = 0, pickedPlanted = 0, blind = 0;
  w.onPick = (chooser, seen, picked) => {
    if (w.step > EARLY * w.cfg.life) return;
    const n = seen.filter((j) => isPlanted(chooser.targets[j])).length;
    if (n === 0 || n === seen.length) return;
    mixed++;
    blind += n / seen.length;
    if (isPlanted(chooser.targets[picked])) pickedPlanted++;
  };
  // Births by the father's outline, against his kind's share of standing suitors, step by step.
  let births = 0, bornToPlanted = 0, standing = 0, standingPlanted = 0;
  w.onBirth = (_child, _mother, father) => {
    if (w.step > EARLY * w.cfg.life) return;
    births++;
    if (hex(father.rows) === planted) bornToPlanted++;
  };
  const start = shares();
  const track = [];
  for (let t = 1; t <= lifetimes * w.cfg.life; t++) {
    w.stepOnce();
    if (t <= EARLY * w.cfg.life) for (const a of w.animals) if (a.sex === SUITOR && a.mode === STAND) { standing++; if (hex(a.rows) === planted) standingPlanted++; }
    if ((t & 63) === 0) { const c = w.census(); if (c.residual !== 0 || c.misdrawn !== 0) throw new Error('flesh made or lost'); }
    if (t % (5 * w.cfg.life) === 0) track.push({ lifetimes: t / w.cfg.life, ...shares() });
  }
  const end = shares();
  const run = {
    seed, arm: randomMate ? 'control' : 'choice', start, end, track,
    mixedPicks: mixed, pickedPlanted: pickedPlanted / Math.max(1, mixed), blindPick: blind / Math.max(1, mixed),
    births, bornToPlanted: bornToPlanted / Math.max(1, births), standingPlanted: standingPlanted / Math.max(1, standing),
  };
  (out.runs as unknown[]).push(run);
  console.log(`seed ${seed} ${run.arm.padEnd(7)}: in the first ${EARLY} lifetimes, picked the planted outline in ${pc(run.pickedPlanted)} of ${mixed} mixed fours (a blind pick: ${pc(run.blindPick)}); ${pc(run.bornToPlanted)} of ${births} children had a planted father (planted were ${pc(run.standingPlanted)} of standing suitors)`);
  console.log(`   suitors wearing exactly the planted outline: ${pc(start.planted)} -> ${pc(end.planted)} after ${lifetimes} lifetimes; every 5 lifetimes: ${track.map((p) => (100 * p.planted).toFixed(0)).join(' ')}; other crests at the end ${pc(end.otherCrest)}; animals carrying the planted program ${pc(start.program)} -> ${pc(end.program)}`);
}
await Deno.mkdir(RUNS, { recursive: true });
await Deno.writeTextFile(`${RUNS}/plant.json`, JSON.stringify(out, null, 1));
