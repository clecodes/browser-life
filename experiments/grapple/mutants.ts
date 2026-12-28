/** How often do blind copying errors make something that crawls, or something that rips a neighbour? deno run -A --no-lock experiments/grapple/mutants.ts <tries> <slips> [settings as JSON] */
import { GrappleWorld, ready } from '../../apps/lab/src/grapple/world.ts';
import { copyPlan, describe, Dice, founder, type Plan } from '../../apps/lab/src/grapple/plan.ts';
await ready();
const [tries, slips] = Deno.args.map(Number); const more = JSON.parse(Deno.args[2] ?? '{}');
const d = new Dice(Number(Deno.args[3] ?? 7)); let crawl = 0, rip = 0, self = 0, blown = 0; const best: [number, string][] = [], rips: string[] = [];
const quiet = { matter: 40_000, rainEvery: 1e9, upkeep: 0, work: 0, hold: 0, mutate: 0, ...more };
for (let t = 0; t < tries; t++) {
  let p: Plan = founder(); for (let k = 0; k < slips; k++) p = copyPlan(p, 1, d);
  { const w = new GrappleWorld({ ...quiet, width: 60 }, [p]); const b = w.bodies[0]; for (let i = 0; i < 300; i++) w.stepOnce(); const a = b.middle(); for (let i = 0; i < 900; i++) w.stepOnce(); const v = Math.abs(b.middle() - a); if (v > 1) { crawl++; best.push([v, describe(p)]); } if (b.lost) self++; blown += w.blown; if (w.residual()) throw new Error('residual'); w.free(); }
  { const w = new GrappleWorld({ ...quiet, width: 5 }, [p, founder()]); const [b, o] = w.bodies; for (let i = 0; i < 900; i++) w.stepOnce(); if (o.lost) { rip++; rips.push(o.lost + '/' + b.lost + ' ate ' + (b.stock - w.cfg.dowry) + ': ' + describe(p)); } blown += w.blown; if (w.residual()) throw new Error('residual'); w.free(); }
}
best.sort((a, b) => b[0] - a[0]);
console.log(Deno.args[2] ?? 'as set', '| crawl', crawl, 'rip', rip, 'tear themselves', self, 'of', tries, 'blown', blown); for (const [v, s] of best.slice(0, 2)) console.log('  ', v.toFixed(1), s); for (const s of rips.slice(0, 3)) console.log('   rip', s);
