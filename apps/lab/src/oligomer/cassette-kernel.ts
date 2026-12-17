/**
 * Stage 3: Exact Fixed-Point Integer CPU Reference for Uncapped Modular Cassette Genomes,
 * Matter-Paying Gene Pool, Inducible Phage Sensing, Reef Solid Phase, and Phage Transduction.
 *
 * Bit-for-bit executable specification for `cassette-shaders.ts`.
 * - ZERO floating-point arithmetic inside `step()`.
 * - ZERO pointers, ZERO `Organism` structs, ZERO `split()`.
 * - Exact integer matter conservation: sum(A + F + R + sum_s W_s + sum_s P_s) === initTotalMatter.
 */

import {
  KERNEL_MOTIFS,
  KERNEL_SCALE,
  diffOut,
  diffSend,
  kernelHash32,
  mulStochQ16,
} from './droplets-kernel.ts';

export const CASSETTE_SLOTS = KERNEL_MOTIFS; // 6 surface-antigen slots
export const CASSETTE_TYPES = 8;
export const CASSETTE_MAX_COPIES = 3;

export const CASSETTE_NAMES = [
  'SYN',
  'CALC',
  'BORE',
  'SHIELD',
  'SWITCH',
  'REPAIR',
  'HARVEST',
  'COMPETENCE',
] as const;

export function packCassetteGenome(copies: readonly number[]): number {
  if (copies.length !== CASSETTE_TYPES) {
    throw new Error(`Expected ${CASSETTE_TYPES} cassette copy counts, got ${copies.length}`);
  }
  let g = 0;
  for (let c = 0; c < CASSETTE_TYPES; c++) {
    const v = copies[c];
    if (!Number.isSafeInteger(v) || v < 0 || v > CASSETTE_MAX_COPIES) {
      throw new Error(`Invalid copy count at cassette ${c}: ${v} (expected 0..${CASSETTE_MAX_COPIES})`);
    }
    g = (g | ((v & 0x3) << (c * 4))) >>> 0;
  }
  return g >>> 0;
}

export function unpackCassetteGenome(g: number): number[] {
  const out = new Array<number>(CASSETTE_TYPES);
  for (let c = 0; c < CASSETTE_TYPES; c++) {
    out[c] = (g >>> (c * 4)) & 0x3;
  }
  return out;
}

export function cassetteLength(g: number): number {
  let len = 0;
  for (let c = 0; c < CASSETTE_TYPES; c++) {
    len += (g >>> (c * 4)) & 0x3;
  }
  return len;
}

export function cassetteDistinctTypes(g: number): number {
  let cnt = 0;
  for (let c = 0; c < CASSETTE_TYPES; c++) {
    if (((g >>> (c * 4)) & 0x3) > 0) cnt++;
  }
  return cnt;
}

export const STARTER_SYN_GENOME = packCassetteGenome([1, 0, 0, 0, 0, 0, 0, 0]);

export interface CassetteKernelConfig {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly initMatterPerTile: number;

  // Phase separation (same defaults as Phase B2)
  readonly bulkB: number;
  readonly kappa: number;
  readonly chi: number;
  readonly mobility: number;
  readonly diffW: number;
  readonly noiseAmp: number;
  readonly diffF: number;
  readonly diffA: number;
  readonly kLight: number;

  // Base chemistry & matter-paying cassette parameters
  readonly kSynBase: number;
  readonly kDegBase: number;
  readonly kGeneCost: number;
  readonly kDegMin: number;
  readonly kSynBonus: number;

  // Reef solid phase R (driven by CALC=1 and BORE=2 cassettes)
  readonly reefEnabled: boolean;
  readonly kCalcifyUnit: number;
  readonly kBoreUnit: number;
  readonly kWeather: number;
  readonly rCap: number;
  readonly reefPhageGateK: number;
  readonly reefInfectGateK: number;
  readonly reefLightShade: number;

  // SHIELD=3, SWITCH=4, REPAIR=5, HARVEST=6, COMPETENCE=7
  readonly shieldGateK: number;
  readonly kShieldSynTax: number;
  readonly switchEnabled: boolean;
  readonly kSenseCost: number;
  readonly senseThresh: number; // integer phage threshold on tile to trigger SWITCH
  readonly pInduceSwitch: number; // per-copy switch prob in [0, 0.25]
  readonly kRepairBonus: number;
  readonly kRepairSynTax: number;
  readonly kHarvestBonus: number;

  // Antigen switching, vertical gene mutation, phage & transduction
  readonly mutMotif: number;
  readonly coreMin: number;
  readonly kInfect: number;
  readonly neutralPhage: boolean;
  readonly phageYield: number;
  readonly diffP: number;
  readonly kDecayP: number;
  readonly mutPhage: number;
  readonly mutGene: number;
  readonly pPackage: number;
  readonly pTransduce: number; // in [0, 0.05]
  readonly compMult: number; // integer in [0, 4]
  readonly maxGenomeLen: number; // integer in [1, 24]
}

export function defaultCassetteKernelConfig(
  overrides: Partial<CassetteKernelConfig> = {},
): CassetteKernelConfig {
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
    kSynBase: 0.90,
    kDegBase: 0.050,
    kGeneCost: 0.0036,
    kDegMin: 0.025,
    kSynBonus: 0.10,
    reefEnabled: true,
    kCalcifyUnit: 0.006,
    kBoreUnit: 0.45,
    kWeather: 0.0003,
    rCap: 768,
    reefPhageGateK: 32,
    reefInfectGateK: 32,
    reefLightShade: 0.20,
    shieldGateK: 96,
    kShieldSynTax: 0.02,
    switchEnabled: true,
    kSenseCost: 0.001,
    senseThresh: 8,
    pInduceSwitch: 0.06,
    kRepairBonus: 0.004,
    kRepairSynTax: 0.14,
    kHarvestBonus: 0.18,
    mutMotif: 0.000008,
    coreMin: 0.18,
    kInfect: 0.42,
    neutralPhage: false,
    phageYield: 0.5,
    diffP: 0.22,
    kDecayP: 0.015,
    mutPhage: 0.000015,
    mutGene: 0.00008,
    pPackage: 0.40,
    pTransduce: 0.0005,
    compMult: 3,
    maxGenomeLen: 12,
    ...overrides,
  };
}

export interface PackedCassetteParams {
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly bulkBQ16: number;
  readonly kappa6Q16: number;
  readonly chiQ16: number;
  readonly mobQ16: number;
  readonly diffWQ16: number;
  readonly noiseQ8: number;
  readonly diffFQ16: number;
  readonly diffAQ16: number;
  readonly kLightQ16: number;
  readonly kSynBaseQ16: number;
  readonly kDegBaseQ16: number;
  readonly mutMotifU32: number;
  readonly coreMinInt: number;
  readonly kInfectQ16: number;
  readonly neutralPhage: number;
  readonly phageYieldQ16: number;
  readonly diffPQ16: number;
  readonly kDecayPQ16: number;
  readonly mutPhageU32: number;
  readonly kGeneCostQ16: number;
  readonly kDegMinQ16: number;
  readonly kSynBonusQ16: number;
  readonly kCalcifyUnitQ16: number;
  readonly kBoreUnitQ16: number;
  readonly kWeatherQ16: number;
  readonly rCap: number;
  readonly reefPhageGateK: number;
  readonly reefInfectGateK: number;
  readonly reefLightShadeQ16: number;
  readonly shieldGateK: number;
  readonly kShieldSynTaxQ16: number;
  readonly kSenseCostQ16: number;
  readonly senseThresh: number;
  readonly pInduceSwitchU32: number;
  readonly switchEnabled: number;
  readonly kRepairBonusQ16: number;
  readonly kRepairSynTaxQ16: number;
  readonly kHarvestBonusQ16: number;
  readonly mutGeneU32: number;
  readonly pPackageU32: number;
  readonly pTransduceU32: number;
  readonly compMult: number;
  readonly maxGenomeLen: number;
  readonly reefEnabled: number;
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

export function packCassetteParams(cfg: CassetteKernelConfig): PackedCassetteParams {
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
  if (nTiles * 27 > 0x3fffffff) {
    throw new Error(`Grid tile count exceeds packed state index bound (27 * W * H <= 1073741823)`);
  }
  if (!Number.isSafeInteger(cfg.initMatterPerTile) || cfg.initMatterPerTile < 0) {
    throw new Error(`Invalid initMatterPerTile: ${cfg.initMatterPerTile}`);
  }
  if (nTiles * cfg.initMatterPerTile > 0x3fffffff) {
    throw new Error(`Total world matter exceeds Int32-safe bound (1073741823)`);
  }
  const intChecks: [string, number, number, number][] = [
    ['rCap', cfg.rCap, 1, 4096],
    ['reefPhageGateK', cfg.reefPhageGateK, 0, 32768],
    ['reefInfectGateK', cfg.reefInfectGateK, 0, 32768],
    ['shieldGateK', cfg.shieldGateK, 0, 32768],
    ['senseThresh', cfg.senseThresh, 1, 65535],
    ['compMult', cfg.compMult, 0, 4],
    ['maxGenomeLen', cfg.maxGenomeLen, 1, CASSETTE_TYPES * CASSETTE_MAX_COPIES],
  ];
  for (const [name, v, lo, hi] of intChecks) {
    if (!Number.isSafeInteger(v) || v < lo || v > hi) {
      throw new Error(`Invalid ${name}: ${v} (expected integer in [${lo}, ${hi}])`);
    }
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
    ['kSynBase', cfg.kSynBase, 0, 5],
    ['kDegBase', cfg.kDegBase, 0, 1],
    ['kGeneCost', cfg.kGeneCost, 0, 0.1],
    ['kDegMin', cfg.kDegMin, 0, 1],
    ['kSynBonus', cfg.kSynBonus, 0, 2],
    ['kCalcifyUnit', cfg.kCalcifyUnit, 0, 0.3],
    ['kBoreUnit', cfg.kBoreUnit, 0, 1.3],
    ['kWeather', cfg.kWeather, 0, 0.1],
    ['reefLightShade', cfg.reefLightShade, 0, 1],
    ['kShieldSynTax', cfg.kShieldSynTax, 0, 2],
    ['kSenseCost', cfg.kSenseCost, 0, 0.1],
    ['pInduceSwitch', cfg.pInduceSwitch, 0, 0.25],
    ['kRepairBonus', cfg.kRepairBonus, 0, 0.2],
    ['kRepairSynTax', cfg.kRepairSynTax, 0, 2],
    ['kHarvestBonus', cfg.kHarvestBonus, 0, 2],
    ['mutMotif', cfg.mutMotif, 0, 1],
    ['coreMin', cfg.coreMin, 0, 2],
    ['kInfect', cfg.kInfect, 0, 10],
    ['phageYield', cfg.phageYield, 0, 1],
    ['diffP', cfg.diffP, 0, 1],
    ['kDecayP', cfg.kDecayP, 0, 1],
    ['mutPhage', cfg.mutPhage, 0, 1],
    ['mutGene', cfg.mutGene, 0, 1],
    ['pPackage', cfg.pPackage, 0, 1],
    ['pTransduce', cfg.pTransduce, 0, 0.05],
  ];
  for (const [name, v, lo, hi] of finiteChecks) {
    if (!Number.isFinite(v) || v < lo || v > hi) {
      throw new Error(`Invalid ${name}: ${v} (expected [${lo}, ${hi}])`);
    }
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
    kSynBaseQ16: q16Unbounded(cfg.kSynBase),
    kDegBaseQ16: q16(cfg.kDegBase),
    mutMotifU32: probU32(cfg.mutMotif),
    coreMinInt: Math.round(cfg.coreMin * KERNEL_SCALE) >>> 0,
    kInfectQ16: q16Unbounded(cfg.kInfect),
    neutralPhage: cfg.neutralPhage ? 1 : 0,
    phageYieldQ16: q16(cfg.phageYield),
    diffPQ16: q16(cfg.diffP),
    kDecayPQ16: q16(cfg.kDecayP),
    mutPhageU32: probU32(cfg.mutPhage),
    kGeneCostQ16: q16(cfg.kGeneCost),
    kDegMinQ16: q16(cfg.kDegMin),
    kSynBonusQ16: q16Unbounded(cfg.kSynBonus),
    kCalcifyUnitQ16: q16(cfg.kCalcifyUnit),
    kBoreUnitQ16: q16Unbounded(cfg.kBoreUnit),
    kWeatherQ16: q16(cfg.kWeather),
    rCap: cfg.rCap >>> 0,
    reefPhageGateK: cfg.reefPhageGateK >>> 0,
    reefInfectGateK: cfg.reefInfectGateK >>> 0,
    reefLightShadeQ16: q16(cfg.reefLightShade),
    shieldGateK: cfg.shieldGateK >>> 0,
    kShieldSynTaxQ16: q16Unbounded(cfg.kShieldSynTax),
    kSenseCostQ16: q16(cfg.kSenseCost),
    senseThresh: cfg.senseThresh >>> 0,
    pInduceSwitchU32: probU32(cfg.pInduceSwitch),
    switchEnabled: cfg.switchEnabled ? 1 : 0,
    kRepairBonusQ16: q16(cfg.kRepairBonus),
    kRepairSynTaxQ16: q16Unbounded(cfg.kRepairSynTax),
    kHarvestBonusQ16: q16Unbounded(cfg.kHarvestBonus),
    mutGeneU32: probU32(cfg.mutGene),
    pPackageU32: probU32(cfg.pPackage),
    pTransduceU32: probU32(cfg.pTransduce),
    compMult: cfg.compMult >>> 0,
    maxGenomeLen: cfg.maxGenomeLen >>> 0,
    reefEnabled: cfg.reefEnabled ? 1 : 0,
  };
}

function isCassetteAllowed(c: number, switchEnabled: number, reefEnabled: number): boolean {
  if (c === 4 && switchEnabled === 0) return false;
  if ((c === 1 || c === 2) && reefEnabled === 0) return false;
  return true;
}

/** Deterministic integer genome mutation matching WGSL `mutateGenome`. */
export function mutateCassetteGenome(
  g: number,
  op: number,
  r1: number,
  r2: number,
  maxLen: number,
  switchEnabled: number,
  reefEnabled: number,
): number {
  const len = cassetteLength(g);
  if (op === 0) {
    // Duplication: add +1 copy to an eligible cassette with copies < 3
    if (len >= maxLen) return g >>> 0;
    let eligCount = 0;
    for (let c = 0; c < CASSETTE_TYPES; c++) {
      if (isCassetteAllowed(c, switchEnabled, reefEnabled) && ((g >>> (c * 4)) & 3) < CASSETTE_MAX_COPIES) {
        eligCount++;
      }
    }
    if (eligCount === 0) return g >>> 0;
    const pick = r1 % eligCount;
    let seen = 0;
    for (let c = 0; c < CASSETTE_TYPES; c++) {
      const cnt = (g >>> (c * 4)) & 3;
      if (isCassetteAllowed(c, switchEnabled, reefEnabled) && cnt < CASSETTE_MAX_COPIES) {
        if (seen === pick) {
          const shift = c * 4;
          return (((g & ~(0xf << shift)) | ((cnt + 1) << shift)) >>> 0);
        }
        seen++;
      }
    }
    return g >>> 0;
  } else if (op === 1) {
    // Deletion: remove 1 copy from a present cassette if len > 1
    if (len <= 1) return g >>> 0;
    let presCount = 0;
    for (let c = 0; c < CASSETTE_TYPES; c++) {
      if (((g >>> (c * 4)) & 3) > 0) presCount++;
    }
    if (presCount === 0) return g >>> 0;
    const pick = r1 % presCount;
    let seen = 0;
    for (let c = 0; c < CASSETTE_TYPES; c++) {
      const cnt = (g >>> (c * 4)) & 3;
      if (cnt > 0) {
        if (seen === pick) {
          const shift = c * 4;
          return (((g & ~(0xf << shift)) | ((cnt - 1) << shift)) >>> 0);
        }
        seen++;
      }
    }
    return g >>> 0;
  } else {
    // Substitution: -1 copy from a present cassette c1, +1 copy to an eligible c2 != c1
    if (len === 0) return g >>> 0;
    let presCount = 0;
    for (let c = 0; c < CASSETTE_TYPES; c++) {
      if (((g >>> (c * 4)) & 3) > 0) presCount++;
    }
    if (presCount === 0) return g >>> 0;
    const pick1 = r1 % presCount;
    let c1 = -1;
    let seen = 0;
    for (let c = 0; c < CASSETTE_TYPES; c++) {
      if (((g >>> (c * 4)) & 3) > 0) {
        if (seen === pick1) { c1 = c; break; }
        seen++;
      }
    }
    if (c1 < 0) return g >>> 0;
    let eligCount = 0;
    for (let c = 0; c < CASSETTE_TYPES; c++) {
      if (c !== c1 && isCassetteAllowed(c, switchEnabled, reefEnabled) && ((g >>> (c * 4)) & 3) < CASSETTE_MAX_COPIES) {
        eligCount++;
      }
    }
    if (eligCount === 0) return g >>> 0;
    const pick2 = r2 % eligCount;
    seen = 0;
    for (let c = 0; c < CASSETTE_TYPES; c++) {
      const cnt2 = (g >>> (c * 4)) & 3;
      if (c !== c1 && isCassetteAllowed(c, switchEnabled, reefEnabled) && cnt2 < CASSETTE_MAX_COPIES) {
        if (seen === pick2) {
          const cnt1 = (g >>> (c1 * 4)) & 3;
          const s1 = c1 * 4;
          const s2 = c * 4;
          let out = ((g & ~(0xf << s1)) | ((cnt1 - 1) << s1)) >>> 0;
          out = ((out & ~(0xf << s2)) | ((cnt2 + 1) << s2)) >>> 0;
          return out >>> 0;
        }
        seen++;
      }
    }
    return g >>> 0;
  }
}

export function insertCassette(
  g: number,
  cassetteIdx: number,
  maxLen: number,
  switchEnabled: number,
  reefEnabled: number,
): number {
  if (cassetteIdx < 0 || cassetteIdx >= CASSETTE_TYPES) return g >>> 0;
  if (!isCassetteAllowed(cassetteIdx, switchEnabled, reefEnabled)) return g >>> 0;
  if (cassetteLength(g) >= maxLen) return g >>> 0;
  const shift = cassetteIdx * 4;
  const cnt = (g >>> shift) & 3;
  if (cnt >= CASSETTE_MAX_COPIES) return g >>> 0;
  return (((g & ~(0xf << shift)) | ((cnt + 1) << shift)) >>> 0);
}

export function observeCassetteTotalMatter(
  A: Uint32Array,
  F: Uint32Array,
  W: Uint32Array,
  P: Uint32Array,
  R: Uint32Array,
): bigint {
  let total = 0n;
  for (let i = 0; i < A.length; i++) total += BigInt(A[i] + F[i] + R[i]);
  for (let i = 0; i < W.length; i++) total += BigInt(W[i] + P[i]);
  return total;
}

export function observeCassetteDigest(
  A: Uint32Array,
  F: Uint32Array,
  W: Uint32Array,
  P: Uint32Array,
  R: Uint32Array,
  G: Uint32Array,
  PT: Uint32Array,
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
  mix(R);
  mix(G);
  mix(PT);
  return h >>> 0;
}

export interface CassetteObservation {
  readonly totalLivingW: number;
  readonly totalPhageP: number;
  readonly reefMassTotal: number;
  readonly reefMassFraction: number;
  readonly meanGenomeLength: number;
  readonly maxGenomeLength: number;
  readonly meanDistinctCassettes: number;
  readonly meanCassetteCopies: readonly number[];
  readonly activeGenotypeCount: number;
  readonly activePhenotypeCount: number;
  readonly genotypeHillD1: number;
  readonly transductionCargoFraction: number;
  readonly activeGenotypes: ReadonlySet<number>;
}

export function observeCassettes(
  A: Uint32Array,
  F: Uint32Array,
  W: Uint32Array,
  P: Uint32Array,
  R: Uint32Array,
  G: Uint32Array,
  PT: Uint32Array,
): CassetteObservation {
  const nTiles = A.length;
  let totalMatter = 0;
  let reefMassTotal = 0;
  for (let i = 0; i < nTiles; i++) {
    totalMatter += A[i] + F[i] + R[i];
    reefMassTotal += R[i];
  }

  let totalLivingW = 0;
  let totalPhageP = 0;
  let cargoP = 0;
  let lenWeighted = 0;
  let distinctWeighted = 0;
  let maxGenomeLength = 0;
  const copyWeighted = new Float64Array(CASSETTE_TYPES);
  const genoMass = new Map<number, number>();
  const phenoMass = new Map<number, number>();

  for (let idx = 0; idx < W.length; idx++) {
    const wm = W[idx];
    const pm = P[idx];
    totalMatter += wm + pm;
    if (pm > 0) {
      totalPhageP += pm;
      if (PT[idx] > 0) cargoP += pm;
    }
    if (wm > 0) {
      totalLivingW += wm;
      const g = G[idx];
      if (g !== 0) {
        let len = 0;
        let dist = 0;
        for (let c = 0; c < CASSETTE_TYPES; c++) {
          const nc = (g >>> (c * 4)) & 3;
          if (nc > 0) {
            len += nc;
            dist++;
            copyWeighted[c] += nc * wm;
          }
        }
        if (len > maxGenomeLength) maxGenomeLength = len;
        lenWeighted += len * wm;
        distinctWeighted += dist * wm;
        genoMass.set(g, (genoMass.get(g) ?? 0) + wm);
        const s = idx % CASSETTE_SLOTS;
        const pKey = g * 8 + s;
        phenoMass.set(pKey, (phenoMass.get(pKey) ?? 0) + wm);
      }
    }
  }

  const activeGenotypes = new Set<number>();
  let H = 0;
  let activeGenoMass = 0;
  for (const [g, m] of genoMass.entries()) {
    if (m >= 256) {
      activeGenotypes.add(g);
      activeGenoMass += m;
    }
  }
  if (activeGenoMass > 0) {
    for (const g of activeGenotypes) {
      const prob = genoMass.get(g)! / activeGenoMass;
      H -= prob * Math.log(prob);
    }
  }

  let activePhenotypeCount = 0;
  for (const m of phenoMass.values()) {
    if (m >= 256) activePhenotypeCount++;
  }

  const meanCassetteCopies = Array.from(copyWeighted, (v) => (totalLivingW > 0 ? v / totalLivingW : 0));

  return {
    totalLivingW,
    totalPhageP,
    reefMassTotal,
    reefMassFraction: totalMatter > 0 ? reefMassTotal / totalMatter : 0,
    meanGenomeLength: totalLivingW > 0 ? lenWeighted / totalLivingW : 0,
    maxGenomeLength,
    meanDistinctCassettes: totalLivingW > 0 ? distinctWeighted / totalLivingW : 0,
    meanCassetteCopies,
    activeGenotypeCount: activeGenotypes.size,
    activePhenotypeCount,
    genotypeHillD1: activeGenoMass > 0 ? Math.exp(H) : 0,
    transductionCargoFraction: totalPhageP > 0 ? cargoP / totalPhageP : 0,
    activeGenotypes,
  };
}

/** Bit-exact CPU reference for Stage 3 matching `cassette-shaders.ts`. */
export class CassetteKernelRef {
  readonly cfg: CassetteKernelConfig;
  readonly p: PackedCassetteParams;
  readonly nTiles: number;
  stepCount = 0;

  A: Uint32Array;
  F: Uint32Array;
  W: Uint32Array;
  P: Uint32Array;
  R: Uint32Array;
  G: Uint32Array;
  PT: Uint32Array;

  private A2: Uint32Array;
  private F2: Uint32Array;
  private W2: Uint32Array;
  private P2: Uint32Array;
  private R2: Uint32Array;
  private G2: Uint32Array;
  private PT2: Uint32Array;
  private readonly mu: Int32Array;
  private readonly jE: Int32Array;
  private readonly jS: Int32Array;

  readonly initTotalMatter: bigint;

  constructor(cfg: CassetteKernelConfig) {
    this.cfg = cfg;
    this.p = packCassetteParams(cfg);
    this.nTiles = cfg.width * cfg.height;
    this.A = new Uint32Array(this.nTiles);
    this.F = new Uint32Array(this.nTiles);
    this.W = new Uint32Array(this.nTiles * CASSETTE_SLOTS);
    this.P = new Uint32Array(this.nTiles * CASSETTE_SLOTS);
    this.R = new Uint32Array(this.nTiles);
    this.G = new Uint32Array(this.nTiles * CASSETTE_SLOTS);
    this.PT = new Uint32Array(this.nTiles * CASSETTE_SLOTS);

    this.A2 = new Uint32Array(this.nTiles);
    this.F2 = new Uint32Array(this.nTiles);
    this.W2 = new Uint32Array(this.nTiles * CASSETTE_SLOTS);
    this.P2 = new Uint32Array(this.nTiles * CASSETTE_SLOTS);
    this.R2 = new Uint32Array(this.nTiles);
    this.G2 = new Uint32Array(this.nTiles * CASSETTE_SLOTS);
    this.PT2 = new Uint32Array(this.nTiles * CASSETTE_SLOTS);

    this.mu = new Int32Array(this.nTiles * CASSETTE_SLOTS);
    this.jE = new Int32Array(this.nTiles * CASSETTE_SLOTS);
    this.jS = new Int32Array(this.nTiles * CASSETTE_SLOTS);

    const initF = cfg.initMatterPerTile >>> 1;
    const initA = cfg.initMatterPerTile - initF;
    this.F.fill(initF);
    this.A.fill(initA);
    this.initTotalMatter = observeCassetteTotalMatter(this.A, this.F, this.W, this.P, this.R);
  }

  private takeSoluble(startOff: number, needed: number): void {
    let totalSoluble = 0;
    for (let i = 0; i < this.nTiles; i++) totalSoluble += this.A[i] + this.F[i];
    if (totalSoluble < needed) {
      throw new Error(`Not enough soluble matter (need ${needed}, have ${totalSoluble})`);
    }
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
  }

  seedDroplet(
    cx: number,
    cy: number,
    radius: number,
    antigen = 0,
    density = 0.85,
    genome = STARTER_SYN_GENOME,
  ): void {
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy)) throw new Error(`Invalid coords`);
    if (!Number.isFinite(radius) || radius < 0) throw new Error(`Invalid radius`);
    if (!Number.isSafeInteger(antigen) || antigen < 0 || antigen >= CASSETTE_SLOTS) throw new Error(`Invalid antigen`);
    if (!Number.isFinite(density) || density < 0) throw new Error(`Invalid density`);
    if (!Number.isSafeInteger(genome) || genome <= 0 || genome > 0xffffffff) {
      throw new Error(`Invalid genome: ${genome} (expected canonical 32-bit packed cassette genome)`);
    }
    if ((genome & 0xcccccccc) !== 0) {
      throw new Error(`Non-canonical packed genome: 0x${genome.toString(16)} (upper 2 bits of each nibble must be 0)`);
    }
    const gLen = cassetteLength(genome);
    if (gLen < 1 || gLen > this.cfg.maxGenomeLen) {
      throw new Error(`Invalid genome length ${gLen} (expected 1..${this.cfg.maxGenomeLen})`);
    }
    if (!this.cfg.switchEnabled && ((genome >>> 16) & 3) > 0) {
      throw new Error(`Cannot seed SWITCH cassette when switchEnabled=false`);
    }
    if (!this.cfg.reefEnabled && ((((genome >>> 4) & 3) > 0) || (((genome >>> 8) & 3) > 0))) {
      throw new Error(`Cannot seed CALC or BORE cassette when reefEnabled=false`);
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
    const startOff = ncy * W + ncx;
    this.takeSoluble(startOff, needed);
    for (const i of targets) {
      const idx = i * CASSETTE_SLOTS + antigen;
      this.W[idx] = (this.W[idx] + target) >>> 0;
      if (this.W[idx] > 0) this.G[idx] = genome >>> 0;
    }
  }

  seedPhage(cx: number, cy: number, antigen: number, amount = 20, cargo = 0): void {
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy)) throw new Error(`Invalid coords`);
    if (!Number.isSafeInteger(antigen) || antigen < 0 || antigen >= CASSETTE_SLOTS) throw new Error(`Invalid antigen`);
    if (!Number.isFinite(amount) || amount < 0) throw new Error(`Invalid amount`);
    if (!Number.isSafeInteger(cargo) || cargo < 0 || cargo > CASSETTE_TYPES) throw new Error(`Invalid cargo`);
    if (!this.cfg.switchEnabled && cargo === 5) {
      throw new Error(`Cannot seed SWITCH phage cargo when switchEnabled=false`);
    }
    if (!this.cfg.reefEnabled && (cargo === 2 || cargo === 3)) {
      throw new Error(`Cannot seed CALC or BORE phage cargo when reefEnabled=false`);
    }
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
    const idx = i * CASSETTE_SLOTS + antigen;
    this.P[idx] = (this.P[idx] + want) >>> 0;
    if (cargo > 0 && this.P[idx] > 0) this.PT[idx] = cargo >>> 0;
  }

  seedReef(cx: number, cy: number, radius: number, density = 0.5): void {
    if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cy)) throw new Error(`Invalid coords`);
    if (!Number.isFinite(radius) || radius < 0) throw new Error(`Invalid radius`);
    if (!Number.isFinite(density) || density < 0) throw new Error(`Invalid density`);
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
    const startOff = ncy * W + ncx;
    this.takeSoluble(startOff, needed);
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

    // Pass 1: Local conserved chemistry + cassette-modulated rates + reef + phage + packaging
    const synDem = new Uint32Array(CASSETTE_SLOTS);
    for (let i = 0; i < N; i++) {
      const base = i * CASSETTE_SLOTS;
      let a = this.A[i];
      let f = this.F[i];
      let r = this.R[i];

      let wSum = 0;
      for (let s = 0; s < CASSETTE_SLOTS; s++) wSum = (wSum + this.W[base + s]) >>> 0;
      let rShade = 0;
      if (p.reefEnabled !== 0 && p.reefLightShadeQ16 > 0 && r > 0) {
        rShade = (Math.imul(r > 4096 ? 4096 : r, p.reefLightShadeQ16) >>> 16) >>> 0;
      }
      const occ = (wSum + rShade) >>> 0;
      const solvQ10 = occ < KERNEL_SCALE ? KERNEL_SCALE - occ : 0;

      // 1a. Light: A -> F
      if (a > 0 && p.kLightQ16 > 0 && solvQ10 > 0) {
        const lightRateQ16 = Math.imul(p.kLightQ16, solvQ10) >>> 10;
        let dAF = mulStochQ16(a, lightRateQ16, kernelHash32(seed, step, i, 10));
        if (dAF > a) dAF = a;
        a -= dAF;
        f += dAF;
      }

      // 1b. Per-slot hydrolysis & synthesis driven by modular genome G[base + s]
      const f0 = f;
      let demSum = 0;
      for (let s = 0; s < CASSETTE_SLOTS; s++) {
        synDem[s] = 0;
        let wm = this.W[base + s];
        if (wm === 0) {
          this.G[base + s] = 0;
          continue;
        }
        const g = this.G[base + s];
        const n0 = g & 3;
        const n3 = (g >>> 12) & 3;
        const n4 = (g >>> 16) & 3;
        const n5 = (g >>> 20) & 3;
        const n6 = (g >>> 24) & 3;
        const len = cassetteLength(g);

        const degRaw = (p.kDegBaseQ16 + Math.imul(len, p.kGeneCostQ16) + Math.imul(n4, p.kSenseCostQ16)) >>> 0;
        const repSub = Math.imul(n5, p.kRepairBonusQ16) >>> 0;
        let kDegEff = degRaw > repSub ? (degRaw - repSub) >>> 0 : 0;
        if (kDegEff < p.kDegMinQ16) kDegEff = p.kDegMinQ16;
        if (kDegEff > 65536) kDegEff = 65536;

        let dWA = mulStochQ16(wm, kDegEff, kernelHash32(seed, step, i, 20 + s));
        if (dWA > wm) dWA = wm;
        wm -= dWA;
        a += dWA;
        this.W[base + s] = wm;

        if (f0 > 0) {
          const wm0 = (wm + dWA) >>> 0;
          const c = wm0 > 1536 ? 1536 : wm0;
          const c2Q10 = Math.imul(c, c) >>> 10;
          let synRaw = (p.kSynBaseQ16 + Math.imul(n0, p.kSynBonusQ16)) >>> 0;
          if (f0 < 256 && n6 > 0) {
            synRaw = (synRaw + Math.imul(n6, p.kHarvestBonusQ16)) >>> 0;
          }
          const synTax = (Math.imul(n3, p.kShieldSynTaxQ16) + Math.imul(n5, p.kRepairSynTaxQ16)) >>> 0;
          let kSynEff = synRaw > synTax ? (synRaw - synTax) >>> 0 : 0;
          if (kSynEff > 655360) kSynEff = 655360;
          const rateQ16 = Math.imul(kSynEff, c2Q10) >>> 10;
          const clampedRate = rateQ16 > 65536 ? 65536 : rateQ16;
          const f0Clamped = f0 > 0xffff ? 0xffff : f0;
          const demQ8 = (Math.imul(f0Clamped, clampedRate) >>> 8) >>> 0;
          synDem[s] = demQ8;
          demSum = (demSum + demQ8) >>> 0;
        }
      }

      if (demSum > 0 && f0 > 0) {
        const f0Q8 = ((f0 > 0xffff ? 0xffff : f0) << 8) >>> 0;
        let fLeft = f0;
        const m0 = kernelHash32(seed, step, i, 35) % CASSETTE_SLOTS;
        for (let off = 0; off < CASSETTE_SLOTS && fLeft > 0; off++) {
          const s = (m0 + off) % CASSETTE_SLOTS;
          const dem = synDem[s];
          if (dem === 0) continue;
          let effQ8 = dem;
          if (demSum > f0Q8) {
            const num = f0Q8 >>> 8;
            const den = Math.max(1, demSum >>> 8);
            const scaleQ16 = Math.floor(((num << 16) >>> 0) / den) >>> 0;
            effQ8 = mulStochQ16(dem, scaleQ16 > 65536 ? 65536 : scaleQ16, 0);
          }
          const rnd = kernelHash32(seed, step, i, 40 + s) & 0xff;
          let dFW = ((effQ8 + rnd) >>> 8) >>> 0;
          if (dFW > fLeft) dFW = fLeft;
          fLeft -= dFW;
          f -= dFW;
          this.W[base + s] = (this.W[base + s] + dFW) >>> 0;
        }
      }
      for (let s = 0; s < CASSETTE_SLOTS; s++) {
        if (this.W[base + s] === 0) this.G[base + s] = 0;
      }

      // 1b2-1b4. Reef reactions (CALC=1, BORE=2, abiotic weathering)
      if (p.reefEnabled !== 0) {
        const mStart = kernelHash32(seed, step, i, 505) % CASSETTE_SLOTS;
        for (let off = 0; off < CASSETTE_SLOTS && r < p.rCap; off++) {
          const s = (mStart + off) % CASSETTE_SLOTS;
          const wm = this.W[base + s];
          if (wm === 0) continue;
          const n1 = (this.G[base + s] >>> 4) & 3;
          if (n1 === 0) continue;
          let kCalc = Math.imul(n1, p.kCalcifyUnitQ16) >>> 0;
          if (kCalc > 65536) kCalc = 65536;
          let dWR = mulStochQ16(wm, kCalc, kernelHash32(seed, step, i, 500 + s));
          const headroom = (p.rCap - r) >>> 0;
          if (dWR > wm) dWR = wm;
          if (dWR > headroom) dWR = headroom;
          if (dWR > 0) {
            const wNext = (wm - dWR) >>> 0;
            this.W[base + s] = wNext;
            if (wNext === 0) this.G[base + s] = 0;
            r = (r + dWR) >>> 0;
          }
        }

        if (r > 0) {
          let boreRateQ16 = 0;
          for (let s = 0; s < CASSETTE_SLOTS; s++) {
            const wm = this.W[base + s];
            if (wm === 0) continue;
            const n2 = (this.G[base + s] >>> 8) & 3;
            if (n2 === 0) continue;
            let kB = Math.imul(n2, p.kBoreUnitQ16) >>> 0;
            if (kB > 262144) kB = 262144;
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

      // 1c. Phage infection + SHIELD / Reef attenuation + Host cassette packaging into PT
      if (p.kInfectQ16 > 0) {
        const infectSlot = (s: number, pDensity: number, targetP: number) => {
          const wm = this.W[base + s];
          if (wm === 0 || pDensity === 0) return;
          const pCap = pDensity > 4096 ? 4096 : pDensity;
          let rateQ16 = Math.imul(p.kInfectQ16, pCap) >>> 10;
          if (rateQ16 > 62259) rateQ16 = 62259;
          if (p.reefEnabled !== 0 && p.reefInfectGateK > 0 && r > 0) {
            const rCapInf = r > 0xffffff ? 0xffffff : r;
            rateQ16 = Math.floor((Math.imul(rateQ16, p.reefInfectGateK) >>> 0) / ((p.reefInfectGateK + rCapInf) >>> 0)) >>> 0;
          }
          const g = this.G[base + s];
          const n3 = (g >>> 12) & 3;
          if (n3 > 0 && p.shieldGateK > 0) {
            rateQ16 = Math.floor((Math.imul(rateQ16, p.shieldGateK) >>> 0) / ((p.shieldGateK + (n3 << 8)) >>> 0)) >>> 0;
          }
          let d = mulStochQ16(wm, rateQ16, kernelHash32(seed, step, i, 400 + s));
          if (d > wm) d = wm;
          if (d > 0) {
            let dP = mulStochQ16(d, p.phageYieldQ16, kernelHash32(seed, step, i, 410 + s));
            if (dP > d) dP = d;
            const dA = d - dP;
            const wNext = (wm - d) >>> 0;
            this.W[base + s] = wNext;
            this.P[base + targetP] = (this.P[base + targetP] + dP) >>> 0;
            a = (a + dA) >>> 0;
            if (dP > 0 && p.pPackageU32 > 0 && g !== 0 && kernelHash32(seed, step, i, 540 + s) < p.pPackageU32) {
              let pres = 0;
              for (let c = 0; c < CASSETTE_TYPES; c++) {
                if (((g >>> (c * 4)) & 3) > 0) pres++;
              }
              if (pres > 0) {
                const pick = kernelHash32(seed, step, i, 550 + s) % pres;
                let seen = 0;
                for (let c = 0; c < CASSETTE_TYPES; c++) {
                  if (((g >>> (c * 4)) & 3) > 0) {
                    if (seen === pick) {
                      this.PT[base + targetP] = (c + 1) >>> 0;
                      break;
                    }
                    seen++;
                  }
                }
              }
            }
            if (wNext === 0) this.G[base + s] = 0;
          }
        };

        if (p.neutralPhage !== 0) {
          let pTot = 0;
          for (let s = 0; s < CASSETTE_SLOTS; s++) pTot = (pTot + this.P[base + s]) >>> 0;
          if (pTot > 0) {
            for (let s = 0; s < CASSETTE_SLOTS; s++) infectSlot(s, pTot, 0);
          }
        } else {
          for (let s = 0; s < CASSETTE_SLOTS; s++) infectSlot(s, this.P[base + s], s);
        }
      }

      // 1d. Phage decay: P_s -> A
      if (p.kDecayPQ16 > 0) {
        for (let s = 0; s < CASSETTE_SLOTS; s++) {
          const pm = this.P[base + s];
          if (pm === 0) {
            this.PT[base + s] = 0;
            continue;
          }
          let dec = mulStochQ16(pm, p.kDecayPQ16, kernelHash32(seed, step, i, 420 + s));
          if (dec > pm) dec = pm;
          if (dec > 0) {
            const pNext = (pm - dec) >>> 0;
            this.P[base + s] = pNext;
            if (pNext === 0) this.PT[base + s] = 0;
            a = (a + dec) >>> 0;
          }
        }
      }

      // 1e. Prophage emergence: 5-unit W_dom -> P_target
      if (p.mutPhageU32 > 0 && kernelHash32(seed, step, i, 430) < p.mutPhageU32) {
        let domM = -1;
        let domW = 0;
        for (let s = 0; s < CASSETTE_SLOTS; s++) {
          const wm = this.W[base + s];
          if (wm > domW) { domW = wm; domM = s; }
        }
        if (domM >= 0 && domW >= 10) {
          const targetM = p.neutralPhage !== 0 ? 0 : kernelHash32(seed, step, i, 431) % CASSETTE_SLOTS;
          const q = domW < 5 ? domW : 5;
          this.W[base + domM] = (domW - q) >>> 0;
          this.P[base + targetM] = (this.P[base + targetM] + q) >>> 0;
        }
      }

      this.A[i] = a;
      this.F[i] = f;
      this.R[i] = r;
    }

    // Pass 2: Chemical potential mu[tile * 6 + s]
    for (let y = 0; y < H; y++) {
      const yU = (y > 0 ? y - 1 : H - 1) * W;
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xL = x > 0 ? x - 1 : W - 1;
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const base = i * CASSETTE_SLOTS;

        let wTot = 0;
        for (let s = 0; s < CASSETTE_SLOTS; s++) wTot = (wTot + this.W[base + s]) >>> 0;

        for (let s = 0; s < CASSETTE_SLOTS; s++) {
          const wm = this.W[base + s];
          const c = wm > 2048 ? 2048 : wm;
          const otherRaw = (wTot - wm) >>> 0;
          const cOther = otherRaw > 4096 ? 4096 : otherRaw;

          const capW = (v: number) => (v > 4096 ? 4096 : v);
          const wmCap = capW(wm);
          const card =
            capW(this.W[(y0 + xR) * CASSETTE_SLOTS + s]) +
            capW(this.W[(y0 + xL) * CASSETTE_SLOTS + s]) +
            capW(this.W[(yD + x) * CASSETTE_SLOTS + s]) +
            capW(this.W[(yU + x) * CASSETTE_SLOTS + s]);
          const diag =
            capW(this.W[(yU + xL) * CASSETTE_SLOTS + s]) +
            capW(this.W[(yU + xR) * CASSETTE_SLOTS + s]) +
            capW(this.W[(yD + xL) * CASSETTE_SLOTS + s]) +
            capW(this.W[(yD + xR) * CASSETTE_SLOTS + s]);
          const lap9Raw = (4 * card + diag - 20 * wmCap) | 0;
          const lapClamped = lap9Raw > 65536 ? 65536 : lap9Raw < -65536 ? -65536 : lap9Raw;
          const lapTerm = Math.imul(p.kappa6Q16, lapClamped) >> 16;

          const t1 = Math.imul(c, 1024 - c) >> 10;
          const t2 = Math.imul(t1, 1024 - 2 * c) >> 10;
          const pack = c > 1024 ? 2 * (c - 1024) : 0;
          const bulkTerm = Math.imul(p.bulkBQ16, t2 + pack) >> 16;
          const chiTerm = Math.imul(p.chiQ16, cOther) >> 16;

          this.mu[base + s] = (bulkTerm + chiTerm - lapTerm) | 0;
        }
      }
    }

    // Pass 3: Conservative overflow-safe Cahn-Hilliard edge fluxes jE, jS
    for (let y = 0; y < H; y++) {
      const y0 = y * W;
      const yD = (y + 1 < H ? y + 1 : 0) * W;
      for (let x = 0; x < W; x++) {
        const xR = x + 1 < W ? x + 1 : 0;
        const i = y0 + x;
        const iE = y0 + xR;
        const iS = yD + x;
        const base = i * CASSETTE_SLOTS;
        const baseE = iE * CASSETTE_SLOTS;
        const baseS = iS * CASSETTE_SLOTS;

        for (let s = 0; s < CASSETTE_SLOTS; s++) {
          const wi = this.W[base + s];
          const mui = this.mu[base + s];

          const edgeFlux = (wNb: number, muNb: number, ch: number): number => {
            const r = kernelHash32(seed, step, i, ch);
            const nSigned = ((r >>> 16) - 32768) | 0;
            const noiseQ16 = p.noiseQ8 > 0 ? Math.imul(nSigned, p.noiseQ8) >> 8 : 0;
            let dMu = (mui - muNb) | 0;
            if (dMu > 65535) dMu = 65535;
            else if (dMu < -65535) dMu = -65535;
            const dW = (wi - wNb) | 0;
            const dWHi = dW >> 16;
            const dWLo = dW & 0xffff;
            const diffHi = Math.imul(p.diffWQ16, dWHi) | 0;
            const diffLo = Math.imul(p.diffWQ16, dWLo) | 0;
            const rawQ16 = (Math.imul(p.mobQ16, dMu) + diffLo + noiseQ16 + (r & 0xffff)) | 0;
            let j = (diffHi + (rawQ16 >> 16)) | 0;
            const maxOutI = (wi >>> 2) | 0;
            const maxOutNb = (wNb >>> 2) | 0;
            if (j > maxOutI) j = maxOutI;
            if (j < -maxOutNb) j = -maxOutNb;
            return j;
          };

          this.jE[base + s] = edgeFlux(this.W[baseE + s], this.mu[baseE + s], 100 + s * 2);
          this.jS[base + s] = edgeFlux(this.W[baseS + s], this.mu[baseS + s], 101 + s * 2);
        }
      }
    }

    // Pass 4: Conservative flux divergence + pull diffusion + deterministic majority-donor G/PT inheritance
    const effDiffP = (tile: number): number => {
      if (p.reefEnabled === 0 || p.reefPhageGateK === 0) return p.diffPQ16;
      const rVal = this.R[tile];
      const rCapGate = rVal > 0xffffff ? 0xffffff : rVal;
      const num = Math.imul(p.diffPQ16, p.reefPhageGateK) >>> 0;
      const den = (p.reefPhageGateK + rCapGate) >>> 0;
      return Math.floor(num / den) >>> 0;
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
        const base = i * CASSETTE_SLOTS;

        for (let s = 0; s < CASSETTE_SLOTS; s++) {
          const w0 = this.W[base + s];
          const jFromW = this.jE[iW * CASSETTE_SLOTS + s];
          const jToE = this.jE[base + s];
          const jFromN = this.jS[iN * CASSETTE_SLOTS + s];
          const jToS = this.jS[base + s];
          const wNew = ((w0 | 0) + jFromW - jToE + jFromN - jToS) >>> 0;
          this.W2[base + s] = wNew;

          if (wNew === 0) {
            this.G2[base + s] = 0;
          } else {
            const outE = jToE > 0 ? jToE : 0;
            const outS = jToS > 0 ? jToS : 0;
            const outW = jFromW < 0 ? -jFromW : 0;
            const outN = jFromN < 0 ? -jFromN : 0;
            const wSelf = (w0 - outE - outS - outW - outN) >>> 0;
            const inW = jFromW > 0 ? jFromW : 0;
            const inE = jToE < 0 ? -jToE : 0;
            const inN = jFromN > 0 ? jFromN : 0;
            const inS = jToS < 0 ? -jToS : 0;

            let bestMass = wSelf;
            let bestG = this.G[base + s];
            if (inW > bestMass) { bestMass = inW; bestG = this.G[iW * CASSETTE_SLOTS + s]; }
            if (inE > bestMass) { bestMass = inE; bestG = this.G[iE * CASSETTE_SLOTS + s]; }
            if (inN > bestMass) { bestMass = inN; bestG = this.G[iN * CASSETTE_SLOTS + s]; }
            if (inS > bestMass) { bestMass = inS; bestG = this.G[iS * CASSETTE_SLOTS + s]; }
            this.G2[base + s] = bestG;
          }
        }

        this.R2[i] = this.R[i];

        // F diffusion
        {
          const f0 = this.F[i];
          const outF = diffOut(f0, p.diffFQ16, kernelHash32(seed, step, i, 200));
          const inW = diffSend(this.F[iW], p.diffFQ16, kernelHash32(seed, step, iW, 200), 0);
          const inE = diffSend(this.F[iE], p.diffFQ16, kernelHash32(seed, step, iE, 200), 1);
          const inN = diffSend(this.F[iN], p.diffFQ16, kernelHash32(seed, step, iN, 200), 2);
          const inS = diffSend(this.F[iS], p.diffFQ16, kernelHash32(seed, step, iS, 200), 3);
          this.F2[i] = (f0 - outF + inW + inE + inN + inS) >>> 0;
        }

        // A diffusion
        {
          const a0 = this.A[i];
          const outA = diffOut(a0, p.diffAQ16, kernelHash32(seed, step, i, 201));
          const inW = diffSend(this.A[iW], p.diffAQ16, kernelHash32(seed, step, iW, 201), 0);
          const inE = diffSend(this.A[iE], p.diffAQ16, kernelHash32(seed, step, iE, 201), 1);
          const inN = diffSend(this.A[iN], p.diffAQ16, kernelHash32(seed, step, iN, 201), 2);
          const inS = diffSend(this.A[iS], p.diffAQ16, kernelHash32(seed, step, iS, 201), 3);
          this.A2[i] = (a0 - outA + inW + inE + inN + inS) >>> 0;
        }

        // P diffusion + majority-donor PT cargo inheritance
        const rPI = effDiffP(i);
        const rPW = effDiffP(iW);
        const rPE = effDiffP(iE);
        const rPN = effDiffP(iN);
        const rPS = effDiffP(iS);
        for (let s = 0; s < CASSETTE_SLOTS; s++) {
          const ch = 440 + s;
          const p0 = this.P[base + s];
          const outP = diffOut(p0, rPI, kernelHash32(seed, step, i, ch));
          const inW = diffSend(this.P[iW * CASSETTE_SLOTS + s], rPW, kernelHash32(seed, step, iW, ch), 0);
          const inE = diffSend(this.P[iE * CASSETTE_SLOTS + s], rPE, kernelHash32(seed, step, iE, ch), 1);
          const inN = diffSend(this.P[iN * CASSETTE_SLOTS + s], rPN, kernelHash32(seed, step, iN, ch), 2);
          const inS = diffSend(this.P[iS * CASSETTE_SLOTS + s], rPS, kernelHash32(seed, step, iS, ch), 3);
          const pSelf = (p0 - outP) >>> 0;
          const pNew = (pSelf + inW + inE + inN + inS) >>> 0;
          this.P2[base + s] = pNew;
          if (pNew === 0) {
            this.PT2[base + s] = 0;
          } else {
            let bestP = pSelf;
            let bestPT = this.PT[base + s];
            if (inW > bestP) { bestP = inW; bestPT = this.PT[iW * CASSETTE_SLOTS + s]; }
            if (inE > bestP) { bestP = inE; bestPT = this.PT[iE * CASSETTE_SLOTS + s]; }
            if (inN > bestP) { bestP = inN; bestPT = this.PT[iN * CASSETTE_SLOTS + s]; }
            if (inS > bestP) { bestP = inS; bestPT = this.PT[iS * CASSETTE_SLOTS + s]; }
            this.PT2[base + s] = bestPT;
          }
        }
      }
    }

    // Pass 5: Copy state2 -> state & apply order-invariant antigen switch, inducible SWITCH, vertical gene mutation, & phage transduction
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const j = y * W + x;
        const jb = j * CASSETTE_SLOTS;

        this.A[j] = this.A2[j];
        this.F[j] = this.F2[j];
        this.R[j] = this.R2[j];
        for (let s = 0; s < CASSETTE_SLOTS; s++) {
          this.W[jb + s] = this.W2[jb + s];
          this.P[jb + s] = this.P2[jb + s];
          this.G[jb + s] = this.G2[jb + s];
          this.PT[jb + s] = this.PT2[jb + s];
        }

        // 5a. Antigen switching (random mutMotif OR inducible SWITCH cassette)
        if (p.mutMotifU32 > 0 || (p.switchEnabled !== 0 && p.pInduceSwitchU32 > 0)) {
          let bestPrio = 0;
          let bestIdx = -1;
          let bestDomM = 0;
          let bestNewM = 0;

          for (let dy = -3; dy <= 3; dy++) {
            const cy = (((y + dy) % H) + H) % H;
            const row = cy * W;
            for (let dx = -3; dx <= 3; dx++) {
              if (dx * dx + dy * dy > 9) continue;
              const cx = (((x + dx) % W) + W) % W;
              const cIdx = row + cx;
              const cb = cIdx * CASSETTE_SLOTS;

              let domM = -1;
              let domW = 0;
              for (let s = 0; s < CASSETTE_SLOTS; s++) {
                const wm = this.W2[cb + s];
                if (wm > domW) { domW = wm; domM = s; }
              }
              if (domM < 0 || domW < p.coreMinInt) continue;

              const randHit = p.mutMotifU32 > 0 && kernelHash32(seed, step, cIdx, 310) < p.mutMotifU32;
              let indHit = false;
              if (!randHit && p.switchEnabled !== 0 && p.pInduceSwitchU32 > 0) {
                const n4 = (this.G2[cb + domM] >>> 16) & 3;
                if (n4 > 0 && this.P2[cb + domM] >= p.senseThresh) {
                  const indProb = Math.imul(n4, p.pInduceSwitchU32) >>> 0;
                  if (kernelHash32(seed, step, cIdx, 315) < indProb) indHit = true;
                }
              }
              if (!randHit && !indHit) continue;

              const prio = kernelHash32(seed, step, cIdx, 312);
              if (bestIdx < 0 || prio > bestPrio || (prio === bestPrio && cIdx > bestIdx)) {
                bestPrio = prio;
                bestIdx = cIdx;
                bestDomM = domM;
                bestNewM = (domM + 1 + (kernelHash32(seed, step, cIdx, 311) % (CASSETTE_SLOTS - 1))) % CASSETTE_SLOTS;
              }
            }
          }

          if (bestIdx >= 0) {
            const wm = this.W[jb + bestDomM];
            if (wm > 0) {
              const wDst = this.W[jb + bestNewM];
              const gSrc = this.G[jb + bestDomM];
              this.W[jb + bestDomM] = 0;
              this.G[jb + bestDomM] = 0;
              this.W[jb + bestNewM] = (wDst + wm) >>> 0;
              if (wm > wDst || this.G[jb + bestNewM] === 0) {
                this.G[jb + bestNewM] = gSrc;
              }
            }
          }
        }

        // 5b. Vertical cassette mutation (r = 3 coherent patch)
        if (p.mutGeneU32 > 0) {
          let bestPrio = 0;
          let bestIdx = -1;
          let bestDomM = 0;
          let bestOp = 0;
          let bestR1 = 0;
          let bestR2 = 0;

          for (let dy = -3; dy <= 3; dy++) {
            const cy = (((y + dy) % H) + H) % H;
            const row = cy * W;
            for (let dx = -3; dx <= 3; dx++) {
              if (dx * dx + dy * dy > 9) continue;
              const cx = (((x + dx) % W) + W) % W;
              const cIdx = row + cx;
              if (kernelHash32(seed, step, cIdx, 610) >= p.mutGeneU32) continue;

              const cb = cIdx * CASSETTE_SLOTS;
              let domM = -1;
              let domW = 0;
              for (let s = 0; s < CASSETTE_SLOTS; s++) {
                const wm = this.W2[cb + s];
                if (wm > domW) { domW = wm; domM = s; }
              }
              if (domM < 0 || domW < p.coreMinInt || this.G2[cb + domM] === 0) continue;

              const prio = kernelHash32(seed, step, cIdx, 612);
              if (bestIdx < 0 || prio > bestPrio || (prio === bestPrio && cIdx > bestIdx)) {
                bestPrio = prio;
                bestIdx = cIdx;
                bestDomM = domM;
                bestOp = kernelHash32(seed, step, cIdx, 613) % 3;
                bestR1 = kernelHash32(seed, step, cIdx, 614);
                bestR2 = kernelHash32(seed, step, cIdx, 615);
              }
            }
          }

          if (bestIdx >= 0 && this.W[jb + bestDomM] > 0 && this.G[jb + bestDomM] !== 0) {
            this.G[jb + bestDomM] = mutateCassetteGenome(
              this.G[jb + bestDomM],
              bestOp,
              bestR1,
              bestR2,
              p.maxGenomeLen,
              p.switchEnabled,
              p.reefEnabled,
            );
          }
        }

        // 5c. Horizontal phage transduction (r = 2 coherent patch)
        if (p.pTransduceU32 > 0) {
          let bestPrio = 0;
          let bestIdx = -1;
          let bestDomM = 0;
          let bestCargo = 0;

          for (let dy = -2; dy <= 2; dy++) {
            const cy = (((y + dy) % H) + H) % H;
            const row = cy * W;
            for (let dx = -2; dx <= 2; dx++) {
              if (dx * dx + dy * dy > 4) continue;
              const cx = (((x + dx) % W) + W) % W;
              const cIdx = row + cx;
              const cb = cIdx * CASSETTE_SLOTS;

              let domM = -1;
              let domW = 0;
              for (let s = 0; s < CASSETTE_SLOTS; s++) {
                const wm = this.W2[cb + s];
                if (wm > domW) { domW = wm; domM = s; }
              }
              if (domM < 0 || domW < p.coreMinInt) continue;
              if (this.P2[cb + domM] === 0) continue;
              const cargo = this.PT2[cb + domM];
              if (cargo === 0 || cargo > CASSETTE_TYPES) continue;

              const n7 = (this.G2[cb + domM] >>> 28) & 3;
              const effProb = Math.imul(p.pTransduceU32, 1 + Math.imul(n7, p.compMult)) >>> 0;
              if (kernelHash32(seed, step, cIdx, 620) >= effProb) continue;

              const prio = kernelHash32(seed, step, cIdx, 622);
              if (bestIdx < 0 || prio > bestPrio || (prio === bestPrio && cIdx > bestIdx)) {
                bestPrio = prio;
                bestIdx = cIdx;
                bestDomM = domM;
                bestCargo = cargo;
              }
            }
          }

          if (bestIdx >= 0 && this.W[jb + bestDomM] > 0 && this.G[jb + bestDomM] !== 0) {
            this.G[jb + bestDomM] = insertCassette(
              this.G[jb + bestDomM],
              bestCargo - 1,
              p.maxGenomeLen,
              p.switchEnabled,
              p.reefEnabled,
            );
          }
        }
      }
    }
  }
}
