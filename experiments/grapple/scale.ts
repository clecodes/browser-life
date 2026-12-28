/** What a step costs as a world gets bigger at the same crowding. deno run -A --no-lock experiments/grapple/scale.ts */
import { DEFAULTS, GrappleWorld, ready } from '../../apps/lab/src/grapple/world.ts';
await ready();
for (const k of [1, 2, 4, 8]) {
  const w = new GrappleWorld({ seed: 2, width: 90 * k, matter: DEFAULTS.matter * k, founders: 40 * k, spots: 4 * k, heap: 2 * k > 8 ? 16 : 2 * k });
  for (let i = 0; i < 300; i++) w.stepOnce();
  const t = performance.now(); for (let i = 0; i < 200; i++) w.stepOnce();
  console.log(`${w.bodies.length} bodies, ${w.crumbs.length} food: ${((performance.now() - t) / 200).toFixed(1)} ms a step`); w.free();
}
