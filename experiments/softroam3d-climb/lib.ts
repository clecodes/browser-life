/**
 * Soft Roam 3D Rung-4 Hill-Climb Scorer Library.
 *
 * Evaluates whether a Soft Roam 3D tank starting from 100% identical 1-cell plain `speck` founders
 * evolves genuinely novel, adaptive multi-cell 3D body plans and coordinated behaviors.
 *
 * Anti-Goodhart invariants enforced here:
 * 1. Uniform minimal founders: 160 identical 1-cell plain `speck` founders (zero keep acts, zero mouths/shells,
 *    identical baseline genes).
 * 2. Exact physics in intrinsic phenotype assay (`growAlone3d`): grows one founder unobstructed using the
 *    EXACT same `Roam3dConfig` physics (never stripping `flow`, `kinds`, `hunters`, or new optional keys;
 *    only disabling random `life` wear so the developmental trajectory can settle, and harvesting released
 *    daughters via `checkRoam3dState`-validated `restore()`).
 * 3. O(3)-invariant 3D morphological distance (`morphDistance3d`): aligns centered 3D cell clouds over all
 *    3D rotations AND reflections (principal-axis + octahedral + multi-start Kabsch orthogonal Procrustes),
 *    scored by exact Hungarian maximum-weight bipartite matching.
 * 4. Complete historical novelty & lineage tracking: records every canonical reachable plan seen at every
 *    census (zero share cutoff), tracks founder clades separately, and requires each credited invention to
 *    have >= 4 cells and >= 25% 3D morphological difference from the founder AND all previously credited
 *    inventions in that run.
 * 5. Actual-resident 5% rare invasion (`runRareInvasion3d`): tests each candidate `X` against the ACTUAL
 *    dominant resident `R` from the pre-rise window (never defaulting to the step-0 founder when an
 *    uncredited intermediate displaced it), starting from a strictly controlled <= 8.5% rare propagule share,
 *    paired bit-for-bit against an identical own-kind sham (`fam = 2` vs `fam = 1`), PLUS a gene-matched
 *    hitchhiking guard `(R.plan, X.genes)` whenever `X.genes !== R.genes`.
 * 6. Causal ablation (`Gate 4`): verifies `X`'s invasion margin drops materially when `ablateOverrides`
 *    switches off the candidate 3D physical mechanism.
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CELL_FIELDS,
  checkRoam3dState,
  KIND_PLAIN,
  PLAN_MODES,
  PLAN_REST,
  planEntry,
  R3_CH,
  R3_D,
  R3_GAP_MAX,
  R3_NONE,
  R3_PLANS,
  R3_RADIUS,
  R3_SCENT_SCALE,
  R3_U,
  r3Spaced,
  roam3dLabelFault,
  roam3dParams,
  roam3dParamsKey,
  roam3dWorldPreset,
  roamHash,
  Roam3dWorld,
  umod,
  wrapDelta,
  wrapPos,
  type Roam3dConfig,
  type Roam3dFounder,
  type Roam3dSnapshot,
} from '@bl/softroam3d-ref';
import { R3_CPU_ONLY_PARAMS, requestRoam3dDevice, Roam3dGpu } from '@bl/softroam3d-gpu';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

// ---------------------------------------------------------------------------------------------------- source fingerprint

function collectFiles(absDir: string, relBase: string, out: string[]): void {
  const entries = readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) {
    const abs = join(absDir, e.name);
    const rel = posix.join(relBase, e.name);
    if (e.isDirectory()) {
      collectFiles(abs, rel, out);
    } else if (e.isFile() && (e.name.endsWith('.ts') || e.name.endsWith('.sh'))) {
      out.push(rel);
    }
  }
}

/**
 * Deterministic SHA-256 fingerprint over the 3D CPU kernel, 3D GPU kernel, and this climb scorer.
 * Changing any rule or scorer file invalidates cached scores and refuses mismatched remote workers.
 */
export function computeSourceHash(rootDir = REPO_ROOT): string {
  const relFiles: string[] = ['deno.json', 'tools/lib/png.ts'];
  for (const dir of ['packages/softroam3d-ref/src', 'packages/softroam3d-gpu/src', 'experiments/softroam3d-climb']) {
    collectFiles(join(rootDir, dir), dir, relFiles);
  }
  relFiles.sort();
  const h = createHash('sha256');
  for (const rel of relFiles) {
    const abs = join(rootDir, rel);
    const bytes = readFileSync(abs);
    const st = statSync(abs);
    h.update(`${rel}\0${st.size}\0`);
    h.update(bytes);
  }
  return h.digest('hex').slice(0, 24);
}

export function canonicalSettingJson(setting: ClimbSetting): string {
  const sortVal = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sortVal);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .filter(([, val]) => val !== undefined)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => [k, sortVal(val)]),
      );
    }
    return v;
  };
  return JSON.stringify(sortVal(setting));
}

export function computeSettingHash(settingCanon: string, quick: boolean, cpu: boolean): string {
  return createHash('sha256')
    .update(`${settingCanon}\0quick=${quick ? 1 : 0}\0cpu=${cpu ? 1 : 0}`)
    .digest('hex')
    .slice(0, 24);
}

// ---------------------------------------------------------------------------------------------------- types & constants

export interface Genes3d {
  chase: number;
  drive: number;
  turn: number;
  lift: number;
}

export interface Genotype3d {
  /** Canonicalized 16-mode plan (unreachable modes set to rest). */
  plan: number[];
  /** Canonical plan key (`plan.join(',')`). */
  key: string;
  /** Representative raw 16-mode plan as carried in cells. */
  rawPlan: number[];
  /** Cell kind (`0..2`) on the body's released root cell (`0` when `cfg.kinds` is off). */
  rootKind?: number;
  genes: Genes3d;
}

export function genotypeId(g: Genotype3d): string {
  return `${g.key}|k=${g.rootKind ?? 0}|${g.genes.chase},${g.genes.drive},${g.genes.turn},${g.genes.lift}`;
}

export function sameGenotype(a: Genotype3d, b: Genotype3d): boolean {
  return (
    a.key === b.key &&
    (a.rootKind ?? 0) === (b.rootKind ?? 0) &&
    a.genes.chase === b.genes.chase &&
    a.genes.drive === b.genes.drive &&
    a.genes.turn === b.genes.turn &&
    a.genes.lift === b.genes.lift
  );
}

export interface ClimbSetting {
  /** Human-readable name of this candidate setting. */
  name?: string;
  /** Base preset geometry ('tank' 128x128x32 cap 8192 by default, or 'cube128'). */
  world?: 'tank' | 'cube128';
  /** Number of identical 1-cell plain `speck` founders placed at step 0 (default 160 for tank). */
  founders?: number;
  /** Evolution horizon in steps (default 36000 full, 16000 quick). */
  steps?: number;
  /** Census readback cadence in steps (default 250). */
  cadence?: number;
  /** Config overrides applied on top of the world preset (`null` deletes an optional key). */
  overrides?: Record<string, unknown>;
  /**
   * Matched ablation overrides applied ON TOP OF `overrides` for Gate 4 causality testing
   * (e.g., turning off the new 3D physical trade-off or actuation coupling).
   */
  ablateOverrides?: Record<string, unknown>;
}

export interface GrownBody3d {
  cells: number;
  /** Centered positions in cell diameters (`D = 1024` -> `1.0`), length `3 * cells`. */
  pos: Float64Array;
  /** Cell kind (`0..2`) per cell, length `cells`. */
  kinds: Uint8Array;
  /** Bond edges `[i, j]` (`0 <= i < j < cells`) over mother links and braces, for rendering/diagnostics. */
  edges: [number, number][];
  /** Rest lengths in cell diameters (`1.0`, `1.414`, `2.0`) corresponding to `edges`. */
  edgeRests: number[];
  /** Daughters released during the isolated growth assay. */
  releases: number;
  /** True if cell count and modes stabilized for 450 consecutive steps. */
  settled: boolean;
  /** Smallest principal-axis RMS thickness in cell diameters (measures out-of-plane 3D volume vs 2D sheet vs 1D line). */
  thickness3d: number;
  /** Largest principal-axis RMS span in cell diameters. */
  span3d: number;
  /** Snapshot and focal root slot at the end of isolated growth (used to launch the behavior assay). */
  finalSnap: Roam3dSnapshot | null;
  focalRoot: number;
}

export interface BehaviorAssay3d {
  /** Unwrapped 3D center-of-mass displacement in tiles over 400 steps in scent-free uniform water (after 100-step settle). */
  netDispTiles: number;
  /** Vertical center-of-mass displacement in tiles (`+` up, `-` down) over 400 steps. */
  dyTiles: number;
  /** Locomotion gain over a 1-cell `speck` with identical scalar genes (`netDispTiles - speckDisp`). */
  speedGainOverSpeck: number;
  /** Vertical station-keeping gain over a 1-cell `speck` with identical scalar genes (`dyTiles - speckDy`). */
  liftGainOverSpeck: number;
  /** RMS internal pairwise cell-distance oscillation in cell diameters across the 400 steps. */
  flexRms: number;
  /** Number of spread-oscillation sign reversals above noise threshold during the 400-step window. */
  flexOscillations: number;
  /** True only if the exact focal cell set stayed alive in one connected body for the entire assay. */
  intact: boolean;
  /** True if intact multi-cell geometry/actuation produces causal locomotion, cyclic stroke, or hydrodynamic station-keeping. */
  activeBehavior: boolean;
}

export interface InvasionResult3d {
  pass: boolean;
  /** True only when equilibration produced a viable resident community and every draw placed a valid <=8% rare cohort. */
  validContest: boolean;
  draws: number;
  wins: number;
  jointWins: number;
  medianInitialShare: number;
  medianInvaderShare: number;
  medianShamShare: number;
  medianDiff: number;
  medianGrowthRatio: number;
  medianBodyMultiplication: number;
  invaderShares: number[];
  shamShares: number[];
  reason?: string;
}

export interface ValidatedInvention3d {
  key: string;
  genotype: Genotype3d;
  firstStep: number;
  riseStep: number;
  secondHalfMeanShare: number;
  finalShare: number;
  founderClades: number;
  cellsAlone: number;
  thickness3d: number;
  span3d: number;
  minDistFromEarlier: number;
  residentKey: string;
  invasion: InvasionResult3d;
  geneMatchedInvasion?: InvasionResult3d;
  ablatedInvasion?: InvasionResult3d;
  ablationDrop: number;
  behavior: BehaviorAssay3d;
}

export interface CoexistenceResult3d {
  tested: boolean;
  pass: boolean;
  guildAKey?: string;
  guildBKey?: string;
  eqShareA?: number;
  eqShareB?: number;
  cutA?: InvasionResult3d;
  cutB?: InvasionResult3d;
}

export interface SeedClimbResult3d {
  sourceHash: string;
  settingHash: string;
  seed: number;
  backend: 'gpu' | 'cpu';
  quick: boolean;
  stepsRun: number;
  liveCellsEnd: number;
  bodiesEnd: number;
  largestBodyEnd: number;
  multiCellShareEnd: number;
  offFloorShareEnd: number;
  distinctPlansSeen: number;
  candidatesTested: number;
  inventions: ValidatedInvention3d[];
  chainedInventions: number;
  coexistence: CoexistenceResult3d;
  score: number;
  checksOk: boolean;
  failReason?: string;
  elapsedSec: number;
}

/** Uniform 1-cell release-only plain founder plan (`speck`, zero keep acts, zero mouths/shells). */
export const CLIMB_SPECK_PLAN: readonly number[] = Object.freeze([...R3_PLANS.speck]);

/** Uniform baseline founder genes (zero initial genetic variance across all 160 founders). */
export const CLIMB_BASE_GENES: Readonly<Genes3d> = Object.freeze({
  chase: 256,
  drive: 64,
  turn: -128,
  lift: 0,
});

// ---------------------------------------------------------------------------------------------------- utilities

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return (s.length & 1) === 1 ? s[mid] : 0.5 * (s[mid - 1] + s[mid]);
}

export function buildClimbConfig(setting: ClimbSetting, seed: number, extra?: Record<string, unknown>): Roam3dConfig {
  const worldId = setting.world ?? 'tank';
  const preset = roam3dWorldPreset(worldId);
  const raw: Record<string, unknown> = { ...preset.config(seed >>> 0) };
  for (const ov of [setting.overrides, extra]) {
    if (!ov) continue;
    for (const [k, v] of Object.entries(ov)) {
      if (v === null || v === undefined) delete raw[k];
      else raw[k] = v;
    }
  }
  raw.seed = seed >>> 0;
  const cfg = raw as unknown as Roam3dConfig;
  roam3dParams(cfg); // validate immediately
  return cfg;
}

export function canRunOnGpu(cfg: Roam3dConfig): boolean {
  const p = roam3dParams(cfg);
  for (const k of R3_CPU_ONLY_PARAMS) {
    if (p[k] !== 0) return false;
  }
  return true;
}

/**
 * Classify a plan entry's action under `cfg` ('keep' | 'release' | 'rest').
 * Keep this as the single source of truth if optional 3D growth acts are added to `Roam3dConfig`.
 */
export function classifyPlanAct(act: number, _entry: number, _cfg: Roam3dConfig): 'keep' | 'release' | 'rest' {
  if (act >= 0 && act < 4) return 'keep';
  if (act >= 4 && act < PLAN_REST) return 'release';
  return 'rest';
}

/** Mask a 16-bit plan entry to the bits active under `cfg`. */
export function maskPlanEntry(entry: number, cfg: Roam3dConfig): number {
  const e = entry & 0x3fff;
  return cfg.kinds ? e : e & 0x0fff;
}

/** Modes reachable from mode 0 for a lineage starting as a released 1-cell propagule. */
export function reachableModes(plan: ArrayLike<number>, cfg: Roam3dConfig): Set<number> {
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length > 0) {
    const m = stack.pop()!;
    const e = maskPlanEntry(plan[m] ?? 0, cfg);
    const kind = classifyPlanAct(e & 15, e, cfg);
    if (kind === 'rest') continue;
    const next = (e >>> 8) & 15;
    if (!seen.has(next)) {
      seen.add(next);
      stack.push(next);
    }
    if (kind === 'keep') {
      const child = (e >>> 4) & 15;
      if (!seen.has(child)) {
        seen.add(child);
        stack.push(child);
      }
    }
  }
  return seen;
}

export function canonicalizePlan(rawPlan: ArrayLike<number>, cfg: Roam3dConfig): number[] {
  const reach = reachableModes(rawPlan, cfg);
  const out = new Array<number>(PLAN_MODES);
  for (let m = 0; m < PLAN_MODES; m++) {
    if (!reach.has(m)) {
      out[m] = planEntry(PLAN_REST, 0, m, 0);
      continue;
    }
    const e = maskPlanEntry(rawPlan[m] ?? 0, cfg);
    const actKind = classifyPlanAct(e & 15, e, cfg);
    if (actKind === 'rest') {
      // Reachable rest entries never read child, next, or kind.
      out[m] = planEntry(PLAN_REST, 0, 0, 0);
    } else if (actKind === 'release') {
      // Release entries reset daughter mode to 0 and never read child bits (4..7).
      out[m] = e & ~0x00f0;
    } else {
      out[m] = e;
    }
  }
  return out;
}

export function hasReachableRelease(plan: ArrayLike<number>, cfg: Roam3dConfig): boolean {
  for (const m of reachableModes(plan, cfg)) {
    const e = maskPlanEntry(plan[m] ?? 0, cfg);
    if (classifyPlanAct(e & 15, e, cfg) === 'release') return true;
  }
  return false;
}

export function hasReachableKeep(plan: ArrayLike<number>, cfg: Roam3dConfig): boolean {
  for (const m of reachableModes(plan, cfg)) {
    const e = maskPlanEntry(plan[m] ?? 0, cfg);
    if (classifyPlanAct(e & 15, e, cfg) === 'keep') return true;
  }
  return false;
}

export function planKey(canonPlan: readonly number[]): string {
  return canonPlan.join(',');
}

export function extractCellRawPlan(cells: Roam3dSnapshot['cells'], slot: number): number[] {
  const out = new Array<number>(PLAN_MODES);
  const words = [
    cells.plan0[slot], cells.plan1[slot], cells.plan2[slot], cells.plan3[slot],
    cells.plan4[slot], cells.plan5[slot], cells.plan6[slot], cells.plan7[slot],
  ];
  for (let k = 0; k < 8; k++) {
    const w = words[k];
    out[2 * k] = w & 0xffff;
    out[2 * k + 1] = (w >>> 16) & 0xffff;
  }
  return out;
}

/**
 * Found a Soft Roam 3D tank with 100% identical 1-cell plain `speck` founders (or a specified uniform genotype).
 * Positions are spaced horizontally with `r3Spaced` and distributed across the water column height by hash,
 * while every founder starts with identical genes and identical plan (no pre-marked mouths or shells).
 */
export function foundUniform3d(
  cfg: Roam3dConfig,
  opts?: { founders?: number; plan?: readonly number[]; genes?: Genes3d; rootKind?: number; singleFamily?: number },
): Roam3dWorld {
  const w = new Roam3dWorld(cfg);
  const d = w.dims;
  const seed = w.params.seed;
  const n = opts?.founders ?? Math.min(d.cap, Math.max(1, Math.round((160 * d.floorCount) / (128 * 128))));
  const plan = opts?.plan ?? CLIMB_SPECK_PLAN;
  const genes = opts?.genes ?? CLIMB_BASE_GENES;
  const gap = Math.min(Math.floor((0.5 * d.spanXZ) / Math.sqrt(Math.max(1, n))), R3_GAP_MAX);
  const pos: number[] = [];
  const founders: Roam3dFounder[] = [];
  const ySpan = Math.max(1, d.spanY - 2 * R3_RADIUS + 1);
  for (let tries = 0; founders.length < n && tries < 40 * Math.max(1, n); tries++) {
    const x = umod(roamHash(seed, 0, tries, R3_CH.FOUND + 3), d.spanXZ);
    const z = umod(roamHash(seed, 0, tries, R3_CH.FOUND + 4), d.spanXZ);
    let ok = true;
    for (let k = 0; k < pos.length && ok; k += 2) {
      if (!r3Spaced(wrapDelta(x, pos[k], d.spanXZ), wrapDelta(z, pos[k + 1], d.spanXZ), gap)) ok = false;
    }
    if (!ok) continue;
    const j = founders.length;
    const y = R3_RADIUS + umod(roamHash(seed, 0, j, R3_CH.FOUND + 5), ySpan);
    founders.push({
      x,
      y,
      z,
      chase: genes.chase,
      drive: genes.drive,
      turn: genes.turn,
      lift: genes.lift,
      plan,
      family: opts?.singleFamily ?? (j + 1),
    });
    pos.push(x, z);
  }
  w.found(founders);
  const wantKind = w.params.kinds ? (opts?.rootKind ?? KIND_PLAIN) : KIND_PLAIN;
  if (wantKind !== KIND_PLAIN) {
    const snap = w.snapshot();
    for (let s = 0; s < d.cap; s++) {
      if (snap.cells.alive[s]) snap.cells.kind[s] = wantKind;
    }
    w.restore(snap);
  }
  return w;
}

// ---------------------------------------------------------------------------------------------------- CPU / GPU stepper

export interface Stepper3d {
  readonly backend: 'gpu' | 'cpu';
  readonly world: Roam3dWorld;
  step(n: number): Promise<void>;
  readSnapshot(): Promise<Roam3dSnapshot>;
  destroy(): void;
}

let cachedGpuDevice: { key: string; device: GPUDevice } | null = null;

async function getSharedGpuDevice(cfg: Roam3dConfig): Promise<GPUDevice | null> {
  const nav = (globalThis as unknown as { navigator?: { gpu?: GPU } }).navigator;
  if (!nav?.gpu) return null;
  const d = new Roam3dWorld(cfg).dims;
  const key = `${d.size}x${d.height}x${d.cap}x${d.fieldTiles}`;
  if (cachedGpuDevice && cachedGpuDevice.key === key) return cachedGpuDevice.device;
  try {
    if (cachedGpuDevice) {
      cachedGpuDevice.device.destroy();
      cachedGpuDevice = null;
    }
    const { device } = await requestRoam3dDevice(nav.gpu, d);
    cachedGpuDevice = { key, device };
    return device;
  } catch {
    return null;
  }
}

export async function createStepper3d(initialWorld: Roam3dWorld, preferGpu: boolean): Promise<Stepper3d> {
  if (preferGpu && canRunOnGpu(initialWorld.cfg)) {
    const device = await getSharedGpuDevice(initialWorld.cfg);
    if (device) {
      const gpu = await Roam3dGpu.create(device, initialWorld.cfg);
      gpu.upload(initialWorld);
      return {
        backend: 'gpu',
        world: initialWorld,
        async step(n: number): Promise<void> {
          if (n > 0) gpu.step(n, 16);
        },
        async readSnapshot(): Promise<Roam3dSnapshot> {
          const st = await gpu.readback();
          const snap: Roam3dSnapshot = {
            size: initialWorld.dims.size,
            height: initialWorld.dims.height,
            cap: initialWorld.dims.cap,
            paramsKey: initialWorld.paramsKey,
            step: st.step,
            nextCid: st.nextCid,
            reservoir: st.reservoir,
            cells: st.cells,
            fields: st.fields,
          };
          if (initialWorld.dims.fieldTiles !== 2) snap.fieldTiles = initialWorld.dims.fieldTiles;
          validateSnapshotInvariants(snap, initialWorld);
          return snap;
        },
        destroy(): void {
          gpu.destroy();
        },
      };
    }
  }
  return {
    backend: 'cpu',
    world: initialWorld,
    async step(n: number): Promise<void> {
      initialWorld.advance(n);
    },
    async readSnapshot(): Promise<Roam3dSnapshot> {
      const snap = initialWorld.snapshot();
      validateSnapshotInvariants(snap, initialWorld, true);
      return snap;
    },
    destroy(): void {},
  };
}

export function validateSnapshotInvariants(snap: Roam3dSnapshot, refWorld: Roam3dWorld, checkActiveCpuCc = false): void {
  checkRoam3dState(snap, refWorld.dims, refWorld.params, refWorld.paramsKey, 'softroam3d-climb');
  const labelFault = roam3dLabelFault(snap.cells, refWorld.dims.cap);
  if (labelFault !== null) {
    throw new Error(`softroam3d-climb: label fault at step ${snap.step}: ${labelFault}`);
  }
  if (checkActiveCpuCc && refWorld.ccUnconverged !== 0) {
    throw new Error(`softroam3d-climb: ccUnconverged=${refWorld.ccUnconverged} at step ${snap.step}`);
  }
  let sum = snap.reservoir;
  for (const v of snap.fields.floorFood) sum += v;
  for (const v of snap.fields.waterFood) sum += v;
  for (let s = 0; s < refWorld.dims.cap; s++) {
    if (snap.cells.alive[s]) sum += snap.cells.store[s];
  }
  const residual = refWorld.params.matter - sum;
  if (residual !== 0) {
    throw new Error(`softroam3d-climb: conservation residual ${residual} at step ${snap.step}`);
  }
}

// ---------------------------------------------------------------------------------------------------- 3D shape comparison (O(3)-invariant)

/** Exact 3x3 symmetric eigensolver (Jacobi rotations); returns eigenvalues ascending and columns of V. */
function jacobiEigen3(cov: ArrayLike<number>): { vals: [number, number, number]; vecs: Float64Array } {
  const a = Float64Array.from(cov);
  const v = Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const pairs: [number, number][] = [[0, 1], [0, 2], [1, 2]];
  for (let iter = 0; iter < 24; iter++) {
    for (const [p, q] of pairs) {
      const apq = a[p * 3 + q];
      if (Math.abs(apq) < 1e-13) continue;
      const app = a[p * 3 + p], aqq = a[q * 3 + q];
      const tau = (aqq - app) / (2 * apq);
      const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
      const c = 1 / Math.sqrt(1 + t * t);
      const s = t * c;
      a[p * 3 + p] = app - t * apq;
      a[q * 3 + q] = aqq + t * apq;
      a[p * 3 + q] = 0;
      a[q * 3 + p] = 0;
      const r = 3 - p - q;
      const apr = a[p * 3 + r], aqr = a[q * 3 + r];
      a[p * 3 + r] = a[r * 3 + p] = c * apr - s * aqr;
      a[q * 3 + r] = a[r * 3 + q] = s * apr + c * aqr;
      for (let k = 0; k < 3; k++) {
        const vkp = v[k * 3 + p], vkq = v[k * 3 + q];
        v[k * 3 + p] = c * vkp - s * vkq;
        v[k * 3 + q] = s * vkp + c * vkq;
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[i * 3 + i] - a[j * 3 + j]);
  const vals: [number, number, number] = [
    Math.max(0, a[order[0] * 3 + order[0]]),
    Math.max(0, a[order[1] * 3 + order[1]]),
    Math.max(0, a[order[2] * 3 + order[2]]),
  ];
  const vecs = new Float64Array(9);
  for (let col = 0; col < 3; col++) {
    const src = order[col];
    for (let row = 0; row < 3; row++) vecs[row * 3 + col] = v[row * 3 + src];
  }
  return { vals, vecs };
}

function principalAxes3(pos: Float64Array, n: number): { rms: [number, number, number]; axes: Float64Array } {
  if (n <= 1) return { rms: [0, 0, 0], axes: Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]) };
  const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    cov[0] += x * x; cov[1] += x * y; cov[2] += x * z;
    cov[4] += y * y; cov[5] += y * z; cov[8] += z * z;
  }
  cov[3] = cov[1]; cov[6] = cov[2]; cov[7] = cov[5];
  for (let k = 0; k < 9; k++) cov[k] /= n;
  const { vals, vecs } = jacobiEigen3(cov);
  return {
    rms: [Math.sqrt(vals[0]), Math.sqrt(vals[1]), Math.sqrt(vals[2])],
    axes: vecs,
  };
}

function matMul3(a: Float64Array, b: Float64Array): Float64Array {
  const out = new Float64Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = a[r * 3 + 0] * b[0 * 3 + c] + a[r * 3 + 1] * b[1 * 3 + c] + a[r * 3 + 2] * b[2 * 3 + c];
    }
  }
  return out;
}

function matTranspose3(a: Float64Array): Float64Array {
  return Float64Array.from([a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]);
}

function vecCross3(a: readonly number[], b: readonly number[]): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function vecNorm3(v: readonly number[]): [number, number, number] | null {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : null;
}

/**
 * Rank-deficient-safe 3D orthogonal Procrustes (returns [R_pos, R_neg] in O(3) maximizing trace(R^T H)
 * for 3x3 cross-covariance H = B * A^T, working cleanly for 3D volumetric, flat 2D planar, and 1D shapes).
 */
function orthogonalProcrustes3(H: Float64Array): Float64Array[] {
  const Ht = matTranspose3(H);
  const HtH = matMul3(Ht, H);
  const { vals, vecs: V } = jacobiEigen3(HtH); // columns 0, 1, 2 ascending in singular value
  // Require rank >= 2 so `u2` and `u1` never fall back to extrinsic coordinate axes.
  if (vals[2] <= 1e-12 || vals[1] <= 1e-12) return [];
  const colV = (c: number): [number, number, number] => [V[0 * 3 + c], V[1 * 3 + c], V[2 * 3 + c]];
  const mulHV = (v: [number, number, number]): [number, number, number] => [
    H[0] * v[0] + H[1] * v[1] + H[2] * v[2],
    H[3] * v[0] + H[4] * v[1] + H[5] * v[2],
    H[6] * v[0] + H[7] * v[1] + H[8] * v[2],
  ];
  const u2 = vecNorm3(mulHV(colV(2)));
  if (!u2) return [];

  let raw1 = mulHV(colV(1));
  const dot12 = raw1[0] * u2[0] + raw1[1] * u2[1] + raw1[2] * u2[2];
  raw1 = [raw1[0] - dot12 * u2[0], raw1[1] - dot12 * u2[1], raw1[2] - dot12 * u2[2]];
  const u1 = vecNorm3(raw1);
  if (!u1) return [];
  const cross0 = vecNorm3(vecCross3(u1, u2));
  if (!cross0) return [];

  let u0Choices: [number, number, number][];
  if (vals[0] > 1e-10) {
    let raw0 = mulHV(colV(0));
    const d02 = raw0[0] * u2[0] + raw0[1] * u2[1] + raw0[2] * u2[2];
    const d01 = raw0[0] * u1[0] + raw0[1] * u1[1] + raw0[2] * u1[2];
    raw0 = [
      raw0[0] - d02 * u2[0] - d01 * u1[0],
      raw0[1] - d02 * u2[1] - d01 * u1[1],
      raw0[2] - d02 * u2[2] - d01 * u1[2],
    ];
    const u0Direct = vecNorm3(raw0);
    u0Choices = u0Direct ? [u0Direct] : [cross0, [-cross0[0], -cross0[1], -cross0[2]]];
  } else {
    u0Choices = [cross0, [-cross0[0], -cross0[1], -cross0[2]]];
  }

  const Vt = matTranspose3(V);
  return u0Choices.map((u0) => {
    const U = Float64Array.from([
      u0[0], u1[0], u2[0],
      u0[1], u1[1], u2[1],
      u0[2], u1[2], u2[2],
    ]);
    return matMul3(U, Vt);
  });
}

/**
 * Exact Hungarian (Kuhn-Munkres) maximum-weight bipartite matching for an n x m non-negative matrix
 * (`weights[i * m + j] >= 0`). Runs in O(min(n,m)^2 * max(n,m)) (< 0.1 ms for n, m <= 96).
 */
export function hungarianMaxWeight(n: number, m: number, weights: Float64Array): number {
  if (n === 0 || m === 0) return 0;
  // Ensure rows <= cols by transposing if n > m.
  let rows = n, cols = m, W = weights;
  if (n > m) {
    rows = m;
    cols = n;
    W = new Float64Array(rows * cols);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) W[j * cols + i] = weights[i * m + j];
  }
  let maxW = 0;
  for (let i = 0; i < W.length; i++) if (W[i] > maxW) maxW = W[i];
  if (maxW <= 0) return 0;

  // Convert max-weight to min-cost with cost[r, c] = maxW - W[r, c] >= 0 (1-indexed for classic potential loop).
  const u = new Float64Array(rows + 1);
  const v = new Float64Array(cols + 1);
  const p = new Int32Array(cols + 1);
  const way = new Int32Array(cols + 1);
  const minv = new Float64Array(cols + 1);
  const used = new Uint8Array(cols + 1);

  for (let i = 1; i <= rows; i++) {
    p[0] = i;
    let j0 = 0;
    minv.fill(Infinity);
    used.fill(0);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      const rowOff = (i0 - 1) * cols;
      for (let j = 1; j <= cols; j++) {
        if (used[j]) continue;
        const cur = (maxW - W[rowOff + (j - 1)]) - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= cols; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  let total = 0;
  for (let j = 1; j <= cols; j++) {
    if (p[j] > 0) total += W[(p[j] - 1) * cols + (j - 1)];
  }
  return total;
}

const MATCH_RADIUS_D = 0.85;

function greedySimilarity(
  aPos: Float64Array, n: number,
  bPos: Float64Array, m: number,
  R: Float64Array,
): number {
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const ax = aPos[3 * i], ay = aPos[3 * i + 1], az = aPos[3 * i + 2];
    const rx = R[0] * ax + R[1] * ay + R[2] * az;
    const ry = R[3] * ax + R[4] * ay + R[5] * az;
    const rz = R[6] * ax + R[7] * ay + R[8] * az;
    let best = 0;
    for (let j = 0; j < m; j++) {
      const dx = rx - bPos[3 * j], dy = ry - bPos[3 * j + 1], dz = rz - bPos[3 * j + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= MATCH_RADIUS_D) continue;
      const s = 1 - d / MATCH_RADIUS_D;
      if (s > best) best = s;
    }
    sum += best;
  }
  return sum;
}

function refineAlignmentO3(
  aPos: Float64Array, n: number,
  bPos: Float64Array, m: number,
  R0: Float64Array,
): Float64Array {
  let R = R0;
  for (let it = 0; it < 4; it++) {
    const H = new Float64Array(9);
    let pairs = 0;
    for (let i = 0; i < n; i++) {
      const ax = aPos[3 * i], ay = aPos[3 * i + 1], az = aPos[3 * i + 2];
      const rx = R[0] * ax + R[1] * ay + R[2] * az;
      const ry = R[3] * ax + R[4] * ay + R[5] * az;
      const rz = R[6] * ax + R[7] * ay + R[8] * az;
      let bestD2 = 1.69; // (1.3 D)^2
      let bestJ = -1;
      for (let j = 0; j < m; j++) {
        const dx = rx - bPos[3 * j], dy = ry - bPos[3 * j + 1], dz = rz - bPos[3 * j + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestJ = j;
        }
      }
      if (bestJ >= 0) {
        const bx = bPos[3 * bestJ], by = bPos[3 * bestJ + 1], bz = bPos[3 * bestJ + 2];
        H[0] += bx * ax; H[1] += bx * ay; H[2] += bx * az;
        H[3] += by * ax; H[4] += by * ay; H[5] += by * az;
        H[6] += bz * ax; H[7] += bz * ay; H[8] += bz * az;
        pairs++;
      }
    }
    if (pairs < 2) break;
    const cands = orthogonalProcrustes3(H);
    if (cands.length === 0) break;
    let bestR = cands[0];
    if (cands.length > 1) {
      const g0 = greedySimilarity(aPos, n, bPos, m, cands[0]);
      const g1 = greedySimilarity(aPos, n, bPos, m, cands[1]);
      if (g1 > g0) bestR = cands[1];
    }
    R = bestR;
  }
  return R;
}

function triadBasis3(p1: [number, number, number], p2: [number, number, number], sign3: 1 | -1): Float64Array | null {
  const e1 = vecNorm3(p1);
  if (!e1) return null;
  const d = p2[0] * e1[0] + p2[1] * e1[1] + p2[2] * e1[2];
  const e2 = vecNorm3([p2[0] - d * e1[0], p2[1] - d * e1[1], p2[2] - d * e1[2]]);
  if (!e2) return null;
  const c = vecCross3(e1, e2);
  return Float64Array.from([
    e1[0], e2[0], sign3 * c[0],
    e1[1], e2[1], sign3 * c[1],
    e1[2], e2[2], sign3 * c[2],
  ]);
}

interface IntrinsicTriad {
  area: number;
  r1: number;
  r2: number;
  dot: number;
  basisPos: Float64Array;
  basisNeg: Float64Array;
}

const INV_SORT_EPS = 1e-9;
const INV_EXPAND_EPS = 1e-6;

function cmpInvDesc(a: number, b: number): number {
  const diff = b - a;
  return Math.abs(diff) <= INV_SORT_EPS ? 0 : diff;
}

function collectIntrinsicTriads(pos: Float64Array, n: number, maxKeep: number): IntrinsicTriad[] {
  const all: IntrinsicTriad[] = [];
  for (let i = 0; i < n; i++) {
    const p1: [number, number, number] = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
    const r1 = Math.hypot(p1[0], p1[1], p1[2]);
    if (r1 < 1e-6) continue;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const p2: [number, number, number] = [pos[3 * j], pos[3 * j + 1], pos[3 * j + 2]];
      const r2 = Math.hypot(p2[0], p2[1], p2[2]);
      if (r2 < 1e-6) continue;
      const cr = vecCross3(p1, p2);
      const area = Math.hypot(cr[0], cr[1], cr[2]);
      if (area < 1e-6) continue;
      const basisPos = triadBasis3(p1, p2, 1);
      const basisNeg = triadBasis3(p1, p2, -1);
      if (!basisPos || !basisNeg) continue;
      const dot = p1[0] * p2[0] + p1[1] * p2[1] + p1[2] * p2[2];
      all.push({ area, r1, r2, dot, basisPos, basisNeg });
    }
  }
  // Sort by O(3)-invariant scalars with continuous epsilon tie-expansion (`INV_EXPAND_EPS`) so near-equal
  // symmetric anchors never straddle a quantization boundary under rigid rotations/reflections.
  all.sort(
    (a, b) =>
      cmpInvDesc(a.area, b.area) ||
      cmpInvDesc(a.r1, b.r1) ||
      cmpInvDesc(a.r2, b.r2) ||
      cmpInvDesc(a.dot, b.dot),
  );
  if (all.length <= maxKeep) return all;
  const piv = all[maxKeep - 1];
  let end = maxKeep;
  while (end < all.length && all[end].area >= piv.area - INV_EXPAND_EPS) {
    end++;
  }
  return all.slice(0, end);
}

/**
 * Exact O(3)-invariant similarity when `linePos` (`m` points) is strictly 1D collinear (`q_j = s_j * v`) and
 * `cloudPos` (`n` points) is arbitrary in R^3: for ANY orthogonal `R \in O(3)`, letting `w = R^T v` (a unit vector
 * in `cloudPos`'s space), `|R p_i - s_j v|^2 = |p_i - s_j w|^2 = (<p_i, w> - s_j)^2 + (|p_i|^2 - <p_i, w>^2)`.
 * Testing all intrinsic unit point/chord/principal directions `±w` of `cloudPos` requires zero 3x3 rotations and has
 * ZERO dependence on either shape's extrinsic orientation (`< 1e-13` rotation variance).
 */
function maxMatchAgainstCollinear(
  cloudPos: Float64Array,
  n: number,
  linePos: Float64Array,
  m: number,
): number {
  // Project `linePos` onto its intrinsic line axis `v` (trying both +v and -v via `±w`).
  let bestR = 0;
  let vx = 1, vy = 0, vz = 0;
  for (let j = 0; j < m; j++) {
    const x = linePos[3 * j], y = linePos[3 * j + 1], z = linePos[3 * j + 2];
    const r = Math.hypot(x, y, z);
    if (r > bestR) {
      bestR = r;
      vx = x / r; vy = y / r; vz = z / r;
    }
  }
  const sLine = new Float64Array(m);
  if (bestR > 1e-9) {
    for (let j = 0; j < m; j++) {
      sLine[j] = linePos[3 * j] * vx + linePos[3 * j + 1] * vy + linePos[3 * j + 2] * vz;
    }
  }

  // Collect intrinsic unit directions `±w` from `cloudPos`:
  // 1) all normalized points + all pairwise chords, AND
  // 2) a coordinate-free spherical grid inside `cloudPos`'s own intrinsic triad basis `[e1, e2, e3]`
  //    (symmetric under `e3 -> -e3` so `Q \in O(3)` preserves the exact direction set to machine epsilon),
  //    followed by direct Hungarian-objective coordinate refinement around the best candidates!
  const dirs: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u = vecNorm3([cloudPos[3 * i], cloudPos[3 * i + 1], cloudPos[3 * i + 2]]);
    if (u) dirs.push(u, [-u[0], -u[1], -u[2]]);
    for (let i2 = i + 1; i2 < n; i2++) {
      const ch = vecNorm3([
        cloudPos[3 * i2] - cloudPos[3 * i],
        cloudPos[3 * i2 + 1] - cloudPos[3 * i + 1],
        cloudPos[3 * i2 + 2] - cloudPos[3 * i + 2],
      ]);
      if (ch) dirs.push(ch, [-ch[0], -ch[1], -ch[2]]);
    }
  }
  const cloudTriads = collectIntrinsicTriads(cloudPos, n, 2);
  if (cloudTriads.length > 0) {
    const topA = cloudTriads[0].area;
    for (const tr of cloudTriads) {
      if (tr.area < topA - INV_EXPAND_EPS) break;
      const B = tr.basisPos;
      const e1: [number, number, number] = [B[0], B[3], B[6]];
      const e2: [number, number, number] = [B[1], B[4], B[7]];
      const e3: [number, number, number] = [B[2], B[5], B[8]];
      // Fine 64-angle circle in span(e1, e2) + 5 symmetric elevation rings in ±e3 -> covers planar & 3D shapes densely.
      for (const el of [0, 0.25, -0.25, 0.55, -0.55, 0.9, -0.9]) {
        const ce = Math.cos(el), se = Math.sin(el);
        const stepsAz = el === 0 ? 72 : 24;
        for (let a = 0; a < stepsAz; a++) {
          const az = (a * Math.PI * 2) / stepsAz;
          const ca = Math.cos(az) * ce, sa = Math.sin(az) * ce;
          dirs.push([
            ca * e1[0] + sa * e2[0] + se * e3[0],
            ca * e1[1] + sa * e2[1] + se * e3[1],
            ca * e1[2] + sa * e2[2] + se * e3[2],
          ]);
        }
      }
    }
  }
  if (dirs.length === 0) dirs.push([1, 0, 0]);

  const r2Cloud = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = cloudPos[3 * i], y = cloudPos[3 * i + 1], z = cloudPos[3 * i + 2];
    r2Cloud[i] = x * x + y * y + z * z;
  }

  const simMat = new Float64Array(n * m);
  const evalGreedyW = (w: [number, number, number]): number => {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const t = cloudPos[3 * i] * w[0] + cloudPos[3 * i + 1] * w[1] + cloudPos[3 * i + 2] * w[2];
      const perp2 = Math.max(0, r2Cloud[i] - t * t);
      let best = 0;
      for (let j = 0; j < m; j++) {
        const dt = t - sLine[j];
        const d = Math.sqrt(dt * dt + perp2);
        if (d < MATCH_RADIUS_D) {
          const s = 1 - d / MATCH_RADIUS_D;
          if (s > best) best = s;
        }
      }
      sum += best;
    }
    return sum;
  };
  const evalHungarianW = (w: [number, number, number]): number => {
    for (let i = 0; i < n; i++) {
      const t = cloudPos[3 * i] * w[0] + cloudPos[3 * i + 1] * w[1] + cloudPos[3 * i + 2] * w[2];
      const perp2 = Math.max(0, r2Cloud[i] - t * t);
      for (let j = 0; j < m; j++) {
        const dt = t - sLine[j];
        const d = Math.sqrt(dt * dt + perp2);
        simMat[i * m + j] = d < MATCH_RADIUS_D ? 1 - d / MATCH_RADIUS_D : 0;
      }
    }
    return hungarianMaxWeight(n, m, simMat);
  };

  const ranked = dirs.map((w) => ({ w, g: evalGreedyW(w) }));
  ranked.sort((a, b) => cmpInvDesc(a.g, b.g));
  let keepW = Math.min(16, ranked.length);
  if (keepW > 0 && keepW < ranked.length) {
    const piv = ranked[keepW - 1].g;
    while (keepW < ranked.length && ranked[keepW].g >= piv - INV_EXPAND_EPS) keepW++;
  }

  // Coordinate-free tangent basis for local pattern search on the actual Hungarian objective.
  const refAnchor = cloudTriads.length > 0
    ? ([cloudTriads[0].basisPos[0], cloudTriads[0].basisPos[3], cloudTriads[0].basisPos[6]] as [number, number, number])
    : null;
  let bestMatch = 0;
  for (let k = 0; k < keepW; k++) {
    let curW = ranked[k].w;
    let curVal = evalHungarianW(curW);
    if (curVal > bestMatch) bestMatch = curVal;
    if (refAnchor && bestR > 1e-9) {
      for (const stepRad of [0.035, 0.009, 0.002]) {
        for (let it = 0; it < 3; it++) {
          let t1 = vecNorm3(vecCross3(curW, refAnchor));
          if (!t1) {
            const alt: [number, number, number] = [
              cloudTriads[0].basisPos[1],
              cloudTriads[0].basisPos[4],
              cloudTriads[0].basisPos[7],
            ];
            t1 = vecNorm3(vecCross3(curW, alt));
          }
          if (!t1) break;
          const t2 = vecCross3(curW, t1);
          let nextW = curW;
          let improved = false;
          for (const [c1, c2] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, 0.7071], [-0.7071, -0.7071]]) {
            const cand = vecNorm3([
              curW[0] + stepRad * (c1 * t1[0] + c2 * t2[0]),
              curW[1] + stepRad * (c1 * t1[1] + c2 * t2[1]),
              curW[2] + stepRad * (c1 * t1[2] + c2 * t2[2]),
            ]);
            if (!cand) continue;
            const v = evalHungarianW(cand);
            if (v > curVal + 1e-12) {
              curVal = v;
              nextW = cand;
              improved = true;
            }
          }
          curW = nextW;
          if (curVal > bestMatch) bestMatch = curVal;
          if (!improved) break;
        }
      }
    }
  }
  return bestMatch;
}

function directedMorphDistance3d(
  a: Pick<GrownBody3d, 'cells' | 'pos' | 'kinds'>,
  b: Pick<GrownBody3d, 'cells' | 'pos' | 'kinds'>,
): number {
  const n = a.cells, m = b.cells;
  const maxN = Math.max(n, m);
  const triadsA = collectIntrinsicTriads(a.pos, n, 8);
  const triadsB = collectIntrinsicTriads(b.pos, m, 24);

  if (triadsB.length === 0) {
    const bestMatch = maxMatchAgainstCollinear(a.pos, n, b.pos, m);
    return Math.max(0, Math.min(1, 1 - bestMatch / maxN));
  }
  if (triadsA.length === 0) {
    const bestMatch = maxMatchAgainstCollinear(b.pos, m, a.pos, n);
    return Math.max(0, Math.min(1, 1 - bestMatch / maxN));
  }

  const candidates: Float64Array[] = [];
  // 100% coordinate-free O(3) candidates: every R = basisB * basisA^T transforms as Q_B * R * Q_A^T.
  for (const ta of triadsA) {
    const baT = matTranspose3(ta.basisPos);
    for (const tb of triadsB) {
      candidates.push(matMul3(tb.basisPos, baT));
      candidates.push(matMul3(tb.basisNeg, baT));
    }
  }
  // Include compatible-radius triads across ALL pairs of B for every tied top-area anchor of A!
  const topAreaA = triadsA[0].area;
  const allTriadsB = collectIntrinsicTriads(b.pos, m, 128);
  for (const anchorA of triadsA) {
    if (anchorA.area < topAreaA - INV_EXPAND_EPS) break;
    const anchorAT = matTranspose3(anchorA.basisPos);
    for (const tb of allTriadsB) {
      if (Math.abs(tb.r1 - anchorA.r1) <= 0.65 && Math.abs(tb.r2 - anchorA.r2) <= 0.65) {
        candidates.push(matMul3(tb.basisPos, anchorAT));
        candidates.push(matMul3(tb.basisNeg, anchorAT));
      }
    }
  }

  const scored = candidates.map((R) => ({
    R,
    g: greedySimilarity(a.pos, n, b.pos, m, R),
  }));
  scored.sort((x, y) => cmpInvDesc(x.g, y.g));

  const simMat = new Float64Array(n * m);
  let bestMatch = 0;
  let topK = Math.min(24, scored.length);
  if (topK > 0 && topK < scored.length) {
    const pivG = scored[topK - 1].g;
    while (topK < scored.length && scored[topK].g >= pivG - INV_EXPAND_EPS) topK++;
  }
  for (let k = 0; k < topK; k++) {
    for (const R of [scored[k].R, refineAlignmentO3(a.pos, n, b.pos, m, scored[k].R)]) {
      for (let i = 0; i < n; i++) {
        const ax = a.pos[3 * i], ay = a.pos[3 * i + 1], az = a.pos[3 * i + 2];
        const rx = R[0] * ax + R[1] * ay + R[2] * az;
        const ry = R[3] * ax + R[4] * ay + R[5] * az;
        const rz = R[6] * ax + R[7] * ay + R[8] * az;
        for (let j = 0; j < m; j++) {
          const dx = rx - b.pos[3 * j], dy = ry - b.pos[3 * j + 1], dz = rz - b.pos[3 * j + 2];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          simMat[i * m + j] = d < MATCH_RADIUS_D ? 1 - d / MATCH_RADIUS_D : 0;
        }
      }
      const matched = hungarianMaxWeight(n, m, simMat);
      if (matched > bestMatch) bestMatch = matched;
    }
  }
  return Math.max(0, Math.min(1, 1 - bestMatch / maxN));
}

/**
 * Strictly symmetric, unpainted O(3)-invariant (translation, 3D rotation, and reflection invariant)
 * 3D geometric distance in [0, 1] between two grown 3D bodies (`morphDistance3d(a, b) === morphDistance3d(b, a)`).
 * Ignores cell `kind` labels so painted-only label changes can never pass unpainted morphological novelty.
 */
export function morphDistance3d(
  a: Pick<GrownBody3d, 'cells' | 'pos' | 'kinds'>,
  b: Pick<GrownBody3d, 'cells' | 'pos' | 'kinds'>,
): number {
  const n = a.cells, m = b.cells;
  if (n === 0 && m === 0) return 0;
  if (n === 0 || m === 0) return 1;
  if (n === 1 && m === 1) return 0;
  if (n < m) return directedMorphDistance3d(a, b);
  if (n > m) return directedMorphDistance3d(b, a);
  return 0.5 * (directedMorphDistance3d(a, b) + directedMorphDistance3d(b, a));
}

function buildGraphProfiles(
  cells: number,
  edges: readonly [number, number][],
  edgeRests?: readonly number[],
): { deg: Float64Array; quantiles: Float64Array } {
  const INF = 1e9;
  const dist = new Float64Array(cells * cells);
  dist.fill(INF);
  const deg = new Float64Array(cells);
  for (let i = 0; i < cells; i++) dist[i * cells + i] = 0;
  for (let e = 0; e < edges.length; e++) {
    const [u, v] = edges[e];
    if (u < 0 || v < 0 || u >= cells || v >= cells || u === v) continue;
    const w = edgeRests?.[e] ?? 1.0;
    if (w < dist[u * cells + v]) {
      dist[u * cells + v] = w;
      dist[v * cells + u] = w;
    }
    deg[u] += 1;
    deg[v] += 1;
  }
  for (let k = 0; k < cells; k++) {
    for (let i = 0; i < cells; i++) {
      const dik = dist[i * cells + k];
      if (dik >= INF) continue;
      for (let j = 0; j < cells; j++) {
        const cand = dik + dist[k * cells + j];
        if (cand < dist[i * cells + j]) dist[i * cells + j] = cand;
      }
    }
  }
  const Q = 8;
  const quantiles = new Float64Array(cells * Q);
  const row: number[] = [];
  for (let i = 0; i < cells; i++) {
    row.length = 0;
    for (let j = 0; j < cells; j++) {
      if (i !== j && dist[i * cells + j] < INF) row.push(dist[i * cells + j]);
    }
    row.sort((x, y) => x - y);
    for (let q = 0; q < Q; q++) {
      if (row.length === 0) quantiles[i * Q + q] = 0;
      else {
        const pos = (q / (Q - 1)) * (row.length - 1);
        const lo = Math.floor(pos), hi = Math.min(row.length - 1, lo + 1);
        quantiles[i * Q + q] = row[lo] * (1 - (pos - lo)) + row[hi] * (pos - lo);
      }
    }
  }
  return { deg, quantiles };
}

/**
 * Intrinsic unpainted bond-and-brace graph distance in [0, 1] (invariant to elastic bending and cell-kind painting).
 * Returns `0.0` for any elastically bent or recoloured copy of the exact same mother+brace topology.
 */
export function graphMorphDistance3d(
  a: Pick<GrownBody3d, 'cells' | 'kinds' | 'edges'> & { edgeRests?: readonly number[] },
  b: Pick<GrownBody3d, 'cells' | 'kinds' | 'edges'> & { edgeRests?: readonly number[] },
): number {
  const n = a.cells, m = b.cells;
  if (n === 0 && m === 0) return 0;
  if (n === 0 || m === 0) return 1;
  if (n === 1 && m === 1) return 0;
  const pa = buildGraphProfiles(n, a.edges, a.edgeRests);
  const pb = buildGraphProfiles(m, b.edges, b.edgeRests);
  const Q = 8;
  const sim = new Float64Array(n * m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const degDiff = Math.abs(pa.deg[i] - pb.deg[j]) / Math.max(1, pa.deg[i], pb.deg[j]);
      let qDiff = 0;
      for (let q = 0; q < Q; q++) {
        const va = pa.quantiles[i * Q + q], vb = pb.quantiles[j * Q + q];
        qDiff += Math.abs(va - vb) / Math.max(1, va, vb);
      }
      qDiff /= Q;
      const d = 0.5 * degDiff + 0.5 * qDiff;
      sim[i * m + j] = d < 0.40 ? 1 - d / 0.40 : 0;
    }
  }
  const matched = hungarianMaxWeight(n, m, sim);
  return Math.max(0, Math.min(1, 1 - matched / Math.max(n, m)));
}

// ---------------------------------------------------------------------------------------------------- Gate 1: intrinsic growth & behavior

function unwrapBody3d(snap: Roam3dSnapshot, rootSlot: number, spanXZ: number): {
  slots: number[];
  pos: Float64Array;
  kinds: Uint8Array;
  edges: [number, number][];
  edgeRests: number[];
} {
  const c = snap.cells;
  const slots: number[] = [];
  const slotToIdx = new Map<number, number>();
  for (let s = 0; s < snap.cap; s++) {
    if (c.alive[s] && c.root[s] === rootSlot) {
      slotToIdx.set(s, slots.length);
      slots.push(s);
    }
  }
  const n = slots.length;
  if (n === 0) return { slots: [], pos: new Float64Array(0), kinds: new Uint8Array(0), edges: [], edgeRests: [] };

  const edges: [number, number][] = [];
  const edgeRests: number[] = [];
  const adj: number[][] = Array.from({ length: n }, () => []);
  const seenEdge = new Map<number, number>();
  const addEdge = (ia: number, ib: number, restD: number): void => {
    const lo = Math.min(ia, ib), hi = Math.max(ia, ib);
    const key = lo * 65536 + hi;
    if (lo === hi) return;
    const prevIdx = seenEdge.get(key);
    if (prevIdx !== undefined) {
      if (restD < edgeRests[prevIdx]) edgeRests[prevIdx] = restD;
      return;
    }
    seenEdge.set(key, edges.length);
    edges.push([lo, hi]);
    edgeRests.push(restD);
    adj[lo].push(hi);
    adj[hi].push(lo);
  };
  const brs = [c.brace0, c.brace1, c.brace2, c.brace3];
  const rsts = [c.braceRest0, c.braceRest1, c.braceRest2, c.braceRest3];
  for (let i = 0; i < n; i++) {
    const s = slots[i];
    const m = c.mother[s];
    if (m >= 0 && slotToIdx.has(m)) addEdge(i, slotToIdx.get(m)!, 1.0);
    for (let k = 0; k < 4; k++) {
      const p = brs[k][s];
      if (p >= 0 && slotToIdx.has(p)) addEdge(i, slotToIdx.get(p)!, (rsts[k][s] || R3_D) / R3_D);
    }
  }

  // BFS along body bonds to unwrap x and z seamlessly across torus boundaries.
  const ux = new Float64Array(n);
  const uy = new Float64Array(n);
  const uz = new Float64Array(n);
  const visited = new Uint8Array(n);
  for (let start = 0; start < n; start++) {
    if (visited[start]) continue;
    visited[start] = 1;
    const s0 = slots[start];
    ux[start] = start === 0 ? 0 : wrapDelta(c.x[s0], c.x[slots[0]], spanXZ);
    uy[start] = c.y[s0];
    uz[start] = start === 0 ? 0 : wrapDelta(c.z[s0], c.z[slots[0]], spanXZ);
    const q = [start];
    while (q.length > 0) {
      const u = q.pop()!;
      const su = slots[u];
      for (const v of adj[u]) {
        if (visited[v]) continue;
        visited[v] = 1;
        const sv = slots[v];
        ux[v] = ux[u] + wrapDelta(c.x[sv], c.x[su], spanXZ);
        uy[v] = c.y[sv];
        uz[v] = uz[u] + wrapDelta(c.z[sv], c.z[su], spanXZ);
        q.push(v);
      }
    }
  }

  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    cx += ux[i]; cy += uy[i]; cz += uz[i];
  }
  cx /= n; cy /= n; cz /= n;

  const pos = new Float64Array(3 * n);
  const kinds = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    pos[3 * i] = (ux[i] - cx) / R3_D;
    pos[3 * i + 1] = (uy[i] - cy) / R3_D;
    pos[3 * i + 2] = (uz[i] - cz) / R3_D;
    kinds[i] = c.kind[slots[i]];
  }
  return { slots, pos, kinds, edges, edgeRests };
}

function nextPow2AtLeast(v: number): number {
  let p = 16;
  while (p < v) p <<= 1;
  return p;
}

function makeIsolationConfig(cfg: Roam3dConfig): Roam3dConfig {
  const ft = cfg.fieldTiles ?? 2;
  const iso: Record<string, unknown> = {
    ...cfg,
    size: nextPow2AtLeast(Math.max(32, 8 * ft)),
    height: nextPow2AtLeast(Math.max(cfg.height, 32, 4 * ft)),
    cap: 512,
    seed: 1,
    matter: 600_000,
    patchFood: 1000,
    patchEvery: 1_000_000,
    startPatches: 0,
    mut: 0,
    planMut: 0,
  };
  delete iso.life;
  delete iso.wearShelter;
  delete iso.grounds;
  delete iso.groundsHold;
  delete iso.groundsDrift;
  const out = iso as unknown as Roam3dConfig;
  roam3dParams(out);
  return out;
}

const ISO_REST_PLAN: readonly number[] = Object.freeze(
  Array.from({ length: PLAN_MODES }, (_, m) => planEntry(PLAN_REST, 0, m, 0)),
);

function maintainUniformIsolationFood(w: Roam3dWorld, targetVoxFood = 24): void {
  const floor = w.fields.floorFood;
  const water = w.fields.waterFood;
  const scent = w.fields.scent;
  for (let i = 0; i < floor.length; i++) {
    if (floor[i] !== 0) {
      w.reservoir += floor[i];
      floor[i] = 0;
    }
  }
  for (let v = 0; v < water.length; v++) {
    const cur = water[v];
    if (cur > targetVoxFood) {
      w.reservoir += cur - targetVoxFood;
      water[v] = targetVoxFood;
    } else if (cur < targetVoxFood && w.reservoir > 0) {
      const add = Math.min(targetVoxFood - cur, w.reservoir);
      water[v] = cur + add;
      w.reservoir -= add;
    }
  }
  // Spatially uniform scent has exact zero gradient everywhere, preventing artificial wall-diving while
  // letting the kernel's unmodified `eatWater` / `touch` / `flow` / `divide` execute 100% of metabolism.
  scent.fill(targetVoxFood * R3_SCENT_SCALE);
}

/**
 * Grow 1 founder of `genotype` unobstructed in a uniform-food isolation tank under the exact active physics
 * and exact candidate genes of `cfg` (zero artificial `c.store` injection: all feeding runs strictly through
 * `w.stepOnce()`'s own `eatWater`, `touch`, and `flow`; released `fam === 1` daughters are harvested via `restore()`).
 */
export function growAlone3d(cfg: Roam3dConfig, genotype: Genotype3d, maxSteps = 3200): GrownBody3d {
  // Fast exact short-circuit for pure 1-cell plans with zero reachable `keep` modes.
  if (!hasReachableKeep(genotype.rawPlan, cfg)) {
    const rel = hasReachableRelease(genotype.rawPlan, cfg) ? 1 : 0;
    return {
      cells: 1,
      pos: new Float64Array([0, 0, 0]),
      kinds: new Uint8Array([KIND_PLAIN]),
      edges: [],
      edgeRests: [],
      releases: rel,
      settled: true,
      thickness3d: 0,
      span3d: 0,
      finalSnap: null,
      focalRoot: -1,
    };
  }

  const isoCfg = makeIsolationConfig(cfg);
  const w = new Roam3dWorld(isoCfg);
  const d = w.dims;
  const P = w.params;
  const midXZ = d.spanXZ >> 1;
  const marginY = Math.min(d.spanY >> 2, 6 * R3_D);
  const neutralY = Math.imul(genotype.genes.lift + 512, d.spanY) >> 10;
  const startY = Math.max(marginY, Math.min(d.spanY - marginY, neutralY));

  const founders: Roam3dFounder[] = [{
    x: midXZ,
    y: startY,
    z: midXZ,
    chase: genotype.genes.chase,
    drive: genotype.genes.drive,
    turn: genotype.genes.turn,
    lift: genotype.genes.lift,
    plan: genotype.rawPlan,
    family: 1,
  }];
  // Under obligate-hunter physics (`hunters: true`), mouths cannot graze waterFood and can ONLY feed by touching
  // live non-mouth prey under `seal` and `preyHi`. Place passive non-dividing 1-cell plain prey bodies (`fam = 2`)
  // so obligate hunters feed exclusively through the unmodified kernel `touch()` stage.
  if (P.hunters !== 0) {
    for (let k = 0; k < 12; k++) {
      const ang = (k * Math.PI * 2) / 12;
      const rad = 2.5 * R3_D;
      founders.push({
        x: wrapPos(midXZ + Math.round(Math.cos(ang) * rad), d.spanXZ),
        y: startY,
        z: wrapPos(midXZ + Math.round(Math.sin(ang) * rad), d.spanXZ),
        chase: 0,
        drive: 0,
        turn: 0,
        lift: genotype.genes.lift,
        plan: ISO_REST_PLAN,
        family: 2,
      });
    }
  }
  w.found(founders);
  // Record the exact CID assigned to the unique `fam === 1` focal founder (never hardcoding `cid === 1`,
  // since `w.found()` assigns CIDs in spatial bucket order when `fam === 2` prey founders are present!).
  let focalFounderCid = -1;
  for (let s = 0; s < d.cap; s++) {
    if (w.cells.alive[s] && w.cells.fam[s] === 1) {
      focalFounderCid = w.cells.cid[s];
      break;
    }
  }
  const wantRootKind = P.kinds ? (genotype.rootKind ?? KIND_PLAIN) : KIND_PLAIN;
  if (wantRootKind !== KIND_PLAIN) {
    const initSnap = w.snapshot();
    for (let s = 0; s < d.cap; s++) {
      if (initSnap.cells.alive[s] && initSnap.cells.fam[s] === 1) initSnap.cells.kind[s] = wantRootKind;
    }
    w.restore(initSnap);
  }

  const findFocalRoot = (c: Roam3dWorld['cells']): number => {
    // Prefer the connected component holding `focalFounderCid`; if `focalFounderCid` died, fall back ONLY
    // to surviving `since === 0` cells of the original founder organism (never a `since > 0` released daughter!).
    let fallbackRoot = -1;
    let bestCid = 0x7fffffff;
    for (let s = 0; s < d.cap; s++) {
      if (!c.alive[s] || c.fam[s] !== 1 || c.since[s] !== 0) continue;
      if (c.cid[s] === focalFounderCid) return c.root[s];
      if (c.cid[s] < bestCid) {
        bestCid = c.cid[s];
        fallbackRoot = c.root[s];
      }
    }
    return fallbackRoot;
  };

  let prevSize = 1;
  let prevModes = -1;
  let quiet = 0;
  let focalRoot = 0;

  for (let step = 0; step < maxSteps && quiet < 450; step++) {
    const c = w.cells;
    focalRoot = findFocalRoot(c);
    if (focalRoot < 0) break;

    let focalSize = 0;
    for (let s = 0; s < d.cap; s++) {
      if (c.alive[s] && c.root[s] === focalRoot) focalSize++;
    }
    if (focalSize >= 96) break;

    maintainUniformIsolationFood(w, 24);
    w.stepOnce();

    focalRoot = findFocalRoot(c);
    let preyBodiesFit = 0;
    const preyBodySizes = new Map<number, number>();
    for (let s = 0; s < d.cap; s++) {
      if (c.alive[s] && c.fam[s] === 2) {
        preyBodySizes.set(c.root[s], (preyBodySizes.get(c.root[s]) ?? 0) + 1);
      }
    }
    for (const psz of preyBodySizes.values()) {
      // Match kernel `canAct` hunter size window: `2 * sy >= sx && sy <= sx * preyHi`.
      if (2 * psz >= focalSize && psz <= Math.imul(focalSize, P.preyHi)) preyBodiesFit++;
    }
    if (focalRoot < 0) break;

    // Harvest ONLY genuinely released `fam === 1` daughter organisms (`since > 0`, never counting detached fragments
    // of the `since === 0` founder body as releases!), and track `w.releases` directly from the kernel's birth() counter.
    let hasReleasedFam1 = false;
    for (let s = 0; s < d.cap; s++) {
      if (c.alive[s] && c.fam[s] === 1 && c.root[s] !== focalRoot && c.since[s] > 0) {
        hasReleasedFam1 = true;
        break;
      }
    }
    const needPreyTopup = P.hunters !== 0 && preyBodiesFit < 6 && (step & 15) === 0;
    if (hasReleasedFam1 || needPreyTopup) {
      const snap = w.snapshot();
      const sc = snap.cells;
      for (let s = 0; s < d.cap; s++) {
        if (!sc.alive[s]) continue;
        const removeReleasedDaughter = sc.fam[s] === 1 && sc.root[s] !== focalRoot && sc.since[s] > 0;
        const psz = sc.fam[s] === 2 ? (preyBodySizes.get(sc.root[s]) ?? 0) : 0;
        const removeObsoletePrey =
          needPreyTopup &&
          sc.fam[s] === 2 &&
          (2 * psz < focalSize || psz > Math.imul(focalSize, P.preyHi));
        if (!removeReleasedDaughter && !removeObsoletePrey) continue;
        snap.reservoir += sc.store[s];
        for (const f of CELL_FIELDS) sc[f][s] = 0;
      }
      if (needPreyTopup) {
        // Spawn multi-cell bonded passive prey bodies of size `ceil(focalSize / 2)` (up to 48 cells, matching the
        // 96-cell focal growth cap) so obligate multi-cell hunters satisfy `2 * sy >= sx && sy <= sx * preyHi` in `canAct`!
        const targetPreyCells = Math.max(1, Math.min(48, Math.ceil(focalSize / 2)));
        const rx = sc.x[focalRoot], ry = sc.y[focalRoot], rz = sc.z[focalRoot];
        const maskedRest = ISO_REST_PLAN.map((e) => maskPlanEntry(e, isoCfg));
        const freeSlots: number[] = [];
        for (let s = 0; s < d.cap; s++) if (!sc.alive[s]) freeSlots.push(s);
        let freePtr = 0;
        let bodiesAdded = 0;
        while (
          preyBodiesFit + bodiesAdded < 8 &&
          freePtr + targetPreyCells <= freeSlots.length &&
          snap.reservoir >= targetPreyCells * P.birthStore
        ) {
          const ang = ((step + bodiesAdded * 5) * Math.PI * 2) / 8;
          const bx0 = wrapPos(rx + Math.round(Math.cos(ang) * 2.4 * R3_D), d.spanXZ);
          const bz0 = wrapPos(rz + Math.round(Math.sin(ang) * 2.4 * R3_D), d.spanXZ);
          const rootSlot = freeSlots[freePtr];
          let prevSlot = R3_NONE;
          for (let q = 0; q < targetPreyCells; q++) {
            const row = Math.floor(q / 8);
            const col = (row & 1) === 0 ? (q % 8) : 7 - (q % 8);
            const s = freeSlots[freePtr++];
            sc.alive[s] = 1;
            sc.cid[s] = snap.nextCid++;
            sc.x[s] = wrapPos(bx0 + col * R3_D, d.spanXZ);
            sc.y[s] = Math.max(R3_RADIUS, Math.min(d.spanY - R3_RADIUS, ry));
            sc.z[s] = wrapPos(bz0 + row * R3_D, d.spanXZ);
            sc.store[s] = P.birthStore;
            sc.kind[s] = KIND_PLAIN;
            sc.mother[s] = prevSlot;
            sc.root[s] = rootSlot;
            sc.gx[s] = col;
            sc.gy[s] = row;
            sc.gLift[s] = genotype.genes.lift;
            const pWords = [sc.plan0, sc.plan1, sc.plan2, sc.plan3, sc.plan4, sc.plan5, sc.plan6, sc.plan7];
            for (let k = 0; k < 8; k++) pWords[k][s] = (maskedRest[2 * k] | (maskedRest[2 * k + 1] << 16)) | 0;
            sc.mode[s] = PLAN_REST;
            sc.fam[s] = 2;
            sc.since[s] = (snap.step - P.seal - 10) | 0;
            sc.brace0[s] = R3_NONE; sc.brace1[s] = R3_NONE; sc.brace2[s] = R3_NONE; sc.brace3[s] = R3_NONE;
            snap.reservoir -= P.birthStore;
            prevSlot = s;
          }
          bodiesAdded++;
        }
      }
      w.restore(snap);
    }

    let nowSize = 0;
    let modeSig = 0;
    for (let s = 0; s < d.cap; s++) {
      if (!w.cells.alive[s] || w.cells.root[s] !== focalRoot) continue;
      nowSize++;
      modeSig = (Math.imul(modeSig, 131) + Math.imul(w.cells.cid[s], 17) + w.cells.mode[s] + 1) | 0;
    }
    if (step >= 250 && nowSize === prevSize && modeSig === prevModes) quiet++;
    else quiet = 0;
    prevSize = nowSize;
    prevModes = modeSig;
  }

  const finalSnap = w.snapshot();
  validateSnapshotInvariants(finalSnap, w, true);
  const trueReleases = w.releases;
  if (focalRoot < 0 || !finalSnap.cells.alive[focalRoot]) {
    return {
      cells: 0,
      pos: new Float64Array(0),
      kinds: new Uint8Array(0),
      edges: [],
      edgeRests: [],
      releases: trueReleases,
      settled: false,
      thickness3d: 0,
      span3d: 0,
      finalSnap: null,
      focalRoot: -1,
    };
  }
  const unw = unwrapBody3d(finalSnap, focalRoot, d.spanXZ);
  const nCells = unw.slots.length;
  const { rms } = principalAxes3(unw.pos, nCells);
  return {
    cells: nCells,
    pos: unw.pos,
    kinds: unw.kinds,
    edges: unw.edges,
    edgeRests: unw.edgeRests,
    releases: trueReleases,
    settled: quiet >= 450,
    thickness3d: rms[0],
    span3d: rms[2],
    finalSnap,
    focalRoot,
  };
}

function measureTrajectory3d(
  w: Roam3dWorld,
  expectedCids: ReadonlySet<number>,
  burnInSteps: number,
  steps: number,
): {
  netDispTiles: number;
  dyTiles: number;
  flexRms: number;
  flexOscillations: number;
  intact: boolean;
} {
  const d = w.dims;
  // Initialize unwrapped coordinates by BFS along body bonds (mother + braces) so bodies spanning > spanXZ / 2
  // unwrap without seam folding, then track each expected cell `cid` continuously step-by-step.
  const prevRawX = new Map<number, number>();
  const prevRawZ = new Map<number, number>();
  const unwX = new Map<number, number>();
  const unwZ = new Map<number, number>();
  {
    const c = w.cells;
    const initSlots: number[] = [];
    const slotToIdx = new Map<number, number>();
    for (let s = 0; s < d.cap; s++) {
      if (c.alive[s] && expectedCids.has(c.cid[s])) {
        slotToIdx.set(s, initSlots.length);
        initSlots.push(s);
      }
    }
    if (initSlots.length > 0) {
      const adj: number[][] = Array.from({ length: initSlots.length }, () => []);
      const brs = [c.brace0, c.brace1, c.brace2, c.brace3];
      for (let i = 0; i < initSlots.length; i++) {
        const s = initSlots[i];
        const m = c.mother[s];
        if (m >= 0 && slotToIdx.has(m)) {
          const j = slotToIdx.get(m)!;
          adj[i].push(j);
          adj[j].push(i);
        }
        for (const br of brs) {
          const p = br[s];
          if (p >= 0 && slotToIdx.has(p)) {
            const j = slotToIdx.get(p)!;
            adj[i].push(j);
            adj[j].push(i);
          }
        }
      }
      const vis = new Uint8Array(initSlots.length);
      const ux = new Float64Array(initSlots.length);
      const uz = new Float64Array(initSlots.length);
      for (let st = 0; st < initSlots.length; st++) {
        if (vis[st]) continue;
        vis[st] = 1;
        const s0 = initSlots[st];
        ux[st] = st === 0 ? c.x[s0] : ux[0] + wrapDelta(c.x[s0], c.x[initSlots[0]], d.spanXZ);
        uz[st] = st === 0 ? c.z[s0] : uz[0] + wrapDelta(c.z[s0], c.z[initSlots[0]], d.spanXZ);
        const q = [st];
        while (q.length > 0) {
          const u = q.pop()!;
          const su = initSlots[u];
          for (const v of adj[u]) {
            if (vis[v]) continue;
            vis[v] = 1;
            const sv = initSlots[v];
            ux[v] = ux[u] + wrapDelta(c.x[sv], c.x[su], d.spanXZ);
            uz[v] = uz[u] + wrapDelta(c.z[sv], c.z[su], d.spanXZ);
            q.push(v);
          }
        }
      }
      for (let i = 0; i < initSlots.length; i++) {
        const s = initSlots[i];
        const cid = c.cid[s];
        prevRawX.set(cid, c.x[s]);
        prevRawZ.set(cid, c.z[s]);
        unwX.set(cid, ux[i]);
        unwZ.set(cid, uz[i]);
      }
    }
  }

  const readIntactCom = (): { x: number; y: number; z: number; spread: number } | null => {
    const c = w.cells;
    const slots: number[] = [];
    let commonRoot = -2;
    for (let s = 0; s < d.cap; s++) {
      if (!c.alive[s]) continue;
      if (!expectedCids.has(c.cid[s])) return null; // unexpected division
      if (commonRoot === -2) commonRoot = c.root[s];
      else if (c.root[s] !== commonRoot) return null; // body fragmented into multiple roots
      slots.push(s);
    }
    if (slots.length !== expectedCids.size || slots.length === 0) return null; // cell died or lost
    let sx = 0, sy = 0, sz = 0;
    const xs = new Float64Array(slots.length);
    const ys = new Float64Array(slots.length);
    const zs = new Float64Array(slots.length);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const cid = c.cid[s];
      const px = prevRawX.get(cid);
      const pz = prevRawZ.get(cid);
      if (px === undefined || pz === undefined) return null;
      const ux = unwX.get(cid)! + wrapDelta(c.x[s], px, d.spanXZ);
      const uz = unwZ.get(cid)! + wrapDelta(c.z[s], pz, d.spanXZ);
      prevRawX.set(cid, c.x[s]);
      prevRawZ.set(cid, c.z[s]);
      unwX.set(cid, ux);
      unwZ.set(cid, uz);
      xs[i] = ux;
      ys[i] = c.y[s];
      zs[i] = uz;
      sx += ux; sy += ys[i]; sz += uz;
    }
    const cx = sx / slots.length, cy = sy / slots.length, cz = sz / slots.length;
    let r2 = 0;
    for (let i = 0; i < slots.length; i++) {
      const dx = xs[i] - cx, dy = ys[i] - cy, dz = zs[i] - cz;
      r2 += dx * dx + dy * dy + dz * dz;
    }
    return { x: cx, y: cy, z: cz, spread: Math.sqrt(r2 / slots.length) / R3_D };
  };

  for (let b = 0; b < burnInSteps; b++) {
    w.stepOnce();
    if (!readIntactCom()) {
      return { netDispTiles: 0, dyTiles: 0, flexRms: 0, flexOscillations: 0, intact: false };
    }
  }

  const start = readIntactCom();
  if (!start) return { netDispTiles: 0, dyTiles: 0, flexRms: 0, flexOscillations: 0, intact: false };
  let curEnd = start;
  const spreads: number[] = [start.spread];
  for (let t = 0; t < steps; t++) {
    w.stepOnce();
    const cur = readIntactCom();
    if (!cur) {
      return { netDispTiles: 0, dyTiles: 0, flexRms: 0, flexOscillations: 0, intact: false };
    }
    spreads.push(cur.spread);
    curEnd = cur;
  }
  validateSnapshotInvariants(w.snapshot(), w, true);

  const accX = curEnd.x - start.x;
  const accY = curEnd.y - start.y;
  const accZ = curEnd.z - start.z;

  const netDispTiles = Math.sqrt(accX * accX + accY * accY + accZ * accZ) / R3_U;
  const dyTiles = accY / R3_U;
  const meanSpread = spreads.reduce((a, b) => a + b, 0) / spreads.length;
  let varSpread = 0;
  let lastSign = 0;
  let flexOscillations = 0;
  for (const sp of spreads) {
    const dev = sp - meanSpread;
    varSpread += dev * dev;
    if (Math.abs(dev) >= 0.04) {
      const sgn = dev > 0 ? 1 : -1;
      if (lastSign !== 0 && sgn !== lastSign) flexOscillations++;
      lastSign = sgn;
    }
  }
  const flexRms = Math.sqrt(varSpread / spreads.length);
  return { netDispTiles, dyTiles, flexRms, flexOscillations, intact: true };
}

/**
 * Scent-free behavioral assay (100-step passive spring burn-in + 400-step intact-body window) comparing the grown
 * multi-cell body against a 1-cell `speck` with the exact same scalar genes (`chase, drive, turn, lift`).
 */
export function assayBehavior3d(cfg: Roam3dConfig, genotype: Genotype3d, grown: GrownBody3d, assaySteps = 400): BehaviorAssay3d {
  if (!grown.finalSnap || grown.focalRoot < 0 || grown.cells < 2) {
    return {
      netDispTiles: 0, dyTiles: 0, speedGainOverSpeck: 0, liftGainOverSpeck: 0,
      flexRms: 0, flexOscillations: 0, intact: false, activeBehavior: false,
    };
  }
  const isoCfg = makeIsolationConfig(cfg);
  const w = new Roam3dWorld(isoCfg);
  const d = w.dims;
  const P = w.params;
  const snap: Roam3dSnapshot = {
    ...grown.finalSnap,
    step: 0,
    cells: Object.fromEntries(CELL_FIELDS.map((f) => [f, grown.finalSnap!.cells[f].slice()])) as Roam3dSnapshot['cells'],
    fields: {
      floorFood: new Uint32Array(d.floorCount),
      waterFood: new Uint32Array(d.fieldCount),
      scent: new Uint32Array(d.fieldCount),
    },
  };
  // Put all food back in reservoir and give each focal cell steady non-dividing store sufficient to survive burn-in + assay.
  const targetStore = Math.min(2 * P.birthStore - 2, Math.max(P.minStore + 64, P.birthStore + 40));
  const sc = snap.cells;
  const slots: number[] = [];
  const expectedCids = new Set<number>();
  for (let s = 0; s < d.cap; s++) {
    if (sc.alive[s] && sc.root[s] === grown.focalRoot) {
      slots.push(s);
      expectedCids.add(sc.cid[s]);
    } else if (sc.alive[s]) {
      for (const f of CELL_FIELDS) sc[f][s] = 0;
    }
  }
  // Center focal body at tank midpoint so wall repulsion does not confound vertical/horizontal trajectories.
  const x0 = sc.x[slots[0]], z0 = sc.z[slots[0]];
  let cx = 0, cy = 0, cz = 0;
  const relX = new Int32Array(slots.length);
  const relZ = new Int32Array(slots.length);
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    relX[i] = wrapDelta(sc.x[s], x0, d.spanXZ);
    relZ[i] = wrapDelta(sc.z[s], z0, d.spanXZ);
    cx += relX[i];
    cy += sc.y[s];
    cz += relZ[i];
  }
  cx = Math.round(cx / slots.length);
  cy = Math.round(cy / slots.length);
  cz = Math.round(cz / slots.length);
  const midXZ = d.spanXZ >> 1;
  const midY = d.spanY >> 1;

  let held = 0;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    sc.x[s] = wrapPos(midXZ + (relX[i] - cx), d.spanXZ);
    sc.y[s] = Math.max(R3_RADIUS, Math.min(d.spanY - R3_RADIUS, midY + (sc.y[s] - cy)));
    sc.z[s] = wrapPos(midXZ + (relZ[i] - cz), d.spanXZ);
    sc.vx[s] = 0; sc.vy[s] = 0; sc.vz[s] = 0;
    sc.remX[s] = 0; sc.remY[s] = 0; sc.remZ[s] = 0;
    sc.turnYaw[s] = 0; sc.turnPitch[s] = 0;
    sc.gChase[s] = genotype.genes.chase;
    sc.gDrive[s] = genotype.genes.drive;
    sc.gTurn[s] = genotype.genes.turn;
    sc.gLift[s] = genotype.genes.lift;
    sc.since[s] = 0;
    sc.store[s] = targetStore;
    held += targetStore;
  }
  snap.reservoir = P.matter - held;
  w.restore(snap);
  validateSnapshotInvariants(w.snapshot(), w);
  const burnInSteps = 100;
  const bodyTraj = measureTrajectory3d(w, expectedCids, burnInSteps, assaySteps);

  // Matched 1-cell speck control with identical scalar genes and initial yaw/pitch.
  const wSpeck = new Roam3dWorld(isoCfg);
  wSpeck.found([{
    x: midXZ,
    y: midY,
    z: midXZ,
    chase: genotype.genes.chase,
    drive: genotype.genes.drive,
    turn: genotype.genes.turn,
    lift: genotype.genes.lift,
    plan: CLIMB_SPECK_PLAN,
    family: 1,
    store: targetStore,
  }]);
  const spSnap = wSpeck.snapshot();
  spSnap.cells.yaw[0] = sc.yaw[grown.focalRoot];
  spSnap.cells.pitch[0] = sc.pitch[grown.focalRoot];
  spSnap.cells.turnYaw[0] = 0;
  spSnap.cells.turnPitch[0] = 0;
  spSnap.cells.since[0] = 0;
  if (P.kinds) spSnap.cells.kind[0] = genotype.rootKind ?? KIND_PLAIN;
  wSpeck.restore(spSnap);
  const speckTraj = measureTrajectory3d(wSpeck, new Set([spSnap.cells.cid[0]]), burnInSteps, assaySteps);

  const speedGainOverSpeck = bodyTraj.intact && speckTraj.intact ? bodyTraj.netDispTiles - speckTraj.netDispTiles : 0;
  const liftGainOverSpeck = bodyTraj.intact && speckTraj.intact ? bodyTraj.dyTiles - speckTraj.dyTiles : 0;
  const cyclicPropulsion =
    bodyTraj.flexOscillations >= 3 &&
    bodyTraj.flexRms >= 0.08 &&
    (speedGainOverSpeck >= 1.0 || liftGainOverSpeck >= 1.0);
  const activeBehavior =
    bodyTraj.intact &&
    speckTraj.intact &&
    grown.cells >= 4 &&
    (speedGainOverSpeck >= 2.0 || liftGainOverSpeck >= 2.5 || cyclicPropulsion);

  return {
    netDispTiles: Number(bodyTraj.netDispTiles.toFixed(3)),
    dyTiles: Number(bodyTraj.dyTiles.toFixed(3)),
    speedGainOverSpeck: Number(speedGainOverSpeck.toFixed(3)),
    liftGainOverSpeck: Number(liftGainOverSpeck.toFixed(3)),
    flexRms: Number(bodyTraj.flexRms.toFixed(4)),
    flexOscillations: bodyTraj.flexOscillations,
    intact: bodyTraj.intact && speckTraj.intact,
    activeBehavior,
  };
}

// ---------------------------------------------------------------------------------------------------- Gate 3: rare invasion vs sham

function injectPropagulesIntoSnapshot(
  baseSnap: Roam3dSnapshot,
  refWorld: Roam3dWorld,
  selectedRoots: readonly number[],
  genotype: Genotype3d,
): { snap: Roam3dSnapshot; initialShare: number } {
  const cap = refWorld.dims.cap;
  const P = refWorld.params;
  const removeRoots = new Set<number>(selectedRoots);
  const cells = Object.fromEntries(CELL_FIELDS.map((f) => [f, baseSnap.cells[f].slice()])) as Roam3dSnapshot['cells'];
  const fields = {
    floorFood: baseSnap.fields.floorFood.slice(),
    waterFood: baseSnap.fields.waterFood.slice(),
    scent: baseSnap.fields.scent.slice(),
  };

  // Record root positions & cids of the chosen resident bodies BEFORE zeroing them.
  const placements = selectedRoots.map((r) => ({
    slot: r,
    x: cells.x[r],
    y: cells.y[r],
    z: cells.z[r],
  }));

  let reservoir = baseSnap.reservoir;
  let survivingResidentCells = 0;
  for (let s = 0; s < cap; s++) {
    if (!cells.alive[s]) continue;
    if (removeRoots.has(cells.root[s])) {
      reservoir += cells.store[s];
      for (const f of CELL_FIELDS) cells[f][s] = 0;
    } else {
      cells.fam[s] = 1;
      survivingResidentCells++;
    }
  }

  let nextCid = baseSnap.nextCid;
  const propStore = Math.min(2 * P.birthStore - 1, Math.floor(reservoir / Math.max(1, placements.length)));
  let placed = 0;
  const maskedPlan = genotype.rawPlan.map((e) => maskPlanEntry(e, refWorld.cfg));
  for (const pl of placements) {
    if (propStore < P.minStore || reservoir < propStore) break;
    const s = pl.slot;
    const cid = nextCid++;
    const h = roamHash(P.seed, baseSnap.step, cid, R3_CH.HEAD);
    cells.alive[s] = 1;
    cells.cid[s] = cid;
    cells.x[s] = pl.x;
    cells.y[s] = pl.y;
    cells.z[s] = pl.z;
    cells.store[s] = propStore;
    cells.kind[s] = P.kinds ? (genotype.rootKind ?? KIND_PLAIN) : KIND_PLAIN;
    cells.mother[s] = R3_NONE;
    cells.root[s] = s;
    cells.yaw[s] = h & 1023;
    cells.pitch[s] = 0;
    cells.orient[s] = (h >>> 10) & 3;
    cells.gChase[s] = genotype.genes.chase;
    cells.gDrive[s] = genotype.genes.drive;
    cells.gTurn[s] = genotype.genes.turn;
    cells.gLift[s] = genotype.genes.lift;
    const pWords = [cells.plan0, cells.plan1, cells.plan2, cells.plan3, cells.plan4, cells.plan5, cells.plan6, cells.plan7];
    for (let k = 0; k < 8; k++) pWords[k][s] = (maskedPlan[2 * k] | (maskedPlan[2 * k + 1] << 16)) | 0;
    // Assign each initial propagule its own distinct physically-inert clade ID `fam = 2 + placed` (`>= 2`) while
    // residents have `fam = 1`. Every fragment of initial propagule `i` shares `fam === 2 + i`, so founder fragmentation
    // NEVER increases `distinctFounderFams`!
    cells.fam[s] = 2 + placed;
    cells.since[s] = baseSnap.step | 0;
    cells.brace0[s] = R3_NONE; cells.brace1[s] = R3_NONE; cells.brace2[s] = R3_NONE; cells.brace3[s] = R3_NONE;
    reservoir -= propStore;
    placed++;
  }

  const snap: Roam3dSnapshot = {
    size: refWorld.dims.size,
    height: refWorld.dims.height,
    cap,
    paramsKey: refWorld.paramsKey,
    step: baseSnap.step,
    nextCid,
    reservoir,
    cells,
    fields,
  };
  if (refWorld.dims.fieldTiles !== 2) snap.fieldTiles = refWorld.dims.fieldTiles;
  validateSnapshotInvariants(snap, refWorld);
  const totalCells = survivingResidentCells + placed;
  return { snap, initialShare: totalCells > 0 ? placed / totalCells : 0 };
}

function fam2Stats(snap: Roam3dSnapshot, initStep = 0): {
  share: number;
  cells: number;
  bodies: number;
  founderRoots: number;
  distinctFounderFams: number;
  releasedBodies: number;
  distinctReleaseSteps: number;
  totalCells: number;
  totalBodies: number;
  otherShare: number;
} {
  let total = 0, totalBodies = 0, fam2 = 0, fam2Bodies = 0, founderRoots = 0, releasedBodies = 0;
  const founderFams = new Set<number>();
  const relSteps = new Set<number>();
  const c = snap.cells;
  for (let s = 0; s < snap.cap; s++) {
    if (!c.alive[s]) continue;
    total++;
    if (c.root[s] === s) totalBodies++;
    if (c.fam[s] >= 2) {
      fam2++;
      if (c.root[s] === s) {
        fam2Bodies++;
        if (c.since[s] > initStep) {
          releasedBodies++;
          relSteps.add(c.since[s]);
        } else {
          founderRoots++;
          founderFams.add(c.fam[s]);
        }
      }
    }
  }
  const share = total > 0 ? fam2 / total : 0;
  return {
    share,
    cells: fam2,
    bodies: fam2Bodies,
    founderRoots,
    distinctFounderFams: founderFams.size,
    releasedBodies,
    distinctReleaseSteps: relSteps.size,
    totalCells: total,
    totalBodies,
    otherShare: total > 0 ? (total - fam2) / total : 0,
  };
}

/**
 * Gate 3: Rare-invasion contest of `invader` (`fam = 2`) against an equilibrated mutation-off population of
 * `resident` (`fam = 1`), paired draw-for-draw against an exact own-kind sham (`resident` placed in `fam = 2`
 * at the exact same slots, cids, positions, and initial share `s_0 <= 8.0%`).
 * Requires BOTH cell-share invasion AND >= `minBodyMult` multiplication of distinct invader bodies so sterile
 * growth without reproduction can never pass.
 */
export async function runRareInvasion3d(
  baseCfg: Roam3dConfig,
  resident: Genotype3d,
  invader: Genotype3d,
  opts: {
    seed: number;
    preferGpu: boolean;
    draws?: number;
    eqSteps?: number;
    invSteps?: number;
    founders?: number;
    minDiff?: number;
    minRatio?: number;
    minBodyMult?: number;
  },
): Promise<InvasionResult3d> {
  const draws = opts.draws ?? 5;
  const eqSteps = opts.eqSteps ?? 3000;
  const invSteps = opts.invSteps ?? 10000;
  const minDiff = opts.minDiff ?? 0.10;
  const minRatio = opts.minRatio ?? 2.0;
  const minBodyMult = opts.minBodyMult ?? 1.5;

  const mutOffCfg: Roam3dConfig = {
    ...baseCfg,
    seed: ((opts.seed * 2654435761) ^ 0x51f2a9c3) >>> 0,
    mut: 0,
    planMut: 0,
  };
  roam3dParams(mutOffCfg);

  const eqWorld = foundUniform3d(mutOffCfg, {
    founders: opts.founders,
    plan: resident.rawPlan,
    genes: resident.genes,
    rootKind: resident.rootKind,
    singleFamily: 1,
  });
  const eqStepper = await createStepper3d(eqWorld, opts.preferGpu);
  let eqSnap: Roam3dSnapshot;
  try {
    await eqStepper.step(eqSteps);
    eqSnap = await eqStepper.readSnapshot();
  } finally {
    eqStepper.destroy();
  }

  // Group live resident cells into connected bodies by `root` and record exact body sizes.
  const roots: number[] = [];
  const bodySize = new Map<number, number>();
  let liveN = 0;
  for (let s = 0; s < eqSnap.cap; s++) {
    if (!eqSnap.cells.alive[s]) continue;
    liveN++;
    const r = eqSnap.cells.root[s];
    bodySize.set(r, (bodySize.get(r) ?? 0) + 1);
    if (r === s) roots.push(s);
  }
  if (liveN < 40 || roots.length < 16) {
    return {
      pass: false,
      validContest: false,
      draws,
      wins: 0,
      jointWins: 0,
      medianInitialShare: 0,
      medianInvaderShare: 0,
      medianShamShare: 0,
      medianDiff: 0,
      medianGrowthRatio: 0,
      medianBodyMultiplication: 0,
      invaderShares: [],
      shamShares: [],
      reason: `resident population too small after equilibration (cells=${liveN}, bodies=${roots.length})`,
    };
  }

  const targetMaxBodies = Math.max(3, Math.round(0.05 * roots.length));
  const RARITY_CEIL = 0.08;
  // A plan with zero reachable release modes can NEVER reproduce new independent organisms (any extra bodies are
  // wear fragments of the initial propagules), so record 0 reproductive body multiplication when unreleasable.
  const canRelease = hasReachableRelease(invader.rawPlan, baseCfg);

  const initShares: number[] = [];
  const invShares: number[] = [];
  const shamShares: number[] = [];
  const diffs: number[] = [];
  const ratios: number[] = [];
  const bodyMults: number[] = [];
  let wins = 0;
  let jointWins = 0;
  let allDrawsViable = true;
  let collapseReason: string | undefined;

  for (let dIdx = 0; dIdx < draws; dIdx++) {
    const drawCfg: Roam3dConfig = {
      ...mutOffCfg,
      seed: ((mutOffCfg.seed + Math.imul(dIdx + 1, 0x9e3779b1)) >>> 0),
    };
    const refW = new Roam3dWorld(drawCfg);
    const rekeyedBase: Roam3dSnapshot = { ...eqSnap, paramsKey: roam3dParamsKey(refW.params) };

    const rankedRoots = [...roots].sort((a, b) => {
      const ha = roamHash(drawCfg.seed, dIdx + 1, eqSnap.cells.cid[a], 901);
      const hb = roamHash(drawCfg.seed, dIdx + 1, eqSnap.cells.cid[b], 901);
      return ha - hb || eqSnap.cells.cid[a] - eqSnap.cells.cid[b];
    });

    // Greedily pick propagule bodies while strictly enforcing resulting initialShare <= RARITY_CEIL (8.0%).
    const selected: number[] = [];
    let removedCells = 0;
    for (const r of rankedRoots) {
      if (selected.length >= targetMaxBodies) break;
      const bSz = bodySize.get(r) ?? 1;
      const nextPlaced = selected.length + 1;
      const nextTotal = liveN - (removedCells + bSz) + nextPlaced;
      if (nextTotal <= nextPlaced) continue;
      if (nextPlaced / nextTotal > RARITY_CEIL) continue;
      selected.push(r);
      removedCells += bSz;
    }
    if (selected.length < 3) {
      return {
        pass: false,
        validContest: false,
        draws,
        wins: 0,
        jointWins: 0,
        medianInitialShare: 0,
        medianInvaderShare: 0,
        medianShamShare: 0,
        medianDiff: 0,
        medianGrowthRatio: 0,
        medianBodyMultiplication: 0,
        invaderShares: [],
        shamShares: [],
        reason: `could not form rare <=8% cohort of >=3 propagules (liveN=${liveN}, bodies=${roots.length}, got=${selected.length})`,
      };
    }

    const treatInit = injectPropagulesIntoSnapshot(rekeyedBase, refW, selected, invader);
    const shamInit = injectPropagulesIntoSnapshot(rekeyedBase, refW, selected, resident);
    if (treatInit.initialShare > 0.085) {
      throw new Error(`softroam3d-climb: rarity invariant violated (${treatInit.initialShare})`);
    }
    const initStep = treatInit.snap.step;
    const minEndpointCells = Math.min(60, Math.max(16, Math.floor(0.15 * liveN)));

    const treatW = new Roam3dWorld(drawCfg);
    treatW.restore(treatInit.snap);
    const shamW = new Roam3dWorld(drawCfg);
    shamW.restore(shamInit.snap);

    const treatStepper = await createStepper3d(treatW, opts.preferGpu);
    let treatEnd = fam2Stats(treatInit.snap, initStep);
    try {
      await treatStepper.step(invSteps);
      treatEnd = fam2Stats(await treatStepper.readSnapshot(), initStep);
    } finally {
      treatStepper.destroy();
    }

    const shamStepper = await createStepper3d(shamW, opts.preferGpu);
    let shamEnd = fam2Stats(shamInit.snap, initStep);
    try {
      await shamStepper.step(invSteps);
      shamEnd = fam2Stats(await shamStepper.readSnapshot(), initStep);
    } finally {
      shamStepper.destroy();
    }

    if (
      treatEnd.totalCells < minEndpointCells ||
      shamEnd.totalCells < minEndpointCells ||
      treatEnd.totalBodies < 6 ||
      shamEnd.totalBodies < 6
    ) {
      allDrawsViable = false;
      collapseReason ??= `endpoint community collapsed on draw ${dIdx} (treatCells=${treatEnd.totalCells}, shamCells=${shamEnd.totalCells}, min=${minEndpointCells})`;
    }

    const s0 = Math.max(1e-6, treatInit.initialShare);
    const diff = treatEnd.share - shamEnd.share;
    const ratio = treatEnd.share / s0;
    const minReqReleases = Math.max(2, Math.ceil(0.5 * selected.length));
    // Bound both the release gate AND the numerator strictly by `distinctReleaseSteps` (since every fragment of a
    // released body shares its founder's single `since` step, fragmentation can NEVER add to `distinctReleaseSteps`).
    const verifiedNewReleases = Math.min(treatEnd.releasedBodies, treatEnd.distinctReleaseSteps);
    // `distinctFounderFams` counts surviving distinct initial propagules (1 when 1 founder shatters into 4 fragments!),
    // and `verifiedNewReleases` counts distinct `release` birth steps, so fragmentation is 100% excluded.
    const nonFragBodies = Math.min(selected.length, treatEnd.distinctFounderFams) + verifiedNewReleases;
    const bodyMult =
      canRelease && verifiedNewReleases >= minReqReleases
        ? nonFragBodies / selected.length
        : 0;
    initShares.push(s0);
    invShares.push(Number(treatEnd.share.toFixed(4)));
    shamShares.push(Number(shamEnd.share.toFixed(4)));
    diffs.push(diff);
    ratios.push(ratio);
    bodyMults.push(bodyMult);
    if (treatEnd.share > shamEnd.share && bodyMult >= 1.0) wins++;
    if (
      diff >= minDiff &&
      ratio >= minRatio &&
      bodyMult >= minBodyMult &&
      treatEnd.share > shamEnd.share
    ) {
      jointWins++;
    }
  }

  const medianInitialShare = Number(median(initShares).toFixed(4));
  const medianInvaderShare = Number(median(invShares).toFixed(4));
  const medianShamShare = Number(median(shamShares).toFixed(4));
  const medianDiff = Number(median(diffs).toFixed(4));
  const medianGrowthRatio = Number(median(ratios).toFixed(3));
  const medianBodyMultiplication = Number(median(bodyMults).toFixed(3));
  const majority = Math.floor(draws / 2) + 1;
  const pass =
    allDrawsViable &&
    canRelease &&
    wins >= majority &&
    jointWins >= majority &&
    medianDiff >= minDiff &&
    medianGrowthRatio >= minRatio &&
    medianBodyMultiplication >= minBodyMult;

  return {
    pass,
    validContest: allDrawsViable,
    draws,
    wins,
    jointWins,
    medianInitialShare,
    medianInvaderShare,
    medianShamShare,
    medianDiff,
    medianGrowthRatio,
    medianBodyMultiplication,
    invaderShares: invShares,
    shamShares: shamShares,
    reason: pass
      ? undefined
      : collapseReason ?? `medianDiff=${medianDiff} (>=${minDiff}), ratio=${medianGrowthRatio} (>=${minRatio}), bodyMult=${medianBodyMultiplication} (>=${minBodyMult}), jointWins=${jointWins}/${draws}`,
  };
}

// ---------------------------------------------------------------------------------------------------- mutual coexistence thinning (in-place on mixed community)

function buildMixedThinningPair(
  eqSnap: Roam3dSnapshot,
  refWorld: Roam3dWorld,
  focalFam: 1 | 2,
  drawSeed: number,
  drawIdx: number,
): {
  cutSnap: Roam3dSnapshot;
  shamSnap: Roam3dSnapshot;
  cutInitialShare: number;
  shamInitialShare: number;
  cutInitialTotalCells: number;
  shamInitialTotalCells: number;
  keptBodies: number;
} | null {
  const cap = refWorld.dims.cap;
  const c = eqSnap.cells;
  const focalRoots: number[] = [];
  const otherRoots: number[] = [];
  const bodySize = new Map<number, number>();
  let totalLive = 0;
  for (let s = 0; s < cap; s++) {
    if (!c.alive[s]) continue;
    totalLive++;
    const r = c.root[s];
    bodySize.set(r, (bodySize.get(r) ?? 0) + 1);
    if (r === s) {
      if (c.fam[s] === focalFam) focalRoots.push(s);
      else otherRoots.push(s);
    }
  }
  if (focalRoots.length < 4 || otherRoots.length < 6) return null;
  let otherCells = 0;
  for (const r of otherRoots) otherCells += bodySize.get(r) ?? 0;

  const rankedFocal = [...focalRoots].sort((a, b) => {
    const ha = roamHash(drawSeed, drawIdx + 1, c.cid[a], 911);
    const hb = roamHash(drawSeed, drawIdx + 1, c.cid[b], 911);
    return ha - hb || c.cid[a] - c.cid[b];
  });

  // Keep >= 3 existing bodies of focalFam while strictly keeping its thinned share <= 8% of the post-cut mixed community.
  const keptSet = new Set<number>();
  let keptCells = 0;
  const maxKeepBodies = Math.max(3, Math.min(6, Math.floor(focalRoots.length / 2)));
  for (const r of rankedFocal) {
    if (keptSet.size >= maxKeepBodies) break;
    const sz = bodySize.get(r) ?? 1;
    if ((keptCells + sz) / (otherCells + keptCells + sz) > 0.08) continue;
    keptSet.add(r);
    keptCells += sz;
  }
  if (keptSet.size < 3 || keptCells === 0) return null;
  const keptFamMap = new Map<number, number>();
  {
    let kIdx = 0;
    for (const r of keptSet) keptFamMap.set(r, 2 + kIdx++);
  }

  // 1. Cut snapshot: remove all non-kept focalFam bodies into reservoir; mark each kept body with its own distinct
  // `fam = 2 + kIdx` (`>= 2`) so founder fragmentation never inflates `distinctFounderFams`, and all others as `fam = 1`.
  const cutCells = Object.fromEntries(CELL_FIELDS.map((f) => [f, c[f].slice()])) as Roam3dSnapshot['cells'];
  let cutReservoir = eqSnap.reservoir;
  let removedMatter = 0;
  let removedCells = 0;
  for (let s = 0; s < cap; s++) {
    if (!cutCells.alive[s]) continue;
    const r = cutCells.root[s];
    if (c.fam[r] === focalFam && !keptSet.has(r)) {
      cutReservoir += cutCells.store[s];
      removedMatter += cutCells.store[s];
      removedCells++;
      for (const f of CELL_FIELDS) cutCells[f][s] = 0;
    } else {
      cutCells.fam[s] = keptFamMap.get(r) ?? 1;
    }
  }
  const cutSnap: Roam3dSnapshot = {
    size: refWorld.dims.size,
    height: refWorld.dims.height,
    cap,
    paramsKey: refWorld.paramsKey,
    step: eqSnap.step,
    nextCid: eqSnap.nextCid,
    reservoir: cutReservoir,
    cells: cutCells,
    fields: {
      floorFood: eqSnap.fields.floorFood.slice(),
      waterFood: eqSnap.fields.waterFood.slice(),
      scent: eqSnap.fields.scent.slice(),
    },
  };
  if (refWorld.dims.fieldTiles !== 2) cutSnap.fieldTiles = refWorld.dims.fieldTiles;
  validateSnapshotInvariants(cutSnap, refWorld);

  // 2. Matched-cell-count AND matched-matter sham on eqSnap: mark the EXACT SAME keptSet bodies as fam=2, and remove
  // non-kept bodies across BOTH guilds to match BOTH removedCells (so initial fam=2 share denominator matches!) AND removedMatter.
  const bodyStore = new Map<number, number>();
  for (let s = 0; s < cap; s++) {
    if (c.alive[s]) bodyStore.set(c.root[s], (bodyStore.get(c.root[s]) ?? 0) + c.store[s]);
  }
  const targetMeanStore = removedMatter / Math.max(1, removedCells);
  const nonKeptAll = [...focalRoots.filter((r) => !keptSet.has(r)), ...otherRoots].sort((a, b) => {
    const ra = (bodyStore.get(a) ?? 0) / Math.max(1, bodySize.get(a) ?? 1);
    const rb = (bodyStore.get(b) ?? 0) / Math.max(1, bodySize.get(b) ?? 1);
    const da = Math.floor(Math.abs(ra - targetMeanStore) / 24);
    const db = Math.floor(Math.abs(rb - targetMeanStore) / 24);
    if (da !== db) return da - db;
    const ha = roamHash(drawSeed, drawIdx + 1, c.cid[a], 919);
    const hb = roamHash(drawSeed, drawIdx + 1, c.cid[b], 919);
    return ha - hb || c.cid[a] - c.cid[b];
  });
  const shamRemove = new Set<number>();
  let shamMatter = 0;
  let shamRemovedCells = 0;
  const maxRemovable = Math.max(0, nonKeptAll.length - 6);
  const cellTol = Math.max(2, Math.round(0.05 * removedCells));
  for (const r of nonKeptAll) {
    if (shamRemovedCells >= removedCells) break;
    if (shamRemove.size >= maxRemovable) break;
    const bSz = bodySize.get(r) ?? 1;
    if (shamRemovedCells + bSz > removedCells + cellTol && shamRemovedCells >= removedCells - cellTol) continue;
    shamRemove.add(r);
    shamRemovedCells += bSz;
    shamMatter += bodyStore.get(r) ?? 0;
  }
  const matterTol = Math.max(2 * refWorld.params.birthStore, Math.round(0.18 * removedMatter));
  if (Math.abs(shamRemovedCells - removedCells) > cellTol || Math.abs(shamMatter - removedMatter) > matterTol) {
    return null;
  }
  const shamCells = Object.fromEntries(CELL_FIELDS.map((f) => [f, c[f].slice()])) as Roam3dSnapshot['cells'];
  let shamReservoir = eqSnap.reservoir;
  for (let s = 0; s < cap; s++) {
    if (!shamCells.alive[s]) continue;
    const r = shamCells.root[s];
    if (shamRemove.has(r)) {
      shamReservoir += shamCells.store[s];
      for (const f of CELL_FIELDS) shamCells[f][s] = 0;
    } else {
      shamCells.fam[s] = keptFamMap.get(r) ?? 1;
    }
  }
  const shamSnap: Roam3dSnapshot = {
    size: refWorld.dims.size,
    height: refWorld.dims.height,
    cap,
    paramsKey: refWorld.paramsKey,
    step: eqSnap.step,
    nextCid: eqSnap.nextCid,
    reservoir: shamReservoir,
    cells: shamCells,
    fields: {
      floorFood: eqSnap.fields.floorFood.slice(),
      waterFood: eqSnap.fields.waterFood.slice(),
      scent: eqSnap.fields.scent.slice(),
    },
  };
  if (refWorld.dims.fieldTiles !== 2) shamSnap.fieldTiles = refWorld.dims.fieldTiles;
  validateSnapshotInvariants(shamSnap, refWorld);

  const cutInitialTotalCells = totalLive - removedCells;
  const shamInitialTotalCells = totalLive - shamRemovedCells;
  const cutInitialShare = keptCells / Math.max(1, cutInitialTotalCells);
  const shamInitialShare = keptCells / Math.max(1, shamInitialTotalCells);
  if (Math.abs(cutInitialShare - shamInitialShare) > 0.01) return null;
  return {
    cutSnap,
    shamSnap,
    cutInitialShare,
    shamInitialShare,
    cutInitialTotalCells,
    shamInitialTotalCells,
    keptBodies: keptSet.size,
  };
}

async function runInPlaceThinning3d(
  mutOffCfg: Roam3dConfig,
  eqSnap: Roam3dSnapshot,
  focalFam: 1 | 2,
  eqFocalShare: number,
  opts: { seed: number; preferGpu: boolean; quick: boolean },
): Promise<InvasionResult3d> {
  const draws = 3;
  const invSteps = opts.quick ? 4000 : 8000;
  const initShares: number[] = [];
  const cutShares: number[] = [];
  const shamShares: number[] = [];
  const diffs: number[] = [];
  const ratios: number[] = [];
  const bodyMults: number[] = [];
  let wins = 0;
  let jointWins = 0;
  let otherAliveDraws = 0;

  for (let dIdx = 0; dIdx < draws; dIdx++) {
    const drawCfg: Roam3dConfig = {
      ...mutOffCfg,
      seed: ((mutOffCfg.seed + Math.imul(dIdx + 1 + focalFam * 17, 0x9e3779b1)) >>> 0),
    };
    const refW = new Roam3dWorld(drawCfg);
    const pair = buildMixedThinningPair(eqSnap, refW, focalFam, drawCfg.seed, dIdx);
    if (!pair) {
      return {
        pass: false,
        validContest: false,
        draws,
        wins: 0,
        jointWins: 0,
        medianInitialShare: 0,
        medianInvaderShare: 0,
        medianShamShare: 0,
        medianDiff: 0,
        medianGrowthRatio: 0,
        medianBodyMultiplication: 0,
        invaderShares: [],
        shamShares: [],
        reason: `mixed equilibrium had too few bodies or unmatched matter for guild ${focalFam}`,
      };
    }
    const initStep = pair.cutSnap.step;
    const minCutCells = Math.max(40, Math.floor(0.5 * pair.cutInitialTotalCells));
    const minShamCells = Math.max(40, Math.floor(0.5 * pair.shamInitialTotalCells));

    const cutW = new Roam3dWorld(drawCfg);
    cutW.restore(pair.cutSnap);
    const shamW = new Roam3dWorld(drawCfg);
    shamW.restore(pair.shamSnap);

    const cutStepper = await createStepper3d(cutW, opts.preferGpu);
    let cutEnd = fam2Stats(pair.cutSnap, initStep);
    try {
      await cutStepper.step(invSteps);
      cutEnd = fam2Stats(await cutStepper.readSnapshot(), initStep);
    } finally {
      cutStepper.destroy();
    }

    const shamStepper = await createStepper3d(shamW, opts.preferGpu);
    let shamEnd = fam2Stats(pair.shamSnap, initStep);
    try {
      await shamStepper.step(invSteps);
      shamEnd = fam2Stats(await shamStepper.readSnapshot(), initStep);
    } finally {
      shamStepper.destroy();
    }

    if (
      cutEnd.totalCells < minCutCells ||
      shamEnd.totalCells < minShamCells ||
      cutEnd.totalBodies < 8 ||
      shamEnd.totalBodies < 8
    ) {
      return {
        pass: false,
        validContest: false,
        draws,
        wins: 0,
        jointWins: 0,
        medianInitialShare: 0,
        medianInvaderShare: 0,
        medianShamShare: 0,
        medianDiff: 0,
        medianGrowthRatio: 0,
        medianBodyMultiplication: 0,
        invaderShares: [],
        shamShares: [],
        reason: `mixed community collapsed during thinning draw ${dIdx} (cutCells=${cutEnd.totalCells}, shamCells=${shamEnd.totalCells})`,
      };
    }

    const s0 = Math.max(1e-6, pair.cutInitialShare);
    const shamS0 = Math.max(1e-6, pair.shamInitialShare);
    const diff = (cutEnd.share - s0) - (shamEnd.share - shamS0);
    const ratio = cutEnd.share / s0;
    const minReqReleases = Math.max(2, Math.ceil(0.5 * pair.keptBodies));
    const verifiedReleases = Math.min(cutEnd.releasedBodies, cutEnd.distinctReleaseSteps);
    const nonFragBodies = Math.min(pair.keptBodies, cutEnd.distinctFounderFams) + verifiedReleases;
    const bodyMult = verifiedReleases >= minReqReleases ? nonFragBodies / pair.keptBodies : 0;
    initShares.push(s0);
    cutShares.push(Number(cutEnd.share.toFixed(4)));
    shamShares.push(Number(shamEnd.share.toFixed(4)));
    diffs.push(diff);
    ratios.push(ratio);
    bodyMults.push(bodyMult);
    if (diff > 0 && bodyMult >= 1.0) wins++;
    if (diff >= 0.05 && ratio >= 1.8 && bodyMult >= 1.5 && cutEnd.share >= 0.5 * eqFocalShare && cutEnd.otherShare >= 0.10) {
      jointWins++;
    }
    if (cutEnd.otherShare >= 0.10) otherAliveDraws++;
  }

  const medianInitialShare = Number(median(initShares).toFixed(4));
  const medianInvaderShare = Number(median(cutShares).toFixed(4));
  const medianShamShare = Number(median(shamShares).toFixed(4));
  const medianDiff = Number(median(diffs).toFixed(4));
  const medianGrowthRatio = Number(median(ratios).toFixed(3));
  const medianBodyMultiplication = Number(median(bodyMults).toFixed(3));
  const pass =
    wins >= 2 &&
    jointWins >= 2 &&
    otherAliveDraws >= 2 &&
    medianInvaderShare >= 0.5 * eqFocalShare &&
    medianDiff >= 0.05 &&
    medianGrowthRatio >= 1.8 &&
    medianBodyMultiplication >= 1.5;

  return {
    pass,
    validContest: true,
    draws,
    wins,
    jointWins,
    medianInitialShare,
    medianInvaderShare,
    medianShamShare,
    medianDiff,
    medianGrowthRatio,
    medianBodyMultiplication,
    invaderShares: cutShares,
    shamShares,
    reason: pass ? undefined : `cutShare=${medianInvaderShare} (eq=${eqFocalShare.toFixed(3)}), diff=${medianDiff}, ratio=${medianGrowthRatio}, bodyMult=${medianBodyMultiplication}`,
  };
}

export async function runMutualCoexistence3d(
  baseCfg: Roam3dConfig,
  guildA: Genotype3d,
  guildB: Genotype3d,
  opts: { seed: number; preferGpu: boolean; quick: boolean },
): Promise<CoexistenceResult3d> {
  const mutOffCfg: Roam3dConfig = {
    ...baseCfg,
    seed: ((opts.seed * 0x85ebca6b) ^ 0xc2b2ae35) >>> 0,
    mut: 0,
    planMut: 0,
  };
  const w = new Roam3dWorld(mutOffCfg);
  const d = w.dims;
  const n = Math.min(d.cap, Math.round((160 * d.floorCount) / (128 * 128)));
  const gap = Math.min(Math.floor((0.5 * d.spanXZ) / Math.sqrt(n)), R3_GAP_MAX);
  const pos: number[] = [];
  const founders: Roam3dFounder[] = [];
  const ySpan = Math.max(1, d.spanY - 2 * R3_RADIUS + 1);
  for (let tries = 0; founders.length < n && tries < 40 * n; tries++) {
    const x = umod(roamHash(mutOffCfg.seed, 0, tries, R3_CH.FOUND + 3), d.spanXZ);
    const z = umod(roamHash(mutOffCfg.seed, 0, tries, R3_CH.FOUND + 4), d.spanXZ);
    let ok = true;
    for (let k = 0; k < pos.length && ok; k += 2) {
      if (!r3Spaced(wrapDelta(x, pos[k], d.spanXZ), wrapDelta(z, pos[k + 1], d.spanXZ), gap)) ok = false;
    }
    if (!ok) continue;
    const j = founders.length;
    const y = R3_RADIUS + umod(roamHash(mutOffCfg.seed, 0, j, R3_CH.FOUND + 5), ySpan);
    const g = (j & 1) === 0 ? guildA : guildB;
    founders.push({
      x, y, z,
      chase: g.genes.chase, drive: g.genes.drive, turn: g.genes.turn, lift: g.genes.lift,
      plan: g.rawPlan,
      family: (j & 1) === 0 ? 1 : 2,
    });
    pos.push(x, z);
  }
  w.found(founders);
  if (w.params.kinds && ((guildA.rootKind ?? KIND_PLAIN) !== KIND_PLAIN || (guildB.rootKind ?? KIND_PLAIN) !== KIND_PLAIN)) {
    const snap0 = w.snapshot();
    for (let s = 0; s < d.cap; s++) {
      if (!snap0.cells.alive[s]) continue;
      snap0.cells.kind[s] = snap0.cells.fam[s] === 1 ? (guildA.rootKind ?? KIND_PLAIN) : (guildB.rootKind ?? KIND_PLAIN);
    }
    w.restore(snap0);
  }
  const eqStepper = await createStepper3d(w, opts.preferGpu);
  let eqSnap: Roam3dSnapshot;
  try {
    await eqStepper.step(opts.quick ? 4000 : 12000);
    eqSnap = await eqStepper.readSnapshot();
  } finally {
    eqStepper.destroy();
  }
  const stEq = fam2Stats(eqSnap);
  const shareB = stEq.share;
  const shareA = 1 - shareB;
  if (stEq.totalCells < 40 || shareA < 0.15 || shareB < 0.15) {
    return {
      tested: true,
      pass: false,
      guildAKey: guildA.key,
      guildBKey: guildB.key,
      eqShareA: Number(shareA.toFixed(4)),
      eqShareB: Number(shareB.toFixed(4)),
    };
  }
  const cutA = await runInPlaceThinning3d(mutOffCfg, eqSnap, 1, shareA, opts);
  const cutB = await runInPlaceThinning3d(mutOffCfg, eqSnap, 2, shareB, opts);
  return {
    tested: true,
    pass: cutA.pass && cutB.pass,
    guildAKey: guildA.key,
    guildBKey: guildB.key,
    eqShareA: Number(shareA.toFixed(4)),
    eqShareB: Number(shareB.toFixed(4)),
    cutA,
    cutB,
  };
}

// ---------------------------------------------------------------------------------------------------- full per-seed climb evaluation

interface PlanTrack {
  key: string;
  canonPlan: number[];
  firstStep: number;
  riseStep: number; // -1 until root-attributed cell share >= 0.05
  epochStartStep: number;
  epochRiseStep: number; // -1 until share >= 0.05 within current contiguous epoch
  epochFirstGeno: Genotype3d;
  lastPresentStep: number;
  sharesByCensus: Map<number, number>;
  bodiesByCensus: Map<number, number>;
  modalByCensus: Map<number, Genotype3d>;
  modalBodiesByCensus: Map<number, number>;
  firstGeno: Genotype3d;
  clades: Set<number>;
  peakSecondHalfShare: number;
  peakSecondHalfModalBodies: number;
  peakEpochStartStep: number;
  peakEpochRiseStep: number;
  peakEpochFirstGeno: Genotype3d;
  modalAtPeak: Genotype3d;
  modalAtPeakGenoEpochStartStep: number;
  modalAtPeakGenoRiseStep: number;
}

export async function evaluateSeedClimb3d(
  setting: ClimbSetting,
  seed: number,
  opts?: {
    preferGpu?: boolean;
    quick?: boolean;
    sourceHash?: string;
    settingHash?: string;
    onFrameSnapshot?: (step: number, snap: Roam3dSnapshot, cfg: Roam3dConfig) => Promise<void>;
    frameSteps?: ReadonlySet<number>;
  },
): Promise<SeedClimbResult3d> {
  const t0 = performance.now();
  const quick = opts?.quick === true;
  const preferGpu = opts?.preferGpu !== false;
  const sourceHash = opts?.sourceHash ?? computeSourceHash();
  const settingHash =
    opts?.settingHash ?? computeSettingHash(canonicalSettingJson(setting), quick, !preferGpu);
  const cfg = buildClimbConfig(setting, seed);
  const totalSteps = setting.steps ?? (quick ? 16000 : 36000);
  const cadence = setting.cadence ?? 250;

  const founderCanon = canonicalizePlan(CLIMB_SPECK_PLAN, cfg);
  const founderKey = planKey(founderCanon);
  const founderGenotype: Genotype3d = {
    plan: founderCanon,
    key: founderKey,
    rawPlan: [...CLIMB_SPECK_PLAN],
    genes: { ...CLIMB_BASE_GENES },
  };
  const founderGrown = growAlone3d(cfg, founderGenotype);

  const world = foundUniform3d(cfg, { founders: setting.founders });
  const stepper = await createStepper3d(world, preferGpu);
  const tracks = new Map<string, PlanTrack>();
  const allSeenGenotypes = new Map<
    string,
    {
      geno: Genotype3d;
      firstStep: number;
      lastSeenStep: number;
      epochStartStep: number;
      epochRiseStep: number;
      peakShare: number;
      peakEpochStartStep: number;
      peakEpochRiseStep: number;
    }
  >();
  const censusSteps: number[] = [];

  let finalSnap: Roam3dSnapshot;
  try {
    const observe = async (): Promise<Roam3dSnapshot> => {
      const snap = await stepper.readSnapshot();
      const step = snap.step;
      const prevCensusStep = censusSteps.length > 0 ? censusSteps[censusSteps.length - 1] : -1;
      censusSteps.push(step);
      if (opts?.onFrameSnapshot && opts.frameSteps?.has(step)) {
        await opts.onFrameSnapshot(step, snap, cfg);
      }
      const c = snap.cells;
      let live = 0;
      // Group cells strictly by their live connected-body root `r = c.root[s]` so every tracked genotype
      // is an actual wild organism founder (`c.root[r] === r`), never an unpropagated somatic leaf mutation.
      const bodyCells = new Map<number, number>();
      for (let s = 0; s < snap.cap; s++) {
        if (!c.alive[s]) continue;
        live++;
        const r = c.root[s];
        bodyCells.set(r, (bodyCells.get(r) ?? 0) + 1);
      }

      const counts = new Map<string, number>();
      const bodyCounts = new Map<string, number>();
      const variants = new Map<
        string,
        Map<string, { cellCount: number; bodyCount: number; minCid: number; geno: Genotype3d }>
      >();
      const clades = new Map<string, Set<number>>();
      const canonByKey = new Map<string, number[]>();

      for (const [r, bSz] of bodyCells.entries()) {
        const raw = extractCellRawPlan(c, r);
        const maskedRaw = raw.map((e) => maskPlanEntry(e, cfg));
        const canon = canonicalizePlan(maskedRaw, cfg);
        const k = planKey(canon);
        const rootKind = cfg.kinds ? c.kind[r] : KIND_PLAIN;
        counts.set(k, (counts.get(k) ?? 0) + bSz);
        bodyCounts.set(k, (bodyCounts.get(k) ?? 0) + 1);
        if (!canonByKey.has(k)) canonByKey.set(k, canon);
        let cl = clades.get(k);
        if (!cl) clades.set(k, (cl = new Set<number>()));
        cl.add(c.fam[r]);

        const g: Genes3d = { chase: c.gChase[r], drive: c.gDrive[r], turn: c.gTurn[r], lift: c.gLift[r] };
        // Use `rawPlan: canon` and group variants by canonical `genotypeId` so neutral unreachable/dead plan bits
        // never split modal body counts or `growCached` entries.
        const genoObj: Genotype3d = { plan: canon, key: k, rawPlan: canon, rootKind, genes: g };
        const gid = genotypeId(genoObj);
        if (!allSeenGenotypes.has(gid)) {
          allSeenGenotypes.set(gid, {
            geno: genoObj,
            firstStep: step,
            lastSeenStep: -999,
            epochStartStep: step,
            epochRiseStep: -1,
            peakShare: 0,
            peakEpochStartStep: step,
            peakEpochRiseStep: -1,
          });
        }
        let vm = variants.get(k);
        if (!vm) variants.set(k, (vm = new Map()));
        const cur = vm.get(gid);
        if (cur) {
          cur.cellCount += bSz;
          cur.bodyCount += 1;
          if (c.cid[r] < cur.minCid) cur.minCid = c.cid[r];
        } else {
          vm.set(gid, {
            cellCount: bSz,
            bodyCount: 1,
            minCid: c.cid[r],
            geno: genoObj,
          });
        }
      }

      if (live > 0) {
        for (const vm of variants.values()) {
          for (const [gid, rec] of vm.entries()) {
            const gRec = allSeenGenotypes.get(gid);
            if (!gRec) continue;
            const gShare = rec.cellCount / live;
            if (gRec.lastSeenStep !== prevCensusStep) {
              gRec.epochStartStep = step;
              gRec.epochRiseStep = gShare >= 0.05 ? step : -1;
            } else if (gShare < 0.02) {
              gRec.epochRiseStep = -1;
            } else if (gRec.epochRiseStep < 0 && gShare >= 0.05) {
              gRec.epochRiseStep = step;
            }
            if (gShare >= gRec.peakShare) {
              gRec.peakShare = gShare;
              gRec.peakEpochStartStep = gRec.epochStartStep;
              gRec.peakEpochRiseStep = gRec.epochRiseStep;
            }
            gRec.lastSeenStep = step;
          }
        }
        for (const [k, cnt] of counts.entries()) {
          const share = cnt / live;
          const bCnt = bodyCounts.get(k) ?? 0;
          const vm = variants.get(k)!;
          const modalRec = [...vm.values()].sort(
            (a, b) => b.cellCount - a.cellCount || b.bodyCount - a.bodyCount || a.minCid - b.minCid,
          )[0];
          const modal = modalRec.geno;
          const modalGRec = allSeenGenotypes.get(genotypeId(modal));
          const curGenoEpochStart = modalGRec ? modalGRec.epochStartStep : step;
          const curGenoEpochRise = modalGRec ? modalGRec.epochRiseStep : -1;
          let tr = tracks.get(k);
          if (!tr) {
            const initRise = share >= 0.05 ? step : -1;
            tr = {
              key: k,
              canonPlan: canonByKey.get(k)!,
              firstStep: step,
              riseStep: initRise,
              epochStartStep: step,
              epochRiseStep: initRise,
              epochFirstGeno: modal,
              lastPresentStep: step,
              sharesByCensus: new Map(),
              bodiesByCensus: new Map(),
              modalByCensus: new Map(),
              modalBodiesByCensus: new Map(),
              firstGeno: modal,
              clades: new Set(),
              peakSecondHalfShare: step >= totalSteps / 2 ? share : -1,
              peakSecondHalfModalBodies: step >= totalSteps / 2 ? modalRec.bodyCount : 0,
              peakEpochStartStep: step,
              peakEpochRiseStep: initRise,
              peakEpochFirstGeno: modal,
              modalAtPeak: modal,
              modalAtPeakGenoEpochStartStep: curGenoEpochStart,
              modalAtPeakGenoRiseStep: curGenoEpochRise,
            };
            tracks.set(k, tr);
          } else {
            if (tr.lastPresentStep !== prevCensusStep) {
              tr.epochStartStep = step;
              tr.epochRiseStep = share >= 0.05 ? step : -1;
              tr.epochFirstGeno = modal;
            } else {
              // If the plan dipped back below 2% share after a blip, reset `epochRiseStep` so a later sweep selects
              // the resident right before that later sweep.
              if (share < 0.02) tr.epochRiseStep = -1;
              else if (tr.epochRiseStep < 0 && share >= 0.05) tr.epochRiseStep = step;
            }
            tr.lastPresentStep = step;
            if (tr.riseStep < 0 && share >= 0.05) tr.riseStep = step;
            if (step >= totalSteps / 2 && share >= tr.peakSecondHalfShare) {
              tr.peakSecondHalfShare = share;
              tr.peakSecondHalfModalBodies = modalRec.bodyCount;
              tr.peakEpochStartStep = tr.epochStartStep;
              tr.peakEpochRiseStep = tr.epochRiseStep;
              tr.peakEpochFirstGeno = tr.epochFirstGeno;
              tr.modalAtPeak = modal;
              tr.modalAtPeakGenoEpochStartStep = curGenoEpochStart;
              tr.modalAtPeakGenoRiseStep = curGenoEpochRise;
            } else if (step >= totalSteps / 2 && tr.peakEpochStartStep === tr.epochStartStep) {
              if (tr.peakEpochRiseStep < 0 && tr.epochRiseStep >= 0) {
                tr.peakEpochRiseStep = tr.epochRiseStep;
              }
            }
            if (step >= totalSteps / 2 && tr.modalAtPeakGenoRiseStep < 0) {
              const peakGRec = allSeenGenotypes.get(genotypeId(tr.modalAtPeak));
              if (
                peakGRec &&
                peakGRec.lastSeenStep === step &&
                tr.modalAtPeakGenoEpochStartStep === peakGRec.epochStartStep &&
                peakGRec.epochRiseStep >= 0
              ) {
                tr.modalAtPeakGenoRiseStep = peakGRec.epochRiseStep;
              }
            }
          }
          tr.sharesByCensus.set(step, share);
          tr.bodiesByCensus.set(step, bCnt);
          tr.modalByCensus.set(step, modal);
          tr.modalBodiesByCensus.set(step, modalRec.bodyCount);
          for (const f of clades.get(k)!) tr.clades.add(f);
        }
      }
      return snap;
    };

    finalSnap = await observe();
    let prevObsSnap: Roam3dSnapshot | null = finalSnap;
    let lastChunk = 0;
    let done = 0;
    while (done < totalSteps) {
      const chunk = Math.min(cadence, totalSteps - done);
      prevObsSnap = finalSnap;
      lastChunk = chunk;
      await stepper.step(chunk);
      done += chunk;
      finalSnap = await observe();
      // Abort early if tank went extinct, ensuring `onFrameSnapshot` still records the terminal extinction census.
      let anyLive = false;
      for (let s = 0; s < finalSnap.cap; s++) if (finalSnap.cells.alive[s]) { anyLive = true; break; }
      if (!anyLive) {
        if (opts?.onFrameSnapshot && !opts.frameSteps?.has(finalSnap.step)) {
          await opts.onFrameSnapshot(finalSnap.step, finalSnap, cfg);
        }
        break;
      }
    }
    // On GPU runs, verify bit-for-bit GPU-vs-CPU parity AND step-by-step CPU `ccUnconverged === 0` across the final
    // census window on the actual evolved wild community!
    if (stepper.backend === 'gpu' && prevObsSnap && lastChunk > 0) {
      const cpuTwin = new Roam3dWorld(cfg);
      cpuTwin.restore(prevObsSnap);
      cpuTwin.advance(lastChunk);
      validateSnapshotInvariants(cpuTwin.snapshot(), cpuTwin, true);
      const gpuRef = new Roam3dWorld(cfg);
      gpuRef.restore(finalSnap);
      const gpuDigest = gpuRef.digest();
      const cpuDigest = cpuTwin.digest();
      if (gpuDigest !== cpuDigest) {
        throw new Error(`softroam3d-climb: GPU/CPU twin digest mismatch at step ${finalSnap.step} (gpu=${gpuDigest}, cpu=${cpuDigest})`);
      }
    }
  } catch (err) {
    stepper.destroy();
    return {
      sourceHash,
      settingHash,
      seed,
      backend: stepper.backend,
      quick,
      stepsRun: world.step,
      liveCellsEnd: 0,
      bodiesEnd: 0,
      largestBodyEnd: 0,
      multiCellShareEnd: 0,
      offFloorShareEnd: 0,
      distinctPlansSeen: tracks.size,
      candidatesTested: 0,
      inventions: [],
      chainedInventions: 0,
      coexistence: { tested: false, pass: false },
      score: 0,
      checksOk: false,
      failReason: err instanceof Error ? err.message : String(err),
      elapsedSec: Number(((performance.now() - t0) / 1000).toFixed(2)),
    };
  }
  const backendUsed = stepper.backend;
  stepper.destroy();

  // Summarize end-of-run demographics.
  const fc = finalSnap.cells;
  const bodySizes = new Map<number, number>();
  let liveEnd = 0, offFloor = 0;
  for (let s = 0; s < finalSnap.cap; s++) {
    if (!fc.alive[s]) continue;
    liveEnd++;
    if (fc.y[s] > 2 * R3_U) offFloor++;
    bodySizes.set(fc.root[s], (bodySizes.get(fc.root[s]) ?? 0) + 1);
  }
  let largestEnd = 0, inMulti3 = 0;
  for (const sz of bodySizes.values()) {
    if (sz > largestEnd) largestEnd = sz;
    if (sz >= 3) inMulti3 += sz;
  }

  if (liveEnd === 0) {
    return {
      sourceHash,
      settingHash,
      seed,
      backend: backendUsed,
      quick,
      stepsRun: finalSnap.step,
      liveCellsEnd: 0,
      bodiesEnd: 0,
      largestBodyEnd: 0,
      multiCellShareEnd: 0,
      offFloorShareEnd: 0,
      distinctPlansSeen: tracks.size,
      candidatesTested: 0,
      inventions: [],
      chainedInventions: 0,
      coexistence: { tested: false, pass: false },
      score: 0,
      checksOk: true,
      failReason: 'tank went extinct',
      elapsedSec: Number(((performance.now() - t0) / 1000).toFixed(2)),
    };
  }

  // Filter second-half candidate plans (>= 5% mean share in second half, or >= 8% final share across >= 4 censuses),
  // requiring the modal root genotype itself to have simultaneously founded >= 3 distinct live bodies at peak.
  const secondHalfSteps = censusSteps.filter((st) => st >= totalSteps / 2);
  const candidates: { tr: PlanTrack; mean2nd: number; finalShare: number }[] = [];
  for (const tr of tracks.values()) {
    if (tr.key === founderKey) continue;
    if (tr.peakSecondHalfModalBodies < 3) continue;
    let sum2 = 0, present2 = 0;
    for (const st of secondHalfSteps) {
      const sh = tr.sharesByCensus.get(st) ?? 0;
      sum2 += sh;
      if (sh > 0) present2++;
    }
    const mean2nd = secondHalfSteps.length > 0 ? sum2 / secondHalfSteps.length : 0;
    const finalShare = tr.sharesByCensus.get(finalSnap.step) ?? 0;
    if (mean2nd >= 0.05 || (finalShare >= 0.08 && present2 >= 4)) {
      candidates.push({ tr, mean2nd, finalShare });
    }
  }
  const candRiseOf = (tr: PlanTrack): number =>
    tr.peakEpochRiseStep >= 0 ? tr.peakEpochRiseStep : tr.peakEpochStartStep;

  const pickResidentInWindowForPlan = (
    excludePlanKey: string,
    targetRise: number,
  ): { geno: Genotype3d | null; nonXMeanShare: number } => {
    const wLo = Math.max(0, targetRise - 2000);
    const votes = new Map<string, { weight: number; peakShareInWin: number; geno: Genotype3d }>();
    let winCensuses = 0;
    let nonXSum = 0;
    for (const st of censusSteps) {
      if (st < wLo || st >= targetRise) continue;
      winCensuses++;
      for (const [k, tr] of tracks.entries()) {
        if (k === excludePlanKey) continue;
        const sh = tr.sharesByCensus.get(st) ?? 0;
        if (sh <= 0) continue;
        nonXSum += sh;
        const modalNow = tr.modalByCensus.get(st) ?? tr.firstGeno;
        const cur = votes.get(k);
        if (cur) {
          cur.weight += sh;
          if (sh >= cur.peakShareInWin) {
            cur.peakShareInWin = sh;
            cur.geno = modalNow;
          }
        } else {
          votes.set(k, { weight: sh, peakShareInWin: sh, geno: modalNow });
        }
      }
    }
    const best = votes.size > 0
      ? [...votes.values()].sort((a, b) => b.weight - a.weight || a.geno.key.localeCompare(b.geno.key))[0].geno
      : null;
    return { geno: best, nonXMeanShare: winCensuses > 0 ? nonXSum / winCensuses : 0 };
  };

  const resolveCandidateTiming = (tr: PlanTrack) => {
    const X = tr.modalAtPeak;
    const planRise = candRiseOf(tr);
    const genoRise =
      tr.modalAtPeakGenoRiseStep >= 0
        ? tr.modalAtPeakGenoRiseStep
        : tr.modalAtPeakGenoEpochStartStep;
    const genoEpochStart = tr.modalAtPeakGenoEpochStartStep;
    let effectiveRise = planRise;
    let effectiveEpochStart = tr.peakEpochStartStep;
    let resPick = pickResidentInWindowForPlan(X.key, planRise);
    if (genoRise > planRise) {
      const latePick = pickResidentInWindowForPlan(X.key, genoRise);
      if (latePick.geno && latePick.nonXMeanShare >= 0.15) {
        effectiveRise = genoRise;
        effectiveEpochStart = genoEpochStart;
        resPick = latePick;
      }
    }
    return { effectiveRise, effectiveEpochStart, resPick };
  };

  const timedCandidates = candidates.map((c) => ({ ...c, ...resolveCandidateTiming(c.tr) }));
  timedCandidates.sort((a, b) =>
    a.effectiveRise - b.effectiveRise ||
    a.effectiveEpochStart - b.effectiveEpochStart ||
    b.mean2nd - a.mean2nd ||
    a.tr.key.localeCompare(b.tr.key),
  );
  // Union top-6 chronologically (by effectiveRise) with top-6 by second-half abundance.
  const byAbundance = [...timedCandidates].sort(
    (a, b) => b.mean2nd - a.mean2nd || b.finalShare - a.finalShare || a.tr.key.localeCompare(b.tr.key),
  );
  const pickedKeys = new Set<string>();
  const toEvaluate: typeof timedCandidates = [];
  for (const c of [...timedCandidates.slice(0, 6), ...byAbundance.slice(0, 6)]) {
    if (!pickedKeys.has(c.tr.key)) {
      pickedKeys.add(c.tr.key);
      toEvaluate.push(c);
    }
  }
  toEvaluate.sort((a, b) =>
    a.effectiveRise - b.effectiveRise ||
    a.effectiveEpochStart - b.effectiveEpochStart ||
    b.mean2nd - a.mean2nd ||
    a.tr.key.localeCompare(b.tr.key),
  );

  const grownCache = new Map<string, GrownBody3d>();
  const growCached = (g: Genotype3d): GrownBody3d => {
    const gk = `${g.rawPlan.join(',')}|k=${g.rootKind ?? 0}|${g.genes.chase},${g.genes.drive},${g.genes.turn},${g.genes.lift}`;
    let hit = grownCache.get(gk);
    if (!hit) {
      hit = growAlone3d(cfg, g);
      grownCache.set(gk, hit);
    }
    return hit;
  };

  const creditedForms: { key: string; geno: Genotype3d; grown: GrownBody3d }[] = [
    { key: founderKey, geno: founderGenotype, grown: founderGrown },
  ];
  const validated: ValidatedInvention3d[] = [];
  let chainedInventions = 0;

  for (const cand of toEvaluate) {
    const X = cand.tr.modalAtPeak;
    if (!hasReachableRelease(X.rawPlan, cfg)) continue;
    const grownX = growCached(X);
    if (grownX.cells < 4 || grownX.releases < 1) continue;

    const xFirstStep = allSeenGenotypes.get(genotypeId(X))?.firstStep ?? cand.tr.firstStep;
    const epochFounderGrown = growCached(cand.tr.peakEpochFirstGeno);
    const sameAsEpochFounder =
      epochFounderGrown.cells >= 4 &&
      morphDistance3d(grownX, epochFounderGrown) < 0.25 &&
      graphMorphDistance3d(grownX, epochFounderGrown) < 0.12;
    const effectiveBirthStep = sameAsEpochFounder
      ? Math.min(xFirstStep, cand.tr.peakEpochStartStep)
      : xFirstStep;

    let minDist = 1;
    let minGraphDist = 1;
    const checkAgainst = (prevGrown: GrownBody3d): boolean => {
      const dist = morphDistance3d(grownX, prevGrown);
      const gDist = graphMorphDistance3d(grownX, prevGrown);
      if (dist < minDist) minDist = dist;
      if (gDist < minGraphDist) minGraphDist = gDist;
      return minDist >= 0.25 && minGraphDist >= 0.12;
    };
    let novel = true;
    for (const prev of creditedForms) {
      if (!checkAgainst(prev.grown)) {
        novel = false;
        break;
      }
    }
    if (novel) {
      for (const hist of allSeenGenotypes.values()) {
        if (hist.firstStep >= effectiveBirthStep) continue;
        if (sameGenotype(hist.geno, X)) continue;
        if (!checkAgainst(growCached(hist.geno))) {
          novel = false;
          break;
        }
      }
    }
    if (!novel || minDist < 0.25 || minGraphDist < 0.12) continue;

    // Use the pre-resolved contemporary dominant resident R preceding `X`'s winning epoch rise (`cand.effectiveRise`),
    // already computed identically for chronological candidate ordering above.
    const rise = cand.effectiveRise;
    const R: Genotype3d = cand.resPick.geno ?? creditedForms[creditedForms.length - 1].geno;

    // Gate 3: 5% rare invasion against actual contemporary resident R (paired against 5% sham, requiring >=1.5x body count).
    const invOpts = {
      seed: seed * 1009 + validated.length * 37 + 1,
      preferGpu,
      draws: quick ? 3 : 5,
      eqSteps: quick ? 1500 : 3000,
      invSteps: quick ? 5000 : 10000,
      founders: setting.founders,
    };
    const invasion = await runRareInvasion3d(cfg, R, X, invOpts);
    if (!invasion.pass) continue;

    // Hitchhiking guard: if X changed scalar genes or rootKind relative to R, verify X's PLAN still beats R's plan when R is given X's genes!
    let geneMatchedInvasion: InvasionResult3d | undefined;
    const genesChanged =
      (X.rootKind ?? 0) !== (R.rootKind ?? 0) ||
      X.genes.chase !== R.genes.chase || X.genes.drive !== R.genes.drive ||
      X.genes.turn !== R.genes.turn || X.genes.lift !== R.genes.lift;
    if (genesChanged) {
      const rMatched: Genotype3d = { ...R, rootKind: X.rootKind, genes: { ...X.genes } };
      geneMatchedInvasion = await runRareInvasion3d(cfg, rMatched, X, {
        ...invOpts,
        seed: invOpts.seed + 503,
        draws: 3,
        minDiff: 0.06,
        minRatio: 1.6,
      });
      if (!geneMatchedInvasion.pass) continue;
    }

    // Gate 4: causal ablation check on matched seed & draws when `setting.ablateOverrides` is provided.
    // Requires the ablated resident community to remain viable (`validContest === true`) so a crashed resident
    // can never masquerade as a 0-margin causal ablation drop.
    let ablatedInvasion: InvasionResult3d | undefined;
    let ablationDrop = 0;
    const hasAblateSpec = Boolean(setting.ablateOverrides && Object.keys(setting.ablateOverrides).length > 0);
    if (hasAblateSpec) {
      const ablatedCfg = buildClimbConfig(setting, seed, setting.ablateOverrides);
      ablatedInvasion = await runRareInvasion3d(ablatedCfg, R, X, invOpts);
      if (!ablatedInvasion.validContest) continue;
      ablationDrop = Number((invasion.medianDiff - ablatedInvasion.medianDiff).toFixed(4));
      if (ablationDrop < 0.06) continue;
    }

    // Behavioral assay in scent-free uniform water against gene-matched 1-cell speck.
    const behavior = assayBehavior3d(cfg, X, grownX, quick ? 250 : 400);

    // Check whether this extends a sequential chain over an earlier validated invention (chronological `rise >= prevInv.riseStep`
    // and exact genotype match required to reuse Gate 3)!
    if (validated.length > 0) {
      const prevInv = validated[validated.length - 1];
      if (rise >= prevInv.riseStep) {
        let beatsPrev = sameGenotype(R, prevInv.genotype);
        if (!beatsPrev) {
          const chainCheck = await runRareInvasion3d(cfg, prevInv.genotype, X, {
            ...invOpts,
            seed: invOpts.seed + 1409,
            draws: 3,
          });
          beatsPrev = chainCheck.pass;
        }
        if (beatsPrev) chainedInventions++;
      }
    }

    creditedForms.push({ key: X.key, geno: X, grown: grownX });
    validated.push({
      key: X.key,
      genotype: X,
      firstStep: cand.tr.firstStep,
      riseStep: rise,
      secondHalfMeanShare: Number(cand.mean2nd.toFixed(4)),
      finalShare: Number(cand.finalShare.toFixed(4)),
      founderClades: cand.tr.clades.size,
      cellsAlone: grownX.cells,
      thickness3d: Number(grownX.thickness3d.toFixed(3)),
      span3d: Number(grownX.span3d.toFixed(3)),
      minDistFromEarlier: Number(minDist.toFixed(3)),
      residentKey: R.key,
      invasion,
      geneMatchedInvasion,
      ablatedInvasion,
      ablationDrop,
      behavior,
    });
  }

  // Coexistence check: test all pairs among validated inventions present at >= 10% mean or >= 12% final share!
  let coexistence: CoexistenceResult3d = { tested: false, pass: false };
  const coexisting = validated.filter((v) => v.secondHalfMeanShare >= 0.10 || v.finalShare >= 0.12);
  for (let i = 0; i < coexisting.length && !coexistence.pass; i++) {
    for (let j = i + 1; j < coexisting.length && !coexistence.pass; j++) {
      coexistence = await runMutualCoexistence3d(cfg, coexisting[i].genotype, coexisting[j].genotype, {
        seed: seed + i * 31 + j * 97,
        preferGpu,
        quick,
      });
    }
  }

  // Composite score per seed (matches prompt spec):
  // +1.0 first validated invention
  // +1.5 per sequential chain step OR coexisting 2-guild mutual recovery
  // +0.5 ONLY when active multi-cell behavior (> gene-matched speck) AND an explicit valid causal ablation drop (>= 0.06) both hold
  let score = 0;
  const hasAblate = Boolean(setting.ablateOverrides && Object.keys(setting.ablateOverrides).length > 0);
  if (validated.length > 0) {
    score += 1.0;
    const depthBonusCount = Math.max(chainedInventions, coexistence.pass ? 1 : 0);
    score += 1.5 * depthBonusCount;
    const hasCausalBehavior =
      hasAblate &&
      validated.some(
        (v) => v.behavior.activeBehavior && v.ablatedInvasion?.validContest === true && v.ablationDrop >= 0.06,
      );
    if (hasCausalBehavior) score += 0.5;
  }

  return {
    sourceHash,
    settingHash,
    seed,
    backend: backendUsed,
    quick,
    stepsRun: finalSnap.step,
    liveCellsEnd: liveEnd,
    bodiesEnd: bodySizes.size,
    largestBodyEnd: largestEnd,
    multiCellShareEnd: Number((inMulti3 / liveEnd).toFixed(4)),
    offFloorShareEnd: Number((offFloor / liveEnd).toFixed(4)),
    distinctPlansSeen: tracks.size,
    candidatesTested: toEvaluate.length,
    inventions: validated,
    chainedInventions,
    coexistence,
    score: Number(score.toFixed(2)),
    checksOk: true,
    elapsedSec: Number(((performance.now() - t0) / 1000).toFixed(2)),
  };
}
