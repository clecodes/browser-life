/**
 * The level 6 score of climb 4, stage 1 (docs/eukaryote-2026-12-25/PROMPT-4.md, section 7). Not to be changed once its hash is logged.
 * The levels, their values and their thresholds are climb 2's: `read` and `ARMS` come from the frozen eukaryote-bodies-score.ts and nothing of them is defined here.
 * What this file adds:
 *   - the world scored is COPY_WORLD (inner.ts); SCORE only for exactly seeds 1 to 4, every arm once and no other, 360,000 steps, no --ov (not even an empty one);
 *   - one more arm, `copy0`: the kept idea taken out (`roles` without `rolesCopy`). Level 6 must fail in it as well as in `flow0`;
 *   - two readings of each run, the last 10,000 steps before 240,000 and before 360,000, every 250 steps. A value is there only if it is 5% or more of outer
 *     cells in both readings of the world; its arm has failed only if it is under 5% in both readings of the arm;
 *   - the guard of CLIMB-3.md: where the `flow0` arm has under 5% in `bodies` (in either reading), the seed "says nothing" about level 6 and does not pass it;
 *   - --errors-off kept.bin: every copy error rate 0 for 30,000 steps from a dish kept at 360,000; prints `kinds` as the mean of the last 10,000 steps, every 250.
 *     The bar is 5% or more on every seed. It counts only for the `world` arm's dish of a score seed kept at step 360,000, with nothing placed by hand and residual 0.
 *   - `scorer(world, name, reader)` is exported so that stage 2 can score its own world with its own reader and nothing else changed.
 *   deno run -A --no-lock experiments/softroam/eukaryote-level6-score.ts --one seed:arm [--steps 360000] [--ov '{...}'] [--keep dish.bin]   one run, as a line of JSON
 *   deno run -A --no-lock experiments/softroam/eukaryote-level6-score.ts --judge runs.jsonl
 *   deno run -A --no-lock experiments/softroam/eukaryote-level6-score.ts --errors-off kept.bin
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { keepWorld, wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { type SoftRoamConfig } from '../../apps/lab/src/softroam/kernel.ts';
import { COPY_WORLD } from '../../apps/lab/src/softroam/inner.ts';
import { SwallowLog } from '../../apps/lab/src/softroam/inner-view.ts';
import { ARMS, read } from './eukaryote-bodies-score.ts';

const FULL = 360_000, MARKS = [240_000, 360_000], WINDOW = 10_000, EVERY = 250, SHARE = 0.05, TINY = 1e-9;
const VALUES = ['inherited', 'divided', 'two', 'joined', 'bodies', 'kinds'] as const;
type Value = typeof VALUES[number];
/** The arms each value must fail in. Climb 2's, and for level 6 also the idea's own. */
const ARMS_OF: Record<Value, string[]> = { inherited: ['swap'], divided: ['mix0'], two: ['room1'], joined: ['tear'], bodies: ['tear'], kinds: ['flow0', 'copy0'] };
const ALL_ARMS = [...Object.keys(ARMS), 'copy0'];
const SEEDS = [1, 2, 3, 4];
type Reader = typeof read;
/**
 * The scorer for one named world and one reader. Stage 2 (section 7 of the brief) calls this with its own world and a reader for conversions; nothing else may differ.
 */
export function scorer(WORLD: Partial<SoftRoamConfig>, worldName: string, read: Reader): { runOne: (seed: number, arm: string, steps: number, ov: Partial<SoftRoamConfig>, keep?: string, ovGiven?: boolean) => unknown; judge: (path: string) => void; errorsOff: (path: string) => void } {
const settingsOf = (arm: string, ov: Partial<SoftRoamConfig>): Partial<SoftRoamConfig> => {
  const s: Record<string, unknown> = { ...WORLD, ...ov, ...(ARMS[arm] ?? {}) };
  if (arm === 'copy0') delete s.rolesCopy;
  return s as Partial<SoftRoamConfig>;
};

type Shares = Record<Value, number>;
interface Run { settings: string; seed: number; arm: string; steps: number; ov: string; ovGiven: boolean; digest: number; residual: number; at: { step: number; values: Shares; outer: number; guests: number; inBody: number; largest: number }[] }

function runOne(seed: number, arm: string, steps: number, ov: Partial<SoftRoamConfig>, keep?: string, ovGiven = false): Run {
  if (!(Number.isInteger(seed) && seed >= 1 && seed <= 12)) throw new Error('only seeds 1 to 12: later ones are kept for a confirmation');
  if (!ALL_ARMS.includes(arm)) throw new Error(`no arm ${arm}`);
  for (const k of ['seed', 'armDigest', 'armSwap', 'armNoTrade', 'armTear', 'armNoFlow', 'size', 'matter']) if (k in ov) throw new Error(`--ov may not set ${k}`);
  const w = foundSoftRoam({ seed, start: 'inner', overrides: settingsOf(arm, ov) });
  const first = w.alive.indexOf(1);
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    if ([4, 4, 4, 4].some((v, k) => w.job[c * 4 + k] !== v) || [1, 15, 0, 0].some((v, k) => w.trait[c * 4 + k] !== v) || w.hostOf[c] >= 0 || w.bodySize[w.body[c]] !== 1 || w.pid[c] !== w.pid[first]) throw new Error('the founders are not identical single cells');
    if (w.role[c] !== 0 || [4, 4, 4, 4, 4, 4, 4, 4].some((v, k) => w.twoSplits[c * 8 + k] !== v)) throw new Error('a founder has a second kind');
  }
  for (const p of w.plans) for (const e of p) if (e >>> 12 !== 0) throw new Error('a founder plan has a bit set');
  const log = new SwallowLog();
  const marks = MARKS.filter((m) => m <= steps);
  if (marks.length === 0) marks.push(steps);
  const windows = marks.map(() => [] as ReturnType<typeof read>[]);
  let residual = 0;
  while (w.step < steps) {
    w.stepOnce();
    if (keep) log.observe(w);
    if (w.step % 50 === 0) residual = Math.max(residual, Math.abs(w.census().residual));
    if (w.step % EVERY !== 0) continue;
    marks.forEach((m, i) => { if (w.step > m - WINDOW && w.step <= m) windows[i].push(read(w)); });
  }
  if (w.placedInside !== 0) throw new Error('cells were placed inside by hand');
  if (keep) { mkdirSync(dirname(keep), { recursive: true }); writeFileSync(keep, gzipSync(keepWorld(w, log), { level: 9 })); }
  const at = marks.map((step, i) => {
    const win = windows[i];
    const mean = (f: (r: ReturnType<typeof read>) => number): number => win.reduce((s, r) => s + f(r), 0) / win.length;
    return {
      step, values: Object.fromEntries(VALUES.map((v) => [v, mean((r) => (r.outer === 0 ? 0 : r[v] / r.outer))])) as Shares,
      outer: Math.min(...win.map((r) => r.outer)), guests: mean((r) => r.guests), inBody: mean((r) => r.inBody / (r.outer || 1)), largest: Math.max(...win.map((r) => r.largest)),
    };
  });
  return { settings: JSON.stringify(WORLD), seed, arm, steps, ov: JSON.stringify(ov), ovGiven, digest: w.digest(), residual, at };
}

/** What keeps a set of runs from being a score: it is one only when it is exactly the runs the header asks for. */
function faults(runs: Run[]): string[] {
  const out: string[] = [];
  for (const seed of SEEDS) for (const arm of ALL_ARMS) { const n = runs.filter((r) => r.seed === seed && r.arm === arm).length; if (n !== 1) out.push(`seed ${seed} ${arm}: ${n} runs`); }
  for (const r of runs) {
    if (!ALL_ARMS.includes(r.arm)) out.push(`seed ${r.seed}: ${r.arm} is not an arm of the score`);
    if (!SEEDS.includes(r.seed)) out.push(`seed ${r.seed} is not a score seed`);
    if (r.steps !== FULL) out.push(`seed ${r.seed} ${r.arm}: ${r.steps} steps`);
    if (r.residual !== 0) out.push(`seed ${r.seed} ${r.arm}: residual ${r.residual}`);
    if (r.at.length !== MARKS.length || r.at.some((a, i) => a.step !== MARKS[i])) out.push(`seed ${r.seed} ${r.arm}: not read at ${MARKS.join(' and ')}`);
    if (r.at.some((a) => VALUES.some((v) => !(a.values[v] >= 0 && a.values[v] <= 1)))) out.push(`seed ${r.seed} ${r.arm}: a value is missing`);
  }
  if (runs.some((r) => r.ov !== '{}' || r.ovGiven !== false)) out.push('run with --ov');
  if (runs.some((r) => r.settings !== JSON.stringify(WORLD))) out.push(`not the settings ${worldName} has now`);
  return out;
}

function judge(path: string): void {
  const all = readFileSync(path, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Run);
  const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;
  const both = (r: Run, v: Value): string => r.at.map((a) => pct(a.values[v])).join(',');
  for (const ov of new Set(all.map((r) => r.ov))) {
    const runs = all.filter((r) => r.ov === ov);
    const wrong = faults(runs);
    console.log(`${wrong.length === 0 ? 'SCORE' : `SCREEN, no score (${wrong.slice(0, 3).join('; ')}${wrong.length > 3 ? `; ${wrong.length - 3} more` : ''})`} ${worldName} ${ov} read at ${[...new Set(runs.flatMap((r) => r.at.map((a) => a.step)))].join(' and ')}`);
    const levels = [...new Set(runs.map((r) => r.seed))].sort((a, b) => a - b).map((seed) => {
      const mine = runs.filter((r) => r.seed === seed);
      const of = (arm: string): Run | undefined => mine.find((r) => r.arm === arm);
      const w = of('world');
      if (!w) return -1;
      const clean = mine.every((r) => r.residual === 0);
      const flow0 = of('flow0');
      // The guard: an arm in which there are no bodies of compound cells left cannot say that the bonds were what made the kinds.
      const mute = flow0 !== undefined && flow0.at.some((a) => a.values.bodies < SHARE - TINY);
      let level = 0, open = clean;
      const line = VALUES.map((v) => {
        const has = w.at.every((a) => a.values[v] >= SHARE - TINY);
        const arms = ARMS_OF[v].map((name) => {
          const a = of(name);
          const failed = a !== undefined && a.at.every((x) => x.values[v] < SHARE - TINY);
          return { name, a, failed };
        });
        const nothing = v === 'kinds' && mute;
        if (open && has && arms.every((x) => x.failed) && !nothing) level++; else open = false;
        return `${v} ${both(w, v)}${has ? '' : ' low'} / ${arms.map((x) => `${x.name} ${x.a ? both(x.a, v) : '-'} ${x.a ? (x.failed ? 'fails' : 'HELD') : 'not run'}`).join(', ')}${nothing ? ' SAYS NOTHING (flow0 has no bodies of compound cells)' : ''}`;
      });
      const calm = of('calm');
      console.log(`  seed ${seed} level ${level}${clean ? '' : ' (a residual is not 0)'}`);
      for (const l of line) console.log(`    ${l}`);
      console.log(`    in bodies ${w.at.map((a) => pct(a.inBody)).join(',')}${calm ? ` (calm ${calm.at.map((a) => pct(a.inBody)).join(',')})` : ''} largest ${w.at.map((a) => a.largest).join(',')} outer ${w.at.map((a) => a.outer).join(',')} guests ${w.at.map((a) => a.guests.toFixed(0)).join(',')} residual ${Math.max(...mine.map((r) => r.residual))}`);
      return level;
    });
    console.log(`  lowest level ${Math.min(...levels)} (${levels.join(', ')})`);
  }
}

/** Heredity without the noise: all copy errors off for 30,000 steps from a kept dish. */
function errorsOff(path: string): void {
  const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(path))), { jobMut: 0, planMut: 0, traitMut: 0, mut: 0 });
  if (!(w.cfg.seed >= 1 && w.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
  const start = w.step;
  // Only the dish a score keeps counts: the `world` arm of this world, a score seed, kept at the end of the run, nothing placed by hand.
  const fresh = foundSoftRoam({ seed: w.cfg.seed, start: 'inner', overrides: settingsOf('world', {}) }).cfg as unknown as Record<string, unknown>;
  const mine = w.cfg as unknown as Record<string, unknown>;
  const off = ['jobMut', 'planMut', 'traitMut', 'mut'];
  const not: string[] = [];
  for (const k of new Set([...Object.keys(fresh), ...Object.keys(mine)])) if (!off.includes(k) && JSON.stringify(fresh[k]) !== JSON.stringify(mine[k])) not.push(`${k} differs from ${worldName}`);
  if (!SEEDS.includes(w.cfg.seed)) not.push('not a score seed');
  if (start !== FULL) not.push(`kept at step ${start}, not ${FULL}`);
  if (w.placedInside !== 0) not.push('cells were placed inside by hand');
  const win: ReturnType<typeof read>[] = [];
  let residual = 0;
  while (w.step < start + 30_000) {
    w.stepOnce();
    if (w.step % 50 === 0) residual = Math.max(residual, Math.abs(w.census().residual));
    if (w.step % EVERY === 0 && w.step > start + 20_000) win.push(read(w));
  }
  const mean = (v: Value): number => win.reduce((s, r) => s + (r.outer === 0 ? 0 : r[v] / r.outer), 0) / win.length;
  const kinds = mean('kinds');
  console.log(`ERRORS OFF ${path.split('/').at(-1)} seed ${w.cfg.seed} from step ${start}, 30000 steps, mean of the last 10000 (${win.length} readings): kinds ${(100 * kinds).toFixed(1)}% ${kinds >= SHARE - TINY ? 'at the bar' : 'UNDER the bar of 5%'}${residual !== 0 ? ' DOES NOT COUNT: a residual is not 0' : ''}${not.length > 0 ? ` DOES NOT COUNT (${not.join('; ')})` : ''} | inherited ${(100 * mean('inherited')).toFixed(1)}% bodies ${(100 * mean('bodies')).toFixed(1)}% | outer ${Math.min(...win.map((r) => r.outer))} | residual ${residual}`);
}
  return { runOne, judge, errorsOff };
}

if (import.meta.main) {
  const { runOne, judge, errorsOff } = scorer(COPY_WORLD, 'COPY_WORLD', read);
  const a: Record<string, string> = {};
  for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
  for (const k of Object.keys(a)) if (!['one', 'steps', 'ov', 'keep', 'judge', 'errors-off'].includes(k)) throw new Error(`unknown option --${k}`);
  if (a.judge) judge(a.judge);
  else if (a['errors-off']) errorsOff(a['errors-off']);
  else {
    const [seed, arm] = a.one.split(':');
    console.log(JSON.stringify(runOne(Number(seed), arm, Number(a.steps ?? FULL), JSON.parse(a.ov ?? '{}'), a.keep, a.ov !== undefined)));
  }
}
