/**
 * How hand-placed compound cells lose their parts: counts, per kind of cell, births, deaths by hunger and by wear, and guests set free, every
 * --report steps, with mean stores. Nothing here evolved.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-trace.ts --p '<json line of eukaryote-search.ts>' --seed 1 --steps 4000 [--rival founder]
 */
import { dish, type Kind } from './eukaryote-summit.ts';
import { splitSearch } from './eukaryote-search.ts';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const p = { ...JSON.parse(a.p), ...JSON.parse(a.ov ?? '{}') };
const { physics, compound } = splitSearch(p);
const kinds: Kind[] = a.rival === 'founder' ? [{ host: [4, 4, 4, 4], ht: [1, 15, 0, 0], guests: [] }, compound] : [compound];
const { w, count } = dish(Number(a.seed ?? 1), kinds, Number(a.each ?? 40), physics);
const at = kinds.length - 1;
const name = (f: number, inside: boolean): string => (f === 100 + at ? (inside ? 'host inside' : 'host') : f >= 1000 ? `${(f - 1000) % 10 === 0 ? 'light' : 'recover'}${inside ? '' : ' free'}` : 'rival');
interface Was { cid: number; fam: number; inside: boolean; store: number }
let was: Was[] = [];
const snap = (): Was[] => { const o: Was[] = []; for (let c = 0; c < w.cap; c++) if (w.alive[c]) o.push({ cid: w.cid[c], fam: w.fam[c], inside: w.hostOf[c] >= 0, store: w.store[c] }); return o; };
const report = Number(a.report ?? 500);
const steps = Number(a.steps ?? 4000);
let tally = new Map<string, { n: number; store: number; born: number; starved: number; wore: number; freed: number; taken: number }>();
const row = (k: string) => { let r = tally.get(k); if (!r) { r = { n: 0, store: 0, born: 0, starved: 0, wore: 0, freed: 0, taken: 0 }; tally.set(k, r); } return r; };
was = snap();
for (let s = 1; s <= steps; s++) {
  w.stepOnce();
  const now = snap();
  const m = new Map(now.map((c) => [c.cid, c]));
  const old = new Set(was.map((c) => c.cid));
  for (const c of was) {
    const n = m.get(c.cid);
    const r = row(name(c.fam, c.inside));
    r.n++;
    r.store += c.store;
    if (!n) { if (c.store < w.cfg.minStore + 3) r.starved++; else r.wore++; } else if (c.inside && !n.inside) r.freed++;
    else if (!c.inside && n.inside) r.taken++;
  }
  for (const c of now) if (!old.has(c.cid)) row(name(c.fam, c.inside)).born++;
  was = now;
  if (s % report !== 0) continue;
  const c = count()[at];
  console.log(`${s} whole ${c.whole} outer ${c.outer} | food ${w.census().food} R ${w.reservoir}`);
  for (const [k, r] of [...tally].sort()) console.log(`    ${k.padEnd(13)} mean number ${(r.n / report).toFixed(0).padStart(5)} store ${(r.store / r.n).toFixed(0).padStart(4)}  per 100 cells per 100 steps: born ${((r.born / r.n) * 1e4).toFixed(1)} starved ${((r.starved / r.n) * 1e4).toFixed(1)} wore ${((r.wore / r.n) * 1e4).toFixed(1)} freed ${((r.freed / r.n) * 1e4).toFixed(1)} taken ${((r.taken / r.n) * 1e4).toFixed(1)}`);
  tally = new Map();
}
