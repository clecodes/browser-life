/**
 * The score of climb 2 (docs/eukaryote-2026-12-25/CLIMB-2.md): from identical one-cell founders to bodies built of compound cells. Climb 1's scorer stays
 * as it is; this one reads the same kinds of thing with the same thresholds and goes on from there. Not to be changed once a baseline is logged.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-bodies-score.ts --one seed:arm [--steps 240000] [--ov '{...}'] [--keep dish.bin]   one run, as a line of JSON
 *   deno run -A --no-lock experiments/softroam/eukaryote-bodies-score.ts --judge runs.jsonl                                                  the levels, from such lines
 *
 * The last 10,000 steps are read, every 250; a value is the mean share over those samples. "Compound" is an outer cell with an inherited guest (its line went
 * unbroken through 5 host divisions). A level holds on a seed when the world has 5% or more of the value named, its arm has less, on the same seed, and every
 * level below holds.
 *
 *   1 inherited     outer cells that are compound                                                                       arm swap
 *   2 divided       compound with such a guest 6 points or more from the host's split, both moved from the founders'     arm mix0
 *   3 two kinds     outer cells with two such lines whose main jobs differ, 6 points or more apart                       arm room1
 *   4 joined        outer cells that are compound, in one body with another compound cell, one of them with two kinds     arm tear: joined cells are no safer from being swallowed
 *   5 bodies of it  outer cells in bodies of 4 or more cells, at least 2 of them compound and 1 with two kinds            arm tear
 *   6 many kinds    outer cells in such bodies of 4 or more whose outer cells have two main jobs, 6 points or more apart, both held by     arm flow0: nothing crosses a bond
 *                   compound cells: work divided between the cells of a body as well as inside them
 *
 * `calm` (climb 1's hunting: 5% a step, half the store at most, joined cells never) is run beside them as a check on what the danger does; it decides no level.
 * The lowest seed counts. A score is seeds 1 to 4 with every arm once, 240,000 steps each, under the settings of BODIES_WORLD (inner.ts); anything else is a screen.
 */
import { gzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { keepWorld } from '../../apps/lab/src/softroam/keep.ts';
import { type SoftRoamConfig, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { BODIES_WORLD } from '../../apps/lab/src/softroam/inner.ts';
import { SwallowLog } from '../../apps/lab/src/softroam/inner-view.ts';
import { readCell } from './eukaryote-score.ts';

const FULL = 240_000, WINDOW = 10_000, EVERY = 250, SHARE = 0.05, TINY = 1e-9, GAP = 6;
export const ARMS: Record<string, Partial<SoftRoamConfig>> = { world: {}, swap: { armSwap: true }, mix0: { jobMix: 0 }, room1: { room: 1 }, tear: { armTear: true }, flow0: { armNoFlow: true }, calm: { gulpRate: 0.05, gulpShare: 0.5, gulpJoined: undefined } };
const VALUES = ['inherited', 'divided', 'two', 'joined', 'bodies', 'kinds'] as const;
type Value = typeof VALUES[number];
const ARM_OF: Record<Value, string> = { inherited: 'swap', divided: 'mix0', two: 'room1', joined: 'tear', bodies: 'tear', kinds: 'flow0' };
type Reading = Record<Value, number> & { step: number; outer: number; guests: number; inBody: number; largest: number };

const gap = (w: SoftRoamWorld, a: number, b: number): number => { let d = 0; for (let k = 0; k < 4; k++) d += Math.abs(w.job[a * 4 + k] - w.job[b * 4 + k]); return d / 2; };
const mainJob = (w: SoftRoamWorld, a: number): number => { let m = 0; for (let k = 1; k < 4; k++) if (w.job[a * 4 + k] > w.job[a * 4 + m]) m = k; for (let k = 0; k < 4; k++) if (k !== m && w.job[a * 4 + k] === w.job[a * 4 + m]) return -1; return m; };

export function read(w: SoftRoamWorld): Reading {
  const r: Reading = { step: w.step, outer: 0, guests: 0, inBody: 0, largest: 0, inherited: 0, divided: 0, two: 0, joined: 0, bodies: 0, kinds: 0 };
  const bodies = new Map<number, { n: number; compound: number[]; two: number }>();
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    if (w.hostOf[c] >= 0) { r.guests++; continue; }
    r.outer++;
    const b = bodies.get(w.body[c]) ?? { n: 0, compound: [], two: 0 };
    b.n++;
    bodies.set(w.body[c], b);
    if (w.guestN[c] === 0) continue;
    const o = readCell(w, c);
    if (o.inherited) { r.inherited++; b.compound.push(c); }
    if (o.divided) r.divided++;
    if (o.two) { r.two++; b.two++; }
  }
  for (const { n, compound, two } of bodies.values()) {
    if (n > r.largest) r.largest = n;
    if (n < 2) continue;
    r.inBody += n;
    // Joined is a cell with a compound partner: a pair with one compound cell is not yet a body of them.
    if (compound.length < 2 || two === 0) continue;
    r.joined += compound.length;
    if (n < 4) continue;
    r.bodies += n;
    if (compound.some((a, i) => compound.slice(i + 1).some((b) => { const x = mainJob(w, a), y = mainJob(w, b); return x >= 0 && y >= 0 && x !== y && gap(w, a, b) >= GAP; }))) r.kinds += n;
  }
  return r;
}

const SEEDS = [1, 2, 3, 4];
interface Run { settings: string; seed: number; arm: string; steps: number; ov: string; digest: number; residual: number; cells: number; values: Record<Value, number>; inBody: number; largest: number; guests: number; course: Reading[] }
function runOne(seed: number, arm: string, steps: number, ov: Partial<SoftRoamConfig>, keep?: string): Run {
  if (!(Number.isInteger(seed) && seed >= 1 && seed <= 12)) throw new Error('only seeds 1 to 12: later ones are kept for a confirmation');
  if (!(arm in ARMS)) throw new Error(`no arm ${arm}`);
  for (const k of ['seed', 'armDigest', 'armSwap', 'armNoTrade', 'armTear', 'armNoFlow', 'size', 'matter']) if (k in ov) throw new Error(`--ov may not set ${k}`);
  const w = foundSoftRoam({ seed, start: 'inner', overrides: { ...BODIES_WORLD, ...ov, ...ARMS[arm] } });
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && ([4, 4, 4, 4].some((v, k) => w.job[c * 4 + k] !== v) || [1, 15, 0, 0].some((v, k) => w.trait[c * 4 + k] !== v) || w.hostOf[c] >= 0 || w.bodySize[w.body[c]] !== 1 || w.pid[c] !== w.pid[w.alive.indexOf(1)])) throw new Error('the founders are not alike');
  const log = new SwallowLog();
  const window: Reading[] = [], course: Reading[] = [];
  let residual = 0;
  while (w.step < steps) {
    w.stepOnce();
    if (keep) log.observe(w);
    if (w.step % 50 === 0) residual = Math.max(residual, Math.abs(w.census().residual));
    if (w.step % EVERY !== 0) continue;
    if (w.step > steps - WINDOW || w.step % 10_000 === 0) {
      const r = read(w);
      if (w.step > steps - WINDOW) window.push(r);
      if (w.step % 10_000 === 0) course.push(r);
    }
  }
  if (w.placedInside !== 0) throw new Error('cells were placed inside by hand');
  if (keep) { mkdirSync(dirname(keep), { recursive: true }); writeFileSync(keep, gzipSync(keepWorld(w, log), { level: 9 })); }
  const mean = (f: (r: Reading) => number): number => window.reduce((s, r) => s + f(r), 0) / window.length;
  return {
    settings: JSON.stringify(BODIES_WORLD), seed, arm, steps, ov: JSON.stringify(ov), digest: w.digest(), residual, cells: Math.min(...window.map((r) => r.outer)),
    values: Object.fromEntries(VALUES.map((v) => [v, mean((r) => (r.outer === 0 ? 0 : r[v] / r.outer))])) as Record<Value, number>,
    inBody: mean((r) => r.inBody / (r.outer || 1)), largest: Math.max(...window.map((r) => r.largest)), guests: mean((r) => r.guests), course,
  };
}

/** What keeps a set of runs from being a score: it is one only when it is exactly the runs the header asks for. */
function faults(runs: Run[]): string[] {
  const out: string[] = [];
  for (const seed of SEEDS) for (const arm of Object.keys(ARMS)) { const n = runs.filter((r) => r.seed === seed && r.arm === arm).length; if (n !== 1) out.push(`seed ${seed} ${arm}: ${n} runs`); }
  for (const r of runs) {
    if (!SEEDS.includes(r.seed)) out.push(`seed ${r.seed} is not a score seed`);
    if (r.steps !== FULL) out.push(`seed ${r.seed} ${r.arm}: ${r.steps} steps`);
    if (r.residual !== 0) out.push(`seed ${r.seed} ${r.arm}: residual ${r.residual}`);
    if (VALUES.some((v) => !(r.values[v] >= 0 && r.values[v] <= 1))) out.push(`seed ${r.seed} ${r.arm}: a value is missing`);
  }
  if (runs.some((r) => r.ov !== '{}')) out.push('settings changed with --ov');
  if (runs.some((r) => r.settings !== JSON.stringify(BODIES_WORLD))) out.push('not the settings BODIES_WORLD has now');
  return out;
}

function judge(path: string): void {
  const all = readFileSync(path, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Run);
  const pct = (x: number): string => `${(100 * x).toFixed(1)}%`.padStart(6);
  for (const ov of new Set(all.map((r) => r.ov))) {
    const runs = all.filter((r) => r.ov === ov);
    const wrong = faults(runs);
    console.log(`${wrong.length === 0 ? 'SCORE' : `SCREEN, no score (${wrong.slice(0, 3).join('; ')}${wrong.length > 3 ? `; ${wrong.length - 3} more` : ''})`} ${ov} steps ${[...new Set(runs.map((r) => r.steps))].join(', ')}`);
    const levels = [...new Set(runs.map((r) => r.seed))].sort((a, b) => a - b).map((seed) => {
      const mine = runs.filter((r) => r.seed === seed);
      const of = (arm: string): Run | undefined => mine.find((r) => r.arm === arm);
      const w = of('world');
      if (!w) return -1;
      const clean = mine.every((r) => r.residual === 0);
      let level = 0, open = clean;
      const line = VALUES.map((v) => {
        const a = of(ARM_OF[v]);
        const has = w.values[v] >= SHARE - TINY, held = a !== undefined && !(a.values[v] < SHARE - TINY);
        if (open && has && a !== undefined && !held) level++; else open = false;
        return `${v} ${pct(w.values[v])}/${a ? pct(a.values[v]) : '   -  '}${has ? held ? ' HELD' : '' : ' low'}`;
      });
      const calm = of('calm');
      console.log(`  seed ${String(seed).padStart(2)} level ${level} | ${line.join(' | ')} | in bodies ${pct(w.inBody)}${calm ? ` (calm ${pct(calm.inBody)})` : ''} largest ${w.largest} cells ${w.cells} guests ${w.guests.toFixed(0)} residual ${clean ? 0 : 'NOT 0'}`);
      return level;
    });
    console.log(`  lowest level ${Math.min(...levels)} (${levels.join(', ')})`);
  }
}

if (import.meta.main) {
  const a: Record<string, string> = {};
  for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
  for (const k of Object.keys(a)) if (!['one', 'steps', 'ov', 'keep', 'judge'].includes(k)) throw new Error(`unknown option --${k}`);
  if (a.judge) judge(a.judge);
  else {
    const [seed, arm] = a.one.split(':');
    console.log(JSON.stringify(runOne(Number(seed), arm, Number(a.steps ?? FULL), JSON.parse(a.ov ?? '{}'), a.keep)));
  }
}
