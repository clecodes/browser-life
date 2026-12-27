/**
 * The table for the note, from the files look.ts wrote: seeds 1 to 4 and their controls side by side.
 *
 *   deno run -A --no-lock experiments/scrawl/compare.ts [seeds, default 1,2,3,4]
 *
 * Every distance is between tallies of the ink alone (style.ts), on a scale of 0 (the same mix of strokes) to 1.
 */
import { apart, type Band, bandOf, MIN_INK, pool } from './style.ts';
import { OUT } from './look.ts';

const seeds = (Deno.args[0] ?? '1,2,3,4').split(',').map(Number);
interface Run { seed: number; control: boolean; steps: number; settings: { width: number }; style: { change: number | null; second: number | null; wobble: number | null }; end: { pens: number; kinds: number; changed: number; commonest: number; generation: number; turnsPerPen: number }; bands: Band[]; points: Record<string, number>[] }
const read = (name: string): Run => JSON.parse(Deno.readTextFileSync(`${OUT}${name}.json`));
const world = seeds.map((s) => read(`seed-${s}`)), control = seeds.map((s) => read(`control-seed-${s}`));
/** The last five bands pooled, or null when they are nearly empty. */
const late = (r: Run) => { const h = pool(r.bands.slice(-5)); return h.reduce((s, v) => s + v, 0) >= MIN_INK ? h : null; };
const far = (a: number[] | null, b: number[] | null) => (a && b ? apart(a, b) : null);
/** Five bands pooled, said as shares. The first band holds the founding sheet and is left out of `early`. */
const shares = (r: Run, from: number, to: number) => {
  const b = r.bands.slice(from, to), x = bandOf(pool(b), b[0].rows[0], b[b.length - 1].rows[1], r.settings.width);
  return `of 1000 squares ${x.density} inked; of 1000 inked ${x.straight} straight, ${x.diagonal} diagonal, ${x.bends} bends, ${x.meets} meeting`;
};
const f = (v: number | null) => (v === null ? 'no ink to compare' : v.toFixed(3));

console.log('| Seed | Late carpet against early carpet | against the carpet before half way | against the carpet just before it | Pens at the end | Control: late against early | before half way | just before |');
console.log('|---|---|---|---|---|---|---|---|');
seeds.forEach((s, i) => {
  const w = world[i], c = control[i];
  console.log(`| ${s} | ${f(w.style.change)} | ${f(w.style.second)} | ${f(w.style.wobble)} | ${w.end.pens} | ${f(c.style.change)} | ${f(c.style.second)} | ${f(c.style.wobble)} |`);
});
console.log('');
for (const [name, runs] of [['world', world], ['control', control]] as const) {
  for (const r of runs) {
    const n = r.bands.length;
    const last = r.points.slice(-10);
    const sum = (k: string) => last.reduce((t, p) => t + Number(p[k]), 0);
    console.log(`${name} seed ${r.seed}: ${r.steps} steps; pens ${r.end.pens}, kinds of stretch ${r.end.kinds}, pens with a changed stretch ${r.end.changed}, commonest changed stretch on ${r.end.commonest}, turns a pen ${r.end.turnsPerPen}, middle generation ${r.end.generation}; in the last fifth: forks ${sum('forks')}, stops ${sum('stops')}, swerves ${sum('swerves')}`);
    console.log(`   early carpet: ${shares(r, 1, 6)}. late carpet: ${shares(r, n - 5, n)}.`);
  }
}
console.log('');
for (const [name, runs] of [['world', world], ['control', control]] as const) {
  const pairs: string[] = [];
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) pairs.push(`${runs[i].seed}-${runs[j].seed} ${f(far(late(runs[i]), late(runs[j])))}`);
  console.log(`Late carpet of one seed against late carpet of another, ${name}: ${pairs.join(', ')}`);
}
console.log(`Late carpet of the world against late carpet of its control: ${seeds.map((s, i) => `seed ${s} ${f(far(late(world[i]), late(control[i])))}`).join(', ')}`);
