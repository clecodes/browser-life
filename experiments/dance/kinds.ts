/**
 * Rings and the rest. A measure made AFTER seeing the pictures of seeds 1 to 4, so it proves nothing by itself.
 *
 * In the end-of-run pictures some figures are hollow rings and some are strokes through their own middle. This sorts
 * every settled dance in every saved snapshot by that one thing: a ring spends less than a twentieth of its round
 * within 3 squares of its own middle. For the rest it gives the direction of the long axis (0 is east-west, 90 is
 * north-south, as drawn) and how long the figure is against how wide.
 *
 *   deno run -A --no-lock experiments/dance/kinds.ts [folder] [seed|control-seed]
 *
 * It also says how far each snapshot's non-rings are from the non-rings of the same run's last snapshot, and from the
 * last snapshot of the other runs (mean distance to the nearest one, in squares).
 */
import { DANCE, type DanceSnapshot } from '../../apps/lab/src/dance/kernel.ts';
import { apart, type Figure, figureOf, longAxis as axis, throughMiddle, width } from '../../apps/lab/src/dance/measure.ts';

const dir = Deno.args[0] ?? 'runs/ideas-2026-12-24/dance', arm = Deno.args[1] ?? 'seed';
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);

const nearest = (a: Figure[], b: Figure[]) => (a.length && b.length ? mean(a.map((f) => Math.min(...b.map((g) => apart(f, g))))) : NaN);

const runs: { seed: number; steps: number[]; rest: Figure[][] }[] = [];
for (const seed of [1, 2, 3, 4]) {
  const run = JSON.parse(await Deno.readTextFile(`${dir}/${arm}-${seed}.json`));
  const rest: Figure[][] = [];
  console.log(`${arm} ${seed}`);
  for (const s of run.snapshots as DanceSnapshot[]) {
    const figs = s.flyers.filter((f) => f.mode === DANCE).map((f) => figureOf(s.cfg, f.dance));
    const rings = figs.filter((f) => throughMiddle(f) < 0.05), others = figs.filter((f) => throughMiddle(f) >= 0.05);
    rest.push(others);
    const ax = others.map(axis);
    // Directions bunch in a half circle, so average them as doubled angles.
    const c = mean(ax.map((a) => Math.cos((a.angle * Math.PI) / 90))), sn = mean(ax.map((a) => Math.sin((a.angle * Math.PI) / 90)));
    const dirMean = ((Math.atan2(sn, c) * 90) / Math.PI + 180) % 180, agree = Math.hypot(c, sn);
    console.log(`  ${String(s.step).padStart(8)}: ${figs.length} dances, ${rings.length} rings (width ${mean(rings.map(width)).toFixed(1)}), ${others.length} through the middle` + (others.length ? ` (width ${mean(others.map(width)).toFixed(1)}, ${mean(ax.map((a) => a.long)).toFixed(1)} times as long as wide, long axis about ${dirMean.toFixed(0)} degrees, agreement ${agree.toFixed(2)}); rings to the rest ${nearest(rings, others).toFixed(2)}` : ''));
  }
  runs.push({ seed, steps: run.snapshots.map((s: DanceSnapshot) => s.step), rest });
}
console.log('\nnon-rings: mean distance to the nearest non-ring at the end of the same run, by snapshot');
for (const r of runs) console.log(`  seed ${r.seed}: ` + r.rest.slice(0, -1).map((v, k) => `${r.steps[k]}: ${nearest(v, r.rest[r.rest.length - 1]!).toFixed(2)}`).join(', '));
console.log('non-rings at the end: mean distance to the nearest non-ring at the end of each run (rows and columns are seeds 1 to 4)');
for (const a of runs) console.log('  ' + runs.map((b) => (a === b ? '   -' : nearest(a.rest[a.rest.length - 1]!, b.rest[b.rest.length - 1]!).toFixed(2))).join('  '));
