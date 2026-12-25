/**
 * Reads the full runs and the control runs that look.ts wrote, and prints the note's table.
 *
 *   deno run -A --no-lock experiments/heirloom/compare.ts [seeds, default 1,2,3,4] [folder, default the run folder]
 *
 * Every tank of the full runs died out, so "late in the run" means nothing here. Instead:
 *   - a tank is "populated" at a readout if it holds at least 20 animals;
 *   - a seed's run and its control are compared over the same readouts, the ones where both are populated;
 *   - the "common step" is the latest readout at which every tank read here is populated. The stills and the blind
 *     sheet are drawn at that step (film.mjs works it out the same way).
 * Unlikeness is the mean difference between matching pieces of two outlines, as a share of the mean piece.
 */
import { type Snapshot } from '../../apps/lab/src/heirloom/kernel.ts';
import { outOfRound, type Readout, shapeOf, unlike } from '../../apps/lab/src/heirloom/measure.ts';

interface Run { settings: Record<string, unknown>; steps: number; series: Readout[]; digest: string; births?: number; remoulds?: number; snapshots: Snapshot[] }
const POPULATED = 20;
const seeds = (Deno.args[0] ?? '1,2,3,4').split(',').map(Number);
const DIR = Deno.args[1] ?? 'runs/ideas-2026-12-24/heirloom';
const load = (name: string): Run => JSON.parse(Deno.readTextFileSync(`${DIR}/${name}.json`));
const pct = (v: number | null, d = 1) => (v === null || Number.isNaN(v) ? '-' : `${(v * 100).toFixed(d)}%`);
const num = (v: number) => v.toLocaleString('en-US');
const mean = (rows: Readout[], f: (x: Readout) => number | null): number | null => {
  const v = rows.map(f).filter((x): x is number => x !== null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
/** The readouts after the start at which the tank is populated. */
const populated = (r: Run) => r.series.filter((x) => x.step > 0 && x.animals >= POPULATED);
const lastPopulated = (r: Run) => populated(r).at(-1)?.step ?? 0;
const diedAt = (r: Run) => (r.series.at(-1)!.animals === 0 ? r.series.at(-1)!.step : null);
const lastWithAnimals = (r: Run) => r.series.findLast((x) => x.animals > 0)!;
/** Crushed per 1,000 knocks between two readouts. */
const crushRate = (a: Readout, b: Readout) => (1000 * (b.crushed - a.crushed)) / Math.max(1, b.hits - a.hits);

const runs = seeds.map((s) => load(`seed-${s}`)), controls = seeds.map((s) => load(`control-seed-${s}`));
const all = [...runs, ...controls];
const common = Math.min(...all.map(lastPopulated));
console.log(`settings ${JSON.stringify(runs[0].settings)}; asked for ${num(runs[0].steps)} steps`);
console.log(`common step (the latest readout with at least ${POPULATED} animals in every tank): ${num(common)}`);

console.log('\n| Seed | Tank | Died out at step | Generations | Readouts compared | Relatives 2 births apart, unlike by | Strangers, unlike by | Nearest look-alike is a relative (chance) | Stands the heaviest stones | Knobbly |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
seeds.forEach((seed, i) => {
  const until = Math.min(lastPopulated(runs[i]), lastPopulated(controls[i]));
  for (const [name, r] of [['mould', runs[i]], ['control', controls[i]]] as const) {
    const rows = r.series.filter((x) => x.step > 0 && x.step <= until), d = diedAt(r);
    console.log(`| ${seed} | ${name} | ${d === null ? `alive at ${num(r.series.at(-1)!.step)}` : num(d)} | ${lastWithAnimals(r).gen} | ${rows.length}, to step ${num(until)} | ${pct(mean(rows, (x) => x.unlike[1]))} | ${pct(mean(rows, (x) => x.unlike[4]))} | ${pct(mean(rows, (x) => x.kinNearest), 0)} (${pct(mean(rows, (x) => x.kinChance), 0)}) | ${pct(mean(rows, (x) => x.proofHeavy), 0)} | ${pct(mean(rows, (x) => x.knobbly), 0)} |`);
  }
});

console.log('\nThe mould tanks over their whole populated life (not only the readouts shared with the control):');
seeds.forEach((seed, i) => {
  const rows = populated(runs[i]);
  console.log(`  seed ${seed}: ${rows.length} readouts to step ${num(lastPopulated(runs[i]))}: relatives 1 birth apart ${pct(mean(rows, (x) => x.unlike[0]))}, 2: ${pct(mean(rows, (x) => x.unlike[1]))}, 3 to 4: ${pct(mean(rows, (x) => x.unlike[2]))}, 5 to 8: ${pct(mean(rows, (x) => x.unlike[3]))}, strangers ${pct(mean(rows, (x) => x.unlike[4]))}; nearest look-alike is a relative ${pct(mean(rows, (x) => x.kinNearest), 0)} (chance ${pct(mean(rows, (x) => x.kinChance), 0)}), lowest at any readout ${pct(Math.min(...rows.map((x) => x.kinNearest ?? 1)), 0)}`);
});

console.log('\nTotals at the end: births, crushed, died stuck in the shell, knocks, pieces torn at exits; births in the first readout; newborns pressed into a stranger\'s proportions (control only)');
for (const [name, set] of [['mould', runs], ['control', controls]] as const) set.forEach((r, i) => {
  const e = r.series.at(-1)!;
  console.log(`  seed ${seeds[i]} ${name}: ${num(e.births)}, ${num(e.crushed)}, ${e.stuck}, ${num(e.hits)}, ${num(e.tornPieces)}; ${num(r.series[1].births)} births by step ${num(r.series[1].step)}; pressed ${r.remoulds === undefined ? '?' : `${num(r.remoulds)} of ${num(r.births!)}`}; digest ${r.digest}`);
});

console.log('\nThe decline. Animals / out of round / stands the heaviest stones / crushed per 1,000 knocks since the readout before, at each fifth of the tank\'s own life:');
for (const [name, set] of [['mould', runs], ['control', controls]] as const) set.forEach((r, i) => {
  const live = r.series.filter((x) => x.step > 0 && x.animals > 0);
  const picks = [0, 1, 2, 3, 4, 5].map((k) => Math.min(live.length - 1, Math.round((k * (live.length - 1)) / 5)));
  console.log(`  seed ${seeds[i]} ${name}: ${[...new Set(picks)].map((p) => { const x = live[p], before = r.series[r.series.indexOf(x) - 1]; return `${num(x.step)}: ${x.animals} / ${pct(x.outOfRound, 0)} / ${pct(x.proofHeavy, 0)} / ${crushRate(before, x).toFixed(0)}`; }).join('; ')}`);
});

console.log('\nThe decline again, per animal. Knocks / births / deaths for each animal in 1,000 steps (animals taken as the mean of a readout and the one before), at each fifth of the tank\'s own life:');
for (const [name, set] of [['mould', runs], ['control', controls]] as const) set.forEach((r, i) => {
  const live = r.series.filter((x) => x.step > 0 && x.animals > 0);
  const picks = [0, 1, 2, 3, 4, 5].map((k) => Math.min(live.length - 1, Math.round((k * (live.length - 1)) / 5)));
  console.log(`  seed ${seeds[i]} ${name}: ${[...new Set(picks)].map((p) => {
    const x = live[p], before = r.series[r.series.indexOf(x) - 1], per = (((x.animals + before.animals) / 2) * (x.step - before.step)) / 1000;
    return `${num(x.step)}: ${((x.hits - before.hits) / per).toFixed(2)} / ${((x.births - before.births) / per).toFixed(3)} / ${((x.crushed + x.stuck - before.crushed - before.stuck) / per).toFixed(3)}`;
  }).join('; ')}`);
});

console.log(`\nDoes a tank have a look of its own? The tank's mean outline at step ${num(common)}: how far out of round it is, and how unlike the mean outlines of two tanks are.`);
const tankMean = (r: Run): number[] | null => {
  const shapes = (r.snapshots.find((s) => s.step === common)?.animals ?? []).map((a) => shapeOf(a.r));
  if (!shapes.length) return null;
  return shapes[0].map((_, i) => shapes.reduce((s, x) => s + x[i], 0) / shapes.length);
};
for (const [name, set] of [['mould', runs], ['control', controls]] as const) {
  const means = set.map(tankMean).filter((m): m is number[] => m !== null), between: number[] = [];
  if (!means.length) { console.log(`  ${name}: no snapshot at that step`); continue; }
  for (let i = 0; i < means.length; i++) for (let j = i + 1; j < means.length; j++) between.push(unlike(means[i], means[j]));
  console.log(`  ${name}: mean outline out of round ${means.map((m) => pct(outOfRound(m.map((v) => v * 1000)))).join(' ')}; unlike between tanks ${between.map((b) => pct(b)).join(' ')}`);
}
