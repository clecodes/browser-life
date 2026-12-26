/**
 * Step 1 of the moves climb (docs/moves-2026-12-26/PROMPT.md, section 5.1): is there anything to sense and anywhere to go? A probe: it scores nothing.
 *
 *   deno run -A --no-lock experiments/softroam/moves-step1.ts --grown runs/softroam/kept/b1-seed1.bin [--steps 5000]
 *       a grown BODIES_WORLD dish under its own settings: how far a cell travels in 1,000 steps (straight line, cells alive at both ends), swim points,
 *       the three movement genes, what happens to cells (swallowed, died outside, died inside), and how patchy food, scent and light are.
 *   deno run -A --no-lock experiments/softroam/moves-step1.ts --founders 1 [--steps 240000] [--chase 0] [--mut 0] [--keep dish.bin.gz] [--ov '{...}']
 *       the same dish from identical founders with the chase gene set (default 0) and the gene copy errors set (default 0, so the three genes are held).
 *       ALIVE: 150 outer cells or more at every reading (every 5,000 steps).
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { keepWorld, wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { J_SWIM, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { BODIES_WORLD } from '../../apps/lab/src/softroam/inner.ts';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const U = 1024;
const f1 = (x: number): string => x.toFixed(1);
const f2 = (x: number): string => x.toFixed(2);
const q = (v: number[], p: number): number => (v.length === 0 ? 0 : [...v].sort((x, y) => x - y)[Math.min(v.length - 1, Math.floor(p * v.length))]);

interface Tally { outer: number; guests: number; joined: number; singles: number }
function tally(w: SoftRoamWorld): Tally {
  const t: Tally = { outer: 0, guests: 0, joined: 0, singles: 0 };
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    if (w.hostOf[c] >= 0) { t.guests++; continue; }
    t.outer++;
    if (w.bodySize[w.body[c]] > 1) t.joined++; else t.singles++;
  }
  return t;
}

/** Straight-line travel over `lag` steps of outer cells alive (and outer) at both ends, in tiles: all, single cells, joined cells. */
function window(w: SoftRoamWorld, lag: number): { all: number[]; single: number[]; joined: number[]; path: number } {
  const at = new Map<number, [number, number]>();
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0) at.set(w.cid[c], [w.x[c], w.y[c]]);
  const t0 = w.census().travel;
  let cellSteps = 0;
  for (let i = 0; i < lag; i++) { w.stepOnce(); cellSteps += w.census().cells; }
  const out = { all: [] as number[], single: [] as number[], joined: [] as number[], path: (w.census().travel - t0) / Math.max(1, cellSteps) / U * 1000 };
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c] || w.hostOf[c] >= 0) continue;
    const was = at.get(w.cid[c]);
    if (!was) continue;
    const d = Math.hypot(w.dlt(was[0], w.x[c]), w.dlt(was[1], w.y[c])) / U;
    out.all.push(d);
    (w.bodySize[w.body[c]] > 1 ? out.joined : out.single).push(d);
  }
  return out;
}

function fields(w: SoftRoamWorld): string {
  const food = Array.from(w.food);
  const mean = food.reduce((s, v) => s + v, 0) / food.length;
  const sd = Math.sqrt(food.reduce((s, v) => s + (v - mean) ** 2, 0) / food.length);
  const withFood = food.filter((v) => v > 0).length / food.length;
  const top10 = [...food].sort((x, y) => y - x).slice(0, Math.ceil(food.length / 10)).reduce((s, v) => s + v, 0) / Math.max(1, mean * food.length);
  const scent = Array.from(w.scent);
  const sMean = scent.reduce((s, v) => s + v, 0) / scent.length;
  const light: number[] = [];
  for (let x = 0; x < w.size; x++) light.push(w.light(x, 0));
  const lit = light.filter((v) => v > 0).length / light.length;
  return `food: mean ${f2(mean)} a tile, sd ${f2(sd)} (cv ${f2(sd / Math.max(1e-9, mean))}), tiles with food ${f1(100 * withFood)}%, top tenth of tiles hold ${f1(100 * top10)}% | scent: mean ${f1(sMean)}, 10th/50th/90th ${q(scent, 0.1)}/${q(scent, 0.5)}/${q(scent, 0.9)} | light: ${f1(100 * lit)}% of columns lit, most ${Math.max(...light)} of 256, the band goes round once in ${w.cfg.day} steps (${f2(w.size / (w.cfg.day ?? 1))} tiles a step)`;
}

function genes(w: SoftRoamWorld): string {
  const g: number[][] = [[], [], []];
  const swim: number[] = [];
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c] || w.hostOf[c] >= 0) continue;
    for (let k = 0; k < 3; k++) g[k].push(w.genes[c * 5 + k]);
    swim.push(w.job[c * 4 + J_SWIM]);
  }
  const m = (v: number[]): string => `${f1(v.reduce((s, x) => s + x, 0) / Math.max(1, v.length))} (${q(v, 0.1)} to ${q(v, 0.9)})`;
  return `outer cells' genes, mean (10th to 90th): chase ${m(g[0])} drive ${m(g[1])} turn ${m(g[2])} | swim points ${m(swim)}, with none ${f1((100 * swim.filter((x) => x === 0).length) / Math.max(1, swim.length))}%`;
}

function movement(w: SoftRoamWorld, lag = 1000): string {
  const before = { sw: w.swallowed, inner: w.innerDeaths, outer: w.census().cellDeaths, freed: w.freed, div: w.census().divisions };
  const t = tally(w);
  const m = window(w, lag);
  const s = (v: number[]): string => `${f1(q(v, 0.5))} (${f1(q(v, 0.1))} to ${f1(q(v, 0.9))}, n ${v.length})`;
  const c = w.census();
  const sw = w.swallowed - before.sw, inner = w.innerDeaths - before.inner, outer = c.cellDeaths - before.outer - inner;
  return `outer ${t.outer} (joined ${t.joined}, single ${t.singles}) guests ${t.guests} | tiles in ${lag} steps, straight line, median (10th to 90th): all ${s(m.all)} single ${s(m.single)} joined ${s(m.joined)}; path ${f1(m.path)} tiles per cell per 1,000 steps | in ${lag} steps: swallowed ${sw}, set free ${w.freed - before.freed}, died inside ${inner}, died outside ${outer}, divisions ${c.divisions - before.div}; swallowed of all that left the outside ${f1((100 * sw) / Math.max(1, sw + outer))}% | residual ${c.residual}`;
}

if (a.grown) {
  const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.grown))));
  if (!(w.cfg.seed >= 1 && w.cfg.seed <= 4)) throw new Error('only seeds 1 to 4');
  console.log(`GROWN ${a.grown.split('/').at(-1)} seed ${w.cfg.seed} step ${w.step} thrustMax ${w.cfg.thrustMax} vMax ${w.cfg.vMax} keep ${w.cfg.keep} turnMax ${w.cfg.turnMax} moveCost ${w.cfg.moveCost} jobSwim ${w.cfg.jobSwim}`);
  console.log(`  ${genes(w)}`);
  console.log(`  ${fields(w)}`);
  const steps = Number(a.steps ?? 5000);
  for (let s = 0; s < steps; s += 1000) console.log(`  ${movement(w)}`);
} else {
  const seed = Number(a.founders);
  if (!(seed >= 1 && seed <= 4)) throw new Error('only seeds 1 to 4');
  const steps = Number(a.steps ?? 240_000), chase = Number(a.chase ?? 0), mut = Number(a.mut ?? 0);
  const w = foundSoftRoam({ seed, start: 'inner', overrides: { ...BODIES_WORLD, mut, ...JSON.parse(a.ov ?? '{}') } });
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) w.genes[c * 5] = chase;
  console.log(`FOUNDERS seed ${seed} chase ${chase} mut ${mut} ${a.ov ?? ''} steps ${steps}`);
  let low = Infinity, bad = 0;
  for (let s = 5000; s <= steps; s += 5000) {
    for (let i = 0; i < 4000; i++) w.stepOnce();
    const line = movement(w);
    const t = tally(w);
    if (t.outer < low) low = t.outer;
    if (w.census().residual !== 0) bad++;
    if (s % 20_000 === 0 || t.outer < 150) console.log(`  ${String(s).padStart(6)} ${line}`);
    if (t.outer === 0) break;
  }
  console.log(`  ${genes(w)}`);
  console.log(`  ${fields(w)}`);
  console.log(`FOUNDERS seed ${seed} chase ${chase} mut ${mut} ${a.ov ?? ''}: ${low >= 150 ? 'ALIVE' : 'NOT ALIVE'} (fewest outer cells at a reading ${low}) residual ${bad === 0 ? 0 : 'NOT 0'} at step ${w.step}`);
  if (a.keep) { mkdirSync(dirname(a.keep), { recursive: true }); writeFileSync(a.keep, gzipSync(keepWorld(w))); }
}
