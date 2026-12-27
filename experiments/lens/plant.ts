/**
 * Can selection see a good outline if we plant one?
 *
 * A tank of lumpy founders, with 3 of the 48 (about 6%) swapped for a hand-made oval that gathers light on its own
 * spot. Copying is exact here (no errors), so the only question is whether the oval's family grows.
 *
 * The same is done with straight rays (the control). That arm is a measured baseline, not a guaranteed tie: the oval's
 * spot sits lower in its body than the founder's, and where a spot sits can matter a little even to straight rays.
 *
 *   deno run -A --no-lock experiments/lens/plant.ts <seed> <steps> [settings as JSON]
 *
 * Writes runs/ideas-2026-12-24/lens/plant-seed-<n>.json. Use seeds 5 and 6.
 */
import { LensWorld, sameGenome } from '../../apps/lab/src/lens/kernel.ts';
import { plantGenome } from './_shapes.ts';

const [seed, steps] = Deno.args.map(Number);
const over = JSON.parse(Deno.args[2] ?? '{}');
const plant = plantGenome();
const out: Record<string, unknown> = { seed, steps, plant };
for (const straight of [false, true]) {
  const w = new LensWorld({ ...over, seed, straight, copyError: 0, spotError: 0 });
  // Three different founders, spread over the tank, become ovals. Their places and their jelly stay as they were.
  const picked = new Set<number>();
  for (let k = 0; picked.size < Math.min(3, w.drops.length); k++) { let i = (seed * 7 + k * 17) % w.drops.length; while (picked.has(i)) i = (i + 1) % w.drops.length; picked.add(i); }
  for (const i of picked) { const d = w.drops[i]; d.rim = [...plant.rim]; d.sx = plant.sx; d.sy = plant.sy; }
  w.check();
  const series: { step: number; drops: number; ovals: number }[] = [];
  const every = Math.max(1, Math.round(steps / 20));
  for (let t = 0; t <= steps; t++) {
    if (t % every === 0 || t === steps) {
      const c = w.census();
      if (c.residual !== 0 || c.lightResidual !== 0) throw new Error(`step ${t}: ${c.residual} jelly, ${c.lightResidual} light`);
      series.push({ step: t, drops: c.drops, ovals: w.drops.filter((d) => sameGenome(d, plant)).length });
    }
    if (t < steps) w.stepOnce();
  }
  const end = series[series.length - 1];
  console.log(`seed ${seed} ${straight ? 'straight rays' : 'bent light'}: ovals ${series.filter((_, i) => i % 4 === 0).map((s) => `${s.ovals}/${s.drops}`).join(' ')}; ends ${end.ovals} of ${end.drops}`);
  out[straight ? 'control' : 'bent'] = series;
}
await Deno.mkdir('runs/ideas-2026-12-24/lens', { recursive: true });
await Deno.writeTextFile(`runs/ideas-2026-12-24/lens/plant-seed-${seed}.json`, JSON.stringify(out));
