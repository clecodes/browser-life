/**
 * How much of an individual is a compound cell? From a kept dish, --steps on: a probe for climb 2, scores nothing.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-whole.ts --from runs/softroam/kept/d4-seed1.bin [--steps 20000] [--ov '{...}'] [--seed n]
 *
 * Readings every 1,000 steps over the last half: how many host divisions the lines inside have passed (oldest kept line per host), hosts by number of
 * guests and of kinds, how a daughter fares (does she get both kinds), where guests come from (born inside or swallowed), how they end, who the free cells are.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { innerCensus, mainJob } from '../../apps/lab/src/softroam/inner.ts';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), { ...JSON.parse(a.ov ?? '{}'), ...(a.seed ? { seed: Number(a.seed) } : {}) });
if (w.cfg.seed > 12) throw new Error('only seeds 1 to 12');
const steps = Number(a.steps ?? 20000);
const s0 = { sw: w.swallowed, ib: w.innerBirths, id: w.innerDeaths, fr: w.freed, dv: w.divisions, dg: w.digested, lk: w.leaked, sh: w.shared, li: w.lightIncome, rc: w.recovered, fd: w.fedIncome };
const kinds = (c: number): Set<number> => { const s = new Set<number>(); for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) { const m = mainJob(w, g); if (m >= 0) s.add(m); } return s; };
let both = 0, one = 0, none = 0, hostDiv = 0;
const known = new Map<number, number>();
const oldest: number[] = [], twoOld: number[] = [], sizes: number[] = [], kindsN = [0, 0, 0, 0, 0];
const matter = { host: 0, guest: 0, free: 0 }; let reads = 0, free = 0, hosts = 0;
const life: number[] = [];
let prev = new Map<number, number>();
for (let i = 1; i <= steps; i++) {
  w.stepOnce();
  // Host divisions: a free cell born this step whose mother held two kinds the step before.
  const now = new Map<number, number>();
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c] || w.hostOf[c] >= 0) continue;
    if (w.guestN[c] > 1) { const k = kinds(c).size; if (k > 1) now.set(w.cid[c], k); }
    if (w.bornStep[c] === w.step && w.kin.host[w.cid[c]] === 0 && (prev.get(w.kin.mother[w.cid[c]]) ?? 0) > 1) {
      hostDiv++;
      const k = kinds(c).size;
      if (k > 1) both++; else if (k === 1) one++; else none++;
    }
  }
  for (const id of prev.keys()) if (!now.has(id) && known.has(id)) { life.push(w.step - known.get(id)!); known.delete(id); }
  for (const id of now.keys()) if (now.get(id)! > 1 && !known.has(id)) known.set(id, w.step);
  prev = now;
  if (i <= steps / 2 || i % 1000 !== 0) continue;
  reads++;
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    if (w.hostOf[c] >= 0) { matter.guest += w.store[c]; continue; }
    if (w.guestN[c] === 0) { free++; matter.free += w.store[c]; continue; }
    hosts++; matter.host += w.store[c]; sizes.push(w.guestN[c]);
    const by = new Map<number, number>(); let old = 0;
    for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) { old = Math.max(old, w.passes[g]); const m = mainJob(w, g); if (m >= 0) by.set(m, Math.max(by.get(m) ?? 0, w.passes[g])); }
    oldest.push(old); kindsN[Math.min(4, by.size)]++;
    // The lesser of the two longest lines of different kinds.
    const v = [...by.values()].sort((x, y) => y - x); if (v.length > 1) twoOld.push(v[1]);
  }
}
const q = (v: number[]): string => { v.sort((x, y) => x - y); return [0.1, 0.5, 0.9, 1].map((p) => v[Math.min(v.length - 1, Math.floor(p * v.length))]).join('/'); };
const k = steps / 1000, f = (x: number): string => (x / k).toFixed(0), c = innerCensus(w), M = w.total * reads / 100;
console.log(`${a.from.split('/').at(-1)} ${a.ov ?? ''} step ${w.step} residual ${w.census().residual}
  a reading: free ${(free / reads).toFixed(0)} hosts ${(hosts / reads).toFixed(0)} guests/host ${q(sizes)} | hosts by kinds inside 0..4: ${kindsN.map((n) => (n / reads).toFixed(0)).join(' ')} | matter % host ${(matter.host / M).toFixed(1)} guest ${(matter.guest / M).toFixed(1)} free ${(matter.free / M).toFixed(1)}
  host divisions passed (10/50/90/100%): longest line ${q(oldest)}, second kind's longest ${q(twoOld)}
  daughters of two-kind hosts ${hostDiv}: both kinds ${(100 * both / hostDiv).toFixed(0)}% one ${(100 * one / hostDiv).toFixed(0)}% none ${(100 * none / hostDiv).toFixed(0)}% | steps a two-kind host lasts ${q(life)}
  per 1,000 steps: swallowed ${f(w.swallowed - s0.sw)} born inside ${f(w.innerBirths - s0.ib)} died inside ${f(w.innerDeaths - s0.id)} freed ${f(w.freed - s0.fr)} divisions ${f(w.divisions - s0.dv)} | income light ${f(w.lightIncome - s0.li)} recovered ${f(w.recovered - s0.rc)} food ${f(w.fedIncome - s0.fd)} | digested ${f(w.digested - s0.dg)} leaked ${f(w.leaked - s0.lk)} shared ${f(w.shared - s0.sh)}
  means: free ${c.free.map((x) => x.toFixed(1)).join(' ')} | host ${c.host.map((x) => x.toFixed(1)).join(' ')} | guest ${c.guest.map((x) => x.toFixed(1)).join(' ')}`);
