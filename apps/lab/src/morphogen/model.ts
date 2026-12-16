/**
 * GENESIS IV · MORPHOGEN — Continuous Physiology, Evolvable GPU GRN & Real Coupled D2Q9 LBM Fluid.
 *
 * ZERO `Organism` class. ZERO `reproduce()`. ZERO hardcoded cell-role enums!
 * Every living cell is 1 exact integer quantum of conserved matter carrying a 384-bit genome (`12 × u32`):
 *   - g[0..2]: Structural morphogenesis, Turing morphA/morphB secretion, asymmetric Red Queen toxin/detox,
 *              coral holdfast, secondary cross-linking (closed loops/cups), cross-clade holobiont docking,
 *              and signed synaptic weight + CPG excitability.
 *   - g[3..10]: Evolvable 6×6 continuous Gene Regulatory Network (GRN) reading:
 *              [Light, O2, Turing(morphA - morphB), Hox Polarity/Degree, Real LBM Fluid Shear/Pressure, Internal ATP/Exc]
 *              plus 6 biases, 6 recurrent epigenetic-memory weights, and GRN morphogen/growth modulators.
 *              Outputs softmax continuous physiology `p = [photo, chemo, muscle, shell, lytic, neural]` (`Σ p_k = 1`).
 *   - g[11]:   Strictly isolated 32-bit neutral shadow genome (NEVER affects physics, fluid, GRN, or RNG!).
 *
 * Coupled D2Q9 Lattice-Boltzmann (LBM) Navier-Stokes Fluid (`160 × 96`):
 *   - True 9-velocity BGK collision + streaming with no-slip coral bounce-back
 *   - Two-way Immersed-Boundary coupling: muscle forces inject Guo momentum (shedding real vortex rings!),
 *     and dense/closed cellular membranes apply partial bounce-back & seal fluid/nutrient diffusion (true gastrulation!).
 *   - Exact integer matter conservation: sum(nutrient + organics + coral) + aliveCells === TOTAL_MATTER every tick!
 */

export const GW = 160;
export const GH = 96;
export const GSIZE = GW * GH;
export const CELL_WORLD_SCALE = 16; // 1 lattice node = 16 world units -> 2560 x 1536 world
export const WORLD_W = GW * CELL_WORLD_SCALE; // 2560
export const WORLD_H = GH * CELL_WORLD_SCALE; // 1536

export const MAX_CELLS = 16384;
export const MAX_BONDS = 6;
export const GENOME_WORDS = 12; // 384 bits = 12 x u32 (g0..g10 functional, g11 strictly neutral shadow!)
export const CORAL_SOLID_THRESHOLD = 4;

export const BASIN_WALL_1_X = 54;
export const BASIN_WALL_2_X = 106;

// Continuous 6-axis physiology indices (NOT discrete roles — every cell expresses a softmax simplex Σ p_k = 1!)
export const PHYS_PHOTO = 0; // Chloroplast light harvesting + O2 evolution
export const PHYS_CHEMO = 1; // Anoxic hydrothermal vent mineral & organic catalysis
export const PHYS_MUSCLE = 2; // Contractile myosin + anisotropic RFT fin + LBM fluid forcing
export const PHYS_SHELL = 3; // Aragonite armor + density + calcifying reef accretion
export const PHYS_LYTIC = 4; // Lytic jaw predation + sealed-gut extracellular digestion
export const PHYS_NEURAL = 5; // Signed synaptic CPG excitability + multimodal chemotaxis

export const PHYS_NAMES = [
  "Photo",
  "Chemo",
  "Muscle",
  "Shell",
  "Lytic",
  "Neural",
] as const;

export const PHYS_COLORS = [
  "#34eb8b",
  "#c874ff",
  "#42e8ff",
  "#f6da8c",
  "#ff6268",
  "#fff294",
] as const;

export const GRN_INPUT_NAMES = [
  "Light",
  "O₂",
  "Turing",
  "Hox",
  "Fluid",
  "ATP",
] as const;

export const SENSOR_TARGET_NAMES = [
  "Light",
  "Organics",
  "Nutrients",
  "Turing A",
  "Vent Anoxic",
  "Prey / Shear",
] as const;

export const BASIN_NAMES = [
  "Sunlit Lagoon",
  "Vortex Canyon",
  "Abyssal Trench",
] as const;

// D2Q9 Lattice-Boltzmann constants (matches WGSL bit-for-bit!)
export const LBM_Q = 9;
export const LBM_EX = [0, 1, 0, -1, 0, 1, -1, -1, 1] as const;
export const LBM_EY = [0, 0, 1, 0, -1, 1, 1, -1, -1] as const;
export const LBM_OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6] as const;
export const LBM_W = [
  4 / 9,
  1 / 9,
  1 / 9,
  1 / 9,
  1 / 9,
  1 / 36,
  1 / 36,
  1 / 36,
  1 / 36,
] as const;
export const LBM_TAU = 0.85; // kinematic viscosity nu = (tau - 0.5)/3 ~ 0.117 (lively vortices, rock-solid storm stability!)
export const LBM_OMEGA = 1 / LBM_TAU;
export const LBM_TO_WORLD_VEL = 18.0; // unified velocity conversion between LBM lattice & world units!
export const WORLD_TO_LBM_VEL = 1 / LBM_TO_WORLD_VEL;

export type MorphogenPreset =
  | "archipelago_lbm"
  | "gastrula_lab"
  | "turing_coral"
  | "abyssal_cpg"
  | "primordial_grn";

export type MorphogenLens = "natural" | "vorticity" | "turing" | "redox" | "neural" | "clades";

export type MorphogenEpochKind = "none" | "vent_eruption" | "solar_bleach" | "vortex_storm";

export interface MorphogenPresetConfig {
  label: string;
  short: string;
  blurb: string;
  surfaceLight: number;
  ventStrength: number;
  flowDrive: number;
  initialCells: number;
  initialCoralArch: boolean;
  archipelagoWalls: boolean;
  primordialOnly: boolean;
}

export const MORPHOGEN_PRESETS: Record<MorphogenPreset, MorphogenPresetConfig> = {
  archipelago_lbm: {
    label: "3-Basin LBM Archipelago",
    short: "Vortex Gates & Speciation",
    blurb:
      "Three distinct biomes separated by eroding coral walls with real D2Q9 Navier-Stokes jets streaming through arch gates. Watch continuous GRN tissues differentiate from fluid shear, Turing morphogens, and Hox polarity.",
    surfaceLight: 1.0,
    ventStrength: 1.2,
    flowDrive: 1.0,
    initialCells: 2200,
    initialCoralArch: true,
    archipelagoWalls: true,
    primordialOnly: false,
  },
  gastrula_lab: {
    label: "Gastrula & Jet Bells",
    short: "Closed Cups & Vortex Rings",
    blurb:
      "High cross-linking and strong muscle-fluid coupling drive closed cellular cups that physically trap dissolved organics (true gastrulation!) and pulsating bells that shed spinning vortex rings.",
    surfaceLight: 1.0,
    ventStrength: 1.0,
    flowDrive: 0.75,
    initialCells: 2200,
    initialCoralArch: true,
    archipelagoWalls: false,
    primordialOnly: false,
  },
  turing_coral: {
    label: "Turing Coral Cathedrals",
    short: "Morphogen Organizers",
    blurb:
      "Strong activator/inhibitor Turing morphogens (morphA/morphB) and coral holdfasts sculpt branching multi-organ reefs that redirect real Navier-Stokes vortex streets.",
    surfaceLight: 1.08,
    ventStrength: 0.9,
    flowDrive: 1.25,
    initialCells: 2300,
    initialCoralArch: true,
    archipelagoWalls: false,
    primordialOnly: false,
  },
  abyssal_cpg: {
    label: "Abyssal CPG Trenches",
    short: "Dark Neural Chemo-Life",
    blurb:
      "Dim hydrothermal ocean powered by hot anoxic plumes rising through fluid eddies. Violet chemo-organisms and signed inhibitory/excitatory CPG hunters radiate in the dark.",
    surfaceLight: 0.3,
    ventStrength: 1.9,
    flowDrive: 0.95,
    initialCells: 1900,
    initialCoralArch: true,
    archipelagoWalls: false,
    primordialOnly: false,
  },
  primordial_grn: {
    label: "Primordial GRN Soup",
    short: "Blank Single Cells → Organs",
    blurb:
      "Starts with 100% unbonded single cells carrying random nascent 6×6 GRN wiring over flat bedrock. Watch adhesion, Turing organizers, closed guts, and fluid-responsive organs evolve from scratch.",
    surfaceLight: 1.0,
    ventStrength: 1.0,
    flowDrive: 0.85,
    initialCells: 1600,
    initialCoralArch: false,
    archipelagoWalls: false,
    primordialOnly: true,
  },
};

export interface DecodedMorphogenGenome {
  // Structural morphogenesis (g0..g2)
  cleaveAngleDeg: number; // 0..180
  adhesionProb: number; // 0..1
  maxBonds: number; // 0..6
  symmetryMirror: boolean;
  muscleAmp: number; // 0..1
  muscleFreq: number; // 0.05..0.26
  phaseLag: number; // -1.45..+1.45
  kinKey: number; // 0..255 (low 4 bits = prey toxinKey)

  divEnergy: number; // 115..210
  secA: number; // 0..1 Turing activator morphA secretion
  secB: number; // 0..1 fast-diffusing Turing inhibitor morphB secretion
  contactInhibit: number; // 0..15 morphA-gated propagule budding
  propaguleBurst: boolean;
  bondRestLen: number; // 11.5..22.5
  bendStiffness: number; // 0.14..0.54
  buoyancyBias: number; // -0.05..+0.05
  sensorTarget: number; // 0..5
  bondStrength: number; // 36..66
  detoxKey: number; // 0..15 asymmetric Red Queen counter-key
  holdfastGene: boolean;
  crossLinkGene: boolean;
  holobiontGene: boolean;
  synWeight: number; // -1..+1 signed synaptic coupling (+excitatory, -inhibitory for CPGs!)
  cpgGain: number; // 0..1 neural-to-muscle actuation gain

  // Evolvable 6×6 GRN (g3..g10): 36 weights W[out*6 + in], 6 biases b[out], 6 recurrent weights R[out]
  grnW: Float32Array; // length 36, range [-2.45, +2.45]
  grnB: Float32Array; // length 6, range [-3.15, +3.15]
  grnR: Float32Array; // length 6, range [-1.75, +1.75] (epigenetic memory!)
  polDecay: number; // 0.55..0.95 Hox axial polarity transmission
  growthPolBias: number; // -1..+1 GRN apical/basal growth zone bias

  // Strictly isolated neutral shadow word (g11)
  shadowBits: number;
}

export function hashU32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function hash3(a: number, b: number, c: number): number {
  return hashU32((a >>> 0) ^ Math.imul(b >>> 0, 0x9e3779b1) ^ Math.imul(c >>> 0, 0x85ebca77));
}

export function wrapAngle(a: number): number {
  const TAU = Math.PI * 2;
  return a - TAU * Math.floor((a + Math.PI) / TAU);
}

export function basinOfGridX(gx: number): number {
  return gx < BASIN_WALL_1_X ? 0 : gx < BASIN_WALL_2_X ? 1 : 2;
}

export function popcount4(v: number): number {
  let x = v & 15;
  let c = 0;
  while (x) { c += x & 1; x >>>= 1; }
  return c;
}

export function popcount8(v: number): number {
  let x = v & 255;
  let c = 0;
  while (x) { c += x & 1; x >>>= 1; }
  return c;
}

export function popcount32(v: number): number {
  let x = v >>> 0;
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** Decode signed 4-bit integer (-7..+7, centered at 8) -> float in [-1, +1]. */
function decNibSigned(nib: number): number {
  const v = (nib & 15) - 8; // -8..+7
  return Math.max(-7, v) / 7;
}

function encNibSigned(vNorm: number): number {
  const s = Math.max(-7, Math.min(7, Math.round(vNorm * 7)));
  return (s + 8) & 15;
}

function getGenomeNib(words: Uint32Array | number[], baseOff: number, nibIdx: number): number {
  const w = words[baseOff + (nibIdx >>> 3)];
  return (w >>> ((nibIdx & 7) * 4)) & 15;
}

function setGenomeNib(words: Uint32Array, baseOff: number, nibIdx: number, val: number) {
  const wi = baseOff + (nibIdx >>> 3);
  const shift = (nibIdx & 7) * 4;
  words[wi] = ((words[wi] & ~(15 << shift)) | ((val & 15) << shift)) >>> 0;
}

/**
 * Decode full 384-bit genome (`12 × u32`) starting at `words[off..off+11]`.
 * Nibble map for GRN words `g[3..10]` (64 nibbles total, indices 24..87):
 *   - nib 24..59 (36 nibbles): W[out * 6 + in] signed 4-bit (×2.45)
 *   - nib 60..65 (6 nibbles):  B[out] signed 4-bit (×3.15)
 *   - nib 66..71 (6 nibbles):  R[out] recurrent epigenetic weights (×1.75)
 *   - nib 72: polDecay (0.55..0.95)
 *   - nib 73: growthPolBias (-1..+1)
 *   - nib 74..87: extra structural/regulatory bits (available for neutral evolution / future use)
 */
export function decodeMorphogenGenome(words: Uint32Array | number[], off = 0): DecodedMorphogenGenome {
  const g0 = words[off + 0] >>> 0;
  const g1 = words[off + 1] >>> 0;
  const g2 = words[off + 2] >>> 0;
  const g11 = words[off + 11] >>> 0;

  const cleaveSteps = g0 & 15;
  const adhNib = (g0 >>> 4) & 15;
  const adhesionProb = adhNib / 15;
  const maxBonds = adhNib === 0 ? 0 : 1 + (((g0 >>> 8) & 7) % 6);
  const symmetryMirror = ((g0 >>> 11) & 1) === 1;
  const muscleAmp = ((g0 >>> 12) & 15) / 15;
  const muscleFreq = 0.05 + (((g0 >>> 16) & 15) / 15) * 0.21;
  const phaseLag = ((((g0 >>> 20) & 15) / 15) * 2 - 1) * 1.45;
  const kinKey = (g0 >>> 24) & 255;

  const divEnergy = 115 + ((g1 & 15) / 15) * 95;
  const secA = ((g1 >>> 4) & 15) / 15;
  const secB = ((g1 >>> 8) & 15) / 15;
  const contactInhibit = (g1 >>> 12) & 15;
  const propaguleBurst = ((g1 >>> 16) & 1) === 1;
  const synWeight = decNibSigned((g1 >>> 17) & 15);
  const cpgGain = ((g1 >>> 21) & 15) / 15;

  const bondRestLen = 11.5 + ((g2 & 15) / 15) * 11.0;
  const bendStiffness = 0.14 + (((g2 >>> 4) & 15) / 15) * 0.4;
  const buoyancyBias = ((((g2 >>> 8) & 15) / 15) * 2 - 1) * 0.05;
  const sensorTarget = ((g2 >>> 12) & 7) % 6;
  const bondStrength = 36 + (((g2 >>> 15) & 15) / 15) * 30;
  const detoxKey = (g2 >>> 19) & 15;
  const holdfastGene = ((g2 >>> 23) & 1) === 1;
  const crossLinkGene = ((g2 >>> 24) & 1) === 1;
  const holobiontGene = ((g2 >>> 25) & 1) === 1;

  const grnW = new Float32Array(36);
  for (let k = 0; k < 36; k++) {
    grnW[k] = decNibSigned(getGenomeNib(words, off, 24 + k)) * 2.45;
  }
  const grnB = new Float32Array(6);
  for (let k = 0; k < 6; k++) {
    grnB[k] = decNibSigned(getGenomeNib(words, off, 60 + k)) * 3.15;
  }
  const grnR = new Float32Array(6);
  for (let k = 0; k < 6; k++) {
    grnR[k] = decNibSigned(getGenomeNib(words, off, 66 + k)) * 1.75;
  }
  const polDecay = 0.55 + (getGenomeNib(words, off, 72) / 15) * 0.4;
  const growthPolBias = decNibSigned(getGenomeNib(words, off, 73));

  return {
    cleaveAngleDeg: cleaveSteps * 12,
    adhesionProb,
    maxBonds,
    symmetryMirror,
    muscleAmp,
    muscleFreq,
    phaseLag,
    kinKey,
    divEnergy,
    secA,
    secB,
    contactInhibit,
    propaguleBurst,
    bondRestLen,
    bendStiffness,
    buoyancyBias,
    sensorTarget,
    bondStrength,
    detoxKey,
    holdfastGene,
    crossLinkGene,
    holobiontGene,
    synWeight,
    cpgGain,
    grnW,
    grnB,
    grnR,
    polDecay,
    growthPolBias,
    shadowBits: g11,
  };
}

export function encodeMorphogenGenome(d: DecodedMorphogenGenome, seedSalt = 1): Uint32Array {
  const out = new Uint32Array(GENOME_WORDS);
  const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

  const cleaveSteps = clampI(d.cleaveAngleDeg / 12, 0, 15);
  const adh = clampI(d.adhesionProb * 15, 0, 15);
  const mb = clampI(Math.max(1, d.maxBonds) - 1, 0, 5);
  const sym = d.symmetryMirror ? 1 : 0;
  const mAmp = clampI(d.muscleAmp * 15, 0, 15);
  const mFreq = clampI(((d.muscleFreq - 0.05) / 0.21) * 15, 0, 15);
  const pLag = clampI(((d.phaseLag / 1.45 + 1) * 0.5) * 15, 0, 15);
  const kin = d.kinKey & 255;

  out[0] =
    (cleaveSteps |
      (adh << 4) |
      (mb << 8) |
      (sym << 11) |
      (mAmp << 12) |
      (mFreq << 16) |
      (pLag << 20) |
      (kin << 24)) >>>
    0;

  const divE = clampI(((d.divEnergy - 115) / 95) * 15, 0, 15);
  const sA = clampI(d.secA * 15, 0, 15);
  const sB = clampI(d.secB * 15, 0, 15);
  const cInh = clampI(d.contactInhibit, 0, 15);
  const pBurst = d.propaguleBurst ? 1 : 0;
  const synN = encNibSigned(d.synWeight);
  const cpgN = clampI(d.cpgGain * 15, 0, 15);

  out[1] = (divE | (sA << 4) | (sB << 8) | (cInh << 12) | (pBurst << 16) | (synN << 17) | (cpgN << 21)) >>> 0;

  const rLen = clampI(((d.bondRestLen - 11.5) / 11.0) * 15, 0, 15);
  const bStiff = clampI(((d.bendStiffness - 0.14) / 0.4) * 15, 0, 15);
  const buoy = clampI(((d.buoyancyBias / 0.05 + 1) * 0.5) * 15, 0, 15);
  const sTgt = d.sensorTarget % 6;
  const bStr = clampI(((d.bondStrength - 36) / 30) * 15, 0, 15);
  const dKey = d.detoxKey & 15;
  const hold = d.holdfastGene ? 1 : 0;
  const xLink = d.crossLinkGene ? 1 : 0;
  const holo = d.holobiontGene ? 1 : 0;

  out[2] =
    (rLen |
      (bStiff << 4) |
      (buoy << 8) |
      (sTgt << 12) |
      (bStr << 15) |
      (dKey << 19) |
      (hold << 23) |
      (xLink << 24) |
      (holo << 25)) >>>
    0;

  for (let k = 0; k < 36; k++) setGenomeNib(out, 0, 24 + k, encNibSigned(d.grnW[k] / 2.45));
  for (let k = 0; k < 6; k++) setGenomeNib(out, 0, 60 + k, encNibSigned(d.grnB[k] / 3.15));
  for (let k = 0; k < 6; k++) setGenomeNib(out, 0, 66 + k, encNibSigned(d.grnR[k] / 1.75));
  setGenomeNib(out, 0, 72, clampI(((d.polDecay - 0.55) / 0.4) * 15, 0, 15));
  setGenomeNib(out, 0, 73, encNibSigned(d.growthPolBias));

  out[11] = (d.shadowBits !== undefined ? d.shadowBits : hashU32(out[0] ^ out[3] ^ Math.imul(seedSalt | 1, 0x9e3779b1))) >>> 0;
  return out;
}

/** Evaluate continuous 6×6 GRN + recurrent epigenetic memory -> softmax 6-axis physiology simplex (matches WGSL!). */
export function evaluateGRN(
  words: Uint32Array | number[],
  off: number,
  inputs: readonly [number, number, number, number, number, number],
  prevPhys: readonly [number, number, number, number, number, number],
  outPhys: Float32Array | number[],
  outOff = 0,
): void {
  const z0 =
    decNibSigned(getGenomeNib(words, off, 60)) * 3.15 +
    decNibSigned(getGenomeNib(words, off, 66)) * 1.75 * prevPhys[0] +
    decNibSigned(getGenomeNib(words, off, 24)) * 2.45 * inputs[0] +
    decNibSigned(getGenomeNib(words, off, 25)) * 2.45 * inputs[1] +
    decNibSigned(getGenomeNib(words, off, 26)) * 2.45 * inputs[2] +
    decNibSigned(getGenomeNib(words, off, 27)) * 2.45 * inputs[3] +
    decNibSigned(getGenomeNib(words, off, 28)) * 2.45 * inputs[4] +
    decNibSigned(getGenomeNib(words, off, 29)) * 2.45 * inputs[5];
  let maxZ = z0;
  const zs = [z0, 0, 0, 0, 0, 0];
  for (let o = 1; o < 6; o++) {
    let acc =
      decNibSigned(getGenomeNib(words, off, 60 + o)) * 3.15 +
      decNibSigned(getGenomeNib(words, off, 66 + o)) * 1.75 * prevPhys[o];
    const rowBase = 24 + o * 6;
    for (let k = 0; k < 6; k++) {
      acc += decNibSigned(getGenomeNib(words, off, rowBase + k)) * 2.45 * inputs[k];
    }
    zs[o] = acc;
    if (acc > maxZ) maxZ = acc;
  }
  let sumExp = 0;
  for (let o = 0; o < 6; o++) {
    const e = Math.exp(Math.max(-12, zs[o] - maxZ));
    zs[o] = e;
    sumExp += e;
  }
  const inv = 1 / Math.max(1e-6, sumExp);
  // Smooth epigenetic relaxation (0.68 prev + 0.32 target) -> stable multi-organ tissue boundaries!
  for (let o = 0; o < 6; o++) {
    outPhys[outOff + o] = prevPhys[o] * 0.68 + zs[o] * inv * 0.32;
  }
}

export interface MorphogenStateBuffers {
  posVel: Float32Array; // vec4 per cell: x, y, vx, vy
  state: Float32Array; // vec4 per cell: energy, angle, phase, age
  meta: Uint32Array; // vec4 per cell: [alive|(domAxis<<1)|(kin<<8)|(gen<<16), lineageId, bondCount, flags]
  // flags (meta.w): bit0=torn, bit1=anchored, bits2..3=originBasin(0..2), bits4..11=signedExcByte(0..255, 128=0!)
  physA: Float32Array; // vec4 per cell: [photo, chemo, muscle, shell]
  physB: Float32Array; // vec4 per cell: [lytic, neural, polarity(0..1), excSigned(-1..+1)]
  genome: Uint32Array; // GENOME_WORDS (12) u32s per cell!
  bondPartner: Int32Array; // MAX_CELLS * MAX_BONDS (-1 = empty)
  bondRestLen: Float32Array;
  bondRestAng: Float32Array;
  bondPhaseOff: Float32Array;

  // Grid & Real D2Q9 LBM Fluid buffers
  gridMatter: Uint32Array; // vec4 per node: [nutrient, organics, coral, cellCount]
  gridEnv: Float32Array; // vec4 per node: [light, o2, morphA, morphB]
  lbmF: Float32Array; // GSIZE * 9 (D2Q9 velocity distributions!)
  lbmMacro: Float32Array; // GSIZE * 4: [ux, uy, rho, vorticity]

  totalMatter: number;
  tick: number;
}

export interface ClusterNodeSchematic {
  id: number;
  dx: number;
  dy: number;
  phys: [number, number, number, number, number, number];
  domAxis: number;
  polarity: number;
  angle: number;
  anchored: boolean;
  exc: number; // -1..+1 signed membrane potential!
  lineageId: number;
  neighbors: number[];
}

export interface ClusterSummary {
  rootCell: number;
  cellIndices: number[];
  size: number;
  bondCount: number;
  cycleCount: number;
  anchoredCount: number;
  lineageCount: number;
  originBasin: number;
  currentBasin: number;
  meanPhys: [number, number, number, number, number, number];
  organDiversity: number; // mean pairwise L1 physiological differentiation between cells inside THIS body!
  meanEnergy: number;
  maxGen: number;
  lineageId: number;
  centerX: number;
  centerY: number;
  speed: number;
  elongation: number;
  nodes: ClusterNodeSchematic[];
  genome: DecodedMorphogenGenome;
  archetypeName: string;
}

export interface MorphogenHistoryPoint {
  tick: number;
  aliveCells: number;
  clusterCount: number;
  maxClusterSize: number;
  multiFrac: number;
  coralMass: number;
  meanO2: number;
  morphoDiversity: number;
  organDiversity: number;
  closedLoops: number;
  peakVorticity: number;
  meanPhys: [number, number, number, number, number, number];
}

export interface MorphogenMetrics {
  tick: number;
  aliveCells: number;
  freeSlots: number;
  clusterCount: number;
  maxClusterSize: number;
  meanClusterSize: number;
  multiFrac: number;
  totalBonds: number;
  maxGeneration: number;
  nutrientTotal: number;
  organicsTotal: number;
  coralTotal: number;
  totalMatter: number;
  matterResidual: number;
  meanO2: number;
  meanPhys: [number, number, number, number, number, number];
  physEntropy: number;
  // Continuous GRN & LBM fluid telemetry
  meanElongation: number;
  meanClusterSpeed: number;
  organDiversity: number; // intra-body continuous organ differentiation (0..1)!
  morphoDiversity: number;
  closedLoops: number;
  anchoredCells: number;
  holobiontBonds: number;
  activeCpgCells: number; // bonded cells with strong signed excitation |exc| > 0.25!
  peakVorticity: number; // real D2Q9 Navier-Stokes peak |curl(u)|!
  meanFluidSpeed: number;
  fluidMassResidual: number; // LBM fluid density stability check
  basinCounts: [number, number, number];
  basinInvasions: number;
  basinDivergence: number;
  funcDiversity: number; // 352-bit g[0..10] functional diversity
  shadowDiversity: number; // 32-bit g[11] neutral shadow diversity
  selectionRatio: number;
  births: number;
  deaths: number;
  bites: number;
  calcifications: number;
  crossLinks: number;
  holobionts: number;
  geneDups: number;
}

export interface EraGenomeArchive {
  tick: number;
  genomes: Uint32Array[]; // each length GENOME_WORDS (12)
}

export interface EraDuelResult {
  earlyTick: number;
  lateTick: number;
  duelTicks: number;
  earlyCells: number;
  lateCells: number;
  earlyBonds: number;
  lateBonds: number;
  winner: "late" | "early" | "tie" | "invalid";
  advantagePct: number;
  matterResidual: number;
}

/** Blend continuous 6D physiology simplex into a rich RGB hex color (ZERO discrete role color switch!). */
export function physiologyToHex(p: readonly [number, number, number, number, number, number]): string {
  const rgb: [number, number, number] = [0, 0, 0];
  const palette: ReadonlyArray<[number, number, number]> = [
    [52, 235, 139], // Photo emerald
    [200, 116, 255], // Chemo violet
    [66, 232, 255], // Muscle cyan
    [246, 218, 140], // Shell gold
    [255, 98, 104], // Lytic coral-crimson
    [255, 242, 148], // Neural amber-white
  ];
  let sum = 0;
  for (let k = 0; k < 6; k++) {
    const w = Math.max(0, p[k]);
    sum += w;
    rgb[0] += palette[k][0] * w;
    rgb[1] += palette[k][1] * w;
    rgb[2] += palette[k][2] * w;
  }
  const inv = 1 / Math.max(1e-5, sum);
  const toH = (v: number) => Math.max(0, Math.min(255, Math.round(v * inv))).toString(16).padStart(2, "0");
  return `#${toH(rgb[0])}${toH(rgb[1])}${toH(rgb[2])}`;
}

export function dominantPhysAxis(p: readonly [number, number, number, number, number, number]): number {
  let best = 0;
  for (let k = 1; k < 6; k++) if (p[k] > p[best]) best = k;
  return best;
}

export function classifyContinuousCluster(
  size: number,
  meanPhys: [number, number, number, number, number, number],
  organDiv: number,
  elongation: number,
  cycleCount: number,
  anchoredCount: number,
  lineageCount: number,
): string {
  const dom = dominantPhysAxis(meanPhys);
  if (size === 1) {
    if (anchoredCount > 0) return "Anchored Spore";
    return `Free ${PHYS_NAMES[dom]}-Cell`;
  }
  if (lineageCount >= 2 && size >= 3) return "Multi-Genome Holobiont";
  if (cycleCount >= 1 && meanPhys[PHYS_LYTIC] > 0.22 && size >= 4) return "Sealed Gastrula Cup";
  if (cycleCount >= 1 && meanPhys[PHYS_MUSCLE] > 0.24 && size >= 4) return "Vortex Jet Bell";
  if (anchoredCount > 0 && size >= 4) {
    return meanPhys[PHYS_SHELL] > 0.24 ? "Turing Coral Cathedral" : "Rooted Filter-Anemone";
  }
  if (organDiv >= 0.28 && size >= 5) return "Multi-Organ Metazoan";
  if (meanPhys[PHYS_LYTIC] > 0.28 && meanPhys[PHYS_MUSCLE] > 0.18) return "CPG Apex Swimmer";
  if (meanPhys[PHYS_CHEMO] > 0.34) return "Abyssal Vent-Worm";
  if (meanPhys[PHYS_MUSCLE] > 0.28 && elongation >= 2.2) return "Undulating Ribbon";
  if (meanPhys[PHYS_SHELL] > 0.30) return "Armored Reef Cluster";
  if (cycleCount >= 1) return "Closed Blastula Ring";
  return `Emergent ${size}-Cell Body`;
}

function computeClusterElongation(buf: MorphogenStateBuffers, cells: number[], cx: number, cy: number): number {
  if (cells.length < 3) return cells.length === 2 ? 1.8 : 1.0;
  let cxx = 0, cyy = 0, cxy = 0;
  for (let k = 0; k < cells.length; k++) {
    const idx = cells[k];
    const dx = buf.posVel[idx * 4 + 0] - cx;
    const dy = buf.posVel[idx * 4 + 1] - cy;
    cxx += dx * dx;
    cyy += dy * dy;
    cxy += dx * dy;
  }
  const inv = 1 / cells.length;
  cxx *= inv; cyy *= inv; cxy *= inv;
  const tr = cxx + cyy;
  const disc = Math.sqrt(Math.max(0, (cxx - cyy) * (cxx - cyy) + 4 * cxy * cxy));
  const l1 = Math.max(16, (tr + disc) * 0.5);
  const l2 = Math.max(16, (tr - disc) * 0.5);
  return Math.min(8, Math.sqrt(l1 / l2));
}

/** Helper to construct a clean evolvable 6×6 GRN founder genome (zero hardcoded discrete roles!). */
function makeFounderGRN(
  seed: number,
  arch: number,
  depthFrac: number,
  birthBasin: number,
  preset: MorphogenPreset,
  linId: number,
): DecodedMorphogenGenome {
  const r1 = hash3(seed, linId, 409);
  const r2 = hash3(seed, linId, 719);
  const grnW = new Float32Array(36);
  const grnB = new Float32Array(6);
  const grnR = new Float32Array(6);

  // Inputs: 0=Light, 1=O2, 2=Turing(mA-mB), 3=Hox(deg/pol), 4=FluidShear, 5=ATP/Exc
  // Outputs: 0=Photo, 1=Chemo, 2=Muscle, 3=Shell, 4=Lytic, 5=Neural
  if (preset === "primordial_grn") {
    for (let k = 0; k < 36; k++) grnW[k] = (((hash3(seed, linId, 1000 + k) & 15) - 8) / 7) * 1.4;
    for (let k = 0; k < 6; k++) {
      grnB[k] = (((hash3(seed, linId, 1200 + k) & 15) - 8) / 7) * 1.2;
      grnR[k] = 0.5;
    }
    // Gentle physical starting bias so primordial cells aren't dead on tick 0
    grnW[PHYS_PHOTO * 6 + 0] = 1.6;
    grnW[PHYS_CHEMO * 6 + 1] = -1.6;
    grnB[depthFrac > 0.62 ? PHYS_CHEMO : PHYS_PHOTO] += 1.0;
    return {
      cleaveAngleDeg: (r1 & 15) * 12,
      adhesionProb: 0.22 + ((r1 >>> 4) & 3) * 0.14,
      maxBonds: 1 + ((r1 >>> 8) % 4),
      symmetryMirror: ((r1 >>> 11) & 1) === 1,
      muscleAmp: 0.25 + ((r1 >>> 12) & 7) / 14,
      muscleFreq: 0.13,
      phaseLag: (((r1 >>> 16) & 7) / 7 - 0.5) * 1.5,
      kinKey: r2 & 255,
      divEnergy: 142,
      secA: 0.5,
      secB: 0.45,
      contactInhibit: 5,
      propaguleBurst: true,
      bondRestLen: 15.0,
      bendStiffness: 0.28,
      buoyancyBias: 0,
      sensorTarget: depthFrac > 0.65 ? 4 : 0,
      bondStrength: 54,
      detoxKey: (r2 >>> 8) & 15,
      holdfastGene: ((r2 >>> 12) & 3) === 0,
      crossLinkGene: ((r2 >>> 14) & 3) === 0,
      holobiontGene: ((r2 >>> 16) & 3) === 0,
      synWeight: ((r2 >>> 18) & 1) === 0 ? 0.65 : -0.65,
      cpgGain: 0.55,
      grnW,
      grnB,
      grnR,
      polDecay: 0.8,
      growthPolBias: 0.2,
      shadowBits: hash3(seed, linId, 991),
    };
  }

  // Universal physical reflexes in founder GRNs (all mutable & evolvable!):
  // Light activates Photo, low O2 activates Chemo, high FluidShear activates Shell/Muscle!
  grnW[PHYS_PHOTO * 6 + 0] = 1.8;
  grnW[PHYS_PHOTO * 6 + 1] = 0.7;
  grnW[PHYS_CHEMO * 6 + 1] = -2.1;
  grnW[PHYS_SHELL * 6 + 2] = 1.4; // Turing core -> Shell!
  grnW[PHYS_SHELL * 6 + 4] = 1.1; // Fluid shear mechanotransduction -> Shell!
  grnW[PHYS_MUSCLE * 6 + 3] = -1.2; // Exposed tips -> Muscle!
  grnW[PHYS_NEURAL * 6 + 3] = -0.9; // Apical tips -> Neural sensors!
  for (let k = 0; k < 6; k++) grnR[k] = 0.75;

  if (arch === 0 || arch === 1) {
    // Turing Branching Phototroph / Coral Architect (Shell core, Photo canopy, Muscle tips!)
    grnB[PHYS_PHOTO] = 1.4;
    grnB[PHYS_SHELL] = preset === "turing_coral" ? 1.2 : 0.4;
    grnB[PHYS_MUSCLE] = 0.2;
    grnW[PHYS_SHELL * 6 + 2] = 2.1;
    grnW[PHYS_PHOTO * 6 + 2] = -0.8;
    return {
      cleaveAngleDeg: preset === "turing_coral" ? 60 : 48 + (r1 & 3) * 12,
      adhesionProb: 0.9,
      maxBonds: 5,
      symmetryMirror: true,
      muscleAmp: 0.45,
      muscleFreq: 0.12,
      phaseLag: 0.65,
      kinKey: r2 & 255,
      divEnergy: 138,
      secA: 0.8,
      secB: 0.7,
      contactInhibit: 6,
      propaguleBurst: true,
      bondRestLen: 15.5,
      bendStiffness: 0.44,
      buoyancyBias: -0.01,
      sensorTarget: 0,
      bondStrength: 60,
      detoxKey: (r2 >>> 8) & 15,
      holdfastGene: true,
      crossLinkGene: true,
      holobiontGene: (r2 & 1) === 0,
      synWeight: 0.6,
      cpgGain: 0.45,
      grnW,
      grnB,
      grnR,
      polDecay: 0.82,
      growthPolBias: 0.4,
      shadowBits: hash3(seed, linId, 991),
    };
  }
  if (arch === 2) {
    // Vortex Jet-Bell / Undulating Neuromuscular Swimmer (inhibitory CPG loop!)
    grnB[PHYS_MUSCLE] = 1.6;
    grnB[PHYS_NEURAL] = 0.8;
    grnB[PHYS_PHOTO] = 0.6;
    grnW[PHYS_MUSCLE * 6 + 4] = 1.6; // high fluid shear -> stronger muscle!
    grnW[PHYS_NEURAL * 6 + 3] = -1.6; // leading tip -> neural eye!
    return {
      cleaveAngleDeg: preset === "gastrula_lab" ? 72 : 12,
      adhesionProb: 0.94,
      maxBonds: 4,
      symmetryMirror: preset === "gastrula_lab",
      muscleAmp: 0.96,
      muscleFreq: 0.21,
      phaseLag: 0.9,
      kinKey: r2 & 255,
      divEnergy: 145,
      secA: 0.6,
      secB: 0.65,
      contactInhibit: 8,
      propaguleBurst: true,
      bondRestLen: 16.0,
      bendStiffness: 0.26,
      buoyancyBias: -0.01,
      sensorTarget: 2,
      bondStrength: 60,
      detoxKey: (r2 >>> 8) & 15,
      holdfastGene: false,
      crossLinkGene: true,
      holobiontGene: true,
      synWeight: -0.82, // Inhibitory CPG oscillator!
      cpgGain: 0.92,
      grnW,
      grnB,
      grnR,
      polDecay: 0.78,
      growthPolBias: -0.2,
      shadowBits: hash3(seed, linId, 991),
    };
  }
  if (arch === 3) {
    // Gastrula Cup Predator (Lytic interior cavity + Muscular rim + Neural prey-seeker!)
    grnB[PHYS_LYTIC] = 1.65;
    grnB[PHYS_MUSCLE] = 0.85;
    grnB[PHYS_NEURAL] = 0.55;
    grnW[PHYS_LYTIC * 6 + 2] = 1.8; // High Turing morphA inside closed cup -> Lytic stomach!
    grnW[PHYS_LYTIC * 6 + 5] = -0.9; // Hungry -> more lytic!
    grnW[PHYS_MUSCLE * 6 + 2] = -1.1; // Outer rim -> Muscle!
    return {
      cleaveAngleDeg: preset === "gastrula_lab" ? 48 : 24,
      adhesionProb: 0.92,
      maxBonds: 4,
      symmetryMirror: true,
      muscleAmp: 0.9,
      muscleFreq: 0.22,
      phaseLag: 0.85,
      kinKey: r2 & 255,
      divEnergy: 148,
      secA: 0.75,
      secB: 0.5,
      contactInhibit: 8,
      propaguleBurst: true,
      bondRestLen: 14.2,
      bendStiffness: 0.32,
      buoyancyBias: 0.0,
      sensorTarget: 5,
      bondStrength: 58,
      detoxKey: (r2 >>> 8) & 15,
      holdfastGene: false,
      crossLinkGene: true,
      holobiontGene: false,
      synWeight: 0.85,
      cpgGain: 0.9,
      grnW,
      grnB,
      grnR,
      polDecay: 0.84,
      growthPolBias: 0.1,
      shadowBits: hash3(seed, linId, 991),
    };
  }
  if (arch === 4) {
    // Pulsing Radial Medusa / Hydrofoil
    grnB[PHYS_PHOTO] = 1.1;
    grnB[PHYS_MUSCLE] = 1.1;
    grnB[PHYS_NEURAL] = 0.6;
    grnW[PHYS_MUSCLE * 6 + 3] = -1.4;
    grnW[PHYS_PHOTO * 6 + 3] = 1.4;
    return {
      cleaveAngleDeg: 108,
      adhesionProb: 0.92,
      maxBonds: 5,
      symmetryMirror: true,
      muscleAmp: 0.88,
      muscleFreq: 0.17,
      phaseLag: 0.3,
      kinKey: r2 & 255,
      divEnergy: 145,
      secA: 0.75,
      secB: 0.8,
      contactInhibit: 7,
      propaguleBurst: true,
      bondRestLen: 16.0,
      bendStiffness: 0.34,
      buoyancyBias: -0.02,
      sensorTarget: 0,
      bondStrength: 58,
      detoxKey: (r2 >>> 8) & 15,
      holdfastGene: false,
      crossLinkGene: true,
      holobiontGene: true,
      synWeight: -0.7,
      cpgGain: 0.85,
      grnW,
      grnB,
      grnR,
      polDecay: 0.75,
      growthPolBias: 0.3,
      shadowBits: hash3(seed, linId, 991),
    };
  }
  // Abyssal Chemo-Vent Worm / Armored Benthic Anemone
  grnB[PHYS_CHEMO] = depthFrac > 0.5 || birthBasin === 2 ? 1.8 : 0.8;
  grnB[PHYS_SHELL] = 0.9;
  grnB[PHYS_NEURAL] = 0.6;
  grnW[PHYS_CHEMO * 6 + 1] = -2.4;
  return {
    cleaveAngleDeg: 60,
    adhesionProb: 0.9,
    maxBonds: 5,
    symmetryMirror: true,
    muscleAmp: 0.62,
    muscleFreq: 0.15,
    phaseLag: 0.72,
    kinKey: r2 & 255,
    divEnergy: 142,
    secA: 0.6,
    secB: 0.55,
    contactInhibit: 6,
    propaguleBurst: false,
    bondRestLen: 14.5,
    bendStiffness: 0.44,
    buoyancyBias: 0.025,
    sensorTarget: 4,
    bondStrength: 62,
    detoxKey: (r2 >>> 8) & 15,
    holdfastGene: true,
    crossLinkGene: true,
    holobiontGene: true,
    synWeight: 0.75,
    cpgGain: 0.7,
    grnW,
    grnB,
    grnR,
    polDecay: 0.85,
    growthPolBias: 0.0,
    shadowBits: hash3(seed, linId, 991),
  };
}

/** Build deterministic initial conserved world buffers + equilibrium D2Q9 LBM fluid (shared by GPU & CPU!). */
export function createInitialMorphogenState(seed: number, preset: MorphogenPreset): MorphogenStateBuffers {
  const cfg = MORPHOGEN_PRESETS[preset];
  const posVel = new Float32Array(MAX_CELLS * 4);
  const state = new Float32Array(MAX_CELLS * 4);
  const meta = new Uint32Array(MAX_CELLS * 4);
  const physA = new Float32Array(MAX_CELLS * 4);
  const physB = new Float32Array(MAX_CELLS * 4);
  const genome = new Uint32Array(MAX_CELLS * GENOME_WORDS);
  const bondPartner = new Int32Array(MAX_CELLS * MAX_BONDS).fill(-1);
  const bondRestLen = new Float32Array(MAX_CELLS * MAX_BONDS);
  const bondRestAng = new Float32Array(MAX_CELLS * MAX_BONDS);
  const bondPhaseOff = new Float32Array(MAX_CELLS * MAX_BONDS);

  const gridMatter = new Uint32Array(GSIZE * 4);
  const gridEnv = new Float32Array(GSIZE * 4);
  const lbmF = new Float32Array(GSIZE * LBM_Q);
  const lbmMacro = new Float32Array(GSIZE * 4);

  // 1. Seed conserved reef grid + D2Q9 rest equilibrium fluid
  for (let gy = 0; gy < GH; gy++) {
    const depthFrac = gy / (GH - 1);
    for (let gx = 0; gx < GW; gx++) {
      const idx = gy * GW + gx;
      const r = hash3(seed, gx, gy);
      let coral = 0;

      if (cfg.archipelagoWalls) {
        const w1Center = BASIN_WALL_1_X + Math.sin(gy * 0.16) * 1.8;
        const w2Center = BASIN_WALL_2_X + Math.cos(gy * 0.15) * 1.8;
        const inWall1 = Math.abs(gx - w1Center) <= 2.1;
        const inWall2 = Math.abs(gx - w2Center) <= 2.1;
        const gate1 = gy >= 24 && gy <= 36;
        const gate2 = gy >= 48 && gy <= 60;
        if ((inWall1 && !gate1) || (inWall2 && !gate2)) {
          coral = 6 + (r & 3);
        }
        const distFromBot = GH - 1 - gy;
        let floorH = 5;
        if (gx < BASIN_WALL_1_X) {
          floorH = 12 + Math.sin(gx * 0.18) * 3 + Math.exp(-(((gx - 26) / 11) ** 2)) * 10;
        } else if (gx < BASIN_WALL_2_X) {
          floorH = 7 + Math.exp(-(((gx - 80) / 9) ** 2)) * 16 + Math.sin(gx * 0.32) * 2;
        } else {
          floorH = 5 + Math.exp(-(((gx - 134) / 10) ** 2)) * 12;
        }
        if (distFromBot < floorH) {
          const caveL = Math.hypot(gx - 26, gy - (GH - 10)) < 4.5;
          const caveC = Math.hypot(gx - 80, gy - (GH - 9)) < 4.8;
          const caveR = Math.hypot(gx - 134, gy - (GH - 8)) < 4.8;
          if (!caveL && !caveC && !caveR) coral = Math.max(coral, 6 + (r & 3));
        }
      } else if (cfg.initialCoralArch) {
        const xNorm = gx / GW;
        const mound1 = Math.exp(-((xNorm - 0.22) ** 2) / 0.0045) * 18;
        const mound2 = Math.exp(-((xNorm - 0.52) ** 2) / 0.0065) * 24;
        const mound3 = Math.exp(-((xNorm - 0.8) ** 2) / 0.0048) * 19;
        const floorH = 5 + mound1 + mound2 + mound3 + Math.sin(gx * 0.25) * 2;
        const distFromBot = GH - 1 - gy;
        if (distFromBot < floorH) {
          const cave1 = Math.hypot(gx - GW * 0.52, gy - (GH - 10)) < 5.5;
          const cave2 = Math.hypot(gx - GW * 0.22, gy - (GH - 8)) < 4.2;
          if (!cave1 && !cave2) coral = 6 + (r & 3);
        }
      } else if (gy >= GH - 3) {
        coral = 4;
      }

      const nutrient = coral >= CORAL_SOLID_THRESHOLD ? 0 : 1 + (depthFrac > 0.55 ? 1 : 0) + ((r >>> 4) % 2);
      const organics = coral >= CORAL_SOLID_THRESHOLD ? 0 : depthFrac > 0.7 ? 2 + ((r >>> 8) & 1) : (r >>> 8) & 1;

      gridMatter[idx * 4 + 0] = nutrient;
      gridMatter[idx * 4 + 1] = organics;
      gridMatter[idx * 4 + 2] = coral;
      gridMatter[idx * 4 + 3] = 0;

      const bLight = cfg.archipelagoWalls ? (gx < BASIN_WALL_1_X ? 1.2 : gx < BASIN_WALL_2_X ? 0.95 : 0.4) : 1.0;
      const bO2 = cfg.archipelagoWalls && gx >= BASIN_WALL_2_X ? 0.52 : 0.85;
      gridEnv[idx * 4 + 0] = Math.max(0, (1 - depthFrac * 0.88) * cfg.surfaceLight * bLight);
      gridEnv[idx * 4 + 1] = Math.max(0.06, bO2 - depthFrac * 0.65);
      gridEnv[idx * 4 + 2] = 0; // morphA
      gridEnv[idx * 4 + 3] = 0; // morphB

      // D2Q9 equilibrium rho = 1.0, u = (0, 0)
      for (let q = 0; q < LBM_Q; q++) lbmF[idx * LBM_Q + q] = LBM_W[q];
      lbmMacro[idx * 4 + 0] = 0;
      lbmMacro[idx * 4 + 1] = 0;
      lbmMacro[idx * 4 + 2] = 1.0;
      lbmMacro[idx * 4 + 3] = 0;
    }
  }

  // 2. Seed living founder cells with continuous GRN expression!
  let nextSlot = 0;
  let nextLineage = 1;
  const targetCells = Math.min(MAX_CELLS - 512, cfg.initialCells);

  const addBond = (a: number, b: number, restLen: number, parentRelAng: number, phaseOff: number) => {
    const ca = meta[a * 4 + 2];
    const cb = meta[b * 4 + 2];
    if (ca >= MAX_BONDS || cb >= MAX_BONDS) return;
    bondPartner[a * MAX_BONDS + ca] = b;
    bondRestLen[a * MAX_BONDS + ca] = restLen;
    bondRestAng[a * MAX_BONDS + ca] = parentRelAng;
    bondPhaseOff[a * MAX_BONDS + ca] = phaseOff;
    meta[a * 4 + 2] = ca + 1;

    bondPartner[b * MAX_BONDS + cb] = a;
    bondRestLen[b * MAX_BONDS + cb] = restLen;
    bondRestAng[b * MAX_BONDS + cb] = Math.PI;
    bondPhaseOff[b * MAX_BONDS + cb] = -phaseOff;
    meta[b * 4 + 2] = cb + 1;
  };

  let attempts = 0;
  const tmpPhys = new Float32Array(6);
  while (nextSlot < targetCells && attempts < targetCells * 5) {
    attempts++;
    const r0 = hash3(seed, attempts, 101);
    const r1 = hash3(seed, attempts, 211);
    const r2 = hash3(seed, attempts, 307);

    const cx = 64 + ((r0 & 65535) / 65535) * (WORLD_W - 128);
    const cy = 64 + (((r0 >>> 16) & 65535) / 65535) * (WORLD_H - 180);
    const gx = Math.floor(cx / CELL_WORLD_SCALE);
    const gy = Math.floor(cy / CELL_WORLD_SCALE);
    if (gridMatter[(gy * GW + gx) * 4 + 2] >= CORAL_SOLID_THRESHOLD) continue;

    const linId = nextLineage++;
    const depthFrac = cy / WORLD_H;
    const birthBasin = basinOfGridX(gx);
    const g = makeFounderGRN(seed, r1 % 6, depthFrac, birthBasin, preset, linId);
    const enc = encodeMorphogenGenome(g, linId);

    const clusterInitSize = cfg.primordialOnly ? 1 : Math.min(targetCells - nextSlot, 3 + (r2 % 5));
    const baseAngle = ((r1 >>> 16) / 65535) * Math.PI * 2;
    const prevSlots: number[] = [];

    for (let k = 0; k < clusterInitSize; k++) {
      const slot = nextSlot++;
      const cleaveRad = ((g.cleaveAngleDeg * Math.PI) / 180) * (g.symmetryMirror && k % 2 === 1 ? -1 : 1);
      let px = cx, py = cy, ang = baseAngle;
      let parentSlot = -1;
      let parentRelAng = cleaveRad;
      if (k > 0 && prevSlots.length > 0) {
        parentSlot = g.cleaveAngleDeg >= 96 ? prevSlots[0] : prevSlots[prevSlots.length - 1];
        const pAng = state[parentSlot * 4 + 1];
        parentRelAng = g.cleaveAngleDeg >= 96 ? k * ((g.cleaveAngleDeg * Math.PI) / 180) : cleaveRad;
        ang = wrapAngle(pAng + parentRelAng);
        px = Math.max(24, Math.min(WORLD_W - 24, posVel[parentSlot * 4 + 0] + Math.cos(ang) * g.bondRestLen));
        py = Math.max(24, Math.min(WORLD_H - 48, posVel[parentSlot * 4 + 1] + Math.sin(ang) * g.bondRestLen));
      }

      const cgx = Math.max(0, Math.min(GW - 1, Math.floor(px / CELL_WORLD_SCALE)));
      const cgy = Math.max(0, Math.min(GH - 1, Math.floor(py / CELL_WORLD_SCALE)));
      const cEnvOff = (cgy * GW + cgx) * 4;
      const pol = Math.pow(g.polDecay, k);
      const degApprox = k === 0 ? Math.min(2, clusterInitSize - 1) : k === clusterInitSize - 1 ? 1 : 2;
      const initInputs: [number, number, number, number, number, number] = [
        gridEnv[cEnvOff + 0] * 2 - 1,
        gridEnv[cEnvOff + 1] * 2 - 1,
        k === 0 ? 0.35 : -0.25,
        (degApprox - 1.5) * 0.5 + (pol - 0.5),
        0,
        0.1,
      ];
      const uniformPrev: [number, number, number, number, number, number] = [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];
      evaluateGRN(enc, 0, initInputs, uniformPrev, tmpPhys, 0);
      // Run 3 quick developmental relaxation passes so founders begin differentiated!
      for (let stepR = 0; stepR < 3; stepR++) {
        evaluateGRN(
          enc,
          0,
          initInputs,
          [tmpPhys[0], tmpPhys[1], tmpPhys[2], tmpPhys[3], tmpPhys[4], tmpPhys[5]],
          tmpPhys,
          0,
        );
      }
      const dom = dominantPhysAxis([tmpPhys[0], tmpPhys[1], tmpPhys[2], tmpPhys[3], tmpPhys[4], tmpPhys[5]]);

      posVel[slot * 4 + 0] = px;
      posVel[slot * 4 + 1] = py;
      posVel[slot * 4 + 2] = 0;
      posVel[slot * 4 + 3] = 0;

      state[slot * 4 + 0] = 90 + (r2 & 31);
      state[slot * 4 + 1] = ang;
      state[slot * 4 + 2] = k * g.phaseLag;
      state[slot * 4 + 3] = 0;

      physA[slot * 4 + 0] = tmpPhys[0];
      physA[slot * 4 + 1] = tmpPhys[1];
      physA[slot * 4 + 2] = tmpPhys[2];
      physA[slot * 4 + 3] = tmpPhys[3];
      physB[slot * 4 + 0] = tmpPhys[4];
      physB[slot * 4 + 1] = tmpPhys[5];
      physB[slot * 4 + 2] = pol;
      physB[slot * 4 + 3] = 0;

      meta[slot * 4 + 0] = (1 | (dom << 1) | (g.kinKey << 8) | (0 << 16)) >>> 0;
      meta[slot * 4 + 1] = linId;
      meta[slot * 4 + 2] = 0;
      meta[slot * 4 + 3] = (((birthBasin & 3) << 2) | (128 << 4)) >>> 0; // excByte 128 = 0.0 signed!

      for (let w = 0; w < GENOME_WORDS; w++) genome[slot * GENOME_WORDS + w] = enc[w];

      if (parentSlot >= 0 && !cfg.primordialOnly) {
        addBond(parentSlot, slot, g.bondRestLen, parentRelAng, g.phaseLag);
      }
      prevSlots.push(slot);
    }
  }

  let totalMatter = nextSlot;
  for (let i = 0; i < GSIZE; i++) {
    totalMatter += gridMatter[i * 4 + 0] + gridMatter[i * 4 + 1] + gridMatter[i * 4 + 2];
  }

  return {
    posVel,
    state,
    meta,
    physA,
    physB,
    genome,
    bondPartner,
    bondRestLen,
    bondRestAng,
    bondPhaseOff,
    gridMatter,
    gridEnv,
    lbmF,
    lbmMacro,
    totalMatter,
    tick: 0,
  };
}

export function computeTotalMatter(buf: MorphogenStateBuffers): {
  total: number;
  alive: number;
  nutrient: number;
  organics: number;
  coral: number;
} {
  let alive = 0;
  for (let i = 0; i < MAX_CELLS; i++) {
    if ((buf.meta[i * 4] & 1) === 1) alive++;
  }
  let nutrient = 0, organics = 0, coral = 0;
  for (let i = 0; i < GSIZE; i++) {
    nutrient += buf.gridMatter[i * 4 + 0];
    organics += buf.gridMatter[i * 4 + 1];
    coral += buf.gridMatter[i * 4 + 2];
  }
  return { total: alive + nutrient + organics + coral, alive, nutrient, organics, coral };
}

export function captureEraArchive(buf: MorphogenStateBuffers): EraGenomeArchive {
  const genomes: Uint32Array[] = [];
  const aliveIdx: number[] = [];
  for (let i = 0; i < MAX_CELLS; i++) {
    if ((buf.meta[i * 4] & 1) === 1) aliveIdx.push(i);
  }
  const step = Math.max(1, Math.floor(aliveIdx.length / 64));
  for (let k = 0; k < aliveIdx.length && genomes.length < 64; k += step) {
    const c = aliveIdx[k];
    genomes.push(buf.genome.slice(c * GENOME_WORDS, c * GENOME_WORDS + GENOME_WORDS));
  }
  return { tick: buf.tick, genomes };
}

/** Shared continuous physiology, organ-differentiation, LBM vorticity & shadow-selection analyzer! */
export function computeMorphogenMetrics(
  buf: MorphogenStateBuffers,
  counters: {
    births: number;
    deaths: number;
    bites: number;
    calcifications: number;
    crossLinks?: number;
    holobionts?: number;
    geneDups?: number;
  },
  freeSlotsOverride?: number,
): MorphogenMetrics {
  const counts = computeTotalMatter(buf);
  const physSum: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  const basinCounts: [number, number, number] = [0, 0, 0];
  let totalBondEndpoints = 0,
    holobiontEndpoints = 0,
    anchoredCells = 0,
    activeCpgCells = 0,
    basinInvasions = 0,
    maxGen = 0;

  const seen = new Uint8Array(MAX_CELLS);
  let clusterCount = 0,
    maxClusterSize = 0,
    multiCells = 0,
    multiClusters = 0;
  let elongSum = 0,
    speedSum = 0,
    organDivSum = 0;
  const morphoBins = new Set<number>();
  const q: number[] = [];
  const sampleAlive: number[] = [];
  const sampleBasins: number[] = [];

  for (let i = 0; i < MAX_CELLS; i++) {
    const m0 = buf.meta[i * 4];
    if ((m0 & 1) === 0) continue;
    const gx = Math.max(0, Math.min(GW - 1, Math.floor(buf.posVel[i * 4 + 0] / CELL_WORLD_SCALE)));
    const curBasin = basinOfGridX(gx);
    basinCounts[curBasin]++;
    const flags = buf.meta[i * 4 + 3];
    const bc = buf.meta[i * 4 + 2];
    if ((flags & 2) !== 0) anchoredCells++;
    const excSigned = (((flags >>> 4) & 255) - 128) / 127;
    if (bc >= 1 && Math.abs(excSigned) > 0.25) activeCpgCells++;
    const origBasin = (flags >>> 2) & 3;
    if (origBasin <= 2 && origBasin !== curBasin) basinInvasions++;

    if (sampleAlive.length < 96) {
      sampleAlive.push(i);
      sampleBasins.push(curBasin);
    }

    physSum[0] += buf.physA[i * 4 + 0];
    physSum[1] += buf.physA[i * 4 + 1];
    physSum[2] += buf.physA[i * 4 + 2];
    physSum[3] += buf.physA[i * 4 + 3];
    physSum[4] += buf.physB[i * 4 + 0];
    physSum[5] += buf.physB[i * 4 + 1];

    const gen = (m0 >>> 16) & 0xffff;
    if (gen > maxGen) maxGen = gen;

    const linI = buf.meta[i * 4 + 1];
    for (let k = 0; k < bc; k++) {
      const v = buf.bondPartner[i * MAX_BONDS + k];
      if (v >= 0 && v < MAX_CELLS && (buf.meta[v * 4] & 1) === 1) {
        totalBondEndpoints++;
        if (buf.meta[v * 4 + 1] !== linI) holobiontEndpoints++;
      }
    }

    if (!seen[i]) {
      clusterCount++;
      seen[i] = 1;
      q.length = 0;
      q.push(i);
      let head = 0;
      let cx = 0, cy = 0, vx = 0, vy = 0;
      const cPhys = [0, 0, 0, 0, 0, 0];
      let cEdgeEndpoints = 0, cAnchored = 0;
      while (head < q.length) {
        const u = q[head++];
        if ((buf.meta[u * 4 + 3] & 2) !== 0) cAnchored++;
        cx += buf.posVel[u * 4 + 0];
        cy += buf.posVel[u * 4 + 1];
        vx += buf.posVel[u * 4 + 2];
        vy += buf.posVel[u * 4 + 3];
        cPhys[0] += buf.physA[u * 4 + 0];
        cPhys[1] += buf.physA[u * 4 + 1];
        cPhys[2] += buf.physA[u * 4 + 2];
        cPhys[3] += buf.physA[u * 4 + 3];
        cPhys[4] += buf.physB[u * 4 + 0];
        cPhys[5] += buf.physB[u * 4 + 1];
        const ubc = buf.meta[u * 4 + 2];
        for (let k = 0; k < ubc; k++) {
          const v = buf.bondPartner[u * MAX_BONDS + k];
          if (v >= 0 && v < MAX_CELLS && (buf.meta[v * 4] & 1) === 1) {
            cEdgeEndpoints++;
            if (!seen[v]) {
              seen[v] = 1;
              q.push(v);
            }
          }
        }
      }
      const sz = q.length;
      if (sz > maxClusterSize) maxClusterSize = sz;
      if (sz >= 3) {
        multiCells += sz;
        multiClusters++;
        const mcx = cx / sz;
        const mcy = cy / sz;
        const elong = computeClusterElongation(buf, q, mcx, mcy);
        const spd = Math.hypot(vx / sz, vy / sz);
        const hasLoop = Math.floor(cEdgeEndpoints / 2) - sz + 1 > 0 ? 1 : 0;

        // Continuous intra-body organ differentiation: mean L1 distance from cluster mean physiology!
        const mp = cPhys.map((v) => v / sz);
        let l1Sum = 0;
        for (let t = 0; t < sz; t++) {
          const u = q[t];
          l1Sum +=
            Math.abs(buf.physA[u * 4 + 0] - mp[0]) +
            Math.abs(buf.physA[u * 4 + 1] - mp[1]) +
            Math.abs(buf.physA[u * 4 + 2] - mp[2]) +
            Math.abs(buf.physA[u * 4 + 3] - mp[3]) +
            Math.abs(buf.physB[u * 4 + 0] - mp[4]) +
            Math.abs(buf.physB[u * 4 + 1] - mp[5]);
        }
        const orgDiv = Math.min(1, (l1Sum / sz) * 0.5);
        elongSum += elong;
        speedSum += spd;
        organDivSum += orgDiv;

        const dom1 = dominantPhysAxis([mp[0], mp[1], mp[2], mp[3], mp[4], mp[5]]);
        const sizeBin = sz < 6 ? 0 : sz < 12 ? 1 : sz < 24 ? 2 : 3;
        const elongBin = elong < 1.5 ? 0 : elong < 2.4 ? 1 : 2;
        const orgBin = orgDiv < 0.14 ? 0 : orgDiv < 0.30 ? 1 : 2;
        morphoBins.add(
          (hasLoop << 11) |
            ((cAnchored > 0 ? 1 : 0) << 10) |
            (sizeBin << 8) |
            (elongBin << 6) |
            (orgBin << 4) |
            (dom1 & 7),
        );
      }
    }
  }

  const meanPhys: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  let physEntropy = 0;
  if (counts.alive > 0) {
    for (let k = 0; k < 6; k++) {
      meanPhys[k] = physSum[k] / counts.alive;
      if (meanPhys[k] > 1e-6) physEntropy -= meanPhys[k] * Math.log2(meanPhys[k]);
    }
  }

  let o2Sum = 0, peakVorticity = 0, speedLbmSum = 0, rhoSum = 0, fluidNodes = 0;
  for (let i = 0; i < GSIZE; i++) {
    o2Sum += buf.gridEnv[i * 4 + 1];
    if (buf.gridMatter[i * 4 + 2] < CORAL_SOLID_THRESHOLD) {
      fluidNodes++;
      const ux = buf.lbmMacro[i * 4 + 0];
      const uy = buf.lbmMacro[i * 4 + 1];
      const rho = buf.lbmMacro[i * 4 + 2];
      const vort = Math.abs(buf.lbmMacro[i * 4 + 3]);
      if (vort > peakVorticity) peakVorticity = vort;
      speedLbmSum += Math.hypot(ux, uy);
      rhoSum += rho;
    }
  }

  // Full 352-bit functional (g[0..10]) vs 32-bit strictly neutral shadow (g[11]) diversity + speciation divergence!
  let funcDistSum = 0, shadowDistSum = 0, pairs = 0;
  let sameBasinSum = 0, sameBasinPairs = 0, diffBasinSum = 0, diffBasinPairs = 0;
  const nS = sampleAlive.length;
  for (let a = 0; a < nS; a++) {
    const ia = sampleAlive[a];
    const ba = sampleBasins[a];
    const offA = ia * GENOME_WORDS;
    const sa = buf.genome[offA + 11];
    for (let b = a + 1; b < nS; b += 2) {
      const ib = sampleAlive[b];
      const offB = ib * GENOME_WORDS;
      let bitDiff = 0;
      for (let w = 0; w < 11; w++) bitDiff += popcount32(buf.genome[offA + w] ^ buf.genome[offB + w]);
      const fDiff = bitDiff / 352;
      funcDistSum += fDiff;
      shadowDistSum += popcount32(sa ^ buf.genome[offB + 11]) / 32;
      pairs++;
      if (ba === sampleBasins[b]) {
        sameBasinSum += fDiff;
        sameBasinPairs++;
      } else {
        diffBasinSum += fDiff;
        diffBasinPairs++;
      }
    }
  }
  const funcDiversity = pairs > 0 ? funcDistSum / pairs : 0;
  const shadowDiversity = pairs > 0 ? shadowDistSum / pairs : 0;
  const selectionRatio = shadowDiversity > 0.005 ? funcDiversity / shadowDiversity : 1;
  const basinDivergence =
    sameBasinPairs > 0 && diffBasinPairs > 0 ? diffBasinSum / diffBasinPairs - sameBasinSum / sameBasinPairs : 0;

  const totalBonds = Math.floor(totalBondEndpoints / 2);
  const closedLoops = Math.max(0, totalBonds - counts.alive + clusterCount);

  return {
    tick: buf.tick,
    aliveCells: counts.alive,
    freeSlots: freeSlotsOverride ?? MAX_CELLS - counts.alive,
    clusterCount,
    maxClusterSize,
    meanClusterSize: clusterCount > 0 ? counts.alive / clusterCount : 0,
    multiFrac: counts.alive > 0 ? multiCells / counts.alive : 0,
    totalBonds,
    maxGeneration: maxGen,
    nutrientTotal: counts.nutrient,
    organicsTotal: counts.organics,
    coralTotal: counts.coral,
    totalMatter: buf.totalMatter,
    matterResidual: counts.total - buf.totalMatter,
    meanO2: o2Sum / GSIZE,
    meanPhys,
    physEntropy,
    meanElongation: multiClusters > 0 ? elongSum / multiClusters : 1.0,
    meanClusterSpeed: multiClusters > 0 ? speedSum / multiClusters : 0,
    organDiversity: multiClusters > 0 ? organDivSum / multiClusters : 0,
    morphoDiversity: morphoBins.size,
    closedLoops,
    anchoredCells,
    holobiontBonds: Math.floor(holobiontEndpoints / 2),
    activeCpgCells,
    peakVorticity,
    meanFluidSpeed: fluidNodes > 0 ? speedLbmSum / fluidNodes : 0,
    fluidMassResidual: fluidNodes > 0 ? Math.abs(rhoSum / fluidNodes - 1.0) : 0,
    basinCounts,
    basinInvasions,
    basinDivergence,
    funcDiversity,
    shadowDiversity,
    selectionRatio,
    births: counters.births,
    deaths: counters.deaths,
    bites: counters.bites,
    calcifications: counters.calcifications,
    crossLinks: counters.crossLinks ?? 0,
    holobionts: counters.holobionts ?? 0,
    geneDups: counters.geneDups ?? 0,
  };
}

export function inspectClusterAtCell(buf: MorphogenStateBuffers, startCell: number): ClusterSummary | null {
  if (startCell < 0 || startCell >= MAX_CELLS || (buf.meta[startCell * 4] & 1) === 0) return null;
  const visited = new Map<number, number>();
  visited.set(startCell, 0);
  const cells = [startCell];
  let bondEdges = 0, anchoredCount = 0;
  const lineages = new Set<number>();
  const pSum: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  let eSum = 0, xSum = 0, ySum = 0, vxSum = 0, vySum = 0, maxGen = 0;

  for (let head = 0; head < cells.length; head++) {
    const u = cells[head];
    const m0 = buf.meta[u * 4];
    const gen = (m0 >>> 16) & 0xffff;
    if (gen > maxGen) maxGen = gen;
    if ((buf.meta[u * 4 + 3] & 2) !== 0) anchoredCount++;
    lineages.add(buf.meta[u * 4 + 1]);
    pSum[0] += buf.physA[u * 4 + 0];
    pSum[1] += buf.physA[u * 4 + 1];
    pSum[2] += buf.physA[u * 4 + 2];
    pSum[3] += buf.physA[u * 4 + 3];
    pSum[4] += buf.physB[u * 4 + 0];
    pSum[5] += buf.physB[u * 4 + 1];
    eSum += buf.state[u * 4];
    xSum += buf.posVel[u * 4];
    ySum += buf.posVel[u * 4 + 1];
    vxSum += buf.posVel[u * 4 + 2];
    vySum += buf.posVel[u * 4 + 3];

    const bc = buf.meta[u * 4 + 2];
    for (let k = 0; k < bc; k++) {
      const v = buf.bondPartner[u * MAX_BONDS + k];
      if (v >= 0 && v < MAX_CELLS && (buf.meta[v * 4] & 1) === 1) {
        bondEdges++;
        if (!visited.has(v)) {
          visited.set(v, cells.length);
          cells.push(v);
        }
      }
    }
  }

  const sz = cells.length;
  const cx = xSum / sz;
  const cy = ySum / sz;
  const bondCount = Math.floor(bondEdges / 2);
  const cycleCount = Math.max(0, bondCount - sz + 1);
  const elongation = computeClusterElongation(buf, cells, cx, cy);
  const speed = Math.hypot(vxSum / sz, vySum / sz);
  const meanPhys: [number, number, number, number, number, number] = [
    pSum[0] / sz, pSum[1] / sz, pSum[2] / sz, pSum[3] / sz, pSum[4] / sz, pSum[5] / sz,
  ];
  let l1Sum = 0;
  for (const u of cells) {
    l1Sum +=
      Math.abs(buf.physA[u * 4 + 0] - meanPhys[0]) +
      Math.abs(buf.physA[u * 4 + 1] - meanPhys[1]) +
      Math.abs(buf.physA[u * 4 + 2] - meanPhys[2]) +
      Math.abs(buf.physA[u * 4 + 3] - meanPhys[3]) +
      Math.abs(buf.physB[u * 4 + 0] - meanPhys[4]) +
      Math.abs(buf.physB[u * 4 + 1] - meanPhys[5]);
  }
  const organDiversity = Math.min(1, (l1Sum / sz) * 0.5);

  const nodes: ClusterNodeSchematic[] = cells.map((u) => {
    const neighbors: number[] = [];
    const bc = buf.meta[u * 4 + 2];
    for (let k = 0; k < bc; k++) {
      const v = buf.bondPartner[u * MAX_BONDS + k];
      if (visited.has(v)) neighbors.push(v);
    }
    const fl = buf.meta[u * 4 + 3];
    const p: [number, number, number, number, number, number] = [
      buf.physA[u * 4 + 0], buf.physA[u * 4 + 1], buf.physA[u * 4 + 2],
      buf.physA[u * 4 + 3], buf.physB[u * 4 + 0], buf.physB[u * 4 + 1],
    ];
    return {
      id: u,
      dx: buf.posVel[u * 4 + 0] - cx,
      dy: buf.posVel[u * 4 + 1] - cy,
      phys: p,
      domAxis: dominantPhysAxis(p),
      polarity: buf.physB[u * 4 + 2],
      angle: buf.state[u * 4 + 1],
      anchored: (fl & 2) !== 0,
      exc: (((fl >>> 4) & 255) - 128) / 127,
      lineageId: buf.meta[u * 4 + 1],
      neighbors,
    };
  });

  const g = decodeMorphogenGenome(buf.genome, startCell * GENOME_WORDS);
  const curBasin = basinOfGridX(Math.max(0, Math.min(GW - 1, Math.floor(cx / CELL_WORLD_SCALE))));
  const origBasin = Math.min(2, (buf.meta[startCell * 4 + 3] >>> 2) & 3);

  return {
    rootCell: startCell,
    cellIndices: cells,
    size: sz,
    bondCount,
    cycleCount,
    anchoredCount,
    lineageCount: lineages.size,
    originBasin: origBasin,
    currentBasin: curBasin,
    meanPhys,
    organDiversity,
    meanEnergy: eSum / sz,
    maxGen,
    lineageId: buf.meta[startCell * 4 + 1],
    centerX: cx,
    centerY: cy,
    speed,
    elongation,
    nodes,
    genome: g,
    archetypeName: classifyContinuousCluster(sz, meanPhys, organDiversity, elongation, cycleCount, anchoredCount, lineages.size),
  };
}

/** Exact conserved CPU reference engine with full D2Q9 LBM Navier-Stokes solver & 6×6 GRN! */
export function createMorphogenCpuEngine(seed: number, preset: MorphogenPreset) {
  const cfg = MORPHOGEN_PRESETS[preset];
  const buf = createInitialMorphogenState(seed, preset);

  const cellHead = new Int32Array(GSIZE);
  const cellNext = new Int32Array(MAX_CELLS);
  const gridNextN = new Uint32Array(GSIZE);
  const gridNextO = new Uint32Array(GSIZE);
  const envNextO2 = new Float32Array(GSIZE);
  const envNextMA = new Float32Array(GSIZE);
  const envNextMB = new Float32Array(GSIZE);
  const o2EmitBuf = new Float32Array(GSIZE);
  const mAEmitBuf = new Float32Array(GSIZE);
  const mBEmitBuf = new Float32Array(GSIZE);

  // D2Q9 LBM scratch buffers + Immersed Boundary cell coupling accumulators
  const lbmNext = new Float32Array(GSIZE * LBM_Q);
  const ibSolid = new Float32Array(GSIZE);
  const ibForceX = new Float32Array(GSIZE);
  const ibForceY = new Float32Array(GSIZE);
  const ibCellVx = new Float32Array(GSIZE);
  const ibCellVy = new Float32Array(GSIZE);
  const ibCount = new Float32Array(GSIZE);

  const forceX = new Float32Array(MAX_CELLS);
  const forceY = new Float32Array(MAX_CELLS);
  const torqueSum = new Float32Array(MAX_CELLS);
  const phaseDelta = new Float32Array(MAX_CELLS);
  const energyDelta = new Float32Array(MAX_CELLS);
  const damageTaken = new Float32Array(MAX_CELLS);
  const preyAvailE = new Float32Array(MAX_CELLS);
  const tearMarked = new Uint8Array(MAX_CELLS);
  const proposeBond = new Int32Array(MAX_CELLS).fill(-1);
  const excNext = new Float32Array(MAX_CELLS);
  const polNext = new Float32Array(MAX_CELLS);
  const freeStack = new Int32Array(MAX_CELLS);
  const aliveAtStart = new Uint8Array(MAX_CELLS);
  const tmpPhysOut = new Float32Array(6);
  const tmpChildG = new Uint32Array(GENOME_WORDS);
  let freeTop = 0;

  for (let i = MAX_CELLS - 1; i >= 0; i--) {
    if ((buf.meta[i * 4] & 1) === 0) freeStack[freeTop++] = i;
  }

  let births = 0, deaths = 0, bites = 0, calcifications = 0, crossLinks = 0, holobionts = 0, geneDups = 0;
  let mutationScale = 1;
  let lightOverride = 1;
  let epochKind: MorphogenEpochKind = "none";
  let epochRemaining = 0;
  const jets: Array<{ x: number; y: number; fx: number; fy: number; swirl: boolean; ttl: number }> = [];
  const history: MorphogenHistoryPoint[] = [];

  function removeBondOneSide(u: number, partner: number) {
    const bc = buf.meta[u * 4 + 2];
    for (let k = 0; k < bc; k++) {
      if (buf.bondPartner[u * MAX_BONDS + k] === partner) {
        const last = bc - 1;
        if (k !== last) {
          buf.bondPartner[u * MAX_BONDS + k] = buf.bondPartner[u * MAX_BONDS + last];
          buf.bondRestLen[u * MAX_BONDS + k] = buf.bondRestLen[u * MAX_BONDS + last];
          buf.bondRestAng[u * MAX_BONDS + k] = buf.bondRestAng[u * MAX_BONDS + last];
          buf.bondPhaseOff[u * MAX_BONDS + k] = buf.bondPhaseOff[u * MAX_BONDS + last];
        }
        buf.bondPartner[u * MAX_BONDS + last] = -1;
        buf.meta[u * 4 + 2] = last;
        return;
      }
    }
  }

  function severBond(u: number, v: number) {
    removeBondOneSide(u, v);
    removeBondOneSide(v, u);
  }

  function isBonded(u: number, v: number): boolean {
    const bc = buf.meta[u * 4 + 2];
    for (let k = 0; k < bc; k++) if (buf.bondPartner[u * MAX_BONDS + k] === v) return true;
    return false;
  }

  function addBondSymmetric(u: number, v: number, restLen: number, uRelAng: number, vRelAng: number, phaseOff: number) {
    const cu = buf.meta[u * 4 + 2];
    const cv = buf.meta[v * 4 + 2];
    if (cu >= MAX_BONDS || cv >= MAX_BONDS || isBonded(u, v)) return false;
    buf.bondPartner[u * MAX_BONDS + cu] = v;
    buf.bondRestLen[u * MAX_BONDS + cu] = restLen;
    buf.bondRestAng[u * MAX_BONDS + cu] = uRelAng;
    buf.bondPhaseOff[u * MAX_BONDS + cu] = phaseOff;
    buf.meta[u * 4 + 2] = cu + 1;

    buf.bondPartner[v * MAX_BONDS + cv] = u;
    buf.bondRestLen[v * MAX_BONDS + cv] = restLen;
    buf.bondRestAng[v * MAX_BONDS + cv] = vRelAng;
    buf.bondPhaseOff[v * MAX_BONDS + cv] = -phaseOff;
    buf.meta[v * 4 + 2] = cv + 1;
    return true;
  }

  /** Mutate 352 functional bits (g[0..10]) + Ohno gene-duplication row copy, AND isolated neutral shadow g[11]! */
  function mutateGenomeInto(parentOff: number, dst: Uint32Array, r: number): boolean {
    for (let w = 0; w < GENOME_WORDS; w++) dst[w] = buf.genome[parentOff + w];
    if (mutationScale <= 0) return false;
    let didDup = false;
    const tries = mutationScale >= 2 ? 3 : 1;
    for (let pass = 0; pass < tries; pass++) {
      const h = pass === 0 ? r : hashU32(r ^ Math.imul(pass, 0x9e3779b9));
      // Structural g0..g2 bit flips
      if ((h & 3) === 0) dst[0] = (dst[0] ^ (1 << ((h >>> 2) & 31))) >>> 0;
      if (((h >>> 8) & 3) === 0) dst[1] = (dst[1] ^ (1 << ((h >>> 10) & 31))) >>> 0;
      const h2 = hashU32(h ^ 0x6c8e9cf5);
      if ((h2 & 3) === 0) dst[2] = (dst[2] ^ (1 << ((h2 >>> 2) % 26))) >>> 0;
      // GRN weight perturbation (mutates 2 nibbles in g3..g10 per pass!)
      const hGrn = hashU32(h ^ 0x3c6ef372);
      if ((hGrn & 1) === 0) {
        const nib = 24 + ((hGrn >>> 2) % 50);
        const cur = getGenomeNib(dst, 0, nib);
        const delta = ((hGrn >>> 10) & 1) === 0 ? 1 : -1;
        setGenomeNib(dst, 0, nib, Math.max(1, Math.min(15, cur + delta)));
      }
      // Rare Ohno gene duplication (~1/16 births): copies one GRN output row onto another + perturbs!
      if (((hGrn >>> 16) & 15) === 0) {
        const srcRow = (hGrn >>> 20) % 6;
        const dstRow = (hGrn >>> 24) % 6;
        if (srcRow !== dstRow) {
          for (let col = 0; col < 6; col++) {
            const v = getGenomeNib(dst, 0, 24 + srcRow * 6 + col);
            setGenomeNib(dst, 0, 24 + dstRow * 6 + col, v);
          }
          didDup = true;
        }
      }
      // Strictly isolated neutral shadow word g[11] (matched per-word mutation rate, independent RNG!)
      const hShadow = hashU32(h ^ 0xa5a55a5a);
      if ((hShadow & 3) === 0) dst[11] = (dst[11] ^ (1 << ((hShadow >>> 2) & 31))) >>> 0;
    }
    return didDup;
  }

  function killCell(i: number) {
    if ((buf.meta[i * 4] & 1) === 0) return;
    const pShell = buf.physA[i * 4 + 3];
    const gx = Math.max(0, Math.min(GW - 1, Math.floor(buf.posVel[i * 4] / CELL_WORLD_SCALE)));
    const gy = Math.max(0, Math.min(GH - 1, Math.floor(buf.posVel[i * 4 + 1] / CELL_WORLD_SCALE)));
    const gIdx = gy * GW + gx;

    while (buf.meta[i * 4 + 2] > 0) {
      const p = buf.bondPartner[i * MAX_BONDS];
      if (p >= 0) severBond(i, p);
      else buf.meta[i * 4 + 2] = 0;
    }

    buf.meta[i * 4 + 0] = 0;
    buf.meta[i * 4 + 3] = 0;
    buf.state[i * 4 + 0] = 0;
    freeStack[freeTop++] = i;
    deaths++;

    // Continuous shell calcification: high aragonite expression calcifies into solid coral rock!
    if (pShell >= 0.34 && gy >= Math.floor(GH * 0.25)) {
      buf.gridMatter[gIdx * 4 + 2]++;
      calcifications++;
    } else {
      buf.gridMatter[gIdx * 4 + 1]++;
    }
  }

  function step() {
    buf.tick++;
    const tk = buf.tick;
    const season = Math.sin((tk / 3600) * Math.PI * 2);
    const dayPhase = Math.sin((tk / 960) * Math.PI * 2);
    const epochLightMult = epochKind === "solar_bleach" ? 1.55 : epochKind === "vent_eruption" ? 0.72 : 1.0;
    const epochVentMult = epochKind === "vent_eruption" ? 2.4 : 1.0;
    const epochFlowMult = epochKind === "vortex_storm" ? 2.6 : 1.0;
    const sunSurf = Math.max(
      0.14,
      (0.68 + 0.32 * dayPhase) * (1 + 0.14 * season) * cfg.surfaceLight * lightOverride * epochLightMult,
    );
    const effVent = cfg.ventStrength * (1 - 0.18 * season) * epochVentMult;
    const effFlow = cfg.flowDrive * epochFlowMult;

    for (let e = jets.length - 1; e >= 0; e--) {
      jets[e].ttl--;
      jets[e].fx *= 0.94;
      jets[e].fy *= 0.94;
      if (jets[e].ttl <= 0) jets.splice(e, 1);
    }

    // 1. Spatial hash + Immersed-Boundary membrane solidity & cell velocity deposition
    cellHead.fill(-1);
    aliveAtStart.fill(0);
    ibSolid.fill(0);
    ibCellVx.fill(0);
    ibCellVy.fill(0);
    ibCount.fill(0);
    for (let i = 0; i < GSIZE; i++) buf.gridMatter[i * 4 + 3] = 0;

    for (let i = 0; i < MAX_CELLS; i++) {
      if ((buf.meta[i * 4] & 1) === 0) continue;
      aliveAtStart[i] = 1;
      const gx = Math.max(0, Math.min(GW - 1, Math.floor(buf.posVel[i * 4] / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(buf.posVel[i * 4 + 1] / CELL_WORLD_SCALE)));
      const gIdx = gy * GW + gx;
      cellNext[i] = cellHead[gIdx];
      cellHead[gIdx] = i;
      buf.gridMatter[gIdx * 4 + 3]++;

      // Continuous membrane impermeability: armored shells seal tighter than soft tissue!
      const shell = buf.physA[i * 4 + 3];
      ibSolid[gIdx] = Math.min(0.9, ibSolid[gIdx] + 0.34 + shell * 0.38);
      ibCellVx[gIdx] += buf.posVel[i * 4 + 2] * WORLD_TO_LBM_VEL; // unified velocity conversion!
      ibCellVy[gIdx] += buf.posVel[i * 4 + 3] * WORLD_TO_LBM_VEL;
      ibCount[gIdx] += 1;
    }

    // 2. REAL D2Q9 LATTICE-BOLTZMANN NAVIER-STOKES STEP (Collision + Guo Forcing + Immersed-Boundary + Streaming!)
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const idx = gy * GW + gx;
        const fBase = idx * LBM_Q;
        const coral = buf.gridMatter[idx * 4 + 2];
        if (coral >= CORAL_SOLID_THRESHOLD) {
          // Solid coral: no-slip bounce-back handled during pull-streaming!
          for (let q = 0; q < LBM_Q; q++) lbmNext[fBase + q] = buf.lbmF[fBase + q];
          buf.lbmMacro[idx * 4 + 0] = 0;
          buf.lbmMacro[idx * 4 + 1] = 0;
          buf.lbmMacro[idx * 4 + 2] = 1.0;
          continue;
        }

        // Pull-streaming with exact no-slip bounce-back on world walls & solid coral!
        let rho = 0, mx = 0, my = 0;
        const fIn = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (let q = 0; q < LBM_Q; q++) {
          const sx = gx - LBM_EX[q];
          const sy = gy - LBM_EY[q];
          let fq: number;
          if (sx < 0 || sx >= GW || sy < 0 || sy >= GH) {
            fq = buf.lbmF[fBase + LBM_OPP[q]];
          } else {
            const sIdx = sy * GW + sx;
            if (buf.gridMatter[sIdx * 4 + 2] >= CORAL_SOLID_THRESHOLD) {
              fq = buf.lbmF[fBase + LBM_OPP[q]];
            } else {
              fq = buf.lbmF[sIdx * LBM_Q + q];
            }
          }
          fIn[q] = fq;
          rho += fq;
          mx += fq * LBM_EX[q];
          my += fq * LBM_EY[q];
        }
        const rhoSafe = Math.max(0.2, rho);

        // Environmental Navier-Stokes body forces: reef circulation + hydrothermal buoyancy plumes + storm + interactive jets + cell muscle forcing!
        const basin = basinOfGridX(gx);
        const bFlow = cfg.archipelagoWalls ? (basin === 0 ? 0.55 : basin === 1 ? 1.8 : 0.85) : 1.0;
        const bVent = cfg.archipelagoWalls ? (basin === 0 ? 0.35 : basin === 1 ? 0.9 : 2.2) : 1.0;
        let Fx = Math.sin(gy * 0.085 + tk * 0.005) * 0.0014 * effFlow * bFlow + ibForceX[idx];
        let Fy = Math.cos(gx * 0.075 + tk * 0.004) * 0.0006 * effFlow * bFlow + ibForceY[idx];
        ibForceX[idx] = 0;
        ibForceY[idx] = 0;

        // Hydrothermal plume buoyancy jets above the 3 abyssal vents!
        if (gy > GH - 26 && (Math.abs(gx - 34) < 4 || Math.abs(gx - 84) < 5 || Math.abs(gx - 130) < 5)) {
          Fy -= 0.0045 * effVent * bVent;
        }
        // Archipelago coral-gate jet propulsion (pushes gentle cross-basin circulation through the arches!)
        if (cfg.archipelagoWalls) {
          if (Math.abs(gx - BASIN_WALL_1_X) <= 3 && gy >= 24 && gy <= 36) Fx += Math.sin(tk * 0.004) * 0.0042 * effFlow;
          if (Math.abs(gx - BASIN_WALL_2_X) <= 3 && gy >= 48 && gy <= 60) Fx -= Math.cos(tk * 0.0035) * 0.0042 * effFlow;
        }
        if (epochKind === "vortex_storm") {
          Fx += Math.sin(gy * 0.14 + tk * 0.08) * 0.0042;
          Fy += Math.cos(gx * 0.12 - tk * 0.06) * 0.0034;
        }
        const wx = (gx + 0.5) * CELL_WORLD_SCALE;
        const wy = (gy + 0.5) * CELL_WORLD_SCALE;
        for (const jt of jets) {
          const dx = wx - jt.x;
          const dy = wy - jt.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 240 * 240 && d2 > 4) {
            const fall = 1 - d2 / (240 * 240);
            if (jt.swirl) {
              const inv = 1 / Math.sqrt(d2);
              Fx += -dy * inv * jt.fx * fall;
              Fy += dx * inv * jt.fx * fall;
            } else {
              Fx += jt.fx * fall;
              Fy += jt.fy * fall;
            }
          }
        }
        Fx = Math.max(-0.014, Math.min(0.014, Fx));
        Fy = Math.max(-0.014, Math.min(0.014, Fy));

        let ux = (mx + 0.5 * Fx) / rhoSafe;
        let uy = (my + 0.5 * Fy) / rhoSafe;
        // Clamp Mach number strictly below Ma < 0.28 for rock-solid LBM numerical stability!
        const uMag = Math.hypot(ux, uy);
        if (uMag > 0.16) {
          const s = 0.16 / uMag;
          ux *= s;
          uy *= s;
        }
        const u2 = ux * ux + uy * uy;

        // Noble-Torczynski Immersed-Boundary solid weighting for living cellular membranes!
        const solid = ibSolid[idx];
        const B = solid > 0 ? (solid * (LBM_TAU - 0.5)) / ((1 - solid) + (LBM_TAU - 0.5)) : 0;
        const uSolidX = ibCount[idx] > 0 ? Math.max(-0.15, Math.min(0.15, ibCellVx[idx] / ibCount[idx])) : 0;
        const uSolidY = ibCount[idx] > 0 ? Math.max(-0.15, Math.min(0.15, ibCellVy[idx] / ibCount[idx])) : 0;
        const uSolid2 = uSolidX * uSolidX + uSolidY * uSolidY;

        let postSum = 0;
        for (let q = 0; q < LBM_Q; q++) {
          const eu = LBM_EX[q] * ux + LBM_EY[q] * uy;
          const feq = LBM_W[q] * rho * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * u2);
          // Guo forcing term
          const eF = (LBM_EX[q] - ux) * Fx + (LBM_EY[q] - uy) * Fy;
          const guo = (1 - 0.5 * LBM_OMEGA) * LBM_W[q] * (3 * eF + 9 * eu * (LBM_EX[q] * Fx + LBM_EY[q] * Fy));
          let fPost = fIn[q] + LBM_OMEGA * (feq - fIn[q]) + guo;
          if (B > 0) {
            const euS = LBM_EX[q] * uSolidX + LBM_EY[q] * uSolidY;
            const feqS = LBM_W[q] * rho * (1 + 3 * euS + 4.5 * euS * euS - 1.5 * uSolid2);
            const opp = LBM_OPP[q];
            const omegaS = fIn[opp] - fIn[q] + feqS - LBM_W[opp] * rho * (1 - 3 * eu + 4.5 * eu * eu - 1.5 * u2);
            fPost = (1 - B) * fPost + B * (fIn[q] + omegaS);
          }
          const fClamped = Math.max(0.0001, fPost);
          lbmNext[fBase + q] = fClamped;
          postSum += fClamped;
        }
        // Exact mass-preserving normalization: guarantees sum(fPost) === rho every tick even in storms!
        if (postSum > 0) {
          const norm = rho / postSum;
          for (let q = 0; q < LBM_Q; q++) lbmNext[fBase + q] *= norm;
        }

        buf.lbmMacro[idx * 4 + 0] = ux;
        buf.lbmMacro[idx * 4 + 1] = uy;
        buf.lbmMacro[idx * 4 + 2] = rho;
      }
    }
    buf.lbmF.set(lbmNext);

    // Compute real curl/vorticity omega = duy/dx - dux/dy
    for (let gy = 0; gy < GH; gy++) {
      const yU = Math.max(0, gy - 1), yD = Math.min(GH - 1, gy + 1);
      for (let gx = 0; gx < GW; gx++) {
        const xL = Math.max(0, gx - 1), xR = Math.min(GW - 1, gx + 1);
        const duyDx = (buf.lbmMacro[(gy * GW + xR) * 4 + 1] - buf.lbmMacro[(gy * GW + xL) * 4 + 1]) * 0.5;
        const duxDy = (buf.lbmMacro[(yD * GW + gx) * 4 + 0] - buf.lbmMacro[(yU * GW + gx) * 4 + 0]) * 0.5;
        buf.lbmMacro[(gy * GW + gx) * 4 + 3] = duyDx - duxDy;
      }
    }

    // 3. Ray-marched light + O2 + 2-Morphogen Turing Diffusion (D_B > D_A!) + LBM-advected conserved matter!
    for (let gx = 0; gx < GW; gx++) {
      const basin = basinOfGridX(gx);
      const bLight = cfg.archipelagoWalls ? (basin === 0 ? 1.22 : basin === 1 ? 0.95 : 0.36) : 1.0;
      const shaft = 0.78 + 0.36 * Math.sin(gx * 0.14 + tk * 0.008) * Math.cos(gx * 0.07 - tk * 0.005);
      let ray = sunSurf * bLight * shaft;
      for (let gy = 0; gy < GH; gy++) {
        const idx = gy * GW + gx;
        const coral = buf.gridMatter[idx * 4 + 2];
        const cellCount = buf.gridMatter[idx * 4 + 3];
        buf.gridEnv[idx * 4 + 0] = ray;
        const atten = coral >= CORAL_SOLID_THRESHOLD ? 0.08 : Math.max(0.55, 0.986 - cellCount * 0.055);
        ray *= atten;
      }
    }

    gridNextN.fill(0);
    gridNextO.fill(0);
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const idx = gy * GW + gx;
        const coral = buf.gridMatter[idx * 4 + 2];
        const basin = basinOfGridX(gx);
        const bVent = cfg.archipelagoWalls ? (basin === 0 ? 0.35 : basin === 1 ? 0.9 : 2.2) : 1.0;

        const l = gx > 0 ? idx - 1 : idx;
        const r = gx + 1 < GW ? idx + 1 : idx;
        const u = gy > 0 ? idx - GW : idx;
        const d = gy + 1 < GH ? idx + GW : idx;

        let o2 =
          buf.gridEnv[idx * 4 + 1] * 0.68 +
          (buf.gridEnv[l * 4 + 1] + buf.gridEnv[r * 4 + 1] + buf.gridEnv[u * 4 + 1] + buf.gridEnv[d * 4 + 1]) * 0.08 +
          o2EmitBuf[idx];
        o2EmitBuf[idx] = 0;
        const surfTarget = cfg.archipelagoWalls && basin === 2 ? 0.62 : epochKind === "solar_bleach" ? 0.99 : 0.94;
        if (gy < 4) o2 = o2 * 0.8 + surfTarget * 0.2;
        else if (gy < Math.floor(GH * 0.5)) o2 = o2 * 0.992 + (cfg.archipelagoWalls && basin === 2 ? 0.45 : 0.72) * 0.008;
        if (gy >= GH - 18 && (Math.abs(gx - 34) < 8 || Math.abs(gx - 84) < 9 || Math.abs(gx - 130) < 8)) {
          o2 *= Math.max(0.28, 0.84 - 0.16 * effVent * bVent);
        } else if (gy >= GH - 6 || (cfg.archipelagoWalls && basin === 2 && gy >= GH - 30)) {
          o2 *= 0.955;
        }
        envNextO2[idx] = Math.max(0.02, Math.min(1.0, o2 * 0.9994));

        // 2-Morphogen Turing Reaction-Diffusion: slow activator morphA (D=0.07) vs fast inhibitor morphB (D=0.19)!
        const mA =
          (buf.gridEnv[idx * 4 + 2] * 0.72 +
            (buf.gridEnv[l * 4 + 2] + buf.gridEnv[r * 4 + 2] + buf.gridEnv[u * 4 + 2] + buf.gridEnv[d * 4 + 2]) * 0.07) *
            0.91 +
          mAEmitBuf[idx];
        const mB =
          (buf.gridEnv[idx * 4 + 3] * 0.24 +
            (buf.gridEnv[l * 4 + 3] + buf.gridEnv[r * 4 + 3] + buf.gridEnv[u * 4 + 3] + buf.gridEnv[d * 4 + 3]) * 0.19) *
            0.94 +
          mBEmitBuf[idx];
        mAEmitBuf[idx] = 0;
        mBEmitBuf[idx] = 0;
        envNextMA[idx] = Math.min(1.0, mA);
        envNextMB[idx] = Math.min(1.0, mB);

        // Slow exposed coral erosion back into dissolved nutrient (exact Δ0 integer transfer!)
        if (coral > 0 && gy < GH - 3) {
          const exposed =
            (gy > 0 && buf.gridMatter[u * 4 + 2] < CORAL_SOLID_THRESHOLD) ||
            (gx > 0 && buf.gridMatter[l * 4 + 2] < CORAL_SOLID_THRESHOLD) ||
            (gx + 1 < GW && buf.gridMatter[r * 4 + 2] < CORAL_SOLID_THRESHOLD);
          const erodeMask = epochKind === "vortex_storm" ? 511 : 2047;
          if (exposed && (hash3(seed, tk, idx) & erodeMask) === 0) {
            buf.gridMatter[idx * 4 + 2]--;
            buf.gridMatter[idx * 4 + 0]++;
          }
        }

        // Conserved integer matter transport driven by REAL LBM velocity (ux, uy) & SEALED by cellular membranes (true gastrulation!)
        const ux = buf.lbmMacro[idx * 4 + 0] * 14.0;
        const uy = buf.lbmMacro[idx * 4 + 1] * 14.0;
        const moveAmt = (amt: number, isOrg: boolean, salt: number) => {
          if (amt <= 0) return;
          const h = hash3(seed, tk + salt, idx);
          const stay = amt > 2 ? Math.floor(amt * 0.72) : (h & 3) !== 0 ? amt : 0;
          const move = amt - stay;
          if (isOrg) gridNextO[idx] += stay;
          else gridNextN[idx] += stay;
          if (move > 0) {
            const dirRoll = ((h >>> 4) & 255) / 255;
            let tx = gx, ty = gy;
            if (dirRoll < 0.25 + ux * 0.35) tx = Math.min(GW - 1, gx + 1);
            else if (dirRoll < 0.5) tx = Math.max(0, gx - 1);
            else if (dirRoll < 0.75 + (isOrg ? 0.14 : 0) + uy * 0.35) ty = Math.min(GH - 1, gy + 1);
            else ty = Math.max(0, gy - 1);
            const tIdx = ty * GW + tx;
            // Membrane wall sealing: dense cellular walls reflect outgoing organics/nutrients -> enclosed guts trap food!
            const wallSolid = Math.max(ibSolid[idx], ibSolid[tIdx]);
            const blockedByCoral = buf.gridMatter[tIdx * 4 + 2] >= CORAL_SOLID_THRESHOLD;
            const sealedByCell = wallSolid > 0.52 && (((h >>> 12) & 255) / 255) < wallSolid * 0.88;
            const dst = blockedByCoral || sealedByCell ? idx : tIdx;
            if (isOrg) gridNextO[dst] += move;
            else gridNextN[dst] += move;
          }
        };
        moveAmt(buf.gridMatter[idx * 4 + 0], false, 17);
        moveAmt(buf.gridMatter[idx * 4 + 1], true, 53);
      }
    }
    for (let i = 0; i < GSIZE; i++) {
      buf.gridMatter[i * 4 + 0] = gridNextN[i];
      buf.gridMatter[i * 4 + 1] = gridNextO[i];
      buf.gridEnv[i * 4 + 1] = envNextO2[i];
      buf.gridEnv[i * 4 + 2] = envNextMA[i];
      buf.gridEnv[i * 4 + 3] = envNextMB[i];
    }

    // 4. Symmetric Bond Rupture Pass + Thermodynamically Bounded Prey Energy Budget
    forceX.fill(0);
    forceY.fill(0);
    torqueSum.fill(0);
    phaseDelta.fill(0);
    energyDelta.fill(0);
    damageTaken.fill(0);
    tearMarked.fill(0);
    proposeBond.fill(-1);
    excNext.fill(0);
    polNext.fill(0);

    for (let i = 0; i < MAX_CELLS; i++) {
      if ((buf.meta[i * 4] & 1) === 0) {
        preyAvailE[i] = 0;
        continue;
      }
      preyAvailE[i] = Math.max(0, buf.state[i * 4 + 0]);
      const x = buf.posVel[i * 4 + 0];
      const y = buf.posVel[i * 4 + 1];
      const iBondStr = 36 + (((buf.genome[i * GENOME_WORDS + 2] >>> 15) & 15) / 15) * 30;
      const flags = buf.meta[i * 4 + 3];
      for (let k = buf.meta[i * 4 + 2] - 1; k >= 0; k--) {
        const j = buf.bondPartner[i * MAX_BONDS + k];
        if (j < 0 || (buf.meta[j * 4] & 1) === 0) {
          removeBondOneSide(i, j);
          continue;
        }
        const dist = Math.hypot(buf.posVel[j * 4 + 0] - x, buf.posVel[j * 4 + 1] - y);
        const jBondStr = 36 + (((buf.genome[j * GENOME_WORDS + 2] >>> 15) & 15) / 15) * 30;
        let cut = dist > Math.min(iBondStr, jBondStr);
        if (!cut && ((flags | buf.meta[j * 4 + 3]) & 1) !== 0) {
          const lo = Math.min(i, j);
          const hi = Math.max(i, j);
          if ((hash3(seed, tk, lo * 73 + hi) & 1) === 0) cut = true;
        }
        if (cut) severBond(i, j);
      }
    }

    const sensorVal = (idx: number, target: number): number => {
      if (target === 0) return buf.gridEnv[idx * 4 + 0] * 4.5;
      if (target === 1) return buf.gridMatter[idx * 4 + 1] * 1.4;
      if (target === 2) return buf.gridMatter[idx * 4 + 0] * 1.4;
      if (target === 3) return buf.gridEnv[idx * 4 + 2] * 5.0;
      if (target === 4) return (1.0 - buf.gridEnv[idx * 4 + 1]) * 4.5 + buf.gridMatter[idx * 4 + 1] * 0.6;
      return Math.abs(buf.lbmMacro[idx * 4 + 3]) * 25.0 + buf.gridMatter[idx * 4 + 1] * 1.3 + buf.gridEnv[idx * 4 + 2] * 2.0;
    };

    for (let i = 0; i < MAX_CELLS; i++) {
      if ((buf.meta[i * 4] & 1) === 0) continue;
      const x = buf.posVel[i * 4 + 0];
      const y = buf.posVel[i * 4 + 1];
      const vx = buf.posVel[i * 4 + 2];
      const vy = buf.posVel[i * 4 + 3];
      const energy = buf.state[i * 4 + 0];
      const ang = buf.state[i * 4 + 1];
      const phase = buf.state[i * 4 + 2];

      const pPhoto = buf.physA[i * 4 + 0];
      const pChemo = buf.physA[i * 4 + 1];
      const pMuscle = buf.physA[i * 4 + 2];
      const pShell = buf.physA[i * 4 + 3];
      const pLytic = buf.physB[i * 4 + 0];
      const pNeural = buf.physB[i * 4 + 1];
      const curPol = buf.physB[i * 4 + 2];
      const curExc = buf.physB[i * 4 + 3];

      const gOff = i * GENOME_WORDS;
      const g = decodeMorphogenGenome(buf.genome, gOff);
      const kin = g.kinKey;
      const bc = buf.meta[i * 4 + 2];
      const gx = Math.max(0, Math.min(GW - 1, Math.floor(x / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(y / CELL_WORLD_SCALE)));
      const gIdx = gy * GW + gx;

      // Signed neural CPG drive into muscle contraction (paid from ATP!)
      const cpgDrive = pMuscle > 0.08 && energy > 14 ? curExc * g.cpgGain * (0.4 + pMuscle) : 0;
      if (Math.abs(cpgDrive) > 0.05) energyDelta[i] -= Math.abs(cpgDrive) * 0.14;

      let sumCos = 0, sumSin = 0;
      let synInput = 0;
      let maxNeighborPol = curPol * 0.5;

      for (let k = bc - 1; k >= 0; k--) {
        const j = buf.bondPartner[i * MAX_BONDS + k];
        if (j < 0 || (buf.meta[j * 4] & 1) === 0) continue;
        const dx = buf.posVel[j * 4 + 0] - x;
        const dy = buf.posVel[j * 4 + 1] - y;
        const dist = Math.hypot(dx, dy);

        // Propagate Hox axial polarity & signed synaptic potential across bond!
        const jPol = buf.physB[j * 4 + 2];
        if (jPol * g.polDecay > maxNeighborPol) maxNeighborPol = jPol * g.polDecay;
        const jExc = buf.physB[j * 4 + 3];
        synInput += jExc * g.synWeight * (0.45 + 0.8 * pNeural);

        const jMuscle = buf.physA[j * 4 + 2];
        const mWeight = Math.min(1.0, 0.16 + (pMuscle + jMuscle) * 0.95);
        const activeMuscle = g.muscleAmp * mWeight;
        const pOff = buf.bondPhaseOff[i * MAX_BONDS + k];
        // Blend pacemaker oscillation with signed CPG membrane potential!
        const osc = Math.sin(phase + pOff * 0.5) * (1 - 0.35 * g.cpgGain) + Math.tanh(curExc * 1.8) * (0.65 * g.cpgGain);
        const targetLen = buf.bondRestLen[i * MAX_BONDS + k] * (1 + 0.30 * activeMuscle * osc);

        if (dist > 0.01) {
          const pull = (dist - targetLen) * 0.16;
          const nx = dx / dist;
          const ny = dy / dist;
          forceX[i] += nx * pull;
          forceY[i] += ny * pull;

          const curAng = Math.atan2(dy, dx);
          const wantAng = ang + buf.bondRestAng[i * MAX_BONDS + k] + 0.46 * activeMuscle * osc;
          const diff = wrapAngle(wantAng - curAng);
          const bendForce = Math.max(-1.6, Math.min(1.6, diff * g.bendStiffness));
          forceX[i] += ny * bendForce;
          forceY[i] -= nx * bendForce;
          torqueSum[i] -= diff * 0.07;

          // REAL TWO-WAY LBM FLUID FORCING: flexing muscle pushes fluid (sheds vortex rings!)
          if (pMuscle > 0.14) {
            ibForceX[gIdx] -= ny * bendForce * pMuscle * 0.0045;
            ibForceY[gIdx] += nx * bendForce * pMuscle * 0.0045;
          }
        }

        const jPhase = buf.state[j * 4 + 2];
        const targetP = jPhase - pOff;
        sumSin += Math.sin(targetP - phase);
        sumCos += Math.cos(targetP - phase);

        // Conserved gap-junction energy sharing
        const jE = buf.state[j * 4 + 0];
        if (energy > jE + 10) {
          const send = Math.min(1.8, (energy - jE) * 0.08);
          energyDelta[i] -= send;
          energyDelta[j] += send * 0.96;
        }
      }

      const remBc = buf.meta[i * 4 + 2];
      polNext[i] = remBc === 0 ? 1.0 : Math.min(1.0, Math.max(0.1, maxNeighborPol));
      const effFreq = g.muscleFreq * (1 + 0.55 * Math.abs(cpgDrive));
      phaseDelta[i] += remBc > 0 ? effFreq + 0.18 * Math.atan2(sumSin, sumCos + 0.001) : effFreq;

      // Continuous neural sensory taxis & CPG stimulation proportional to pNeural!
      let sensoryStim = 0;
      if (pNeural > 0.12) {
        const gxL = Math.max(0, gx - 1), gxR = Math.min(GW - 1, gx + 1);
        const gyU = Math.max(0, gy - 1), gyD = Math.min(GH - 1, gy + 1);
        const gradX = sensorVal(gy * GW + gxR, g.sensorTarget) - sensorVal(gy * GW + gxL, g.sensorTarget);
        const gradY = sensorVal(gyD * GW + gx, g.sensorTarget) - sensorVal(gyU * GW + gx, g.sensorTarget);
        const gMag2 = gradX * gradX + gradY * gradY;
        if (gMag2 > 1e-5) {
          const wantA = Math.atan2(gradY, gradX);
          const dA = wrapAngle(wantA - ang);
          torqueSum[i] += Math.max(-0.22, Math.min(0.22, dA * (0.10 + 0.16 * pNeural)));
          if (gMag2 > 0.25) sensoryStim += Math.min(0.85, Math.sqrt(gMag2) * 0.45 * pNeural);
        }
        if (energy > 12) {
          const thrust = 0.18 * pNeural;
          forceX[i] += Math.cos(ang) * thrust;
          forceY[i] += Math.sin(ang) * thrust;
          energyDelta[i] -= 0.09 * pNeural;
        }
      }

      // Steric repulsion + Continuous Lytic Red Queen Predation + 1-to-1 Cross-Link / Holobiont Proposal
      const x0 = Math.max(0, gx - 1), x1 = Math.min(GW - 1, gx + 1);
      const y0 = Math.max(0, gy - 1), y1 = Math.min(GH - 1, gy + 1);
      let bestProp = -1;
      let bestPropD2 = (g.bondRestLen * 1.25) ** 2;
      const canPropose = (g.crossLinkGene || g.holobiontGene) && bc < g.maxBonds && bc < MAX_BONDS && energy > 30;
      const linI = buf.meta[i * 4 + 1];

      for (let ny = y0; ny <= y1; ny++) {
        for (let nx = x0; nx <= x1; nx++) {
          let j = cellHead[ny * GW + nx];
          while (j !== -1) {
            if (j !== i) {
              const dx = buf.posVel[j * 4 + 0] - x;
              const dy = buf.posVel[j * 4 + 1] - y;
              const d2 = dx * dx + dy * dy;
              const jGOff = j * GENOME_WORDS;
              const jKin = (buf.genome[jGOff + 0] >>> 24) & 255;
              const kinDiff = popcount8(kin ^ jKin);

              if (d2 < 14 * 14 && d2 > 0.01) {
                const d = Math.sqrt(d2);
                const push = (14 - d) * 0.16;
                forceX[i] -= (dx / d) * push;
                forceY[i] -= (dy / d) * push;

                if (pNeural > 0.16 && kinDiff >= 3) sensoryStim = 0.95;

                // Continuous Lytic Predation (thermodynamically bounded by prey's actual available ATP!)
                if (pLytic >= 0.24 && d < 12.5 && kinDiff >= 3 && !isBonded(i, j)) {
                  const jShell = buf.physA[j * 4 + 3];
                  const preyToxin = jKin & 15;
                  const mismatch = popcount4(preyToxin ^ g.detoxKey);
                  const armorMult = 1.0 - 0.80 * jShell;
                  const keyMult = mismatch === 0 ? 1.45 : mismatch === 1 ? 1.0 : mismatch === 2 ? 0.55 : 0.25;
                  const assim = mismatch === 0 ? 0.85 : mismatch === 1 ? 0.75 : mismatch === 2 ? 0.5 : 0.25;
                  const rawDmg = 34 * pLytic * armorMult * keyMult;
                  const extracted = Math.min(rawDmg, preyAvailE[j]);
                  preyAvailE[j] -= extracted;
                  damageTaken[j] += rawDmg;
                  energyDelta[i] += extracted * assim;
                  if (mismatch >= 3) energyDelta[i] -= 7.5 * pLytic;
                  bites++;
                  if (jShell < 0.42 && mismatch <= 1) tearMarked[j] = 1;
                  excNext[j] = 1.0; // pain spike!
                }
              }

              // Race-free 1-to-1 mutual cross-link / holobiont proposal
              if (canPropose && d2 > 64 && d2 < bestPropD2 && !isBonded(i, j)) {
                const jG0 = buf.genome[jGOff + 0];
                const jG2 = buf.genome[jGOff + 2];
                const jBc = buf.meta[j * 4 + 2];
                const jMaxB = ((jG0 >>> 4) & 15) === 0 ? 0 : 1 + (((jG0 >>> 8) & 7) % 6);
                if (jBc < jMaxB && jBc < MAX_BONDS && buf.state[j * 4 + 0] > 30) {
                  const jLin = buf.meta[j * 4 + 1];
                  const jLytic = buf.physB[j * 4 + 0];
                  // Physiological complementarity for holobionts (L1 distance > 0.35!)
                  const physDiff =
                    Math.abs(pPhoto - buf.physA[j * 4 + 0]) +
                    Math.abs(pChemo - buf.physA[j * 4 + 1]) +
                    Math.abs(pMuscle - buf.physA[j * 4 + 2]) +
                    Math.abs(pShell - buf.physA[j * 4 + 3]);
                  const kinCloseOk =
                    g.crossLinkGene && ((jG2 >>> 24) & 1) === 1 && kinDiff <= 1 && bc >= 1 && jBc >= 1;
                  const holoOk =
                    g.holobiontGene &&
                    ((jG2 >>> 25) & 1) === 1 &&
                    jLin !== linI &&
                    kinDiff >= 3 &&
                    physDiff > 0.35 &&
                    pLytic < 0.3 &&
                    jLytic < 0.3 &&
                    popcount4((kin & 15) ^ ((jG2 >>> 19) & 15)) <= 1;
                  if (kinCloseOk || holoOk) {
                    bestProp = j;
                    bestPropD2 = d2;
                  }
                }
              }
            }
            j = cellNext[j];
          }
        }
      }
      proposeBond[i] = bestProp;
      // Signed neural membrane dynamics (leaky tanh CPG integrator!)
      const nextV = Math.tanh(curExc * 0.58 + synInput * 0.62 + sensoryStim);
      if (Math.abs(excNext[i]) < Math.abs(nextV)) excNext[i] = nextV;

      // Anisotropic fluid drag against REAL D2Q9 LBM velocity (ux, uy)!
      const fluidVx = buf.lbmMacro[gIdx * 4 + 0] * LBM_TO_WORLD_VEL;
      const fluidVy = buf.lbmMacro[gIdx * 4 + 1] * LBM_TO_WORLD_VEL;
      const relX = vx - fluidVx;
      const relY = vy - fluidVy;
      const cxA = Math.cos(ang), syA = Math.sin(ang);
      const vPar = relX * cxA + relY * syA;
      const vPerp = -relX * syA + relY * cxA;
      const cPar = 0.14 - 0.06 * pMuscle;
      const cPerp = 0.22 + 0.26 * pMuscle;
      const dragFx = cxA * vPar * cPar - syA * vPerp * cPerp;
      const dragFy = syA * vPar * cPar + cxA * vPerp * cPerp;
      forceX[i] -= dragFx;
      forceY[i] -= dragFy;
      // Equal-and-opposite drag reaction back into LBM fluid!
      ibForceX[gIdx] += dragFx * 0.0022;
      ibForceY[gIdx] += dragFy * 0.0022;

      // Continuous tissue density + surface depth balance (muscular swimmers stay buoyant in midwater!)
      let buoy = -0.026 * pPhoto - 0.015 * pMuscle + 0.055 * pChemo + 0.095 * pShell + 0.008 * pLytic;
      if (gy < 12) buoy += 0.065 * (1 - gy / 12);
      forceY[i] += buoy + g.buoyancyBias;
    }

    // 5. Integrate kinematics, holdfasts, mutual bonds, continuous 6×6 GRN update, honest metabolism, division & death!
    for (let i = 0; i < MAX_CELLS; i++) {
      if (aliveAtStart[i] === 0 || (buf.meta[i * 4] & 1) === 0) continue;

      const gOff = i * GENOME_WORDS;
      const g = decodeMorphogenGenome(buf.genome, gOff);

      let vx = (buf.posVel[i * 4 + 2] + forceX[i]) * 0.94;
      let vy = (buf.posVel[i * 4 + 3] + forceY[i]) * 0.94;

      const curGx = Math.max(0, Math.min(GW - 1, Math.floor(buf.posVel[i * 4 + 0] / CELL_WORLD_SCALE)));
      const curGy = Math.max(0, Math.min(GH - 1, Math.floor(buf.posVel[i * 4 + 1] / CELL_WORLD_SCALE)));
      const touchesCoral =
        curGy >= GH - 2 ||
        (curGy + 1 < GH && buf.gridMatter[((curGy + 1) * GW + curGx) * 4 + 2] >= CORAL_SOLID_THRESHOLD) ||
        (curGy > 0 && buf.gridMatter[((curGy - 1) * GW + curGx) * 4 + 2] >= CORAL_SOLID_THRESHOLD) ||
        (curGx > 0 && buf.gridMatter[(curGy * GW + curGx - 1) * 4 + 2] >= CORAL_SOLID_THRESHOLD) ||
        (curGx + 1 < GW && buf.gridMatter[(curGy * GW + curGx + 1) * 4 + 2] >= CORAL_SOLID_THRESHOLD);
      const isAnchored = g.holdfastGene && touchesCoral && buf.state[i * 4 + 0] > 15;
      if (isAnchored) { vx *= 0.16; vy *= 0.16; }

      const sp = Math.hypot(vx, vy);
      if (sp > 6.5) { vx = (vx / sp) * 6.5; vy = (vy / sp) * 6.5; }
      let nx = buf.posVel[i * 4 + 0] + vx;
      let ny = buf.posVel[i * 4 + 1] + vy;

      if (nx < 16) { nx = 16; vx = Math.abs(vx) * 0.5; }
      else if (nx > WORLD_W - 16) { nx = WORLD_W - 16; vx = -Math.abs(vx) * 0.5; }
      if (ny < 16) { ny = 16; vy = Math.abs(vy) * 0.5; }
      else if (ny > WORLD_H - 18) { ny = WORLD_H - 18; vy = -Math.abs(vy) * 0.4; }

      const cgx = Math.max(0, Math.min(GW - 1, Math.floor(nx / CELL_WORLD_SCALE)));
      const cgy = Math.max(0, Math.min(GH - 1, Math.floor(ny / CELL_WORLD_SCALE)));
      if (buf.gridMatter[(cgy * GW + cgx) * 4 + 2] >= CORAL_SOLID_THRESHOLD) {
        nx = buf.posVel[i * 4 + 0];
        ny = buf.posVel[i * 4 + 1];
        vx *= -0.35;
        vy *= -0.35;
      }

      buf.posVel[i * 4 + 0] = nx;
      buf.posVel[i * 4 + 1] = ny;
      buf.posVel[i * 4 + 2] = vx;
      buf.posVel[i * 4 + 3] = vy;

      const ang = wrapAngle(buf.state[i * 4 + 1] + torqueSum[i]);
      buf.state[i * 4 + 1] = ang;
      const nextPh = buf.state[i * 4 + 2] + phaseDelta[i];
      buf.state[i * 4 + 2] = nextPh - Math.PI * 2 * Math.floor(nextPh / (Math.PI * 2));
      buf.state[i * 4 + 3] += 1;

      buf.physB[i * 4 + 2] = polNext[i];
      buf.physB[i * 4 + 3] = excNext[i];
      const origBasin = (buf.meta[i * 4 + 3] >>> 2) & 3;
      const excByte = Math.max(0, Math.min(255, Math.round(excNext[i] * 127 + 128)));
      buf.meta[i * 4 + 3] = ((tearMarked[i] ? 1 : 0) | (isAnchored ? 2 : 0) | (origBasin << 2) | (excByte << 4)) >>> 0;

      // Commit mutual 1-to-1 secondary cross-link / holobiont bond (shared symmetric phase offset 0.35!)
      const propJ = proposeBond[i];
      if (
        propJ > i &&
        proposeBond[propJ] === i &&
        aliveAtStart[propJ] === 1 &&
        (buf.meta[propJ * 4] & 1) === 1 &&
        buf.meta[i * 4 + 2] < g.maxBonds &&
        buf.meta[propJ * 4 + 2] < MAX_BONDS
      ) {
        const dx = buf.posVel[propJ * 4 + 0] - nx;
        const dy = buf.posVel[propJ * 4 + 1] - ny;
        const dist = Math.hypot(dx, dy);
        if (dist > 4 && dist < g.bondRestLen * 1.4) {
          const angIJ = Math.atan2(dy, dx);
          const angJI = Math.atan2(-dy, -dx);
          const relI = wrapAngle(angIJ - ang);
          const relJ = wrapAngle(angJI - buf.state[propJ * 4 + 1]);
          if (addBondSymmetric(i, propJ, dist, relI, relJ, 0.35)) {
            if (buf.meta[i * 4 + 1] !== buf.meta[propJ * 4 + 1]) holobionts++;
            else crossLinks++;
          }
        }
      }

      const gx = Math.max(0, Math.min(GW - 1, Math.floor(nx / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(ny / CELL_WORLD_SCALE)));
      const gIdx = gy * GW + gx;
      const light = buf.gridEnv[gIdx * 4 + 0];
      const o2 = buf.gridEnv[gIdx * 4 + 1];
      const morphA = buf.gridEnv[gIdx * 4 + 2];
      const morphB = buf.gridEnv[gIdx * 4 + 3];
      const bc = buf.meta[i * 4 + 2];

      // EVOLVABLE 6×6 CONTINUOUS GRN UPDATE (every 8 ticks, reading Light, O2, Turing, Hox, Real LBM Shear/Pressure, ATP!)
      if (((tk + i) & 7) === 0) {
        const lbmUx = buf.lbmMacro[gIdx * 4 + 0];
        const lbmUy = buf.lbmMacro[gIdx * 4 + 1];
        const lbmRho = buf.lbmMacro[gIdx * 4 + 2];
        const lbmVort = Math.abs(buf.lbmMacro[gIdx * 4 + 3]);
        const fluidSig = Math.max(-1, Math.min(1, Math.hypot(lbmUx, lbmUy) * 8.0 + lbmVort * 20.0 + (lbmRho - 1.0) * 12.0 - 0.3));
        const grnInputs: [number, number, number, number, number, number] = [
          light * 2 - 1,
          o2 * 2 - 1,
          Math.max(-1, Math.min(1, (morphA - morphB) * 2.5)),
          Math.max(-1, Math.min(1, (bc - 1.5) * 0.45 + (polNext[i] - 0.5) * 0.9)),
          fluidSig,
          Math.max(-1, Math.min(1, (buf.state[i * 4 + 0] - 90) / 90 + excNext[i] * 0.35)),
        ];
        const prevP: [number, number, number, number, number, number] = [
          buf.physA[i * 4 + 0], buf.physA[i * 4 + 1], buf.physA[i * 4 + 2],
          buf.physA[i * 4 + 3], buf.physB[i * 4 + 0], buf.physB[i * 4 + 1],
        ];
        evaluateGRN(buf.genome, gOff, grnInputs, prevP, tmpPhysOut, 0);
        buf.physA[i * 4 + 0] = tmpPhysOut[0];
        buf.physA[i * 4 + 1] = tmpPhysOut[1];
        buf.physA[i * 4 + 2] = tmpPhysOut[2];
        buf.physA[i * 4 + 3] = tmpPhysOut[3];
        buf.physB[i * 4 + 0] = tmpPhysOut[4];
        buf.physB[i * 4 + 1] = tmpPhysOut[5];
        const dom = dominantPhysAxis([
          tmpPhysOut[0], tmpPhysOut[1], tmpPhysOut[2], tmpPhysOut[3], tmpPhysOut[4], tmpPhysOut[5],
        ]);
        const m0 = buf.meta[i * 4 + 0];
        buf.meta[i * 4 + 0] = ((m0 & ~(7 << 1)) | ((dom & 7) << 1)) >>> 0;
      }

      const pPhoto = buf.physA[i * 4 + 0];
      const pChemo = buf.physA[i * 4 + 1];
      const pMuscle = buf.physA[i * 4 + 2];
      const pLytic = buf.physB[i * 4 + 0];

      // Secrete 2-Morphogen Turing pair (activator morphA boosted in cores, fast inhibitor morphB!)
      if (g.secA > 0.2) mAEmitBuf[gIdx] += g.secA * (0.02 + 0.03 * (bc >= 2 ? 1 : 0.4));
      if (g.secB > 0.2) mBEmitBuf[gIdx] += g.secB * 0.032;

      // CONTINUOUS THERMODYNAMICALLY HONEST METABOLISM (proportional to expressed physiology simplex!)
      let energy = buf.state[i * 4 + 0] + energyDelta[i] - damageTaken[i];
      if (pPhoto > 0.05) {
        const bleach = epochKind === "solar_bleach" && gy < 18 ? 0.55 : 1.0;
        const uvInhib = gy < 8 ? 0.72 : 1.0;
        const nutFactor = Math.min(1.0, 0.28 + 0.37 * buf.gridMatter[gIdx * 4 + 0]);
        energy += pPhoto * light * 5.4 * nutFactor * bleach * uvInhib;
        o2EmitBuf[gIdx] += pPhoto * light * 0.036 * nutFactor;
      }
      if (pChemo > 0.05) {
        const anoxicEff = Math.max(0, 1 - o2 * 1.45);
        if (anoxicEff > 0.08 && gy >= GH - 20) {
          const ventFactor = Math.min(1.0, 0.30 + 0.34 * buf.gridMatter[gIdx * 4 + 0]);
          energy += pChemo * 2.4 * anoxicEff * ventFactor;
        }
        if (anoxicEff > 0.08 && buf.gridMatter[gIdx * 4 + 1] > 0 && (hash3(seed, tk, i) & 3) === 0) {
          buf.gridMatter[gIdx * 4 + 1]--;
          buf.gridMatter[gIdx * 4 + 0]++;
          energy += pChemo * 10.5 * anoxicEff;
        }
        if (o2 > 0.56) energy -= pChemo * (o2 - 0.56) * 3.6;
      }
      if (pLytic > 0.14) {
        // Extracellular / sealed-gut digestion: high yield inside membrane-sealed cups (ibSolid > 0.5)!
        if (buf.gridMatter[gIdx * 4 + 1] > 0 && (hash3(seed, tk, i + 91) & 7) === 0) {
          buf.gridMatter[gIdx * 4 + 1]--;
          buf.gridMatter[gIdx * 4 + 0]++;
          const gutBonus = ibSolid[gIdx] > 0.5 ? 1.45 : 1.0;
          energy += pLytic * 15.0 * gutBonus;
        }
      }

      const age = buf.state[i * 4 + 3];
      const wear = age > 900 ? (age - 900) * 0.0022 : 0;
      const baseMaint = bc >= 1 ? 0.35 : 0.48;
      const maint =
        baseMaint +
        pMuscle * g.muscleAmp * 0.16 +
        pLytic * 0.12 +
        (isAnchored ? 0.04 : 0) +
        wear;
      energy = Math.min(255, energy - maint);
      buf.state[i * 4 + 0] = energy;

      if (energy <= 0) {
        killCell(i);
        continue;
      }

      // Conserved Cell Division + GRN Polarity Growth Modulation + Propagule Budding!
      const divThreshold = Math.max(95, Math.min(230, g.divEnergy - g.growthPolBias * (polNext[i] - 0.5) * 28));
      if (energy >= divThreshold && freeTop > 0) {
        let srcIdx = -1, srcPool = 0;
        const preferOrg = pChemo + pLytic > pPhoto;
        const pools = preferOrg ? [1, 0] : [0, 1];
        const offsets = [0, -1, 1, -GW, GW];
        outerFind: for (const p of pools) {
          for (const off of offsets) {
            const ni = gIdx + off;
            if (ni >= 0 && ni < GSIZE && buf.gridMatter[ni * 4 + p] > 0) {
              srcIdx = ni;
              srcPool = p;
              break outerFind;
            }
          }
        }
        if (srcIdx >= 0) {
          const child = freeStack[--freeTop];
          buf.gridMatter[srcIdx * 4 + srcPool]--;
          const rDiv = hash3(seed, tk, i * 131 + 7);
          const sign = g.symmetryMirror && (bc & 1) === 1 ? -1 : 1;
          const cleaveRad = ((g.cleaveAngleDeg * Math.PI) / 180) * sign;
          const childAng = wrapAngle(ang + cleaveRad);
          const spawnDist = Math.min(18, Math.max(11, g.bondRestLen * 0.92));
          const cx = Math.max(18, Math.min(WORLD_W - 18, nx + Math.cos(childAng) * spawnDist));
          const cy = Math.max(18, Math.min(WORLD_H - 22, ny + Math.sin(childAng) * spawnDist));

          const dgx = Math.max(0, Math.min(GW - 1, Math.floor(cx / CELL_WORLD_SCALE)));
          const dgy = Math.max(0, Math.min(GH - 1, Math.floor(cy / CELL_WORLD_SCALE)));
          if (buf.gridMatter[(dgy * GW + dgx) * 4 + 2] >= CORAL_SOLID_THRESHOLD) {
            buf.gridMatter[srcIdx * 4 + srcPool]++;
            freeStack[freeTop++] = child;
            continue;
          }

          const halfE = (energy - 14) * 0.5;
          buf.state[i * 4 + 0] = halfE;
          if (mutateGenomeInto(gOff, tmpChildG, rDiv)) geneDups++;
          const cKin = (tmpChildG[0] >>> 24) & 255;
          const nextGen = Math.min(65535, ((buf.meta[i * 4] >>> 16) & 0xffff) + 1);

          const morphCap = g.contactInhibit > 0 ? 0.14 + (15 - g.contactInhibit) * 0.055 : 2.0;
          const inhibited = morphA >= morphCap;
          const rollAdh = ((rDiv >>> 16) & 255) / 255;
          const willBond = !inhibited && bc < g.maxBonds && rollAdh < g.adhesionProb;
          const launch = !willBond && g.propaguleBurst ? 1.15 : 0;

          buf.posVel[child * 4 + 0] = cx;
          buf.posVel[child * 4 + 1] = cy;
          buf.posVel[child * 4 + 2] = vx + Math.cos(childAng) * launch;
          buf.posVel[child * 4 + 3] = vy + Math.sin(childAng) * launch;
          buf.state[child * 4 + 0] = halfE;
          buf.state[child * 4 + 1] = childAng;
          const cPh = buf.state[i * 4 + 2] + g.phaseLag;
          buf.state[child * 4 + 2] = cPh - Math.PI * 2 * Math.floor(cPh / (Math.PI * 2));
          buf.state[child * 4 + 3] = 0;

          // Daughter inherits mother's current continuous physiology + decayed axial polarity (reset to 1.0 if detached propagule!)
          buf.physA[child * 4 + 0] = buf.physA[i * 4 + 0];
          buf.physA[child * 4 + 1] = buf.physA[i * 4 + 1];
          buf.physA[child * 4 + 2] = buf.physA[i * 4 + 2];
          buf.physA[child * 4 + 3] = buf.physA[i * 4 + 3];
          buf.physB[child * 4 + 0] = buf.physB[i * 4 + 0];
          buf.physB[child * 4 + 1] = buf.physB[i * 4 + 1];
          buf.physB[child * 4 + 2] = willBond ? polNext[i] * g.polDecay : 1.0;
          buf.physB[child * 4 + 3] = 0;

          const domC = (buf.meta[i * 4] >>> 1) & 7;
          buf.meta[child * 4 + 0] = (1 | (domC << 1) | (cKin << 8) | (nextGen << 16)) >>> 0;
          buf.meta[child * 4 + 1] = buf.meta[i * 4 + 1];
          buf.meta[child * 4 + 2] = 0;
          buf.meta[child * 4 + 3] = ((origBasin << 2) | (128 << 4)) >>> 0;
          for (let w = 0; w < GENOME_WORDS; w++) buf.genome[child * GENOME_WORDS + w] = tmpChildG[w];
          for (let b = 0; b < MAX_BONDS; b++) buf.bondPartner[child * MAX_BONDS + b] = -1;

          if (willBond) {
            addBondSymmetric(i, child, g.bondRestLen, cleaveRad, Math.PI, g.phaseLag);
          }
          births++;
        }
      }
    }

    if (epochRemaining > 0) {
      epochRemaining--;
      if (epochRemaining === 0) epochKind = "none";
    }
    if (tk % 24 === 0) recordHistory();
  }

  function recordHistory() {
    const m = metrics();
    history.push({
      tick: m.tick,
      aliveCells: m.aliveCells,
      clusterCount: m.clusterCount,
      maxClusterSize: m.maxClusterSize,
      multiFrac: m.multiFrac,
      coralMass: m.coralTotal,
      meanO2: m.meanO2,
      morphoDiversity: m.morphoDiversity,
      organDiversity: m.organDiversity,
      closedLoops: m.closedLoops,
      peakVorticity: m.peakVorticity,
      meanPhys: [...m.meanPhys] as [number, number, number, number, number, number],
    });
    if (history.length > 200) history.shift();
  }

  function metrics(): MorphogenMetrics {
    return computeMorphogenMetrics(
      buf,
      { births, deaths, bites, calcifications, crossLinks, holobionts, geneDups },
      freeTop,
    );
  }

  function check() {
    const c = computeTotalMatter(buf);
    if (c.total !== buf.totalMatter) {
      throw new Error(`Morphogen matter residual at t=${buf.tick}: ${c.total} !== ${buf.totalMatter}`);
    }
    return true;
  }

  function injectFluidJet(wx: number, wy: number, fx: number, fy: number, swirl = false) {
    jets.push({ x: wx, y: wy, fx, fy, swirl, ttl: 65 });
    if (jets.length > 10) jets.shift();
  }

  function stirUpwell(wx: number, wy: number): number {
    const gx0 = Math.max(0, Math.min(GW - 1, Math.floor(wx / CELL_WORLD_SCALE)));
    const gy0 = Math.max(0, Math.min(GH - 1, Math.floor(wy / CELL_WORLD_SCALE)));
    let moved = 0;
    const dstIdx = gy0 * GW + gx0;
    if (buf.gridMatter[dstIdx * 4 + 2] >= CORAL_SOLID_THRESHOLD) return 0;
    for (let dy = 0; dy <= 24 && moved < 24; dy++) {
      const sy = Math.min(GH - 1, gy0 + dy);
      for (let dx = -3; dx <= 3 && moved < 24; dx++) {
        const sx = Math.max(0, Math.min(GW - 1, gx0 + dx));
        const sIdx = sy * GW + sx;
        if (sIdx === dstIdx) continue;
        if (buf.gridMatter[sIdx * 4 + 1] > 0) {
          const take = Math.min(24 - moved, buf.gridMatter[sIdx * 4 + 1]);
          buf.gridMatter[sIdx * 4 + 1] -= take;
          buf.gridMatter[dstIdx * 4 + 0] += take;
          moved += take;
        } else if (buf.gridMatter[sIdx * 4 + 2] > 0 && sy < GH - 3) {
          const take = Math.min(24 - moved, buf.gridMatter[sIdx * 4 + 2]);
          buf.gridMatter[sIdx * 4 + 2] -= take;
          buf.gridMatter[dstIdx * 4 + 0] += take;
          moved += take;
        }
      }
    }
    injectFluidJet(wx, wy, 0, -0.014, false);
    return moved;
  }

  function pulseRedox(wx: number, wy: number, anoxic: boolean) {
    const gx0 = Math.max(0, Math.min(GW - 1, Math.floor(wx / CELL_WORLD_SCALE)));
    const gy0 = Math.max(0, Math.min(GH - 1, Math.floor(wy / CELL_WORLD_SCALE)));
    for (let dy = -7; dy <= 7; dy++) {
      for (let dx = -7; dx <= 7; dx++) {
        if (dx * dx + dy * dy > 49) continue;
        const gx = gx0 + dx, gy = gy0 + dy;
        if (gx < 0 || gx >= GW || gy < 0 || gy >= GH) continue;
        buf.gridEnv[(gy * GW + gx) * 4 + 1] = anoxic ? 0.04 : 0.98;
      }
    }
  }

  function scalpelSlice(wx: number, wy: number, radius = 36): number {
    let cuts = 0;
    const r2 = radius * radius;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((buf.meta[i * 4] & 1) === 0) continue;
      const dx = buf.posVel[i * 4 + 0] - wx;
      const dy = buf.posVel[i * 4 + 1] - wy;
      if (dx * dx + dy * dy > r2) continue;
      const bc = buf.meta[i * 4 + 2];
      for (let k = bc - 1; k >= 0; k--) {
        const p = buf.bondPartner[i * MAX_BONDS + k];
        if (p >= 0) { severBond(i, p); cuts++; }
      }
    }
    return cuts;
  }

  function triggerEpoch(kind: MorphogenEpochKind, duration?: number) {
    epochKind = kind;
    epochRemaining =
      kind === "none"
        ? 0
        : duration ?? (kind === "vent_eruption" ? 240 : kind === "solar_bleach" ? 200 : kind === "vortex_storm" ? 160 : 0);
  }

  function spliceCluster(
    rootCell: number,
    mode: "jetbell" | "gastrula" | "coraltree" | "predcpg" | "ventchemo" | "genedup",
  ): boolean {
    const cl = inspectClusterAtCell(buf, rootCell);
    if (!cl) return false;
    const g = { ...cl.genome, grnW: new Float32Array(cl.genome.grnW), grnB: new Float32Array(cl.genome.grnB), grnR: new Float32Array(cl.genome.grnR) };
    if (mode === "jetbell") {
      g.cleaveAngleDeg = 72;
      g.maxBonds = 5;
      g.adhesionProb = 0.96;
      g.crossLinkGene = true;
      g.muscleAmp = 0.98;
      g.synWeight = -0.85;
      g.cpgGain = 0.95;
      g.grnB[PHYS_MUSCLE] = 2.0;
      g.grnB[PHYS_NEURAL] = 1.0;
    } else if (mode === "gastrula") {
      g.cleaveAngleDeg = 48;
      g.maxBonds = 5;
      g.adhesionProb = 0.96;
      g.crossLinkGene = true;
      g.secA = 0.9;
      g.secB = 0.5;
      g.grnW[PHYS_LYTIC * 6 + 2] = 2.4;
      g.grnW[PHYS_SHELL * 6 + 2] = -1.2;
      g.grnB[PHYS_LYTIC] = 1.5;
      g.grnB[PHYS_SHELL] = 1.1;
    } else if (mode === "coraltree") {
      g.cleaveAngleDeg = 60;
      g.maxBonds = 5;
      g.holdfastGene = true;
      g.crossLinkGene = true;
      g.bendStiffness = 0.5;
      g.grnB[PHYS_SHELL] = 1.6;
      g.grnB[PHYS_PHOTO] = 1.4;
    } else if (mode === "predcpg") {
      g.cleaveAngleDeg = 12;
      g.muscleAmp = 0.96;
      g.synWeight = 0.9;
      g.cpgGain = 0.95;
      g.sensorTarget = 5;
      g.grnB[PHYS_LYTIC] = 1.9;
      g.grnB[PHYS_MUSCLE] = 1.3;
      g.grnB[PHYS_NEURAL] = 1.1;
    } else if (mode === "ventchemo") {
      g.sensorTarget = 4;
      g.holobiontGene = true;
      g.grnB[PHYS_CHEMO] = 2.2;
      g.grnW[PHYS_CHEMO * 6 + 1] = -2.4;
    } else if (mode === "genedup") {
      // Ohno gene duplication: duplicate dominant expressed axis GRN row onto second axis + boost divergence!
      const dom = dominantPhysAxis(cl.meanPhys);
      const tgt = (dom + 2) % 6;
      for (let col = 0; col < 6; col++) g.grnW[tgt * 6 + col] = g.grnW[dom * 6 + col] * 0.85;
      g.grnB[tgt] = Math.min(2.8, g.grnB[tgt] + 0.8);
      geneDups++;
    }
    const enc = encodeMorphogenGenome(g, cl.lineageId);
    for (const c of cl.cellIndices) {
      const off = c * GENOME_WORDS;
      const cellKin = buf.genome[off + 0] & 0xff000000;
      buf.genome[off + 0] = ((enc[0] & 0x00ffffff) | cellKin) >>> 0;
      for (let w = 1; w < 11; w++) buf.genome[off + w] = enc[w];
      // NEVER touch g[11] shadow bits!
    }
    return true;
  }

  function pickCellAt(wx: number, wy: number, maxDist = 26): number {
    let best = -1, bestD2 = maxDist * maxDist;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((buf.meta[i * 4] & 1) === 0) continue;
      const dx = buf.posVel[i * 4 + 0] - wx;
      const dy = buf.posVel[i * 4 + 1] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    return best;
  }

  recordHistory();
  return {
    buf,
    state: buf,
    step,
    check,
    metrics,
    history,
    injectFluidJet,
    stirUpwell,
    pulseRedox,
    scalpelSlice,
    triggerEpoch,
    getEpoch: () => ({ kind: epochKind, remaining: epochRemaining }),
    spliceCluster,
    pickCellAt,
    setMutationScale(s: number) { mutationScale = s; },
    setLightOverride(l: number) { lightOverride = l; },
    get epochKind() { return epochKind; },
    get epochRemaining() { return epochRemaining; },
    get preset() { return preset; },
    get seed() { return seed; },
  };
}

/**
 * Paired Swapped-Assignment Conserved E1 Era Duel (0× mutation).
 * Runs TWO paired arenas with swapped spatial slot assignments (Early/Late vs Late/Early)
 * so spatial position bias cancels out cleanly; declares a winner only if one era leads
 * by ≥4% across the paired total AND wins both swapped assignments.
 */
export function runEraDuel(
  early: EraGenomeArchive,
  late: EraGenomeArchive,
  seed: number,
  duelTicks = 160,
): EraDuelResult {
  if (early.genomes.length === 0 || late.genomes.length === 0) {
    return {
      earlyTick: early.tick,
      lateTick: late.tick,
      duelTicks: 0,
      earlyCells: 0,
      lateCells: 0,
      earlyBonds: 0,
      lateBonds: 0,
      winner: "invalid",
      advantagePct: 0,
      matterResidual: 0,
    };
  }

  const runHalf = (swap: boolean) => {
    const arena = createMorphogenCpuEngine(seed ^ 0x517cc1b7, "gastrula_lab");
    arena.setMutationScale(0);
    const b = arena.buf;
    const tmpP = new Float32Array(6);

    let slotCount = 0;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((b.meta[i * 4] & 1) === 0) continue;
      const bc = b.meta[i * 4 + 2];
      for (let k = 0; k < bc; k++) b.bondPartner[i * MAX_BONDS + k] = -1;
      b.meta[i * 4 + 2] = 0;

      const isLate = ((slotCount & 1) === 1) !== swap;
      const pool = isLate ? late.genomes : early.genomes;
      const g = pool[Math.floor(slotCount / 2) % pool.length];
      const off = i * GENOME_WORDS;
      for (let w = 0; w < GENOME_WORDS; w++) b.genome[off + w] = g[w];

      const gx = Math.max(0, Math.min(GW - 1, Math.floor(b.posVel[i * 4 + 0] / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(b.posVel[i * 4 + 1] / CELL_WORLD_SCALE)));
      const envOff = (gy * GW + gx) * 4;
      evaluateGRN(
        g,
        0,
        [b.gridEnv[envOff] * 2 - 1, b.gridEnv[envOff + 1] * 2 - 1, 0, -0.5, 0, 0.1],
        [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6],
        tmpP,
        0,
      );
      b.physA[i * 4 + 0] = tmpP[0];
      b.physA[i * 4 + 1] = tmpP[1];
      b.physA[i * 4 + 2] = tmpP[2];
      b.physA[i * 4 + 3] = tmpP[3];
      b.physB[i * 4 + 0] = tmpP[4];
      b.physB[i * 4 + 1] = tmpP[5];
      b.physB[i * 4 + 2] = 1.0;
      b.physB[i * 4 + 3] = 0;

      const dom = dominantPhysAxis([tmpP[0], tmpP[1], tmpP[2], tmpP[3], tmpP[4], tmpP[5]]);
      b.meta[i * 4 + 0] = (1 | (dom << 1) | (((g[0] >>> 24) & 255) << 8)) >>> 0;
      b.meta[i * 4 + 1] = (slotCount + 1) * 2 + (isLate ? 1 : 0);
      b.state[i * 4 + 0] = 100;
      b.state[i * 4 + 3] = 0;
      slotCount++;
    }

    arena.check();
    for (let t = 0; t < duelTicks; t++) arena.step();
    arena.check();

    let eC = 0, lC = 0, eB = 0, lB = 0;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((b.meta[i * 4] & 1) === 0) continue;
      const lin = b.meta[i * 4 + 1];
      if ((lin & 1) === 0) { eC++; eB += b.meta[i * 4 + 2]; }
      else { lC++; lB += b.meta[i * 4 + 2]; }
    }
    return { eC, lC, eB: Math.floor(eB / 2), lB: Math.floor(lB / 2), res: arena.metrics().matterResidual };
  };

  const a = runHalf(false);
  const b = runHalf(true);
  const earlyCells = Math.round((a.eC + b.eC) * 0.5);
  const lateCells = Math.round((a.lC + b.lC) * 0.5);
  const earlyBonds = Math.round((a.eB + b.eB) * 0.5);
  const lateBonds = Math.round((a.lB + b.lB) * 0.5);
  const base = Math.max(1, earlyCells);
  const advantagePct = Math.round(((lateCells - earlyCells) / base) * 100);
  const lateWonBoth = a.lC > a.eC && b.lC > b.eC;
  const earlyWonBoth = a.eC > a.lC && b.eC > b.lC;
  const winner =
    lateWonBoth && advantagePct >= 4 ? "late" : earlyWonBoth && advantagePct <= -4 ? "early" : "tie";
  return {
    earlyTick: early.tick,
    lateTick: late.tick,
    duelTicks,
    earlyCells,
    lateCells,
    earlyBonds,
    lateBonds,
    winner,
    advantagePct,
    matterResidual: a.res + b.res,
  };
}
