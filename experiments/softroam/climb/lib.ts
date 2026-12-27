/**
 * Soft Roam 2D Rung-4 Hill-Climb Scorer Library.
 *
 * Evaluates whether a Soft Roam 2D world starting from 100% identical 1-cell plain still founders
 * evolves genuinely novel, adaptive multi-cell 2D body architectures and coordinated behaviors.
 *
 * Anti-Goodhart invariants enforced here:
 * 1. Uniform minimal founders (`CLIMB_FOUNDER_PLAN`): mode 0 only releases a plain daughter ahead;
 *    modes 1..15 rest; `pulse` required and initialized to `softPulseStill()`; scripted `sier` forbidden;
 *    identical baseline scalar genes across all founders (`driveSpread = 1`); zero hand-drawn multi-cell plans.
 * 2. Exact physics in intrinsic form & gait assay (`growAlone2d` + `assayBehavior2d`): grows 1 founder
 *    unobstructed under the EXACT same `SoftRoamConfig` rules (`size`, `matter`, `maxCells`, `life`,
 *    `flow`, `kinds`, `pulse`, `scentIters`, `scentGain`, and all physics keys untouched—only mutation
 *    rates set to 0 so `X`'s own genotype develops cleanly, uniform ground food topped up from `reservoir`
 *    so `residual === 0` and scent gradient is identically zero everywhere without altering `scentIters`,
 *    and culling only newly released daughters via `world.cullBody()`).
 * 3. Coordinate-free O(2)-invariant 2D morphological distance (`morphDistance2d`) + intrinsic bond-graph
 *    distance (`graphMorphDistance2d`), invariant to 2D translation, rotation, and reflection to `< 1e-12`.
 * 4. Complete step-by-step parent -> child genotype mutation DAG (`LineageTracker2d`) keyed by the full
 *    16-mode raw plan + 5 genes + lift + 40 pulse weights (preserving cryptic unreachable-mode mutations),
 *    assigning a distinct `originId` (`nodeId`) to every independent mutation event (never merging independent
 *    convergent births), and checking Gate 2 morphology AND gait against the founder, EVERY ancestor along
 *    `X`'s complete mutation path, and all previously credited inventions.
 * 5. Actual-resident 5% rare invasion (`runRareInvasion2d`): selects `R` from the immediate pre-rise censuses
 *    (never letting an old displaced founder outweigh an intermediate that took over before `X`'s rise),
 *    runs full 3,000-step equilibration + 5 paired draws x 10,000 steps vs 5% own-kind sham (`minimum 5 bodies`),
 *    plus a full hitchhiking guard matching `genes`, `lift`, AND `pulseW`!
 * 6. Causal ablation (`Gate 4`): requires viable contest AND unconditional material drop in invasion share
 *    advantage (`ablationDrop >= max(0.05, 0.35 * invasion.medianDiff)`).
 * 7. Zero-tolerance health checks: `residual === 0`, `alarms === 0` (`bonds + overlap + speed === 0`) checked
 *    EVERY step across the main run and every Gate 1–4 / coexistence assay; any violation anywhere zeroes the
 *    entire seed's score (`score = 0, healthy = false`).
 */

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { G_CHASE, G_DRIVE, G_TURN } from '../../../apps/lab/src/roam/kernel.ts';
import {
  defaultSoftRoamConfig,
  KIND_LEAF,
  KIND_PLAIN,
  PLAN_MODES,
  PLAN_REST,
  planEntry,
  PULSE_W,
  ROAM_GENES,
  roamHash,
  SOFT_U,
  softPulseStill,
  SoftRoamWorld,
  type SoftRoamConfig,
} from '../../../apps/lab/src/softroam/kernel.ts';
import { PAGE_WORLD } from '../../../apps/lab/src/softroam/view.ts';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));

// ---------------------------------------------------------------------------------------------------- source & config provenance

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

export function canonicalJson(value: unknown): string {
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
  return JSON.stringify(sortVal(value));
}

/**
 * Full 64-hex-char SHA-256 fingerprint over `kernel.ts`, `view.ts`, `roam/*`, and all scorer files.
 */
export function computeSourceHash2d(rootDir = REPO_ROOT): string {
  const relFiles: string[] = [
    'apps/lab/src/softroam/kernel.ts',
    'apps/lab/src/softroam/view.ts',
    'apps/lab/src/roam/kernel.ts',
    'apps/lab/src/roam/view.ts',
    'experiments/bodies/png.ts',
  ];
  collectFiles(join(rootDir, 'experiments/softroam/climb'), 'experiments/softroam/climb', relFiles);
  relFiles.sort();
  const h = createHash('sha256');
  for (const rel of relFiles) {
    const abs = join(rootDir, rel);
    const bytes = readFileSync(abs);
    const st = statSync(abs);
    h.update(`${rel}\0${st.size}\0`);
    h.update(bytes);
  }
  return h.digest('hex');
}

/**
 * Full 64-hex-char SHA-256 cache key hashing `(sourceHash + resolved SoftRoamConfig JSON + resolved ablated SoftRoamConfig JSON + setting JSON + seed + quick)`.
 */
export function computeSeedCacheKey2d(
  sourceHash: string,
  setting: ClimbSetting2d,
  seed: number,
  quick: boolean,
): string {
  const cfg = buildClimbConfig2d(setting, seed);
  const ablatedCfg = buildAblatedConfig2d(cfg, setting);
  return createHash('sha256')
    .update(
      `${sourceHash}\0cfg=${canonicalJson(cfg)}\0ablated=${canonicalJson(ablatedCfg)}\0setting=${canonicalJson(setting)}\0seed=${seed}\0quick=${quick ? 1 : 0}`,
    )
    .digest('hex');
}

/** Full 64-hex-char SHA-256 group hash for a setting (seed-independent config template + setting + quick). */
export function computeSettingGroupHash2d(sourceHash: string, setting: ClimbSetting2d, quick: boolean): string {
  const cfg1 = buildClimbConfig2d(setting, 1);
  const abl1 = buildAblatedConfig2d(cfg1, setting);
  return createHash('sha256')
    .update(`${sourceHash}\0cfg1=${canonicalJson(cfg1)}\0abl1=${canonicalJson(abl1)}\0setting=${canonicalJson(setting)}\0quick=${quick ? 1 : 0}`)
    .digest('hex');
}

// ---------------------------------------------------------------------------------------------------- types & constants

/**
 * Minimal 1-cell plain founder plan:
 * Mode 0 releases a plain daughter ahead (`act = 4 = GF`, child mode 0, own next mode 0, kind 0, tough 0);
 * all other modes 1..15 rest (`PLAN_REST = 8`). Zero multi-cell instructions exist at step 0.
 */
export const CLIMB_FOUNDER_PLAN: readonly number[] = Object.freeze(
  Array.from({ length: PLAN_MODES }, (_, m) =>
    m === 0 ? planEntry(4, 0, 0, KIND_PLAIN, 0) : planEntry(PLAN_REST, 0, m, KIND_PLAIN, 0),
  ),
);

/** Uniform baseline scalar genes `[chase, drive, turn, adult, shape]` for every step-0 founder. */
export const CLIMB_FOUNDER_GENES: readonly [number, number, number, number, number] = Object.freeze([64, 64, -128, 0, 0]);

export interface Genotype2d {
  /** Canonicalized reachable 16-mode plan (for summary display). */
  plan: number[];
  /** Canonical reachable plan key (`plan.join(',')`). */
  key: string;
  /** Complete raw 16-mode plan (`number[16]`), preserving cryptic unreachable-mode words for exact mutation DAG ancestry. */
  rawPlan: number[];
  /** Full raw 16-mode key (`rawPlan.join(',')`). */
  rawKey: string;
  /** Founding root cell kind (`0..3`, `0` when `cfg.kinds` is off). */
  rootKind: number;
  /** Founding root shell toughness (`0..3`, `0` when `cfg.toughness` is off). */
  rootTough: number;
  /** All 5 integer genes `[chase, drive, turn, adult, shape]` in `[-512, 512]`. */
  genes: [number, number, number, number, number];
  /** Heritable depth lift (`0..255`, `0` when `cfg.depth` is off). */
  lift: number;
  /** 40 integer `pulse` weights (`-127..127`). */
  pulseW: number[];
  /** Key of `pulseW` (`pulseW.join(',')` or `'-'`). */
  pulseKey: string;
}

/** Exact full genotype identity (including cryptic raw plan modes and all 5 genes + pulseW) so no intermediate mutation is ever lost. */
export function genotypeId2d(g: Genotype2d): string {
  return `${g.rawKey}|rk=${g.rootKind}:${g.rootTough}|g=${g.genes.join(',')}|lf=${g.lift}|pw=${g.pulseKey}`;
}

/** Functional expressed genotype identity (canonical reachable plan + all 5 genes + lift + pulseW) for phenotype memoization. */
export function expressedGenotypeId2d(g: Genotype2d): string {
  return `${g.key}|rk=${g.rootKind}:${g.rootTough}|g=${g.genes.join(',')}|lf=${g.lift}|pw=${g.pulseKey}`;
}

export function sameGenes2d(a: readonly number[], b: readonly number[]): boolean {
  return a[G_CHASE] === b[G_CHASE] && a[G_DRIVE] === b[G_DRIVE] && a[G_TURN] === b[G_TURN] && a[3] === b[3] && a[4] === b[4];
}

export function sameGenotype2d(a: Genotype2d, b: Genotype2d): boolean {
  return genotypeId2d(a) === genotypeId2d(b);
}

export interface ClimbSetting2d {
  /** Human-readable label for this iteration / setting. */
  name?: string;
  /** Torus side in tiles (default 128). */
  size?: number;
  /** Number of identical 1-cell plain still founders placed at step 0 (default 120 at size 128). */
  founders?: number;
  /** Uniform baseline founder genes `[chase, drive, turn, adult, shape]` (identical across all founders). */
  founderGenes?: readonly [number, number, number, number, number];
  /** Evolution horizon in steps (default 40000 full, 16000 quick screen). */
  steps?: number;
  /** Census readback cadence in steps (default 250). */
  cadence?: number;
  /** Optional `SoftRoamConfig` overrides over the base climb config (`null` deletes an optional key). */
  overrides?: Record<string, unknown>;
  /**
   * Matched ablation overrides applied ON TOP OF `overrides` in Gate 4 (`null` deletes an optional key).
   * Unless `ablatePulse === false`, Gate 4 also sets `pulseThrust: 0, pulseFlex: 0`.
   */
  ablateOverrides?: Record<string, unknown>;
  /** Whether Gate 4 also disconnects `pulse` actuation (`pulseThrust = 0, pulseFlex = 0`). Default true. */
  ablatePulse?: boolean;
}

export interface GrownBody2d {
  cells: number;
  /** Centered 2D cell coordinates in cell diameters (`D = 1024 -> 1.0`), length `2 * cells`. */
  pos: Float64Array;
  /** Cell kind (`0..3`) per cell, length `cells`. */
  kinds: Uint8Array;
  /** Undirected bond edges `[i, j]` (`0 <= i < j < cells`) over mother links and braces. */
  edges: [number, number][];
  /** Rest lengths in cell diameters (`1.0`, `1.414`, `2.0`) corresponding to `edges`. */
  edgeRests: number[];
  /** Number of daughters released during isolated growth. */
  releases: number;
  /** True only if focal root survived, zero active keep modes remained, and exact cell `cid` + `(gx,gy,mode)` set stayed unchanged for 250 consecutive steps with zero alarms. */
  settled: boolean;
  /** Non-null if any invariant or alarm failed during `growAlone2d`. */
  healthError: string | null;
  /** Principal-axis RMS length (major span) in cell diameters. */
  spanMajorD: number;
  /** Principal-axis RMS width (minor span) in cell diameters. */
  spanMinorD: number;
  /** End-to-end max pairwise Euclidean diameter in cell diameters (`>= 1.0` for multi-cell bodies). */
  diameterD: number;
  /** Cloned isolated world and focal body label at end of `growAlone2d`, ready for `assayBehavior2d`. */
  grownWorld: SoftRoamWorld | null;
  focalBody: number;
}

export interface BehaviorAssay2d {
  /** Unwrapped 2D center-of-mass displacement in tiles over 400 steps in uniform scent-free food. */
  netDispTiles: number;
  /** Displacement measured in body lengths (`netDispTiles / max(2.0, diameterD)`). */
  dispBodyLengths: number;
  /** Displacement gain in tiles over an intact 1-cell founder with identical scalar genes & pulse (`netDispTiles - speckDispTiles`). */
  speedGainOverSpeck: number;
  /** Displacement gain in tiles over an intact ablated adult body (`netDispTiles - ablatedDispTiles`). */
  speedGainOverAblated: number;
  /** RMS pairwise internal cell-distance oscillation in cell diameters over the 400 steps. */
  flexRms: number;
  /** Number of spread-oscillation sign reversals above threshold over the 400 steps. */
  flexOscillations: number;
  /** Matter drained per 400 steps from passive plain prey in a standardized contact-capture assay. */
  captureDrained: number;
  /** Capture gain over intact speck & ablated controls (`captureDrained - max(ablatedCapture, speckCapture)`). */
  captureGainOverAblated: number;
  /** True only if focal body AND both speck and ablated controls stayed intact with `alarms === 0`. */
  intact: boolean;
  /** Non-null if any invariant or alarm failed in the focal or control runs. */
  healthError: string | null;
  /** Gate 1 behavioral path: intact multi-cell geometry/pulse produces `>= 3` body lengths causal zero-scent locomotion/stroke. */
  activeGait: boolean;
  /** Sensorimotor bonus path (never substitutes for Gate 1): intact multi-cell geometry/pulse produces causal prey capture. */
  activeCapture: boolean;
  /** `activeGait || activeCapture` (used for the +0.5 sensorimotor bonus once Gates 1–4 pass). */
  activeBehavior: boolean;
}

export interface InvasionResult2d {
  pass: boolean;
  /** True only when resident equilibration stayed viable and every draw placed a valid `<= 8.5%` rare cohort with zero alarms. */
  validContest: boolean;
  /** Non-null if any conservation, invariant, or `alarms > 0` violation occurred during equilibration or draws. */
  healthError: string | null;
  draws: number;
  wins: number;
  jointWins: number;
  arenaSize: number;
  cohortBodies: number;
  medianInitialCellShare: number;
  medianEffectiveInitialShare: number;
  medianInvaderShare: number;
  medianShamShare: number;
  medianDiff: number;
  medianGrowthRatio: number;
  medianBodyMultiplication: number;
  invaderShares: number[];
  shamShares: number[];
  reason?: string;
}

export interface CoexistenceResult2d {
  pass: boolean;
  healthError: string | null;
  keyA: string;
  keyB: string;
  frozenEndShareA: number;
  frozenEndShareB: number;
  frozenTailMeanA: number;
  frozenTailMeanB: number;
  recoverAFrom5Pct: InvasionResult2d;
  recoverBFrom5Pct: InvasionResult2d;
  reason?: string;
}

export interface ValidatedInvention2d {
  /** Unique lineage origin node ID in `LineageTracker2d` (distinct for every independent mutation origin). */
  originId: number;
  /** Full raw genotype ID (`genotypeId2d`). */
  gid: string;
  /** Canonical plan key. */
  key: string;
  genotype: Genotype2d;
  /** Exact count of mutation events from founder node `0` along this lineage path. */
  lineageDepth: number;
  /** Step at which this lineage origin first arose (`originStep`). */
  firstStep: number;
  /** Step of the contiguous sweep onset preceding second-half prominence. */
  riseStep: number;
  secondHalfMeanShare: number;
  finalShare: number;
  founderClades: number;
  cellsAlone: number;
  diameterD: number;
  spanMinorD: number;
  minDistFromAncestors: number;
  minGraphDistFromAncestors: number;
  minDistFromEarlier: number;
  noveltyKind: 'morphology' | 'gait' | 'both';
  residentGid: string;
  residentKey: string;
  chainedFromOriginId: number;
  invasion: InvasionResult2d;
  hitchhikingGuardInvasion?: InvasionResult2d;
  ablatedInvasion: InvasionResult2d;
  ablationDrop: number;
  behavior: BehaviorAssay2d;
}

export interface CensusRow2d {
  step: number;
  cells: number;
  bodies: number;
  singles: number;
  largest: number;
  meanBodyCells: number;
  multiCellShare: number;
  distinctGenotypesEver: number;
  distinctLineageNodesEver: number;
  activeGidCount: number;
  topPlanKey: string;
  topPlanShare: number;
  residual: number;
  alarms: number;
}

export interface SeedScoreResult2d {
  sourceHash: string;
  cacheKey: string;
  groupHash: string;
  settingName: string;
  seed: number;
  quick: boolean;
  steps: number;
  elapsedSec: number;
  healthy: boolean;
  healthFailure: string | null;
  maxAbsResidual: number;
  maxAlarms: number;
  finalCells: number;
  finalBodies: number;
  finalMultiCellShare: number;
  finalMeanBodyCells: number;
  distinctGenotypesEver: number;
  distinctLineageNodesEver: number;
  candidateCount: number;
  inventions: ValidatedInvention2d[];
  sequentialChains: number;
  coexistingGuilds: CoexistenceResult2d | null;
  score: number;
  scoreBreakdown: {
    firstInvention: number;
    chainOrGuildBonus: number;
    behaviorBonus: number;
  };
  censuses: CensusRow2d[];
}

// ---------------------------------------------------------------------------------------------------- config, step health checker & founding

function sanitizeDependentKeys2d(cfg: SoftRoamConfig): void {
  if (!cfg.kinds) {
    delete cfg.shellBite;
    delete cfg.shellLeak;
    delete cfg.crack;
    delete cfg.toughness;
    delete cfg.grip;
    delete cfg.sight;
    delete cfg.fear;
    delete cfg.jaws;
    delete cfg.pack;
    delete cfg.crowd;
    delete cfg.shellThrust;
    delete cfg.leaf;
    delete cfg.leafPool;
    delete cfg.leafPoolMax;
  }
  if (!cfg.drain) {
    delete cfg.crack;
    delete cfg.toughness;
    delete cfg.grip;
    delete cfg.sight;
    delete cfg.fear;
    delete cfg.jaws;
    delete cfg.pack;
    delete cfg.crowd;
    if (!cfg.jawPinch) {
      delete cfg.seal;
      delete cfg.truce;
    }
  }
  if (!cfg.jawPinch) {
    delete cfg.jawGrip;
  }
  if (!cfg.crack) {
    delete cfg.toughness;
  }
  if (!cfg.day) {
    delete cfg.year;
    delete cfg.winter;
    delete cfg.patchSun;
    delete cfg.patchSeason;
    delete cfg.winterCost;
    delete cfg.leaf;
    delete cfg.leafPool;
    delete cfg.leafPoolMax;
  }
  if (!cfg.sight && !cfg.fear) {
    delete cfg.steer;
  }
  if (!cfg.sight) {
    delete cfg.crowd;
  }
  if (!cfg.pulse) {
    delete cfg.pulseThrust;
    delete cfg.pulseFlex;
    delete cfg.pulseMut;
    delete cfg.pulseMutStep;
    delete cfg.hydroWave;
  }
  if (!cfg.depth) {
    delete cfg.depthGap;
    delete cfg.depthCost;
    delete cfg.depthDive;
    delete cfg.depthDim;
    delete cfg.depthShade;
  }
}

export function buildClimbConfig2d(setting: ClimbSetting2d, seed: number): SoftRoamConfig {
  const baseSize = setting.size ?? 128;
  const area = (baseSize * baseSize) / (128 * 128);
  const base: SoftRoamConfig = {
    ...defaultSoftRoamConfig(),
    ...PAGE_WORLD,
    seed: seed >>> 0,
    size: baseSize,
    matter: Math.round(PAGE_WORLD.matter * area),
    startPatches: Math.max(1, Math.round(24 * area)),
    patchEvery: Math.max(1, Math.round(12 / area)),
    patchFood: 1000,
    birthStore: 60,
    minStore: 15,
    leakSide: 0.008,
    leakCell: 0.004,
    flow: 0.125,
    heal: true,
    kinds: true,
    drain: 2,
    seal: 160,
    crack: 2000,
    shellBite: 0.5,
    shellLeak: 0.2,
    grip: 96,
    mut: 0.02,
    planMut: 0.03,
    pulse: true,
    pulseThrust: 0.5,
    pulseFlex: 0.35,
    pulseMut: 0.04,
    maxCells: Math.max(4096, Math.round(4096 * area)),
  };
  const rec = base as unknown as Record<string, unknown>;
  if (setting.overrides) {
    for (const [k, v] of Object.entries(setting.overrides)) {
      if (v === null || v === undefined) delete rec[k];
      else rec[k] = v;
    }
  }
  if (base.sier !== undefined) {
    throw new Error('buildClimbConfig2d: scripted `sier` lattice growth is forbidden in Rung-4 climb');
  }
  if (base.pulse !== true) {
    throw new Error('buildClimbConfig2d: `pulse: true` (initialized to still network) is mandatory in Rung-4 climb');
  }
  base.seed = seed >>> 0;
  if (base.patchFood > 0) {
    base.patchFood = Math.max(1, Math.min(base.patchFood, Math.floor(base.matter / 2)));
    base.startPatches = Math.min(base.startPatches, Math.floor(base.matter / (2 * base.patchFood)));
    base.startPatches = Math.min(
      base.startPatches,
      Math.floor(Math.max(0, base.matter - 3 * base.birthStore) / base.patchFood),
    );
  }
  base.patchRadius = Math.max(0, Math.min(base.patchRadius, (base.size >> 1) - 1));
  sanitizeDependentKeys2d(base);
  new SoftRoamWorld(base);
  return base;
}

export function buildAblatedConfig2d(baseCfg: SoftRoamConfig, setting: ClimbSetting2d): SoftRoamConfig {
  const next: SoftRoamConfig = { ...baseCfg };
  const rec = next as unknown as Record<string, unknown>;
  if (next.pulse === true && setting.ablatePulse !== false) {
    next.pulseThrust = 0;
    next.pulseFlex = 0;
  }
  if (setting.ablateOverrides) {
    for (const [k, v] of Object.entries(setting.ablateOverrides)) {
      if (v === null || v === undefined) delete rec[k];
      else rec[k] = v;
    }
  }
  if (next.sier !== undefined) {
    throw new Error('buildAblatedConfig2d: `sier` is forbidden');
  }
  sanitizeDependentKeys2d(next);
  new SoftRoamWorld(next);
  return next;
}

/** Scale a `SoftRoamConfig` by linear factor `scale` (e.g. `2` -> `4x` area) while keeping all local tile physics identical. */
export function scaleArenaConfig2d(cfg: SoftRoamConfig, scale: number): SoftRoamConfig {
  if (scale === 1) return { ...cfg };
  const size = cfg.size * scale;
  const area = scale * scale;
  const next: SoftRoamConfig = {
    ...cfg,
    size,
    matter: Math.round(cfg.matter * area),
    startPatches: Math.max(1, Math.round(cfg.startPatches * area)),
    patchEvery: Math.max(1, Math.round(cfg.patchEvery / area)),
    maxCells: Math.max(4096, Math.round((cfg.maxCells ?? 4096) * area)),
  };
  if (next.leafPoolMax !== undefined) {
    next.leafPoolMax = Math.round(next.leafPoolMax * area);
  }
  return next;
}

/**
 * Strip only kind/toughness bits that are inactive under `cfg` so `world.addPlan()` always accepts `rawPlan`,
 * while keeping all 16 modes' `(act, child, next)` words untouched.
 */
export function sanitizeRawPlanForConfig2d(
  rawPlan: ArrayLike<number>,
  cfg: Pick<SoftRoamConfig, 'kinds' | 'leaf' | 'crack' | 'toughness'>,
): number[] {
  const kindsOn = cfg.kinds === true;
  const leafOn = kindsOn && cfg.leaf !== undefined;
  const toughOn = kindsOn && (cfg.crack ?? 0) > 0 && cfg.toughness === true;
  return Array.from({ length: PLAN_MODES }, (_, m) => {
    let e = Number(rawPlan[m] ?? planEntry(PLAN_REST, 0, m)) & 0xffff;
    if (!toughOn) e &= 0x3fff;
    if (!kindsOn) e &= 0x0fff;
    else if (!leafOn && ((e >>> 12) & 3) === KIND_LEAF) e &= 0xcfff;
    return e;
  });
}

/**
 * Advance `world` by 1 step and check BOTH `residual() === 0` AND `alarms === 0` (`bonds + overlap + speed === 0`)
 * on EVERY SINGLE STEP, plus `checkInvariants()` periodically and on demand.
 */
function stepCheckedOnce2d(world: SoftRoamWorld, where: string, checkInv: boolean): string | null {
  world.stepOnce();
  const res = world.residual();
  if (res !== 0) {
    return `${where}: matter residual ${res} at step ${world.step}`;
  }
  const al = world.alarms();
  if (al.bonds + al.overlap + al.speed > 0) {
    return `${where}: alarms > 0 at step ${world.step} (bonds=${al.bonds}, overlap=${al.overlap}, speed=${al.speed})`;
  }
  if (checkInv) {
    try {
      world.checkInvariants();
    } catch (err) {
      return `${where}: invariant failure at step ${world.step}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  return null;
}

/**
 * Canonicalize reachable modes of a 16-mode Soft Roam 2D plan from mode `0` for expressed-phenotype grouping,
 * while returning the complete sanitized 16-word `rawPlan` and `rawKey` alongside it so cryptic mutations are never lost.
 */
export function canonicalizePlan2d(
  rawPlanInput: ArrayLike<number>,
  cfg: Pick<SoftRoamConfig, 'kinds' | 'leaf' | 'crack' | 'toughness'>,
): { plan: number[]; key: string; rawPlan: number[]; rawKey: string } {
  const rawPlan = sanitizeRawPlanForConfig2d(rawPlanInput, cfg);
  const rawKey = rawPlan.join(',');

  const cleanReachableEntry = (e: number, m: number): number => {
    const act = e & 15;
    if (act >= PLAN_REST) return planEntry(PLAN_REST, 0, m, 0, 0);
    const child = act < 4 ? (e >>> 4) & 15 : 0;
    const next = (e >>> 8) & 15;
    const kind = (e >>> 12) & 3;
    const tough = (e >>> 14) & 3;
    return planEntry(act, child, next, kind, tough);
  };

  const cleaned = rawPlan.map((e, m) => cleanReachableEntry(e, m));
  const visited = new Uint8Array(PLAN_MODES);
  const stack: number[] = [0];
  visited[0] = 1;
  while (stack.length > 0) {
    const m = stack.pop()!;
    const e = cleaned[m];
    const act = e & 15;
    if (act >= PLAN_REST) continue;
    const next = (e >>> 8) & 15;
    if (!visited[next]) {
      visited[next] = 1;
      stack.push(next);
    }
    if (act < 4) {
      const child = (e >>> 4) & 15;
      if (!visited[child]) {
        visited[child] = 1;
        stack.push(child);
      }
    }
  }
  const canon = cleaned.map((e, m) => (visited[m] ? e : planEntry(PLAN_REST, 0, m, 0, 0)));
  return { plan: canon, key: canon.join(','), rawPlan, rawKey };
}

export function hasReachableKeep2d(
  rawPlan: ArrayLike<number>,
  cfg: Pick<SoftRoamConfig, 'kinds' | 'leaf' | 'crack' | 'toughness'>,
): boolean {
  const { plan } = canonicalizePlan2d(rawPlan, cfg);
  return plan.some((e) => (e & 15) < 4);
}

export function hasReachableRelease2d(
  rawPlan: ArrayLike<number>,
  cfg: Pick<SoftRoamConfig, 'kinds' | 'leaf' | 'crack' | 'toughness'>,
): boolean {
  const { plan } = canonicalizePlan2d(rawPlan, cfg);
  return plan.some((e) => {
    const act = e & 15;
    return act >= 4 && act < PLAN_REST;
  });
}

export function makeFounderGenotype2d(
  cfg: SoftRoamConfig,
  founderGenes: readonly [number, number, number, number, number] = CLIMB_FOUNDER_GENES,
): Genotype2d {
  const { plan, key, rawPlan, rawKey } = canonicalizePlan2d(CLIMB_FOUNDER_PLAN, cfg);
  const pulseW = cfg.pulse ? softPulseStill() : [];
  const lift = cfg.depth ? Math.floor(256 / (2 * cfg.depth)) : 0;
  return {
    plan,
    key,
    rawPlan,
    rawKey,
    rootKind: KIND_PLAIN,
    rootTough: 0,
    genes: [founderGenes[0], founderGenes[1], founderGenes[2], founderGenes[3], founderGenes[4]],
    lift,
    pulseW,
    pulseKey: cfg.pulse ? pulseW.join(',') : '-',
  };
}

/**
 * Found a uniform world of identical 1-cell founders (by default `CLIMB_FOUNDER_PLAN` + `softPulseStill()`).
 * Zero hand-drawn multi-cell archetypes or alternating hunter/shell variants are ever planted.
 */
export function foundUniform2d(
  cfg: SoftRoamConfig,
  opts: {
    founders?: number;
    genotype?: Genotype2d;
    singleFamily?: number;
  } = {},
): SoftRoamWorld {
  const world = new SoftRoamWorld(cfg);
  const g = opts.genotype ?? makeFounderGenotype2d(cfg);
  const pid = world.addPlan(sanitizeRawPlanForConfig2d(g.rawPlan, cfg));
  const defaultFounders = Math.max(8, Math.round((120 * world.n) / (128 * 128)));
  const founders = opts.founders ?? defaultFounders;
  const cost = 2 * cfg.birthStore - 1;
  const maxTries = 50 * Math.min(founders, world.n);
  let gap = 0.5 * (world.size / Math.sqrt(founders)) * SOFT_U;
  const placedAt: number[] = [];
  let placed = 0;

  for (let tries = 0; placed < founders && tries < maxTries && world.reservoir >= cost; tries++) {
    if (tries > 0 && tries % (5 * founders) === 0) gap *= 0.82;
    const px = roamHash(cfg.seed, 0, tries, 41) % world.span;
    const py = roamHash(cfg.seed, 0, tries, 42) % world.span;
    let ok = true;
    for (let k = 0; k < placedAt.length && ok; k += 2) {
      const dx = world.dlt(px, placedAt[k]);
      const dy = world.dlt(py, placedAt[k + 1]);
      if (dx * dx + dy * dy < gap * gap) ok = false;
    }
    if (!ok) continue;
    const fam = opts.singleFamily ?? (1 + placed);
    const c = world.found(px, py, g.genes, fam, cost, pid);
    if (c >= 0) {
      if (cfg.kinds) {
        let rk = g.rootKind;
        if (cfg.leaf === undefined && rk === KIND_LEAF) rk = KIND_PLAIN;
        world.kind[c] = rk;
        if ((cfg.crack ?? 0) > 0 && cfg.toughness) world.tough[c] = g.rootTough;
      }
      if (cfg.depth) {
        const lv = Math.min(cfg.depth - 1, Math.floor((g.lift * cfg.depth) / 256));
        world.setLevel(c, lv, g.lift);
      }
      if (cfg.pulse) {
        world.setPulse(c, g.pulseW.length === PULSE_W ? g.pulseW : softPulseStill());
      }
      placed++;
      placedAt.push(px, py);
    }
  }
  if (placed === 0) {
    throw new Error(`foundUniform2d: placed 0 founders (reservoir=${world.reservoir}, cost=${cost})`);
  }
  return world;
}

// ---------------------------------------------------------------------------------------------------- complete step-by-step lineage DAG

export interface LineageNode2d {
  readonly nodeId: number;
  readonly parentNodeId: number;
  /** Full raw genotype ID (all 16 plan words + rootKind/Tough + all 5 genes + lift + 40 pulse weights). */
  readonly gid: string;
  /** Expressed reachable genotype ID. */
  readonly expressedGid: string;
  readonly genotype: Genotype2d;
  readonly originStep: number;
  readonly originCid: number;
  readonly depth: number;
}

/**
 * Records EVERY `parent -> child` birth across the entire simulation (`world.events.births` + `birthParentCids`)
 * with zero share cutoff and O(1) typed-array `cid` lookup.
 * - Keyed by FULL raw 16-word `rawPlan` + all 5 `genes` + `lift` + `pulseW`, so cryptic mutations in currently
 *   unreachable plan modes are preserved in the ancestor path.
 * - EVERY mutation birth event (`childGid !== parentNode.gid`) creates a brand-new `LineageNode2d` (`originId`),
 *   so independent convergent mutations—even two separate births from the same parent lineage mutating to the
 *   exact same genotype—NEVER merge or share an `originId`.
 */
export class LineageTracker2d {
  readonly nodes: LineageNode2d[] = [];
  readonly gidsSeen = new Set<string>();
  private cidToNode = new Int32Array(16384).fill(-1);
  private cidToRootMeta = new Uint8Array(16384);
  private readonly planCanonCache = new Map<number, { plan: number[]; key: string; rawPlan: number[]; rawKey: string }>();

  constructor(world: SoftRoamWorld, founderGenotype: Genotype2d) {
    const fgid = genotypeId2d(founderGenotype);
    this.nodes.push({
      nodeId: 0,
      parentNodeId: -1,
      gid: fgid,
      expressedGid: expressedGenotypeId2d(founderGenotype),
      genotype: founderGenotype,
      originStep: 0,
      originCid: 0,
      depth: 0,
    });
    this.gidsSeen.add(fgid);
    this.ensureCap(world.nextCid + 64);
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c]) continue;
      const cid = world.cid[c];
      this.cidToNode[cid] = 0;
      this.cidToRootMeta[cid] = (founderGenotype.rootKind & 3) | ((founderGenotype.rootTough & 3) << 2);
    }
  }

  private ensureCap(needCid: number): void {
    if (needCid < this.cidToNode.length) return;
    let nextLen = this.cidToNode.length;
    while (nextLen <= needCid) nextLen *= 2;
    const nextNode = new Int32Array(nextLen).fill(-1);
    nextNode.set(this.cidToNode);
    this.cidToNode = nextNode;
    const nextMeta = new Uint8Array(nextLen);
    nextMeta.set(this.cidToRootMeta);
    this.cidToRootMeta = nextMeta;
  }

  private canonPlanForPid(world: SoftRoamWorld, pid: number): { plan: number[]; key: string; rawPlan: number[]; rawKey: string } {
    let hit = this.planCanonCache.get(pid);
    if (!hit) {
      hit = canonicalizePlan2d(world.plans[pid], world.cfg);
      this.planCanonCache.set(pid, hit);
    }
    return hit;
  }

  private extractBirthGenotype(world: SoftRoamWorld, slot: number, rootKind: number, rootTough: number): Genotype2d {
    const cfg = world.cfg;
    const { plan, key, rawPlan, rawKey } = this.canonPlanForPid(world, world.pid[slot]);
    const go = slot * ROAM_GENES;
    const genes: [number, number, number, number, number] = [
      world.genes[go],
      world.genes[go + 1],
      world.genes[go + 2],
      world.genes[go + 3],
      world.genes[go + 4],
    ];
    const lift = cfg.depth ? world.lift[slot] : 0;
    let pulseW: number[] = [];
    let pulseKey = '-';
    if (cfg.pulse) {
      const po = slot * PULSE_W;
      pulseW = Array.from(world.pulseW.subarray(po, po + PULSE_W));
      pulseKey = pulseW.join(',');
    }
    return {
      plan,
      key,
      rawPlan,
      rawKey,
      rootKind,
      rootTough,
      genes,
      lift,
      pulseW,
      pulseKey,
    };
  }

  /** Call immediately after every `world.stepOnce()`. */
  observeStep(world: SoftRoamWorld): void {
    const births = world.events.births;
    const parents = world.events.birthParentCids;
    const n = births.length;
    if (n === 0) return;
    this.ensureCap(world.nextCid + 16);
    const kindsOn = world.cfg.kinds === true;
    const toughOn = kindsOn && (world.cfg.crack ?? 0) > 0 && world.cfg.toughness === true;

    for (let i = 0; i < n; i++) {
      const slot = births[i];
      if (!world.alive[slot]) continue;
      const childCid = world.cid[slot];
      const parentCid = parents[i];
      const pNodeId =
        parentCid > 0 && parentCid < this.cidToNode.length && this.cidToNode[parentCid] >= 0
          ? this.cidToNode[parentCid]
          : 0;
      const pNode = this.nodes[pNodeId];

      let rootKind = 0;
      let rootTough = 0;
      if (world.mother[slot] < 0) {
        rootKind = kindsOn ? world.kind[slot] : 0;
        rootTough = toughOn ? world.tough[slot] : 0;
      } else if (parentCid > 0 && parentCid < this.cidToRootMeta.length) {
        const meta = this.cidToRootMeta[parentCid];
        rootKind = meta & 3;
        rootTough = (meta >>> 2) & 3;
      }
      this.cidToRootMeta[childCid] = (rootKind & 3) | ((rootTough & 3) << 2);

      const g = this.extractBirthGenotype(world, slot, rootKind, rootTough);
      const gid = genotypeId2d(g);
      if (gid === pNode.gid) {
        this.cidToNode[childCid] = pNodeId;
      } else {
        // Every independent mutation birth creates its own distinct LineageNode2d (`originId`)!
        const nextId = this.nodes.length;
        this.nodes.push({
          nodeId: nextId,
          parentNodeId: pNodeId,
          gid,
          expressedGid: expressedGenotypeId2d(g),
          genotype: g,
          originStep: world.step,
          originCid: childCid,
          depth: pNode.depth + 1,
        });
        this.gidsSeen.add(gid);
        this.cidToNode[childCid] = nextId;
      }
    }
  }

  nodeIdOfCid(cid: number): number {
    return cid > 0 && cid < this.cidToNode.length && this.cidToNode[cid] >= 0 ? this.cidToNode[cid] : 0;
  }

  /** Complete ancestor chain `[0, ..., parentNodeId]` of `nodeId` (excluding `nodeId` itself), from founder to immediate parent. */
  ancestorNodesOf(nodeId: number): LineageNode2d[] {
    const chain: LineageNode2d[] = [];
    let cur = this.nodes[nodeId]?.parentNodeId ?? -1;
    while (cur >= 0) {
      const node = this.nodes[cur];
      chain.push(node);
      cur = node.parentNodeId;
    }
    chain.reverse();
    return chain;
  }
}

// ---------------------------------------------------------------------------------------------------- O(2)-invariant 2D morphology & bond-graph distance

const MATCH_RADIUS_D = 1.6;
const INV_SORT_EPS = 1e-9;
const INV_EXPAND_EPS = 1e-6;

function cmpInvDesc(a: number, b: number): number {
  const d = b - a;
  return Math.abs(d) <= INV_SORT_EPS ? 0 : d;
}

export function hungarianMaxWeight(n: number, m: number, weights: Float64Array, assignmentOut?: Int32Array): number {
  if (n === 0 || m === 0) return 0;
  const transposed = n > m;
  const rows = transposed ? m : n;
  const cols = transposed ? n : m;

  let maxW = 0;
  for (let i = 0; i < n * m; i++) if (weights[i] > maxW) maxW = weights[i];
  if (maxW <= 0) {
    if (assignmentOut) assignmentOut.fill(-1);
    return 0;
  }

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
      for (let j = 1; j <= cols; j++) {
        if (used[j]) continue;
        const w = transposed ? weights[(j - 1) * m + (i0 - 1)] : weights[(i0 - 1) * m + (j - 1)];
        const cost = maxW - w;
        const cur = cost - u[i0] - v[j];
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

  if (assignmentOut) assignmentOut.fill(-1);
  let total = 0;
  for (let j = 1; j <= cols; j++) {
    const i = p[j];
    if (i > 0) {
      const r = transposed ? j - 1 : i - 1;
      const c = transposed ? i - 1 : j - 1;
      total += weights[r * m + c];
      if (assignmentOut && r < assignmentOut.length) assignmentOut[r] = c;
    }
  }
  return total;
}

function makeO2(theta: number, refl: 1 | -1): [number, number, number, number] {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return refl === 1 ? [c, -s, s, c] : [c, s, s, -c];
}

function collectMaxRadiusAngles2d(pos: Float64Array, n: number): number[] {
  let maxR = 0;
  for (let i = 0; i < n; i++) {
    const r = Math.hypot(pos[2 * i], pos[2 * i + 1]);
    if (r > maxR) maxR = r;
  }
  if (maxR < 1e-7) return [0];
  const out: { r: number; ang: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = pos[2 * i], y = pos[2 * i + 1];
    const r = Math.hypot(x, y);
    if (r >= maxR - INV_EXPAND_EPS && r > 1e-7) {
      out.push({ r, ang: Math.atan2(y, x) });
    }
  }
  out.sort((a, b) => cmpInvDesc(a.r, b.r));
  return out.length > 0 ? out.slice(0, 8).map((e) => e.ang) : [0];
}

function procrustesO2(
  posA: Float64Array,
  n: number,
  posB: Float64Array,
  assign: Int32Array,
  refl: 1 | -1,
  fallbackTheta: number,
): number {
  let dot = 0;
  let cross = 0;
  for (let i = 0; i < n; i++) {
    const j = assign[i];
    if (j < 0) continue;
    const ax = posA[2 * i];
    const ay = refl === 1 ? posA[2 * i + 1] : -posA[2 * i + 1];
    const bx = posB[2 * j];
    const by = posB[2 * j + 1];
    dot += ax * bx + ay * by;
    cross += ax * by - ay * bx;
  }
  return Math.hypot(dot, cross) > 1e-10 ? Math.atan2(cross, dot) : fallbackTheta;
}

function directedMorphDistance2d(
  a: Pick<GrownBody2d, 'cells' | 'pos'>,
  b: Pick<GrownBody2d, 'cells' | 'pos'>,
): number {
  const n = a.cells;
  const m = b.cells;
  const maxN = Math.max(n, m);
  if (maxN === 0) return 0;
  if (n === 1 && m === 1) return 0;

  const angsA = collectMaxRadiusAngles2d(a.pos, n);
  const angsB = collectMaxRadiusAngles2d(b.pos, m);
  const cands: { theta: number; refl: 1 | -1; g: number }[] = [];
  const K_GRID = 72;
  const baseA = angsA[0];
  const baseB = angsB[0];
  for (const refl of [1, -1] as const) {
    const anchorOffsets = new Set<number>();
    for (let k = 0; k < K_GRID; k++) {
      anchorOffsets.add(baseB - refl * baseA + (2 * Math.PI * k) / K_GRID);
    }
    for (const aa of angsA) {
      for (const ab of angsB) {
        anchorOffsets.add(ab - refl * aa);
      }
    }
    for (const theta of anchorOffsets) {
      const [r0, r1, r2, r3] = makeO2(theta, refl);
      let g = 0;
      for (let i = 0; i < n; i++) {
        const rx = r0 * a.pos[2 * i] + r1 * a.pos[2 * i + 1];
        const ry = r2 * a.pos[2 * i] + r3 * a.pos[2 * i + 1];
        let best = 0;
        for (let j = 0; j < m; j++) {
          const d = Math.hypot(rx - b.pos[2 * j], ry - b.pos[2 * j + 1]);
          if (d < MATCH_RADIUS_D) {
            const s = 1 - d / MATCH_RADIUS_D;
            if (s > best) best = s;
          }
        }
        g += best;
      }
      cands.push({ theta, refl, g });
    }
  }

  cands.sort((x, y) => cmpInvDesc(x.g, y.g));
  let keep = Math.min(14, cands.length);
  if (keep > 0 && keep < cands.length) {
    const piv = cands[keep - 1].g;
    while (keep < cands.length && cands[keep].g >= piv - INV_EXPAND_EPS) keep++;
  }

  const simMat = new Float64Array(n * m);
  const assign = new Int32Array(n);
  const evalHungarian = (theta: number, refl: 1 | -1, outAssign?: Int32Array): number => {
    const [r0, r1, r2, r3] = makeO2(theta, refl);
    for (let i = 0; i < n; i++) {
      const rx = r0 * a.pos[2 * i] + r1 * a.pos[2 * i + 1];
      const ry = r2 * a.pos[2 * i] + r3 * a.pos[2 * i + 1];
      for (let j = 0; j < m; j++) {
        const d = Math.hypot(rx - b.pos[2 * j], ry - b.pos[2 * j + 1]);
        simMat[i * m + j] = d < MATCH_RADIUS_D ? 1 - d / MATCH_RADIUS_D : 0;
      }
    }
    return hungarianMaxWeight(n, m, simMat, outAssign);
  };

  let bestMatch = 0;
  for (let k = 0; k < keep; k++) {
    const refl = cands[k].refl;
    let curTheta = cands[k].theta;
    let curVal = evalHungarian(curTheta, refl, assign);
    if (curVal > bestMatch) bestMatch = curVal;

    for (let it = 0; it < 2; it++) {
      const pTheta = procrustesO2(a.pos, n, b.pos, assign, refl, curTheta);
      const pVal = evalHungarian(pTheta, refl, assign);
      if (pVal > curVal + 1e-12) {
        curTheta = pTheta;
        curVal = pVal;
        if (curVal > bestMatch) bestMatch = curVal;
      } else {
        break;
      }
    }

    for (const stepRad of [0.025, 0.006, 0.0015]) {
      for (let it = 0; it < 3; it++) {
        let improved = false;
        for (const dir of [-1, 1]) {
          const candTheta = curTheta + dir * stepRad;
          const v = evalHungarian(candTheta, refl);
          if (v > curVal + 1e-12) {
            curVal = v;
            curTheta = candTheta;
            improved = true;
          }
        }
        if (curVal > bestMatch) bestMatch = curVal;
        if (!improved) break;
      }
    }
  }

  return Math.max(0, Math.min(1, 1 - bestMatch / maxN));
}

export function morphDistance2d(
  a: Pick<GrownBody2d, 'cells' | 'pos'>,
  b: Pick<GrownBody2d, 'cells' | 'pos'>,
): number {
  if (a.cells === 0 && b.cells === 0) return 0;
  if (a.cells === 0 || b.cells === 0) return 1;
  return 0.5 * (directedMorphDistance2d(a, b) + directedMorphDistance2d(b, a));
}

export function graphMorphDistance2d(
  a: Pick<GrownBody2d, 'cells' | 'edges'>,
  b: Pick<GrownBody2d, 'cells' | 'edges'>,
): number {
  const n = a.cells;
  const m = b.cells;
  if (n === 0 && m === 0) return 0;
  if (n === 0 || m === 0) return 1;
  if (n === 1 && m === 1) return 0;

  const profile = (cells: number, edges: [number, number][]): { deg: Int32Array; sortedDist: Int32Array[] } => {
    const adj: number[][] = Array.from({ length: cells }, () => []);
    for (const [u, v] of edges) {
      if (u >= 0 && u < cells && v >= 0 && v < cells && u !== v) {
        adj[u].push(v);
        adj[v].push(u);
      }
    }
    const deg = new Int32Array(cells);
    const sortedDist: Int32Array[] = [];
    const dist = new Int32Array(cells);
    const q = new Int32Array(cells);
    for (let src = 0; src < cells; src++) {
      deg[src] = adj[src].length;
      dist.fill(cells + 4);
      dist[src] = 0;
      let head = 0, tail = 0;
      q[tail++] = src;
      while (head < tail) {
        const u = q[head++];
        const nextD = dist[u] + 1;
        for (const nb of adj[u]) {
          if (dist[nb] > nextD) {
            dist[nb] = nextD;
            q[tail++] = nb;
          }
        }
      }
      const row = Int32Array.from(dist);
      row.sort();
      sortedDist.push(row);
    }
    return { deg, sortedDist };
  };

  const pa = profile(n, a.edges);
  const pb = profile(m, b.edges);
  const maxN = Math.max(n, m);
  const simMat = new Float64Array(n * m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const degSim = 1 / (1 + 0.5 * Math.abs(pa.deg[i] - pb.deg[j]));
      const minLen = Math.min(n, m);
      let dDiff = Math.abs(n - m);
      for (let k = 0; k < minLen; k++) {
        dDiff += Math.abs(pa.sortedDist[i][k] - pb.sortedDist[j][k]) / Math.max(1, maxN - 1);
      }
      const pathSim = Math.max(0, 1 - dDiff / Math.max(1, maxN));
      simMat[i * m + j] = 0.5 * degSim + 0.5 * pathSim;
    }
  }
  const matched = hungarianMaxWeight(n, m, simMat);
  return Math.max(0, Math.min(1, 1 - matched / maxN));
}

// ---------------------------------------------------------------------------------------------------- Gate 1: isolated growth & gait/capture assay (EXACT physics)

/**
 * Set ground food across EVERY tile of `world` to the exact same uniform constant (drawing from / returning excess to
 * `world.reservoir` so `residual === 0` holds at every step) and clear `world.scent` / `scentHi` to exact zero.
 * Running this immediately before `world.stepOnce()` ensures `commands()` sees `scentSlope === [0, 0]` everywhere and
 * `eat()` sees uniform tile food everywhere, even when `baseCfg.patchEvery` and `baseCfg.scentIters` remain unmodified!
 */
export function levelUniformScentFreeFood2d(world: SoftRoamWorld, targetPerTile: number): void {
  for (let i = 0; i < world.n; i++) {
    world.reservoir += world.food[i];
    world.food[i] = 0;
  }
  const uniformPerTile = Math.max(0, Math.min(targetPerTile, Math.floor(world.reservoir / Math.max(1, world.n))));
  if (uniformPerTile > 0) {
    for (let i = 0; i < world.n; i++) {
      world.food[i] = uniformPerTile;
    }
    world.reservoir -= uniformPerTile * world.n;
  }
  world.clearScent();
}

export function extractBodyGeometry2d(
  world: SoftRoamWorld,
  focalBody: number,
): Omit<GrownBody2d, 'releases' | 'settled' | 'healthError' | 'grownWorld' | 'focalBody'> {
  const slots: number[] = [];
  for (let c = 0; c < world.cap; c++) {
    if (world.alive[c] && world.body[c] === focalBody) slots.push(c);
  }
  slots.sort((a, b) => world.cid[a] - world.cid[b]);
  const k = slots.length;
  if (k === 0) {
    return {
      cells: 0,
      pos: new Float64Array(0),
      kinds: new Uint8Array(0),
      edges: [],
      edgeRests: [],
      spanMajorD: 0,
      spanMinorD: 0,
      diameterD: 0,
    };
  }

  const slotToIdx = new Map<number, number>();
  slots.forEach((s, idx) => slotToIdx.set(s, idx));
  const adj: number[][] = Array.from({ length: k }, () => []);
  const edgeMap = new Map<number, number>();
  const addEdge = (ia: number, ib: number, restUnits: number): void => {
    const lo = Math.min(ia, ib), hi = Math.max(ia, ib);
    const key = lo * k + hi;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, restUnits / SOFT_U);
      adj[lo].push(hi);
      adj[hi].push(lo);
    }
  };
  for (let i = 0; i < k; i++) {
    const s = slots[i];
    const m = world.mother[s];
    if (m >= 0) {
      const im = slotToIdx.get(m);
      if (im !== undefined) addEdge(i, im, SOFT_U);
    }
    for (let b = 0; b < 4; b++) {
      const p = world.braceTo[s * 4 + b];
      if (p >= 0) {
        const ip = slotToIdx.get(p);
        if (ip !== undefined) addEdge(i, ip, world.braceRest[s * 4 + b]);
      }
    }
  }

  const ux = new Float64Array(k);
  const uy = new Float64Array(k);
  const seen = new Uint8Array(k);
  const q: number[] = [0];
  seen[0] = 1;
  ux[0] = world.x[slots[0]];
  uy[0] = world.y[slots[0]];
  while (q.length > 0) {
    const u = q.shift()!;
    const su = slots[u];
    for (const v of adj[u]) {
      if (seen[v]) continue;
      seen[v] = 1;
      const sv = slots[v];
      ux[v] = ux[u] + world.dlt(world.x[su], world.x[sv]);
      uy[v] = uy[u] + world.dlt(world.y[su], world.y[sv]);
      q.push(v);
    }
  }
  for (let i = 0; i < k; i++) {
    if (!seen[i]) {
      ux[i] = ux[0] + world.dlt(world.x[slots[0]], world.x[slots[i]]);
      uy[i] = uy[0] + world.dlt(world.y[slots[0]], world.y[slots[i]]);
    }
  }

  let cx = 0, cy = 0;
  for (let i = 0; i < k; i++) {
    cx += ux[i];
    cy += uy[i];
  }
  cx /= k;
  cy /= k;

  const pos = new Float64Array(2 * k);
  const kinds = new Uint8Array(k);
  let cxx = 0, cyy = 0, cxy = 0;
  for (let i = 0; i < k; i++) {
    const px = (ux[i] - cx) / SOFT_U;
    const py = (uy[i] - cy) / SOFT_U;
    pos[2 * i] = px;
    pos[2 * i + 1] = py;
    kinds[i] = world.kind[slots[i]];
    cxx += px * px;
    cyy += py * py;
    cxy += px * py;
  }
  cxx /= k;
  cyy /= k;
  cxy /= k;
  const tr = cxx + cyy;
  const disc = Math.sqrt(Math.max(0, (cxx - cyy) * (cxx - cyy) + 4 * cxy * cxy));
  const lam1 = Math.max(0, 0.5 * (tr + disc));
  const lam2 = Math.max(0, 0.5 * (tr - disc));

  let maxDiam = 1.0;
  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      const d = Math.hypot(pos[2 * i] - pos[2 * j], pos[2 * i + 1] - pos[2 * j + 1]) + 1.0;
      if (d > maxDiam) maxDiam = d;
    }
  }

  const edges: [number, number][] = [];
  const edgeRests: number[] = [];
  for (const [ek, rest] of [...edgeMap.entries()].sort((a, b) => a[0] - b[0])) {
    const lo = Math.floor(ek / k);
    const hi = ek - lo * k;
    edges.push([lo, hi]);
    edgeRests.push(rest);
  }

  return {
    cells: k,
    pos,
    kinds,
    edges,
    edgeRests,
    spanMajorD: 2 * Math.sqrt(lam1),
    spanMinorD: 2 * Math.sqrt(lam2),
    diameterD: maxDiam,
  };
}

/**
 * Gate 1 (Part A): Grow 1 founder of `genotype` alone in an unobstructed, well-fed tank using the
 * EXACT same `SoftRoamConfig` rules as the run (`size`, `matter`, `maxCells`, `life`, `flow`, `kinds`,
 * `pulse`, `scentIters`, `scentGain`, and all new physics keys preserved identically; only copy-error
 * mutation rates zeroed so `X`'s own genotype develops without mutating away, and newly released
 * daughters culled via `world.cullBody()`).
 */
export function growAlone2d(
  genotype: Genotype2d,
  baseCfg: SoftRoamConfig,
  maxSteps = 2200,
): GrownBody2d {
  const assayCfg: SoftRoamConfig = {
    ...baseCfg,
    seed: 918273,
    mut: 0,
    planMut: 0,
    ...(baseCfg.pulse ? { pulseMut: 0 } : {}),
  };

  const world = new SoftRoamWorld(assayCfg);
  const tileFoodTarget = Math.max(4, Math.min(24, Math.floor((world.total - 8 * assayCfg.birthStore) / Math.max(1, 2 * world.n))));
  levelUniformScentFreeFood2d(world, tileFoodTarget);
  const sanitizedPlan = sanitizeRawPlanForConfig2d(genotype.rawPlan, assayCfg);
  const pid = world.addPlan(sanitizedPlan);

  const center = (world.size >> 1) * SOFT_U + (SOFT_U >> 1);
  const rootSlot = world.found(center, center, genotype.genes, 1, 2 * assayCfg.birthStore - 1, pid);
  if (rootSlot < 0) {
    throw new Error('growAlone2d: failed to place focal founder');
  }
  const focalRootCid = world.cid[rootSlot];
  if (assayCfg.kinds) {
    let rk = genotype.rootKind;
    if (assayCfg.leaf === undefined && rk === KIND_LEAF) rk = KIND_PLAIN;
    world.kind[rootSlot] = rk;
    if ((assayCfg.crack ?? 0) > 0 && assayCfg.toughness) world.tough[rootSlot] = genotype.rootTough;
  }
  if (assayCfg.depth) {
    const lv = Math.min(assayCfg.depth - 1, Math.floor((genotype.lift * assayCfg.depth) / 256));
    world.setLevel(rootSlot, lv, genotype.lift);
  }
  if (assayCfg.pulse) {
    world.setPulse(rootSlot, genotype.pulseW.length === PULSE_W ? genotype.pulseW : softPulseStill());
  }

  let stableSteps = 0;
  let lastExactSig = '';
  let settled = false;
  let healthError: string | null = null;

  for (let st = 0; st < maxSteps; st++) {
    levelUniformScentFreeFood2d(world, tileFoodTarget);
    const err = stepCheckedOnce2d(world, 'growAlone2d', (st & 127) === 127);
    if (err !== null) {
      healthError = err;
      break;
    }

    // Focal root must remain alive; never switch identity to a fragment or released daughter if root dies.
    let rootNow = -1;
    for (let c = 0; c < world.cap; c++) {
      if (world.alive[c] && world.cid[c] === focalRootCid) {
        rootNow = c;
        break;
      }
    }
    if (rootNow < 0) {
      return {
        cells: 0,
        pos: new Float64Array(0),
        kinds: new Uint8Array(0),
        edges: [],
        edgeRests: [],
        releases: world.releases,
        settled: false,
        healthError,
        spanMajorD: 0,
        spanMinorD: 0,
        diameterD: 0,
        grownWorld: null,
        focalBody: -1,
      };
    }
    const focalBody = world.body[rootNow];

    // Cull only newly released non-focal bodies (`body !== focalBody`).
    const toCull = new Set<number>();
    for (let c = 0; c < world.cap; c++) {
      if (world.alive[c] && world.body[c] !== focalBody) {
        toCull.add(world.body[c]);
      }
    }
    for (const lbl of toCull) world.cullBody(lbl);

    // Require exact cell `cid` identity + lattice `(gx, gy, mode)` stability AND zero active keep modes for 250 consecutive steps.
    const memberTuples: string[] = [];
    let activeKeepModes = 0;
    const memberSlots: number[] = [];
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c] || world.body[c] !== focalBody) continue;
      memberSlots.push(c);
      const m = world.mode[c];
      if ((sanitizedPlan[m] & 15) < 4) activeKeepModes++;
    }
    memberSlots.sort((a, b) => world.cid[a] - world.cid[b]);
    for (const c of memberSlots) {
      memberTuples.push(`${world.cid[c]}:${world.gx[c]},${world.gy[c]},${world.mode[c]}`);
    }
    const exactSig = memberTuples.join('|');
    if (activeKeepModes === 0 && exactSig === lastExactSig) {
      stableSteps++;
    } else {
      lastExactSig = exactSig;
      stableSteps = 0;
    }
    if (stableSteps >= 250) {
      settled = true;
      break;
    }
  }

  try {
    world.checkInvariants();
  } catch (err) {
    healthError ??= `growAlone2d final checkInvariants: ${err instanceof Error ? err.message : String(err)}`;
  }

  let focalBody = -1;
  for (let c = 0; c < world.cap; c++) {
    if (world.alive[c] && world.cid[c] === focalRootCid) {
      focalBody = world.body[c];
      break;
    }
  }
  if (focalBody < 0 || healthError !== null) {
    return {
      cells: 0,
      pos: new Float64Array(0),
      kinds: new Uint8Array(0),
      edges: [],
      edgeRests: [],
      releases: world.releases,
      settled: false,
      healthError,
      spanMajorD: 0,
      spanMinorD: 0,
      diameterD: 0,
      grownWorld: null,
      focalBody: -1,
    };
  }

  const geom = extractBodyGeometry2d(world, focalBody);
  return {
    ...geom,
    releases: world.releases,
    settled: settled && geom.cells > 0,
    healthError: null,
    grownWorld: world,
    focalBody,
  };
}

function measureSingleBodyMotion2d(
  startWorld: SoftRoamWorld,
  burnInSteps: number,
  measureSteps: number,
): { netDispTiles: number; flexRms: number; flexOscillations: number; intact: boolean; healthError: string | null } {
  const world = startWorld.clone();
  const tileFoodTarget = Math.max(
    4,
    Math.min(24, Math.floor((world.total - 8 * world.cfg.birthStore) / Math.max(1, 2 * world.n))),
  );

  levelUniformScentFreeFood2d(world, tileFoodTarget);

  const focalCids = new Set<number>();
  for (let c = 0; c < world.cap; c++) {
    if (world.alive[c]) focalCids.add(world.cid[c]);
  }
  if (focalCids.size === 0) {
    return { netDispTiles: 0, flexRms: 0, flexOscillations: 0, intact: false, healthError: null };
  }

  const verifyFocalIntactAndCullReleases = (): boolean => {
    let focalBody = -1;
    let aliveFocal = 0;
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c]) continue;
      if (focalCids.has(world.cid[c])) {
        aliveFocal++;
        if (focalBody < 0) focalBody = world.body[c];
        else if (world.body[c] !== focalBody) return false;
      }
    }
    if (aliveFocal !== focalCids.size || focalBody < 0) return false;
    const extraBodies = new Set<number>();
    let focalBodyCount = 0;
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c]) continue;
      if (world.body[c] === focalBody) focalBodyCount++;
      else extraBodies.add(world.body[c]);
    }
    for (const lbl of extraBodies) world.cullBody(lbl);
    return focalBodyCount === focalCids.size;
  };

  for (let st = 0; st < burnInSteps; st++) {
    levelUniformScentFreeFood2d(world, tileFoodTarget);
    const err = stepCheckedOnce2d(world, 'gaitBurnIn', st === burnInSteps - 1);
    if (err !== null) {
      return { netDispTiles: 0, flexRms: 0, flexOscillations: 0, intact: false, healthError: err };
    }
    if (!verifyFocalIntactAndCullReleases()) {
      return { netDispTiles: 0, flexRms: 0, flexOscillations: 0, intact: false, healthError: null };
    }
  }

  const k = focalCids.size;
  const prevPosByCid = new Map<number, [number, number]>();
  for (let c = 0; c < world.cap; c++) {
    if (world.alive[c]) prevPosByCid.set(world.cid[c], [world.x[c], world.y[c]]);
  }

  let comDxUnits = 0;
  let comDyUnits = 0;
  const spreadSeries: number[] = [];

  for (let st = 0; st < measureSteps; st++) {
    levelUniformScentFreeFood2d(world, tileFoodTarget);
    const err = stepCheckedOnce2d(world, 'gaitMeasure', (st & 127) === 127 || st === measureSteps - 1);
    if (err !== null) {
      return { netDispTiles: 0, flexRms: 0, flexOscillations: 0, intact: false, healthError: err };
    }
    if (!verifyFocalIntactAndCullReleases()) {
      return { netDispTiles: 0, flexRms: 0, flexOscillations: 0, intact: false, healthError: null };
    }

    let stepDx = 0;
    let stepDy = 0;
    let fb = -1;
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c]) continue;
      const cid = world.cid[c];
      const prev = prevPosByCid.get(cid)!;
      stepDx += world.dlt(prev[0], world.x[c]);
      stepDy += world.dlt(prev[1], world.y[c]);
      prev[0] = world.x[c];
      prev[1] = world.y[c];
      fb = world.body[c];
    }
    comDxUnits += stepDx / k;
    comDyUnits += stepDy / k;

    if (k >= 2 && fb >= 0) {
      const g = extractBodyGeometry2d(world, fb);
      let rms2 = 0;
      for (let i = 0; i < g.cells; i++) {
        rms2 += g.pos[2 * i] * g.pos[2 * i] + g.pos[2 * i + 1] * g.pos[2 * i + 1];
      }
      spreadSeries.push(Math.sqrt(rms2 / Math.max(1, g.cells)));
    }
  }

  const netDispTiles = Math.hypot(comDxUnits, comDyUnits) / SOFT_U;
  let flexRms = 0;
  let flexOscillations = 0;
  if (spreadSeries.length >= 16) {
    const meanS = spreadSeries.reduce((a, b) => a + b, 0) / spreadSeries.length;
    let sumSq = 0;
    let lastSign = 0;
    for (const s of spreadSeries) {
      const diff = s - meanS;
      sumSq += diff * diff;
      if (Math.abs(diff) >= 0.03) {
        const sg = diff > 0 ? 1 : -1;
        if (lastSign !== 0 && sg !== lastSign) flexOscillations++;
        lastSign = sg;
      }
    }
    flexRms = Math.sqrt(sumSq / spreadSeries.length);
  }

  return { netDispTiles, flexRms, flexOscillations, intact: true, healthError: null };
}

function measurePreyCapture2d(
  grownWorld: SoftRoamWorld,
  targetCfg: SoftRoamConfig,
  steps = 240,
): { drained: number; intact: boolean; healthError: string | null } {
  if ((targetCfg.drain ?? 0) <= 0 && (targetCfg.jawPinch ?? 0) <= 0) return { drained: 0, intact: true, healthError: null };
  // Build directly from `targetCfg` so keys deleted in `ablatedCfg` stay deleted (never resurrected from `grownWorld.cfg`).
  const assayCfg: SoftRoamConfig = {
    ...targetCfg,
    seed: 774411,
    size: grownWorld.cfg.size,
    matter: grownWorld.cfg.matter,
    maxCells: grownWorld.cfg.maxCells,
    mut: 0,
    planMut: 0,
    ...(targetCfg.pulse ? { pulseMut: 0 } : {}),
  };
  const world = grownWorld.clone(assayCfg);
  const tileFoodTarget = Math.max(
    2,
    Math.min(12, Math.floor((world.total - 40 * assayCfg.birthStore) / Math.max(1, 2 * world.n))),
  );
  levelUniformScentFreeFood2d(world, tileFoodTarget);
  const restPid = world.addPlan(Array.from({ length: PLAN_MODES }, (_, m) => planEntry(PLAN_REST, 0, m)));

  const span = world.span;
  const halfSpan = span >> 1;
  const unsealedSince = (world.step - (assayCfg.seal ?? 1000) - 16) >>> 0;
  let refX = -1;
  let refY = -1;
  let sumDx = 0;
  let sumDy = 0;
  const focalCids = new Set<number>();
  for (let c = 0; c < world.cap; c++) {
    if (world.alive[c] && world.fam[c] === 1) {
      world.since[c] = unsealedSince;
      if (refX < 0) {
        refX = world.x[c];
        refY = world.y[c];
      } else {
        let dx = world.x[c] - refX;
        let dy = world.y[c] - refY;
        if (dx > halfSpan) dx -= span;
        else if (dx < -halfSpan) dx += span;
        if (dy > halfSpan) dy -= span;
        else if (dy < -halfSpan) dy += span;
        sumDx += dx;
        sumDy += dy;
      }
      focalCids.add(world.cid[c]);
    }
  }
  const cx = refX >= 0 ? refX + Math.round(sumDx / Math.max(1, focalCids.size)) : (world.size >> 1) * SOFT_U;
  const cy = refY >= 0 ? refY + Math.round(sumDy / Math.max(1, focalCids.size)) : cx;
  const preyCids = new Set<number>();
  let famIdx = 50;
  for (const [ringR, phase] of [
    [3.5 * SOFT_U, 0],
    [5.5 * SOFT_U, Math.PI / 12],
  ] as const) {
    for (let i = 0; i < 12; i++) {
      const ang = (2 * Math.PI * i) / 12 + phase;
      const px = ((Math.round(cx + ringR * Math.cos(ang)) % span) + span) % span;
      const py = ((Math.round(cy + ringR * Math.sin(ang)) % span) + span) % span;
      const p = world.found(px, py, [0, 32, 0, 0, 0], famIdx++, 2 * assayCfg.birthStore - 1, restPid);
      if (p >= 0) {
        world.since[p] = unsealedSince;
        preyCids.add(world.cid[p]);
      }
    }
  }

  let focalCaptured = 0;
  for (let st = 0; st < steps; st++) {
    const drainedBefore = world.drained;
    const err = stepCheckedOnce2d(world, 'captureAssay', (st & 127) === 127 || st === steps - 1);
    if (err !== null) {
      return { drained: 0, intact: false, healthError: err };
    }
    // Require all original focal cells to remain alive in ONE connected body (no fragmentation or extra kept cells),
    // cull any newly released fam=1 daughters immediately so descendants never feed, and attribute drainage ONLY when
    // every `events.feeds` taker is in `focalCids` and prey is in `preyCids`!
    let focalBody = -1;
    let aliveFocal = 0;
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c]) continue;
      if (focalCids.has(world.cid[c])) {
        aliveFocal++;
        if (focalBody < 0) focalBody = world.body[c];
        else if (world.body[c] !== focalBody) return { drained: 0, intact: false, healthError: null };
      }
    }
    if (aliveFocal !== focalCids.size || focalBody < 0) {
      return { drained: 0, intact: false, healthError: null };
    }
    let focalBodyMembers = 0;
    const releasedDaughterBodies = new Set<number>();
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c]) continue;
      if (world.body[c] === focalBody) focalBodyMembers++;
      else if (world.fam[c] === 1) releasedDaughterBodies.add(world.body[c]);
    }
    for (const lbl of releasedDaughterBodies) world.cullBody(lbl);
    if (focalBodyMembers !== focalCids.size) {
      return { drained: 0, intact: false, healthError: null };
    }

    const stepDelta = world.drained - drainedBefore;
    if (stepDelta > 0) {
      const allFocalOnPrey =
        world.events.feeds.length > 0 &&
        world.events.feeds.every((f) => focalCids.has(f.mc) && preyCids.has(f.pc));
      if (allFocalOnPrey) focalCaptured += stepDelta;
    }
  }
  return {
    drained: focalCaptured,
    intact: true,
    healthError: null,
  };
}

/**
 * Gate 1 (Part B): Measure zero-gradient self-propelled 2D locomotion, cyclic flex stroke, and prey capture
 * compared against BOTH an intact 1-cell founder with identical scalar genes & pulse AND an intact ablated adult body.
 */
export function assayBehavior2d(
  grown: GrownBody2d,
  genotype: Genotype2d,
  baseCfg: SoftRoamConfig,
  ablatedCfg: SoftRoamConfig,
): BehaviorAssay2d {
  if (!grown.grownWorld || grown.cells === 0 || grown.healthError !== null) {
    return {
      netDispTiles: 0,
      dispBodyLengths: 0,
      speedGainOverSpeck: 0,
      speedGainOverAblated: 0,
      flexRms: 0,
      flexOscillations: 0,
      captureDrained: 0,
      captureGainOverAblated: 0,
      intact: false,
      healthError: grown.healthError,
      activeGait: false,
      activeCapture: false,
      activeBehavior: false,
    };
  }

  const motion = measureSingleBodyMotion2d(grown.grownWorld, 100, 400);

  const speckGenotype: Genotype2d = {
    ...makeFounderGenotype2d(baseCfg, genotype.genes),
    lift: genotype.lift,
    pulseW: genotype.pulseW,
    pulseKey: genotype.pulseKey,
  };
  const speckGrown = growAlone2d(speckGenotype, baseCfg, 300);
  const speckMotion = speckGrown.grownWorld
    ? measureSingleBodyMotion2d(speckGrown.grownWorld, 50, 400)
    : { netDispTiles: 0, flexRms: 0, flexOscillations: 0, intact: false, healthError: speckGrown.healthError };

  // Build directly from `ablatedCfg` so deleted optional keys remain deleted!
  const ablatedWorldCfg: SoftRoamConfig = {
    ...ablatedCfg,
    seed: grown.grownWorld.cfg.seed,
    size: grown.grownWorld.cfg.size,
    matter: grown.grownWorld.cfg.matter,
    maxCells: grown.grownWorld.cfg.maxCells,
    mut: 0,
    planMut: 0,
    ...(ablatedCfg.pulse ? { pulseMut: 0 } : {}),
  };
  const ablatedMotion = measureSingleBodyMotion2d(grown.grownWorld.clone(ablatedWorldCfg), 100, 400);

  const capFocal = grown.cells >= 4 ? measurePreyCapture2d(grown.grownWorld, baseCfg, 240) : { drained: 0, intact: true, healthError: null };
  const capAblated = grown.cells >= 4 ? measurePreyCapture2d(grown.grownWorld, ablatedCfg, 240) : { drained: 0, intact: true, healthError: null };
  const capSpeck = speckGrown.grownWorld ? measurePreyCapture2d(speckGrown.grownWorld, baseCfg, 240) : { drained: 0, intact: false, healthError: speckGrown.healthError };

  const healthError =
    motion.healthError ??
    speckMotion.healthError ??
    ablatedMotion.healthError ??
    capFocal.healthError ??
    capAblated.healthError ??
    capSpeck.healthError;

  const allMotionControlsIntact = motion.intact && speckMotion.intact && ablatedMotion.intact && healthError === null;
  const allCapControlsIntact = capFocal.intact && capAblated.intact && capSpeck.intact && healthError === null;

  const bodyLenD = Math.max(2.0, grown.diameterD);
  const dispBodyLengths = motion.netDispTiles / bodyLenD;
  const speedGainOverSpeck = allMotionControlsIntact ? motion.netDispTiles - speckMotion.netDispTiles : 0;
  const speedGainOverAblated = allMotionControlsIntact ? motion.netDispTiles - ablatedMotion.netDispTiles : 0;
  const captureGainOverAblated = allCapControlsIntact ? capFocal.drained - Math.max(capAblated.drained, capSpeck.drained) : 0;

  const activeGait =
    allMotionControlsIntact &&
    grown.cells >= 4 &&
    dispBodyLengths >= 3.0 &&
    speedGainOverAblated >= 2.0 &&
    (speedGainOverSpeck >= 2.0 || (motion.flexRms >= 0.05 && motion.flexOscillations >= 4));

  const activeCapture =
    allCapControlsIntact &&
    grown.cells >= 4 &&
    capFocal.drained >= Math.max(60, 1.5 * baseCfg.birthStore) &&
    captureGainOverAblated >= Math.max(40, baseCfg.birthStore);

  return {
    netDispTiles: motion.netDispTiles,
    dispBodyLengths,
    speedGainOverSpeck,
    speedGainOverAblated,
    flexRms: motion.flexRms,
    flexOscillations: motion.flexOscillations,
    captureDrained: capFocal.drained,
    captureGainOverAblated,
    intact: allMotionControlsIntact,
    healthError,
    activeGait,
    activeCapture,
    activeBehavior: activeGait || activeCapture,
  };
}

// ---------------------------------------------------------------------------------------------------- Gate 3 & Gate 4: rare invasion & coexistence

interface TrackedCohortStats2d {
  share: number;
  cells: number;
  bodies: number;
  survivingFounderBodies: number;
  releasedBodies: number;
  distinctReleaseSteps: number;
  totalCells: number;
  totalBodies: number;
}

function stepAndTrackCohort2d(
  world: SoftRoamWorld,
  steps: number,
  cohortFounderByCid: Map<number, number>,
  initStep: number,
  where: string,
): { stats: TrackedCohortStats2d; healthError: string | null } {
  let healthError: string | null = null;
  for (let st = 0; st < steps; st++) {
    const err = stepCheckedOnce2d(world, where, (st & 255) === 255 || st === steps - 1);
    if (err !== null) {
      healthError = err;
      break;
    }
    const births = world.events.births;
    const parents = world.events.birthParentCids;
    for (let i = 0; i < births.length; i++) {
      const fIdx = cohortFounderByCid.get(parents[i]);
      if (fIdx !== undefined) {
        cohortFounderByCid.set(world.cid[births[i]], fIdx);
      }
    }
  }

  let cohortCells = 0;
  let totalCells = 0;
  const allBodies = new Set<number>();
  const cohortBodyRoots = new Map<number, number>();
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c]) continue;
    totalCells++;
    const b = world.body[c];
    allBodies.add(b);
    if (cohortFounderByCid.has(world.cid[c])) {
      cohortCells++;
      const prevRoot = cohortBodyRoots.get(b);
      if (prevRoot === undefined || world.cid[c] < world.cid[prevRoot]) {
        cohortBodyRoots.set(b, c);
      }
    }
  }

  const survivingFounderIds = new Set<number>();
  let releasedBodies = 0;
  const relSteps = new Set<number>();
  for (const [, rootSlot] of cohortBodyRoots) {
    if (world.since[rootSlot] > initStep) {
      releasedBodies++;
      relSteps.add(world.since[rootSlot]);
    } else {
      const fIdx = cohortFounderByCid.get(world.cid[rootSlot]);
      if (fIdx !== undefined) survivingFounderIds.add(fIdx);
    }
  }

  return {
    stats: {
      share: totalCells > 0 ? cohortCells / totalCells : 0,
      cells: cohortCells,
      bodies: cohortBodyRoots.size,
      survivingFounderBodies: survivingFounderIds.size,
      releasedBodies,
      distinctReleaseSteps: relSteps.size,
      totalCells,
      totalBodies: allBodies.size,
    },
    healthError,
  };
}

export function medianOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return (s.length & 1) === 1 ? s[mid] : 0.5 * (s[mid - 1] + s[mid]);
}

function stepEquilibrationChecked2d(world: SoftRoamWorld, eqSteps: number): string | null {
  for (let st = 0; st < eqSteps; st++) {
    const err = stepCheckedOnce2d(world, 'equilibration', (st & 255) === 255 || st === eqSteps - 1);
    if (err !== null) return err;
  }
  return null;
}

/**
 * Gate 3: Actual-resident 5% rare invasion (`minimum 5 bodies`), paired draw-for-draw against an identical
 * 5% own-kind sham (`resident` vs `resident`). Every single step of equilibration and all draws checks `alarms === 0`.
 */
export function runRareInvasion2d(
  baseCfg: SoftRoamConfig,
  resident: Genotype2d,
  invader: Genotype2d,
  opts: {
    seed: number;
    draws?: number;
    eqSteps?: number;
    invSteps?: number;
    founders?: number;
    minDiff?: number;
    minRatio?: number;
    minBodyMult?: number;
  },
): InvasionResult2d {
  const draws = opts.draws ?? 5;
  const eqSteps = opts.eqSteps ?? 3000;
  const invSteps = opts.invSteps ?? 10000;
  const minDiff = opts.minDiff ?? 0.10;
  const minRatio = opts.minRatio ?? 2.0;
  const minBodyMult = opts.minBodyMult ?? 1.5;
  const RARITY_CEIL = 0.085;

  const baseSeed = ((opts.seed * 2654435761) ^ 0x51f2a9c3) >>> 0;
  let arenaScale = 1;
  let mutOffCfg = scaleArenaConfig2d(
    {
      ...baseCfg,
      seed: baseSeed,
      mut: 0,
      planMut: 0,
      ...(baseCfg.pulse ? { pulseMut: 0 } : {}),
    },
    1,
  );

  const baseFounders = opts.founders ?? Math.max(8, Math.round((120 * baseCfg.size * baseCfg.size) / (128 * 128)));
  let eqWorld = foundUniform2d(mutOffCfg, { founders: baseFounders, genotype: resident });
  let eqErr = stepEquilibrationChecked2d(eqWorld, eqSteps);

  const collectBodies = (w: SoftRoamWorld): { labels: number[]; rootCid: Map<number, number>; sizeByLabel: Map<number, number>; liveCells: number } => {
    const sizeByLabel = new Map<number, number>();
    const rootCid = new Map<number, number>();
    let liveCells = 0;
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      liveCells++;
      const b = w.body[c];
      sizeByLabel.set(b, (sizeByLabel.get(b) ?? 0) + 1);
      const prev = rootCid.get(b);
      if (prev === undefined || w.cid[c] < prev) rootCid.set(b, w.cid[c]);
    }
    const labels = [...sizeByLabel.keys()].sort((a, b) => rootCid.get(a)! - rootCid.get(b)!);
    return { labels, rootCid, sizeByLabel, liveCells };
  };

  let eqBodies = collectBodies(eqWorld);
  if (eqErr === null && eqBodies.labels.length >= 16 && eqBodies.labels.length < 64 && mutOffCfg.size <= 128) {
    arenaScale = 2;
    mutOffCfg = scaleArenaConfig2d(
      {
        ...baseCfg,
        seed: baseSeed,
        mut: 0,
        planMut: 0,
        ...(baseCfg.pulse ? { pulseMut: 0 } : {}),
      },
      2,
    );
    eqWorld = foundUniform2d(mutOffCfg, { founders: baseFounders * 4, genotype: resident });
    eqErr = stepEquilibrationChecked2d(eqWorld, eqSteps);
    eqBodies = collectBodies(eqWorld);
  }

  if (eqErr !== null || eqWorld.census().residual !== 0 || eqBodies.liveCells < 40 || eqBodies.labels.length < 60) {
    return {
      pass: false,
      validContest: false,
      healthError: eqErr ?? (eqWorld.census().residual !== 0 ? `equilibration residual ${eqWorld.census().residual}` : null),
      draws,
      wins: 0,
      jointWins: 0,
      arenaSize: mutOffCfg.size,
      cohortBodies: 0,
      medianInitialCellShare: 0,
      medianEffectiveInitialShare: 0,
      medianInvaderShare: 0,
      medianShamShare: 0,
      medianDiff: 0,
      medianGrowthRatio: 0,
      medianBodyMultiplication: 0,
      invaderShares: [],
      shamShares: [],
      reason: eqErr ?? `resident equilibration not viable for <=8.5% 5-body cohort (cells=${eqBodies.liveCells}, bodies=${eqBodies.labels.length})`,
    };
  }

  const targetCohortBodies = Math.max(5, Math.round(0.05 * eqBodies.labels.length));
  const canRelease = hasReachableRelease2d(invader.rawPlan, baseCfg);
  const sanitizedInvaderPlan = sanitizeRawPlanForConfig2d(invader.rawPlan, mutOffCfg);

  const initCellShares: number[] = [];
  const effInitShares: number[] = [];
  const invShares: number[] = [];
  const shamShares: number[] = [];
  const diffs: number[] = [];
  const ratios: number[] = [];
  const bodyMults: number[] = [];
  let wins = 0;
  let jointWins = 0;
  let allDrawsViable = true;
  let healthError: string | null = null;
  let failReason: string | undefined;

  for (let dIdx = 0; dIdx < draws; dIdx++) {
    const drawSeed = (mutOffCfg.seed + Math.imul(dIdx + 1, 0x9e3779b1)) >>> 0;
    const drawCfg: SoftRoamConfig = { ...mutOffCfg, seed: drawSeed };

    const ranked = [...eqBodies.labels].sort((la, lb) => {
      const ca = eqBodies.rootCid.get(la)!;
      const cb = eqBodies.rootCid.get(lb)!;
      const ha = roamHash(drawSeed, dIdx + 1, ca, 901);
      const hb = roamHash(drawSeed, dIdx + 1, cb, 901);
      return ha - hb || ca - cb;
    });

    const selected: number[] = [];
    let removedCells = 0;
    for (const lbl of ranked) {
      if (selected.length >= targetCohortBodies) break;
      const bSz = eqBodies.sizeByLabel.get(lbl) ?? 1;
      const nextPlaced = selected.length + 1;
      const nextTotalCells = eqBodies.liveCells - (removedCells + bSz) + nextPlaced;
      if (nextTotalCells <= nextPlaced) continue;
      if (nextPlaced / nextTotalCells > RARITY_CEIL) continue;
      selected.push(lbl);
      removedCells += bSz;
    }

    const bodyShare = selected.length / eqBodies.labels.length;
    if (selected.length < 5 || bodyShare > RARITY_CEIL) {
      return {
        pass: false,
        validContest: false,
        healthError: null,
        draws,
        wins: 0,
        jointWins: 0,
        arenaSize: mutOffCfg.size,
        cohortBodies: selected.length,
        medianInitialCellShare: 0,
        medianEffectiveInitialShare: 0,
        medianInvaderShare: 0,
        medianShamShare: 0,
        medianDiff: 0,
        medianGrowthRatio: 0,
        medianBodyMultiplication: 0,
        invaderShares: [],
        shamShares: [],
        reason: `could not form >=5 rare bodies <=8.5% (got=${selected.length}, bodyShare=${bodyShare.toFixed(3)})`,
      };
    }

    let treatW: SoftRoamWorld;
    let shamW: SoftRoamWorld;
    const treatCohort = new Map<number, number>();
    const shamCohort = new Map<number, number>();
    try {
      treatW = eqWorld.clone(drawCfg);
      shamW = eqWorld.clone(drawCfg);
      const treatPid = sameGenotype2d(invader, resident) ? 1 : treatW.addPlan(sanitizedInvaderPlan);
      const shamPid = 1;

      for (let i = 0; i < selected.length; i++) {
        const lbl = selected[i];
        const rTreat = treatW.replaceBodyWithPropagule(lbl, {
          pid: treatPid,
          genes: invader.genes,
          rootKind: invader.rootKind,
          rootTough: invader.rootTough,
          lift: invader.lift,
          pulseW: invader.pulseW.length === PULSE_W ? invader.pulseW : undefined,
        });
        const rSham = shamW.replaceBodyWithPropagule(lbl, {
          pid: shamPid,
          genes: resident.genes,
          rootKind: resident.rootKind,
          rootTough: resident.rootTough,
          lift: resident.lift,
          pulseW: resident.pulseW.length === PULSE_W ? resident.pulseW : undefined,
        });
        if (rTreat < 0 || rSham < 0) {
          throw new Error('runRareInvasion2d: failed to replace selected body with propagule');
        }
        treatCohort.set(treatW.cid[rTreat], i);
        shamCohort.set(shamW.cid[rSham], i);
      }

      treatW.checkInvariants();
      shamW.checkInvariants();
    } catch (err) {
      healthError ??= `propagule conversion invariant failure: ${err instanceof Error ? err.message : String(err)}`;
      allDrawsViable = false;
      break;
    }

    const initTotalCells = treatW.census().cells;
    const initCellShare = selected.length / Math.max(1, initTotalCells);
    const effInitShare = Math.max(initCellShare, bodyShare);
    const initStep = treatW.step;

    const treatOut = stepAndTrackCohort2d(treatW, invSteps, treatCohort, initStep, `invasionTreat[draw=${dIdx}]`);
    const shamOut = stepAndTrackCohort2d(shamW, invSteps, shamCohort, initStep, `invasionSham[draw=${dIdx}]`);

    if (treatOut.healthError !== null || shamOut.healthError !== null) {
      healthError ??= treatOut.healthError ?? shamOut.healthError;
      allDrawsViable = false;
      break;
    }

    const minEndCells = Math.min(60 * arenaScale, Math.max(20, Math.floor(0.15 * initTotalCells)));
    if (
      treatW.census().residual !== 0 ||
      shamW.census().residual !== 0 ||
      treatOut.stats.totalCells < minEndCells ||
      shamOut.stats.totalCells < minEndCells ||
      treatOut.stats.totalBodies < 10 ||
      shamOut.stats.totalBodies < 10
    ) {
      if (treatW.census().residual !== 0 || shamW.census().residual !== 0) {
        healthError ??= `invasion residual (${treatW.census().residual}, ${shamW.census().residual})`;
      }
      allDrawsViable = false;
      failReason ??= `draw ${dIdx} non-viable (treatCells=${treatOut.stats.totalCells}, shamCells=${shamOut.stats.totalCells})`;
    }

    const diff = treatOut.stats.share - shamOut.stats.share;
    const ratio = treatOut.stats.share / Math.max(1e-6, effInitShare);
    const minReqReleases = Math.max(3, Math.ceil(0.5 * selected.length));
    const verifiedReleases = Math.min(treatOut.stats.releasedBodies, treatOut.stats.distinctReleaseSteps);
    const nonFragBodies =
      canRelease && verifiedReleases >= minReqReleases
        ? treatOut.stats.survivingFounderBodies + verifiedReleases
        : 0;
    const bMult = nonFragBodies / selected.length;

    initCellShares.push(initCellShare);
    effInitShares.push(effInitShare);
    invShares.push(treatOut.stats.share);
    shamShares.push(shamOut.stats.share);
    diffs.push(diff);
    ratios.push(ratio);
    bodyMults.push(bMult);
    if (diff >= minDiff) wins++;
    if (diff >= minDiff && ratio >= minRatio && bMult >= minBodyMult) jointWins++;
  }

  const medInitCell = medianOf(initCellShares);
  const medEffInit = medianOf(effInitShares);
  const medInv = medianOf(invShares);
  const medSham = medianOf(shamShares);
  const medDiff = medianOf(diffs);
  const medRatio = medianOf(ratios);
  const medBodyMult = medianOf(bodyMults);
  const minJointWins = Math.floor(draws / 2) + 1;

  const pass =
    healthError === null &&
    allDrawsViable &&
    canRelease &&
    medDiff >= minDiff &&
    medRatio >= minRatio &&
    medBodyMult >= minBodyMult &&
    jointWins >= minJointWins;

  return {
    pass,
    validContest: healthError === null && allDrawsViable,
    healthError,
    draws,
    wins,
    jointWins,
    arenaSize: mutOffCfg.size,
    cohortBodies: targetCohortBodies,
    medianInitialCellShare: medInitCell,
    medianEffectiveInitialShare: medEffInit,
    medianInvaderShare: medInv,
    medianShamShare: medSham,
    medianDiff: medDiff,
    medianGrowthRatio: medRatio,
    medianBodyMultiplication: medBodyMult,
    invaderShares: invShares,
    shamShares,
    reason: pass
      ? undefined
      : (healthError ?? failReason ?? (!canRelease ? 'invader has no reachable release mode' : 'below rare-invasion threshold')),
  };
}

export function runCoexistenceAssay2d(
  baseCfg: SoftRoamConfig,
  guildA: Genotype2d,
  guildB: Genotype2d,
  seed: number,
  frozenSteps = 15000,
): CoexistenceResult2d {
  const mutOffCfg: SoftRoamConfig = {
    ...baseCfg,
    seed: ((seed * 2246822519) ^ 0x32664899) >>> 0,
    mut: 0,
    planMut: 0,
    ...(baseCfg.pulse ? { pulseMut: 0 } : {}),
  };
  const world = new SoftRoamWorld(mutOffCfg);
  const pidA = world.addPlan(sanitizeRawPlanForConfig2d(guildA.rawPlan, mutOffCfg));
  const pidB = world.addPlan(sanitizeRawPlanForConfig2d(guildB.rawPlan, mutOffCfg));
  const founders = Math.max(16, Math.round((120 * world.n) / (128 * 128)));
  const cost = 2 * mutOffCfg.birthStore - 1;
  let gap = 0.5 * (world.size / Math.sqrt(founders)) * SOFT_U;
  const placedAt: number[] = [];
  let placed = 0;

  for (let tries = 0; placed < founders && tries < 50 * founders && world.reservoir >= cost; tries++) {
    if (tries > 0 && tries % (5 * founders) === 0) gap *= 0.82;
    const px = roamHash(mutOffCfg.seed, 0, tries, 41) % world.span;
    const py = roamHash(mutOffCfg.seed, 0, tries, 42) % world.span;
    let ok = true;
    for (let k = 0; k < placedAt.length && ok; k += 2) {
      const dx = world.dlt(px, placedAt[k]);
      const dy = world.dlt(py, placedAt[k + 1]);
      if (dx * dx + dy * dy < gap * gap) ok = false;
    }
    if (!ok) continue;
    const useA = (placed & 1) === 0;
    const g = useA ? guildA : guildB;
    const pid = useA ? pidA : pidB;
    const c = world.found(px, py, g.genes, 1 + placed, cost, pid);
    if (c >= 0) {
      if (mutOffCfg.kinds) {
        let rk = g.rootKind;
        if (mutOffCfg.leaf === undefined && rk === KIND_LEAF) rk = KIND_PLAIN;
        world.kind[c] = rk;
        if ((mutOffCfg.crack ?? 0) > 0 && mutOffCfg.toughness) world.tough[c] = g.rootTough;
      }
      if (mutOffCfg.depth) {
        const lv = Math.min(mutOffCfg.depth - 1, Math.floor((g.lift * mutOffCfg.depth) / 256));
        world.setLevel(c, lv, g.lift);
      }
      if (mutOffCfg.pulse) {
        world.setPulse(c, g.pulseW.length === PULSE_W ? g.pulseW : softPulseStill());
      }
      placed++;
      placedAt.push(px, py);
    }
  }

  let tailCount = 0;
  let tailSumA = 0;
  let tailSumB = 0;
  let endShareA = 0;
  let endShareB = 0;
  let healthError: string | null = null;
  const tailStart = Math.floor((2 * frozenSteps) / 3);

  for (let st = 1; st <= frozenSteps; st++) {
    const err = stepCheckedOnce2d(world, 'coexistenceFrozen', (st & 255) === 255 || st === frozenSteps);
    if (err !== null) {
      healthError = err;
      break;
    }
    if (st % 250 === 0 || st === frozenSteps) {
      let ca = 0, cb = 0, tot = 0;
      for (let c = 0; c < world.cap; c++) {
        if (!world.alive[c]) continue;
        tot++;
        if (world.pid[c] === pidA) ca++;
        else if (world.pid[c] === pidB) cb++;
      }
      const sa = tot > 0 ? ca / tot : 0;
      const sb = tot > 0 ? cb / tot : 0;
      if (st >= tailStart) {
        tailSumA += sa;
        tailSumB += sb;
        tailCount++;
      }
      if (st === frozenSteps) {
        endShareA = sa;
        endShareB = sb;
      }
    }
  }

  const tailMeanA = tailCount > 0 ? tailSumA / tailCount : 0;
  const tailMeanB = tailCount > 0 ? tailSumB / tailCount : 0;
  const emptyFail: InvasionResult2d = {
    pass: false,
    validContest: false,
    healthError,
    draws: 0,
    wins: 0,
    jointWins: 0,
    arenaSize: baseCfg.size,
    cohortBodies: 0,
    medianInitialCellShare: 0,
    medianEffectiveInitialShare: 0,
    medianInvaderShare: 0,
    medianShamShare: 0,
    medianDiff: 0,
    medianGrowthRatio: 0,
    medianBodyMultiplication: 0,
    invaderShares: [],
    shamShares: [],
    reason: healthError ?? 'skipped: 15000-step frozen coexistence below 15%',
  };

  if (
    healthError !== null ||
    world.census().residual !== 0 ||
    endShareA < 0.15 ||
    endShareB < 0.15 ||
    tailMeanA < 0.15 ||
    tailMeanB < 0.15
  ) {
    return {
      pass: false,
      healthError,
      keyA: guildA.key,
      keyB: guildB.key,
      frozenEndShareA: endShareA,
      frozenEndShareB: endShareB,
      frozenTailMeanA: tailMeanA,
      frozenTailMeanB: tailMeanB,
      recoverAFrom5Pct: emptyFail,
      recoverBFrom5Pct: emptyFail,
      reason: healthError ?? `15000-step frozen coexistence failed (endA=${endShareA.toFixed(3)}, endB=${endShareB.toFixed(3)})`,
    };
  }

  // Full 5-draw, 3000-step eq, 10000-step mutual return-from-5%-rarity contests!
  const recoverA = runRareInvasion2d(baseCfg, guildB, guildA, {
    seed: (seed ^ 0x13579bdf) >>> 0,
    draws: 5,
    eqSteps: 3000,
    invSteps: 10000,
    minDiff: 0.10,
    minRatio: 2.0,
    minBodyMult: 1.5,
  });
  const recoverB = runRareInvasion2d(baseCfg, guildA, guildB, {
    seed: (seed ^ 0x2468ace0) >>> 0,
    draws: 5,
    eqSteps: 3000,
    invSteps: 10000,
    minDiff: 0.10,
    minRatio: 2.0,
    minBodyMult: 1.5,
  });

  const combinedErr = recoverA.healthError ?? recoverB.healthError;
  return {
    pass: combinedErr === null && recoverA.pass && recoverB.pass,
    healthError: combinedErr,
    keyA: guildA.key,
    keyB: guildB.key,
    frozenEndShareA: endShareA,
    frozenEndShareB: endShareB,
    frozenTailMeanA: tailMeanA,
    frozenTailMeanB: tailMeanB,
    recoverAFrom5Pct: recoverA,
    recoverBFrom5Pct: recoverB,
    reason: combinedErr ?? (recoverA.pass && recoverB.pass ? undefined : 'mutual return-from-5%-rarity failed'),
  };
}

// ---------------------------------------------------------------------------------------------------- full seed evaluation

interface NodeEpochTrack {
  nodeId: number;
  firstStep: number;
  currentEpochRiseStep: number;
  presentPrev: boolean;
  peakSecondHalfShare: number;
  riseStepAtPeak: number;
  secondHalfSumShare: number;
  secondHalfSamples: number;
  finalShare: number;
  founderFams: Set<number>;
}

/**
 * Run one exploration seed (`1..6`) from 1-cell plain still founders and evaluate Gates 1–4 + composite climb score.
 * Note: `quick: true` is strictly a fast fail-screen (shorter main evolution horizon, diagnostic `score === 0` if skipped,
 * OR runs the full mandatory 5-draw, 3000-eq, 10000-inv, 15000-frozen protocol whenever scoring candidates—never awarding
 * positive credit through weakened contests!).
 */
export function evaluateSeed2d(
  setting: ClimbSetting2d,
  seed: number,
  opts: {
    quick?: boolean;
    onStepWorld?: (world: SoftRoamWorld, step: number) => void;
  } = {},
): SeedScoreResult2d {
  if (!Number.isInteger(seed) || seed < 1 || seed > 6) {
    throw new Error(`evaluateSeed2d: seed ${seed} out of range (explore seeds 1..6 only; never touch 100+).`);
  }
  const t0 = performance.now();
  const quick = opts.quick === true;
  const steps = setting.steps ?? (quick ? 16000 : 40000);
  const cadence = setting.cadence ?? 250;
  const sourceHash = computeSourceHash2d();
  const cacheKey = computeSeedCacheKey2d(sourceHash, setting, seed, quick);
  const groupHash = computeSettingGroupHash2d(sourceHash, setting, quick);
  const settingName = setting.name ?? 'unnamed';

  const cfg = buildClimbConfig2d(setting, seed);
  const ablatedCfg = buildAblatedConfig2d(cfg, setting);
  const founderGenes = setting.founderGenes ?? CLIMB_FOUNDER_GENES;
  const founderGenotype = makeFounderGenotype2d(cfg, founderGenes);

  const world = foundUniform2d(cfg, {
    founders: setting.founders,
    genotype: founderGenotype,
  });
  const lineage = new LineageTracker2d(world, founderGenotype);

  let maxAbsResidual = 0;
  let maxAlarms = 0;
  let healthFailure: string | null = null;
  const censuses: CensusRow2d[] = [];
  const halfStep = Math.floor(steps / 2);

  const nodeTracks = new Map<number, NodeEpochTrack>();
  const censusGidShares: { step: number; byExpressedGid: Map<string, number>; repByExpressedGid: Map<string, Genotype2d> }[] = [];

  const recordCensus = (): void => {
    const c0 = world.census();
    const absRes = Math.abs(c0.residual);
    if (absRes > maxAbsResidual) maxAbsResidual = absRes;
    const al = world.alarms();
    const alSum = al.bonds + al.overlap + al.speed;
    if (alSum > maxAlarms) maxAlarms = alSum;
    try {
      world.checkInvariants();
    } catch (err) {
      healthFailure ??= `invariant failure at step ${world.step}: ${err instanceof Error ? err.message : String(err)}`;
    }
    if (c0.residual !== 0) {
      healthFailure ??= `matter residual ${c0.residual} at step ${world.step}`;
    }
    if (alSum > 0) {
      healthFailure ??= `alarms > 0 at step ${world.step} (bonds=${al.bonds}, overlap=${al.overlap}, speed=${al.speed})`;
    }
    if (c0.cells === 0) {
      healthFailure ??= `population extinct at step ${world.step}`;
    }

    const totalCells = c0.cells;
    let multiCells = 0;
    const nodeCounts = new Map<number, number>();
    const nodeFams = new Map<number, Set<number>>();
    const byExpGid = new Map<string, number>();
    const repByExpGid = new Map<string, Genotype2d>();
    const planCounts = new Map<string, number>();

    for (let s = 0; s < world.cap; s++) {
      if (!world.alive[s]) continue;
      if (world.bodySize[world.body[s]] >= 2) multiCells++;
      const nid = lineage.nodeIdOfCid(world.cid[s]);
      nodeCounts.set(nid, (nodeCounts.get(nid) ?? 0) + 1);
      let fset = nodeFams.get(nid);
      if (!fset) {
        fset = new Set<number>();
        nodeFams.set(nid, fset);
      }
      fset.add(world.fam[s]);

      const node = lineage.nodes[nid];
      byExpGid.set(node.expressedGid, (byExpGid.get(node.expressedGid) ?? 0) + 1);
      if (!repByExpGid.has(node.expressedGid)) repByExpGid.set(node.expressedGid, node.genotype);
      planCounts.set(node.genotype.key, (planCounts.get(node.genotype.key) ?? 0) + 1);
    }

    const expShareMap = new Map<string, number>();
    if (totalCells > 0) {
      for (const [egid, cnt] of byExpGid) expShareMap.set(egid, cnt / totalCells);
    }
    censusGidShares.push({ step: world.step, byExpressedGid: expShareMap, repByExpressedGid: repByExpGid });

    const seenThisCensus = new Set<number>();
    if (totalCells > 0) {
      for (const [nid, cnt] of nodeCounts) {
        const share = cnt / totalCells;
        seenThisCensus.add(nid);
        let tr = nodeTracks.get(nid);
        if (!tr) {
          tr = {
            nodeId: nid,
            firstStep: lineage.nodes[nid].originStep,
            currentEpochRiseStep: world.step,
            presentPrev: share >= 0.02,
            peakSecondHalfShare: 0,
            riseStepAtPeak: world.step,
            secondHalfSumShare: 0,
            secondHalfSamples: 0,
            finalShare: 0,
            founderFams: new Set<number>(),
          };
          nodeTracks.set(nid, tr);
        }
        for (const f of nodeFams.get(nid)!) tr.founderFams.add(f);
        if (!tr.presentPrev && share >= 0.02) {
          tr.currentEpochRiseStep = world.step;
          tr.presentPrev = true;
        } else if (share < 0.01) {
          tr.presentPrev = false;
        }
        if (world.step >= halfStep) {
          tr.secondHalfSumShare += share;
          tr.secondHalfSamples++;
          if (share > tr.peakSecondHalfShare) {
            tr.peakSecondHalfShare = share;
            tr.riseStepAtPeak = tr.currentEpochRiseStep;
          }
        }
        if (world.step === steps) tr.finalShare = share;
      }
    }
    for (const [nid, tr] of nodeTracks) {
      if (!seenThisCensus.has(nid)) {
        tr.presentPrev = false;
        if (world.step >= halfStep) {
          tr.secondHalfSamples++;
        }
        if (world.step === steps) tr.finalShare = 0;
      }
    }

    let topPlanKey = founderGenotype.key;
    let topPlanCnt = 0;
    for (const [pk, cnt] of planCounts) {
      if (cnt > topPlanCnt) {
        topPlanCnt = cnt;
        topPlanKey = pk;
      }
    }

    censuses.push({
      step: world.step,
      cells: c0.cells,
      bodies: c0.bodies,
      singles: c0.singles,
      largest: c0.largest,
      meanBodyCells: c0.bodies > 0 ? c0.cells / c0.bodies : 0,
      multiCellShare: totalCells > 0 ? multiCells / totalCells : 0,
      distinctGenotypesEver: lineage.gidsSeen.size,
      distinctLineageNodesEver: lineage.nodes.length,
      activeGidCount: byExpGid.size,
      topPlanKey,
      topPlanShare: totalCells > 0 ? topPlanCnt / totalCells : 0,
      residual: c0.residual,
      alarms: alSum,
    });
  };

  opts.onStepWorld?.(world, 0);
  recordCensus();

  for (let st = 1; st <= steps; st++) {
    world.stepOnce();
    lineage.observeStep(world);
    const resNow = world.residual();
    if (Math.abs(resNow) > maxAbsResidual) maxAbsResidual = Math.abs(resNow);
    if (resNow !== 0) {
      healthFailure ??= `matter residual ${resNow} at step ${world.step}`;
    }
    const al = world.alarms();
    const alSum = al.bonds + al.overlap + al.speed;
    if (alSum > maxAlarms) {
      maxAlarms = alSum;
      healthFailure ??= `alarms > 0 at step ${world.step} (bonds=${al.bonds}, overlap=${al.overlap}, speed=${al.speed})`;
    }
    opts.onStepWorld?.(world, world.step);
    if (world.step % cadence === 0 || world.step === steps) {
      recordCensus();
      if (world.census().cells === 0) break;
    }
  }

  const finalC = censuses[censuses.length - 1];
  if (!healthFailure && finalC.cells < 24) {
    healthFailure = `population crashed to ${finalC.cells} cells at step ${finalC.step}`;
  }

  const makeFailureResult = (reason: string): SeedScoreResult2d => ({
    sourceHash,
    cacheKey,
    groupHash,
    settingName,
    seed,
    quick,
    steps,
    elapsedSec: (performance.now() - t0) / 1000,
    healthy: false,
    healthFailure: reason,
    maxAbsResidual,
    maxAlarms,
    finalCells: finalC.cells,
    finalBodies: finalC.bodies,
    finalMultiCellShare: finalC.multiCellShare,
    finalMeanBodyCells: finalC.meanBodyCells,
    distinctGenotypesEver: lineage.gidsSeen.size,
    distinctLineageNodesEver: lineage.nodes.length,
    candidateCount: 0,
    inventions: [],
    sequentialChains: 0,
    coexistingGuilds: null,
    score: 0,
    scoreBreakdown: { firstInvention: 0, chainOrGuildBonus: 0, behaviorBonus: 0 },
    censuses,
  });

  if (healthFailure !== null) {
    return makeFailureResult(healthFailure);
  }

  // Memoized phenotype + behavior cache keyed by `expressedGenotypeId2d` (canonical reachable plan + active genes + lift + pulseW).
  const grownCache = new Map<string, GrownBody2d>();
  const behaviorCache = new Map<string, BehaviorAssay2d>();
  let assayHealthFailure: string | null = null;

  const getGrown = (g: Genotype2d): GrownBody2d => {
    const id = expressedGenotypeId2d(g);
    let hit = grownCache.get(id);
    if (!hit) {
      hit = growAlone2d(g, cfg);
      if (hit.healthError !== null) assayHealthFailure ??= hit.healthError;
      grownCache.set(id, hit);
    }
    return hit;
  };
  const getBehavior = (g: Genotype2d): BehaviorAssay2d => {
    const id = expressedGenotypeId2d(g);
    let hit = behaviorCache.get(id);
    if (!hit) {
      hit = assayBehavior2d(getGrown(g), g, cfg, ablatedCfg);
      if (hit.healthError !== null) assayHealthFailure ??= hit.healthError;
      behaviorCache.set(id, hit);
    }
    return hit;
  };

  // Candidate lineage nodes reaching >= 5% peak share in the second half (each independent originId kept distinct!).
  const secondHalfSampleTotal = Math.max(1, censuses.filter((c) => c.step >= halfStep).length);
  const candidates = [...nodeTracks.values()]
    .filter((tr) => {
      if (tr.nodeId === 0) return false;
      const mean2nd = tr.secondHalfSumShare / secondHalfSampleTotal;
      return tr.peakSecondHalfShare >= 0.05 && (mean2nd >= 0.025 || tr.finalShare >= 0.05);
    })
    .sort(
      (a, b) =>
        a.riseStepAtPeak - b.riseStepAtPeak ||
        a.firstStep - b.firstStep ||
        b.peakSecondHalfShare - a.peakSecondHalfShare,
    )
    .slice(0, 10);

  const founderGrown = getGrown(founderGenotype);
  const founderBeh = getBehavior(founderGenotype);
  if (assayHealthFailure !== null) return makeFailureResult(assayHealthFailure);

  const validated: ValidatedInvention2d[] = [];

  for (const cand of candidates) {
    const node = lineage.nodes[cand.nodeId];
    const gX = node.genotype;
    if (!hasReachableKeep2d(gX.rawPlan, cfg) || !hasReachableRelease2d(gX.rawPlan, cfg)) continue;

    // ---- Gate 1: Intrinsic Form / Gait Assay (exact same SoftRoamConfig physics; only morphology >=25% OR zero-scent activeGait)
    const grownX = getGrown(gX);
    if (assayHealthFailure !== null) return makeFailureResult(assayHealthFailure);
    if (!grownX.settled || grownX.cells < 4) continue;
    const behaviorX = getBehavior(gX);
    if (assayHealthFailure !== null) return makeFailureResult(assayHealthFailure);

    const distFounder = morphDistance2d(grownX, founderGrown);
    const graphFounder = graphMorphDistance2d(grownX, founderGrown);
    const morphFromFounder = distFounder >= 0.25 && graphFounder >= 0.12;
    const gaitFromFounder = behaviorX.activeGait && !founderBeh.activeGait;
    if (!morphFromFounder && !gaitFromFounder) continue;

    // ---- Gate 2: Complete Lineage Ancestry Check (founder + EVERY ancestor along complete raw mutation path)
    // Both morphological novelty AND gait novelty are checked UNCONDITIONALLY against every ancestor along the path!
    const ancestors = lineage.ancestorNodesOf(cand.nodeId);
    let minAncMorph = distFounder;
    let minAncGraph = graphFounder;
    let morphNovelVsAllAncestors = morphFromFounder;
    let gaitNovelVsAllAncestors = gaitFromFounder;

    const checkedAncExpGids = new Set<string>([lineage.nodes[0].expressedGid]);
    for (const anc of ancestors) {
      if (anc.nodeId === 0 || checkedAncExpGids.has(anc.expressedGid)) continue;
      checkedAncExpGids.add(anc.expressedGid);
      const grownA = getGrown(anc.genotype);
      if (assayHealthFailure !== null) return makeFailureResult(assayHealthFailure);
      const dM = morphDistance2d(grownX, grownA);
      const dG = graphMorphDistance2d(grownX, grownA);
      if (dM < minAncMorph) minAncMorph = dM;
      if (dG < minAncGraph) minAncGraph = dG;
      if (dM < 0.25 || dG < 0.12) {
        morphNovelVsAllAncestors = false;
      }
      if (gaitNovelVsAllAncestors) {
        const behA = getBehavior(anc.genotype);
        if (assayHealthFailure !== null) return makeFailureResult(assayHealthFailure);
        if (behA.activeGait) {
          gaitNovelVsAllAncestors = false;
        } else if (!behA.intact && grownA.cells >= 4) {
          if (behaviorX.dispBodyLengths - behA.dispBodyLengths < 2.0) {
            gaitNovelVsAllAncestors = false;
          }
        }
      }
    }

    if (!morphNovelVsAllAncestors && !gaitNovelVsAllAncestors) continue;

    // Check against previously credited inventions in an order-independent pass:
    // morphology novelty against earlier inventions and gait novelty against earlier inventions are tracked separately
    // across ALL prior `validated` entries before combining!
    let minDistEarlier = distFounder;
    let morphNovelVsEarlier = true;
    let gaitNovelVsEarlier = true;
    for (const prev of validated) {
      const prevGrown = getGrown(prev.genotype);
      const dPrev = morphDistance2d(grownX, prevGrown);
      const gPrev = graphMorphDistance2d(grownX, prevGrown);
      if (dPrev < minDistEarlier) minDistEarlier = dPrev;
      if (dPrev < 0.25 || gPrev < 0.12) morphNovelVsEarlier = false;
      if (prev.behavior.activeGait) gaitNovelVsEarlier = false;
    }
    morphNovelVsAllAncestors = morphNovelVsAllAncestors && morphNovelVsEarlier;
    gaitNovelVsAllAncestors = gaitNovelVsAllAncestors && gaitNovelVsEarlier;
    if (!morphNovelVsAllAncestors && !gaitNovelVsAllAncestors) continue;

    // ---- Gate 3: Actual-Resident 5% Rare Invasion (full mandatory 5 draws, 3000 eqSteps, 10000 invSteps ALWAYS!)
    // Walk strictly backwards from the census immediately preceding `targetRise` (`snap.step < targetRise`, NEVER post-rise!)
    // and select the dominant non-`X` resident from the immediate pre-rise window (up to 3 most recent pre-rise censuses
    // containing a non-`X` resident; `step === 0` is always `< targetRise` since `nodeId > 0` originates at `step >= 1`).
    const targetRise = Math.max(1, cand.riseStepAtPeak);
    const residentScore = new Map<string, number>();
    const residentRep = new Map<string, Genotype2d>();
    let preRiseSnapshotsUsed = 0;
    for (let idx = censusGidShares.length - 1; idx >= 0 && preRiseSnapshotsUsed < 3; idx--) {
      const snap = censusGidShares[idx];
      if (snap.step >= targetRise) continue;
      let hasNonX = false;
      for (const [egid, sh] of snap.byExpressedGid) {
        if (egid === node.expressedGid || sh <= 0) continue;
        hasNonX = true;
        residentScore.set(egid, (residentScore.get(egid) ?? 0) + sh);
        if (!residentRep.has(egid)) residentRep.set(egid, snap.repByExpressedGid.get(egid)!);
      }
      if (hasNonX) preRiseSnapshotsUsed++;
    }

    let residentG = founderGenotype;
    let residentExpGid = lineage.nodes[0].expressedGid;
    let bestResWeight = -1;
    for (const [egid, w] of residentScore) {
      if (w > bestResWeight) {
        bestResWeight = w;
        residentExpGid = egid;
        residentG = residentRep.get(egid)!;
      }
    }

    const invasion = runRareInvasion2d(cfg, residentG, gX, {
      seed: (seed * 1009 + cand.nodeId) >>> 0,
      draws: 5,
      eqSteps: 3000,
      invSteps: 10000,
    });
    if (invasion.healthError !== null) return makeFailureResult(invasion.healthError);
    if (!invasion.pass) continue;

    // Full scalar & pulse hitchhiking guard + causal baseline resident for Gate 4:
    // Whenever `X` claims morphological novelty and changed `genes`, `lift`, or `pulseW` relative to `residentG`,
    // `causalBaselineResident` is `residentG` equipped with `X`'s exact `genes`, `lift`, AND `pulseW`, and BOTH
    // the hitchhiking guard AND Gate 4 ablation drop are measured against `causalBaselineResident` so removing a
    // 1-cell `pulseW` throttle advantage can NEVER manufacture a false Gate 4 morphological drop!
    let hitchhikingGuardInvasion: InvasionResult2d | undefined;
    let causalBaselineResident = residentG;
    let causalBaselineInvasion = invasion;

    const scalarOrPulseChanged =
      !sameGenes2d(gX.genes, residentG.genes) || gX.lift !== residentG.lift || gX.pulseKey !== residentG.pulseKey;
    if (morphNovelVsAllAncestors && scalarOrPulseChanged) {
      const fullyMatchedResident: Genotype2d = {
        ...residentG,
        genes: [...gX.genes],
        lift: gX.lift,
        pulseW: [...gX.pulseW],
        pulseKey: gX.pulseKey,
      };
      hitchhikingGuardInvasion = runRareInvasion2d(cfg, fullyMatchedResident, gX, {
        seed: (seed * 2027 + cand.nodeId) >>> 0,
        draws: 5,
        eqSteps: 3000,
        invSteps: 10000,
      });
      if (hitchhikingGuardInvasion.healthError !== null) return makeFailureResult(hitchhikingGuardInvasion.healthError);
      if (!hitchhikingGuardInvasion.pass) continue;
      causalBaselineResident = fullyMatchedResident;
      causalBaselineInvasion = hitchhikingGuardInvasion;
    } else if (!morphNovelVsAllAncestors && gaitNovelVsAllAncestors) {
      if (!sameGenes2d(gX.genes, residentG.genes) || gX.lift !== residentG.lift) {
        const geneMatchedRes: Genotype2d = {
          ...residentG,
          genes: [...gX.genes],
          lift: gX.lift,
        };
        const gRes = runRareInvasion2d(cfg, geneMatchedRes, gX, {
          seed: (seed * 2027 + cand.nodeId) >>> 0,
          draws: 5,
          eqSteps: 3000,
          invSteps: 10000,
        });
        if (gRes.healthError !== null) return makeFailureResult(gRes.healthError);
        if (!gRes.pass) continue;
        causalBaselineResident = geneMatchedRes;
        causalBaselineInvasion = gRes;
      }
      const pulseMatchedSpeck: Genotype2d = {
        ...founderGenotype,
        genes: [...gX.genes],
        lift: gX.lift,
        pulseW: [...gX.pulseW],
        pulseKey: gX.pulseKey,
      };
      hitchhikingGuardInvasion = runRareInvasion2d(cfg, pulseMatchedSpeck, gX, {
        seed: (seed * 2531 + cand.nodeId) >>> 0,
        draws: 5,
        eqSteps: 3000,
        invSteps: 10000,
      });
      if (hitchhikingGuardInvasion.healthError !== null) return makeFailureResult(hitchhikingGuardInvasion.healthError);
      if (!hitchhikingGuardInvasion.pass) continue;
    }

    // ---- Gate 4: Behavioral / Geometric Causality Ablation against `causalBaselineResident`!
    const ablatedSeed =
      causalBaselineResident === residentG ? ((seed * 1009 + cand.nodeId) >>> 0) : ((seed * 2027 + cand.nodeId) >>> 0);
    const ablatedInvasion = runRareInvasion2d(ablatedCfg, causalBaselineResident, gX, {
      seed: ablatedSeed,
      draws: 5,
      eqSteps: 3000,
      invSteps: 10000,
    });
    if (ablatedInvasion.healthError !== null) return makeFailureResult(ablatedInvasion.healthError);
    if (!ablatedInvasion.validContest) continue;

    const ablationDrop = causalBaselineInvasion.medianDiff - ablatedInvasion.medianDiff;
    const minRequiredDrop = Math.max(0.05, 0.35 * causalBaselineInvasion.medianDiff);
    if (ablationDrop < minRequiredDrop) continue;

    // Sequential invention chain `F -> A -> B`: `prev` (`A`) is on `X`'s ancestor path AND `X` invades `A` from 5% rarity!
    const ancestorNodeSet = new Set<number>(ancestors.map((a) => a.nodeId));
    let chainedFromOriginId = -1;
    for (const prev of validated) {
      if (!ancestorNodeSet.has(prev.originId)) continue;
      const residentWasPrev = residentExpGid === expressedGenotypeId2d(prev.genotype);
      const vsPrev = residentWasPrev
        ? invasion
        : runRareInvasion2d(cfg, prev.genotype, gX, {
            seed: (seed * 3037 + cand.nodeId) >>> 0,
            draws: 5,
            eqSteps: 3000,
            invSteps: 10000,
          });
      if (vsPrev.healthError !== null) return makeFailureResult(vsPrev.healthError);
      if (vsPrev.pass) {
        chainedFromOriginId = prev.originId;
        break;
      }
    }

    const noveltyKind: 'morphology' | 'gait' | 'both' =
      morphNovelVsAllAncestors && gaitNovelVsAllAncestors
        ? 'both'
        : morphNovelVsAllAncestors
        ? 'morphology'
        : 'gait';

    validated.push({
      originId: cand.nodeId,
      gid: node.gid,
      key: gX.key,
      genotype: gX,
      lineageDepth: node.depth,
      firstStep: cand.firstStep,
      riseStep: cand.riseStepAtPeak,
      secondHalfMeanShare: cand.secondHalfSumShare / secondHalfSampleTotal,
      finalShare: cand.finalShare,
      founderClades: cand.founderFams.size,
      cellsAlone: grownX.cells,
      diameterD: grownX.diameterD,
      spanMinorD: grownX.spanMinorD,
      minDistFromAncestors: minAncMorph,
      minGraphDistFromAncestors: minAncGraph,
      minDistFromEarlier: minDistEarlier,
      noveltyKind,
      residentGid: genotypeId2d(residentG),
      residentKey: residentG.key,
      chainedFromOriginId,
      invasion,
      hitchhikingGuardInvasion,
      ablatedInvasion,
      ablationDrop,
      behavior: behaviorX,
    });
  }

  const sequentialChains = validated.filter((v) => v.chainedFromOriginId >= 0).length;
  let coexistingGuilds: CoexistenceResult2d | null = null;
  if (sequentialChains === 0 && validated.length >= 2) {
    const topByEnd = [...validated].sort((a, b) => b.secondHalfMeanShare - a.secondHalfMeanShare);
    for (let i = 0; i < topByEnd.length && !coexistingGuilds?.pass; i++) {
      for (let j = i + 1; j < topByEnd.length; j++) {
        const gA = getGrown(topByEnd[i].genotype);
        const gB = getGrown(topByEnd[j].genotype);
        if (morphDistance2d(gA, gB) < 0.25) continue;
        // Full 15,000-step frozen-mutation coexistence + 5-draw mutual 5% recovery!
        const res = runCoexistenceAssay2d(cfg, topByEnd[i].genotype, topByEnd[j].genotype, seed, 15000);
        if (res.healthError !== null) return makeFailureResult(res.healthError);
        coexistingGuilds = res;
        if (res.pass) break;
      }
    }
  }

  const firstInvention = validated.length >= 1 ? 1.0 : 0;
  const chainOrGuildBonus =
    sequentialChains > 0 ? 1.5 * sequentialChains : coexistingGuilds?.pass ? 1.5 : 0;
  const behaviorBonus = validated.some((v) => v.behavior.activeBehavior && v.ablationDrop >= 0.05) ? 0.5 : 0;
  const score = firstInvention + chainOrGuildBonus + behaviorBonus;

  return {
    sourceHash,
    cacheKey,
    groupHash,
    settingName,
    seed,
    quick,
    steps,
    elapsedSec: (performance.now() - t0) / 1000,
    healthy: true,
    healthFailure: null,
    maxAbsResidual,
    maxAlarms,
    finalCells: finalC.cells,
    finalBodies: finalC.bodies,
    finalMultiCellShare: finalC.multiCellShare,
    finalMeanBodyCells: finalC.meanBodyCells,
    distinctGenotypesEver: lineage.gidsSeen.size,
    distinctLineageNodesEver: lineage.nodes.length,
    candidateCount: candidates.length,
    inventions: validated,
    sequentialChains,
    coexistingGuilds,
    score,
    scoreBreakdown: {
      firstInvention,
      chainOrGuildBonus,
      behaviorBonus,
    },
    censuses,
  };
}
