/**
 * GENESIS — Bottom-Up Cellular Multicellularity Engine (Shared Spec + CPU Reference).
 *
 * ZERO `Organism` class. ZERO `reproduce()`.
 * Every living cell is 1 integer quantum of conserved matter.
 * Organisms, locomotion, cell differentiation, predation, fragmentation, regeneration,
 * propagule life cycles, and 3D-shaded calcified coral caves emerge strictly from local rules:
 *   - Full 128-bit cell genome (`u32[4]`):
 *       g0: cleavage angle, adhesion, max bonds, bilateral mirror, muscle amp/freq/lag, 8-bit kin key
 *       g1: 5-state GRN fates (base/interior/anoxic/tip/core), division energy, morphogen secretion,
 *           morphogen organizer threshold, contact inhibition (determinate body size & propagule budding)
 *       g2: heritable bond rest length, bend stiffness, buoyancy bias, evolvable sensor taxis target,
 *           mechanical bond strength, evolvable anoxic niche threshold
 *       g3: strictly isolated 32-bit neutral shadow genome (ZERO physical effect; measures selection vs drift!)
 *   - Physical adhesion bonds (up to 6 spring-muscle tendons per cell) with fixed child-frame rest angles
 *   - Kuramoto-coupled muscle contraction waves + anisotropic fluid drag (Resistive Force Theory)
 *   - Two-way hydrodynamic wake coupling (swimming muscles stir local fluid flow!)
 *   - Obligate O2 / anoxic metabolic incompatibility + thermodynamically honest scavenging & bond tearing
 *   - Calcifying coral terrain built physically from dead Calcifier cells
 *   - Exact integer matter conservation: sum(nutrient + organics + coral) + aliveCells === TOTAL_MATTER
 */

export const GW = 160;
export const GH = 96;
export const GSIZE = GW * GH;
export const CELL_WORLD_SCALE = 16; // 1 grid cell = 16 world units -> 2560 x 1536 world
export const WORLD_W = GW * CELL_WORLD_SCALE; // 2560
export const WORLD_H = GH * CELL_WORLD_SCALE; // 1536

export const MAX_CELLS = 16384;
export const MAX_BONDS = 6;
export const CORAL_SOLID_THRESHOLD = 4;

export const ROLE_PHOTO = 0; // Emerald: harvests light + nutrient, produces O2
export const ROLE_MUSCLE = 1; // Cyan: active oscillating spring-muscle & anisotropic fin
export const ROLE_PHAGO = 2; // Coral-Red: bites foreign unbonded cells, tears rival bonds
export const ROLE_ANOXIC = 3; // Violet: converts organics -> nutrient + high ATP (poisoned by high O2!)
export const ROLE_CALC = 4; // Ivory-Gold: tough armor; calcifies into solid coral rock on death
export const ROLE_SENSOR = 5; // Amber-White: senses evolved local gradient & steers muscle pacemaker

export const ROLE_NAMES = [
  "Photo",
  "Muscle",
  "Phagocyte",
  "Anoxic",
  "Calcifier",
  "Sensor",
] as const;

export const ROLE_COLORS = [
  "#36e88a",
  "#4de4ff",
  "#ff6b6b",
  "#c678ff",
  "#f4d88c",
  "#fff099",
] as const;

export const SENSOR_TARGET_NAMES = [
  "Light",
  "Organics",
  "Nutrients",
  "Morphogen",
  "Anoxic Vents",
  "Prey / O₂",
] as const;

export type GenesisPreset =
  | "cambrian_reef"
  | "abyssal_vents"
  | "coral_architects"
  | "predator_bloom"
  | "primordial_soup";

export type GenesisLens = "natural" | "oxygen" | "nutrients" | "muscles" | "lineages";

export type GenesisEpochKind = "none" | "vent_eruption" | "solar_bleach" | "reef_quake";

export interface PresetConfig {
  label: string;
  short: string;
  blurb: string;
  surfaceLight: number;
  ventStrength: number;
  currentStrength: number;
  initialCells: number;
  initialCoralArch: boolean;
  primordialOnly: boolean;
}

export const GENESIS_PRESETS: Record<GenesisPreset, PresetConfig> = {
  cambrian_reef: {
    label: "Cambrian Reef",
    short: "Full Radiation",
    blurb:
      "Sunlit surface + deep anoxic vents + calcified coral ridges. Watch phototroph canopies, anoxic benthic mats, undulating muscle-swimmers, and phagocyte hunters co-evolve.",
    surfaceLight: 1.0,
    ventStrength: 1.0,
    currentStrength: 1.0,
    initialCells: 2200,
    initialCoralArch: true,
    primordialOnly: false,
  },
  abyssal_vents: {
    label: "Abyssal Vents",
    short: "Anoxic Chemo-Life",
    blurb:
      "Dim twilight waters powered by hot hydrothermal vents along the abyssal floor. Violet anoxic catalysts, vent-seeking sensors, and crawling worm-chains dominate the dark.",
    surfaceLight: 0.28,
    ventStrength: 1.9,
    currentStrength: 0.9,
    initialCells: 1800,
    initialCoralArch: true,
    primordialOnly: false,
  },
  coral_architects: {
    label: "Coral Architects",
    short: "Living Reef Building",
    blurb:
      "Rich mineral flux and calcifier-rich lineages sculpt living towers, arches, and shaded caves out of dead cell skeletons — constantly rewriting light & current paths.",
    surfaceLight: 1.05,
    ventStrength: 0.85,
    currentStrength: 1.3,
    initialCells: 2400,
    initialCoralArch: true,
    primordialOnly: false,
  },
  predator_bloom: {
    label: "Predator Bloom",
    short: "Morphological Arms Race",
    blurb:
      "Fast phagocyte hunters rip rival bonds apart, driving selection for armored calcified shells, pulsing medusa escapes, and propagule-budding colonies.",
    surfaceLight: 1.0,
    ventStrength: 1.1,
    currentStrength: 1.1,
    initialCells: 2400,
    initialCoralArch: true,
    primordialOnly: false,
  },
  primordial_soup: {
    label: "Primordial Soup",
    short: "Single Cells → Bodies",
    blurb:
      "Starts with 100% unbonded single cells and flat sand. Watch adhesion bonds, morphogen patterning, multicellular bodies, muscle-wave swimming, and coral reefs emerge from scratch.",
    surfaceLight: 1.0,
    ventStrength: 1.0,
    currentStrength: 0.85,
    initialCells: 1600,
    initialCoralArch: false,
    primordialOnly: true,
  },
};

export interface DecodedGenome {
  // g0: cleavage, adhesion, oscillator, kin
  cleaveAngleDeg: number; // 0..180 deg
  adhesionProb: number; // 0..1
  maxBonds: number; // 0..6
  symmetryMirror: boolean;
  muscleAmp: number; // 0..1
  muscleFreq: number; // 0.06..0.28 rad/tick
  phaseLag: number; // -1.45..+1.45 rad
  kinKey: number; // 0..255

  // g1: 5-state GRN differentiation + morphogen organizer + determinate budding
  baseRole: number; // 0..5
  interiorRole: number; // 0..5 (expressed when neighborCount >= 2)
  anoxicRole: number; // 0..5 (expressed when O2 < anoxicTol)
  tipRole: number; // 0..5 (expressed at exposed ends: neighborCount == 1)
  coreRole: number; // 0..5 (expressed when morphA >= morphThreshold & bc >= 2)
  divEnergy: number; // 115..210
  morphSecretion: number; // 0..1
  morphThreshold: number; // 0.15..0.95
  contactInhibit: number; // 0..15 (0=unbounded, higher=tighter determinate body size -> propagule budding)
  propaguleBurst: boolean; // detached propagules launch with gentle ciliary kick

  // g2: biomechanics & evolvable sensory ecology
  bondRestLen: number; // 11.5..22.5
  bendStiffness: number; // 0.12..0.52
  buoyancyBias: number; // -0.06..+0.06
  sensorTarget: number; // 0..5
  bondStrength: number; // 34..64 rupture distance
  anoxicTol: number; // 0.20..0.55 O2 threshold

  // g3: strictly isolated neutral shadow genome (NEVER affects physics!)
  shadowBits: number;
}

/** Deterministic fast 32-bit hash (matches WGSL hash_u32 bit-for-bit). */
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

export function decodeGenome(g0: number, g1: number, g2: number, g3: number): DecodedGenome {
  const cleaveSteps = g0 & 15; // 0..15 -> 0..180 deg in 12 deg steps
  const adhNib = (g0 >>> 4) & 15;
  const adhesion = adhNib / 15;
  const maxBonds = adhNib === 0 ? 0 : 1 + (((g0 >>> 8) & 7) % 6);
  const symmetryMirror = ((g0 >>> 11) & 1) === 1;
  const muscleAmp = ((g0 >>> 12) & 15) / 15;
  const muscleFreq = 0.06 + (((g0 >>> 16) & 15) / 15) * 0.22;
  const phaseLag = ((((g0 >>> 20) & 15) / 15) * 2 - 1) * 1.45;
  const kinKey = (g0 >>> 24) & 255;

  const baseRole = (g1 & 7) % 6;
  const interiorRole = ((g1 >>> 3) & 7) % 6;
  const anoxicRole = ((g1 >>> 6) & 7) % 6;
  const tipRole = ((g1 >>> 9) & 7) % 6;
  const divEnergy = 115 + (((g1 >>> 12) & 15) / 15) * 95;
  const morphSecretion = ((g1 >>> 16) & 15) / 15;
  const coreRole = ((g1 >>> 20) & 7) % 6;
  const morphThreshold = 0.15 + (((g1 >>> 23) & 15) / 15) * 0.8;
  const contactInhibit = (g1 >>> 27) & 15;
  const propaguleBurst = ((g1 >>> 31) & 1) === 1;

  const bondRestLen = 11.5 + ((g2 & 15) / 15) * 11.0;
  const bendStiffness = 0.12 + (((g2 >>> 4) & 15) / 15) * 0.4;
  const buoyancyBias = ((((g2 >>> 8) & 15) / 15) * 2 - 1) * 0.06;
  const sensorTarget = ((g2 >>> 12) & 7) % 6;
  const bondStrength = 34 + (((g2 >>> 15) & 15) / 15) * 30;
  const anoxicTol = 0.2 + (((g2 >>> 19) & 15) / 15) * 0.35;

  return {
    cleaveAngleDeg: cleaveSteps * 12,
    adhesionProb: adhesion,
    maxBonds,
    symmetryMirror,
    muscleAmp,
    muscleFreq,
    phaseLag,
    kinKey,
    baseRole,
    interiorRole,
    anoxicRole,
    tipRole,
    coreRole,
    divEnergy,
    morphSecretion,
    morphThreshold,
    contactInhibit,
    propaguleBurst,
    bondRestLen,
    bendStiffness,
    buoyancyBias,
    sensorTarget,
    bondStrength,
    anoxicTol,
    shadowBits: g3 >>> 0,
  };
}

export function encodeGenome(
  d: Partial<DecodedGenome> &
    Pick<
      DecodedGenome,
      | "cleaveAngleDeg"
      | "adhesionProb"
      | "maxBonds"
      | "symmetryMirror"
      | "muscleAmp"
      | "muscleFreq"
      | "phaseLag"
      | "kinKey"
      | "baseRole"
      | "interiorRole"
      | "anoxicRole"
      | "tipRole"
      | "divEnergy"
      | "morphSecretion"
    >,
  seedExtra = 0,
): [number, number, number, number] {
  const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  const cleaveSteps = clampI(d.cleaveAngleDeg / 12, 0, 15);
  const adh = clampI(d.adhesionProb * 15, 0, 15);
  const mb = clampI(Math.max(1, d.maxBonds) - 1, 0, 5);
  const sym = d.symmetryMirror ? 1 : 0;
  const mAmp = clampI(d.muscleAmp * 15, 0, 15);
  const mFreq = clampI(((d.muscleFreq - 0.06) / 0.22) * 15, 0, 15);
  const pLag = clampI(((d.phaseLag / 1.45 + 1) * 0.5) * 15, 0, 15);
  const kin = d.kinKey & 255;

  const g0 =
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
  const mSec = clampI(d.morphSecretion * 15, 0, 15);
  const coreR = (d.coreRole ?? d.interiorRole) % 6;
  const mThr = clampI((((d.morphThreshold ?? 0.48) - 0.15) / 0.8) * 15, 0, 15);
  const cInh = clampI(d.contactInhibit ?? 6, 0, 15);
  const pBurst = d.propaguleBurst ? 1 : 0;

  const g1 =
    ((d.baseRole % 6) |
      ((d.interiorRole % 6) << 3) |
      ((d.anoxicRole % 6) << 6) |
      ((d.tipRole % 6) << 9) |
      (divE << 12) |
      (mSec << 16) |
      (coreR << 20) |
      (mThr << 23) |
      (cInh << 27) |
      (pBurst << 31)) >>>
    0;

  const rLen = clampI((((d.bondRestLen ?? 15.5) - 11.5) / 11.0) * 15, 0, 15);
  const bStiff = clampI((((d.bendStiffness ?? 0.28) - 0.12) / 0.4) * 15, 0, 15);
  const buoy = clampI((((d.buoyancyBias ?? 0) / 0.06 + 1) * 0.5) * 15, 0, 15);
  const sTgt = (d.sensorTarget ?? 0) % 6;
  const bStr = clampI((((d.bondStrength ?? 52) - 34) / 30) * 15, 0, 15);
  const aTol = clampI((((d.anoxicTol ?? 0.34) - 0.2) / 0.35) * 15, 0, 15);
  const salt = (seedExtra & 0x1ff) << 23;

  const g2 = (rLen | (bStiff << 4) | (buoy << 8) | (sTgt << 12) | (bStr << 15) | (aTol << 19) | salt) >>> 0;
  const g3 = (d.shadowBits !== undefined ? d.shadowBits : hashU32(g0 ^ g1 ^ Math.imul(seedExtra | 1, 0x9e3779b1))) >>> 0;

  return [g0, g1, g2, g3];
}

export function popcount8(v: number): number {
  let x = v & 255;
  let c = 0;
  while (x) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
}

export function popcount32(v: number): number {
  let x = v >>> 0;
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

export interface GenesisStateBuffers {
  // Cell SoA buffers (size MAX_CELLS, directly mirror GPU storage buffers!)
  posVel: Float32Array; // vec4 per cell: x, y, vx, vy
  state: Float32Array; // vec4 per cell: energy, angle, phase, age
  meta: Uint32Array; // vec4 per cell: [alive|(role<<1)|(kin<<8)|(gen<<16), lineageId, bondCount, flags]
  genome: Uint32Array; // vec4 per cell: g0, g1, g2, g3
  bondPartner: Int32Array; // MAX_CELLS * MAX_BONDS (-1 = empty)
  bondRestLen: Float32Array; // MAX_CELLS * MAX_BONDS
  bondRestAng: Float32Array; // MAX_CELLS * MAX_BONDS
  bondPhaseOff: Float32Array; // MAX_CELLS * MAX_BONDS

  // Grid SoA buffers (size GSIZE = GW * GH)
  gridMatter: Uint32Array; // vec4 per cell: [nutrient, organics, coral, reserved]
  gridEnv: Float32Array; // vec4 per cell: [light, oxygen, morphA, flowAngle]
  gridFlow: Float32Array; // vec2 per cell: [flowX, flowY]

  totalMatter: number;
  tick: number;
}

export interface ClusterNodeSchematic {
  id: number;
  dx: number;
  dy: number;
  role: number;
  angle: number;
  neighbors: number[]; // local indices into nodes array
}

export interface ClusterSummary {
  rootCell: number;
  cellIndices: number[];
  size: number;
  bondCount: number;
  roleCounts: [number, number, number, number, number, number];
  meanEnergy: number;
  maxGen: number;
  lineageId: number;
  centerX: number;
  centerY: number;
  speed: number;
  elongation: number; // PCA axis ratio >= 1 (1=round/radial, >2.5=worm/ribbon)
  withinEntropy: number; // intra-cluster cellular differentiation entropy (bits)
  nodes: ClusterNodeSchematic[];
  genome: DecodedGenome;
  archetypeName: string;
}

export interface GenesisHistoryPoint {
  tick: number;
  aliveCells: number;
  clusterCount: number;
  maxClusterSize: number;
  multiFrac: number; // fraction of cells in clusters of size >= 3
  coralMass: number;
  meanO2: number;
  morphoDiversity: number;
  withinClusterH: number;
  roleCounts: [number, number, number, number, number, number];
}

export interface GenesisMetrics {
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
  roleCounts: [number, number, number, number, number, number];
  roleEntropy: number;
  // Emergent morphology & evolutionary selection telemetry (zero organism class!)
  meanElongation: number;
  meanClusterSpeed: number;
  withinClusterH: number;
  morphoDiversity: number;
  funcDiversity: number;
  shadowDiversity: number;
  selectionRatio: number;
  // Counters
  births: number;
  deaths: number;
  bites: number;
  calcifications: number;
}

export function classifyClusterArchetype(
  size: number,
  roles: [number, number, number, number, number, number],
  g: DecodedGenome,
  elongation = 1.0,
): string {
  if (size === 1) {
    if (roles[ROLE_PHAGO]) return "Free Phagocyte";
    if (roles[ROLE_ANOXIC]) return "Anoxic Microbe";
    if (roles[ROLE_CALC]) return "Calcified Spore";
    if (roles[ROLE_SENSOR]) return "Motile Swimmer-Spore";
    return "Single Photocyte";
  }
  const hasMuscle = roles[ROLE_MUSCLE] > 0;
  const hasPhago = roles[ROLE_PHAGO] > 0;
  const hasCalc = roles[ROLE_CALC] > 0;
  const hasAnoxic = roles[ROLE_ANOXIC] > 0;
  const hasPhoto = roles[ROLE_PHOTO] > 0;
  const distinctRoles = roles.filter((c) => c > 0).length;

  if (hasPhago && hasMuscle && size >= 4) {
    return elongation >= 2.2 || g.cleaveAngleDeg <= 36 ? "Apex Swimmer-Worm" : "Predatory Medusa";
  }
  if (hasCalc && hasPhoto && size >= 5) return "Calcifying Reef Coral";
  if (hasAnoxic && hasPhoto && distinctRoles >= 3) return "Redox Chimera Holobiont";
  if (hasAnoxic && hasMuscle) return "Abyssal Chemo-Crawler";
  if (hasMuscle && size >= 4) {
    return elongation >= 2.3 || g.cleaveAngleDeg <= 36
      ? "Undulating Ribbon"
      : g.cleaveAngleDeg >= 96
        ? "Pulsing Star-Jelly"
        : "Ciliated Siphonophore";
  }
  if (hasPhoto && size >= 4) return elongation >= 2.2 ? "Photosynthetic Kelp-Chain" : "Colonial Frond Cluster";
  if (hasPhago) return "Hunter Pack";
  if (hasCalc) return "Armored Cyst Colony";
  return `Emergent ${size}-Cell Cluster`;
}

/** Compute PCA elongation (major/minor axis ratio >= 1) for a list of cell indices. */
function computeClusterElongation(buf: GenesisStateBuffers, cells: number[], cx: number, cy: number): number {
  if (cells.length < 3) return cells.length === 2 ? 1.8 : 1.0;
  let cxx = 0,
    cyy = 0,
    cxy = 0;
  for (let k = 0; k < cells.length; k++) {
    const idx = cells[k];
    const dx = buf.posVel[idx * 4 + 0] - cx;
    const dy = buf.posVel[idx * 4 + 1] - cy;
    cxx += dx * dx;
    cyy += dy * dy;
    cxy += dx * dy;
  }
  const inv = 1 / cells.length;
  cxx *= inv;
  cyy *= inv;
  cxy *= inv;
  const tr = cxx + cyy;
  const disc = Math.sqrt(Math.max(0, (cxx - cyy) * (cxx - cyy) + 4 * cxy * cxy));
  const l1 = Math.max(16, (tr + disc) * 0.5);
  const l2 = Math.max(16, (tr - disc) * 0.5);
  return Math.min(8, Math.sqrt(l1 / l2));
}

/** Build deterministic initial conserved world buffers (shared by BOTH WebGPU and CPU backends!). */
export function createInitialGenesisState(seed: number, preset: GenesisPreset): GenesisStateBuffers {
  const cfg = GENESIS_PRESETS[preset];
  const posVel = new Float32Array(MAX_CELLS * 4);
  const state = new Float32Array(MAX_CELLS * 4);
  const meta = new Uint32Array(MAX_CELLS * 4);
  const genome = new Uint32Array(MAX_CELLS * 4);
  const bondPartner = new Int32Array(MAX_CELLS * MAX_BONDS).fill(-1);
  const bondRestLen = new Float32Array(MAX_CELLS * MAX_BONDS);
  const bondRestAng = new Float32Array(MAX_CELLS * MAX_BONDS);
  const bondPhaseOff = new Float32Array(MAX_CELLS * MAX_BONDS);

  const gridMatter = new Uint32Array(GSIZE * 4);
  const gridEnv = new Float32Array(GSIZE * 4);
  const gridFlow = new Float32Array(GSIZE * 2);

  // 1. Seed conserved reef grid: nutrient gradient + benthic organics + optional sculpted calcified coral arches
  for (let gy = 0; gy < GH; gy++) {
    const depthFrac = gy / (GH - 1); // 0 = sunlit top, 1 = abyssal bottom
    for (let gx = 0; gx < GW; gx++) {
      const idx = gy * GW + gx;
      const r = hash3(seed, gx, gy);
      let coral = 0;
      if (cfg.initialCoralArch) {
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
        coral = 4; // flat basal bedrock
      }
      const nutrient = coral >= CORAL_SOLID_THRESHOLD ? 0 : 1 + (depthFrac > 0.55 ? 1 : 0) + ((r >>> 4) % 2);
      const organics = coral >= CORAL_SOLID_THRESHOLD ? 0 : depthFrac > 0.7 ? 2 + ((r >>> 8) & 1) : (r >>> 8) & 1;

      gridMatter[idx * 4 + 0] = nutrient;
      gridMatter[idx * 4 + 1] = organics;
      gridMatter[idx * 4 + 2] = coral;
      gridMatter[idx * 4 + 3] = 0;

      gridEnv[idx * 4 + 0] = Math.max(0, (1 - depthFrac * 0.88) * cfg.surfaceLight);
      gridEnv[idx * 4 + 1] = Math.max(0.08, 0.85 - depthFrac * 0.65); // O2 high at top, anoxic at bottom
      gridEnv[idx * 4 + 2] = 0;
      gridEnv[idx * 4 + 3] = 0;
    }
  }

  // 2. Seed living founder cells (either 100% unbonded primordial spores or rich multi-cell founders!)
  let nextSlot = 0;
  let nextLineage = 1;
  const targetCells = Math.min(MAX_CELLS - 512, cfg.initialCells);

  // Child rest angle in child's own local frame is PI (opposite to parent -> child direction)!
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
  while (nextSlot < targetCells && attempts < targetCells * 4) {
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
    const arch = r1 % 6;

    // Craft diverse heritable founder genomes (all encoded strictly in the 128-bit cell genome!)
    let g: DecodedGenome;
    if (cfg.primordialOnly) {
      g = {
        cleaveAngleDeg: (r1 & 15) * 12,
        adhesionProb: 0.18 + ((r1 >>> 4) & 3) * 0.14,
        maxBonds: 1 + ((r1 >>> 8) % 3),
        symmetryMirror: ((r1 >>> 11) & 1) === 1,
        muscleAmp: ((r1 >>> 12) & 7) / 15,
        muscleFreq: 0.12,
        phaseLag: (((r1 >>> 16) & 7) / 7 - 0.5) * 1.6,
        kinKey: r2 & 255,
        baseRole: depthFrac > 0.65 ? ROLE_ANOXIC : ROLE_PHOTO,
        interiorRole: ROLE_PHOTO,
        anoxicRole: ROLE_ANOXIC,
        tipRole: ROLE_MUSCLE,
        coreRole: ROLE_CALC,
        divEnergy: 145,
        morphSecretion: 0.45,
        morphThreshold: 0.45,
        contactInhibit: 5,
        propaguleBurst: true,
        bondRestLen: 15.0,
        bendStiffness: 0.28,
        buoyancyBias: 0,
        sensorTarget: depthFrac > 0.65 ? 4 : 0,
        bondStrength: 50,
        anoxicTol: 0.34,
        shadowBits: hash3(seed, linId, 991),
      };
    } else if (arch === 0 || arch === 1) {
      // Sunlit branching photosynthetic frond / coral architect
      g = {
        cleaveAngleDeg: preset === "coral_architects" ? 60 : 48 + (r1 & 3) * 12,
        adhesionProb: 0.88,
        maxBonds: 4,
        symmetryMirror: true,
        muscleAmp: 0.35,
        muscleFreq: 0.11,
        phaseLag: 0.65,
        kinKey: r2 & 255,
        baseRole: ROLE_PHOTO,
        interiorRole: preset === "coral_architects" ? ROLE_CALC : ROLE_PHOTO,
        anoxicRole: ROLE_ANOXIC,
        tipRole: ROLE_MUSCLE,
        coreRole: ROLE_CALC,
        divEnergy: 140,
        morphSecretion: 0.65,
        morphThreshold: 0.42,
        contactInhibit: 6,
        propaguleBurst: true,
        bondRestLen: 15.5,
        bendStiffness: 0.42,
        buoyancyBias: -0.02,
        sensorTarget: 0, // Light
        bondStrength: 56,
        anoxicTol: 0.32,
        shadowBits: hash3(seed, linId, 991),
      };
    } else if (arch === 2) {
      // Undulating muscle swimmer / sleek ribbon worm
      g = {
        cleaveAngleDeg: 0,
        adhesionProb: 0.94,
        maxBonds: 2,
        symmetryMirror: false,
        muscleAmp: 0.95,
        muscleFreq: 0.22,
        phaseLag: 0.95,
        kinKey: r2 & 255,
        baseRole: ROLE_MUSCLE,
        interiorRole: ROLE_MUSCLE,
        anoxicRole: ROLE_ANOXIC,
        tipRole: ROLE_SENSOR,
        coreRole: ROLE_PHOTO,
        divEnergy: 150,
        morphSecretion: 0.5,
        morphThreshold: 0.55,
        contactInhibit: 8,
        propaguleBurst: true,
        bondRestLen: 17.0,
        bendStiffness: 0.22,
        buoyancyBias: -0.01,
        sensorTarget: 2, // Nutrients
        bondStrength: 58,
        anoxicTol: 0.3,
        shadowBits: hash3(seed, linId, 991),
      };
    } else if (arch === 3) {
      // Phagocyte hunter cluster (coral-red jaws + cyan tail muscles + prey-seeking sensor!)
      g = {
        cleaveAngleDeg: preset === "predator_bloom" ? 12 : 24,
        adhesionProb: 0.9,
        maxBonds: 3,
        symmetryMirror: true,
        muscleAmp: 0.9,
        muscleFreq: 0.24,
        phaseLag: 0.88,
        kinKey: r2 & 255,
        baseRole: ROLE_PHAGO,
        interiorRole: ROLE_MUSCLE,
        anoxicRole: ROLE_PHAGO,
        tipRole: ROLE_PHAGO,
        coreRole: ROLE_SENSOR,
        divEnergy: 155,
        morphSecretion: 0.35,
        morphThreshold: 0.5,
        contactInhibit: 9,
        propaguleBurst: true,
        bondRestLen: 14.5,
        bendStiffness: 0.26,
        buoyancyBias: 0.0,
        sensorTarget: 5, // Prey / O2
        bondStrength: 54,
        anoxicTol: 0.24,
        shadowBits: hash3(seed, linId, 991),
      };
    } else if (arch === 4) {
      // Radial pulsing medusa / star-jelly
      g = {
        cleaveAngleDeg: 108,
        adhesionProb: 0.92,
        maxBonds: 5,
        symmetryMirror: true,
        muscleAmp: 0.86,
        muscleFreq: 0.16,
        phaseLag: 0.25,
        kinKey: r2 & 255,
        baseRole: ROLE_PHOTO,
        interiorRole: ROLE_SENSOR,
        anoxicRole: ROLE_ANOXIC,
        tipRole: ROLE_MUSCLE,
        coreRole: ROLE_PHOTO,
        divEnergy: 148,
        morphSecretion: 0.75,
        morphThreshold: 0.45,
        contactInhibit: 7,
        propaguleBurst: true,
        bondRestLen: 16.5,
        bendStiffness: 0.32,
        buoyancyBias: -0.025,
        sensorTarget: 0, // Light
        bondStrength: 56,
        anoxicTol: 0.32,
        shadowBits: hash3(seed, linId, 991),
      };
    } else {
      // Abyssal anoxic chemo-catalyst & armored shell builder
      g = {
        cleaveAngleDeg: 72,
        adhesionProb: 0.88,
        maxBonds: 4,
        symmetryMirror: true,
        muscleAmp: 0.58,
        muscleFreq: 0.14,
        phaseLag: 0.7,
        kinKey: r2 & 255,
        baseRole: depthFrac > 0.5 ? ROLE_ANOXIC : ROLE_CALC,
        interiorRole: ROLE_CALC,
        anoxicRole: ROLE_ANOXIC,
        tipRole: ROLE_SENSOR,
        coreRole: ROLE_CALC,
        divEnergy: 145,
        morphSecretion: 0.55,
        morphThreshold: 0.4,
        contactInhibit: 6,
        propaguleBurst: false,
        bondRestLen: 14.0,
        bendStiffness: 0.44,
        buoyancyBias: 0.03,
        sensorTarget: 4, // Anoxic Vents
        bondStrength: 60,
        anoxicTol: 0.44,
        shadowBits: hash3(seed, linId, 991),
      };
    }

    const enc = encodeGenome(g, linId);
    const clusterInitSize = cfg.primordialOnly ? 1 : Math.min(targetCells - nextSlot, 3 + (r2 % 5));
    const baseAngle = ((r1 >>> 16) / 65535) * Math.PI * 2;
    const prevSlots: number[] = [];

    for (let k = 0; k < clusterInitSize; k++) {
      const slot = nextSlot++;
      const cleaveRad = ((g.cleaveAngleDeg * Math.PI) / 180) * (g.symmetryMirror && k % 2 === 1 ? -1 : 1);
      let px = cx;
      let py = cy;
      let ang = baseAngle;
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

      const role =
        k === 0
          ? g.baseRole
          : k === clusterInitSize - 1
            ? g.tipRole
            : depthFrac > 0.65
              ? g.anoxicRole
              : g.interiorRole;

      posVel[slot * 4 + 0] = px;
      posVel[slot * 4 + 1] = py;
      posVel[slot * 4 + 2] = 0;
      posVel[slot * 4 + 3] = 0;

      state[slot * 4 + 0] = 88 + (r2 & 31); // energy
      state[slot * 4 + 1] = ang;
      state[slot * 4 + 2] = k * g.phaseLag;
      state[slot * 4 + 3] = 0; // age

      meta[slot * 4 + 0] = (1 | (role << 1) | (g.kinKey << 8) | (0 << 16)) >>> 0;
      meta[slot * 4 + 1] = linId;
      meta[slot * 4 + 2] = 0; // bondCount
      meta[slot * 4 + 3] = 0;

      genome[slot * 4 + 0] = enc[0];
      genome[slot * 4 + 1] = enc[1];
      genome[slot * 4 + 2] = enc[2];
      genome[slot * 4 + 3] = enc[3];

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
    genome,
    bondPartner,
    bondRestLen,
    bondRestAng,
    bondPhaseOff,
    gridMatter,
    gridEnv,
    gridFlow,
    totalMatter,
    tick: 0,
  };
}

/** Exact integer matter sum across all grid pools + all alive cells. */
export function computeTotalMatter(buf: GenesisStateBuffers): {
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
  let nutrient = 0,
    organics = 0,
    coral = 0;
  for (let i = 0; i < GSIZE; i++) {
    nutrient += buf.gridMatter[i * 4 + 0];
    organics += buf.gridMatter[i * 4 + 1];
    coral += buf.gridMatter[i * 4 + 2];
  }
  return { total: alive + nutrient + organics + coral, alive, nutrient, organics, coral };
}

/** Shared metrics + morphospace + shadow-selection analyzer (used identically by BOTH WebGPU and CPU engines!). */
export function computeGenesisMetrics(
  buf: GenesisStateBuffers,
  counters: { births: number; deaths: number; bites: number; calcifications: number },
  freeSlotsOverride?: number,
): GenesisMetrics {
  const counts = computeTotalMatter(buf);
  const roleCounts: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  let totalBonds = 0,
    maxGen = 0;
  const seen = new Uint8Array(MAX_CELLS);
  let clusterCount = 0,
    maxClusterSize = 0,
    multiCells = 0,
    multiClusters = 0;
  let elongSum = 0,
    speedSum = 0,
    withinHSum = 0;
  const morphoBins = new Set<number>();
  const q: number[] = [];
  const sampleAlive: number[] = [];

  for (let i = 0; i < MAX_CELLS; i++) {
    const m0 = buf.meta[i * 4];
    if ((m0 & 1) === 0) continue;
    if (sampleAlive.length < 96) sampleAlive.push(i);
    const r = (m0 >>> 1) & 7;
    const gen = (m0 >>> 16) & 0xffff;
    if (r < 6) roleCounts[r]++;
    if (gen > maxGen) maxGen = gen;
    totalBonds += buf.meta[i * 4 + 2];
    if (!seen[i]) {
      clusterCount++;
      seen[i] = 1;
      q.length = 0;
      q.push(i);
      let head = 0;
      let cx = 0,
        cy = 0,
        vx = 0,
        vy = 0;
      const cRoles = [0, 0, 0, 0, 0, 0];
      while (head < q.length) {
        const u = q[head++];
        const ur = (buf.meta[u * 4] >>> 1) & 7;
        if (ur < 6) cRoles[ur]++;
        cx += buf.posVel[u * 4 + 0];
        cy += buf.posVel[u * 4 + 1];
        vx += buf.posVel[u * 4 + 2];
        vy += buf.posVel[u * 4 + 3];
        const bc = buf.meta[u * 4 + 2];
        for (let k = 0; k < bc; k++) {
          const v = buf.bondPartner[u * MAX_BONDS + k];
          if (v >= 0 && v < MAX_CELLS && (buf.meta[v * 4] & 1) === 1 && !seen[v]) {
            seen[v] = 1;
            q.push(v);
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
        let hW = 0;
        let dom1 = 0,
          dom2 = 0;
        for (let rr = 0; rr < 6; rr++) {
          if (cRoles[rr] > 0) {
            const p = cRoles[rr] / sz;
            hW -= p * Math.log2(p);
          }
          if (cRoles[rr] > cRoles[dom1]) {
            dom2 = dom1;
            dom1 = rr;
          } else if (rr !== dom1 && cRoles[rr] > cRoles[dom2]) {
            dom2 = rr;
          }
        }
        elongSum += elong;
        speedSum += spd;
        withinHSum += hW;

        const sizeBin = sz < 6 ? 0 : sz < 12 ? 1 : sz < 24 ? 2 : 3;
        const elongBin = elong < 1.5 ? 0 : elong < 2.4 ? 1 : 2;
        const hBin = hW < 0.35 ? 0 : hW < 1.0 ? 1 : 2;
        morphoBins.add((sizeBin << 8) | (elongBin << 6) | (hBin << 4) | ((dom1 & 7) << 1) | (cRoles[dom2] > 0 ? 1 : 0));
      }
    }
  }

  let o2Sum = 0;
  for (let i = 0; i < GSIZE; i++) o2Sum += buf.gridEnv[i * 4 + 1];
  let roleEntropy = 0;
  for (const c of roleCounts) {
    if (c > 0 && counts.alive > 0) {
      const p = c / counts.alive;
      roleEntropy -= p * Math.log2(p);
    }
  }

  // Pairwise functional (all 87 functional bits across g0..g2) vs strictly-neutral shadow (32 bits in g3) Hamming diversity
  let funcDistSum = 0,
    shadowDistSum = 0,
    pairs = 0;
  const nS = sampleAlive.length;
  for (let a = 0; a < nS; a++) {
    const ia = sampleAlive[a];
    const fa0 = buf.genome[ia * 4 + 0];
    const fa1 = buf.genome[ia * 4 + 1];
    const fa2 = buf.genome[ia * 4 + 2] & 0x7fffff;
    const sa = buf.genome[ia * 4 + 3];
    for (let b = a + 1; b < nS; b += 2) {
      const ib = sampleAlive[b];
      const fDiff =
        popcount32(fa0 ^ buf.genome[ib * 4 + 0]) +
        popcount32(fa1 ^ buf.genome[ib * 4 + 1]) +
        popcount32(fa2 ^ (buf.genome[ib * 4 + 2] & 0x7fffff));
      funcDistSum += fDiff / 87;
      shadowDistSum += popcount32(sa ^ buf.genome[ib * 4 + 3]) / 32;
      pairs++;
    }
  }
  const funcDiversity = pairs > 0 ? funcDistSum / pairs : 0;
  const shadowDiversity = pairs > 0 ? shadowDistSum / pairs : 0;
  const selectionRatio = shadowDiversity > 0.005 ? funcDiversity / shadowDiversity : 1;

  return {
    tick: buf.tick,
    aliveCells: counts.alive,
    freeSlots: freeSlotsOverride ?? MAX_CELLS - counts.alive,
    clusterCount,
    maxClusterSize,
    meanClusterSize: clusterCount > 0 ? counts.alive / clusterCount : 0,
    multiFrac: counts.alive > 0 ? multiCells / counts.alive : 0,
    totalBonds: Math.floor(totalBonds / 2),
    maxGeneration: maxGen,
    nutrientTotal: counts.nutrient,
    organicsTotal: counts.organics,
    coralTotal: counts.coral,
    totalMatter: buf.totalMatter,
    matterResidual: counts.total - buf.totalMatter,
    meanO2: o2Sum / GSIZE,
    roleCounts,
    roleEntropy,
    meanElongation: multiClusters > 0 ? elongSum / multiClusters : 1.0,
    meanClusterSpeed: multiClusters > 0 ? speedSum / multiClusters : 0,
    withinClusterH: multiClusters > 0 ? withinHSum / multiClusters : 0,
    morphoDiversity: morphoBins.size,
    funcDiversity,
    shadowDiversity,
    selectionRatio,
    births: counters.births,
    deaths: counters.deaths,
    bites: counters.bites,
    calcifications: counters.calcifications,
  };
}

/** Connected-component cluster finder over live adhesion bonds (zero `Organism` class — inferred purely from bonds!). */
export function inspectClusterAtCell(buf: GenesisStateBuffers, startCell: number): ClusterSummary | null {
  if (startCell < 0 || startCell >= MAX_CELLS || (buf.meta[startCell * 4] & 1) === 0) return null;
  const visited = new Map<number, number>();
  visited.set(startCell, 0);
  const cells = [startCell];
  let bondEdges = 0;
  const roleCounts: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  let eSum = 0,
    xSum = 0,
    ySum = 0,
    vxSum = 0,
    vySum = 0,
    maxGen = 0;

  for (let head = 0; head < cells.length; head++) {
    const u = cells[head];
    const m0 = buf.meta[u * 4];
    const role = (m0 >>> 1) & 7;
    const gen = (m0 >>> 16) & 0xffff;
    if (role < 6) roleCounts[role]++;
    if (gen > maxGen) maxGen = gen;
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

  const cx = xSum / cells.length;
  const cy = ySum / cells.length;
  const elongation = computeClusterElongation(buf, cells, cx, cy);
  const speed = Math.hypot(vxSum / cells.length, vySum / cells.length);
  let withinEntropy = 0;
  for (const c of roleCounts) {
    if (c > 0) {
      const p = c / cells.length;
      withinEntropy -= p * Math.log2(p);
    }
  }

  const nodes: ClusterNodeSchematic[] = cells.map((u) => {
    const neighbors: number[] = [];
    const bc = buf.meta[u * 4 + 2];
    for (let k = 0; k < bc; k++) {
      const v = buf.bondPartner[u * MAX_BONDS + k];
      const lv = visited.get(v);
      if (lv !== undefined) neighbors.push(lv);
    }
    return {
      id: u,
      dx: buf.posVel[u * 4 + 0] - cx,
      dy: buf.posVel[u * 4 + 1] - cy,
      role: (buf.meta[u * 4] >>> 1) & 7,
      angle: buf.state[u * 4 + 1],
      neighbors,
    };
  });

  const g = decodeGenome(
    buf.genome[startCell * 4 + 0],
    buf.genome[startCell * 4 + 1],
    buf.genome[startCell * 4 + 2],
    buf.genome[startCell * 4 + 3],
  );
  return {
    rootCell: startCell,
    cellIndices: cells,
    size: cells.length,
    bondCount: Math.floor(bondEdges / 2),
    roleCounts,
    meanEnergy: eSum / cells.length,
    maxGen,
    lineageId: buf.meta[startCell * 4 + 1],
    centerX: cx,
    centerY: cy,
    speed,
    elongation,
    withinEntropy,
    nodes,
    genome: g,
    archetypeName: classifyClusterArchetype(cells.length, roleCounts, g, elongation),
  };
}

/** Exact conserved CPU reference engine (used by unit tests, headless audits, and automatic non-WebGPU fallback!). */
export function createGenesisCpuEngine(seed: number, preset: GenesisPreset) {
  const cfg = GENESIS_PRESETS[preset];
  const buf = createInitialGenesisState(seed, preset);

  const cellHead = new Int32Array(GSIZE);
  const cellNext = new Int32Array(MAX_CELLS);
  const gridNextN = new Uint32Array(GSIZE);
  const gridNextO = new Uint32Array(GSIZE);
  const envNextO2 = new Float32Array(GSIZE);
  const envNextMorph = new Float32Array(GSIZE);
  const wakeX = new Float32Array(GSIZE);
  const wakeY = new Float32Array(GSIZE);
  const forceX = new Float32Array(MAX_CELLS);
  const forceY = new Float32Array(MAX_CELLS);
  const torqueSum = new Float32Array(MAX_CELLS);
  const phaseDelta = new Float32Array(MAX_CELLS);
  const energyDelta = new Float32Array(MAX_CELLS);
  const damageTaken = new Float32Array(MAX_CELLS);
  const tearMarked = new Uint8Array(MAX_CELLS);
  const freeStack = new Int32Array(MAX_CELLS);
  const aliveAtStart = new Uint8Array(MAX_CELLS);
  let freeTop = 0;

  for (let i = MAX_CELLS - 1; i >= 0; i--) {
    if ((buf.meta[i * 4] & 1) === 0) freeStack[freeTop++] = i;
  }

  let births = 0;
  let deaths = 0;
  let bites = 0;
  let calcifications = 0;
  let mutationScale = 1;
  let lightOverride = 1;
  let epochKind: GenesisEpochKind = "none";
  let epochRemaining = 0;
  const eddies: Array<{ x: number; y: number; strength: number; ttl: number }> = [];
  const history: GenesisHistoryPoint[] = [];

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

  function addBondSymmetric(u: number, v: number, restLen: number, parentRelAng: number, phaseOff: number) {
    const cu = buf.meta[u * 4 + 2];
    const cv = buf.meta[v * 4 + 2];
    if (cu >= MAX_BONDS || cv >= MAX_BONDS) return;
    for (let k = 0; k < cu; k++) if (buf.bondPartner[u * MAX_BONDS + k] === v) return;
    buf.bondPartner[u * MAX_BONDS + cu] = v;
    buf.bondRestLen[u * MAX_BONDS + cu] = restLen;
    buf.bondRestAng[u * MAX_BONDS + cu] = parentRelAng;
    buf.bondPhaseOff[u * MAX_BONDS + cu] = phaseOff;
    buf.meta[u * 4 + 2] = cu + 1;

    buf.bondPartner[v * MAX_BONDS + cv] = u;
    buf.bondRestLen[v * MAX_BONDS + cv] = restLen;
    buf.bondRestAng[v * MAX_BONDS + cv] = Math.PI; // child local frame back to parent!
    buf.bondPhaseOff[v * MAX_BONDS + cv] = -phaseOff;
    buf.meta[v * 4 + 2] = cv + 1;
  }

  /** Mutate g0, g1, g2 AND g3 (shadow) with identical per-word probability using independent shadow hash! */
  function mutateGenome(g0: number, g1: number, g2: number, g3: number, r: number): [number, number, number, number] {
    if (mutationScale <= 0) return [g0 >>> 0, g1 >>> 0, g2 >>> 0, g3 >>> 0];
    let n0 = g0 >>> 0;
    let n1 = g1 >>> 0;
    let n2 = g2 >>> 0;
    let n3 = g3 >>> 0;
    const tries = mutationScale >= 2 ? 3 : 1;
    for (let pass = 0; pass < tries; pass++) {
      const h = pass === 0 ? r : hashU32(r ^ Math.imul(pass, 0x9e3779b9));
      const h2 = hashU32(h ^ 0x6c8e9cf5);
      const hShadow = hashU32(h ^ 0xa5a55a5a);
      if ((h & 3) === 0) n0 = (n0 ^ (1 << ((h >>> 2) & 31))) >>> 0;
      if (((h >>> 8) & 3) === 0) n1 = (n1 ^ (1 << ((h >>> 10) & 31))) >>> 0;
      if ((h2 & 3) === 0) n2 = (n2 ^ (1 << ((h2 >>> 2) % 23))) >>> 0;
      // Matched neutral mutation on shadow word g3 (strictly isolated from physical RNG!)
      if ((hShadow & 3) === 0) n3 = (n3 ^ (1 << ((hShadow >>> 2) & 31))) >>> 0;
    }
    return [n0, n1, n2, n3];
  }

  function killCell(i: number) {
    if ((buf.meta[i * 4] & 1) === 0) return;
    const m0 = buf.meta[i * 4];
    const role = (m0 >>> 1) & 7;
    const gx = Math.max(0, Math.min(GW - 1, Math.floor(buf.posVel[i * 4] / CELL_WORLD_SCALE)));
    const gy = Math.max(0, Math.min(GH - 1, Math.floor(buf.posVel[i * 4 + 1] / CELL_WORLD_SCALE)));
    const gIdx = gy * GW + gx;

    while (buf.meta[i * 4 + 2] > 0) {
      const p = buf.bondPartner[i * MAX_BONDS];
      if (p >= 0) severBond(i, p);
      else buf.meta[i * 4 + 2] = 0;
    }

    buf.meta[i * 4] = 0;
    buf.state[i * 4] = 0;
    freeStack[freeTop++] = i;
    deaths++;

    // Exact conserved matter return: Calcifiers deposit solid coral rock; all others return to organics!
    if (role === ROLE_CALC && gy >= Math.floor(GH * 0.25)) {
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
    const epochCurrMult = epochKind === "reef_quake" ? 3.2 : 1.0;
    const sunSurf = Math.max(
      0.14,
      (0.68 + 0.32 * dayPhase) * (1 + 0.14 * season) * cfg.surfaceLight * lightOverride * epochLightMult,
    );
    const effVent = cfg.ventStrength * (1 - 0.18 * season) * epochVentMult;
    const effCurr = cfg.currentStrength * epochCurrMult;

    for (let e = eddies.length - 1; e >= 0; e--) {
      eddies[e].ttl--;
      eddies[e].strength *= 0.96;
      if (eddies[e].ttl <= 0) eddies.splice(e, 1);
    }

    // 1. Build spatial hash of all alive cells & snapshot aliveAtStart
    cellHead.fill(-1);
    aliveAtStart.fill(0);
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((buf.meta[i * 4] & 1) === 0) continue;
      aliveAtStart[i] = 1;
      const gx = Math.max(0, Math.min(GW - 1, Math.floor(buf.posVel[i * 4] / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(buf.posVel[i * 4 + 1] / CELL_WORLD_SCALE)));
      const gIdx = gy * GW + gx;
      cellNext[i] = cellHead[gIdx];
      cellHead[gIdx] = i;
    }

    // 2. Environment pass: ray-marched light + flow + two-way swimming wakes + O2/morphogen diffusion + conserved transport
    gridNextN.fill(0);
    gridNextO.fill(0);
    for (let gx = 0; gx < GW; gx++) {
      const shaft = 0.78 + 0.36 * Math.sin(gx * 0.14 + tk * 0.008) * Math.cos(gx * 0.07 - tk * 0.005);
      let ray = sunSurf * shaft;
      for (let gy = 0; gy < GH; gy++) {
        const idx = gy * GW + gx;
        const coral = buf.gridMatter[idx * 4 + 2];
        let cellCount = 0;
        for (let ci = cellHead[idx]; ci !== -1; ci = cellNext[ci]) cellCount++;
        buf.gridEnv[idx * 4 + 0] = ray;
        const atten = coral >= CORAL_SOLID_THRESHOLD ? 0.08 : Math.max(0.55, 0.986 - cellCount * 0.055);
        ray *= atten;

        wakeX[idx] *= 0.84;
        wakeY[idx] *= 0.84;

        let fx = Math.sin(gy * 0.09 + tk * 0.006) * 0.24 * effCurr + wakeX[idx];
        let fy = Math.cos(gx * 0.08 + tk * 0.004) * 0.12 * effCurr + wakeY[idx];
        if (gy > GH - 24 && (Math.abs(gx - 34) < 5 || Math.abs(gx - 84) < 6 || Math.abs(gx - 130) < 5)) {
          fy -= 0.48 * effVent;
        }
        const wx = (gx + 0.5) * CELL_WORLD_SCALE;
        const wy = (gy + 0.5) * CELL_WORLD_SCALE;
        for (const ed of eddies) {
          const dx = wx - ed.x;
          const dy = wy - ed.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 360 * 360 && d2 > 4) {
            const fall = (1 - d2 / (360 * 360)) * ed.strength;
            const inv = 1 / Math.sqrt(d2);
            fx += -dy * inv * fall;
            fy += dx * inv * fall;
          }
        }
        if (coral >= CORAL_SOLID_THRESHOLD) {
          fx = 0;
          fy = 0;
        }
        buf.gridFlow[idx * 2 + 0] = Math.max(-3.5, Math.min(3.5, fx));
        buf.gridFlow[idx * 2 + 1] = Math.max(-3.5, Math.min(3.5, fy));
      }
    }

    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const idx = gy * GW + gx;
        const coral = buf.gridMatter[idx * 4 + 2];
        const l = gx > 0 ? idx - 1 : idx;
        const r = gx + 1 < GW ? idx + 1 : idx;
        const u = gy > 0 ? idx - GW : idx;
        const d = gy + 1 < GH ? idx + GW : idx;

        let o2 =
          buf.gridEnv[idx * 4 + 1] * 0.68 +
          (buf.gridEnv[l * 4 + 1] + buf.gridEnv[r * 4 + 1] + buf.gridEnv[u * 4 + 1] + buf.gridEnv[d * 4 + 1]) * 0.08;
        if (gy < 4) o2 = o2 * 0.8 + (epochKind === "solar_bleach" ? 0.99 : 0.94) * 0.2;
        else if (gy < Math.floor(GH * 0.5)) o2 = o2 * 0.992 + 0.72 * 0.008;
        if (gy >= GH - 18 && (Math.abs(gx - 34) < 8 || Math.abs(gx - 84) < 9 || Math.abs(gx - 130) < 8)) {
          o2 *= Math.max(0.32, 0.84 - 0.16 * effVent);
        } else if (gy >= GH - 6) {
          o2 *= 0.96;
        }
        envNextO2[idx] = Math.max(0.02, Math.min(1.0, o2 * 0.9994));

        const mA =
          buf.gridEnv[idx * 4 + 2] * 0.62 +
          (buf.gridEnv[l * 4 + 2] + buf.gridEnv[r * 4 + 2] + buf.gridEnv[u * 4 + 2] + buf.gridEnv[d * 4 + 2]) * 0.085;
        envNextMorph[idx] = mA * 0.92;

        if (coral > 0 && gy < GH - 3) {
          const exposed =
            (gy > 0 && buf.gridMatter[u * 4 + 2] < CORAL_SOLID_THRESHOLD) ||
            (gx > 0 && buf.gridMatter[l * 4 + 2] < CORAL_SOLID_THRESHOLD) ||
            (gx + 1 < GW && buf.gridMatter[r * 4 + 2] < CORAL_SOLID_THRESHOLD);
          const erodeMask = epochKind === "reef_quake" ? 511 : 2047;
          if (exposed && (hash3(seed, tk, idx) & erodeMask) === 0) {
            buf.gridMatter[idx * 4 + 2]--;
            buf.gridMatter[idx * 4 + 0]++;
          }
        }

        const fx = buf.gridFlow[idx * 2 + 0];
        const fy = buf.gridFlow[idx * 2 + 1];
        const moveAmt = (amt: number, isOrg: boolean, salt: number) => {
          if (amt <= 0) return;
          const h = hash3(seed, tk + salt, idx);
          const stay = amt > 2 ? Math.floor(amt * 0.72) : (h & 3) !== 0 ? amt : 0;
          const move = amt - stay;
          if (isOrg) gridNextO[idx] += stay;
          else gridNextN[idx] += stay;
          if (move > 0) {
            const dirRoll = ((h >>> 4) & 255) / 255;
            let tx = gx;
            let ty = gy;
            if (dirRoll < 0.25 + fx * 0.35) tx = Math.min(GW - 1, gx + 1);
            else if (dirRoll < 0.5) tx = Math.max(0, gx - 1);
            else if (dirRoll < 0.75 + (isOrg ? 0.14 : 0) + fy * 0.35) ty = Math.min(GH - 1, gy + 1);
            else ty = Math.max(0, gy - 1);
            const tIdx = ty * GW + tx;
            const dst = buf.gridMatter[tIdx * 4 + 2] < CORAL_SOLID_THRESHOLD ? tIdx : idx;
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
      buf.gridEnv[i * 4 + 2] = envNextMorph[i];
    }

    // 3. Physical Forces, Muscle Springs, Kuramoto Coupling, Gap-Junction Sharing, Wakes & Phagocyte Biting
    forceX.fill(0);
    forceY.fill(0);
    torqueSum.fill(0);
    phaseDelta.fill(0);
    energyDelta.fill(0);
    damageTaken.fill(0);
    tearMarked.fill(0);

    const sensorVal = (idx: number, target: number): number => {
      if (target === 0) return buf.gridEnv[idx * 4 + 0] * 4.5; // Light
      if (target === 1) return buf.gridMatter[idx * 4 + 1] * 1.4; // Organics
      if (target === 2) return buf.gridMatter[idx * 4 + 0] * 1.4; // Nutrients
      if (target === 3) return buf.gridEnv[idx * 4 + 2] * 5.0; // Morphogen
      if (target === 4) return (1.0 - buf.gridEnv[idx * 4 + 1]) * 4.5 + buf.gridMatter[idx * 4 + 1] * 0.6; // Anoxic Vents
      return buf.gridEnv[idx * 4 + 1] * 2.0 + buf.gridMatter[idx * 4 + 1] * 1.2 + buf.gridEnv[idx * 4 + 2] * 2.5; // Prey / O2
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
      const m0 = buf.meta[i * 4 + 0];
      const role = (m0 >>> 1) & 7;
      const kin = (buf.genome[i * 4 + 0] >>> 24) & 255;
      const bc = buf.meta[i * 4 + 2];
      const g = decodeGenome(buf.genome[i * 4], buf.genome[i * 4 + 1], buf.genome[i * 4 + 2], 0);
      const gx = Math.max(0, Math.min(GW - 1, Math.floor(x / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(y / CELL_WORLD_SCALE)));
      const gIdx = gy * GW + gx;

      // 3a. Viscoelastic spring-muscle bonds + angular bending + Kuramoto phase coupling + gap-junction energy sharing
      let sumCos = 0,
        sumSin = 0;
      for (let k = bc - 1; k >= 0; k--) {
        const j = buf.bondPartner[i * MAX_BONDS + k];
        if (j < 0 || (buf.meta[j * 4] & 1) === 0) {
          removeBondOneSide(i, j);
          continue;
        }
        const dx = buf.posVel[j * 4 + 0] - x;
        const dy = buf.posVel[j * 4 + 1] - y;
        const dist = Math.hypot(dx, dy);
        // Symmetric rupture distance = min(strength_i, strength_j) so cell order never causes one-sided impulses!
        const jBondStr = 34 + (((buf.genome[j * 4 + 2] >>> 15) & 15) / 15) * 30;
        if (dist > Math.min(g.bondStrength, jBondStr)) {
          severBond(i, j);
          continue;
        }
        const jRole = (buf.meta[j * 4] >>> 1) & 7;
        const activeMuscle = role === ROLE_MUSCLE || jRole === ROLE_MUSCLE ? g.muscleAmp : g.muscleAmp * 0.22;
        const pOff = buf.bondPhaseOff[i * MAX_BONDS + k];
        const osc = Math.sin(phase + pOff * 0.5);
        const targetLen = buf.bondRestLen[i * MAX_BONDS + k] * (1 + 0.28 * activeMuscle * osc);

        if (dist > 0.01) {
          const pull = (dist - targetLen) * 0.16;
          const nx = dx / dist;
          const ny = dy / dist;
          forceX[i] += nx * pull;
          forceY[i] += ny * pull;

          // Angular muscle bending torque (respects heritable bendStiffness & crisp local restAng!)
          const curAng = Math.atan2(dy, dx);
          const wantAng = ang + buf.bondRestAng[i * MAX_BONDS + k] + 0.44 * activeMuscle * osc;
          const diff = wrapAngle(wantAng - curAng);
          const bendForce = Math.max(-1.6, Math.min(1.6, diff * g.bendStiffness));
          forceX[i] += ny * bendForce;
          forceY[i] -= nx * bendForce;
          torqueSum[i] -= diff * 0.07;

          // Equal-and-opposite muscle wake impulse into local fluid!
          if (role === ROLE_MUSCLE) {
            wakeX[gIdx] -= ny * bendForce * 0.08;
            wakeY[gIdx] += nx * bendForce * 0.08;
          }
        }

        const jPhase = buf.state[j * 4 + 2];
        const targetP = jPhase - pOff;
        sumSin += Math.sin(targetP - phase);
        sumCos += Math.cos(targetP - phase);

        const jE = buf.state[j * 4 + 0];
        if (energy > jE + 10) {
          const send = Math.min(1.8, (energy - jE) * 0.08);
          energyDelta[i] -= send;
          energyDelta[j] += send * 0.96;
        }
      }
      if (bc > 0) {
        phaseDelta[i] += g.muscleFreq + 0.18 * Math.atan2(sumSin, sumCos + 0.001);
      } else {
        phaseDelta[i] += g.muscleFreq;
      }

      // 3b. Evolvable Sensor taxis (steers toward genome's evolved sensorTarget!)
      if (role === ROLE_SENSOR) {
        const gxL = Math.max(0, gx - 1),
          gxR = Math.min(GW - 1, gx + 1);
        const gyU = Math.max(0, gy - 1),
          gyD = Math.min(GH - 1, gy + 1);
        const gradX = sensorVal(gy * GW + gxR, g.sensorTarget) - sensorVal(gy * GW + gxL, g.sensorTarget);
        const gradY = sensorVal(gyD * GW + gx, g.sensorTarget) - sensorVal(gyU * GW + gx, g.sensorTarget);
        if (gradX * gradX + gradY * gradY > 1e-5) {
          const wantA = Math.atan2(gradY, gradX);
          const dA = wrapAngle(wantA - ang);
          torqueSum[i] += Math.max(-0.2, Math.min(0.2, dA * 0.16));
        }
        if (energy > 12) {
          forceX[i] += Math.cos(ang) * 0.15;
          forceY[i] += Math.sin(ang) * 0.15;
          energyDelta[i] -= 0.08;
        }
      }

      // 3c. Short-range steric repulsion + Phagocyte biting & physical bond tearing
      const x0 = Math.max(0, gx - 1),
        x1 = Math.min(GW - 1, gx + 1);
      const y0 = Math.max(0, gy - 1),
        y1 = Math.min(GH - 1, gy + 1);
      for (let ny = y0; ny <= y1; ny++) {
        for (let nx = x0; nx <= x1; nx++) {
          let j = cellHead[ny * GW + nx];
          while (j !== -1) {
            if (j !== i) {
              const dx = buf.posVel[j * 4 + 0] - x;
              const dy = buf.posVel[j * 4 + 1] - y;
              const d2 = dx * dx + dy * dy;
              if (d2 < 14 * 14 && d2 > 0.01) {
                const d = Math.sqrt(d2);
                const push = (14 - d) * 0.16;
                forceX[i] -= (dx / d) * push;
                forceY[i] -= (dy / d) * push;

                if (role === ROLE_PHAGO && d < 12.5) {
                  const jM0 = buf.meta[j * 4];
                  const jKin = (buf.genome[j * 4 + 0] >>> 24) & 255;
                  const jRole = (jM0 >>> 1) & 7;
                  if (popcount8(kin ^ jKin) >= 3) {
                    const armorMult = jRole === ROLE_CALC ? 0.24 : 1.0;
                    const dmg = 26 * armorMult;
                    damageTaken[j] += dmg;
                    energyDelta[i] += dmg * 0.78;
                    bites++;
                    if (jRole !== ROLE_CALC) tearMarked[j] = 1; // rip prey bonds -> fragmentation!
                  }
                }
              }
            }
            j = cellNext[j];
          }
        }
      }

      // 3d. Anisotropic fluid drag (Resistive Force Theory -> emergent swimming!)
      const relX = vx - buf.gridFlow[gIdx * 2 + 0];
      const relY = vy - buf.gridFlow[gIdx * 2 + 1];
      const cxA = Math.cos(ang),
        syA = Math.sin(ang);
      const vPar = relX * cxA + relY * syA;
      const vPerp = -relX * syA + relY * cxA;
      const cPar = role === ROLE_MUSCLE ? 0.085 : 0.14;
      const cPerp = role === ROLE_MUSCLE ? 0.44 : 0.24;
      forceX[i] -= cxA * vPar * cPar - syA * vPerp * cPerp;
      forceY[i] -= syA * vPar * cPar + cxA * vPerp * cPerp;

      // Tissue density + heritable buoyancyBias
      const roleBuoy = role === ROLE_CALC ? 0.09 : role === ROLE_ANOXIC ? 0.05 : role === ROLE_PHOTO ? -0.025 : 0.008;
      forceY[i] += roleBuoy + g.buoyancyBias;
    }

    // 4. Integrate kinematics, bond tearing, coral collision, 5-state GRN differentiation, metabolism, division & death!
    for (let i = 0; i < MAX_CELLS; i++) {
      if (aliveAtStart[i] === 0 || (buf.meta[i * 4] & 1) === 0) continue;

      // Apply predatory bond tearing symmetrically if bitten
      if (tearMarked[i] === 1 && buf.meta[i * 4 + 2] > 0) {
        const p = buf.bondPartner[i * MAX_BONDS + (buf.meta[i * 4 + 2] - 1)];
        if (p >= 0) severBond(i, p);
      }

      let vx = (buf.posVel[i * 4 + 2] + forceX[i]) * 0.94;
      let vy = (buf.posVel[i * 4 + 3] + forceY[i]) * 0.94;
      const sp = Math.hypot(vx, vy);
      if (sp > 6.5) {
        vx = (vx / sp) * 6.5;
        vy = (vy / sp) * 6.5;
      }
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

      const gx = Math.max(0, Math.min(GW - 1, Math.floor(nx / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(ny / CELL_WORLD_SCALE)));
      const gIdx = gy * GW + gx;
      const light = buf.gridEnv[gIdx * 4 + 0];
      const o2 = buf.gridEnv[gIdx * 4 + 1];
      const morphA = buf.gridEnv[gIdx * 4 + 2];
      const bc = buf.meta[i * 4 + 2];
      const g = decodeGenome(buf.genome[i * 4], buf.genome[i * 4 + 1], buf.genome[i * 4 + 2], 0);

      // 5-state Local GRN Differentiation (Redox -> Morphogen Organizer Core -> Interior -> Tip -> Base!)
      let m0 = buf.meta[i * 4 + 0];
      let role = (m0 >>> 1) & 7;
      if (((tk + i) & 15) === 0) {
        if (o2 < g.anoxicTol) role = g.anoxicRole;
        else if (bc >= 2 && morphA >= g.morphThreshold) role = g.coreRole;
        else if (bc >= 2) role = g.interiorRole;
        else if (bc === 1) role = g.tipRole;
        else role = g.baseRole;
        m0 = ((m0 & ~(7 << 1)) | ((role & 7) << 1)) >>> 0;
        buf.meta[i * 4 + 0] = m0;
      }

      if (g.morphSecretion > 0.25) {
        buf.gridEnv[gIdx * 4 + 2] = Math.min(1.0, buf.gridEnv[gIdx * 4 + 2] + g.morphSecretion * 0.035);
      }

      // Thermodynamically honest metabolism + nutrient-coupled photosynthesis + obligate O2/anoxic trade-off
      let energy = buf.state[i * 4 + 0] + energyDelta[i] - damageTaken[i];
      if (role === ROLE_PHOTO) {
        const bleachStress = epochKind === "solar_bleach" && gy < 18 ? 0.55 : 1.0;
        const nutFactor = Math.min(1.0, 0.26 + 0.37 * buf.gridMatter[gIdx * 4 + 0]);
        energy += light * 3.6 * nutFactor * bleachStress;
        buf.gridEnv[gIdx * 4 + 1] = Math.min(1.0, buf.gridEnv[gIdx * 4 + 1] + light * 0.028 * nutFactor);
      } else if (role === ROLE_ANOXIC) {
        const anoxicEff = Math.max(0, 1 - o2 * 1.45);
        if (anoxicEff > 0.08 && buf.gridMatter[gIdx * 4 + 1] > 0) {
          if ((hash3(seed, tk, i) & 3) === 0) {
            buf.gridMatter[gIdx * 4 + 1]--;
            buf.gridMatter[gIdx * 4 + 0]++;
            energy += 11.5 * anoxicEff;
          }
        }
        if (o2 > 0.62) energy -= (o2 - 0.62) * 2.6;
      } else if (role === ROLE_PHAGO) {
        // Honest scavenging: must convert 1 organic unit -> 1 nutrient unit (zero free energy!)
        if (buf.gridMatter[gIdx * 4 + 1] > 0 && (hash3(seed, tk, i + 91) & 7) === 0) {
          buf.gridMatter[gIdx * 4 + 1]--;
          buf.gridMatter[gIdx * 4 + 0]++;
          energy += 11.5;
        }
      }

      const age = buf.state[i * 4 + 3];
      const wear = age > 900 ? (age - 900) * 0.0022 : 0;
      const maint = 0.42 + (role === ROLE_MUSCLE ? g.muscleAmp * 0.16 : 0) + (role === ROLE_PHAGO ? 0.12 : 0) + wear;
      energy = Math.min(255, energy - maint);
      buf.state[i * 4 + 0] = energy;

      if (energy <= 0) {
        killCell(i);
        continue;
      }

      // Conserved Cell Division + Morphogen-Gated Propagule Budding!
      if (energy >= g.divEnergy && freeTop > 0) {
        let srcIdx = -1;
        let srcPool = 0;
        const preferOrg = role === ROLE_ANOXIC || role === ROLE_PHAGO;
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
          const [cg0, cg1, cg2, cg3] = mutateGenome(
            buf.genome[i * 4],
            buf.genome[i * 4 + 1],
            buf.genome[i * 4 + 2],
            buf.genome[i * 4 + 3],
            rDiv,
          );
          const cg = decodeGenome(cg0, cg1, cg2, 0);
          const nextGen = Math.min(65535, ((m0 >>> 16) & 0xffff) + 1);

          // Determinate morphogen contact inhibition -> natural propagule budding!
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
          buf.meta[child * 4 + 0] = (1 | (((willBond ? cg.tipRole : cg.baseRole) & 7) << 1) | ((cg.kinKey & 255) << 8) | (nextGen << 16)) >>> 0;
          buf.meta[child * 4 + 1] = buf.meta[i * 4 + 1];
          buf.meta[child * 4 + 2] = 0;
          buf.meta[child * 4 + 3] = 0;
          buf.genome[child * 4 + 0] = cg0;
          buf.genome[child * 4 + 1] = cg1;
          buf.genome[child * 4 + 2] = cg2;
          buf.genome[child * 4 + 3] = cg3;
          for (let b = 0; b < MAX_BONDS; b++) buf.bondPartner[child * MAX_BONDS + b] = -1;

          if (willBond) {
            addBondSymmetric(i, child, g.bondRestLen, cleaveRad, g.phaseLag);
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
      withinClusterH: m.withinClusterH,
      roleCounts: [...m.roleCounts] as [number, number, number, number, number, number],
    });
    if (history.length > 200) history.shift();
  }

  function metrics(): GenesisMetrics {
    return computeGenesisMetrics(buf, { births, deaths, bites, calcifications }, freeTop);
  }

  function check() {
    const c = computeTotalMatter(buf);
    if (c.total !== buf.totalMatter) {
      throw new Error(`Genesis matter residual at t=${buf.tick}: ${c.total} !== ${buf.totalMatter}`);
    }
    return true;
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
    return moved;
  }

  function addEddy(wx: number, wy: number, strength = 2.6) {
    eddies.push({ x: wx, y: wy, strength, ttl: 85 });
    if (eddies.length > 8) eddies.shift();
  }

  function pulseRedox(wx: number, wy: number, anoxic: boolean) {
    const gx0 = Math.max(0, Math.min(GW - 1, Math.floor(wx / CELL_WORLD_SCALE)));
    const gy0 = Math.max(0, Math.min(GH - 1, Math.floor(wy / CELL_WORLD_SCALE)));
    for (let dy = -7; dy <= 7; dy++) {
      for (let dx = -7; dx <= 7; dx++) {
        if (dx * dx + dy * dy > 49) continue;
        const gx = gx0 + dx,
          gy = gy0 + dy;
        if (gx < 0 || gx >= GW || gy < 0 || gy >= GH) continue;
        const idx = gy * GW + gx;
        buf.gridEnv[idx * 4 + 1] = anoxic ? 0.05 : 0.98;
      }
    }
  }

  function scalpelSlice(wx: number, wy: number, radius = 34): number {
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
        if (p >= 0) {
          severBond(i, p);
          cuts++;
        }
      }
    }
    return cuts;
  }

  function triggerEpoch(kind: GenesisEpochKind) {
    epochKind = kind;
    epochRemaining = kind === "vent_eruption" ? 240 : kind === "solar_bleach" ? 200 : kind === "reef_quake" ? 140 : 0;
    if (kind === "reef_quake") {
      addEddy(WORLD_W * 0.3, WORLD_H * 0.45, 3.6);
      addEddy(WORLD_W * 0.7, WORLD_H * 0.55, -3.6);
    }
  }

  function mutateCluster(rootCell: number, mode: "muscle" | "radial" | "armor" | "hunter" | "anoxic"): boolean {
    const cl = inspectClusterAtCell(buf, rootCell);
    if (!cl) return false;
    const g = { ...cl.genome };
    if (mode === "muscle") {
      g.muscleAmp = Math.min(1, g.muscleAmp + 0.35);
      g.cleaveAngleDeg = 0;
      g.adhesionProb = 0.95;
      g.tipRole = ROLE_MUSCLE;
      g.interiorRole = ROLE_MUSCLE;
      g.bondRestLen = 17.5;
      g.bendStiffness = 0.22;
    } else if (mode === "radial") {
      g.cleaveAngleDeg = 108;
      g.maxBonds = 5;
      g.adhesionProb = 0.95;
      g.symmetryMirror = true;
      g.muscleAmp = 0.88;
      g.phaseLag = 0.25;
      g.bondRestLen = 16.5;
    } else if (mode === "armor") {
      g.baseRole = ROLE_CALC;
      g.interiorRole = ROLE_CALC;
      g.coreRole = ROLE_CALC;
      g.adhesionProb = 0.92;
      g.maxBonds = 5;
      g.bendStiffness = 0.48;
      g.bondStrength = 62;
    } else if (mode === "hunter") {
      g.baseRole = ROLE_PHAGO;
      g.tipRole = ROLE_PHAGO;
      g.coreRole = ROLE_SENSOR;
      g.muscleAmp = 0.95;
      g.phaseLag = 0.9;
      g.sensorTarget = 5;
    } else if (mode === "anoxic") {
      g.anoxicRole = ROLE_ANOXIC;
      g.baseRole = ROLE_ANOXIC;
      g.interiorRole = ROLE_ANOXIC;
      g.sensorTarget = 4;
      g.anoxicTol = 0.48;
    }
    const enc = encodeGenome(g, cl.lineageId);
    for (const c of cl.cellIndices) {
      // Preserve each cell's own kinKey byte & strictly isolated g3 shadow genome!
      const cellKin = buf.genome[c * 4 + 0] & 0xff000000;
      buf.genome[c * 4 + 0] = ((enc[0] & 0x00ffffff) | cellKin) >>> 0;
      buf.genome[c * 4 + 1] = enc[1];
      buf.genome[c * 4 + 2] = enc[2];
    }
    return true;
  }

  function pickCellAt(wx: number, wy: number, maxDist = 26): number {
    let best = -1,
      bestD2 = maxDist * maxDist;
    for (let i = 0; i < MAX_CELLS; i++) {
      if ((buf.meta[i * 4] & 1) === 0) continue;
      const dx = buf.posVel[i * 4 + 0] - wx;
      const dy = buf.posVel[i * 4 + 1] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  recordHistory();
  return {
    buf,
    step,
    check,
    metrics,
    history,
    stirUpwell,
    addEddy,
    pulseRedox,
    scalpelSlice,
    triggerEpoch,
    mutateCluster,
    pickCellAt,
    setMutationScale(s: number) { mutationScale = s; },
    setLightOverride(l: number) { lightOverride = l; },
    get epochKind() { return epochKind; },
    get epochRemaining() { return epochRemaining; },
    get preset() { return preset; },
    get seed() { return seed; },
  };
}
