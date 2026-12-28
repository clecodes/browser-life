/** Do random bodies keep moving, or settle into a pose? deno run -A --no-lock experiments/grapple/still.ts <seed> <tries> <slips> [settings] */
import { GrappleWorld, ready } from '../../apps/lab/src/grapple/world.ts';
import { copyPlan, describe, Dice, founder } from '../../apps/lab/src/grapple/plan.ts';
await ready();
const [seed, tries, slips] = Deno.args.map(Number);
const d = new Dice(seed);
let wired = 0, beating = 0, off = 0; const far: [number, string][] = [];
for (let t = 0; t < tries; t++) {
  let p = founder(); for (let k = 0; k < slips; k++) p = copyPlan(p, 1, d);
  const w = new GrappleWorld({ matter: 9000, rainEvery: 1e9, upkeep: 0, work: 0, hold: 0, width: 60, ...JSON.parse(Deno.args[3] ?? '{}') }, [p]);
  const b = w.bodies[0];
  for (let i = 0; i < 300; i++) w.stepOnce();
  if (b.ground.some((g, s) => !g && b.squares[s].y === 0)) off++;
  const x = b.middle(), lo = b.signal.slice(), hi = b.signal.slice();
  for (let i = 0; i < 900; i++) { w.stepOnce(); b.signal.forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); }
  if (hi.some((v) => Math.abs(v) > 0.05)) wired++;
  if (hi.some((v, k) => v - lo[k] > 0.1)) beating++;
  far.push([Math.abs(b.middle() - x), describe(p)]); w.free();
}
far.sort((a, b) => b[0] - a[0]);
console.log(`${Deno.args[3] ?? 'as set'}: pulled ${wired}, kept beating ${beating}, lifted a square ${off}, of ${tries}; travelled top ${far.slice(0, 5).map((f) => f[0].toFixed(2)).join(' ')}; over half a unit ${far.filter((f) => f[0] > 0.5).length}\n   ${far[0][1]}`);
