/**
 * Phase B2: Exact Fixed-Point Integer CPU Reference for Pointer-Free Zwicker Active Droplets
 * + Conserved Obligate Phage (Kill-the-Winner).
 *
 * Bit-for-bit executable specification for the WebGPU WGSL shaders in `droplets-shaders.ts`.
 * - ZERO floating-point arithmetic inside `step()` (pure u32/i32 fixed-point).
 * - ZERO `Compartment` structs, ZERO `alive[]`, ZERO `split()`, ZERO pointers.
 * - Exact integer matter conservation: sum(A + F + sum_m W_m + sum_m P_m) === initTotalMatter.
 * - Fixed-point scale: SCALE = 1024 (Q10), rates in Q16 (65536 = 1.0).
 */

export const KERNEL_MOTIFS = 6;
export const KERNEL_SCALE = 1024; // Q10: 1024 matter units = 1.0 concentration

export interface OrganelleConfig {
  readonly coreCount: number;                 // integer in 1..5 (default 3)
  readonly bulkB: readonly number[];          // length 6, each in [0, 4.0]
  readonly kappa: readonly number[];          // length 6, each in [0, 2.0]
  readonly chiMatrix: readonly number[];      // length 36 (row-major 6x6), symmetric, diag=0, entries in [0, 4.0]
  readonly kPack: number;                     // overpacking penalty above cTot=1, in [0, 4.0]
  readonly kSyn: readonly number[];           // length 6, each in [0, 10.0]
  readonly kDeg: readonly number[];           // length 6, each in [0, 1.0]
  readonly kCross: number;                    // core->shell interfacial cross-catalysis, in [0, 10.0]
  readonly phageGateK: number;                // shell phage-diffusion gate in Q10 (0 = off, else integer 1..32768)
}

export function makeOrganelleChiMatrix(
  chiCC: number,
  chiHH: number,
  chiCH: number,
  coreCount = 3,
): number[] {
  const mat = new Array<number>(KERNEL_MOTIFS * KERNEL_MOTIFS).fill(0);
  for (let m = 0; m < KERNEL_MOTIFS; m++) {
    const mCore = m < coreCount;
    for (let k = 0; k < KERNEL_MOTIFS; k++) {
      if (m === k) {
        mat[m * KERNEL_MOTIFS + k] = 0;
      } else {
        const kCore = k < coreCount;
        mat[m * KERNEL_MOTIFS + k] = mCore && kCore ? chiCC : !mCore && !kCore ? chiHH : chiCH;
      }
    }
  }
  return mat;
}

export function defaultOrganelleConfig(overrides: Partial<OrganelleConfig> = {}): OrganelleConfig {
  const coreCount = overrides.coreCount ?? 3;
  const byClass = (coreVal: number, shellVal: number): number[] =>
    Array.from({ length: KERNEL_MOTIFS }, (_, m) => (m < coreCount ? coreVal : shellVal));
  return {
    coreCount,
    bulkB: byClass(1.6, 0.25),
    kappa: byClass(0.12, 0.03),
    chiMatrix: makeOrganelleChiMatrix(1.5, 1.5, 0.025, coreCount),
    kPack: 2.0,
    kSyn: byClass(1.05, 0.30),
    kDeg: byClass(0.06, 0.06),
    kCross: 1.6,
    phageGateK: 128,
    ...overrides,
  };
}

export interface ReefConfig {
  readonly kCalcify: readonly number[];       // length 6, each in [0, 1.0]: W_m -> R
  readonly kBore: readonly number[];          // length 6, each in [0, 4.0]: catalytic R -> F
  readonly kWeather: number;                  // in [0, 0.1]: slow abiotic weathering R -> A
  readonly rCap: number;                      // integer in [1, 4096]: saturation cap for calcification
  readonly reefPhageGateK: number;            // integer in [0, 32768]: P diffusion attenuation by R (0 = off)
  readonly reefInfectGateK: number;           // integer in [0, 32768]: local P infection attenuation by R (0 = off)
  readonly reefLightShade: number;            // in [0, 1.0]: fraction of R occluding light in solvQ10
  readonly kSynOverride?: readonly number[];  // optional length 6, each in [0, 10.0]
  readonly kDegOverride?: readonly number[];  // optional length 6, each in [0, 1.0]
}

export function defaultReefConfig(overrides: Partial<ReefConfig> = {}): ReefConfig {
  return {
    // Guilds: m=0,1 Builders | m=2,3 Crevice-Dwellers | m=4,5 Reef-Borers (pay lower open-water kSyn)
    kCalcify: [0.014, 0.014, 0, 0, 0, 0],
    kBore: [0, 0, 0, 0, 0.22, 0.22],
    kWeather: 0.0005,
    rCap: 1024,
    reefPhageGateK: 64,
    reefInfectGateK: 192,
    reefLightShade: 0.5,
    kSynOverride: [1.0, 1.0, 1.0, 1.0, 0.82, 0.82],
    ...overrides,
  };
}

export interface DropletKernelConfig {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly initMatterPerTile: number; // default 1024

  // Phase separation (converted to Q16 fixed-point integers in packParams)
  readonly bulkB: number;
  readonly kappa: number;
  readonly chi: number;
  readonly mobility: number;
  readonly diffW: number;
  readonly noiseAmp: number;

  // Soluble diffusion (Q16)
  readonly diffF: number;
  readonly diffA: number;

  // Conserved active chemistry: A --(kLight)--> F --(kSyn * c^2)--> W_m --(kDeg)--> A
  readonly kLight: number;
  readonly kSyn: number;
  readonly kDeg: number;

  // Conserved motif isomerization (r=3 patch, 1-for-1 W_dom -> W_new)
  readonly mutMotif: number;
  readonly coreMin: number; // min density (fraction of SCALE) for motif mutation (default 0.18)

  // Conserved obligate phage P[tile * 6 + m]
  readonly kInfect: number;
  readonly neutralPhage: boolean;
  readonly phageYield: number;
  readonly diffP: number;
  readonly kDecayP: number;
  readonly mutPhage: number;

  // Optional Stage 1 multi-phase Flory-Huggins organelle extension (absent by default)
  readonly organelle?: OrganelleConfig;

  // Optional Stage 2 persistent dead-matter reef solid phase R extension (absent by default)
  readonly reef?: ReefConfig;
}

export function defaultDropletKernelConfig(overrides: Partial<DropletKernelConfig> = {}): DropletKernelConfig {
  return {
    width: 128,
    height: 128,
    seed: 1,
    initMatterPerTile: KERNEL_SCALE,
    bulkB: 0.3,
    kappa: 0.06,
    chi: 1.5,
    mobility: 0.008,
    diffW: 0.04,
    noiseAmp: 1.5,
    diffF: 0.20,
    diffA: 0.22,
    kLight: 0.026,
    kSyn: 1.0,
    kDeg: 0.060,
    mutMotif: 0.00003,
    coreMin: 0.18,
    kInfect: 0.34,
    neutralPhage: false,
    phageYield: 0.5,
    diffP: 0.22,
    kDecayP: 0.020,
    mutPhage: 0.000015,
    ...overrides,
  };
}

export interface PackedKernelParams {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly bulkBQ16: number;
  readonly kappa6Q16: number; // (kappa / 6) * 65536
  readonly chiQ16: number;
  readonly mobQ16: number;
  readonly diffWQ16: number;
  readonly noiseQ8: number; // noiseAmp * 256 (avoids i32 overflow with signed 16-bit noise)
  readonly diffFQ16: number;
  readonly diffAQ16: number;
  readonly kLightQ16: number;
  readonly kSynQ16: number;
  readonly kDegQ16: number;
  readonly mutMotifU32: number;
  readonly coreMinInt: number;
  readonly kInfectQ16: number;
  readonly neutralPhage: number; // 0 or 1
  readonly phageYieldQ16: number;
  readonly diffPQ16: number;
  readonly kDecayPQ16: number;
  readonly mutPhageU32: number;
  readonly organelleMode: number; // 0 or 1
  readonly coreCount: number; // 1..5 when organelleMode=1, else 0
  readonly kPackQ16: number;
  readonly kCrossQ16: number;
  readonly phageGateK: number; // 0..32768
  readonly orgBulkBQ16: readonly number[]; // length 6
  readonly orgKappa6Q16: readonly number[]; // length 6
  readonly orgKSynQ16: readonly number[]; // length 6
  readonly orgKDegQ16: readonly number[]; // length 6
  readonly orgChiQ16: readonly number[]; // length 36
  readonly reefMode: number; // 0 or 1
  readonly rCap: number; // 1..4096 when reefMode=1, else 0
  readonly kWeatherQ16: number;
  readonly reefPhageGateK: number; // 0..32768
  readonly reefInfectGateK: number; // 0..32768
  readonly reefLightShadeQ16: number; // 0..65536
  readonly reefHasSynOverride: number; // 0 or 1
  readonly reefHasDegOverride: number; // 0 or 1
  readonly reefCalcifyQ16: readonly number[]; // length 6
  readonly reefBoreQ16: readonly number[]; // length 6
  readonly reefKSynQ16: readonly number[]; // length 6
  readonly reefKDegQ16: readonly number[]; // length 6
}

function q16(x: number): number {
  return Math.max(0, Math.min(65536, Math.round(x * 65536)));
}

function q16Unbounded(x: number): number {
  return Math.max(0, Math.min(0x7fffffff, Math.round(x * 65536)));
}

function probU32(p: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 0xffffffff;
  return Math.floor(p * 4294967296) >>> 0;
}

export function packKernelParams(cfg: DropletKernelConfig): PackedKernelParams {
  if (
    !Number.isSafeInteger(cfg.width) ||
    cfg.width < 1 ||
    cfg.width > 65536 ||
    !Number.isSafeInteger(cfg.height) ||
    cfg.height < 1 ||
    cfg.height > 65536
  ) {
    throw new Error(`Invalid grid dimensions: ${cfg.width}x${cfg.height} (expected integers in [1, 65536])`);
  }
  const nTiles = cfg.width * cfg.height;
  if (nTiles * 15 > 0x3fffffff) {
    throw new Error(`Grid tile count exceeds packed state index bound (15 * W * H <= 1073741823)`);
  }
  if (!Number.isSafeInteger(cfg.initMatterPerTile) || cfg.initMatterPerTile < 0) {
    throw new Error(`Invalid initMatterPerTile: ${cfg.initMatterPerTile}`);
  }
  if (nTiles * cfg.initMatterPerTile > 0x3fffffff) {
    throw new Error(`Total world matter exceeds Int32-safe bound (1073741823)`);
  }
  const finiteChecks: [string, number, number, number][] = [
    ['bulkB', cfg.bulkB, 0, 2],
    ['kappa', cfg.kappa, 0, 2],
    ['chi', cfg.chi, 0, 4],
    ['mobility', cfg.mobility, 0, 0.125],
    ['diffW', cfg.diffW, 0, 0.25],
    ['noiseAmp', cfg.noiseAmp, 0, 100],
    ['diffF', cfg.diffF, 0, 1],
    ['diffA', cfg.diffA, 0, 1],
    ['kLight', cfg.kLight, 0, 1],
    ['kSyn', cfg.kSyn, 0, 10],
    ['kDeg', cfg.kDeg, 0, 1],
    ['mutMotif', cfg.mutMotif, 0, 1],
    ['coreMin', cfg.coreMin, 0, 2],
    ['kInfect', cfg.kInfect, 0, 10],
    ['phageYield', cfg.phageYield, 0, 1],
    ['diffP', cfg.diffP, 0, 1],
    ['kDecayP', cfg.kDecayP, 0, 1],
    ['mutPhage', cfg.mutPhage, 0, 1],
  ];
  for (const [name, v, lo, hi] of finiteChecks) {
    if (!Number.isFinite(v) || v < lo || v > hi) {
      throw new Error(`Invalid ${name}: ${v} (expected [${lo}, ${hi}])`);
    }
  }

  let organelleMode = 0;
  let coreCount = 0;
  let kPackQ16 = 0;
  let kCrossQ16 = 0;
  let phageGateK = 0;
  let orgBulkBQ16: number[] = [0, 0, 0, 0, 0, 0];
  let orgKappa6Q16: number[] = [0, 0, 0, 0, 0, 0];
  let orgKSynQ16: number[] = [0, 0, 0, 0, 0, 0];
  let orgKDegQ16: number[] = [0, 0, 0, 0, 0, 0];
  let orgChiQ16: number[] = new Array<number>(KERNEL_MOTIFS * KERNEL_MOTIFS).fill(0);

  if (cfg.organelle !== undefined) {
    const org = cfg.organelle;
    if (cfg.mobility > 0.125) {
      throw new Error(`Invalid mobility for organelle mode: ${cfg.mobility} (expected [0, 0.125])`);
    }
    if (!Number.isSafeInteger(org.coreCount) || org.coreCount < 1 || org.coreCount >= KERNEL_MOTIFS) {
      throw new Error(`Invalid organelle.coreCount: ${org.coreCount} (expected integer in 1..${KERNEL_MOTIFS - 1})`);
    }
    if (!Number.isFinite(org.kPack) || org.kPack < 0 || org.kPack > 4) {
      throw new Error(`Invalid organelle.kPack: ${org.kPack} (expected [0, 4])`);
    }
    if (!Number.isFinite(org.kCross) || org.kCross < 0 || org.kCross > 10) {
      throw new Error(`Invalid organelle.kCross: ${org.kCross} (expected [0, 10])`);
    }
    if (!Number.isSafeInteger(org.phageGateK) || org.phageGateK < 0 || org.phageGateK > 32768) {
      throw new Error(`Invalid organelle.phageGateK: ${org.phageGateK} (expected integer in [0, 32768])`);
    }
    const validateArr = (name: string, arr: readonly number[], len: number, lo: number, hi: number): void => {
      if (!Array.isArray(arr) || arr.length !== len) {
        throw new Error(`Invalid organelle.${name}: expected array of length ${len}`);
      }
      for (let i = 0; i < len; i++) {
        const v = arr[i];
        if (!Number.isFinite(v) || v < lo || v > hi) {
          throw new Error(`Invalid organelle.${name}[${i}]: ${v} (expected [${lo}, ${hi}])`);
        }
      }
    };
    validateArr('bulkB', org.bulkB, KERNEL_MOTIFS, 0, 4);
    validateArr('kappa', org.kappa, KERNEL_MOTIFS, 0, 2);
    validateArr('kSyn', org.kSyn, KERNEL_MOTIFS, 0, 10);
    validateArr('kDeg', org.kDeg, KERNEL_MOTIFS, 0, 1);
    validateArr('chiMatrix', org.chiMatrix, KERNEL_MOTIFS * KERNEL_MOTIFS, 0, 4);
    for (let m = 0; m < KERNEL_MOTIFS; m++) {
      if (org.chiMatrix[m * KERNEL_MOTIFS + m] !== 0) {
        throw new Error(`Invalid organelle.chiMatrix[${m},${m}]: diagonal must be 0`);
      }
      for (let k = m + 1; k < KERNEL_MOTIFS; k++) {
        if (org.chiMatrix[m * KERNEL_MOTIFS + k] !== org.chiMatrix[k * KERNEL_MOTIFS + m]) {
          throw new Error(`Invalid organelle.chiMatrix: must be symmetric at (${m},${k})`);
        }
      }
    }

    organelleMode = 1;
    coreCount = org.coreCount >>> 0;
    kPackQ16 = q16Unbounded(org.kPack);
    kCrossQ16 = q16Unbounded(org.kCross);
    phageGateK = org.phageGateK >>> 0;
    orgBulkBQ16 = org.bulkB.map((v) => q16Unbounded(v));
    orgKappa6Q16 = org.kappa.map((v) => q16Unbounded(v / 6));
    orgKSynQ16 = org.kSyn.map((v) => q16Unbounded(v));
    orgKDegQ16 = org.kDeg.map((v) => q16(v));
    orgChiQ16 = org.chiMatrix.map((v) => q16Unbounded(v));
  }

  let reefMode = 0;
  let rCap = 0;
  let kWeatherQ16 = 0;
  let reefPhageGateK = 0;
  let reefInfectGateK = 0;
  let reefLightShadeQ16 = 0;
  let reefHasSynOverride = 0;
  let reefHasDegOverride = 0;
  let reefCalcifyQ16: number[] = [0, 0, 0, 0, 0, 0];
  let reefBoreQ16: number[] = [0, 0, 0, 0, 0, 0];
  let reefKSynQ16: number[] = [0, 0, 0, 0, 0, 0];
  let reefKDegQ16: number[] = [0, 0, 0, 0, 0, 0];

  if (cfg.reef !== undefined) {
    const rf = cfg.reef;
    if (cfg.mobility > 0.125) {
      throw new Error(`Invalid mobility for reef mode: ${cfg.mobility} (expected [0, 0.125])`);
    }
    if (!Number.isSafeInteger(rf.rCap) || rf.rCap < 1 || rf.rCap > 4096) {
      throw new Error(`Invalid reef.rCap: ${rf.rCap} (expected integer in [1, 4096])`);
    }
    if (!Number.isFinite(rf.kWeather) || rf.kWeather < 0 || rf.kWeather > 0.1) {
      throw new Error(`Invalid reef.kWeather: ${rf.kWeather} (expected [0, 0.1])`);
    }
    if (!Number.isSafeInteger(rf.reefPhageGateK) || rf.reefPhageGateK < 0 || rf.reefPhageGateK > 32768) {
      throw new Error(`Invalid reef.reefPhageGateK: ${rf.reefPhageGateK} (expected integer in [0, 32768])`);
    }
    if (!Number.isSafeInteger(rf.reefInfectGateK) || rf.reefInfectGateK < 0 || rf.reefInfectGateK > 32768) {
      throw new Error(`Invalid reef.reefInfectGateK: ${rf.reefInfectGateK} (expected integer in [0, 32768])`);
    }
    if (!Number.isFinite(rf.reefLightShade) || rf.reefLightShade < 0 || rf.reefLightShade > 1) {
      throw new Error(`Invalid reef.reefLightShade: ${rf.reefLightShade} (expected [0, 1])`);
    }
    const validateReefArr = (name: string, arr: readonly number[], lo: number, hi: number): void => {
      if (!Array.isArray(arr) || arr.length !== KERNEL_MOTIFS) {
        throw new Error(`Invalid reef.${name}: expected array of length ${KERNEL_MOTIFS}`);
      }
      for (let i = 0; i < KERNEL_MOTIFS; i++) {
        const v = arr[i];
        if (!Number.isFinite(v) || v < lo || v > hi) {
          throw new Error(`Invalid reef.${name}[${i}]: ${v} (expected [${lo}, ${hi}])`);
        }
      }
    };
    validateReefArr('kCalcify', rf.kCalcify, 0, 1);
    validateReefArr('kBore', rf.kBore, 0, 4);
    reefCalcifyQ16 = rf.kCalcify.map((v) => q16(v));
    reefBoreQ16 = rf.kBore.map((v) => q16Unbounded(v));
    if (rf.kSynOverride !== undefined) {
      validateReefArr('kSynOverride', rf.kSynOverride, 0, 10);
      reefKSynQ16 = rf.kSynOverride.map((v) => q16Unbounded(v));
      reefHasSynOverride = 1;
    }
    if (rf.kDegOverride !== undefined) {
      validateReefArr('kDegOverride', rf.kDegOverride, 0, 1);
      reefKDegQ16 = rf.kDegOverride.map((v) => q16(v));
      reefHasDegOverride = 1;
    }
    reefMode = 1;
    rCap = rf.rCap >>> 0;
    kWeatherQ16 = q16(rf.kWeather);
    reefPhageGateK = rf.reefPhageGateK >>> 0;
    reefInfectGateK = rf.reefInfectGateK >>> 0;
    reefLightShadeQ16 = q16(rf.reefLightShade);
  }

  return {
    width: cfg.width >>> 0,
    height: cfg.height >>> 0,
    seed: cfg.seed >>> 0,
    bulkBQ16: q16Unbounded(cfg.bulkB),
    kappa6Q16: q16Unbounded(cfg.kappa / 6),
    chiQ16: q16Unbounded(cfg.chi),
    mobQ16: q16(cfg.mobility),
    diffWQ16: q16(cfg.diffW),
    noiseQ8: Math.max(0, Math.min(25600, Math.round(cfg.noiseAmp * 256))),
    diffFQ16: q16(cfg.diffF),
    diffAQ16: q16(cfg.diffA),
    kLightQ16: q16(cfg.kLight),
    kSynQ16: q16Unbounded(cfg.kSyn),
    kDegQ16: q16(cfg.kDeg),
    mutMotifU32: probU32(cfg.mutMotif),
    coreMinInt: Math.round(cfg.coreMin * KERNEL_SCALE) >>> 0,
    kInfectQ16: q16Unbounded(cfg.kInfect),
    neutralPhage: cfg.neutralPhage ? 1 : 0,
    phageYieldQ16: q16(cfg.phageYield),
    diffPQ16: q16(cfg.diffP),
    kDecayPQ16: q16(cfg.kDecayP),
    mutPhageU32: probU32(cfg.mutPhage),
    organelleMode,
    coreCount,
    kPackQ16,
    kCrossQ16,
    phageGateK,
    orgBulkBQ16,
    orgKappa6Q16,
    orgKSynQ16,
    orgKDegQ16,
    orgChiQ16,
    reefMode,
    rCap,
    kWeatherQ16,
    reefPhageGateK,
    reefInfectGateK,
    reefLightShadeQ16,
    reefHasSynOverride,
    reefHasDegOverride,
    reefCalcifyQ16,
    reefBoreQ16,
    reefKSynQ16,
    reefKDegQ16,
  };
}

/** Counter-based 32-bit hash identical to WGSL `hash32`. */
export function kernelHash32(seed: number, step: number, tile: number, ch: number): number {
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

/** Deterministic isotropic integer diffusion share sent from a tile with `val` in direction `dir` (0=E,1=W,2=S,3=N). */
export function diffSend(val: number, rateQ16: number, rnd: number, dir: number): number {
  if (val === 0 || rateQ16 === 0) return 0;
  let out = mulStochQ16(val, rateQ16, rnd);
  if (out > val) out = val;
  if (out === 0) return 0;
  const q = out >>> 2;
  const rem = out & 3;
  let extra = 0;
  if (rem === 1) {
    if (((rnd >>> 16) & 3) === dir) extra = 1;
  } else if (rem === 2) {
    const pairIdx = (rnd >>> 16) % 6;
    const a = pairIdx < 3 ? 0 : pairIdx < 5 ? 1 : 2;
    const b = pairIdx < 3 ? pairIdx + 1 : pairIdx < 5 ? pairIdx - 1 : 3;
    if (dir === a || dir === b) extra = 1;
  } else if (rem === 3) {
    if (((rnd >>> 16) & 3) !== dir) extra = 1;
  }
  return (q + extra) >>> 0;
}

export function diffOut(val: number, rateQ16: number, rnd: number): number {
  if (val === 0 || rateQ16 === 0) return 0;
  let out = mulStochQ16(val, rateQ16, rnd);
  if (out > val) out = val;
  return out >>> 0;
}

export interface KernelDroplet {
  readonly id: number;
  readonly motif: number;
  readonly area: number;
  readonly mass: number;
  readonly cx: number;
  readonly cy: number;
}

/** Shared pure observers operating on plain Uint32Array state (used by both CPU ref and GPU readback). */
export function observeTotalMatter(
  A: Uint32Array,
  F: Uint32Array,
  W: Uint32Array,
  P: Uint32Array,
  R?: Uint32Array,
): bigint {
  let total = 0n;
  for (let i = 0; i < A.length; i++) total += BigInt(A[i] + F[i]);
  for (let i = 0; i < W.length; i++) total += BigInt(W[i] + P[i]);
  if (R) {
    for (let i = 0; i < R.length; i++) total += BigInt(R[i]);
  }
  return total;
}

export function observeMotifStats(W: Uint32Array, P: Uint32Array): {
  shares: number[];
  dominant: number;
  dominantShare: number;
  hillD1: number;
  totalW: number;
  phageTotals: number[];
} {
  const nTiles = W.length / KERNEL_MOTIFS;
  const totals = new Array<number>(KERNEL_MOTIFS).fill(0);
  const phageTotals = new Array<number>(KERNEL_MOTIFS).fill(0);
  let totalW = 0;
  for (let i = 0; i < nTiles; i++) {
    const base = i * KERNEL_MOTIFS;
    for (let m = 0; m < KERNEL_MOTIFS; m++) {
      totals[m] += W[base + m];
      totalW += W[base + m];
      phageTotals[m] += P[base + m];
    }
  }
  const shares = totals.map((v) => (totalW > 0 ? v / totalW : 0));
  let dominant = -1;
  let dominantShare = 0;
  let H = 0;
  for (let m = 0; m < KERNEL_MOTIFS; m++) {
    if (shares[m] > dominantShare) { dominantShare = shares[m]; dominant = m; }
    if (shares[m] > 0) H -= shares[m] * Math.log(shares[m]);
  }
  return { shares, dominant, dominantShare, hillD1: totalW > 0 ? Math.exp(H) : 0, totalW, phageTotals };
}

export function observeFindDroplets(
  W: Uint32Array,
  width: number,
  height: number,
  coreThreshold = 0.25,
): KernelDroplet[] {
  const nTiles = width * height;
  const thresh = Math.round(coreThreshold * KERNEL_SCALE);
  const visited = new Uint8Array(nTiles);
  const queue = new Int32Array(nTiles);
  const droplets: KernelDroplet[] = [];

  for (let m = 0; m < KERNEL_MOTIFS; m++) {
    visited.fill(0);
    for (let start = 0; start < nTiles; start++) {
      if (visited[start] || W[start * KERNEL_MOTIFS + m] < thresh) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;
      let area = 0;
      let mass = 0;
      let sxCos = 0;
      let sxSin = 0;
      let syCos = 0;
      let sySin = 0;

      while (head < tail) {
        const i = queue[head++];
        const wm = W[i * KERNEL_MOTIFS + m];
        area++;
        mass += wm;
        const x = i % width;
        const y = (i / width) | 0;
        const ax = (2 * Math.PI * x) / width;
        const ay = (2 * Math.PI * y) / height;
        sxCos += Math.cos(ax) * wm;
        sxSin += Math.sin(ax) * wm;
        syCos += Math.cos(ay) * wm;
        sySin += Math.sin(ay) * wm;

        const xL = x > 0 ? x - 1 : width - 1;
        const xR = x + 1 < width ? x + 1 : 0;
        const yU = y > 0 ? y - 1 : height - 1;
        const yD = y + 1 < height ? y + 1 : 0;
        const nbs = [y * width + xR, y * width + xL, yD * width + x, yU * width + x];
        for (let d = 0; d < 4; d++) {
          const nb = nbs[d];
          if (!visited[nb] && W[nb * KERNEL_MOTIFS + m] >= thresh) {
            visited[nb] = 1;
            queue[tail++] = nb;
          }
        }
      }
      if (area >= 3) {
        let cx = (Math.atan2(sxSin, sxCos) / (2 * Math.PI)) * width;
        if (cx < 0) cx += width;
        let cy = (Math.atan2(sySin, syCos) / (2 * Math.PI)) * height;
        if (cy < 0) cy += height;
        droplets.push({ id: droplets.length + 1, motif: m, area, mass, cx, cy });
      }
    }
  }
  return droplets;
}

/** FNV-1a 32-bit digest of the entire exact integer state (for bit-exact CPU vs GPU golden verification). */
export function observeDigest(
  A: Uint32Array,
  F: Uint32Array,
  W: Uint32Array,
  P: Uint32Array,
  R?: Uint32Array,
): number {
  let h = 2166136261 >>> 0;
  const mix = (arr: Uint32Array) => {
    for (let i = 0; i < arr.length; i++) {
      h ^= arr[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
  };
  mix(A);
  mix(F);
  mix(W);
  mix(P);
  if (R) mix(R);
  return h >>> 0;
}

export interface ReefObservation {
  readonly reefMassTotal: number;
  readonly reefMassFraction: number;
  readonly reefTileCount: number;
  readonly reefAreaFraction: number;
  readonly reefComponentCount: number;
  readonly meanReefDensity: number;
  readonly totalLivingW: number;
  readonly builderMass: number;
  readonly dwellerMass: number;
  readonly borerMass: number;
  readonly builderShare: number;
  readonly dwellerShare: number;
  readonly borerShare: number;
  readonly guildHillD1: number;
  readonly shelteredBiomassFraction: number;
}

export const REEF_TILE_THRESH = 128;
export const REEF_SHELTER_TILE_THRESH = 64;

/**
 * Pure read-only observer for Stage 2 persistent dead-matter reef architecture and 3-guild breakdown.
 */
export function observeReef(
  A: Uint32Array,
  F: Uint32Array,
  W: Uint32Array,
  P: Uint32Array,
  R: Uint32Array,
  width: number,
  height: number,
  reefCfg?: Pick<ReefConfig, 'kCalcify' | 'kBore'>,
): ReefObservation {
  const nTiles = width * height;
  if (R.length !== nTiles || W.length !== nTiles * KERNEL_MOTIFS) {
    throw new Error(`Array lengths do not match ${width}x${height}`);
  }
  const kCalcify = reefCfg?.kCalcify ?? [0.014, 0.014, 0, 0, 0, 0];
  const kBore = reefCfg?.kBore ?? [0, 0, 0, 0, 0.22, 0.22];

  let totalMatter = 0;
  let reefMassTotal = 0;
  let reefTileCount = 0;
  let reefOccupiedSum = 0;
  let builderMass = 0;
  let dwellerMass = 0;
  let borerMass = 0;
  let shelteredW = 0;

  for (let y = 0; y < height; y++) {
    const yU = (y > 0 ? y - 1 : height - 1) * width;
    const y0 = y * width;
    const yD = (y + 1 < height ? y + 1 : 0) * width;
    for (let x = 0; x < width; x++) {
      const i = y0 + x;
      const ri = R[i];
      totalMatter += A[i] + F[i] + ri;
      reefMassTotal += ri;
      if (ri >= REEF_TILE_THRESH) {
        reefTileCount++;
        reefOccupiedSum += ri;
      }

      const xL = x > 0 ? x - 1 : width - 1;
      const xR = x + 1 < width ? x + 1 : 0;
      const isSheltered =
        ri >= REEF_SHELTER_TILE_THRESH ||
        R[y0 + xL] >= REEF_TILE_THRESH ||
        R[y0 + xR] >= REEF_TILE_THRESH ||
        R[yU + x] >= REEF_TILE_THRESH ||
        R[yD + x] >= REEF_TILE_THRESH;

      const base = i * KERNEL_MOTIFS;
      let wTile = 0;
      for (let m = 0; m < KERNEL_MOTIFS; m++) {
        const wm = W[base + m];
        const pm = P[base + m];
        totalMatter += wm + pm;
        wTile += wm;
        if (kCalcify[m] > 0) builderMass += wm;
        else if (kBore[m] > 0) borerMass += wm;
        else dwellerMass += wm;
      }
      if (isSheltered) shelteredW += wTile;
    }
  }

  // 4-connected reef components (R >= REEF_TILE_THRESH, area >= 3)
  const visited = new Uint8Array(nTiles);
  const queue = new Int32Array(nTiles);
  let reefComponentCount = 0;
  for (let start = 0; start < nTiles; start++) {
    if (visited[start] || R[start] < REEF_TILE_THRESH) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    while (head < tail) {
      const i = queue[head++];
      const x = i % width;
      const y = (i / width) | 0;
      const xL = x > 0 ? x - 1 : width - 1;
      const xR = x + 1 < width ? x + 1 : 0;
      const yU = y > 0 ? y - 1 : height - 1;
      const yD = y + 1 < height ? y + 1 : 0;
      const nbs = [y * width + xR, y * width + xL, yD * width + x, yU * width + x];
      for (let d = 0; d < 4; d++) {
        const nb = nbs[d];
        if (!visited[nb] && R[nb] >= REEF_TILE_THRESH) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }
    if (tail >= 3) reefComponentCount++;
  }

  const totalLivingW = builderMass + dwellerMass + borerMass;
  const builderShare = totalLivingW > 0 ? builderMass / totalLivingW : 0;
  const dwellerShare = totalLivingW > 0 ? dwellerMass / totalLivingW : 0;
  const borerShare = totalLivingW > 0 ? borerMass / totalLivingW : 0;
  let H = 0;
  for (const s of [builderShare, dwellerShare, borerShare]) {
    if (s > 0) H -= s * Math.log(s);
  }

  return {
    reefMassTotal,
    reefMassFraction: totalMatter > 0 ? reefMassTotal / totalMatter : 0,
    reefTileCount,
    reefAreaFraction: nTiles > 0 ? reefTileCount / nTiles : 0,
    reefComponentCount,
    meanReefDensity: reefTileCount > 0 ? reefOccupiedSum / reefTileCount : 0,
    totalLivingW,
    builderMass,
    dwellerMass,
    borerMass,
    builderShare,
    dwellerShare,
    borerShare,
    guildHillD1: totalLivingW > 0 ? Math.exp(H) : 0,
    shelteredBiomassFraction: totalLivingW > 0 ? shelteredW / totalLivingW : 0,
  };
}

/** Spatial geological persistence: Pearson correlation between R(t) and R(t + dt) across all tiles. */
export function reefPersistenceCorr(prevR: Uint32Array, curR: Uint32Array): number | null {
  if (prevR.length !== curR.length || prevR.length < 2) return null;
  const n = prevR.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += prevR[i];
    my += curR[i];
  }
  mx /= n;
  my /= n;
  let num = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < n; i++) {
    const dx = prevR[i] - mx;
    const dy = curR[i] - my;
    num += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  return vx > 1e-12 && vy > 1e-12 ? num / Math.sqrt(vx * vy) : null;
}

export type OrganelleKind = 'nested' | 'partial' | 'bare' | 'mixedArtifact';

export interface OrganelleComponent {
  readonly id: number;
  readonly area: number;
  readonly coreMass: number;
  readonly cx: number;
  readonly cy: number;
  readonly wrap: number;
  readonly corePurity: number;
  readonly dominantCore: number;
  readonly dominantShell: number; // -1 if zero shell mass on boundary
  readonly kind: OrganelleKind;
  readonly tiles: Uint32Array;
}

export interface OrganelleObservation {
  readonly coreCount: number;
  readonly coreCountTotal: number;
  readonly nestedCount: number;
  readonly partialCount: number;
  readonly bareCount: number;
  readonly mixedArtifactCount: number;
  readonly nestedFraction: number;
  readonly meanWrap: number;
  readonly meanCorePurity: number;
  readonly freeShellCount: number;
  readonly compositePairEntropy: number;
  readonly coreMassTotal: number;
  readonly shellMassTotal: number;
  readonly components: readonly OrganelleComponent[];
}

export const ORGANELLE_CORE_THRESH = 256;
export const ORGANELLE_SHELL_WRAP_THRESH = 180;
export const ORGANELLE_WRAP_NESTED_MIN = 0.7;
export const ORGANELLE_WRAP_PARTIAL_MIN = 0.2;
export const ORGANELLE_PURITY_MIN = 0.75;

/**
 * Pure read-only observer for Stage 1 multi-phase core-shell organelles.
 * Classifies 4-connected Core components (W_C >= 256, area >= 3) by 8-connected exterior
 * perimeter wrap fraction (W_H >= 180) and interior core demixing purity W_C/(W_C+W_H).
 */
export function observeOrganelles(
  W: Uint32Array,
  width: number,
  height: number,
  coreCount = 3,
): OrganelleObservation {
  if (!Number.isSafeInteger(coreCount) || coreCount < 1 || coreCount >= KERNEL_MOTIFS) {
    throw new Error(`Invalid coreCount: ${coreCount}`);
  }
  const nTiles = width * height;
  if (W.length !== nTiles * KERNEL_MOTIFS) {
    throw new Error(`W length ${W.length} does not match ${width}x${height}x${KERNEL_MOTIFS}`);
  }

  const wC = new Uint32Array(nTiles);
  const wH = new Uint32Array(nTiles);
  let coreMassTotal = 0;
  let shellMassTotal = 0;
  for (let i = 0; i < nTiles; i++) {
    const base = i * KERNEL_MOTIFS;
    let cSum = 0;
    for (let c = 0; c < coreCount; c++) cSum += W[base + c];
    let hSum = 0;
    for (let h = coreCount; h < KERNEL_MOTIFS; h++) hSum += W[base + h];
    wC[i] = cSum;
    wH[i] = hSum;
    coreMassTotal += cSum;
    shellMassTotal += hSum;
  }

  const visited = new Uint8Array(nTiles);
  const queue = new Int32Array(nTiles);
  const coreCompId = new Int32Array(nTiles);
  const rawComponents: { id: number; tiles: Uint32Array; coreMass: number; cx: number; cy: number }[] = [];

  for (let start = 0; start < nTiles; start++) {
    if (visited[start] || wC[start] < ORGANELLE_CORE_THRESH) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    let mass = 0;
    let sxCos = 0;
    let sxSin = 0;
    let syCos = 0;
    let sySin = 0;

    while (head < tail) {
      const i = queue[head++];
      const wc = wC[i];
      mass += wc;
      const x = i % width;
      const y = (i / width) | 0;
      const ax = (2 * Math.PI * x) / width;
      const ay = (2 * Math.PI * y) / height;
      sxCos += Math.cos(ax) * wc;
      sxSin += Math.sin(ax) * wc;
      syCos += Math.cos(ay) * wc;
      sySin += Math.sin(ay) * wc;

      const xL = x > 0 ? x - 1 : width - 1;
      const xR = x + 1 < width ? x + 1 : 0;
      const yU = y > 0 ? y - 1 : height - 1;
      const yD = y + 1 < height ? y + 1 : 0;
      const nbs = [y * width + xR, y * width + xL, yD * width + x, yU * width + x];
      for (let d = 0; d < 4; d++) {
        const nb = nbs[d];
        if (!visited[nb] && wC[nb] >= ORGANELLE_CORE_THRESH) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }

    if (tail >= 3) {
      const id = rawComponents.length + 1;
      const tiles = new Uint32Array(tail);
      for (let k = 0; k < tail; k++) {
        const idx = queue[k];
        tiles[k] = idx;
        coreCompId[idx] = id;
      }
      let cx = (Math.atan2(sxSin, sxCos) / (2 * Math.PI)) * width;
      if (cx < 0) cx += width;
      let cy = (Math.atan2(sySin, syCos) / (2 * Math.PI)) * height;
      if (cy < 0) cy += height;
      rawComponents.push({ id, tiles, coreMass: mass, cx, cy });
    }
  }

  const seenStamp = new Int32Array(nTiles);
  const components: OrganelleComponent[] = [];
  let nestedCount = 0;
  let partialCount = 0;
  let bareCount = 0;
  let mixedArtifactCount = 0;
  let wrapSum = 0;
  let puritySum = 0;
  const pairCounts = new Map<number, number>();
  let pairTotal = 0;

  for (const rc of rawComponents) {
    const id = rc.id;
    const tiles = rc.tiles;
    const coreMotifMass = new Float64Array(coreCount);
    const shellMotifMass = new Float64Array(KERNEL_MOTIFS - coreCount);

    let boundaryCount = 0;
    let wrappedBoundaryCount = 0;
    let interiorCount = 0;
    let interiorPuritySum = 0;
    let allPuritySum = 0;

    for (let k = 0; k < tiles.length; k++) {
      const i = tiles[k];
      const base = i * KERNEL_MOTIFS;
      for (let c = 0; c < coreCount; c++) coreMotifMass[c] += W[base + c];
      const wc = wC[i];
      const wh = wH[i];
      const pTile = wc / (wc + wh);
      allPuritySum += pTile;

      const x = i % width;
      const y = (i / width) | 0;
      const xL = x > 0 ? x - 1 : width - 1;
      const xR = x + 1 < width ? x + 1 : 0;
      const yU = (y > 0 ? y - 1 : height - 1) * width;
      const y0 = y * width;
      const yD = (y + 1 < height ? y + 1 : 0) * width;

      const isInterior =
        coreCompId[y0 + xR] === id &&
        coreCompId[y0 + xL] === id &&
        coreCompId[yD + x] === id &&
        coreCompId[yU + x] === id;
      if (isInterior) {
        interiorCount++;
        interiorPuritySum += pTile;
      }

      const nbs8 = [
        yU + xL, yU + x, yU + xR,
        y0 + xL,         y0 + xR,
        yD + xL, yD + x, yD + xR,
      ];
      for (let d = 0; d < 8; d++) {
        const nb = nbs8[d];
        if (coreCompId[nb] === id || seenStamp[nb] === id) continue;
        seenStamp[nb] = id;
        boundaryCount++;
        if (wH[nb] >= ORGANELLE_SHELL_WRAP_THRESH) wrappedBoundaryCount++;
        const nbBase = nb * KERNEL_MOTIFS;
        for (let h = coreCount; h < KERNEL_MOTIFS; h++) {
          shellMotifMass[h - coreCount] += W[nbBase + h];
        }
      }
    }

    const wrap = boundaryCount > 0 ? wrappedBoundaryCount / boundaryCount : 0;
    const corePurity = interiorCount > 0 ? interiorPuritySum / interiorCount : allPuritySum / tiles.length;

    let dominantCore = 0;
    let bestCoreMass = -1;
    for (let c = 0; c < coreCount; c++) {
      if (coreMotifMass[c] > bestCoreMass) {
        bestCoreMass = coreMotifMass[c];
        dominantCore = c;
      }
    }
    let dominantShell = -1;
    let bestShellMass = 0;
    for (let h = coreCount; h < KERNEL_MOTIFS; h++) {
      const sm = shellMotifMass[h - coreCount];
      if (sm > bestShellMass) {
        bestShellMass = sm;
        dominantShell = h;
      }
    }

    let kind: OrganelleKind;
    if (corePurity < ORGANELLE_PURITY_MIN) {
      kind = 'mixedArtifact';
      mixedArtifactCount++;
    } else if (wrap >= ORGANELLE_WRAP_NESTED_MIN) {
      kind = 'nested';
      nestedCount++;
      if (dominantShell >= 0) {
        const key = dominantCore * KERNEL_MOTIFS + dominantShell;
        pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
        pairTotal++;
      }
    } else if (wrap >= ORGANELLE_WRAP_PARTIAL_MIN) {
      kind = 'partial';
      partialCount++;
    } else {
      kind = 'bare';
      bareCount++;
    }

    wrapSum += wrap;
    puritySum += corePurity;
    components.push({
      id,
      area: tiles.length,
      coreMass: rc.coreMass,
      cx: rc.cx,
      cy: rc.cy,
      wrap,
      corePurity,
      dominantCore,
      dominantShell,
      kind,
      tiles,
    });
  }

  // Free Shell Droplets: 4-connected W_H >= 256 (area >= 3) whose tiles and 8-connected perimeter touch zero Core tiles
  visited.fill(0);
  let freeShellCount = 0;
  for (let start = 0; start < nTiles; start++) {
    if (visited[start] || wH[start] < ORGANELLE_CORE_THRESH) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    let touchesCore = false;

    while (head < tail) {
      const i = queue[head++];
      if (wC[i] >= ORGANELLE_CORE_THRESH) touchesCore = true;
      const x = i % width;
      const y = (i / width) | 0;
      const xL = x > 0 ? x - 1 : width - 1;
      const xR = x + 1 < width ? x + 1 : 0;
      const yU = (y > 0 ? y - 1 : height - 1) * width;
      const y0 = y * width;
      const yD = (y + 1 < height ? y + 1 : 0) * width;

      if (!touchesCore) {
        if (
          wC[yU + xL] >= ORGANELLE_CORE_THRESH ||
          wC[yU + x] >= ORGANELLE_CORE_THRESH ||
          wC[yU + xR] >= ORGANELLE_CORE_THRESH ||
          wC[y0 + xL] >= ORGANELLE_CORE_THRESH ||
          wC[y0 + xR] >= ORGANELLE_CORE_THRESH ||
          wC[yD + xL] >= ORGANELLE_CORE_THRESH ||
          wC[yD + x] >= ORGANELLE_CORE_THRESH ||
          wC[yD + xR] >= ORGANELLE_CORE_THRESH
        ) {
          touchesCore = true;
        }
      }

      const nbs4 = [y0 + xR, y0 + xL, yD + x, yU + x];
      for (let d = 0; d < 4; d++) {
        const nb = nbs4[d];
        if (!visited[nb] && wH[nb] >= ORGANELLE_CORE_THRESH) {
          visited[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }

    if (tail >= 3 && !touchesCore) {
      freeShellCount++;
    }
  }

  let H = 0;
  if (pairTotal > 0) {
    for (const cnt of pairCounts.values()) {
      const prob = cnt / pairTotal;
      H -= prob * Math.log(prob);
    }
  }

  const coreCountTotal = components.length;
  return {
    coreCount,
    coreCountTotal,
    nestedCount,
    partialCount,
    bareCount,
    mixedArtifactCount,
    nestedFraction: coreCountTotal > 0 ? nestedCount / coreCountTotal : 0,
    meanWrap: coreCountTotal > 0 ? wrapSum / coreCountTotal : 0,
    meanCorePurity: coreCountTotal > 0 ? puritySum / coreCountTotal : 0,
    freeShellCount,
    compositePairEntropy: pairTotal > 0 ? Math.exp(H) : 0,
    coreMassTotal,
    shellMassTotal,
    components,
  };
}

export type FissionOutcome = 'pending' | 'succeeded' | 'failed_refused' | 'failed_dissolved' | 'failed_unwrapped';

export interface NestedFissionEvent {
  readonly splitStep: number;
  readonly parentTrackId: number;
  readonly parentWrap: number;
  readonly parentPurity: number;
  readonly parentWasWrapped: boolean;
  readonly daughterCount: number;
  readonly status: FissionOutcome;
}

export interface NestedFissionSummary {
  readonly totalFissions: number;
  readonly wrappedParentFissions: number;
  readonly resolvedWrappedFissions: number;
  readonly succeededWrappedFissions: number;
  readonly refusedWrappedFissions: number;
  readonly dissolvedWrappedFissions: number;
  readonly unwrappedWrappedFissions: number;
  readonly pendingWrappedFissions: number;
  readonly fidelity: number;
  readonly events: readonly NestedFissionEvent[];
}

interface InternalFissionBranch {
  activeTrackIds: Set<number>;
  wrapped: boolean;
}

interface InternalFissionEvent {
  readonly splitStep: number;
  readonly parentTrackId: number;
  readonly parentWrap: number;
  readonly parentPurity: number;
  readonly parentWasWrapped: boolean;
  readonly daughterCount: number;
  readonly branches: InternalFissionBranch[];
  status: FissionOutcome;
}

/**
 * Operational topological continuity observer for composite core-shell fission.
 * Tracks 4-connected Core components across snapshots by tile-overlap matching and measures
 * the fraction of wrapped-parent fissions where all daughters independently achieve
 * wrap >= 0.70 and corePurity >= 0.75 within `windowSteps` (default 500) without re-fusing.
 */
export class NestedFissionTracker {
  readonly width: number;
  readonly height: number;
  readonly coreCount: number;
  readonly windowSteps: number;

  private nextTrackId = 1;
  private prevObs: OrganelleObservation | null = null;
  private prevTrackIds: number[] = [];
  private prevTileOwner: Int32Array;
  private readonly events: InternalFissionEvent[] = [];

  constructor(width: number, height: number, coreCount = 3, windowSteps = 500) {
    this.width = width;
    this.height = height;
    this.coreCount = coreCount;
    this.windowSteps = windowSteps;
    this.prevTileOwner = new Int32Array(width * height);
  }

  observe(step: number, W: Uint32Array): OrganelleObservation {
    const obs = observeOrganelles(W, this.width, this.height, this.coreCount);
    this.observePrecomputed(step, obs);
    return obs;
  }

  observePrecomputed(step: number, obs: OrganelleObservation): void {
    const nTiles = this.width * this.height;
    const curComps = obs.components;
    const curTrackIds = new Array<number>(curComps.length).fill(0);

    if (this.prevObs === null) {
      for (let ci = 0; ci < curComps.length; ci++) {
        curTrackIds[ci] = this.nextTrackId++;
      }
    } else {
      const prevComps = this.prevObs.components;
      const primaryParent = new Int32Array(curComps.length).fill(-1);
      const overlappingPrevTracks: Set<number>[] = Array.from({ length: curComps.length }, () => new Set<number>());

      for (let ci = 0; ci < curComps.length; ci++) {
        const tiles = curComps[ci].tiles;
        const counts = new Map<number, number>();
        for (let k = 0; k < tiles.length; k++) {
          const pIdxPlus1 = this.prevTileOwner[tiles[k]];
          if (pIdxPlus1 > 0) {
            const pIdx = pIdxPlus1 - 1;
            counts.set(pIdx, (counts.get(pIdx) ?? 0) + 1);
            overlappingPrevTracks[ci].add(this.prevTrackIds[pIdx]);
          }
        }
        let bestP = -1;
        let bestCount = 0;
        for (const [pIdx, cnt] of counts.entries()) {
          if (cnt > bestCount || (cnt === bestCount && (bestP < 0 || pIdx < bestP))) {
            bestCount = cnt;
            bestP = pIdx;
          }
        }
        primaryParent[ci] = bestP;
      }

      const childrenOf: number[][] = Array.from({ length: prevComps.length }, () => []);
      for (let ci = 0; ci < curComps.length; ci++) {
        const pIdx = primaryParent[ci];
        if (pIdx >= 0) childrenOf[pIdx].push(ci);
      }

      const newEventsThisStep: InternalFissionEvent[] = [];

      for (let ci = 0; ci < curComps.length; ci++) {
        const pIdx = primaryParent[ci];
        if (pIdx < 0) {
          curTrackIds[ci] = this.nextTrackId++;
        } else if (childrenOf[pIdx].length === 1) {
          curTrackIds[ci] = this.prevTrackIds[pIdx];
        } else {
          curTrackIds[ci] = this.nextTrackId++;
        }
      }

      for (let pIdx = 0; pIdx < prevComps.length; pIdx++) {
        const kids = childrenOf[pIdx];
        if (kids.length >= 2) {
          const parentComp = prevComps[pIdx];
          const branches: InternalFissionBranch[] = kids.map((ci) => {
            const c = curComps[ci];
            return {
              activeTrackIds: new Set<number>([curTrackIds[ci]]),
              wrapped: c.wrap >= ORGANELLE_WRAP_NESTED_MIN && c.corePurity >= ORGANELLE_PURITY_MIN,
            };
          });
          const ev: InternalFissionEvent = {
            splitStep: step,
            parentTrackId: this.prevTrackIds[pIdx],
            parentWrap: parentComp.wrap,
            parentPurity: parentComp.corePurity,
            parentWasWrapped: parentComp.wrap >= ORGANELLE_WRAP_NESTED_MIN,
            daughterCount: kids.length,
            branches,
            status: 'pending',
          };
          this.events.push(ev);
          newEventsThisStep.push(ev);
        }
      }

      const newSet = new Set<InternalFissionEvent>(newEventsThisStep);
      for (const ev of this.events) {
        if (ev.status !== 'pending' || newSet.has(ev)) continue;

        // Propagate active tracks & detect re-fusion across branches of this fission
        const nextBranchSets: Set<number>[] = ev.branches.map(() => new Set<number>());
        let refused = false;
        for (let ci = 0; ci < curComps.length; ci++) {
          const prevSet = overlappingPrevTracks[ci];
          if (prevSet.size === 0) continue;
          let matchedBranches = 0;
          let lastBranch = -1;
          for (let bi = 0; bi < ev.branches.length; bi++) {
            const b = ev.branches[bi];
            let hit = false;
            for (const pt of prevSet) {
              if (b.activeTrackIds.has(pt)) {
                hit = true;
                break;
              }
            }
            if (hit) {
              matchedBranches++;
              lastBranch = bi;
            }
          }
          if (matchedBranches >= 2) {
            refused = true;
            break;
          }
          if (matchedBranches === 1) {
            nextBranchSets[lastBranch].add(curTrackIds[ci]);
          }
        }

        if (refused) {
          ev.status = 'failed_refused';
          continue;
        }

        let dissolved = false;
        const withinDeadline = step <= ev.splitStep + this.windowSteps;
        for (let bi = 0; bi < ev.branches.length; bi++) {
          const b = ev.branches[bi];
          b.activeTrackIds = nextBranchSets[bi];
          if (b.activeTrackIds.size === 0 && !b.wrapped) {
            dissolved = true;
          } else if (withinDeadline) {
            for (let ci = 0; ci < curComps.length; ci++) {
              if (b.activeTrackIds.has(curTrackIds[ci])) {
                const c = curComps[ci];
                if (c.wrap >= ORGANELLE_WRAP_NESTED_MIN && c.corePurity >= ORGANELLE_PURITY_MIN) {
                  b.wrapped = true;
                }
              }
            }
          }
        }

        if (dissolved) {
          ev.status = 'failed_dissolved';
        } else if (step >= ev.splitStep + this.windowSteps) {
          ev.status = ev.branches.every((b) => b.wrapped) ? 'succeeded' : 'failed_unwrapped';
        }
      }
    }

    const nextOwner = new Int32Array(nTiles);
    for (let ci = 0; ci < curComps.length; ci++) {
      const tiles = curComps[ci].tiles;
      const mark = ci + 1;
      for (let k = 0; k < tiles.length; k++) {
        nextOwner[tiles[k]] = mark;
      }
    }
    this.prevObs = obs;
    this.prevTrackIds = curTrackIds;
    this.prevTileOwner = nextOwner;
  }

  summary(): NestedFissionSummary {
    let wrappedParentFissions = 0;
    let resolvedWrappedFissions = 0;
    let succeededWrappedFissions = 0;
    let refusedWrappedFissions = 0;
    let dissolvedWrappedFissions = 0;
    let unwrappedWrappedFissions = 0;
    let pendingWrappedFissions = 0;

    for (const ev of this.events) {
      if (!ev.parentWasWrapped) continue;
      wrappedParentFissions++;
      if (ev.status === 'pending') {
        pendingWrappedFissions++;
      } else {
        resolvedWrappedFissions++;
        if (ev.status === 'succeeded') succeededWrappedFissions++;
        else if (ev.status === 'failed_refused') refusedWrappedFissions++;
        else if (ev.status === 'failed_dissolved') dissolvedWrappedFissions++;
        else if (ev.status === 'failed_unwrapped') unwrappedWrappedFissions++;
      }
    }

    return {
      totalFissions: this.events.length,
      wrappedParentFissions,
      resolvedWrappedFissions,
      succeededWrappedFissions,
      refusedWrappedFissions,
      dissolvedWrappedFissions,
      unwrappedWrappedFissions,
      pendingWrappedFissions,
      fidelity: resolvedWrappedFissions > 0 ? succeededWrappedFissions / resolvedWrappedFissions : 0,
      events: this.events.map((ev) => ({
        splitStep: ev.splitStep,
        parentTrackId: ev.parentTrackId,
        parentWrap: ev.parentWrap,
        parentPurity: ev.parentPurity,
        parentWasWrapped: ev.parentWasWrapped,
        daughterCount: ev.daughterCount,
        status: ev.status,
      })),
    };
  }
}

export function observeNestedFission(
  snapshots: readonly { readonly step: number; readonly W: Uint32Array }[],
  width: number,
  height: number,
  coreCount = 3,
  windowSteps = 500,
): NestedFissionSummary {
  const tracker = new NestedFissionTracker(width, height, coreCount, windowSteps);
  for (const snap of snapshots) {
    tracker.observe(snap.step, snap.W);
  }
  return tracker.summary();
}

/** Bit-exact fixed-point CPU reference implementation matching `droplets-shaders.ts`. */
export class DropletKernelRef {
  readonly cfg: DropletKernelConfig;
  readonly p: PackedKernelParams;
  readonly nTiles: number;
  stepCount = 0;

  A: Uint32Array;
  F: Uint32Array;
  W: Uint32Array;
  P: Uint32Array;
  R: Uint32Array;

  private A2: Uint32Array;
  private F2: Uint32Array;
  private W2: Uint32Array;
  private P2: Uint32Array;
  private R2: Uint32Array;
  private readonly mu: Int32Array;
  private readonly jE: Int32Array;
  private readonly jS: Int32Array;

  readonly initTotalMatter: bigint;

  constructor(cfg: DropletKernelConfig) {
    this.cfg = cfg;
    this.p = packKernelParams(cfg);
    this.nTiles = cfg.width * cfg.height;
    this.A = new Uint32Array(this.nTiles);
    this.F = new Uint32Array(this.nTiles);
    this.W = new Uint32Array(this.nTiles * KERNEL_MOTIFS);
    this.P = new Uint32Array(this.nTiles * KERNEL_MOTIFS);
    this.R = new Uint32Array(this.nTiles);
    this.A2 = new Uint32Array(this.nTiles);
    this.F2 = new Uint32Array(this.nTiles);
    this.W2 = new Uint32Array(this.nTiles * KERNEL_MOTIFS);
    this.P2 = new Uint32Array(this.nTiles * KERNEL_MOTIFS);
    this.R2 = new Uint32Array(this.nTiles);
    this.mu = new Int32Array(this.nTiles * KERNEL_MOTIFS);
    this.jE = new Int32Array(this.nTiles * KERNEL_MOTIFS);
    this.jS = new Int32Array(this.nTiles * KERNEL_MOTIFS);

    const initF = cfg.initMatterPerTile >>> 1;
    const initA = cfg.initMatterPerTile - initF;
    this.F.fill(initF);
    this.A.fill(initA);
    this.initTotalMatter = observeTotalMatter(this.A, this.F, this.W, this.P, this.R);
  }

  /** Seed a circular droplet of motif `m` at (cx, cy) with radius `r` (exact conservation). */
  seedDroplet(cx: number, cy: number, radius: number, motif = 0, density = 0.85): void {
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy)) {
      throw new Error(`Invalid droplet coordinates: (${cx}, ${cy})`);
    }
    if (!Number.isFinite(radius) || radius < 0) {
      throw new Error(`Invalid droplet radius: ${radius}`);
    }
    if (!Number.isSafeInteger(motif) || motif < 0 || motif >= KERNEL_MOTIFS) {
      throw new Error(`Invalid motif: ${motif}`);
    }
    if (!Number.isFinite(density) || density < 0) {
      throw new Error(`Invalid droplet density: ${density}`);
    }
    const W = this.cfg.width;
    const H = this.cfg.height;
    const ncx = ((cx % W) + W) % W;
    const ncy = ((cy % H) + H) % H;
    const target = Math.round(density * KERNEL_SCALE);
    const r2 = radius * radius;
    const targets: number[] = [];
    let needed = 0;
    for (let y = 0; y < H; y++) {
      let dy = Math.abs(y - ncy);
      if (dy > H * 0.5) dy = H - dy;
      for (let x = 0; x < W; x++) {
        let dx = Math.abs(x - ncx);
        if (dx > W * 0.5) dx = W - dx;
        if (dx * dx + dy * dy <= r2) {
          targets.push(y * W + x);
          needed += target;
        }
      }
    }
    let totalSoluble = 0;
    for (let i = 0; i < this.nTiles; i++) totalSoluble += this.A[i] + this.F[i];
    if (totalSoluble < needed) {
      throw new Error(`Not enough soluble matter (need ${needed}, have ${totalSoluble})`);
    }
    const startOff = ncy * W + ncx;
    let rem = needed;
    for (let pass = 0; pass < 2 && rem > 0; pass++) {
      const pool = pass === 0 ? this.A : this.F;
      let poolSum = 0;
      for (let i = 0; i < this.nTiles; i++) poolSum += pool[i];
      if (poolSum <= 0) continue;
      let left = Math.min(rem, poolSum);
      for (let off = 0; off < this.nTiles && left > 0; off++) {
        const i = (startOff + off) % this.nTiles;
        const p = pool[i];
        if (p <= 0) continue;
        const share = Math.min(p, Math.floor((p * left) / poolSum));
        pool[i] -= share;
        poolSum -= p;
        left -= share;
        rem -= share;
      }
      for (let off = 0; off < this.nTiles && left > 0; off++) {
        const i = (startOff + off) % this.nTiles;
        if (pool[i] > 0) {
          pool[i] -= 1;
          left -= 1;
          rem -= 1;
        }
      }
    }
    for (const i of targets) {
      this.W[i * KERNEL_MOTIFS + motif] += target;
    }
  }

  /** Seed a conserved phage inoculum at (cx, cy). */
  seedPhage(cx: number, cy: number, motif: number, amount = 20): void {
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy)) throw new Error(`Invalid coords`);
    if (!Number.isSafeInteger(motif) || motif < 0 || motif >= KERNEL_MOTIFS) throw new Error(`Invalid motif`);
    if (!Number.isFinite(amount) || amount < 0) throw new Error(`Invalid amount`);
    const W = this.cfg.width;
    const H = this.cfg.height;
    const x = ((cx % W) + W) % W;
    const y = ((cy % H) + H) % H;
    const i = y * W + x;
    const want = Math.round(amount);
    if (this.A[i] + this.F[i] < want) throw new Error(`Not enough soluble matter at (${x},${y})`);
    const fromA = Math.min(this.A[i], want);
    this.A[i] -= fromA;
    this.F[i] -= want - fromA;
    this.P[i * KERNEL_MOTIFS + motif] += want;
  }

  /** Seed a conserved circular reef patch at (cx, cy) with radius `r` (exact conservation). */
  seedReef(cx: number, cy: number, radius: number, density = 0.5): void {
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy)) {
      throw new Error(`Invalid reef coordinates: (${cx}, ${cy})`);
    }
    if (!Number.isFinite(radius) || radius < 0) {
      throw new Error(`Invalid reef radius: ${radius}`);
    }
    if (!Number.isFinite(density) || density < 0) {
      throw new Error(`Invalid reef density: ${density}`);
    }
    const W = this.cfg.width;
    const H = this.cfg.height;
    const ncx = ((cx % W) + W) % W;
    const ncy = ((cy % H) + H) % H;
    const target = Math.round(density * KERNEL_SCALE);
    const r2 = radius * radius;
    const targets: number[] = [];
    let needed = 0;
    for (let y = 0; y < H; y++) {
      let dy = Math.abs(y - ncy);
      if (dy > H * 0.5) dy = H - dy;
      for (let x = 0; x < W; x++) {
        let dx = Math.abs(x - ncx);
        if (dx > W * 0.5) dx = W - dx;
        if (dx * dx + dy * dy <= r2) {
          targets.push(y * W + x);
          needed += target;
        }
      }
    }
    let totalSoluble = 0;
    for (let i = 0; i < this.nTiles; i++) totalSoluble += this.A[i] + this.F[i];
    if (totalSoluble < needed) {
      throw new Error(`Not enough soluble matter for reef (need ${needed}, have ${totalSoluble})`);
    }
    const startOff = ncy * W + ncx;
    let rem = needed;
    for (let pass = 0; pass < 2 && rem > 0; pass++) {
      const pool = pass === 0 ? this.A : this.F;
      let poolSum = 0;
      for (let i = 0; i < this.nTiles; i++) poolSum += pool[i];
      if (poolSum <= 0) continue;
      let left = Math.min(rem, poolSum);
      for (let off = 0; off < this.nTiles && left > 0; off++) {
        const i = (startOff + off) % this.nTiles;
        const pv = pool[i];
        if (pv <= 0) continue;
        const share = Math.min(pv, Math.floor((pv * left) / poolSum));
        pool[i] -= share;
        poolSum -= pv;
        left -= share;
        rem -= share;
      }
      for (let off = 0; off < this.nTiles && left > 0; off++) {
        const i = (startOff + off) % this.nTiles;
        if (pool[i] > 0) {
          pool[i] -= 1;
          left -= 1;
          rem -= 1;
        }
      }
    }
    for (const i of targets) {
      this.R[i] = (this.R[i] + target) >>> 0;
    }
  }

  step(): void {
    const step = (++this.stepCount) >>> 0;
    const p = this.p;
    const W = p.width;
    const H = p.height;
    const N = this.nTiles;
    const seed = p.seed;

    // Pass 1: Local conserved active chemistry + reef reactions + phage infection/decay/emergence
    const synDem = new Uint32Array(KERNEL_MOTIFS);
    for (let i = 0; i < N; i++) {
      const base = i * KERNEL_MOTIFS;
      let a = this.A[i];
      let f = this.F[i];
      let r = this.R[i];

      let wSum = 0;
      for (let m = 0; m < KERNEL_MOTIFS; m++) wSum += this.W[base + m];
      let rShade = 0;
      if (p.reefMode !== 0 && p.reefLightShadeQ16 > 0 && r > 0) {
        rShade = (Math.imul(r > 4096 ? 4096 : r, p.reefLightShadeQ16) >>> 16) >>> 0;
      }
      const occ = (wSum + rShade) >>> 0;
      const solvQ10 = occ < KERNEL_SCALE ? KERNEL_SCALE - occ : 0;

      // 1a. Light: A -> F in dilute solvent
      if (a > 0 && p.kLightQ16 > 0 && solvQ10 > 0) {
        const lightRateQ16 = Math.imul(p.kLightQ16, solvQ10) >>> 10;
        let dAF = mulStochQ16(a, lightRateQ16, kernelHash32(seed, step, i, 10));
        if (dAF > a) dAF = a;
        a -= dAF;
        f += dAF;
      }

      // 1b. Hydrolysis W_m -> A & symmetric synthesis demand F + 2W_m -> 3W_m
      const f0 = f;
      let wCore0 = 0;
      if (p.organelleMode !== 0) {
        for (let cIdx = 0; cIdx < p.coreCount; cIdx++) {
          wCore0 = (wCore0 + this.W[base + cIdx]) >>> 0;
        }
        if (wCore0 > 1536) wCore0 = 1536;
      }
      let demSum = 0;
      for (let m = 0; m < KERNEL_MOTIFS; m++) {
        synDem[m] = 0;
        let wm = this.W[base + m];
        if (wm === 0) continue;

        let kDegM = p.kDegQ16;
        if (p.reefMode !== 0 && p.reefHasDegOverride !== 0) {
          kDegM = p.reefKDegQ16[m];
        } else if (p.organelleMode !== 0) {
          kDegM = p.orgKDegQ16[m];
        }
        let dWA = mulStochQ16(wm, kDegM, kernelHash32(seed, step, i, 20 + m));
        if (dWA > wm) dWA = wm;
        wm -= dWA;
        a += dWA;
        this.W[base + m] = wm;

        if (f0 > 0) {
          // Pre-hydrolysis concentration c capped at 1.5 (1536 in Q10)
          const wm0 = (wm + dWA) >>> 0;
          const c = wm0 > 1536 ? 1536 : wm0;
          const c2Q10 = Math.imul(c, c) >>> 10; // in Q10 (<= 2304)
          let kSynM = p.kSynQ16;
          if (p.reefMode !== 0 && p.reefHasSynOverride !== 0) {
            kSynM = p.reefKSynQ16[m];
          } else if (p.organelleMode !== 0) {
            kSynM = p.orgKSynQ16[m];
          }
          let rateQ16 = Math.imul(kSynM, c2Q10) >>> 10;
          if (p.organelleMode !== 0 && m >= p.coreCount) {
            const crossQ10 = Math.imul(c, wCore0) >>> 10;
            rateQ16 = (rateQ16 + (Math.imul(p.kCrossQ16, crossQ10) >>> 10)) >>> 0;
          }
          const clampedRate = rateQ16 > 65536 ? 65536 : rateQ16;
          const f0Clamped = f0 > 0xffff ? 0xffff : f0;
          const demQ8 = (Math.imul(f0Clamped, clampedRate) >>> 8) >>> 0;
          synDem[m] = demQ8;
          demSum = (demSum + demQ8) >>> 0;
        }
      }

      if (demSum > 0 && f0 > 0) {
        const f0Q8 = ((f0 > 0xffff ? 0xffff : f0) << 8) >>> 0;
        let fLeft = f0;
        const m0 = kernelHash32(seed, step, i, 35) % KERNEL_MOTIFS;
        for (let off = 0; off < KERNEL_MOTIFS && fLeft > 0; off++) {
          const m = (m0 + off) % KERNEL_MOTIFS;
          const dem = synDem[m];
          if (dem === 0) continue;
          let effQ8 = dem;
          if (demSum > f0Q8) {
            const num = f0Q8 >>> 8; // <= 65535
            const den = Math.max(1, demSum >>> 8);
            const scaleQ16 = Math.floor(((num << 16) >>> 0) / den) >>> 0;
            effQ8 = mulStochQ16(dem, scaleQ16 > 65536 ? 65536 : scaleQ16, 0);
          }
          const rnd = kernelHash32(seed, step, i, 40 + m) & 0xff;
          let dFW = ((effQ8 + rnd) >>> 8) >>> 0;
          if (dFW > fLeft) dFW = fLeft;
          fLeft -= dFW;
          f -= dFW;
          this.W[base + m] += dFW;
        }
      }

      // 1b2-1b4. Stage 2 conserved reef reactions: calcification (W_m -> R), boring (R -> F), weathering (R -> A)
      if (p.reefMode !== 0) {
        const mStart = kernelHash32(seed, step, i, 505) % KERNEL_MOTIFS;
        for (let off = 0; off < KERNEL_MOTIFS && r < p.rCap; off++) {
          const m = (mStart + off) % KERNEL_MOTIFS;
          const kCalc = p.reefCalcifyQ16[m];
          if (kCalc === 0) continue;
          const wm = this.W[base + m];
          if (wm === 0) continue;
          let dWR = mulStochQ16(wm, kCalc, kernelHash32(seed, step, i, 500 + m));
          const headroom = (p.rCap - r) >>> 0;
          if (dWR > wm) dWR = wm;
          if (dWR > headroom) dWR = headroom;
          if (dWR > 0) {
            this.W[base + m] = (wm - dWR) >>> 0;
            r = (r + dWR) >>> 0;
          }
        }

        if (r > 0) {
          let boreRateQ16 = 0;
          for (let m = 0; m < KERNEL_MOTIFS; m++) {
            const kB = p.reefBoreQ16[m];
            if (kB === 0) continue;
            const wm = this.W[base + m];
            if (wm === 0) continue;
            const wmCap = wm > 1536 ? 1536 : wm;
            boreRateQ16 = (boreRateQ16 + (Math.imul(kB, wmCap) >>> 10)) >>> 0;
          }
          if (boreRateQ16 > 0) {
            const boreClamped = boreRateQ16 > 65536 ? 65536 : boreRateQ16;
            let dRF = mulStochQ16(r, boreClamped, kernelHash32(seed, step, i, 510));
            if (dRF > r) dRF = r;
            r = (r - dRF) >>> 0;
            f = (f + dRF) >>> 0;
          }
        }

        if (r > 0 && p.kWeatherQ16 > 0) {
          let dRA = mulStochQ16(r, p.kWeatherQ16, kernelHash32(seed, step, i, 511));
          if (dRA > r) dRA = r;
          r = (r - dRA) >>> 0;
          a = (a + dRA) >>> 0;
        }
      }

      // 1c. Phage infection: W_m -> dP + dA
      if (p.kInfectQ16 > 0) {
        if (p.neutralPhage !== 0) {
          let pTot = 0;
          for (let m = 0; m < KERNEL_MOTIFS; m++) pTot += this.P[base + m];
          if (pTot > 0) {
            const pCap = pTot > 4096 ? 4096 : pTot;
            let rateQ16 = Math.imul(p.kInfectQ16, pCap) >>> 10;
            if (rateQ16 > 62259) rateQ16 = 62259; // 0.95 * 65536
            if (p.reefMode !== 0 && p.reefInfectGateK > 0 && r > 0) {
              const rCapInf = r > 0xffffff ? 0xffffff : r;
              rateQ16 = Math.floor((Math.imul(rateQ16, p.reefInfectGateK) >>> 0) / ((p.reefInfectGateK + rCapInf) >>> 0)) >>> 0;
            }
            for (let m = 0; m < KERNEL_MOTIFS; m++) {
              const wm = this.W[base + m];
              if (wm === 0) continue;
              let d = mulStochQ16(wm, rateQ16, kernelHash32(seed, step, i, 400 + m));
              if (d > wm) d = wm;
              if (d > 0) {
                let dP = mulStochQ16(d, p.phageYieldQ16, kernelHash32(seed, step, i, 410 + m));
                if (dP > d) dP = d;
                const dA = d - dP;
                this.W[base + m] = wm - d;
                this.P[base + 0] += dP;
                a += dA;
              }
            }
          }
        } else {
          for (let m = 0; m < KERNEL_MOTIFS; m++) {
            const wm = this.W[base + m];
            const pm = this.P[base + m];
            if (wm === 0 || pm === 0) continue;
            const pCap = pm > 4096 ? 4096 : pm;
            let rateQ16 = Math.imul(p.kInfectQ16, pCap) >>> 10;
            if (rateQ16 > 62259) rateQ16 = 62259;
            if (p.reefMode !== 0 && p.reefInfectGateK > 0 && r > 0) {
              const rCapInf = r > 0xffffff ? 0xffffff : r;
              rateQ16 = Math.floor((Math.imul(rateQ16, p.reefInfectGateK) >>> 0) / ((p.reefInfectGateK + rCapInf) >>> 0)) >>> 0;
            }
            let d = mulStochQ16(wm, rateQ16, kernelHash32(seed, step, i, 400 + m));
            if (d > wm) d = wm;
            if (d > 0) {
              let dP = mulStochQ16(d, p.phageYieldQ16, kernelHash32(seed, step, i, 410 + m));
              if (dP > d) dP = d;
              const dA = d - dP;
              this.W[base + m] = wm - d;
              this.P[base + m] = pm + dP;
              a += dA;
            }
          }
        }
      }

      // 1d. Phage decay: P_m -> A
      if (p.kDecayPQ16 > 0) {
        for (let m = 0; m < KERNEL_MOTIFS; m++) {
          const pm = this.P[base + m];
          if (pm === 0) continue;
          let dec = mulStochQ16(pm, p.kDecayPQ16, kernelHash32(seed, step, i, 420 + m));
          if (dec > pm) dec = pm;
          if (dec > 0) {
            this.P[base + m] = pm - dec;
            a += dec;
          }
        }
      }

      // 1e. Rare conserved prophage emergence: 5-unit W_dom -> P_target
      if (p.mutPhageU32 > 0 && kernelHash32(seed, step, i, 430) < p.mutPhageU32) {
        let domM = -1;
        let domW = 0;
        for (let m = 0; m < KERNEL_MOTIFS; m++) {
          const wm = this.W[base + m];
          if (wm > domW) { domW = wm; domM = m; }
        }
        if (domM >= 0 && domW >= 10) {
          const targetM = p.neutralPhage !== 0 ? 0 : kernelHash32(seed, step, i, 431) % KERNEL_MOTIFS;
          const q = domW < 5 ? domW : 5;
          this.W[base + domM] = domW - q;
          this.P[base + targetM] += q;
        }
      }

      this.A[i] = a;
      this.F[i] = f;
      if (p.reefMode !== 0) {
        this.R[i] = r;
      }
    }

    // Pass 2: Chemical potential mu[tile * 6 + m] in signed i32 (Q10)
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * W;
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xL = x > 0 ? x - 1 : W - 1;
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const base = i * KERNEL_MOTIFS;

        let wTot = 0;
        for (let m = 0; m < KERNEL_MOTIFS; m++) wTot = (wTot + this.W[base + m]) >>> 0;

        if (p.organelleMode !== 0) {
          const cTotCap = wTot > 4096 ? 4096 : wTot;
          let f1Q10 = 0;
          let term2 = 0;
          let packTerm = 0;
          if (cTotCap < 1024) {
            let bBarQ16 = 0;
            for (let j = 0; j < KERNEL_MOTIFS; j++) {
              bBarQ16 = (bBarQ16 + (Math.imul(this.W[base + j], p.orgBulkBQ16[j]) >>> 10)) >>> 0;
            }
            const oneMinus = (1024 - cTotCap) | 0;
            const u1 = Math.imul(cTotCap | 0, oneMinus) >> 10;
            f1Q10 = Math.imul(u1, oneMinus) >> 10;
            const f2Q10 = Math.imul(oneMinus, (1024 - 3 * (cTotCap | 0)) | 0) >> 10;
            term2 = Math.imul(bBarQ16 | 0, f2Q10) >> 17;
          } else {
            packTerm = Math.imul(p.kPackQ16 | 0, (cTotCap - 1024) | 0) >> 16;
          }

          for (let m = 0; m < KERNEL_MOTIFS; m++) {
            const wm = this.W[base + m];
            const capW = (v: number) => (v > 4096 ? 4096 : v);
            const wmCap = capW(wm);
            const card =
              capW(this.W[(y0 + xR) * KERNEL_MOTIFS + m]) +
              capW(this.W[(y0 + xL) * KERNEL_MOTIFS + m]) +
              capW(this.W[(yD + x) * KERNEL_MOTIFS + m]) +
              capW(this.W[(yU + x) * KERNEL_MOTIFS + m]);
            const diag =
              capW(this.W[(yU + xL) * KERNEL_MOTIFS + m]) +
              capW(this.W[(yU + xR) * KERNEL_MOTIFS + m]) +
              capW(this.W[(yD + xL) * KERNEL_MOTIFS + m]) +
              capW(this.W[(yD + xR) * KERNEL_MOTIFS + m]);
            const lap9Raw = (4 * card + diag - 20 * wmCap) | 0;
            const lapClamped = lap9Raw > 65536 ? 65536 : lap9Raw < -65536 ? -65536 : lap9Raw;
            const lapTerm = Math.imul(p.orgKappa6Q16[m] | 0, lapClamped) >> 16;

            let bulkTerm = packTerm;
            if (cTotCap < 1024) {
              const term1 = Math.imul(p.orgBulkBQ16[m] | 0, f1Q10) >> 17;
              bulkTerm = (term1 + term2) | 0;
            }

            let chiTerm = 0;
            for (let k = 0; k < KERNEL_MOTIFS; k++) {
              if (k === m) continue;
              const wk = this.W[base + k];
              const wkCap = wk > 2048 ? 2048 : wk;
              chiTerm = (chiTerm + (Math.imul(p.orgChiQ16[m * KERNEL_MOTIFS + k] | 0, wkCap | 0) >> 16)) | 0;
            }

            this.mu[base + m] = (bulkTerm + chiTerm - lapTerm) | 0;
          }
          continue;
        }

        for (let m = 0; m < KERNEL_MOTIFS; m++) {
          const wm = this.W[base + m];
          const c = wm > 2048 ? 2048 : wm; // Q10, [0, 2.0]
          const otherRaw = wTot - wm;
          const cOther = otherRaw > 4096 ? 4096 : otherRaw;

          const capW = (v: number) => (v > 4096 ? 4096 : v);
          const wmCap = capW(wm);
          const card =
            capW(this.W[(y0 + xR) * KERNEL_MOTIFS + m]) +
            capW(this.W[(y0 + xL) * KERNEL_MOTIFS + m]) +
            capW(this.W[(yD + x) * KERNEL_MOTIFS + m]) +
            capW(this.W[(yU + x) * KERNEL_MOTIFS + m]);
          const diag =
            capW(this.W[(yU + xL) * KERNEL_MOTIFS + m]) +
            capW(this.W[(yU + xR) * KERNEL_MOTIFS + m]) +
            capW(this.W[(yD + xL) * KERNEL_MOTIFS + m]) +
            capW(this.W[(yD + xR) * KERNEL_MOTIFS + m]);
          // Bounded in [-81920, +81920]: guaranteed i32-safe in both JS and WGSL
          const lap9Raw = (4 * card + diag - 20 * wmCap) | 0;
          const lapClamped = lap9Raw > 65536 ? 65536 : lap9Raw < -65536 ? -65536 : lap9Raw;
          const lapTerm = Math.imul(p.kappa6Q16, lapClamped) >> 16;

          const t1 = Math.imul(c, 1024 - c) >> 10;
          const t2 = Math.imul(t1, 1024 - 2 * c) >> 10;
          const pack = c > 1024 ? 2 * (c - 1024) : 0;
          const bulkTerm = Math.imul(p.bulkBQ16, t2 + pack) >> 16;
          const chiTerm = Math.imul(p.chiQ16, cOther) >> 16;

          this.mu[base + m] = (bulkTerm + chiTerm - lapTerm) | 0;
        }
      }
    }

    // Pass 3: Conservative Cahn-Hilliard edge fluxes jE, jS (signed i32)
    for (let y = 0; y < H; y++) {
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const iE = y0 + xR;
        const iS = yD + x;
        const base = i * KERNEL_MOTIFS;
        const baseE = iE * KERNEL_MOTIFS;
        const baseS = iS * KERNEL_MOTIFS;

        for (let m = 0; m < KERNEL_MOTIFS; m++) {
          const wi = this.W[base + m];
          const mui = this.mu[base + m];

          // East edge
          {
            const we = this.W[baseE + m];
            const r = kernelHash32(seed, step, i, 100 + m * 2);
            const nSigned = ((r >>> 16) - 32768) | 0; // [-32768, 32767]
            const noiseQ16 = p.noiseQ8 > 0 ? Math.imul(nSigned, p.noiseQ8) >> 8 : 0;
            let dMu = (mui - this.mu[baseE + m]) | 0;
            const dW = (wi - we) | 0;
            if (dMu > 65535) dMu = 65535;
            else if (dMu < -65535) dMu = -65535;
            const dWHi = dW >> 16;
            const dWLo = dW & 0xffff;
            const diffHi = Math.imul(p.diffWQ16, dWHi) | 0;
            const diffLo = Math.imul(p.diffWQ16, dWLo) | 0;
            const rawQ16 = (Math.imul(p.mobQ16, dMu) + diffLo + noiseQ16 + (r & 0xffff)) | 0;
            let j = (diffHi + (rawQ16 >> 16)) | 0;
            const maxOutI = (wi >>> 2) | 0;
            const maxOutE = (we >>> 2) | 0;
            if (j > maxOutI) j = maxOutI;
            if (j < -maxOutE) j = -maxOutE;
            this.jE[base + m] = j;
          }

          // South edge
          {
            const ws = this.W[baseS + m];
            const r = kernelHash32(seed, step, i, 101 + m * 2);
            const nSigned = ((r >>> 16) - 32768) | 0;
            const noiseQ16 = p.noiseQ8 > 0 ? Math.imul(nSigned, p.noiseQ8) >> 8 : 0;
            let dMu = (mui - this.mu[baseS + m]) | 0;
            const dW = (wi - ws) | 0;
            if (dMu > 65535) dMu = 65535;
            else if (dMu < -65535) dMu = -65535;
            const dWHi = dW >> 16;
            const dWLo = dW & 0xffff;
            const diffHi = Math.imul(p.diffWQ16, dWHi) | 0;
            const diffLo = Math.imul(p.diffWQ16, dWLo) | 0;
            const rawQ16 = (Math.imul(p.mobQ16, dMu) + diffLo + noiseQ16 + (r & 0xffff)) | 0;
            let j = (diffHi + (rawQ16 >> 16)) | 0;
            const maxOutI = (wi >>> 2) | 0;
            const maxOutS = (ws >>> 2) | 0;
            if (j > maxOutI) j = maxOutI;
            if (j < -maxOutS) j = -maxOutS;
            this.jS[base + m] = j;
          }
        }
      }
    }

    // Pass 4: Apply Cahn-Hilliard fluxes + pull-based isotropic integer diffusion for F, A, P -> (A2, F2, W2, P2, R2)
    const effDiffP = (tile: number): number => {
      let eff = p.diffPQ16;
      if (p.organelleMode !== 0 && p.phageGateK > 0) {
        let wH = 0;
        const tb = tile * KERNEL_MOTIFS;
        for (let h = p.coreCount; h < KERNEL_MOTIFS; h++) {
          wH = (wH + this.W[tb + h]) >>> 0;
        }
        const wHCap = wH > 0xffffff ? 0xffffff : wH;
        const num = Math.imul(eff, p.phageGateK) >>> 0;
        const den = (p.phageGateK + wHCap) >>> 0;
        eff = Math.floor(num / den) >>> 0;
      }
      if (p.reefMode !== 0 && p.reefPhageGateK > 0) {
        const rVal = this.R[tile];
        const rCapGate = rVal > 0xffffff ? 0xffffff : rVal;
        const num = Math.imul(eff, p.reefPhageGateK) >>> 0;
        const den = (p.reefPhageGateK + rCapGate) >>> 0;
        eff = Math.floor(num / den) >>> 0;
      }
      return eff;
    };

    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * W;
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xL = x > 0 ? x - 1 : W - 1;
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const iE = y0 + xR;
        const iW = y0 + xL;
        const iS = yD + x;
        const iN = yU + x;
        const base = i * KERNEL_MOTIFS;

        // W flux divergence
        for (let m = 0; m < KERNEL_MOTIFS; m++) {
          const wNew =
            (this.W[base + m] | 0) +
            this.jE[iW * KERNEL_MOTIFS + m] -
            this.jE[base + m] +
            this.jS[iN * KERNEL_MOTIFS + m] -
            this.jS[base + m];
          this.W2[base + m] = wNew >>> 0;
        }

        // R is immobile (diffR = 0)
        this.R2[i] = this.R[i];

        // F pull-based isotropic diffusion (dir: 0=E, 1=W, 2=S, 3=N)
        // iW sends East(0) to i; iE sends West(1) to i; iN sends South(2) to i; iS sends North(3) to i
        {
          const f0 = this.F[i];
          const outF = diffOut(f0, p.diffFQ16, kernelHash32(seed, step, i, 200));
          const inW = diffSend(this.F[iW], p.diffFQ16, kernelHash32(seed, step, iW, 200), 0);
          const inE = diffSend(this.F[iE], p.diffFQ16, kernelHash32(seed, step, iE, 200), 1);
          const inN = diffSend(this.F[iN], p.diffFQ16, kernelHash32(seed, step, iN, 200), 2);
          const inS = diffSend(this.F[iS], p.diffFQ16, kernelHash32(seed, step, iS, 200), 3);
          this.F2[i] = (f0 - outF + inW + inE + inN + inS) >>> 0;
        }

        // A pull-based isotropic diffusion
        {
          const a0 = this.A[i];
          const outA = diffOut(a0, p.diffAQ16, kernelHash32(seed, step, i, 201));
          const inW = diffSend(this.A[iW], p.diffAQ16, kernelHash32(seed, step, iW, 201), 0);
          const inE = diffSend(this.A[iE], p.diffAQ16, kernelHash32(seed, step, iE, 201), 1);
          const inN = diffSend(this.A[iN], p.diffAQ16, kernelHash32(seed, step, iN, 201), 2);
          const inS = diffSend(this.A[iS], p.diffAQ16, kernelHash32(seed, step, iS, 201), 3);
          this.A2[i] = (a0 - outA + inW + inE + inN + inS) >>> 0;
        }

        // P pull-based isotropic diffusion (shell-gated and/or reef-gated when enabled)
        const rPI = effDiffP(i);
        const rPW = effDiffP(iW);
        const rPE = effDiffP(iE);
        const rPN = effDiffP(iN);
        const rPS = effDiffP(iS);
        for (let m = 0; m < KERNEL_MOTIFS; m++) {
          const ch = 440 + m;
          const p0 = this.P[base + m];
          const outP = diffOut(p0, rPI, kernelHash32(seed, step, i, ch));
          const inW = diffSend(this.P[iW * KERNEL_MOTIFS + m], rPW, kernelHash32(seed, step, iW, ch), 0);
          const inE = diffSend(this.P[iE * KERNEL_MOTIFS + m], rPE, kernelHash32(seed, step, iE, ch), 1);
          const inN = diffSend(this.P[iN * KERNEL_MOTIFS + m], rPN, kernelHash32(seed, step, iN, ch), 2);
          const inS = diffSend(this.P[iS * KERNEL_MOTIFS + m], rPS, kernelHash32(seed, step, iS, ch), 3);
          this.P2[base + m] = (p0 - outP + inW + inE + inN + inS) >>> 0;
        }
      }
    }

    // Swap ping-pong buffers
    let tmp = this.A; this.A = this.A2; this.A2 = tmp;
    tmp = this.F; this.F = this.F2; this.F2 = tmp;
    tmp = this.W; this.W = this.W2; this.W2 = tmp;
    tmp = this.P; this.P = this.P2; this.P2 = tmp;
    tmp = this.R; this.R = this.R2; this.R2 = tmp;

    // Pass 5: Order-invariant parallel r=3 conserved motif isomerization (reads W, writes W2, then swaps)
    if (p.mutMotifU32 > 0) {
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const j = y * W + x;
          const jb = j * KERNEL_MOTIFS;

          let bestPrio = 0;
          let bestIdx = -1;
          let bestDomM = -1;
          let bestNewM = -1;

          for (let dy = -3; dy <= 3; dy++) {
            const cy = (((y + dy) % H) + H) % H;
            const row = cy * W;
            for (let dx = -3; dx <= 3; dx++) {
              if (dx * dx + dy * dy > 9) continue;
              const cx = (((x + dx) % W) + W) % W;
              const cIdx = row + cx;
              if (kernelHash32(seed, step, cIdx, 310) >= p.mutMotifU32) continue;

              const cb = cIdx * KERNEL_MOTIFS;
              let domM = -1;
              let domW = 0;
              for (let m = 0; m < KERNEL_MOTIFS; m++) {
                const wm = this.W[cb + m];
                if (wm > domW) { domW = wm; domM = m; }
              }
              if (domM < 0 || domW < p.coreMinInt) continue;

              const prio = kernelHash32(seed, step, cIdx, 312);
              if (bestIdx < 0 || prio > bestPrio || (prio === bestPrio && cIdx > bestIdx)) {
                bestPrio = prio;
                bestIdx = cIdx;
                bestDomM = domM;
                bestNewM = (domM + 1 + (kernelHash32(seed, step, cIdx, 311) % (KERNEL_MOTIFS - 1))) % KERNEL_MOTIFS;
              }
            }
          }

          for (let m = 0; m < KERNEL_MOTIFS; m++) this.W2[jb + m] = this.W[jb + m];
          if (bestIdx >= 0) {
            const wm = this.W2[jb + bestDomM];
            if (wm > 0) {
              this.W2[jb + bestDomM] = 0;
              this.W2[jb + bestNewM] = (this.W2[jb + bestNewM] + wm) >>> 0;
            }
          }
        }
      }
      tmp = this.W; this.W = this.W2; this.W2 = tmp;
    }
  }
}
