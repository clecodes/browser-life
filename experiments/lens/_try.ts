/**
 * Scratch: a few thousand steps, timed, with the census and where the drops are (how deep) printed now and then.
 *
 *   deno run -A --no-lock experiments/lens/_try.ts <seed> <steps> [settings as JSON]
 */
import { LensWorld } from '../../apps/lab/src/lens/kernel.ts';

const [seed, steps] = Deno.args.map(Number);
const w = new LensWorld({ ...JSON.parse(Deno.args[2] ?? '{}'), seed });
const t0 = performance.now();
for (let t = 0; t <= steps; t++) {
  if (t % Math.max(1, Math.round(steps / 6)) === 0) {
    const s = w.census();
    if (s.residual || s.lightResidual) throw new Error('lost');
    const deep = w.drops.map((d) => d.y >> 12).sort((a, b) => a - b), n = deep.length;
    const bands = [0, 1, 2, 3].map((b) => deep.filter((y) => y >> 6 === b).length);
    console.log(`${t}: ${s.drops} drops, water ${(s.water / s.total).toFixed(3)}, births ${s.births} deaths ${s.deaths} burns ${s.burns}, depth quarters ${deep[n >> 2]} ${deep[n >> 1]} ${deep[(3 * n) >> 2]}, by band ${bands.join(' ')}, light used ${(s.onSpot / Math.max(1, s.cast)).toFixed(2)}`);
  }
  w.stepOnce();
}
console.log(`${((performance.now() - t0) / steps * 1000).toFixed(1)} ms per 1,000 steps`);
