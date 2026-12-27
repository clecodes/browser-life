/**
 * Does crawling pay? Copy errors off. First limp bodies alone: do they last, and how much seabed do they cover? Then one
 * crawler to nine limp bodies: do they out-breed them? The crawler is a one-wire mutant found by drawing, used
 * here as a measuring instrument only; no evolving world is ever started from it. This alone
 * cannot tell travel from feet that wave: for that, run look.ts with {"friction":0}, where feet wave and nobody travels.
 *
 *   deno run -A --no-lock experiments/crawl/pays.ts '{"upkeep":1000}' [steps]
 */
import { Body, copyError, CrawlWorld, defaultCrawlConfig, founderGenome, type Genome, rng } from '../../apps/lab/src/crawl/kernel.ts';

const over = JSON.parse(Deno.args[0] ?? '{}');
const steps = Number(Deno.args[1] ?? 150_000);
const c = { ...defaultCrawlConfig(), ...over };
const r = rng(4242);
const found: { g: Genome; d: number; cost: number }[] = [];
for (let k = 0; k < 1500; k++) {
  const g = founderGenome();
  if (!copyError(g, r, c.maxPoints) || !g.wires.length) continue;
  const b = new Body(g, 0);
  for (let t = 0; t < 4000; t++) b.move(c);
  const from = b.middle(), e = b.effort;
  for (let t = 0; t < 4000; t++) b.move(c);
  found.push({ g, d: Math.abs(b.middle() - from) / 4, cost: (b.effort - e) / 4 });
}
found.sort((a, b) => a.d - b.d);
const movers = found.filter((f) => f.d > 0.1);
// The middling one, not the best.
if (!movers.length) throw new Error('no one-error crawler at these settings');
const crawler = movers[movers.length >> 1];
console.log(`${movers.length} one-error crawlers; the middling one goes ${crawler.d.toFixed(2)} units per 1,000 steps and spends ${crawler.cost.toFixed(2)} on it, beside ${(5000 / c.upkeep).toFixed(1)} for staying alive`);
const limp = founderGenome();
for (const [name, start] of [['limp only', [limp]], ['one founder in ten a crawler', [crawler.g, ...Array<Genome>(9).fill(limp)]]] as [string, Genome[]][]) {
  const w = new CrawlWorld({ ...over, mut: 0, seed: 1 }, start);
  console.log(name);
  for (let t = 0; t <= steps; t++) {
    if (t % (steps / 6) === 0) {
      const s = w.census();
      const seen = new Set<number>();
      for (const b of w.bodies) for (const x of b.x) seen.add(Math.floor(w.binOf(x) / 4));
      const n = w.bodies.filter((b) => b.genome.wires.length).length;
      console.log(`  step ${t}: ${n} crawlers, ${w.bodies.length - n} limp, on ${(100 * seen.size / c.width).toFixed(0)}% of the seabed; food lying ${s.ground}, in the pool ${s.reservoir}`);
    }
    w.stepOnce();
  }
}
