/**
 * Can a fight happen at all? A hand-picked crawler, with and without a grip, next to a limp body, both ways round.
 *   deno run -A --no-lock experiments/grapple/puppets.ts
 */
import { GrappleWorld, ready } from '../../apps/lab/src/grapple/world.ts';
import { clonePlan, founder, type Plan } from '../../apps/lab/src/grapple/plan.ts';
await ready();
const quiet = { matter: 40_000, rainEvery: 1e9, upkeep: 0, work: 0, hold: 0, mutate: 0, stiff: 6, muscle: 200 };
const W = (from: number, to: number, w: number) => ({ from, to, w });
const adrift: Plan = { size: 4, kinds: [{ kids: [1, -1, -1], wires: [W(0, 0, 3)] }, { kids: [1, -1, -1], wires: [W(5, 1, 3), W(9, 0, -4), W(0, 0, 1)] }] };
const crawler: Plan = { size: 3, kinds: [
  { kids: [1, -1, -1], wires: [W(3, 0, 3.4), W(7, 1, 0.4), W(8, 1, -1.3)] },
  { kids: [2, -1, -1], wires: [W(3, 0, 3.4), W(7, 1, 0.4)] },
  { kids: [1, -1, -1], wires: [W(3, 0, 3.4), W(7, 1, 0.4), W(8, 1, -1.3)] }] };
{
  const w = new GrappleWorld({ ...quiet, gravity: 0, width: 30 }, [adrift]); const b = w.bodies[0], a = b.soft.centerOfMass();
  let most = 0; for (let i = 0; i < 1200; i++) { w.stepOnce(); most = Math.max(most, ...b.pull.map(Math.abs)); }
  const z = b.soft.centerOfMass(), v = b.soft.particleVelocities(); let spin = 0;
  for (let i = 0; i < b.at.length / 2; i++) spin += (b.at[2 * i] - z.x) * v[2 * i + 1] - (b.at[2 * i + 1] - z.y) * v[2 * i];
  console.log(`adrift, no weight, pulling up to ${most.toFixed(0)}: moved ${Math.hypot(z.x - a.x, z.y - a.y).toExponential(1)}, spin ${spin.toExponential(1)}`); w.free();
}
for (const [tear, jaw] of [[50, 220], [50, 0]]) for (const grips of [true, false]) {
  let lostO = 0, lostB = 0, ate = 0, held = 0, wins = [0, 0];
  for (let run = 0; run < 8; run++) {
    const p = clonePlan(crawler); if (grips) p.kinds[0].wires.push(W(2, 2, 4));
    const side = run & 1;
    const w = new GrappleWorld({ ...quiet, tear, jaw, width: 4.5 + run * 0.2 }, side ? [founder(), p] : [p, founder()]);
    const b = w.bodies[side], o = w.bodies[1 - side];
    for (let i = 0; i < 1500; i++) { w.stepOnce(); if (b.grip) held++; if (w.residual()) throw new Error('matter lost'); }
    lostO += o.lost; lostB += b.lost; ate += b.stock - w.cfg.dowry; if (o.lost > b.lost) wins[side]++; w.free();
  }
  console.log(`tear ${tear} jaw ${jaw} ${grips ? 'grip' : 'no grip'}: held ${held} steps; triangles lost by the limp one ${lostO}, by the crawler ${lostB}; crawler ate ${ate}; came off better from the left ${wins[0]} of 4, right ${wins[1]} of 4`);
}
