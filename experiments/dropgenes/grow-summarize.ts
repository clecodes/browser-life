/**
 * Droplet genes, GROW (accessory genes): the summariser. It computes, mechanically from the run files of one
 * stage, every reading of docs/droplet-genes-grow-2026-11-22/DESIGN.md section 6, the per-seed conditions, the
 * outcome name in the stated order, and the stop decisions of stages 0b, 0c and 0d (DESIGN.md section 7, as
 * fixed by PLAN.md and BUILD.md).
 *
 * Usage:
 *   deno run -A --no-lock experiments/dropgenes/grow-summarize.ts --stage 1  <dir> [--json]
 *   deno run -A --no-lock experiments/dropgenes/grow-summarize.ts --stage 0b <dir> --s0a <stage 0a dir> [--json]
 *   deno run -A --no-lock experiments/dropgenes/grow-summarize.ts --stage 0c <dir> --s0a <stage 0a dir> --s0b <stage 0b dir> [--json]
 *   deno run -A --no-lock experiments/dropgenes/grow-summarize.ts --stage 0d <dir> [--json]
 *
 * A directory holds the runs of one stage and nothing else that ends in .json. The summariser REFUSES (exit 3,
 * or exit 2 with "Technical stop" where DESIGN.md names it an outcome) rather than read part of a stage:
 *   a missing run, a run still being written (.tmp), a run that broke conservation (.failed, or a residual
 *   other than '0')                                             -> Technical stop
 *   a run with the wrong horizon, a seed outside the stage's seeds (1 to 4 at most), a file that is not a run of
 *   this stage, files from two settings, a run outside the frozen regime, a file whose records disagree with
 *   its name or with each other (the settings it recorded against its configuration; its census table against
 *   its own sums, its report rows, its windows and, at stage 0c, its addition)   -> refused
 * It is not run on part 1 of stage 1 alone: experiments/dropgenes/grow-arrival.ts reads that.
 *
 * Exit codes: 0 a result was printed (whatever it says), 2 technical stop, 3 refused.
 *
 * The pure functions are exported for the tests (experiments/test/dropgenes-grow-summarize.test.ts); only the
 * block at the end touches Deno. Each takes the stage's horizon (and stage 0c's addition step) as a last
 * argument whose default is the design's. The command line never sets it: it exists so that the build's
 * end-to-end check could read real run files of a few thousand steps (BUILD.md), and for nothing else.
 */

import { defaultDropGenesConfig } from '../../apps/lab/src/dropgenes/kernel.ts';
import {
  GA, GROW_ADD_COLUMNS, GROW_ARMS, GROW_CARRY_MIN, GROW_MENU, GROW_RATES, GROW_STRENGTHS, GS,
  growAddNames, growCarriageAt, growCarrierShare, growFirstCarried, growFounderNames, growSpreadTime, growWindow, growWindowBounds, type GrowWindow,
} from './grow-lib.ts';

// ---- The thresholds of DESIGN.md sections 6 and 7 (all chosen there; none is an option here) ----------------
export const T = {
  /** A paying kind is enriched in a run when its late carriage is at least this much above the larger decoy's. */
  enrich: 0.25,
  /** "Rises" and the all-kinds start: the selected count is at least this. */
  rises: 2.0,
  /** "Stays": a live run's selected count and its "before" value differ by at most this. */
  rest: 0.25,
  /** "Stays": the two starts' late selected counts differ by at most this. */
  starts: 0.5,
  /** "Above the twin": both twin counts are at most this. */
  twin: 1.5,
  /** "Decoys stay low": the larger decoy's carriage is at most this in both live runs. */
  decoy: 0.25,
  /** The ceiling flag: the mean selected count of the passing seeds is at least this. */
  ceiling: 3.75,
  /** Seeds that must pass, of four. */
  passSeeds: 3,
  /** A failing outcome needs its rule on at least this many seeds. */
  failSeeds: 2,
  /** Sound: the last census has at least this many compartments. Also stage 0b's bar on the late mean. */
  minCompartments: 10,
  /** Stage 0b: the late mean area is at most this many times stage 0a's at the same step. */
  areaFactor: 2,
  /** Stage 0c: a technical stop if the compartments at the addition are under this share of stage 0a's late mean. */
  fullArena: 0.9,
  /** Stage 0c: a set pays at a late carrier share of at least this, with its control under it. */
  pays: 0.75,
  /** Stage 0c: the rate tried first is R1 when the spread time is at most this on both seeds. */
  spreadFast: 3200,
} as const;

const HORIZON = { '1': 200_000, '0b': 20_000, '0c': 50_000, '0d': 50_000 } as const;
const ADD_STEP = 10_000;
/** The design's horizons; only the build's end-to-end check passes anything else (see the header). */
export interface GrowHorizon {
  readonly steps?: number;
  /** Stage 0c: the step of the addition. */
  readonly addStep?: number;
}
const PROTOCOL = { census: 50, report: 2000, heredityDelay: 500, founders: 'grid', spacing: 16, seedPerGene: 2 };
const KINDS = ['core', 'keeper', 'builder', 'hoarder', 'decoyA', 'decoyB'];
const PAYING = [1, 2, 3]; // kind indices of the paying accessory kinds
const DECOYS = [4, 5];

type Json = Record<string, unknown>;
export interface GrowFile {
  /** The file's name in its directory. */
  readonly name: string;
  /** The parsed JSON of a .json file; undefined for any other file. */
  readonly data?: unknown;
}

export type RefusalReason = 'missing run' | 'residual' | 'horizon' | 'seeds' | 'two settings' | 'not this stage' | 'regime' | 'inconsistent' | 'stage 0';
export class GrowRefusal extends Error {
  constructor(readonly reason: RefusalReason, message: string, readonly technicalStop = false) {
    super(technicalStop ? `Technical stop (${reason}): ${message}` : `Refused (${reason}): ${message}`);
    this.name = 'GrowRefusal';
  }
}

function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    const o = v as Json;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canon(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'undefined';
}

interface Run {
  readonly name: string;
  readonly arm: string;
  readonly seed: number;
  readonly steps: number;
  readonly stepsRun: number;
  readonly held: boolean;
  readonly config: Json;
  readonly strength: number;
  readonly gain: number;
  readonly loss: number;
  readonly census: number;
  readonly series: number[][];
  readonly addSeries: number[][] | null;
  readonly addition: Json | null;
  readonly rows: Json[];
  readonly responseWindowSteps: number;
  readonly lateMeanCompartments: number;
}

/** The frozen regime (DESIGN.md section 7): every configuration key but the seed and the GROW settings a stage varies. */
function regimeDifferences(config: Json, grow: boolean, arm?: { gated: boolean; par: boolean }): string[] {
  const want = defaultDropGenesConfig({
    width: 64, height: 64, genes: 1, capPerTile: 64, gated: arm ? arm.gated : true, mutPar: arm && !arm.par ? 0 : 1e-5, diffT: 0.1, diffF: 0.6, diffA: 0.44,
    ...(grow ? { growKinds: GROW_MENU } : {}),
  }) as unknown as Json;
  const free = new Set(['seed', 'growStrength', 'growGain', 'growLoss', 'growNeutral']);
  return [...new Set([...Object.keys(want), ...Object.keys(config)])].filter((k) => !free.has(k) && canon(config[k]) !== canon(want[k]));
}

const wholeRow = (r: unknown, width: number): r is number[] => Array.isArray(r) && r.length === width && r.every((v) => Number.isInteger(v) && v >= 0);

/**
 * The census table must be what a run writes: one row per census from step 0 to the last census reached, whole
 * numbers, and each row's own sums in agreement (the gene and decoy counts are the carriers of the paying kinds
 * and of the decoys added up; no kind is carried by more compartments than there are). Returns why not, or null.
 */
function seriesFault(series: unknown[], stepsRun: number, census: number): string | null {
  const width = 6 + KINDS.length;
  if (series.length !== Math.floor(stepsRun / census) + 1) return `the series has ${series.length} rows for ${stepsRun} steps`;
  for (let i = 0; i < series.length; i++) {
    const r = series[i];
    if (!wholeRow(r, width)) return `series row ${i} is not ${width} whole numbers`;
    if (r[GS.step] !== i * census) return `series row ${i} is for step ${r[GS.step]}, not ${i * census}`;
    const n = r[GS.n];
    const c = r.slice(GS.carriers);
    if (c.some((v) => v > n)) return `step ${r[GS.step]}: a kind is carried by more compartments than there are`;
    if (r[GS.sumG] !== c[0] + PAYING.reduce((a, k) => a + c[k], 0)) return `step ${r[GS.step]}: the gene count is not the paying kinds' carriers added up`;
    if (r[GS.sumD] !== DECOYS.reduce((a, k) => a + c[k], 0)) return `step ${r[GS.step]}: the decoy count is not the decoys' carriers added up`;
    if (r[GS.area] < n || (n === 0 && (r[GS.area] !== 0 || r[GS.copies] !== 0))) return `step ${r[GS.step]}: area or copies do not fit ${n} compartments`;
  }
  return null;
}

/**
 * Stage 0c's addition table against the census table and the addition's own record: one row per census from the
 * addition on, its compartments those of the census table, its parts adding up, and never more carriers of the
 * whole set than compartments carrying each kind of it (for a set of one kind, exactly as many).
 */
function additionFault(add: Json, table: { census?: unknown; columns?: unknown; rows?: unknown } | undefined, series: number[][], stepsRun: number, census: number, addStep: number, setKinds: number[]): string | null {
  if (!table || !Array.isArray(table.rows)) return 'an addition without its series';
  if (table.census !== census || canon(table.columns) !== canon(GROW_ADD_COLUMNS)) return 'unexpected addition series columns or census interval';
  const rows = table.rows as unknown[];
  if (stepsRun < addStep) return 'the run stopped before the addition';
  if (rows.length !== Math.floor((stepsRun - addStep) / census) + 1) return `the addition series has ${rows.length} rows`;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const step = addStep + i * census;
    if (!wholeRow(r, GROW_ADD_COLUMNS.length)) return `addition row ${i} is not ${GROW_ADD_COLUMNS.length} whole numbers`;
    if (r[GA.step] !== step) return `addition row ${i} is for step ${r[GA.step]}, not ${step}`;
    const at = series[step / census];
    if (r[GA.n] !== at[GS.n]) return `step ${step}: ${r[GA.n]} compartments in the addition series, ${at[GS.n]} in the census series`;
    if (r[GA.carriers] !== r[3] + r[4] + r[7] || r[GA.n] !== r[GA.carriers] + r[5] + r[6] + r[8]) return `step ${step}: the line-of-descent counts do not add up`;
    if (i === 0) continue; // the census of the addition is read before the copies are added
    const least = Math.min(...setKinds.map((k) => at[GS.carriers + k]));
    if (r[GA.carriers] > least || (setKinds.length === 1 && r[GA.carriers] !== least)) return `step ${step}: ${r[GA.carriers]} carriers of the set, but ${least} compartments carry its rarest kind`;
  }
  const first = rows[0] as number[];
  if (add.compartments !== first[GA.n]) return `the addition records ${String(add.compartments)} compartments, the census of that step has ${first[GA.n]}`;
  if (add.carriersAfter !== first[GA.carriers]) return 'the addition\'s carriers disagree with its series';
  const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
  if (![add.chosen, add.received, add.shortTiles, add.shortCopies].every(whole) || (add.received as number) > (add.chosen as number) || (add.chosen as number) > first[GA.n]) return 'the addition\'s counts do not fit';
  return null;
}

/** Reads the directory listing of one stage into runs; refuses anything that is not a finished GROW run of an arm in `arms`. */
function readRuns(files: readonly GrowFile[], stage: keyof typeof HORIZON, arms: readonly string[], seeds: readonly number[], h: GrowHorizon = {}): Run[] {
  const horizon = h.steps ?? HORIZON[stage];
  const addStep = h.addStep ?? ADD_STEP;
  for (const f of files) {
    if (f.name.endsWith('.failed')) throw new GrowRefusal('residual', `${f.name}: the run broke conservation`, true);
    if (f.name.endsWith('.tmp')) throw new GrowRefusal('missing run', `${f.name}: a run is still being written`, true);
  }
  const runs: Run[] = [];
  for (const f of files) {
    if (!f.name.endsWith('.json')) continue;
    const bad = (why: string): never => { throw new GrowRefusal('inconsistent', `${f.name}: ${why}`); };
    const m = /-([A-Z0-9_]+)-s(\d+)\.json$/.exec(f.name);
    if (!m) throw new GrowRefusal('not this stage', `${f.name}: the name does not end in -<ARM>-s<seed>.json`);
    const arm = m[1];
    const seed = Number(m[2]);
    if (!Number.isInteger(seed) || seed < 1 || seed > 4) throw new GrowRefusal('seeds', `${f.name}: seed ${seed} is outside 1 to 4`);
    if (!seeds.includes(seed)) throw new GrowRefusal('seeds', `${f.name}: stage ${stage} uses seeds ${seeds.join(', ')}`);
    if (!GROW_ARMS[arm] || !arms.includes(arm)) throw new GrowRefusal('not this stage', `${f.name}: arm ${arm} is not an arm of stage ${stage} (${arms.join(', ')})`);
    const d = f.data as { summary?: Json; rows?: Json[]; growSeries?: { census?: number; columns?: string[]; rows?: number[][] }; addSeries?: { rows?: number[][] } } | undefined;
    const s = d?.summary;
    const g = s?.grow as Json | undefined;
    if (!d || !s || !Array.isArray(d.rows)) throw new GrowRefusal('not this stage', `${f.name}: not a run file`);
    if (!g || !d.growSeries || !Array.isArray(d.growSeries.rows)) throw new GrowRefusal('not this stage', `${f.name}: not a GROW run (no grow section or series)`);
    if (s.residual !== '0') throw new GrowRefusal('residual', `${f.name}: residual ${String(s.residual)}`, true);
    const config = (s.config ?? {}) as Json;
    const a = GROW_ARMS[arm];
    if (s.seed !== seed || config.seed !== seed) bad(`the file records seed ${String(s.seed)}`);
    if (config.growNeutral !== a.twin) bad(`arm ${arm} but growNeutral is ${String(config.growNeutral)}`);
    if (config.gated !== a.gated) bad(`arm ${arm} but gated is ${String(config.gated)}`);
    if (canon(g.founders) !== canon(growFounderNames(GROW_MENU, a.founders))) bad(`arm ${arm} but the founders carry ${canon(g.founders)}`);
    const add = (g.addition ?? null) as Json | null;
    if ((add !== null) !== (a.add !== undefined)) bad(`arm ${arm} ${a.add ? 'needs' : 'has no'} addition`);
    if (add && a.add && canon(add.kinds) !== canon(growAddNames(GROW_MENU, a.add))) bad(`arm ${arm} but the set added is ${canon(add.kinds)}`);
    if (add && add.step !== addStep) bad(`the addition is at step ${String(add.step)}, not ${addStep}`);
    if (!add && d.addSeries !== undefined) bad('an addition series without an addition');
    // What the run recorded about its own settings must be its configuration.
    const strengthCfg = config.growStrength as number;
    if (g.twin !== config.growNeutral || g.strength !== config.growStrength || g.gain !== config.growGain || g.loss !== config.growLoss || canon(g.menu) !== canon(config.growKinds)) {
      bad('the grow section disagrees with the configuration (twin, strength, gain, loss or menu)');
    }
    if (g.strengthQ10 !== (a.twin ? 0 : Math.round(strengthCfg * 1024)) || g.gainEffective !== Math.round((config.growGain as number) * 65536) / 65536 || g.lossEffective !== Math.round((config.growLoss as number) * 65536) / 65536) {
      bad('the strength or rates the kernel used are not the configuration\'s');
    }
    if (g.responseWindowSteps !== PROTOCOL.report) throw new GrowRefusal('regime', `${f.name}: response windows of ${String(g.responseWindowSteps)} steps, the protocol's are ${PROTOCOL.report}`);
    if (canon(g.kinds) !== canon(KINDS)) bad(`kinds ${canon(g.kinds)}`);
    if (canon(d.growSeries.columns) !== canon(['step', 'compartments', 'area', 'copies', 'sumGeneCount', 'sumDecoyCount', ...KINDS.map((k) => `carriers:${k}`)])) bad('unexpected series columns');
    const diffs = regimeDifferences(config, true, a);
    if (diffs.length > 0) throw new GrowRefusal('regime', `${f.name}: outside the frozen regime in ${diffs.join(', ')}`);
    if (canon(s.protocol) !== canon(PROTOCOL)) throw new GrowRefusal('regime', `${f.name}: protocol ${canon(s.protocol)}`);
    if (g.carryMin !== GROW_CARRY_MIN) throw new GrowRefusal('regime', `${f.name}: carryMin ${String(g.carryMin)}, the plan fixed ${GROW_CARRY_MIN}`);
    if (s.steps !== horizon) throw new GrowRefusal('horizon', `${f.name}: planned for ${String(s.steps)} steps, stage ${stage} runs ${horizon}`);
    const stepsRun = s.stepsRun as number;
    if (!Number.isInteger(stepsRun) || stepsRun > horizon) bad(`stepsRun ${String(s.stepsRun)}`);
    if (d.growSeries.census !== PROTOCOL.census || s.census !== PROTOCOL.census) bad('census interval');
    const lateMean = s.lateMeanCompartments as number;
    const lateComplete = s.lateCompleteShare as number;
    if (typeof s.held !== 'boolean' || s.held !== (lateMean >= 10 && lateComplete >= 0.5)) bad('held disagrees with the late compartments and complete share it records');
    const fault = seriesFault(d.growSeries.rows, stepsRun, PROTOCOL.census);
    if (fault) bad(fault);
    const series = d.growSeries.rows;
    // The report rows and the windows the run wrote must be the series'.
    for (const row of d.rows) {
      const at = series[(row.step as number) / PROTOCOL.census];
      if (!Number.isInteger((row.step as number) / PROTOCOL.report) || !at || at[GS.n] !== row.compartments) bad(`the report row of step ${String(row.step)} disagrees with the series`);
    }
    if (d.rows.length !== Math.floor(stepsRun / PROTOCOL.report)) bad(`${d.rows.length} report rows for ${stepsRun} steps`);
    const wb = growWindowBounds(horizon);
    if (canon(g.late) !== canon(growWindow(series, PROTOCOL.census, wb.late[0], wb.late[1], KINDS.length)) || canon(g.before) !== canon(growWindow(series, PROTOCOL.census, wb.before[0], wb.before[1], KINDS.length))) {
      bad('the late or "before" window the run recorded is not the one its series gives');
    }
    if (add && a.add) {
      const addFault = additionFault(add, d.addSeries, series, stepsRun, PROTOCOL.census, addStep, growAddNames(GROW_MENU, a.add).map((k) => KINDS.indexOf(k)));
      if (addFault) bad(addFault);
    }
    runs.push({
      name: f.name, arm, seed, steps: s.steps as number, stepsRun, held: s.held as boolean, config,
      strength: config.growStrength as number, gain: config.growGain as number, loss: config.growLoss as number,
      census: PROTOCOL.census, series, addSeries: add ? (d.addSeries?.rows as number[][]) : null, addition: add, rows: d.rows,
      responseWindowSteps: g.responseWindowSteps as number, lateMeanCompartments: lateMean,
    });
  }
  return runs;
}

/** Exactly one run per cell; a cell with none is a missing run (technical stop), with two a refusal. */
function cells<K extends string>(runs: readonly Run[], want: readonly K[], keyOf: (r: Run) => string, what: string): Map<K, Run> {
  const out = new Map<K, Run>();
  for (const r of runs) {
    const k = keyOf(r) as K;
    if (!want.includes(k)) throw new GrowRefusal('two settings', `${r.name}: ${what} ${k} is not part of this stage (${want.join('; ')})`);
    if (out.has(k)) throw new GrowRefusal('two settings', `${r.name} and ${out.get(k)!.name} are the same run (${k})`);
    out.set(k, r);
  }
  const missing = want.filter((k) => !out.has(k));
  if (missing.length > 0) throw new GrowRefusal('missing run', `no run for ${missing.join('; ')}`, true);
  return out;
}

/** Every run shares its configuration but for the seed, the twin flag and the keys in `vary`. */
function oneSetting(runs: readonly Run[], vary: readonly string[] = []): void {
  const free = new Set(['seed', 'growNeutral', ...vary]);
  const key = (r: Run) => canon(Object.fromEntries(Object.entries(r.config).filter(([k]) => !free.has(k))));
  for (const r of runs) {
    if (key(r) !== key(runs[0])) {
      const a = r.config;
      const b = runs[0].config;
      const diff = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !free.has(k) && canon(a[k]) !== canon(b[k]));
      throw new GrowRefusal('two settings', `${r.name} and ${runs[0].name} differ in ${diff.join(', ')}`);
    }
  }
}

const strengthName = (s: number) => (s === 0 ? '0' : Number.isInteger(1 / s) ? `1/${1 / s}` : String(s));
function ratePair(gain: number, loss: number): 'R1' | 'R2' | null {
  if (gain === GROW_RATES.R1.gain && loss === GROW_RATES.R1.loss) return 'R1';
  if (gain === GROW_RATES.R2.gain && loss === GROW_RATES.R2.loss) return 'R2';
  return null;
}
function lossPair(loss: number): 'R1' | 'R2' | null {
  return loss === GROW_RATES.R1.loss ? 'R1' : loss === GROW_RATES.R2.loss ? 'R2' : null;
}

// ---- Readings of one run (DESIGN.md section 6) --------------------------------------------------------------

export interface RunReading {
  readonly name: string;
  readonly arm: string;
  readonly seed: number;
  /** Sound: reached the last step; every census of both windows has a compartment; the last census has at least 10; held. */
  readonly sound: boolean;
  readonly unsound: string[];
  readonly held: boolean;
  readonly stepsRun: number;
  readonly lastCompartments: number;
  readonly late: GrowWindow;
  readonly before: GrowWindow;
  /** Late and "before" carriage per kind (core, keeper, builder, hoarder, decoyA, decoyB); null when the run is not sound. */
  readonly c: number[] | null;
  readonly cBefore: number[] | null;
  /** The larger of the two decoys' late carriage. */
  readonly cDec: number | null;
  /** Plain late mean gene count (the twin count of a twin run) and decoy count. */
  readonly G: number | null;
  readonly D: number | null;
  /** Paying accessory kinds enriched in this run: c(k) - cDec >= 0.25 (kind names). */
  readonly enriched: string[];
  /** Own count G' = c(core) + the sum of c(k) over the kinds enriched in this run, and the same on the "before" window. */
  readonly own: number | null;
  readonly ownBefore: number | null;
  /** The response check's "between" term, mean over every window ending in the second half (null unless all are there and finite). */
  readonly between: number | null;
  /** Late means: compartments, copies per compartment, and (over the late report rows) parasite share and working cover per kind. */
  readonly compartments: number | null;
  readonly copies: number | null;
  readonly parasiteShare: number | null;
  readonly cover: (number | null)[];
  readonly coverCarriers: (number | null)[];
}

function betweenSecondHalf(r: Run): number | null {
  const w = r.responseWindowSteps;
  if (!(w > 0) || r.steps % w !== 0) return null;
  const byStep = new Map(r.rows.map((x) => [x.step as number, ((x.grow as Json | undefined)?.resp as Json | null | undefined)?.between as number | null | undefined]));
  let sum = 0;
  let n = 0;
  for (let step = (Math.floor(r.steps / 2 / w) + 1) * w; step <= r.steps; step += w) {
    const v = byStep.get(step);
    if (v === null || v === undefined || !Number.isFinite(v)) return null;
    sum += v;
    n++;
  }
  return n > 0 ? sum / n : null;
}

function lateRowMean(r: Run, from: number, pick: (row: Json) => number | null | undefined): number | null {
  const v = r.rows.filter((x) => (x.step as number) > from && (x.step as number) <= r.steps).map(pick).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function readRun(r: Run): RunReading {
  const b = growWindowBounds(r.steps);
  const late = growWindow(r.series, r.census, b.late[0], b.late[1], KINDS.length);
  const before = growWindow(r.series, r.census, b.before[0], b.before[1], KINDS.length);
  const last = r.series[r.series.length - 1];
  const lastCompartments = last[GS.step] === r.steps ? last[GS.n] : 0;
  const unsound: string[] = [];
  if (r.stepsRun !== r.steps) unsound.push(`stopped at step ${r.stepsRun}`);
  if (!late.complete) unsound.push(`late window: ${late.present} of ${late.expected} censuses, ${late.empty} with no compartment`);
  if (!before.complete) unsound.push(`"before" window: ${before.present} of ${before.expected} censuses, ${before.empty} with no compartment`);
  if (lastCompartments < T.minCompartments) unsound.push(`${lastCompartments} compartments at the last census`);
  if (!r.held) unsound.push('not held');
  const sound = unsound.length === 0;
  const c = sound ? late.carriage : null;
  const cBefore = sound ? before.carriage : null;
  const cDec = c ? Math.max(...DECOYS.map((k) => c[k])) : null;
  const enrichedKinds = c && cDec !== null ? PAYING.filter((k) => c[k] - cDec >= T.enrich) : [];
  const own = c ? c[0] + enrichedKinds.reduce((a, k) => a + c[k], 0) : null;
  const ownBefore = cBefore ? cBefore[0] + enrichedKinds.reduce((a, k) => a + cBefore[k], 0) : null;
  const coverOf = (key: 'cover' | 'coverCarriers') =>
    KINDS.map((_, k) => lateRowMean(r, b.late[0], (row) => ((row.grow as Json | undefined)?.[key] as (number | null)[] | undefined)?.[k]));
  return {
    name: r.name, arm: r.arm, seed: r.seed, sound, unsound, held: r.held, stepsRun: r.stepsRun, lastCompartments, late, before,
    c, cBefore, cDec, G: sound ? late.meanGeneCount : null, D: sound ? late.meanDecoyCount : null,
    enriched: enrichedKinds.map((k) => KINDS[k]), own, ownBefore, between: betweenSecondHalf(r),
    compartments: late.meanCompartments, copies: late.meanCopies,
    parasiteShare: lateRowMean(r, b.late[0], (row) => row.parasiteShare as number),
    cover: coverOf('cover'), coverCarriers: coverOf('coverCarriers'),
  };
}

// ---- Stage 1: the screen ------------------------------------------------------------------------------------

export type Outcome =
  | 'Technical stop' | 'Collapse' | 'Twin not valid' | 'Twin rises too' | 'Free riders' | 'Grown' | 'Grown, at the ceiling of the menu'
  | 'Kept but not gained' | 'Held but not grown' | 'Risen, not settled' | 'Mixed';

export interface SeedReading {
  readonly seed: number;
  /** Paying kinds enriched in both live runs. */
  readonly selected: string[];
  /** Selected count G* of each live run, late and "before" (null: a live run is not sound). */
  readonly gStarOne: number | null;
  readonly gStarAll: number | null;
  readonly gStarOneBefore: number | null;
  readonly gStarAllBefore: number | null;
  readonly sound: boolean;
  readonly rises: boolean;
  readonly stays: boolean;
  readonly aboveTwin: boolean;
  readonly decoysLow: boolean;
  readonly pass: boolean;
  /** The rules of the failing outcomes, for this seed. */
  readonly collapse: boolean;
  readonly twinNotValid: boolean;
  readonly twinRises: boolean;
  readonly freeRiders: boolean;
  readonly keptNotGained: boolean;
  readonly stillRising: boolean;
  readonly heldNotGrown: boolean;
  readonly risenNotSettled: boolean;
  /** The response reading: "between" positive in both live runs and above its value in both twin runs. */
  readonly betweenAboveTwin: boolean;
}

export interface Stage1Result {
  readonly stage: '1';
  readonly strength: number;
  readonly rates: 'R1' | 'R2';
  readonly runs: RunReading[];
  readonly seeds: SeedReading[];
  readonly outcome: Outcome;
  readonly passSeeds: number[];
  /** Mean of G*(LIVE_ONE) over the passing seeds (null: none). */
  readonly meanGStarOne: number | null;
  /** Seeds reported as still rising (only read with "Kept but not gained"). */
  readonly stillRising: number[];
  /** "Kept by selection between compartments": the response reading holds on at least 3 of 4 seeds. Beside the outcome, not part of it. */
  readonly betweenSeeds: number[];
  readonly selectionBetweenCompartments: boolean;
  /** Per twin run: the model bound on its gene count recomputed with its own late copies per compartment. */
  readonly twinBound: { name: string; copies: number | null; bound: number | null }[];
}

const STAGE1_ARMS = ['LIVE_ONE', 'LIVE_ALL', 'TWIN_ONE', 'TWIN_ALL'] as const;

export function growStage1(files: readonly GrowFile[], h: GrowHorizon = {}): Stage1Result {
  const runs = readRuns(files, '1', STAGE1_ARMS, [1, 2, 3, 4], h);
  const want = [1, 2, 3, 4].flatMap((seed) => STAGE1_ARMS.map((arm) => `${arm} seed ${seed}`));
  const byCell = cells(runs, want, (r) => `${r.arm} seed ${r.seed}`, 'run');
  const all = want.map((k) => byCell.get(k)!);
  oneSetting(all);
  const { strength, gain, loss } = all[0];
  const rates = ratePair(gain, loss);
  if (!(GROW_STRENGTHS as readonly number[]).includes(strength)) throw new GrowRefusal('regime', `strength ${strength} is not one of 1/16, 1/8, 1/4`);
  if (rates === null) throw new GrowRefusal('regime', `gain ${gain} and loss ${loss} are not the pair R1 or R2`);

  const readings = all.map(readRun);
  const of = (arm: string, seed: number) => readings.find((x) => x.arm === arm && x.seed === seed)!;
  const seeds: SeedReading[] = [1, 2, 3, 4].map((seed) => {
    const one = of('LIVE_ONE', seed);
    const allK = of('LIVE_ALL', seed);
    const tOne = of('TWIN_ONE', seed);
    const tAll = of('TWIN_ALL', seed);
    const selected = one.sound && allK.sound ? one.enriched.filter((k) => allK.enriched.includes(k)) : [];
    const star = (c: number[] | null) => (c && one.sound && allK.sound ? c[0] + selected.reduce((a, k) => a + c[KINDS.indexOf(k)], 0) : null);
    const gStarOne = star(one.c);
    const gStarAll = star(allK.c);
    const gStarOneBefore = star(one.cBefore);
    const gStarAllBefore = star(allK.cBefore);
    const sound = one.sound && allK.sound && tOne.sound && tAll.sound;
    const rises = gStarOne !== null && gStarOne >= T.rises;
    const stays =
      gStarOne !== null && gStarAll !== null && gStarOneBefore !== null && gStarAllBefore !== null &&
      Math.abs(gStarOne - gStarOneBefore) <= T.rest && Math.abs(gStarAll - gStarAllBefore) <= T.rest && gStarAll >= T.rises && Math.abs(gStarOne - gStarAll) <= T.starts;
    const aboveTwin = tOne.G !== null && tAll.G !== null && tOne.G <= T.twin && tAll.G <= T.twin;
    const decoysLow = one.cDec !== null && allK.cDec !== null && one.cDec <= T.decoy && allK.cDec <= T.decoy;
    const pass = sound && rises && stays && aboveTwin && decoysLow;
    const owns = one.own !== null && allK.own !== null;
    return {
      seed, selected, gStarOne, gStarAll, gStarOneBefore, gStarAllBefore, sound, rises, stays, aboveTwin, decoysLow, pass,
      collapse: (!one.sound && tOne.sound) || (!allK.sound && tAll.sound),
      twinNotValid: !tOne.sound || !tAll.sound,
      twinRises: (tOne.G !== null && tOne.G > T.twin) || (tAll.G !== null && tAll.G > T.twin),
      freeRiders: (one.cDec !== null && one.cDec > T.decoy) || (allK.cDec !== null && allK.cDec > T.decoy),
      keptNotGained: owns && allK.own! >= T.rises && one.own! < T.rises,
      stillRising: one.own !== null && one.ownBefore !== null && one.own - one.ownBefore > T.rest,
      heldNotGrown: owns && allK.own! < T.rises && one.own! < T.rises,
      risenNotSettled: owns && allK.own! >= T.rises && one.own! >= T.rises && !pass,
      betweenAboveTwin:
        one.between !== null && allK.between !== null && tOne.between !== null && tAll.between !== null &&
        one.between > 0 && allK.between > 0 && Math.min(one.between, allK.between) > Math.max(tOne.between, tAll.between),
    };
  });

  const count = (pick: (s: SeedReading) => boolean) => seeds.filter(pick).length;
  const passing = seeds.filter((s) => s.pass);
  const meanGStarOne = passing.length ? passing.reduce((a, s) => a + s.gStarOne!, 0) / passing.length : null;
  // Exactly one name, read in the order of DESIGN.md section 6. (Technical stop is a refusal, thrown above.)
  let outcome: Outcome;
  if (count((s) => s.collapse) >= T.failSeeds) outcome = 'Collapse';
  else if (count((s) => s.twinNotValid) >= T.failSeeds) outcome = 'Twin not valid';
  else if (count((s) => s.twinRises) >= T.failSeeds) outcome = 'Twin rises too';
  else if (count((s) => s.freeRiders) >= T.failSeeds) outcome = 'Free riders';
  else if (passing.length >= T.passSeeds) outcome = meanGStarOne! < T.ceiling ? 'Grown' : 'Grown, at the ceiling of the menu';
  else if (count((s) => s.keptNotGained) >= T.failSeeds) outcome = 'Kept but not gained';
  else if (count((s) => s.heldNotGrown) >= T.failSeeds) outcome = 'Held but not grown';
  else if (count((s) => s.risenNotSettled) >= T.failSeeds) outcome = 'Risen, not settled';
  else outcome = 'Mixed';

  // The twin's model bound with its own copies per compartment (DESIGN.md section 5): a slot's resting share is
  // u / (v + M u) with u = gain / M per slot and v = loss; Markov gives carried <= copies * share / carryMin.
  const slots = GROW_MENU.length;
  const share = gain / slots / (loss + gain);
  const twinBound = readings.filter((x) => GROW_ARMS[x.arm].twin).map((x) => ({
    name: x.name, copies: x.copies, bound: x.copies === null ? null : 1 + PAYING.length * Math.min(1, (x.copies * share) / GROW_CARRY_MIN),
  }));
  const betweenSeeds = seeds.filter((s) => s.betweenAboveTwin).map((s) => s.seed);
  return {
    stage: '1', strength, rates, runs: readings, seeds, outcome, passSeeds: passing.map((s) => s.seed), meanGStarOne,
    stillRising: seeds.filter((s) => s.keptNotGained && s.stillRising).map((s) => s.seed),
    betweenSeeds, selectionBetweenCompartments: betweenSeeds.length >= T.passSeeds, twinBound,
  };
}

// ---- Stage 0a's files, as stages 0b and 0c read them --------------------------------------------------------

export interface Stage0a {
  /** Per seed: late mean compartments of the GATED_PAR run, and its mean area at each report row. */
  readonly seeds: Map<number, { lateMeanCompartments: number; areaAt: Map<number, number> }>;
}

export function readStage0a(files: readonly GrowFile[] | undefined): Stage0a {
  if (!files) throw new GrowRefusal('stage 0', "stage 0a's directory is needed (--s0a)");
  for (const f of files) {
    if (f.name.endsWith('.failed')) throw new GrowRefusal('residual', `stage 0a, ${f.name}: the run broke conservation`, true);
    if (f.name.endsWith('.tmp')) throw new GrowRefusal('missing run', `stage 0a, ${f.name}: a run is still being written`, true);
  }
  const seeds = new Map<number, { lateMeanCompartments: number; areaAt: Map<number, number> }>();
  for (const f of files) {
    const m = /-GATED_PAR-s(\d+)\.json$/.exec(f.name);
    if (!m) continue;
    const seed = Number(m[1]);
    if (seeds.has(seed)) throw new GrowRefusal('two settings', `stage 0a has two GATED_PAR files for seed ${seed}`);
    const d = f.data as { summary?: Json; rows?: Json[] } | undefined;
    const s = d?.summary;
    if (!s || !Array.isArray(d?.rows)) throw new GrowRefusal('stage 0', `${f.name}: not a run file`);
    if (s.residual !== '0') throw new GrowRefusal('residual', `${f.name}: residual ${String(s.residual)}`, true);
    const config = (s.config ?? {}) as Json;
    const diffs = regimeDifferences(config, false);
    if (diffs.length > 0 || config.seed !== seed) throw new GrowRefusal('stage 0', `${f.name}: not stage 0a's GATED_PAR run (${[...diffs, ...(config.seed !== seed ? ['seed'] : [])].join(', ')})`);
    if (s.steps !== 50_000 || s.stepsRun !== 50_000 || s.held !== true) throw new GrowRefusal('stage 0', `${f.name}: stage 0a's GATED_PAR run must be held over 50,000 steps`);
    seeds.set(seed, { lateMeanCompartments: s.lateMeanCompartments as number, areaAt: new Map(d!.rows!.map((r) => [r.step as number, r.meanArea as number])) });
  }
  for (const seed of [1, 2]) if (!seeds.has(seed)) throw new GrowRefusal('missing run', `stage 0a's GATED_PAR run of seed ${seed} is missing`, true);
  return { seeds };
}

// ---- Stage 0b: does a full genome still make compartments? ---------------------------------------------------

export interface Stage0bRun {
  readonly name: string;
  readonly strength: number;
  readonly seed: number;
  readonly late: GrowWindow;
  /** Stage 0a's mean area at the run's last step, same seed. */
  readonly baseArea: number;
  /** The run's own report row at its last step (the same quantity at the same step), shown beside the rule's figure. */
  readonly lastRowArea: number | null;
  /** The late tenth has at least 10 compartments (late mean) and their mean area is at most twice stage 0a's. */
  readonly keeps: boolean;
  /** The same verdict with the last report row's area in place of the late mean: flagged when it differs. */
  readonly keepsByLastRow: boolean;
}
export interface Stage0bResult {
  readonly stage: '0b';
  readonly runs: Stage0bRun[];
  /** Strengths that keep the regime on both seeds, ascending. */
  readonly keeps: number[];
  /** No strength keeps the regime: the line stops. */
  readonly stop: boolean;
  readonly disagreements: string[];
}

export function growStage0b(files: readonly GrowFile[], s0aFiles: readonly GrowFile[] | undefined, h: GrowHorizon = {}): Stage0bResult {
  const s0a = readStage0a(s0aFiles);
  const runs = readRuns(files, '0b', ['LIVE_PAY'], [1, 2], h);
  const want = GROW_STRENGTHS.flatMap((s) => [1, 2].map((seed) => `strength ${strengthName(s)} seed ${seed}`));
  const byCell = cells(runs, want, (r) => `strength ${strengthName(r.strength)} seed ${r.seed}`, 'run');
  const all = want.map((k) => byCell.get(k)!);
  oneSetting(all, ['growStrength']);
  for (const r of all) if (r.gain !== 0 || r.loss !== 0) throw new GrowRefusal('regime', `${r.name}: stage 0b runs with gain 0 and loss 0`);
  const out: Stage0bRun[] = all.map((r) => {
    const b = growWindowBounds(r.steps);
    const late = growWindow(r.series, r.census, b.late[0], b.late[1], KINDS.length);
    const baseArea = s0a.seeds.get(r.seed)!.areaAt.get(r.steps);
    if (baseArea === undefined) throw new GrowRefusal('stage 0', `stage 0a's seed ${r.seed} has no report row at step ${r.steps}`);
    const row = r.rows.find((x) => x.step === r.steps);
    const lastRowArea = row && (row.compartments as number) > 0 ? (row.meanArea as number) : null;
    const enough = late.complete && late.meanCompartments! >= T.minCompartments;
    return {
      name: r.name, strength: r.strength, seed: r.seed, late, baseArea, lastRowArea,
      keeps: enough && late.meanArea! <= T.areaFactor * baseArea,
      keepsByLastRow: enough && lastRowArea !== null && lastRowArea <= T.areaFactor * baseArea,
    };
  });
  const keeps = GROW_STRENGTHS.filter((s) => out.filter((x) => x.strength === s).every((x) => x.keeps));
  return {
    stage: '0b', runs: out, keeps: [...keeps], stop: keeps.length === 0,
    disagreements: out.filter((x) => x.keeps !== x.keepsByLastRow).map((x) => `${x.name}: late-mean area says ${x.keeps ? 'keeps' : 'does not keep'}, the last report row says the opposite`),
  };
}

// ---- Stage 0c: do carriers spread in a full arena? -----------------------------------------------------------

const SETS = ['KEEPER', 'BUILDER', 'HOARDER', 'ALL3'] as const;
type SetName = (typeof SETS)[number] | 'DECOY';

export interface Stage0cRun {
  readonly name: string;
  readonly set: SetName;
  readonly strength: number;
  readonly seed: number;
  /** Compartments at the addition, and what stage 0a's late mean asks of it (90%). */
  readonly compartmentsAtAddition: number;
  readonly received: number;
  readonly carriersAfter: number;
  readonly shortTiles: number;
  readonly shortCopies: number;
  /** Carrier share just after the addition, and its mean over the late tenth (null: a census there has no compartment or is missing). */
  readonly shareAfter: number | null;
  readonly shareLate: number | null;
  /** Spread time in steps (null: not reached). */
  readonly spreadTime: number | null;
  /** The last census's counts by line of descent: carriers from carriers, carriers from non-carriers, non-carriers from carriers, non from non, orphans. */
  readonly routes: number[] | null;
}
export interface Stage0cResult {
  readonly stage: '0c';
  readonly runs: Stage0cRun[];
  /** Per set and strength: pays on both seeds (share at least 0.75 and the matching control's under it, seed by seed). */
  readonly pays: { set: string; strength: number; pays: boolean; shares: (number | null)[]; controls: (number | null)[] }[];
  /** A control reached 0.75 on both seeds: the assay cannot show a payoff. */
  readonly uninformative: string[];
  /** The strengths that keep the regime (from stage 0b). */
  readonly keeps: number[];
  /** The smallest strength that keeps the regime and at which at least two of the three single kinds pay (null: none). */
  readonly strength: number | null;
  /** Spread time of the all-three set at that strength, per seed (null entries: not reached). */
  readonly spreadTime: (number | null)[] | null;
  /** The rate pair to try first at stage 0d. */
  readonly rateFirst: 'R1' | 'R2' | null;
  readonly decision: 'go on' | 'stop: the assay is uninformative, redesign it' | 'stop: at no strength do two kinds pay';
}

export function growStage0c(
  files: readonly GrowFile[], s0aFiles: readonly GrowFile[] | undefined, s0bFiles: readonly GrowFile[] | undefined, h: GrowHorizon = {}, h0b: GrowHorizon = {},
): Stage0cResult {
  const s0a = readStage0a(s0aFiles);
  if (!s0bFiles) throw new GrowRefusal('stage 0', "stage 0b's directory is needed (--s0b): the strength must keep the regime");
  const s0b = growStage0b(s0bFiles, s0aFiles, h0b);
  if (s0b.stop) throw new GrowRefusal('stage 0', 'stage 0b stopped the line: no strength keeps the regime');
  const arms = ['ADD_KEEPER', 'ADD_BUILDER', 'ADD_HOARDER', 'ADD_ALL3', 'ADD_DECOY'];
  const runs = readRuns(files, '0c', arms, [1, 2], h);
  const addStep = h.addStep ?? ADD_STEP;
  const want = [1, 2].flatMap((seed) => [
    ...SETS.flatMap((set) => GROW_STRENGTHS.map((s) => `${set} strength ${strengthName(s)} seed ${seed}`)),
    `DECOY strength 0 seed ${seed}`,
    `ALL3 strength 0 seed ${seed}`,
  ]);
  const setOf = (r: Run) => r.arm.slice(4) as SetName;
  const byCell = cells(runs, want, (r) => `${setOf(r)} strength ${strengthName(r.strength)} seed ${r.seed}`, 'run');
  const all = want.map((k) => byCell.get(k)!);
  oneSetting(all, ['growStrength']);
  for (const r of all) if (r.gain !== 0 || r.loss !== 0) throw new GrowRefusal('regime', `${r.name}: stage 0c runs with gain 0 and loss 0`);

  const out: Stage0cRun[] = all.map((r) => {
    const add = r.addition!;
    const rows = r.addSeries!;
    const b = growWindowBounds(r.steps);
    const base = s0a.seeds.get(r.seed)!.lateMeanCompartments;
    const n = add.compartments as number;
    if (n < T.fullArena * base) {
      throw new GrowRefusal('stage 0', `${r.name}: ${n} compartments at the addition, under 90% of stage 0a's late mean (${base.toFixed(1)})`, true);
    }
    const first = rows[0];
    const last = rows[rows.length - 1];
    return {
      name: r.name, set: setOf(r), strength: r.strength, seed: r.seed, compartmentsAtAddition: n,
      received: add.received as number, carriersAfter: add.carriersAfter as number, shortTiles: add.shortTiles as number, shortCopies: add.shortCopies as number,
      shareAfter: first && first[GA.n] > 0 ? first[GA.carriers] / first[GA.n] : null,
      shareLate: growCarrierShare(rows, r.census, b.late[0], b.late[1]),
      spreadTime: growSpreadTime(rows, r.census, addStep, r.steps),
      routes: last && last[GA.step] === r.steps ? [last[3], last[4], last[5], last[6], last[7] + last[8]] : null,
    };
  });
  const share = (set: SetName, strength: number, seed: number) => out.find((x) => x.set === set && x.strength === strength && x.seed === seed)!.shareLate;
  const controlOf = (set: SetName, seed: number) => (set === 'ALL3' ? share('ALL3', 0, seed) : share('DECOY', 0, seed));
  const pays = SETS.flatMap((set) => GROW_STRENGTHS.map((strength) => {
    const shares = [1, 2].map((seed) => share(set, strength, seed));
    const controls = [1, 2].map((seed) => controlOf(set, seed));
    return { set, strength, shares, controls, pays: [0, 1].every((i) => shares[i] !== null && shares[i]! >= T.pays && controls[i] !== null && controls[i]! < T.pays) };
  }));
  const uninformative: string[] = [];
  for (const [name, set] of [['one decoy', 'DECOY'], ['all three at strength 0', 'ALL3']] as [string, SetName][]) {
    if ([1, 2].every((seed) => { const v = share(set, 0, seed); return v !== null && v >= T.pays; })) uninformative.push(name);
  }
  const singles = (strength: number) => pays.filter((p) => p.strength === strength && p.set !== 'ALL3' && p.pays).length;
  const strength = s0b.keeps.find((s) => singles(s) >= 2) ?? null;
  const spreadTime = strength === null ? null : [1, 2].map((seed) => out.find((x) => x.set === 'ALL3' && x.strength === strength && x.seed === seed)!.spreadTime);
  const decision = uninformative.length > 0 ? 'stop: the assay is uninformative, redesign it' : strength === null ? 'stop: at no strength do two kinds pay' : 'go on';
  return {
    stage: '0c', runs: out, pays, uninformative, keeps: s0b.keeps, strength: decision === 'go on' ? strength : null,
    spreadTime: decision === 'go on' ? spreadTime : null,
    rateFirst: decision === 'go on' && spreadTime ? (spreadTime.every((t) => t !== null && t <= T.spreadFast) ? 'R1' : 'R2') : null,
    decision,
  };
}

// ---- Stage 0d: are genes kept against loss? ------------------------------------------------------------------

export interface Stage0dResult {
  readonly stage: '0d';
  readonly strength: number;
  readonly rates: 'R1' | 'R2';
  readonly runs: { name: string; arm: string; seed: number; late: GrowWindow; G: number | null; cDec: number | null; carriage: number[] | null }[];
  /** Per seed: the live late gene count is at least 2.0 and the larger decoy's carriage at most 0.25. */
  readonly seeds: { seed: number; ok: boolean }[];
  readonly goOn: boolean;
  readonly decision: 'go on to stage 1' | 'repeat once at R2' | 'stop: the prediction for stage 1 is held but not grown';
}

export function growStage0d(files: readonly GrowFile[], h: GrowHorizon = {}): Stage0dResult {
  const arms = ['LIVE_ALL', 'TWIN_ALL'] as const;
  const runs = readRuns(files, '0d', arms, [1, 2], h);
  const want = [1, 2].flatMap((seed) => arms.map((arm) => `${arm} seed ${seed}`));
  const byCell = cells(runs, want, (r) => `${r.arm} seed ${r.seed}`, 'run');
  const all = want.map((k) => byCell.get(k)!);
  oneSetting(all);
  const { strength, gain, loss } = all[0];
  const rates = lossPair(loss);
  if (!(GROW_STRENGTHS as readonly number[]).includes(strength)) throw new GrowRefusal('regime', `strength ${strength} is not one of 1/16, 1/8, 1/4`);
  if (gain !== 0 || rates === null) throw new GrowRefusal('regime', `stage 0d runs with gain 0 and loss 1/64 or 1/256 (got gain ${gain}, loss ${loss})`);
  const out = all.map((r) => {
    const b = growWindowBounds(r.steps);
    const late = growWindow(r.series, r.census, b.late[0], b.late[1], KINDS.length);
    const done = r.stepsRun === r.steps && late.complete;
    return {
      name: r.name, arm: r.arm, seed: r.seed, late, G: done ? late.meanGeneCount : null,
      cDec: done ? Math.max(...DECOYS.map((k) => late.carriage![k])) : null, carriage: done ? late.carriage : null,
    };
  });
  const seeds = [1, 2].map((seed) => {
    const live = out.find((x) => x.arm === 'LIVE_ALL' && x.seed === seed)!;
    return { seed, ok: live.G !== null && live.cDec !== null && live.G >= T.rises && live.cDec <= T.decoy };
  });
  const goOn = seeds.every((s) => s.ok);
  return {
    stage: '0d', strength, rates, runs: out, seeds, goOn,
    decision: goOn ? 'go on to stage 1' : rates === 'R1' ? 'repeat once at R2' : 'stop: the prediction for stage 1 is held but not grown',
  };
}

// ---- The arrival readout (PLAN.md section 4): its own small reader, for part 1 of stage 1 --------------------

export interface ArrivalRun {
  readonly name: string;
  readonly arm: string;
  readonly seed: number;
  readonly stepsRun: number;
  readonly sound: boolean;
  readonly unsound: string[];
  /** Per kind: the first census at which any compartment carries it (null: never). */
  readonly firstCarried: (number | null)[];
  /** Per kind, the carriage at each quarter of the planned run (null: no such census, or no compartment). */
  readonly carriageAt: { step: number; carriage: number[] | null }[];
  /** Late gene count, larger decoy's carriage and own count G' (null: the run is not sound). */
  readonly G: number | null;
  readonly cDec: number | null;
  readonly own: number | null;
  readonly enriched: string[];
}
export interface ArrivalResult {
  readonly runs: ArrivalRun[];
  /**
   * PLAN.md section 4, the one-sided reading: true when LIVE_ONE is sound with G' under 2.0 on both seeds 1 and
   * 2, so the cell cannot reach 3 of 4 and the outcome cannot be "grown". false: undecided until all 16 runs
   * exist. It stops nothing either way.
   */
  readonly cannotBeGrown: boolean;
}

/**
 * Reads whatever stage 1 runs a directory holds (part 1: LIVE_ONE and TWIN_ONE on seeds 1 and 2; also the
 * reported arms). Each file is checked as the summariser checks it; the set of runs is not: this names no outcome.
 */
export function growArrival(files: readonly GrowFile[], h: GrowHorizon = {}): ArrivalResult {
  const arms = Object.keys(GROW_ARMS).filter((a) => GROW_ARMS[a].add === undefined && a !== 'LIVE_PAY');
  const runs = readRuns(files, '1', arms, [1, 2, 3, 4], h);
  oneSetting(runs, ['gated', 'mutPar']);
  for (const r of runs) {
    if (!(GROW_STRENGTHS as readonly number[]).includes(r.strength)) throw new GrowRefusal('regime', `${r.name}: strength ${r.strength} is not one of 1/16, 1/8, 1/4`);
    if (ratePair(r.gain, r.loss) === null) throw new GrowRefusal('regime', `${r.name}: gain ${r.gain} and loss ${r.loss} are not the pair R1 or R2`);
  }
  const out: ArrivalRun[] = runs.map((r) => {
    const x = readRun(r);
    return {
      name: r.name, arm: r.arm, seed: r.seed, stepsRun: r.stepsRun, sound: x.sound, unsound: x.unsound,
      firstCarried: growFirstCarried(r.series, KINDS.length),
      carriageAt: [1, 2, 3, 4].map((q) => ({ step: (r.steps / 4) * q, carriage: growCarriageAt(r.series, (r.steps / 4) * q, KINDS.length) })),
      G: x.G, cDec: x.cDec, own: x.own, enriched: x.enriched,
    };
  }).sort((a, b) => a.seed - b.seed || a.arm.localeCompare(b.arm));
  const one = [1, 2].map((seed) => out.find((x) => x.arm === 'LIVE_ONE' && x.seed === seed));
  return { runs: out, cannotBeGrown: one.every((x) => x !== undefined && x.sound && x.own !== null && x.own < T.rises) };
}

export function formatArrival(r: ArrivalResult): string {
  const L: string[] = ['GROW arrival readout (PLAN.md section 4). It stops nothing and names no outcome.', ''];
  for (const x of r.runs) {
    L.push(`${x.arm} seed ${x.seed} (${x.name}): ${x.sound ? 'sound' : `not sound (${x.unsound.join('; ')})`}`);
    L.push(`  first census carried: ${KINDS.map((k, i) => `${k} ${x.firstCarried[i] === null ? 'never' : x.firstCarried[i]}`).join(', ')}`);
    for (const c of x.carriageAt) L.push(`  carriage at step ${c.step}: ${c.carriage ? KINDS.map((k, i) => `${k} ${c.carriage![i].toFixed(3)}`).join(', ') : 'n/a'}`);
    L.push(`  late G ${f(x.G)}, larger decoy ${f(x.cDec)}, own count G' ${f(x.own)} (enriched: ${x.enriched.join(', ') || 'none'})`);
  }
  L.push('');
  L.push(r.cannotBeGrown
    ? `Provisional: LIVE_ONE is sound with G' under ${T.rises} on both seeds 1 and 2, so the outcome cannot be "grown". Part 2 still runs to name which failure it is.`
    : '"Rises" is undecided until all 16 runs exist.');
  return L.join('\n');
}

// ---- Text ---------------------------------------------------------------------------------------------------

function f(v: number | null | undefined, d = 3): string {
  return v === null || v === undefined ? 'n/a' : v.toFixed(d);
}
const yn = (b: boolean) => (b ? 'yes' : 'no');

export function formatStage1(r: Stage1Result): string {
  const L: string[] = [];
  L.push(`GROW stage 1: strength ${strengthName(r.strength)}, rates ${r.rates}. 16 runs, seeds 1 to 4.`);
  L.push('');
  L.push('| run | sound | compartments | copies | parasite | G | D | c core | keeper | builder | hoarder | decoyA | decoyB | enriched | own G\' | before | between |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const x of r.runs) {
    const c = x.c ?? [null, null, null, null, null, null];
    L.push(`| ${x.arm} s${x.seed} | ${x.sound ? 'yes' : `no (${x.unsound.join('; ')})`} | ${f(x.compartments, 1)} | ${f(x.copies, 1)} | ${f(x.parasiteShare)} | ${f(x.G)} | ${f(x.D)} | ${c.map((v) => f(v)).join(' | ')} | ${x.enriched.join(', ') || '-'} | ${f(x.own)} | ${f(x.ownBefore)} | ${f(x.between, 4)} |`);
  }
  L.push('');
  L.push('| seed | selected | G* one | before | G* all | before | sound | rises | stays | above twin | decoys low | pass |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const s of r.seeds) {
    L.push(`| ${s.seed} | ${s.selected.join(', ') || '-'} | ${f(s.gStarOne)} | ${f(s.gStarOneBefore)} | ${f(s.gStarAll)} | ${f(s.gStarAllBefore)} | ${yn(s.sound)} | ${yn(s.rises)} | ${yn(s.stays)} | ${yn(s.aboveTwin)} | ${yn(s.decoysLow)} | ${yn(s.pass)} |`);
  }
  L.push('');
  L.push('Working cover over the late report rows (all compartment tiles / tiles of carriers), per kind:');
  for (const x of r.runs) L.push(`  ${x.arm} s${x.seed}: ${KINDS.map((k, i) => `${k} ${f(x.cover[i], 2)}/${f(x.coverCarriers[i], 2)}`).join('  ')}`);
  L.push('');
  L.push('Twin model bound with each twin\'s own copies per compartment:');
  for (const t of r.twinBound) L.push(`  ${t.name}: ${f(t.copies, 1)} copies, bound ${f(t.bound, 2)}`);
  L.push('');
  L.push(`Seeds passing every condition: ${r.passSeeds.join(', ') || 'none'} (${r.passSeeds.length} of 4; ${T.passSeeds} needed). Mean G*(LIVE_ONE) over them: ${f(r.meanGStarOne)}.`);
  if (r.outcome === 'Kept but not gained' && r.stillRising.length > 0) L.push(`Still rising (G'(LIVE_ONE) more than ${T.rest} above its "before" value) on seeds: ${r.stillRising.join(', ')}.`);
  L.push(`Response reading ("between" positive in both live runs and above both twins): seeds ${r.betweenSeeds.join(', ') || 'none'}; "kept by selection between compartments" ${r.selectionBetweenCompartments ? 'may' : 'may not'} be said.`);
  L.push('');
  L.push(`OUTCOME: ${r.outcome}`);
  return L.join('\n');
}

export function formatStage0b(r: Stage0bResult): string {
  const L: string[] = ['GROW stage 0b: does a full genome still make compartments?', '', '| run | late compartments | late mean area | stage 0a area, same step | last-row area | keeps the regime |', '|---|---|---|---|---|---|'];
  for (const x of r.runs) L.push(`| strength ${strengthName(x.strength)} s${x.seed} | ${f(x.late.meanCompartments, 1)} | ${f(x.late.meanArea, 2)} | ${f(x.baseArea, 2)} | ${f(x.lastRowArea, 2)} | ${yn(x.keeps)} |`);
  L.push('');
  for (const d of r.disagreements) L.push(`NOTE: ${d}`);
  L.push(`Strengths that keep the regime on both seeds: ${r.keeps.map(strengthName).join(', ') || 'none'}.`);
  L.push(`DECISION: ${r.stop ? 'stop: no strength keeps the regime' : 'go on to stage 0c'}`);
  return L.join('\n');
}

export function formatStage0c(r: Stage0cResult): string {
  const L: string[] = ['GROW stage 0c: do carriers spread in a full arena?', '', '| run | compartments at addition | received | carriers after | short tiles | share after | share, late tenth | spread time | from carriers / from non / lost / non from non / orphans |', '|---|---|---|---|---|---|---|---|---|'];
  for (const x of r.runs) {
    L.push(`| ${x.set} ${strengthName(x.strength)} s${x.seed} | ${x.compartmentsAtAddition} | ${x.received} | ${x.carriersAfter} | ${x.shortTiles} (${x.shortCopies} copies) | ${f(x.shareAfter)} | ${f(x.shareLate)} | ${x.spreadTime === null ? 'not reached' : x.spreadTime} | ${x.routes ? x.routes.join(' / ') : 'n/a'} |`);
  }
  L.push('');
  L.push('| set | strength | share s1 | share s2 | control s1 | control s2 | pays |');
  L.push('|---|---|---|---|---|---|---|');
  for (const p of r.pays) L.push(`| ${p.set} | ${strengthName(p.strength)} | ${f(p.shares[0])} | ${f(p.shares[1])} | ${f(p.controls[0])} | ${f(p.controls[1])} | ${yn(p.pays)} |`);
  L.push('');
  if (r.uninformative.length > 0) L.push(`A control reached ${T.pays} on both seeds: ${r.uninformative.join(', ')}.`);
  L.push(`Strengths that keep the regime (stage 0b): ${r.keeps.map(strengthName).join(', ')}.`);
  if (r.strength !== null) {
    L.push(`Strength: ${strengthName(r.strength)}. Spread time of the all-three set: ${r.spreadTime!.map((t) => (t === null ? 'not reached' : `${t} steps`)).join(', ')}. Rate pair to try first: ${r.rateFirst}.`);
  }
  L.push(`DECISION: ${r.decision}`);
  return L.join('\n');
}

export function formatStage0d(r: Stage0dResult): string {
  const L: string[] = [`GROW stage 0d: are genes kept against loss? Strength ${strengthName(r.strength)}, loss of ${r.rates}, gain 0.`, '', '| run | late compartments | G | larger decoy | c core | keeper | builder | hoarder | decoyA | decoyB |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const x of r.runs) L.push(`| ${x.arm} s${x.seed} | ${f(x.late.meanCompartments, 1)} | ${f(x.G)} | ${f(x.cDec)} | ${(x.carriage ?? [null, null, null, null, null, null]).map((v) => f(v)).join(' | ')} |`);
  L.push('');
  L.push(`Live late G at least ${T.rises} and larger decoy at most ${T.decoy}: ${r.seeds.map((s) => `seed ${s.seed} ${yn(s.ok)}`).join(', ')}.`);
  L.push(`DECISION: ${r.decision}`);
  return L.join('\n');
}

// ---- Command line -------------------------------------------------------------------------------------------

/** The Deno globals this command line uses; declared here so the Node test typecheck can import the pure functions above. */
declare const Deno: {
  args: string[];
  exit(code: number): never;
  readTextFile(path: string): Promise<string>;
  readDir(path: string): AsyncIterable<{ name: string; isFile: boolean; isDirectory: boolean }>;
};

if (import.meta.main) {
  const argv = Deno.args;
  const opt = (key: string): string | undefined => {
    const i = argv.indexOf(`--${key}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const flags = new Set(['--stage', '--s0a', '--s0b']);
  const dir = argv.find((a, i) => !a.startsWith('--') && !flags.has(argv[i - 1]));
  const stage = opt('stage');
  const usage = 'Usage: grow-summarize.ts --stage 1|0b|0c|0d <dir> [--s0a <dir>] [--s0b <dir>] [--json]';
  if (!dir || !stage || !['1', '0b', '0c', '0d'].includes(stage)) {
    console.error(usage);
    Deno.exit(3);
  }
  const list = async (d: string | undefined): Promise<GrowFile[] | undefined> => {
    if (d === undefined) return undefined;
    const out: GrowFile[] = [];
    for await (const e of Deno.readDir(d)) {
      if (!e.isFile) continue;
      out.push(e.name.endsWith('.json') ? { name: e.name, data: JSON.parse(await Deno.readTextFile(`${d}/${e.name}`)) } : { name: e.name });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };
  try {
    const files = (await list(dir))!;
    const s0a = await list(opt('s0a'));
    const s0b = await list(opt('s0b'));
    const json = argv.includes('--json');
    const show = <R>(r: R, text: (r: R) => string) => console.log(json ? JSON.stringify(r, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v), 1) : text(r));
    if (stage === '1') show(growStage1(files), formatStage1);
    else if (stage === '0b') show(growStage0b(files, s0a), formatStage0b);
    else if (stage === '0c') show(growStage0c(files, s0a, s0b), formatStage0c);
    else show(growStage0d(files), formatStage0d);
  } catch (e) {
    if (!(e instanceof GrowRefusal)) throw e;
    console.log(e.message);
    if (e.technicalStop) console.log('OUTCOME: Technical stop');
    Deno.exit(e.technicalStop ? 2 : 3);
  }
}
