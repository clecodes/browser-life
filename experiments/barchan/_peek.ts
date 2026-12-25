/**
 * A few seconds of a desert, as numbers and a rough map. For checking by hand; nothing depends on it.
 *
 *   deno run -A --no-lock experiments/barchan/_peek.ts <seed> <steps> [settings as JSON]
 */
import { BarchanWorld } from '../../apps/lab/src/barchan/kernel.ts';
import { findHeaps } from '../../apps/lab/src/barchan/observe.ts';

const seed = Number(Deno.args[0] ?? 1), steps = Number(Deno.args[1] ?? 1_000_000);
const w = new BarchanWorld({ ...JSON.parse(Deno.args[2] ?? '{}'), seed });
const t0 = performance.now();
w.run(steps);
const secs = (performance.now() - t0) / 1000;
const s = w.census();
console.log(`${steps} steps in ${secs.toFixed(1)} s (${Math.round(steps / secs / 1000)}k a second); hops ${w.hops} slides ${w.slides} rubs ${w.rubs} copies ${w.copies} slips ${w.slips} misses ${w.misses}`);
console.log(JSON.stringify(s), w.digest());
const f = findHeaps(w);
console.log(`${f.heaps.length} heaps; squares ${f.heaps.map((d) => d.squares).sort((a, b) => b - a).slice(0, 12).join(' ')}; horns ${f.heaps.filter((d) => d.horns > 0).length}`);
const W = w.cfg.width, H = w.cfg.height;
for (let y = 0; y < H; y += 4) {
  let line = '';
  for (let x = 0; x < W; x += 2) {
    let m = 0;
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 2; dx++) m = Math.max(m, w.h[(y + dy) * W + x + dx]!);
    line += ' .:-=+*#%@'[Math.min(9, Math.ceil(m / 2))];
  }
  console.log(line);
}
