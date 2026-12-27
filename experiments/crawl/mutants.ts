/**
 * Can the limp founder take a first step? Random mutants of it, each alone on bare ground. Nothing is selected.
 *
 *   deno run -A --no-lock experiments/crawl/mutants.ts [how many of each]
 *
 * Only travel in the second half of 20,000 steps counts, so one lurch at birth does not. Pass mark, set before the first
 * run: after three copy errors or fewer, at least 1 in 200 goes on travelling its own length (2 units) or more, and at
 * least one mutant does it with one or two. Otherwise change the starting body or drop the idea.
 */
import { Body, copyError, defaultCrawlConfig, founderGenome, type Genome, rng } from '../../apps/lab/src/crawl/kernel.ts';

const n = Number(Deno.args[0] ?? 400);
const c = defaultCrawlConfig();
const wires = (g: Genome) => g.wires.map((w) => `${['on', 'touch', 'spring'][w.kind]}${w.kind ? w.from : ''}→${w.to}×${w.w.toFixed(1)}`).join(' ');
for (const errors of [1, 2, 3, 5, 8]) {
  const r = rng(1000 + errors);
  const all = Array.from({ length: n }, () => {
    const g = founderGenome();
    for (let k = 0; k < errors;) if (copyError(g, r, c.maxPoints)) k++;
    const b = new Body(g, 0);
    for (let t = 0; t < 10_000; t++) b.move(c);
    const from = b.middle(), effort = b.effort;
    for (let t = 0; t < 10_000; t++) b.move(c);
    return { g, d: Math.abs(b.middle() - from), cost: b.effort - effort };
  }).sort((p, q) => q.d - p.d);
  const over = (d: number) => all.filter((a) => a.d >= d).length;
  console.log(`${errors} errors: ${over(2)} of ${n} travel 2 units or more, ${over(0.2)} travel 0.2; best ${all.slice(0, 4).map((a) => `${a.d.toFixed(1)} (cost ${a.cost.toFixed(1)})`).join(', ')}`);
  for (const a of all.slice(0, 2)) if (a.d >= 0.2) console.log(`    ${a.d.toFixed(1)}: ${a.g.points.length} points; ${wires(a.g)}`);
}
