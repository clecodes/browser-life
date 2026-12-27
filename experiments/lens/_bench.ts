/**
 * Scratch bench: what a few hand-made outlines do to the light, alone, across the sun's swing.
 *
 *   deno run -A --no-lock experiments/lens/_bench.ts [settings as JSON]
 */
import { catchOf, founderGenome, type Genome, tableSum } from '../../apps/lab/src/lens/kernel.ts';
import { oval, plantGenome } from './_shapes.ts';

const over = JSON.parse(Deno.args[0] ?? '{}');
const show = (name: string, g: Genome) => {
  const sizes = [4800, 7200, 9500].map((j) => { const r = catchOf(g, over, j); return `${(r.bent / r.casts).toFixed(1)} of ${(r.entered / r.casts).toFixed(1)} a cast`; });
  const r = catchOf(g, over);
  console.log(`${name.padEnd(28)} share ${r.share.toFixed(3)} straight ${r.straightShare.toFixed(3)}  by size: ${sizes.join('  ')}`);
};
console.log('tables', tableSum());
show('founder', founderGenome());
show('round, spot middle', { rim: Array(16).fill(12), sx: 0, sy: 0 });
for (const d of [8, 12, 16]) show(`round, spot ${d} down`, { rim: Array(16).fill(12), sx: 0, sy: d });
show('planted oval', plantGenome());
for (const flat of [0.6, 0.7, 0.8, 0.9]) for (const d of [8, 12, 14]) show(`oval ${flat} spot ${d} down`, oval(16, 24, flat, d));
