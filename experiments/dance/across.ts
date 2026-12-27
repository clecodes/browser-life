/**
 * Do different runs end with different dances? From the end snapshots look.ts saved: how far apart, on average, are two
 * settled dances from the same meadow, and two from different meadows. Also how far each meadow's dances at the end are
 * from its own dances at earlier snapshots.
 *
 *   deno run -A --no-lock experiments/dance/across.ts [folder] [seed|control-seed]
 */
import { DANCE, type DanceSnapshot } from '../../apps/lab/src/dance/kernel.ts';
import { apart, type Figure, figureOf, width } from '../../apps/lab/src/dance/measure.ts';

const dir = Deno.args[0] ?? 'runs/ideas-2026-12-24/dance', arm = Deno.args[1] ?? 'seed';
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
const figures = (s: DanceSnapshot): Figure[] => s.flyers.filter((f) => f.mode === DANCE).map((f) => figureOf(s.cfg, f.dance));
const between = (a: Figure[], b: Figure[], same: boolean) => {
  const d: number[] = [];
  for (let i = 0; i < a.length; i += 2) for (let j = same ? i + 2 : 0; j < b.length; j += 2) d.push(apart(a[i]!, b[j]!));
  return mean(d);
};
const runs: { seed: number; snaps: Figure[][]; steps: number[] }[] = [];
for (const seed of [1, 2, 3, 4]) {
  const run = JSON.parse(await Deno.readTextFile(`${dir}/${arm}-${seed}.json`));
  runs.push({ seed, snaps: run.snapshots.map(figures), steps: run.snapshots.map((s: DanceSnapshot) => s.step) });
}
const ends = runs.map((r) => r.snaps[r.snaps.length - 1]!);
console.log(`${arm}: mean width at the end ${ends.map((e) => mean(e.map(width)).toFixed(1)).join(', ')}`);
console.log('distance between dances, end of run (rows and columns are seeds 1 to 4; the diagonal is within one meadow):');
for (let a = 0; a < 4; a++) console.log('  ' + [0, 1, 2, 3].map((b) => between(ends[a]!, ends[b]!, a === b).toFixed(2)).join('  '));
for (const r of runs) {
  const end = r.snaps[r.snaps.length - 1]!;
  console.log(`seed ${r.seed}: end against its own earlier snapshots: ` + r.snaps.slice(0, -1).map((s, k) => `${r.steps[k]}: ${between(end, s, false).toFixed(2)}`).join(', '));
}
