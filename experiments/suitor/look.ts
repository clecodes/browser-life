/**
 * One full run of a suitor world, looked at 50 times.
 *
 *   deno run -A --no-lock experiments/suitor/look.ts <seed> <steps> [--control] [--out <dir>] [settings as JSON]
 *
 * Writes runs/ideas-2026-12-24/suitor/seed-<n>.json, or control-seed-<n>.json: the settings, the readouts at each look,
 * every suitor's outline at each look (the claim is about outlines, between tanks, so compare.ts needs them), the final
 * digest, and six saved states to film from. Throws if flesh is ever made or lost. If the world dies out early, the
 * last look and the last saved state are of the step it stopped at, and `early` says so.
 *
 * Nothing here feeds back into the world. `edge` is, over the picks since the last look, how much better the picked
 * suitor scored than the mean of the suitors that chooser picked it from, by her own taste. It is 0 when she cannot
 * tell them apart, and near 0 in the control. `told` is the share of picks where her scores were not all the same.
 */
import { CHOOSER, score, SUITOR, SuitorWorld } from '../../apps/lab/src/suitor/kernel.ts';
import { apart, looksOf, RUNS } from './_lib.ts';

const args = [...Deno.args];
const take = (flag: string) => { const i = args.indexOf(flag); return i < 0 ? null : args.splice(i, 2)[1]; };
const out = take('--out') ?? RUNS;
const control = args.includes('--control');
if (control) args.splice(args.indexOf('--control'), 1);
const [seed, steps] = args.slice(0, 2).map(Number);
const settings = JSON.parse(args[2] ?? '{}');
const LOOKS = 50, SAVES = 6;
if (!Number.isInteger(seed) || !Number.isInteger(steps) || steps < 600 || steps % (LOOKS * SAVES) || steps >= 2 ** 31) {
  throw new Error('usage: look.ts <seed> <steps: a multiple of 300, at least 600> [--control] [--out <dir>] [settings as JSON]');
}

const w = new SuitorWorld({ ...settings, seed, randomMate: control });
const every = steps / LOOKS;
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const round = (v: number | null, d = 2) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);
const series: Record<string, unknown>[] = [];
const snapshots: unknown[] = [];
// Picks since the last look: how many, how many with scores that differed, and the picked score less her pool's mean.
let picks = 0, told = 0, excess = 0;
w.onPick = (chooser, seen, picked) => {
  let sum = 0, lo = Infinity, hi = -Infinity;
  for (const j of seen) { const v = chooser.scores[j]; sum += v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  picks++;
  if (hi > lo) told++;
  excess += chooser.scores[picked] - sum / seen.length;
};
let last = { births: 0, pairings: 0, barren: 0 };
const started = Date.now();

function check(where: string): ReturnType<SuitorWorld['census']> {
  const s = w.census();
  if (s.residual !== 0 || s.misdrawn !== 0) throw new Error(`flesh made or lost ${where}: residual ${s.residual}, ${s.misdrawn} animals misdrawn`);
  return s;
}

function look(): void {
  const s = check(`at step ${w.step}`);
  const suitors = w.animals.filter((a) => a.sex === SUITOR), choosers = w.animals.filter((a) => a.sex === CHOOSER);
  const looks = looksOf(w);
  // What today's choosers make of today's suitors, and of a plain one: every chooser scores every suitor.
  let liked = 0, likedPlain = 0;
  for (const c of choosers) {
    likedPlain += score(c.liking!, w.plain);
    for (const m of suitors) liked += score(c.liking!, m.rows);
  }
  const within = apart(looks, looks, w.plain, true);
  series.push({
    step: w.step, animals: s.animals, choosers: s.choosers, suitors: s.suitors,
    births: w.births - last.births, pairings: w.pairings - last.pairings, barren: w.barren - last.barren,
    line: Math.max(0, ...w.animals.map((a) => a.generation)),
    crest: round(mean(suitors.map((a) => a.crest))), crestMax: Math.max(0, ...suitors.map((a) => a.crest)),
    crested: round(suitors.length ? suitors.filter((a) => a.crest > 0).length / suitors.length : 0, 3),
    life: round(mean(suitors.map((a) => a.lifespan)), 0),
    program: round(mean(w.animals.map((a) => a.program.length))),
    marks: round(mean(w.animals.map((a) => a.taste.filter((v) => v).length))),
    kinds: looks.length, commonest: looks.length ? looks[0][1] : 0,
    within: round(within.pixels), withinShare: round(within.share, 3),
    liked: round(choosers.length && suitors.length ? liked / (choosers.length * suitors.length) : 0),
    likedPlain: round(choosers.length ? likedPlain / choosers.length : 0),
    picks, told: round(picks ? told / picks : 0, 3), edge: round(picks ? excess / picks : 0, 3),
    looks,
  });
  last = { births: w.births, pairings: w.pairings, barren: w.barren };
  picks = 0; told = 0; excess = 0;
}

look();
let early = false;
for (let t = 1; t <= steps; t++) {
  w.stepOnce();
  // The cheap count every step, the count of drawn pixels every 256 steps and at each look.
  if (w.animals.length * w.cfg.flesh + w.store !== w.total) throw new Error(`flesh made or lost at step ${t}`);
  if ((t & 255) === 0) check(`at step ${t}`);
  if (t % every === 0) {
    look();
    const p = series[series.length - 1];
    console.log(`${t}: ${p.animals} animals (${p.suitors} suitors), line ${p.line}, crest ${p.crest} (max ${p.crestMax}), ${p.kinds} kinds, commonest ${p.commonest}, within ${p.within}, marks ${p.marks}, liked ${p.liked} vs plain ${p.likedPlain}, told ${p.told}, edge ${p.edge}`);
  }
  if (t % (steps / SAVES) === 0) snapshots.push(w.snapshot());
  const alive = w.animals.some((a) => a.sex === SUITOR) && w.animals.some((a) => a.sex === CHOOSER);
  if (!alive && t < steps) {
    early = true;
    if (t % every !== 0) look();
    if (t % (steps / SAVES) !== 0) snapshots.push(w.snapshot());
    console.log(`died out at step ${t}`);
    break;
  }
}

const file = `${out}/${control ? 'control-' : ''}seed-${seed}.json`;
await Deno.mkdir(out, { recursive: true });
await Deno.writeTextFile(file, JSON.stringify({
  key: 'suitor', seed, control, steps, ended: w.step, early, settings: w.cfg, births: w.births, deaths: w.deaths,
  seconds: Math.round((Date.now() - started) / 1000), digest: w.digest(), series, snapshots,
}));
console.log(`${file}: ${w.step} steps${early ? ' (ENDED EARLY)' : ''}, ${w.births} births, digest ${w.digest()}, ${Math.round((Date.now() - started) / 1000)} s`);
