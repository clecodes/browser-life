/**
 * Can copying reach a better outline from the founder?
 *
 * The measure is the bench in the kernel: one outline alone, at a standard size, across the sun's swing. Its `catch`
 * is the packets that land on its spot per cast with the light bending. With straight rays every outline that holds
 * its spot catches the same (printed once), so a higher catch is the outline's doing.
 *
 * Part 1 scans every outline one copy error from the founder. For each it asks: does the catch change (by more than
 * a fiftieth), and does the drop still work (it still catches at least half what the founder does)?
 * Part 2 walks: from the founder, make one copy at a time with the world's own copying (`copyGenome`, at the world's
 * error rates, so most copies are exact) and keep a changed copy only if it catches more. This is strictly uphill,
 * with a perfect eye for selection, so it says what copying can reach, not what a world will reach.
 *
 *   deno run -A --no-lock experiments/lens/mutants.ts [walks, default 8] [copies per walk, default 20000] [settings as JSON]
 */
import { type Catch, copyGenome, defaultLensConfig, founderGenome, MAX_PIECES, sameGenome } from '../../apps/lab/src/lens/kernel.ts';
import { plantGenome } from './_shapes.ts';
import { bench, neighbours, rng } from './_measure.ts';

const walks = Number(Deno.args[0] ?? 8), tries = Number(Deno.args[1] ?? 20000);
const cfg = { ...defaultLensConfig(), ...JSON.parse(Deno.args[2] ?? '{}') };
const measure = bench(cfg), per = (c: Catch) => c.bent / c.casts;
const founder = founderGenome(), base = per(measure(founder)), planted = per(measure(plantGenome()));
if (!(base > 0)) throw new Error('the founder catches nothing, so nothing can be compared with it');
console.log(`alone, the founder's spot catches ${base.toFixed(1)} packets a cast with bent light (${(measure(founder).straight / measure(founder).casts).toFixed(1)} with straight rays); the planted oval ${planted.toFixed(1)}`);

const near = neighbours(founder).map((n) => ({ what: n.what, catch: per(measure(n.g)), share: measure(n.g).share }));
const changed = near.filter((n) => Math.abs(n.catch - base) > base / 50), works = near.filter((n) => n.catch >= base / 2);
const better = near.filter((n) => n.catch > base * 1.05), worse = near.filter((n) => n.catch < base * 0.95);
console.log(`one error away: ${near.length} outlines. ${changed.length} change the catch, ${works.length} still work, ${better.length} catch over 5% more, ${worse.length} over 5% less`);
const best = [...near].sort((a, b) => b.catch - a.catch);
console.log(`  best: ${best.slice(0, 3).map((n) => `${n.what} ${n.catch.toFixed(1)}`).join('; ')}`);
console.log(`  worst: ${best.slice(-3).map((n) => `${n.what} ${n.catch.toFixed(1)}`).join('; ')}`);

const marks = [...new Set([Math.round(tries / 20), Math.round(tries / 5), Math.round(tries / 2), tries])].filter((m) => m >= 1);
const ends: { catch: number; changed: number; kept: number; g: unknown; at: number[] }[] = [];
for (let k = 0; k < walks; k++) {
  const r = rng(1000 + k);
  let g = founderGenome(), s = base, kept = 0, changedCopies = 0;
  const at: number[] = [];
  for (let t = 1; t <= tries; t++) {
    const draws = Array.from({ length: MAX_PIECES + 1 }, r); // a fixed number of draws per copy, in a fixed order
    const m = copyGenome(g, cfg.copyError, cfg.spotError, (i) => draws[i]);
    if (!sameGenome(m, g)) { changedCopies++; const v = per(measure(m)); if (v > s) { g = m; s = v; kept++; } }
    if (marks.includes(t)) at.push(s);
  }
  ends.push({ catch: s, changed: changedCopies, kept, g, at });
  console.log(`walk ${k + 1}: ${marks.map((m, i) => `after ${m} copies ${at[i].toFixed(1)}`).join(', ')}; ${changedCopies} copies had an error, ${kept} kept; ends ${JSON.stringify(g)}`);
}
const reach = ends.filter((e) => e.catch >= planted).length, twice = ends.filter((e) => e.catch >= 1.5 * base).length;
console.log(`${twice} of ${walks} walks reach one and a half times the founder's catch, ${reach} of ${walks} reach the planted oval's`);
await Deno.mkdir('runs/ideas-2026-12-24/lens', { recursive: true });
await Deno.writeTextFile('runs/ideas-2026-12-24/lens/mutants.json', JSON.stringify({ settings: cfg, founder: base, planted, near, changed: changed.length, works: works.length, better: better.length, worse: worse.length, marks, walks: ends, half: twice, reach }, null, 1));
