/**
 * Droplet genes, GROW (accessory genes): what the runner, the sweep, the arrival reader and the summariser
 * share. docs/droplet-genes-grow-2026-11-22/PLAN.md, DESIGN.md and BUILD.md.
 *
 * Pure: no Deno or Node globals, so the tests can import it.
 */

import { dgGrowKindNames, type DgGrowKind } from '../../apps/lab/src/dropgenes/kernel.ts';

/** The menu of the plan: three paying kinds and two decoys. */
export const GROW_MENU: readonly DgGrowKind[] = ['keeper', 'builder', 'hoarder', 'none', 'none'];
/** Fixed by PLAN.md, "2026-11-22: stage 0a ran". */
export const GROW_CARRY_MIN = 8;
/** The two rate pairs (DESIGN.md section 2), exact in 65,536ths. */
export const GROW_RATES = { R1: { gain: 1 / 4096, loss: 1 / 64 }, R2: { gain: 1 / 16384, loss: 1 / 256 } } as const;
export const GROW_STRENGTHS = [1 / 16, 1 / 8, 1 / 4] as const;

export type GrowFounders = 'core' | 'paying' | 'all';
export type GrowAdd = 'keeper' | 'builder' | 'hoarder' | 'paying' | 'decoy';
export interface GrowArm {
  readonly gated: boolean;
  /** The free parasite arises (at the sweep's --mutPar). */
  readonly par: boolean;
  /** The neutral twin. */
  readonly twin: boolean;
  /** What every founder carries: the core only, the core and the paying kinds, or every kind. */
  readonly founders: GrowFounders;
  /** Stage 0c: the test set added at --addAt. */
  readonly add?: GrowAdd;
}

/**
 * The arms of the GROW sweep. LIVE_ONE, LIVE_ALL, TWIN_ONE and TWIN_ALL are the screen's (stage 1; stage 0d runs
 * LIVE_ALL and TWIN_ALL with gain 0). LIVE_PAY is stage 0b. The ADD_ arms are stage 0c. The last two are the
 * reported arms of DESIGN.md section 7.
 */
export const GROW_ARMS: Record<string, GrowArm> = {
  LIVE_ONE: { gated: true, par: true, twin: false, founders: 'core' },
  LIVE_ALL: { gated: true, par: true, twin: false, founders: 'all' },
  TWIN_ONE: { gated: true, par: true, twin: true, founders: 'core' },
  TWIN_ALL: { gated: true, par: true, twin: true, founders: 'all' },
  LIVE_PAY: { gated: true, par: true, twin: false, founders: 'paying' },
  ADD_KEEPER: { gated: true, par: true, twin: false, founders: 'core', add: 'keeper' },
  ADD_BUILDER: { gated: true, par: true, twin: false, founders: 'core', add: 'builder' },
  ADD_HOARDER: { gated: true, par: true, twin: false, founders: 'core', add: 'hoarder' },
  ADD_ALL3: { gated: true, par: true, twin: false, founders: 'core', add: 'paying' },
  ADD_DECOY: { gated: true, par: true, twin: false, founders: 'core', add: 'decoy' },
  LIVE_ONE_UNGATED: { gated: false, par: true, twin: false, founders: 'core' },
  LIVE_ONE_CLEAN: { gated: true, par: false, twin: false, founders: 'core' },
};

/** The kind names the founders of `spec` carry, in kind order. */
export function growFounderNames(kinds: readonly DgGrowKind[], spec: GrowFounders): string[] {
  const names = dgGrowKindNames(kinds);
  if (spec === 'core') return ['core'];
  if (spec === 'all') return names;
  return names.filter((_, k) => k === 0 || kinds[k - 1] !== 'none');
}

/** The kind names of a stage 0c test set: one paying kind, every paying kind, or the first decoy. */
export function growAddNames(kinds: readonly DgGrowKind[], spec: GrowAdd): string[] {
  const names = dgGrowKindNames(kinds);
  if (spec === 'paying') return names.filter((_, k) => k > 0 && kinds[k - 1] !== 'none');
  if (spec === 'decoy') {
    const j = kinds.indexOf('none');
    if (j < 0) throw new Error('The menu has no decoy');
    return [names[j + 1]];
  }
  if (!kinds.includes(spec)) throw new Error(`The menu has no ${spec}`);
  return [spec];
}

/** Kind indices (0 = core, 1 + j = slot j) of a list of kind names; refuses an unknown or repeated name. */
export function growKindIndices(kinds: readonly DgGrowKind[], list: readonly string[]): number[] {
  const names = dgGrowKindNames(kinds);
  const out = list.map((name) => {
    const k = names.indexOf(name);
    if (k < 0) throw new Error(`Unknown kind ${name} (the menu has ${names.join(', ')})`);
    return k;
  });
  if (new Set(out).size !== out.length) throw new Error(`A kind is listed twice: ${list.join(',')}`);
  return out.sort((a, b) => a - b);
}

// ---- The per-census series a GROW run writes ----------------------------------------------------------------

/**
 * One row per census, whole numbers only:
 *   step, compartments, area (tiles in compartments), copies (template copies in compartments, every species),
 *   sumGeneCount, sumDecoyCount (sums over the compartments), then per kind the compartments that carry it.
 */
export function growSeriesColumns(names: readonly string[]): string[] {
  return ['step', 'compartments', 'area', 'copies', 'sumGeneCount', 'sumDecoyCount', ...names.map((n) => `carriers:${n}`)];
}
export const GS = { step: 0, n: 1, area: 2, copies: 3, sumG: 4, sumD: 5, carriers: 6 } as const;

/** Stage 0c: one row per census from the addition on. */
export const GROW_ADD_COLUMNS = ['step', 'compartments', 'carriers', 'carriersFromCarriers', 'carriersFromNon', 'nonFromCarriers', 'nonFromNon', 'orphanCarriers', 'orphanNon'] as const;
export const GA = { step: 0, n: 1, carriers: 2 } as const;

export interface GrowWindow {
  /** The censuses of the window are the multiples of the census interval s with from < s <= to. */
  readonly from: number;
  readonly to: number;
  readonly expected: number;
  /** How many of them the run has, and how many of those had no compartment. */
  readonly present: number;
  readonly empty: number;
  /** Fewest compartments at a census of the window (null: none present). */
  readonly minCompartments: number | null;
  /** Every census is present and has a compartment. The figures below are null otherwise: no figure from a window with a hole. */
  readonly complete: boolean;
  readonly meanCompartments: number | null;
  /** Mean over the censuses of that census's mean compartment area, and of its copies per compartment. */
  readonly meanArea: number | null;
  readonly meanCopies: number | null;
  /** Mean over the censuses of that census's mean gene count and mean decoy count over its compartments. */
  readonly meanGeneCount: number | null;
  readonly meanDecoyCount: number | null;
  /** Per kind: mean over the censuses of the share of that census's compartments that carry it. */
  readonly carriage: number[] | null;
}

/** The two windows of DESIGN.md section 6: the last tenth of the planned run ("late") and the tenth before it. */
export function growWindowBounds(steps: number): { late: [number, number]; before: [number, number] } {
  const tenth = Math.floor(steps / 10);
  return { late: [steps - tenth, steps], before: [steps - 2 * tenth, steps - tenth] };
}

export function growWindow(rows: readonly (readonly number[])[], census: number, from: number, to: number, kinds: number): GrowWindow {
  if (!(census > 0) || !Number.isInteger(census)) throw new Error(`Invalid census interval: ${census}`);
  const byStep = new Map<number, readonly number[]>();
  for (const r of rows) {
    if (byStep.has(r[GS.step])) throw new Error(`The series has two rows for step ${r[GS.step]}`);
    byStep.set(r[GS.step], r);
  }
  let expected = 0;
  let present = 0;
  let empty = 0;
  let min: number | null = null;
  let comps = 0;
  let area = 0;
  let copies = 0;
  let g = 0;
  let d = 0;
  const carriage = new Array<number>(kinds).fill(0);
  for (let s = (Math.floor(from / census) + 1) * census; s <= to; s += census) {
    expected++;
    const r = byStep.get(s);
    if (!r) continue;
    present++;
    const n = r[GS.n];
    if (min === null || n < min) min = n;
    if (n === 0) {
      empty++;
      continue;
    }
    comps += n;
    area += r[GS.area] / n;
    copies += r[GS.copies] / n;
    g += r[GS.sumG] / n;
    d += r[GS.sumD] / n;
    for (let k = 0; k < kinds; k++) carriage[k] += r[GS.carriers + k] / n;
  }
  const complete = expected > 0 && present === expected && empty === 0;
  const m = (v: number) => (complete ? v / expected : null);
  return {
    from, to, expected, present, empty, minCompartments: min, complete,
    meanCompartments: m(comps), meanArea: m(area), meanCopies: m(copies), meanGeneCount: m(g), meanDecoyCount: m(d),
    carriage: complete ? carriage.map((v) => v / expected) : null,
  };
}

/** Per kind: the first census at which any compartment carries it (null: never). */
export function growFirstCarried(rows: readonly (readonly number[])[], kinds: number): (number | null)[] {
  const out = new Array<number | null>(kinds).fill(null);
  for (const r of rows) for (let k = 0; k < kinds; k++) if (out[k] === null && r[GS.carriers + k] > 0) out[k] = r[GS.step];
  return out;
}

/** Per kind: the share of compartments that carry it at the census of `step` (null: no such census, or no compartment). */
export function growCarriageAt(rows: readonly (readonly number[])[], step: number, kinds: number): number[] | null {
  const r = rows.find((x) => x[GS.step] === step);
  if (!r || r[GS.n] === 0) return null;
  return Array.from({ length: kinds }, (_, k) => r[GS.carriers + k] / r[GS.n]);
}

/**
 * Stage 0c, carrier share over a window of the addition series: the mean over the censuses s, from < s <= to, of
 * carriers / compartments. null unless every census is present and has a compartment.
 */
export function growCarrierShare(addRows: readonly (readonly number[])[], census: number, from: number, to: number): number | null {
  const byStep = new Map(addRows.map((r) => [r[GA.step], r]));
  let sum = 0;
  let n = 0;
  for (let s = (Math.floor(from / census) + 1) * census; s <= to; s += census) {
    const r = byStep.get(s);
    if (!r || r[GA.n] === 0) return null;
    sum += r[GA.carriers] / r[GA.n];
    n++;
  }
  return n > 0 ? sum / n : null;
}

/**
 * Stage 0c, spread time: steps from the addition to the first census c at which the carrier share is at least
 * `level` and stays there at every census up to c + hold (2,000 steps: c and the 40 censuses after it). null:
 * not reached. A census with no compartment, or a missing one, breaks a run of censuses. Never negative.
 */
export function growSpreadTime(addRows: readonly (readonly number[])[], census: number, addStep: number, steps: number, hold = 2000, level = 0.9): number | null {
  const byStep = new Map(addRows.map((r) => [r[GA.step], r]));
  const ok = (s: number) => {
    const r = byStep.get(s);
    return r !== undefined && r[GA.n] > 0 && r[GA.carriers] / r[GA.n] >= level;
  };
  let run = 0; // censuses in a row, ending at s, with the share at or above the level
  const need = Math.floor(hold / census) + 1;
  for (let s = addStep; s <= steps; s += census) {
    run = ok(s) ? run + 1 : 0;
    if (run >= need) return s - (need - 1) * census - addStep;
  }
  return null;
}
