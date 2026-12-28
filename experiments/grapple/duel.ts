/**
 * Does build decide a fight? Two bodies with the same plan, wires, tissue and weight, one in its evolved shape and one
 * with its squares in a straight row, start next to each other with no food, no upkeep and free muscles, so the only
 * thing that can part them is flesh torn off and eaten.
 *   deno run -A --no-lock experiments/grapple/duel.ts <bodies file> <rounds> [part of parts, as 0/4]
 * Each square keeps its kind and the square it listens to. Its muscles turn with it: that is part of shape. "Twins" is
 * the evolved shape against itself. Every round has its own distance, and sides and facings take turns.
 */
import { Body, GrappleWorld, ready } from '../../apps/lab/src/grapple/world.ts';
import { grow, outline, type Plan, type Square } from '../../apps/lab/src/grapple/plan.ts';
await ready();
const [file, rounds, part = '0/1'] = Deno.args;
const [mine, of] = part.split('/').map(Number);
const alive = JSON.parse(Deno.readTextFileSync(file)) as { plan: Plan }[];
const row = (s: Square[]): Square[] => s.map((q, i) => ({ ...q, x: i, y: 0, heading: 0 }));
const points = (s: Square[]) => new Set(s.flatMap(({ x, y }) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(String))).size;
const span = (s: Square[]) => (Math.max(...s.map((q) => q.x)) - Math.min(...s.map((q) => q.x)) + 1) * 0.5;
const bent = alive.filter((b) => { const s = grow(b.plan); return outline(s) !== outline(row(s)); });
const plans = [...new Map(bent.map((b) => [JSON.stringify(b.plan), b.plan])).values()].filter((_, i) => i % of === mine).slice(0, 8);
function duel(p: Plan, k: number, twin: boolean): number {
  const s = grow(p), a = new Body(p), b = new Body(p, twin ? undefined : row(s));
  b.corner = (a.corner * points(s)) / points(b.squares);
  const gap = 0.05 + ((k >> 3) + (k % 8) / 8) * 0.12, left = k & 1, one = left ? a : b, two = left ? b : a;
  const wide = span(one.squares) + span(two.squares) + gap + 2;
  const w = new GrappleWorld({ matter: 60_000, width: Math.ceil(wide * 10) / 10, founders: 0, rainEvery: 1e9, upkeep: 0, work: 0, hold: 0, mutate: 0, rot: 1e9 }, []);
  w.lay(one, 1 + span(one.squares) / 2, 0, !!(k & 2));
  // The world puts a body down above anything near it. Both should start on the ground, so the second is laid as if alone.
  const [first] = w.bodies.splice(0); w.lay(two, 1 + span(one.squares) + gap + span(two.squares) / 2, 0, !!(k & 4)); w.bodies.unshift(first);
  const low = (b: Body) => Math.min(...b.at.filter((_, i) => i & 1));
  if (w.bodies.length !== 2 || low(one) > 0.26 || low(two) > 0.26) throw new Error('bad start');
  w.cfg.dowry = 1e9;
  for (let i = 0; i < 1200; i++) w.stepOnce();
  if (w.residual() || w.blown) throw new Error('matter lost or a body left the pit');
  const worth = (q: Body) => (w.bodies.includes(q) ? q.stock + q.triangles() * w.cfg.tissue : 0);
  const d = w.torn ? Math.sign(worth(a) - worth(b)) : NaN; w.free(); return d;
}
let ahead = 0, behind = 0;
for (const p of plans) {
  const tally = (twin: boolean) => { const r = Array.from({ length: Number(rounds) }, (_, k) => duel(p, k, twin)); return { win: r.filter((d) => d > 0).length, lose: r.filter((d) => d < 0).length, quiet: r.filter(Number.isNaN).length }; };
  const s = tally(false), t = tally(true);
  if (s.win > s.lose) ahead++; else if (s.win < s.lose) behind++;
  console.log(`${file.slice(-6, -5)} ${outline(grow(p)).padEnd(30)} evolved ${s.win} : ${s.lose} row, nothing torn in ${s.quiet} | twins ${t.win} : ${t.lose}`);
}
console.log(`${file.slice(-6, -5)} part ${part}: ${bent.length} of ${alive.length} bent; evolved shape ahead for ${ahead} plans, behind for ${behind}, of ${plans.length}`);
