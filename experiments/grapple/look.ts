/**
 * One world from limp founders, looked at every so often. Nothing in the world knows these numbers.
 *   deno run -A --no-lock experiments/grapple/look.ts <seed> <steps> [settings as JSON] [file for the bodies alive at the end; also written every 15,000 steps with -15k and so on]
 */
import { GrappleWorld, ready } from '../../apps/lab/src/grapple/world.ts';
import { describe, outline } from '../../apps/lab/src/grapple/plan.ts';
await ready();
const [seed, steps] = Deno.args.map(Number);
const w = new GrappleWorld({ ...JSON.parse(Deno.args[2] || '{}'), seed });
const LOOK = Math.round(steps / 12), WINDOW = 600, t0 = performance.now();
const mid = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1] ?? 0;
const save = (f: string) => Deno.writeTextFileSync(f, JSON.stringify(w.bodies.map((b) => ({ id: b.id, family: b.family, generation: b.generation, plan: b.plan }))));
let was = new Map<number, number>(), torn = 0, births = w.births;
for (let t = 1; t <= steps; t++) {
  w.stepOnce();
  if (w.residual()) throw new Error(`matter off by ${w.residual()} at ${t}`);
  if (Deno.args[3] && t % 15000 === 0) save(Deno.args[3].replace('.json', `-${t / 1000}k.json`));
  if (t % LOOK === LOOK - WINDOW) was = new Map(w.bodies.map((b) => [b.id, b.middle()]));
  if (t % LOOK === 0) {
    const v = w.bodies.filter((b) => was.has(b.id)).map((b) => Math.abs(b.middle() - was.get(b.id)!) / (WINDOW / 60));
    const shapes = new Map<string, number>(); for (const b of w.bodies) { const o = outline(b.squares); shapes.set(o, (shapes.get(o) ?? 0) + 1); }
    const top = [...shapes].sort((a, b) => b[1] - a[1])[0];
    const plans = new Map<string, number>(); for (const b of w.bodies) { const o = describe(b.plan); plans.set(o, (plans.get(o) ?? 0) + 1); }
    const lead = [...plans].sort((a, b) => b[1] - a[1])[0];
    console.log(`seed ${seed} ${(t / 1000).toFixed(0)}k (${((performance.now() - t0) / t).toFixed(2)} ms): ${w.bodies.length} bodies, ${new Set(w.bodies.map((b) => b.family)).size} families, gen ${mid(w.bodies.map((b) => b.generation))}, births ${w.births - births}; travel ${v.filter((x) => x > 0.1).length}, top speed ${Math.max(0, ...v).toFixed(2)}; grips ${w.bodies.filter((b) => b.grip).length}, torn off ${w.torn - torn}, wounded ${w.bodies.filter((b) => b.lost).length}; squares ${mid(w.bodies.map((b) => b.squares.length))}, shapes ${shapes.size}, commonest ${top?.[1]}; crumbs ${w.crumbs.length}, sky ${w.sky}, blown ${w.blown}\n      ${lead?.[1]}: ${lead?.[0].slice(0, 260)}`);
    torn = w.torn; births = w.births;
    if (!w.bodies.length) break;
  }
}
console.log(`seed ${seed} digest ${w.digest()}`);
if (Deno.args[3]) save(Deno.args[3]);
