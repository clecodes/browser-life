/**
 * Vascularized Coacervate Tissue ("3 + 1") — Exact Fixed-Point Integer CPU Reference.
 *
 * Layers:
 *   - Level 1 (Nested compartments): two immiscible core organelles (C1, C2) completely wetted by
 *     two mosaic shell phases (H1, H2) via multi-phase Flory-Huggins free energy + Zwicker fission.
 *   - Level 2 (Multicellular rosettes & chambers): H1/H2 partial epithelial adhesion (sharp seams
 *     without merging) + partial-wetting pinned Mortar (M) precipitating at shell rims/necks in
 *     low-shear wakes.
 *   - Level 3 (Vascular channels & intact propagule budding): periodic-torus integer Darcy pressure
 *     flow deflected by M & H, advecting soluble A/F, eroding high-shear mortar necks (M -> A), and
 *     detaching dense unmortared multi-cell lobes via nonlinear cohesive drift so intact propagules
 *     ride channels and seed new chambers downstream.
 *   - Level 4 (Heritable architecture): each tile carries a packed 32-bit genome G (mortar, shell,
 *     mosaic, budding bytes) advected by mass-weighted lottery with living matter (C1+C2+H1+H2) and
 *     mutating during synthesis, letting lineages evolve distinct physical architectures under real
 *     metabolic and hydrodynamic trade-offs.
 *
 * Guarantees:
 *   - ZERO floating-point arithmetic inside `step()` (pure u32/i32 fixed-point, Q10 = 1024, Q16 = 65536).
 *   - ZERO declared organism/tissue structs or copy primitives.
 *   - Exact integer matter conservation: sum(A + F + sum_m W_m) === initTotalMatter at every step.
 *   - Deterministic counter-based PRNG keyed on (seed, step, tile, channel).
 *   - Bit-exact specification for `shaders.ts` / `gpu.ts`.
 */

export const TISSUE_PHASES = 5; // 0=C1, 1=C2, 2=H1, 3=H2, 4=M
export const TISSUE_SCALE = 1024; // Q10: 1024 units = 1.0 density
export const BASELINE_GENE = 0x80808080 >>> 0; // [128, 128, 128, 128]

export const PH = {
  C1: 0,
  C2: 1,
  H1: 2,
  H2: 3,
  M: 4,
} as const;

export type TissueAblation =
  | 'full'
  | 'no-flow'
  | 'no-mortar'
  | 'no-erosion'
  | 'single-shell'
  | 'no-budding'
  | 'neutral-genes';

export interface TissueConfig {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly initMatterPerTile: number; // default 1024

  // Multi-phase Flory-Huggins parameters (length 5: C1, C2, H1, H2, M)
  readonly bulkB: readonly number[];
  readonly kappa: readonly number[];
  readonly chiMatrix: readonly number[]; // length 25 (5x5 symmetric, diag = 0)
  readonly kPack: number;

  // Phase mobilities and Brownian diffusion (length 5; M is heavily pinned)
  readonly mobility: readonly number[];
  readonly diffW: readonly number[];
  readonly noiseAmp: number;

  // Soluble diffusion & active chemistry
  readonly diffA: number;
  readonly diffF: number;
  readonly kLight: number;
  readonly kSyn: readonly number[]; // length 5: self-catalysis
  readonly kDeg: readonly number[]; // length 5: hydrolysis -> A
  readonly kCrossCore: number; // C1 <-> C2 cross-catalytic bonus
  readonly kCrossShell: number; // (C1+C2) -> H1, H2 interfacial cross-catalysis

  // Mortar precipitation & shear erosion
  readonly kMortar: number; // F -> M at shell rims / junctions (gated by low shear)
  readonly kMortarJunc: number; // extra bonus at H1-H2 seams or existing M rims
  readonly mCap: number; // Q10 saturation cap for M precipitation (e.g. 920)
  readonly shearGateK: number; // low-shear gate for M precipitation (flux units)
  readonly shearThresh: number; // Darcy flux above which M erodes -> A
  readonly kErode: number; // max erosion rate per unit excess shear
  readonly kWeather: number; // slow abiotic M -> A recycling

  // Rare conserved identity switching (keeps C1/C2 and H1/H2 mosaics rich)
  readonly mutSwitch: number; // probability per tile per step

  // Periodic-torus driven Darcy flow & cohesive propagule budding
  readonly flowDrive: number; // pressure-gradient body force D (0 = no flow)
  readonly flowPeriod: number; // 0 = steady east; >0 = tidal flip every flowPeriod steps
  readonly flowUpdateEvery: number; // relax pressure every N steps (default 8)
  readonly flowRelaxSweeps: number; // red-black SOR sweeps per update (default 12)
  readonly condOpen: number; // conductance in open water (default 256)
  readonly condCell: number; // conductance in living C+H (default 64)
  readonly condMortar: number; // conductance in pinned M (default 8)
  readonly advectSoluble: number; // Q16 scale from Darcy flux to A/F advection rate
  readonly advectDroplet: number; // Q16 scale from Darcy flux to dense unmortared lobe drift
  readonly budCohesionMin: number; // minimum donor living mass (C+H) for cohesive drift (prevents comet smearing)
  readonly pinK: number; // Fern-style M-pinning constant for droplet drift (0 = no drift)

  // Heritable mortar/shell/mosaic/budding genome (carried by living mass via lottery)
  readonly evolveGenes: boolean; // express per-tile genome G (false = neutral baseline 128 expression)
  readonly mutGeneRate: number; // per-tile synthesis mutation probability (0..1, e.g. 0.0025)
  readonly mutGeneStep: number; // max +/- trait delta per mutation (1..64, default 18)

  // Optional single-shell ablation (merges H1/H2 interaction to zero repulsion)
  readonly singleShell?: boolean;
}

export function packGeneBytes(mortar: number, shell: number, mosaic: number, bud: number): number {
  const cl = (v: number) => Math.max(8, Math.min(248, Math.round(v))) & 0xff;
  return (cl(mortar) | (cl(shell) << 8) | (cl(mosaic) << 16) | (cl(bud) << 24)) >>> 0;
}

export function makeTissueChiMatrix(opts: {
  chiCC?: number;
  chiCH?: number;
  chiCM?: number;
  chiHH?: number;
  chiHM?: number;
} = {}): number[] {
  const chiCC = opts.chiCC ?? 1.5;
  const chiCH = opts.chiCH ?? 0.18;
  const chiCM = opts.chiCM ?? 1.8;
  const chiHH = opts.chiHH ?? 0.09;
  const chiHM = opts.chiHM ?? 0.09;

  // Symmetric 5x5 for [C1, C2, H1, H2, M]
  const mat = new Array<number>(25).fill(0);
  const set = (a: number, b: number, v: number) => {
    mat[a * 5 + b] = v;
    mat[b * 5 + a] = v;
  };
  set(PH.C1, PH.C2, chiCC);
  set(PH.C1, PH.H1, chiCH);
  set(PH.C1, PH.H2, chiCH);
  set(PH.C2, PH.H1, chiCH);
  set(PH.C2, PH.H2, chiCH);
  set(PH.C1, PH.M, chiCM);
  set(PH.C2, PH.M, chiCM);
  set(PH.H1, PH.H2, chiHH);
  set(PH.H1, PH.M, chiHM);
  set(PH.H2, PH.M, chiHM);
  return mat;
}

export function defaultTissueConfig(overrides: Partial<TissueConfig> = {}): TissueConfig {
  const singleShell = overrides.singleShell ?? false;
  const base: TissueConfig = {
    width: 128,
    height: 128,
    seed: 1,
    initMatterPerTile: TISSUE_SCALE,

    // Calibrated low-Damkohler, low-diffW/mob regime:
    // C1, C2: high tension, crisp demixed organelle cores (c ~ 1.0)
    // H1, H2: resolved wrapping cytoplasm shells (strictly core-dependent; complete wetting over C1/C2)
    // M: partial-wetting pinned mortar scaffold (repels C, bridges H rims/seams, resists flow)
    bulkB: [2.2, 2.2, 0.34, 0.34, 0.85],
    kappa: [0.20, 0.20, 0.055, 0.055, 0.065],
    chiMatrix: makeTissueChiMatrix({
      chiCC: 1.5,
      chiCH: 0.18,
      chiCM: 1.8,
      chiHH: singleShell ? 0.0 : 0.09,
      chiHM: 0.09,
    }),
    kPack: 3.0,

    // Crucial: diffW << mobility so Flory-Huggins double well stays crisp; M is heavily pinned
    mobility: [0.042, 0.042, 0.055, 0.055, 0.002],
    diffW: [0.0004, 0.0004, 0.0005, 0.0005, 0.0001],
    noiseAmp: 0.45,

    diffA: 0.20,
    diffF: 0.22,
    kLight: 0.024,
    kSyn: [0.62, 0.62, 0.002, 0.002, 0.0],
    kDeg: [0.009, 0.009, 0.006, 0.006, 0.0],
    kCrossCore: 0.28,
    kCrossShell: 1.05,

    kMortar: 0.0010,
    kMortarJunc: 0.009,
    mCap: 920,
    shearGateK: 85,
    shearThresh: 95,
    kErode: 0.10,
    kWeather: 0.00055,

    mutSwitch: 0.00003,

    flowDrive: 220,
    flowPeriod: 0,
    flowUpdateEvery: 8,
    flowRelaxSweeps: 12,
    condOpen: 256,
    condCell: 64,
    condMortar: 8,
    advectSoluble: 0.55,
    advectDroplet: 0.024,
    budCohesionMin: 440,
    pinK: 52,

    evolveGenes: true,
    mutGeneRate: 0.0035,
    mutGeneStep: 20,

    singleShell,
  };
  const merged: TissueConfig = { ...base, ...overrides };
  if (overrides.singleShell !== undefined && overrides.chiMatrix === undefined) {
    return {
      ...merged,
      chiMatrix: makeTissueChiMatrix({
        chiCC: 1.5,
        chiCH: 0.18,
        chiCM: 1.8,
        chiHH: overrides.singleShell ? 0.0 : 0.09,
        chiHM: 0.09,
      }),
    };
  }
  return merged;
}

export function applyTissueAblation(base: TissueConfig, ablation: TissueAblation): TissueConfig {
  switch (ablation) {
    case 'full':
      return base;
    case 'no-flow':
      return { ...base, flowDrive: 0, advectSoluble: 0, advectDroplet: 0 };
    case 'no-mortar':
      return { ...base, kMortar: 0, kMortarJunc: 0 };
    case 'no-erosion':
      return { ...base, kErode: 0 };
    case 'single-shell':
      return {
        ...base,
        singleShell: true,
        chiMatrix: makeTissueChiMatrix({
          chiCC: 1.5,
          chiCH: 0.18,
          chiCM: 1.8,
          chiHH: 0.0,
          chiHM: 0.09,
        }),
      };
    case 'no-budding':
      return { ...base, advectDroplet: 0 };
    case 'neutral-genes':
      return { ...base, evolveGenes: false };
  }
}

export interface PackedTissueParams {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly bulkBQ16: readonly number[];
  readonly kappa6Q16: readonly number[];
  readonly chiQ16: readonly number[]; // length 25
  readonly kPackQ16: number;
  readonly mobQ16: readonly number[];
  readonly diffWQ16: readonly number[];
  readonly noiseQ8: number;
  readonly diffAQ16: number;
  readonly diffFQ16: number;
  readonly kLightQ16: number;
  readonly kSynQ16: readonly number[];
  readonly kDegQ16: readonly number[];
  readonly kCrossCoreQ16: number;
  readonly kCrossShellQ16: number;
  readonly kMortarQ16: number;
  readonly kMortarJuncQ16: number;
  readonly mCap: number;
  readonly shearGateK: number;
  readonly shearThresh: number;
  readonly kErodeQ16: number;
  readonly kWeatherQ16: number;
  readonly mutSwitchU32: number;
  readonly flowDrive: number;
  readonly flowPeriod: number;
  readonly flowUpdateEvery: number;
  readonly flowRelaxSweeps: number;
  readonly condOpen: number;
  readonly condCell: number;
  readonly condMortar: number;
  readonly advectSolubleQ16: number;
  readonly advectDropletQ16: number;
  readonly budCohesionMin: number;
  readonly pinK: number;
  readonly evolveGenes: number;
  readonly mutGeneU32: number;
  readonly mutGeneStep: number;
  readonly singleShell: number;
}

function q16(v: number): number {
  return Math.max(0, Math.min(65536, Math.round(v * 65536))) >>> 0;
}

function q16Unbounded(v: number, maxVal = 10): number {
  return Math.max(0, Math.min(Math.round(maxVal * 65536), Math.round(v * 65536))) >>> 0;
}

function probU32(p: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 0xffffffff;
  return Math.floor(p * 4294967296) >>> 0;
}

export function packTissueParams(cfg: TissueConfig): PackedTissueParams {
  if (!Number.isSafeInteger(cfg.width) || cfg.width < 16 || cfg.width > 512 || (cfg.width & 1) !== 0) {
    throw new Error(`Invalid width: ${cfg.width} (expected even integer in [16, 512])`);
  }
  if (!Number.isSafeInteger(cfg.height) || cfg.height < 16 || cfg.height > 512 || (cfg.height & 1) !== 0) {
    throw new Error(`Invalid height: ${cfg.height} (expected even integer in [16, 512])`);
  }
  const checkArr = (name: string, arr: readonly number[], len: number, lo: number, hi: number) => {
    if (!Array.isArray(arr) || arr.length !== len) {
      throw new Error(`Invalid ${name}: expected length ${len}`);
    }
    for (let i = 0; i < len; i++) {
      if (!Number.isFinite(arr[i]) || arr[i] < lo || arr[i] > hi) {
        throw new Error(`Invalid ${name}[${i}]: ${arr[i]} (expected [${lo}, ${hi}])`);
      }
    }
  };
  checkArr('bulkB', cfg.bulkB, TISSUE_PHASES, 0, 4);
  checkArr('kappa', cfg.kappa, TISSUE_PHASES, 0, 2);
  checkArr('chiMatrix', cfg.chiMatrix, TISSUE_PHASES * TISSUE_PHASES, 0, 4);
  checkArr('mobility', cfg.mobility, TISSUE_PHASES, 0, 0.125);
  checkArr('diffW', cfg.diffW, TISSUE_PHASES, 0, 0.25);
  checkArr('kSyn', cfg.kSyn, TISSUE_PHASES, 0, 10);
  checkArr('kDeg', cfg.kDeg, TISSUE_PHASES, 0, 1);
  if (!Number.isFinite(cfg.diffA) || cfg.diffA < 0 || cfg.diffA > 0.25) {
    throw new Error(`Invalid diffA: ${cfg.diffA} (expected [0, 0.25])`);
  }
  if (!Number.isFinite(cfg.diffF) || cfg.diffF < 0 || cfg.diffF > 0.25) {
    throw new Error(`Invalid diffF: ${cfg.diffF} (expected [0, 0.25])`);
  }

  return {
    width: cfg.width >>> 0,
    height: cfg.height >>> 0,
    seed: cfg.seed >>> 0,
    bulkBQ16: cfg.bulkB.map((v) => q16Unbounded(v, 4)),
    kappa6Q16: cfg.kappa.map((v) => q16Unbounded(v / 6, 2)),
    chiQ16: cfg.chiMatrix.map((v) => q16Unbounded(v, 4)),
    kPackQ16: q16Unbounded(cfg.kPack, 4),
    mobQ16: cfg.mobility.map((v) => q16(v)),
    diffWQ16: cfg.diffW.map((v) => q16(v)),
    noiseQ8: Math.max(0, Math.min(25600, Math.round(cfg.noiseAmp * 256))) >>> 0,
    diffAQ16: q16(cfg.diffA),
    diffFQ16: q16(cfg.diffF),
    kLightQ16: q16(cfg.kLight),
    kSynQ16: cfg.kSyn.map((v) => q16Unbounded(v, 10)),
    kDegQ16: cfg.kDeg.map((v) => q16(v)),
    kCrossCoreQ16: q16Unbounded(cfg.kCrossCore, 10),
    kCrossShellQ16: q16Unbounded(cfg.kCrossShell, 10),
    kMortarQ16: q16(cfg.kMortar),
    kMortarJuncQ16: q16(cfg.kMortarJunc),
    mCap: Math.max(0, Math.min(4096, Math.round(cfg.mCap))) >>> 0,
    shearGateK: Math.max(1, Math.min(65535, Math.round(cfg.shearGateK))) >>> 0,
    shearThresh: Math.max(0, Math.min(65535, Math.round(cfg.shearThresh))) >>> 0,
    kErodeQ16: q16(cfg.kErode),
    kWeatherQ16: q16(cfg.kWeather),
    mutSwitchU32: probU32(cfg.mutSwitch),
    flowDrive: Math.max(0, Math.min(4096, Math.round(cfg.flowDrive))) >>> 0,
    flowPeriod: Math.max(0, Math.round(cfg.flowPeriod)) >>> 0,
    flowUpdateEvery: Math.max(1, Math.min(256, Math.round(cfg.flowUpdateEvery))) >>> 0,
    flowRelaxSweeps: Math.max(1, Math.min(64, Math.round(cfg.flowRelaxSweeps))) >>> 0,
    condOpen: Math.max(1, Math.min(1024, Math.round(cfg.condOpen))) >>> 0,
    condCell: Math.max(1, Math.min(1024, Math.round(cfg.condCell))) >>> 0,
    condMortar: Math.max(1, Math.min(1024, Math.round(cfg.condMortar))) >>> 0,
    advectSolubleQ16: q16(cfg.advectSoluble),
    advectDropletQ16: q16(cfg.advectDroplet),
    budCohesionMin: Math.max(0, Math.min(1024, Math.round(cfg.budCohesionMin))) >>> 0,
    pinK: Math.max(0, Math.min(65535, Math.round(cfg.pinK))) >>> 0,
    evolveGenes: cfg.evolveGenes ? 1 : 0,
    mutGeneU32: probU32(cfg.mutGeneRate),
    mutGeneStep: Math.max(1, Math.min(64, Math.round(cfg.mutGeneStep))) >>> 0,
    singleShell: cfg.singleShell ? 1 : 0,
  };
}

/** Counter-based 32-bit hash identical to WGSL `hash32`. */
export function tissueHash32(seed: number, step: number, tile: number, ch: number): number {
  let h = (seed ^ Math.imul(step, 0x9e3779b1) ^ Math.imul(tile, 0x85ebca6b) ^ Math.imul(ch, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** Overflow-safe stochastic rounding of (val * rateQ16) / 65536 for u32 `val` and `rateQ16` in [0, 65536]. */
export function mulStochQ16(val: number, rateQ16: number, rnd: number): number {
  const hi = Math.imul(val >>> 16, rateQ16) >>> 0;
  const lo = (Math.imul(val & 0xffff, rateQ16) + (rnd & 0xffff)) >>> 0;
  return (hi + (lo >>> 16)) >>> 0;
}

/**
 * Piecewise-linear Q8 gene multiplier: byte 128 maps identically to 256 (1.0x),
 * byte 0 maps to `lowQ8`, byte 255 approaches `highQ8`. Exact integer, identical in WGSL.
 */
function traitQ8(byteVal: number, lowQ8: number, highQ8: number): number {
  if (byteVal < 128) {
    return (lowQ8 + (Math.imul(byteVal, 256 - lowQ8) >>> 7)) >>> 0;
  }
  return (256 + (Math.imul(byteVal - 128, highQ8 - 256) >>> 7)) >>> 0;
}

/** Inverse Q8 trade-off multiplier: byte 128 -> 256 (1.0x), byte 0 -> highQ8, byte 255 -> lowQ8. */
function invTraitQ8(byteVal: number, lowQ8: number, highQ8: number): number {
  return traitQ8(255 - byteVal, lowQ8, highQ8);
}

export type TissueSeedPreset = 'colony' | 'scattered' | 'band' | 'twin-reefs' | 'lineages';

export class TissueSim {
  readonly cfg: TissueConfig;
  readonly p: PackedTissueParams;
  readonly nTiles: number;

  // Conserved integer matter fields (u32, Q10)
  A: Uint32Array;
  F: Uint32Array;
  W: Uint32Array; // length nTiles * 5 (interleaved: C1, C2, H1, H2, M)

  // Heritable per-tile architecture genome (non-matter u32: [gMortar, gShell, gMosaic, gBud])
  G: Uint32Array;

  // Scratch / auxiliary fields (non-matter)
  private A2: Uint32Array;
  private F2: Uint32Array;
  private W2: Uint32Array;
  private G2: Uint32Array;
  private mu: Int32Array; // length nTiles * 5
  private jE: Int32Array; // length nTiles * 5
  private jS: Int32Array; // length nTiles * 5
  private jAE: Int32Array; // length nTiles
  private jAS: Int32Array; // length nTiles
  private jFE: Int32Array; // length nTiles
  private jFS: Int32Array; // length nTiles

  // Darcy pressure & conductance auxiliary arrays (exact integer, periodic torus)
  readonly pressure: Int32Array;
  readonly gE: Uint16Array; // east face conductance
  readonly gS: Uint16Array; // south face conductance
  readonly fluxE: Int32Array; // east face Darcy flux
  readonly fluxS: Int32Array; // south face Darcy flux
  readonly shear: Uint32Array; // per-tile local flux magnitude

  stepCount = 0;
  initTotalMatter = 0n;

  constructor(cfg: TissueConfig, preset: TissueSeedPreset = 'scattered') {
    this.cfg = cfg;
    this.p = packTissueParams(cfg);
    this.nTiles = this.p.width * this.p.height;

    this.A = new Uint32Array(this.nTiles);
    this.F = new Uint32Array(this.nTiles);
    this.W = new Uint32Array(this.nTiles * TISSUE_PHASES);
    this.G = new Uint32Array(this.nTiles);

    this.A2 = new Uint32Array(this.nTiles);
    this.F2 = new Uint32Array(this.nTiles);
    this.W2 = new Uint32Array(this.nTiles * TISSUE_PHASES);
    this.G2 = new Uint32Array(this.nTiles);

    this.mu = new Int32Array(this.nTiles * TISSUE_PHASES);
    this.jE = new Int32Array(this.nTiles * TISSUE_PHASES);
    this.jS = new Int32Array(this.nTiles * TISSUE_PHASES);
    this.jAE = new Int32Array(this.nTiles);
    this.jAS = new Int32Array(this.nTiles);
    this.jFE = new Int32Array(this.nTiles);
    this.jFS = new Int32Array(this.nTiles);

    this.pressure = new Int32Array(this.nTiles);
    this.gE = new Uint16Array(this.nTiles);
    this.gS = new Uint16Array(this.nTiles);
    this.fluxE = new Int32Array(this.nTiles);
    this.fluxS = new Int32Array(this.nTiles);
    this.shear = new Uint32Array(this.nTiles);

    this.reset(preset);
  }

  reset(preset: TissueSeedPreset = 'scattered'): void {
    const W = this.p.width;
    const H = this.p.height;
    const seed = this.p.seed;
    const perTile = Math.max(256, Math.round(this.cfg.initMatterPerTile)) >>> 0;

    this.stepCount = 0;
    this.W.fill(0);
    this.G.fill(BASELINE_GENE);
    this.pressure.fill(0);
    this.fluxE.fill(0);
    this.fluxS.fill(0);
    this.shear.fill(0);

    // Start with 65% A, 35% F everywhere before carving out seeds (exact conservation)
    const fInit = Math.floor(perTile * 0.35);
    const aInit = perTile - fInit;
    this.A.fill(aInit);
    this.F.fill(fInit);

    const plantCell = (
      cx: number,
      cy: number,
      corePhase: number,
      shellPhase: number,
      rCore: number,
      rShell: number,
      gene = BASELINE_GENE,
    ) => {
      const sp = this.p.singleShell ? PH.H1 : shellPhase;
      for (let dy = -rShell; dy <= rShell; dy++) {
        for (let dx = -rShell; dx <= rShell; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > rShell * rShell) continue;
          const x = ((cx + dx) % W + W) % W;
          const y = ((cy + dy) % H + H) % H;
          const i = y * W + x;
          const base = i * TISSUE_PHASES;
          const avail = (this.A[i] + this.F[i]) >>> 0;
          if (avail < 256) continue;
          const want = d2 <= rCore * rCore ? 860 : 720;
          const take = want < avail ? want : avail;
          const fromA = take < this.A[i] ? take : this.A[i];
          const fromF = take - fromA;
          this.A[i] -= fromA;
          this.F[i] -= fromF;
          if (d2 <= rCore * rCore) {
            this.W[base + corePhase] += take;
          } else {
            this.W[base + sp] += take;
          }
          this.G[i] = gene;
        }
      }
    };

    const plantMortarNode = (cx: number, cy: number, rad: number) => {
      if (this.p.kMortarQ16 === 0 && this.p.kMortarJuncQ16 === 0) return;
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy > rad * rad) continue;
          const x = ((cx + dx) % W + W) % W;
          const y = ((cy + dy) % H + H) % H;
          const i = y * W + x;
          const avail = (this.A[i] + this.F[i]) >>> 0;
          const take = Math.min(720, avail);
          const fromA = Math.min(take, this.A[i]);
          this.A[i] -= fromA;
          this.F[i] -= take - fromA;
          this.W[i * TISSUE_PHASES + PH.M] += take;
        }
      }
    };

    if (preset === 'colony') {
      const cx = Math.floor(W * 0.32);
      const cy = Math.floor(H * 0.5);
      const offsets = [
        [0, -9, PH.C1, PH.H1],
        [0, 9, PH.C2, PH.H2],
        [-9, 0, PH.C1, PH.H2],
        [9, 0, PH.C2, PH.H1],
        [6, -7, PH.C2, PH.H1],
        [6, 7, PH.C1, PH.H2],
      ];
      for (const [dx, dy, c, h] of offsets) {
        plantCell(cx + dx, cy + dy, c, h, 3, 5, BASELINE_GENE);
      }
      plantMortarNode(cx - 2, cy, 2);
    } else if (preset === 'band') {
      const x0 = Math.floor(W * 0.32);
      const count = Math.max(6, Math.floor(H / 16));
      for (let k = 0; k < count; k++) {
        const cy = Math.floor(((k + 0.5) * H) / count);
        const jitterX = (tissueHash32(seed, 0, k, 900) % 9) - 4;
        const c = k & 1 ? PH.C2 : PH.C1;
        const h = k & 1 ? PH.H2 : PH.H1;
        plantCell(x0 + jitterX, cy, c, h, 3, 5, BASELINE_GENE);
        plantCell(x0 + jitterX + 9, cy + (k & 1 ? 4 : -4), c ^ 1, h === PH.H1 ? PH.H2 : PH.H1, 2, 4, BASELINE_GENE);
      }
    } else if (preset === 'twin-reefs') {
      const positions = [
        [Math.floor(W * 0.25), Math.floor(H * 0.26)],
        [Math.floor(W * 0.25), Math.floor(H * 0.74)],
        [Math.floor(W * 0.58), Math.floor(H * 0.50)],
      ];
      for (let g = 0; g < positions.length; g++) {
        const [gx, gy] = positions[g];
        for (let k = 0; k < 5; k++) {
          const ang = (k * 2 * Math.PI) / 5;
          const dx = Math.round(Math.cos(ang) * 8);
          const dy = Math.round(Math.sin(ang) * 8);
          plantCell(gx + dx, gy + dy, (g + k) & 1 ? PH.C2 : PH.C1, k & 1 ? PH.H2 : PH.H1, 3, 5, BASELINE_GENE);
        }
      }
    } else if (preset === 'lineages') {
      // Three distinct founding architectural archetypes competing & evolving in the same current:
      // 1. Fortress Reef (high mortar, low budding, strong mosaic)
      // 2. Budding Archipelago (moderate mortar, high budding/dispersal, lean shells)
      // 3. Sheet Honeycomb (high shell, low mosaic, moderate anchoring)
      const founders: [number, number, number][] = [
        [Math.floor(W * 0.22), Math.floor(H * 0.22), packGeneBytes(210, 140, 195, 48)],
        [Math.floor(W * 0.22), Math.floor(H * 0.52), packGeneBytes(92, 96, 130, 215)],
        [Math.floor(W * 0.22), Math.floor(H * 0.80), packGeneBytes(140, 200, 56, 115)],
        [Math.floor(W * 0.62), Math.floor(H * 0.36), packGeneBytes(185, 115, 210, 165)],
        [Math.floor(W * 0.62), Math.floor(H * 0.68), packGeneBytes(110, 165, 90, 185)],
      ];
      for (let g = 0; g < founders.length; g++) {
        const [gx, gy, gene] = founders[g];
        for (let k = 0; k < 5; k++) {
          const ang = (k * 2 * Math.PI) / 5;
          const dx = Math.round(Math.cos(ang) * 8);
          const dy = Math.round(Math.sin(ang) * 8);
          plantCell(gx + dx, gy + dy, (g + k) & 1 ? PH.C2 : PH.C1, k & 1 ? PH.H2 : PH.H1, 3, 5, gene);
        }
      }
    } else {
      // 'scattered': well-spaced nested droplets across the tile so clusters coalesce from scratch
      const nDrops = Math.max(12, Math.floor((W * H) / 680));
      for (let k = 0; k < nDrops; k++) {
        const h1 = tissueHash32(seed, 0, k, 1);
        const h2 = tissueHash32(seed, 0, k, 2);
        const cx = h1 % W;
        const cy = h2 % H;
        const c = k & 1 ? PH.C2 : PH.C1;
        const h = (k >>> 1) & 1 ? PH.H2 : PH.H1;
        plantCell(cx, cy, c, h, 2, 4, BASELINE_GENE);
      }
    }

    this.initTotalMatter = this.totalMatter();
    this.updateFlow(true);
  }

  totalMatter(): bigint {
    let sum = 0n;
    for (let i = 0; i < this.nTiles; i++) {
      sum += BigInt(this.A[i] + this.F[i]);
    }
    for (let i = 0; i < this.W.length; i++) {
      sum += BigInt(this.W[i]);
    }
    return sum;
  }

  matterResidual(): bigint {
    return this.totalMatter() - this.initTotalMatter;
  }

  /** Current signed flow drive D (supports steady or tidal oscillation). */
  currentDrive(step = this.stepCount): number {
    const d = this.p.flowDrive;
    if (d === 0) return 0;
    if (this.p.flowPeriod === 0) return d;
    return (((step / this.p.flowPeriod) | 0) & 1) === 0 ? d : -d;
  }

  /**
   * Periodic-torus integer Darcy pressure solver:
   *   div(g * (grad(p) - D * x_hat)) = 0
   * Zero wall seams, exact integer arithmetic, identical on CPU and WGSL.
   */
  updateFlow(fullReset = false): void {
    const W = this.p.width;
    const H = this.p.height;
    const N = this.nTiles;
    const drive = this.currentDrive();

    if (drive === 0) {
      this.pressure.fill(0);
      this.gE.fill(this.p.condOpen);
      this.gS.fill(this.p.condOpen);
      this.fluxE.fill(0);
      this.fluxS.fill(0);
      this.shear.fill(0);
      return;
    }

    const condOpen = this.p.condOpen;
    const condCell = this.p.condCell;
    const condMortar = this.p.condMortar;
    const tileG = new Uint16Array(N);
    for (let i = 0; i < N; i++) {
      const base = i * TISSUE_PHASES;
      const m = this.W[base + PH.M];
      const living = (this.W[base + PH.C1] + this.W[base + PH.C2] + this.W[base + PH.H1] + this.W[base + PH.H2]) >>> 0;
      const mFrac = m > TISSUE_SCALE ? TISSUE_SCALE : m;
      const lFrac = living > TISSUE_SCALE ? TISSUE_SCALE : living;
      const gAfterCell = condOpen - (((condOpen - condCell) * lFrac) >>> 10);
      const gFinal = gAfterCell - ((Math.max(0, gAfterCell - condMortar) * mFrac) >>> 10);
      tileG[i] = Math.max(condMortar, gFinal);
    }

    for (let y = 0; y < H; y++) {
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const gi = tileG[i];
        const ge = tileG[y0 + xR];
        const gs = tileG[yD + x];
        this.gE[i] = gi < ge ? gi : ge;
        this.gS[i] = gi < gs ? gi : gs;
      }
    }

    const sweeps = fullReset ? this.p.flowRelaxSweeps * 2 : this.p.flowRelaxSweeps;
    const pr = this.pressure;
    const gE = this.gE;
    const gS = this.gS;

    for (let s = 0; s < sweeps; s++) {
      for (let color = 0; color < 2; color++) {
        for (let y = 0; y < H; y++) {
          const yU = (y > 0 ? y - 1 : H - 1) * W;
          const y0 = y * W;
          const yD = (y + 1 < H ? y + 1 : 0) * W;
          const xStart = (y + color) & 1;
          for (let x = xStart; x < W; x += 2) {
            const xL = x > 0 ? x - 1 : W - 1;
            const xR = x + 1 < W ? x + 1 : 0;
            const i = y0 + x;
            const gL = gE[y0 + xL];
            const gR = gE[i];
            const gU = gS[yU + x];
            const gD = gS[i];
            const denom = (gL + gR + gU + gD) | 0;
            const rhs =
              (Math.imul(gL, pr[y0 + xL]) +
                Math.imul(gR, pr[y0 + xR]) +
                Math.imul(gU, pr[yU + x]) +
                Math.imul(gD, pr[yD + x]) +
                Math.imul(gL - gR, drive)) |
              0;
            const target = (rhs / denom) | 0;
            const next = (pr[i] + (((target - pr[i]) * 3) >> 1) - (pr[i] >> 9)) | 0;
            pr[i] = next > 65536 ? 65536 : next < -65536 ? -65536 : next;
          }
        }
      }
    }

    for (let y = 0; y < H; y++) {
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const dpE = (pr[i] - pr[y0 + xR] + drive) | 0;
        const dpS = (pr[i] - pr[yD + x]) | 0;
        this.fluxE[i] = Math.imul(gE[i], dpE) >> 8;
        this.fluxS[i] = Math.imul(gS[i], dpS) >> 8;
      }
    }

    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * W;
      const y0 = y * W;
      for (let x = 0; x < W; x++) {
        const xL = x > 0 ? x - 1 : W - 1;
        const i = y0 + x;
        const fxL = this.fluxE[y0 + xL];
        const fxR = this.fluxE[i];
        const fyU = this.fluxS[yU + x];
        const fyD = this.fluxS[i];
        const avgX = Math.abs(fxL) + Math.abs(fxR);
        const avgY = Math.abs(fyU) + Math.abs(fyD);
        this.shear[i] = ((avgX + avgY) >>> 1) >>> 0;
      }
    }
  }

  step(): void {
    const step = (++this.stepCount) >>> 0;
    const p = this.p;
    const W = p.width;
    const H = p.height;
    const N = this.nTiles;
    const seed = p.seed;

    // Periodic Darcy flow refresh
    if (p.flowDrive > 0 && (step % p.flowUpdateEvery === 0 || (p.flowPeriod > 0 && step % p.flowPeriod === 0))) {
      this.updateFlow(false);
    }

    // -------------------------------------------------------------------------
    // Pass 1: Local conserved active chemistry + heritable trait expression & mutation
    // -------------------------------------------------------------------------
    const synDem = new Uint32Array(TISSUE_PHASES);
    for (let i = 0; i < N; i++) {
      const base = i * TISSUE_PHASES;
      let a = this.A[i];
      let f = this.F[i];

      const c1_0 = this.W[base + PH.C1];
      const c2_0 = this.W[base + PH.C2];
      const h1_0 = this.W[base + PH.H1];
      const h2_0 = this.W[base + PH.H2];
      const m_0 = this.W[base + PH.M];

      const geneWord = this.G[i];
      const gMortarByte = p.evolveGenes ? geneWord & 0xff : 128;
      const gShellByte = p.evolveGenes ? (geneWord >>> 8) & 0xff : 128;
      const gBudByte = p.evolveGenes ? (geneWord >>> 24) & 0xff : 128;

      const mortarMultQ8 = traitQ8(gMortarByte, 56, 620); // 0.22x .. 2.42x
      const shellMultQ8 = traitQ8(gShellByte, 128, 448); // 0.50x .. 1.75x
      const coreTradeQ8 = invTraitQ8(gShellByte, 208, 304); // 1.19x (lean) .. 0.81x (thick coat)
      const erodeMultQ8 = traitQ8(gBudByte, 128, 448); // 0.50x (armored) .. 1.75x (fragile budding necks)

      // Translucent shells H1/H2 let light through (only dense cores C and opaque mortar M shade light)
      const shade = (c1_0 + c2_0 + ((h1_0 + h2_0) >>> 2) + m_0) >>> 0;
      const solvQ10 = shade < TISSUE_SCALE ? TISSUE_SCALE - shade : 0;

      // 1a. Light activation: A -> F
      if (a > 0 && p.kLightQ16 > 0 && solvQ10 > 0) {
        const lightRateQ16 = Math.imul(p.kLightQ16, solvQ10) >>> 10;
        let dAF = mulStochQ16(a, lightRateQ16, tissueHash32(seed, step, i, 10));
        if (dAF > a) dAF = a;
        a -= dAF;
        f += dAF;
      }

      // 1b. Hydrolysis of living phases W_m -> A (m = 0..3)
      const f0 = f;
      for (let m = 0; m < 4; m++) {
        let wm = this.W[base + m];
        if (wm === 0) continue;
        let dWA = mulStochQ16(wm, p.kDegQ16[m], tissueHash32(seed, step, i, 20 + m));
        if (dWA > wm) dWA = wm;
        wm -= dWA;
        a += dWA;
        this.W[base + m] = wm;
      }

      // 1c. Mortar shear erosion + slow abiotic weathering: M -> A
      if (m_0 > 0) {
        let mCur = m_0;
        const sh = this.shear[i];
        if (p.kErodeQ16 > 0 && sh > p.shearThresh) {
          const excess = Math.min(1024, sh - p.shearThresh);
          const effKErode = Math.min(65536, (Math.imul(p.kErodeQ16, erodeMultQ8) >>> 8) >>> 0);
          const erodeRate = Math.min(65536, (Math.imul(effKErode, excess) >>> 8) >>> 0);
          let dEr = mulStochQ16(mCur, erodeRate, tissueHash32(seed, step, i, 26));
          if (dEr > mCur) dEr = mCur;
          mCur -= dEr;
          a += dEr;
        }
        if (mCur > 0 && p.kWeatherQ16 > 0) {
          let dWe = mulStochQ16(mCur, p.kWeatherQ16, tissueHash32(seed, step, i, 27));
          if (dWe > mCur) dWe = mCur;
          mCur -= dWe;
          a += dWe;
        }
        this.W[base + PH.M] = mCur;
      }

      // 1d. Symmetric synthesis demands from F0
      let demSum = 0;
      const c1Cap = c1_0 > 1536 ? 1536 : c1_0;
      const c2Cap = c2_0 > 1536 ? 1536 : c2_0;
      const cTotCap = Math.min(1536, (c1_0 + c2_0) >>> 0);
      const h1Cap = h1_0 > 1536 ? 1536 : h1_0;
      const h2Cap = h2_0 > 1536 ? 1536 : h2_0;
      const hTot0 = (h1_0 + h2_0) >>> 0;
      const hTotCap = hTot0 > 1536 ? 1536 : hTot0;

      for (let m = 0; m < TISSUE_PHASES; m++) synDem[m] = 0;

      if (f0 > 0) {
        const f0Clamped = f0 > 0xffff ? 0xffff : f0;
        const effKSynC1 = (Math.imul(p.kSynQ16[PH.C1], coreTradeQ8) >>> 8) >>> 0;
        const effKSynC2 = (Math.imul(p.kSynQ16[PH.C2], coreTradeQ8) >>> 8) >>> 0;
        const effKCrossShell = (Math.imul(p.kCrossShellQ16, shellMultQ8) >>> 8) >>> 0;

        // C1 & C2: self-catalysis + cross-feeding (C1 <-> C2)
        if (c1_0 > 0) {
          const selfQ10 = Math.imul(c1Cap, c1Cap) >>> 10;
          const crossQ10 = Math.imul(c1Cap, c2Cap) >>> 10;
          const rateQ16 = Math.min(
            65536,
            ((Math.imul(effKSynC1, selfQ10) >>> 10) + (Math.imul(p.kCrossCoreQ16, crossQ10) >>> 10)) >>> 0,
          );
          const demQ8 = (Math.imul(f0Clamped, rateQ16) >>> 8) >>> 0;
          synDem[PH.C1] = demQ8;
          demSum = (demSum + demQ8) >>> 0;
        }
        if (c2_0 > 0) {
          const selfQ10 = Math.imul(c2Cap, c2Cap) >>> 10;
          const crossQ10 = Math.imul(c2Cap, c1Cap) >>> 10;
          const rateQ16 = Math.min(
            65536,
            ((Math.imul(effKSynC2, selfQ10) >>> 10) + (Math.imul(p.kCrossCoreQ16, crossQ10) >>> 10)) >>> 0,
          );
          const demQ8 = (Math.imul(f0Clamped, rateQ16) >>> 8) >>> 0;
          synDem[PH.C2] = demQ8;
          demSum = (demSum + demQ8) >>> 0;
        }

        // H1 & H2: sub-critical self-catalysis + heritable interfacial Core cross-catalysis
        if (h1_0 > 0) {
          const selfQ10 = Math.imul(h1Cap, h1Cap) >>> 10;
          const crossQ10 = Math.imul(h1Cap, cTotCap) >>> 10;
          const rateQ16 = Math.min(
            65536,
            ((Math.imul(p.kSynQ16[PH.H1], selfQ10) >>> 10) + (Math.imul(effKCrossShell, crossQ10) >>> 10)) >>> 0,
          );
          const demQ8 = (Math.imul(f0Clamped, rateQ16) >>> 8) >>> 0;
          synDem[PH.H1] = demQ8;
          demSum = (demSum + demQ8) >>> 0;
        }
        if (h2_0 > 0) {
          const selfQ10 = Math.imul(h2Cap, h2Cap) >>> 10;
          const crossQ10 = Math.imul(h2Cap, cTotCap) >>> 10;
          const rateQ16 = Math.min(
            65536,
            ((Math.imul(p.kSynQ16[PH.H2], selfQ10) >>> 10) + (Math.imul(effKCrossShell, crossQ10) >>> 10)) >>> 0,
          );
          const demQ8 = (Math.imul(f0Clamped, rateQ16) >>> 8) >>> 0;
          synDem[PH.H2] = demQ8;
          demSum = (demSum + demQ8) >>> 0;
        }

        // Mortar M: precipitates at shell rims & inter-cell H1-H2 seams / existing M edges
        const mCur = this.W[base + PH.M];
        if ((p.kMortarQ16 > 0 || p.kMortarJuncQ16 > 0) && hTot0 >= 96 && cTotCap < 256 && mCur < p.mCap) {
          const sh = this.shear[i];
          const lowShearQ10 = Math.floor((p.shearGateK * 1024) / (p.shearGateK + sh)) >>> 0;
          const rimQ10 = hTotCap > 1024 ? 1024 : hTotCap;
          const seamQ10 = Math.min(1024, (Math.imul(h1Cap, h2Cap) >>> 8) >>> 0);
          const wallSeedQ10 = Math.min(1024, (Math.imul(hTotCap, Math.min(1024, mCur)) >>> 9) >>> 0);
          const juncQ10 = seamQ10 > wallSeedQ10 ? seamQ10 : wallSeedQ10;

          const effKMortar = Math.min(65536, (Math.imul(p.kMortarQ16, mortarMultQ8) >>> 8) >>> 0);
          const effKMortarJunc = Math.min(65536, (Math.imul(p.kMortarJuncQ16, mortarMultQ8) >>> 8) >>> 0);
          const baseRate = Math.imul(effKMortar, rimQ10) >>> 10;
          const juncRate = Math.imul(effKMortarJunc, juncQ10) >>> 10;
          const rateQ16 = Math.min(65536, (Math.imul((baseRate + juncRate) >>> 0, lowShearQ10) >>> 10) >>> 0);
          const demQ8 = (Math.imul(f0Clamped, rateQ16) >>> 8) >>> 0;
          synDem[PH.M] = demQ8;
          demSum = (demSum + demQ8) >>> 0;
        }
      }

      let livingSynth = 0;
      if (demSum > 0 && f0 > 0) {
        const f0Q8 = ((f0 > 0xffff ? 0xffff : f0) << 8) >>> 0;
        let fLeft = f0;
        const m0 = tissueHash32(seed, step, i, 35) % TISSUE_PHASES;
        for (let off = 0; off < TISSUE_PHASES && fLeft > 0; off++) {
          const m = (m0 + off) % TISSUE_PHASES;
          const dem = synDem[m];
          if (dem === 0) continue;
          let effQ8 = dem;
          if (demSum > f0Q8) {
            const num = f0Q8 >>> 8;
            const den = Math.max(1, demSum >>> 8);
            const scaleQ16 = Math.floor(((num << 16) >>> 0) / den) >>> 0;
            effQ8 = mulStochQ16(dem, scaleQ16 > 65536 ? 65536 : scaleQ16, 0);
          }
          const rnd = tissueHash32(seed, step, i, 40 + m) & 0xff;
          let dFW = ((effQ8 + rnd) >>> 8) >>> 0;
          if (dFW > fLeft) dFW = fLeft;
          if (m === PH.M) {
            const head = this.W[base + PH.M] < p.mCap ? (p.mCap - this.W[base + PH.M]) >>> 0 : 0;
            if (dFW > head) dFW = head;
          } else {
            livingSynth = (livingSynth + dFW) >>> 0;
          }
          fLeft -= dFW;
          f -= dFW;
          this.W[base + m] += dFW;
        }
      }

      // 1e. Rare conserved identity flips (C1 <-> C2, H1 <-> H2)
      if (p.mutSwitchU32 > 0 && tissueHash32(seed, step, i, 55) < p.mutSwitchU32) {
        const which = tissueHash32(seed, step, i, 56) & 1;
        if (which === 0) {
          const c1 = this.W[base + PH.C1];
          const c2 = this.W[base + PH.C2];
          if (c1 >= 32 && c1 >= c2) {
            const q = c1 >>> 2;
            this.W[base + PH.C1] = c1 - q;
            this.W[base + PH.C2] = c2 + q;
          } else if (c2 >= 32) {
            const q = c2 >>> 2;
            this.W[base + PH.C2] = c2 - q;
            this.W[base + PH.C1] = c1 + q;
          }
        } else if (p.singleShell === 0) {
          const h1 = this.W[base + PH.H1];
          const h2 = this.W[base + PH.H2];
          if (h1 >= 32 && h1 >= h2) {
            const q = h1 >>> 2;
            this.W[base + PH.H1] = h1 - q;
            this.W[base + PH.H2] = h2 + q;
          } else if (h2 >= 32) {
            const q = h2 >>> 2;
            this.W[base + PH.H2] = h2 - q;
            this.W[base + PH.H1] = h1 + q;
          }
        }
      }

      // 1f. Heritable genome mutation during active living synthesis (runs in neutral control too!)
      if (livingSynth > 0 && p.mutGeneU32 > 0 && tissueHash32(seed, step, i, 60) < p.mutGeneU32) {
        const rm = tissueHash32(seed, step, i, 61);
        const traitIdx = rm & 3;
        const span = (p.mutGeneStep * 2 + 1) >>> 0;
        let delta = ((rm >>> 8) % span) - p.mutGeneStep;
        if (delta === 0) delta = 1;
        const shift = traitIdx << 3;
        const curByte = (geneWord >>> shift) & 0xff;
        const nextByte = Math.max(8, Math.min(248, curByte + delta)) & 0xff;
        const mask = (~(0xff << shift)) >>> 0;
        this.G[i] = ((geneWord & mask) | (nextByte << shift)) >>> 0;
      }

      this.A[i] = a;
      this.F[i] = f;
    }

    // -------------------------------------------------------------------------
    // Pass 2: Multi-Phase Flory-Huggins Chemical Potential mu[tile * 5 + m]
    // -------------------------------------------------------------------------
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * W;
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xL = x > 0 ? x - 1 : W - 1;
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const base = i * TISSUE_PHASES;

        const gMosaicByte = p.evolveGenes ? (this.G[i] >>> 16) & 0xff : 128;
        const mosaicMultQ8 = traitQ8(gMosaicByte, 48, 620); // 0.19x (fused sheets) .. 2.42x (tight mosaic)

        let wTot = 0;
        for (let m = 0; m < TISSUE_PHASES; m++) wTot = (wTot + this.W[base + m]) >>> 0;
        const cTotCap = wTot > 4096 ? 4096 : wTot;

        let f1Q10 = 0;
        let term2 = 0;
        let packTerm = 0;
        if (cTotCap < 1024) {
          let bBarQ16 = 0;
          for (let j = 0; j < TISSUE_PHASES; j++) {
            bBarQ16 = (bBarQ16 + (Math.imul(this.W[base + j], p.bulkBQ16[j]) >>> 10)) >>> 0;
          }
          const oneMinus = (1024 - cTotCap) | 0;
          const u1 = Math.imul(cTotCap | 0, oneMinus) >> 10;
          f1Q10 = Math.imul(u1, oneMinus) >> 10;
          const f2Q10 = Math.imul(oneMinus, (1024 - 3 * (cTotCap | 0)) | 0) >> 10;
          term2 = Math.imul(bBarQ16 | 0, f2Q10) >> 17;
        } else {
          packTerm = Math.imul(p.kPackQ16 | 0, (cTotCap - 1024) | 0) >> 16;
        }

        for (let m = 0; m < TISSUE_PHASES; m++) {
          const wm = this.W[base + m];
          const wmCap = wm > 4096 ? 4096 : wm;
          const capW = (v: number) => (v > 4096 ? 4096 : v);
          const card =
            capW(this.W[(y0 + xR) * TISSUE_PHASES + m]) +
            capW(this.W[(y0 + xL) * TISSUE_PHASES + m]) +
            capW(this.W[(yD + x) * TISSUE_PHASES + m]) +
            capW(this.W[(yU + x) * TISSUE_PHASES + m]);
          const diag =
            capW(this.W[(yU + xL) * TISSUE_PHASES + m]) +
            capW(this.W[(yU + xR) * TISSUE_PHASES + m]) +
            capW(this.W[(yD + xL) * TISSUE_PHASES + m]) +
            capW(this.W[(yD + xR) * TISSUE_PHASES + m]);
          const lap9Raw = (4 * card + diag - 20 * wmCap) | 0;
          const lapClamped = lap9Raw > 65536 ? 65536 : lap9Raw < -65536 ? -65536 : lap9Raw;
          const lapTerm = Math.imul(p.kappa6Q16[m] | 0, lapClamped) >> 16;

          let bulkTerm = packTerm;
          if (cTotCap < 1024) {
            const term1 = Math.imul(p.bulkBQ16[m] | 0, f1Q10) >> 17;
            bulkTerm = (term1 + term2) | 0;
          }

          let chiTerm = 0;
          for (let k = 0; k < TISSUE_PHASES; k++) {
            if (k === m) continue;
            const wk = this.W[base + k];
            const wkCap = wk > 2048 ? 2048 : wk;
            let chiMK = p.chiQ16[m * TISSUE_PHASES + k];
            // Heritable mosaic trait modulates H1<->H2 and H<->M interfacial tension
            if (m >= PH.H1 && k >= PH.H1 && chiMK > 0) {
              chiMK = Math.min(262144, (Math.imul(chiMK, mosaicMultQ8) >>> 8) >>> 0);
            }
            chiTerm = (chiTerm + (Math.imul(chiMK | 0, wkCap | 0) >> 16)) | 0;
          }

          this.mu[base + m] = (bulkTerm + chiTerm - lapTerm) | 0;
        }
      }
    }

    // -------------------------------------------------------------------------
    // Pass 3: Conservative Edge Fluxes (Cahn-Hilliard + Darcy + Cohesive Budding Drift)
    // -------------------------------------------------------------------------
    for (let y = 0; y < H; y++) {
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const iE = y0 + xR;
        const iS = yD + x;
        const base = i * TISSUE_PHASES;
        const baseE = iE * TISSUE_PHASES;
        const baseS = iS * TISSUE_PHASES;

        const fx = this.fluxE[i];
        const fy = this.fluxS[i];

        // 3a. Soluble A and F edge fluxes: diffusion + upwind Darcy advection
        {
          const rA = tissueHash32(seed, step, i, 200);
          const rF = tissueHash32(seed, step, i, 202);
          const advRateQ16 = p.advectSolubleQ16 > 0 ? Math.min(16384, (Math.imul(Math.abs(fx), p.advectSolubleQ16) >>> 8) >>> 0) : 0;

          const aI = this.A[i];
          const aE = this.A[iE];
          const dA = (aI - aE) | 0;
          const diffA = ((Math.imul(p.diffAQ16, dA >> 16) | 0) + ((Math.imul(p.diffAQ16, dA & 0xffff) + (rA & 0xffff)) >> 16)) | 0;
          let advA = 0;
          if (advRateQ16 > 0) {
            advA = fx > 0 ? mulStochQ16(aI, advRateQ16, rA >>> 16) : -mulStochQ16(aE, advRateQ16, rA >>> 16);
          }
          let jA = (diffA + advA) | 0;
          if (jA > (aI >>> 2)) jA = aI >>> 2;
          if (jA < -(aE >>> 2)) jA = -(aE >>> 2);
          this.jAE[i] = jA;

          const fI = this.F[i];
          const fE = this.F[iE];
          const dF = (fI - fE) | 0;
          const diffF = ((Math.imul(p.diffFQ16, dF >> 16) | 0) + ((Math.imul(p.diffFQ16, dF & 0xffff) + (rF & 0xffff)) >> 16)) | 0;
          let advF = 0;
          if (advRateQ16 > 0) {
            advF = fx > 0 ? mulStochQ16(fI, advRateQ16, rF >>> 16) : -mulStochQ16(fE, advRateQ16, rF >>> 16);
          }
          let jF = (diffF + advF) | 0;
          if (jF > (fI >>> 2)) jF = fI >>> 2;
          if (jF < -(fE >>> 2)) jF = -(fE >>> 2);
          this.jFE[i] = jF;
        }

        {
          const rA = tissueHash32(seed, step, i, 201);
          const rF = tissueHash32(seed, step, i, 203);
          const advRateQ16 = p.advectSolubleQ16 > 0 ? Math.min(16384, (Math.imul(Math.abs(fy), p.advectSolubleQ16) >>> 8) >>> 0) : 0;

          const aI = this.A[i];
          const aS = this.A[iS];
          const dA = (aI - aS) | 0;
          const diffA = ((Math.imul(p.diffAQ16, dA >> 16) | 0) + ((Math.imul(p.diffAQ16, dA & 0xffff) + (rA & 0xffff)) >> 16)) | 0;
          let advA = 0;
          if (advRateQ16 > 0) {
            advA = fy > 0 ? mulStochQ16(aI, advRateQ16, rA >>> 16) : -mulStochQ16(aS, advRateQ16, rA >>> 16);
          }
          let jA = (diffA + advA) | 0;
          if (jA > (aI >>> 2)) jA = aI >>> 2;
          if (jA < -(aS >>> 2)) jA = -(aS >>> 2);
          this.jAS[i] = jA;

          const fI = this.F[i];
          const fS = this.F[iS];
          const dF = (fI - fS) | 0;
          const diffF = ((Math.imul(p.diffFQ16, dF >> 16) | 0) + ((Math.imul(p.diffFQ16, dF & 0xffff) + (rF & 0xffff)) >> 16)) | 0;
          let advF = 0;
          if (advRateQ16 > 0) {
            advF = fy > 0 ? mulStochQ16(fI, advRateQ16, rF >>> 16) : -mulStochQ16(fS, advRateQ16, rF >>> 16);
          }
          let jF = (diffF + advF) | 0;
          if (jF > (fI >>> 2)) jF = fI >>> 2;
          if (jF < -(fS >>> 2)) jF = -(fS >>> 2);
          this.jFS[i] = jF;
        }

        // 3b. Phase-separating species W[0..4]: Cahn-Hilliard + Cohesive M-pinned Propagule Drift
        const livI = (this.W[base + PH.C1] + this.W[base + PH.C2] + this.W[base + PH.H1] + this.W[base + PH.H2]) >>> 0;
        const livE = (this.W[baseE + PH.C1] + this.W[baseE + PH.C2] + this.W[baseE + PH.H1] + this.W[baseE + PH.H2]) >>> 0;
        const livS = (this.W[baseS + PH.C1] + this.W[baseS + PH.C2] + this.W[baseS + PH.H1] + this.W[baseS + PH.H2]) >>> 0;

        // Nonlinear cohesion gate: diffuse wisps (donorLiv <= budCohesionMin) do NOT smear;
        // dense coherent multi-cell lobes detach & ride the current intact when unpinned from M!
        const donorLivE = fx >= 0 ? livI : livE;
        const donorLivS = fy >= 0 ? livI : livS;
        const donorGeneE = fx >= 0 ? this.G[i] : this.G[iE];
        const donorGeneS = fy >= 0 ? this.G[i] : this.G[iS];

        const gBudE = p.evolveGenes ? (donorGeneE >>> 24) & 0xff : 128;
        const gBudS = p.evolveGenes ? (donorGeneS >>> 24) & 0xff : 128;
        const effPinKE = p.pinK > 0 ? Math.max(4, (Math.imul(p.pinK, traitQ8(gBudE, 48, 720)) >>> 8) >>> 0) : 0;
        const effPinKS = p.pinK > 0 ? Math.max(4, (Math.imul(p.pinK, traitQ8(gBudS, 48, 720)) >>> 8) >>> 0) : 0;

        const mEdgeE = (this.W[base + PH.M] + this.W[baseE + PH.M]) >>> 0;
        const mEdgeS = (this.W[base + PH.M] + this.W[baseS + PH.M]) >>> 0;
        const pinE_Q10 = effPinKE > 0 ? Math.floor((effPinKE * 1024) / (effPinKE + Math.min(16384, mEdgeE))) >>> 0 : 0;
        const pinS_Q10 = effPinKS > 0 ? Math.floor((effPinKS * 1024) / (effPinKS + Math.min(16384, mEdgeS))) >>> 0 : 0;

        const cohE_Q10 =
          donorLivE <= p.budCohesionMin
            ? 0
            : Math.min(1024, Math.floor(((donorLivE - p.budCohesionMin) << 10) / 384)) >>> 0;
        const cohS_Q10 =
          donorLivS <= p.budCohesionMin
            ? 0
            : Math.min(1024, Math.floor(((donorLivS - p.budCohesionMin) << 10) / 384)) >>> 0;

        const effPinCohE = Math.imul(pinE_Q10, cohE_Q10) >>> 10;
        const effPinCohS = Math.imul(pinS_Q10, cohS_Q10) >>> 10;

        const dropAdvE_Q16 =
          p.advectDropletQ16 > 0 && effPinCohE > 0
            ? Math.min(8192, (Math.imul(Math.imul(Math.abs(fx), p.advectDropletQ16) >>> 8, effPinCohE) >>> 10) >>> 0)
            : 0;
        const dropAdvS_Q16 =
          p.advectDropletQ16 > 0 && effPinCohS > 0
            ? Math.min(8192, (Math.imul(Math.imul(Math.abs(fy), p.advectDropletQ16) >>> 8, effPinCohS) >>> 10) >>> 0)
            : 0;

        for (let m = 0; m < TISSUE_PHASES; m++) {
          const wi = this.W[base + m];
          const mui = this.mu[base + m];
          const mobM = p.mobQ16[m];
          const diffM = p.diffWQ16[m];

          // East edge
          {
            const we = this.W[baseE + m];
            const r = tissueHash32(seed, step, i, 100 + m * 2);
            const nSigned = ((r >>> 16) - 32768) | 0;
            const noiseScale = m === PH.M ? p.noiseQ8 >>> 3 : p.noiseQ8;
            const noiseQ16 = noiseScale > 0 ? Math.imul(nSigned, noiseScale) >> 8 : 0;
            let dMu = (mui - this.mu[baseE + m]) | 0;
            if (dMu > 65535) dMu = 65535;
            else if (dMu < -65535) dMu = -65535;
            const dW = (wi - we) | 0;
            const diffHi = Math.imul(diffM, dW >> 16) | 0;
            const diffLo = Math.imul(diffM, dW & 0xffff) | 0;
            const rawQ16 = (Math.imul(mobM, dMu) + diffLo + noiseQ16 + (r & 0xffff)) | 0;
            let j = (diffHi + (rawQ16 >> 16)) | 0;
            if (m < PH.M && dropAdvE_Q16 > 0) {
              const rAdv = tissueHash32(seed, step, i, 130 + m * 2);
              j = (j + (fx > 0 ? mulStochQ16(wi, dropAdvE_Q16, rAdv) : -mulStochQ16(we, dropAdvE_Q16, rAdv))) | 0;
            }
            const maxOutI = (wi >>> 2) | 0;
            const maxOutE = (we >>> 2) | 0;
            if (j > maxOutI) j = maxOutI;
            if (j < -maxOutE) j = -maxOutE;
            this.jE[base + m] = j;
          }

          // South edge
          {
            const ws = this.W[baseS + m];
            const r = tissueHash32(seed, step, i, 101 + m * 2);
            const nSigned = ((r >>> 16) - 32768) | 0;
            const noiseScale = m === PH.M ? p.noiseQ8 >>> 3 : p.noiseQ8;
            const noiseQ16 = noiseScale > 0 ? Math.imul(nSigned, noiseScale) >> 8 : 0;
            let dMu = (mui - this.mu[baseS + m]) | 0;
            if (dMu > 65535) dMu = 65535;
            else if (dMu < -65535) dMu = -65535;
            const dW = (wi - ws) | 0;
            const diffHi = Math.imul(diffM, dW >> 16) | 0;
            const diffLo = Math.imul(diffM, dW & 0xffff) | 0;
            const rawQ16 = (Math.imul(mobM, dMu) + diffLo + noiseQ16 + (r & 0xffff)) | 0;
            let j = (diffHi + (rawQ16 >> 16)) | 0;
            if (m < PH.M && dropAdvS_Q16 > 0) {
              const rAdv = tissueHash32(seed, step, i, 131 + m * 2);
              j = (j + (fy > 0 ? mulStochQ16(wi, dropAdvS_Q16, rAdv) : -mulStochQ16(ws, dropAdvS_Q16, rAdv))) | 0;
            }
            const maxOutI = (wi >>> 2) | 0;
            const maxOutS = (ws >>> 2) | 0;
            if (j > maxOutI) j = maxOutI;
            if (j < -maxOutS) j = -maxOutS;
            this.jS[base + m] = j;
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // Pass 4: Antisymmetric Flux Divergence + Mass-Weighted Genome Lottery
    // -------------------------------------------------------------------------
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * W;
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xL = x > 0 ? x - 1 : W - 1;
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const iW = y0 + xL;
        const iE = y0 + xR;
        const iN = yU + x;
        const iS = yD + x;

        this.A2[i] = (this.A[i] - this.jAE[i] + this.jAE[iW] - this.jAS[i] + this.jAS[iN]) >>> 0;
        this.F2[i] = (this.F[i] - this.jFE[i] + this.jFE[iW] - this.jFS[i] + this.jFS[iN]) >>> 0;

        const base = i * TISSUE_PHASES;
        const baseW = iW * TISSUE_PHASES;
        const baseN = iN * TISSUE_PHASES;

        // Track retained and incoming living mass (C1+C2+H1+H2) from self, W, E, N, S
        let wSelf = 0;
        let wFromW = 0;
        let wFromE = 0;
        let wFromN = 0;
        let wFromS = 0;

        for (let m = 0; m < TISSUE_PHASES; m++) {
          const cur = this.W[base + m];
          const jeOut = this.jE[base + m];
          const jeIn = this.jE[baseW + m];
          const jsOut = this.jS[base + m];
          const jsIn = this.jS[baseN + m];

          const nextVal = (cur - jeOut + jeIn - jsOut + jsIn) >>> 0;
          this.W2[base + m] = nextVal;

          if (m < PH.M) {
            const outE = jeOut > 0 ? jeOut : 0;
            const outW = jeIn < 0 ? -jeIn : 0;
            const outS = jsOut > 0 ? jsOut : 0;
            const outN = jsIn < 0 ? -jsIn : 0;
            const outTot = (outE + outW + outS + outN) >>> 0;
            const retained = cur > outTot ? (cur - outTot) >>> 0 : 0;
            wSelf = (wSelf + retained) >>> 0;
            if (jeIn > 0) wFromW = (wFromW + jeIn) >>> 0;
            if (jeOut < 0) wFromE = (wFromE + -jeOut) >>> 0;
            if (jsIn > 0) wFromN = (wFromN + jsIn) >>> 0;
            if (jsOut < 0) wFromS = (wFromS + -jsOut) >>> 0;
          }
        }

        // Exact Flow-Lenia mass-weighted lottery for packed architecture genome G
        const wTot = (wSelf + wFromW + wFromE + wFromN + wFromS) >>> 0;
        if (wTot === 0) {
          this.G2[i] = BASELINE_GENE;
        } else {
          const pick = tissueHash32(seed, step, i, 300) % wTot;
          if (pick < wSelf) {
            this.G2[i] = this.G[i];
          } else if (pick < wSelf + wFromW) {
            this.G2[i] = this.G[iW];
          } else if (pick < wSelf + wFromW + wFromE) {
            this.G2[i] = this.G[iE];
          } else if (pick < wSelf + wFromW + wFromE + wFromN) {
            this.G2[i] = this.G[iN];
          } else {
            this.G2[i] = this.G[iS];
          }
        }
      }
    }

    // Swap buffers
    [this.A, this.A2] = [this.A2, this.A];
    [this.F, this.F2] = [this.F2, this.F];
    [this.W, this.W2] = [this.W2, this.W];
    [this.G, this.G2] = [this.G2, this.G];
  }

  /** FNV-1a 32-bit digest of the exact integer state (A, F, W, G, pressure). */
  digest(): number {
    let h = 2166136261 >>> 0;
    const mixU32 = (arr: Uint32Array) => {
      for (let i = 0; i < arr.length; i++) {
        h ^= arr[i];
        h = Math.imul(h, 16777619) >>> 0;
      }
    };
    mixU32(this.A);
    mixU32(this.F);
    mixU32(this.W);
    mixU32(this.G);
    for (let i = 0; i < this.pressure.length; i++) {
      h ^= this.pressure[i] >>> 0;
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
}
