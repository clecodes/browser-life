/**
 * GENESIS v3 — Speciation, Reflexes & Closed Bodies (Shared Spec + CPU Reference).
 *
 * ZERO `Organism` class. ZERO `reproduce()`.
 * Every living cell is 1 integer quantum of conserved matter.
 * Organisms, locomotion, closed rings/trusses, rooted coral flora, chimeric holobionts,
 * electrical escape/lunge reflexes, Red Queen chemical arms races, and 3-basin speciation emerge
 * strictly from local cell rules:
 *   - Full 128-bit cell genome (`u32[4]`):
 *       g0: cleavage angle, adhesion, max bonds, bilateral mirror, muscle amp/freq/lag, 8-bit kin/toxin key
 *       g1: 5-state GRN fates (base/interior/anoxic/tip/core), division energy, morphogen secretion,
 *           morphogen organizer threshold, contact inhibition & propagule budding
 *       g2: bond rest length, bend stiffness, buoyancy bias, evolvable sensor target, bond strength,
 *           anoxic tolerance, 4-bit asymmetric detoxKey (Red Queen!), holdfastGene (coral anchoring),
 *           crossLinkGene (secondary loop/truss fusion), holobiontGene (cross-clade symbiotic docking),
 *           reflexGain (2-bit electrical action-potential muscle amplification)
 *       g3: strictly isolated 32-bit neutral shadow genome (ZERO physical effect; measures selection vs drift!)
 *   - 3-Basin Eroding Coral Archipelago (`archipelago_reef`): Sunlit Lagoon | Shear Canyon | Abyssal Vent Trench
 *   - Race-free symmetric 1-to-1 mutual-proposal handshake for closed kin loops & cross-clade holobionts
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

export const BASIN_WALL_1_X = 54; // grid x separating Basin 0 (Lagoon) and Basin 1 (Canyon)
export const BASIN_WALL_2_X = 106; // grid x separating Basin 1 (Canyon) and Basin 2 (Vent Trench)

export const ROLE_PHOTO = 0; // Emerald: harvests light + nutrient, produces O2
export const ROLE_MUSCLE = 1; // Cyan: active oscillating spring-muscle & anisotropic fin
export const ROLE_PHAGO = 2; // Coral-Red: bites foreign unbonded cells (Red Queen toxin/detox), tears rival bonds
export const ROLE_ANOXIC = 3; // Violet: converts organics -> nutrient + high ATP (poisoned by high O2!)
export const ROLE_CALC = 4; // Ivory-Gold: tough armor; calcifies into solid coral rock on death
export const ROLE_SENSOR = 5; // Amber-White: senses evolved gradient, steers & fires electrical reflexes!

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

export const BASIN_NAMES = [
  "Sunlit Lagoon",
  "Shear Canyon",
  "Vent Trench",
] as const;

export type GenesisPreset =
  | "archipelago_reef"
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
  archipelagoWalls: boolean;
  primordialOnly: boolean;
}

export const GENESIS_PRESETS: Record<GenesisPreset, PresetConfig> = {
  archipelago_reef: {
    label: "3-Basin Archipelago",
    short: "Speciation & Invasions",
    blurb:
      "Three distinct biomes (Sunlit Lagoon · High-Shear Canyon · Abyssal Vent Trench) divided by eroding coral gates. Watch allopatric speciation, rooted anemones, closed-ring swimmers, holobionts, electrical reflexes, and cross-basin invasions.",
    surfaceLight: 1.0,
    ventStrength: 1.15,
    currentStrength: 1.05,
    initialCells: 2400,
    initialCoralArch: true,
    archipelagoWalls: true,
    primordialOnly: false,
  },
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
    archipelagoWalls: false,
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
    archipelagoWalls: false,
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
    archipelagoWalls: false,
    primordialOnly: false,
  },
  predator_bloom: {
    label: "Predator Bloom",
    short: "Red Queen Arms Race",
    blurb:
      "Asymmetric lock-and-key phagocyte hunters rip rival bonds apart, driving rapid Red Queen toxin/detox cycles, armored calcified rings, and reflexive escape bursts.",
    surfaceLight: 1.0,
    ventStrength: 1.1,
    currentStrength: 1.1,
    initialCells: 2400,
    initialCoralArch: true,
    archipelagoWalls: false,
    primordialOnly: false,
  },
  primordial_soup: {
    label: "Primordial Soup",
    short: "Single Cells → Bodies",
    blurb:
      "Starts with 100% unbonded single cells and flat sand. Watch adhesion bonds, closed rings, holdfast anchoring, muscle-wave swimming, and coral reefs emerge completely from scratch.",
    surfaceLight: 1.0,
    ventStrength: 1.0,
    currentStrength: 0.85,
    initialCells: 1600,
    initialCoralArch: false,
    archipelagoWalls: false,
    primordialOnly: true,
  },
};

export interface DecodedGenome {
  // g0: cleavage, adhesion, oscillator, kin/toxin
  cleaveAngleDeg: number; // 0..180 deg
  adhesionProb: number; // 0..1
  maxBonds: number; // 0..6
  symmetryMirror: boolean;
  muscleAmp: number; // 0..1
  muscleFreq: number; // 0.06..0.28 rad/tick
  phaseLag: number; // -1.45..+1.45 rad
  kinKey: number; // 0..255 (lower 4 bits = prey toxinKey 0..15!)

  // g1: 5-state GRN differentiation + morphogen organizer + determinate budding
  baseRole: number; // 0..5
  interiorRole: number; // 0..5
  anoxicRole: number; // 0..5
  tipRole: number; // 0..5
  coreRole: number; // 0..5 (expressed when morphA >= morphThreshold & bc >= 2)
  divEnergy: number; // 115..210
  morphSecretion: number; // 0..1
  morphThreshold: number; // 0.15..0.95
  contactInhibit: number; // 0..15
  propaguleBurst: boolean;

  // g2: biomechanics, evolvable taxis & GENESIS v3 traits (all 32 bits used!)
  bondRestLen: number; // 11.5..22.5
  bendStiffness: number; // 0.12..0.52
  buoyancyBias: number; // -0.06..+0.06
  sensorTarget: number; // 0..5
  bondStrength: number; // 34..64
  anoxicTol: number; // 0.20..0.55
  detoxKey: number; // 0..15 (asymmetric Red Queen counter-key to prey toxinKey!)
  holdfastGene: boolean; // anchors physically onto adjacent solid coral rock!
  crossLinkGene: boolean; // fuses secondary kin cross-brace bonds (closed rings/trusses!)
  holobiontGene: boolean; // allows cross-clade mutualistic symbiotic docking!
  reflexGain: number; // 0..3 electrical action-potential muscle boost!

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

export function basinOfGridX(gx: number): number {
  return gx < BASIN_WALL_1_X ? 0 : gx < BASIN_WALL_2_X ? 1 : 2;
}

export function popcount4(v: number): number {
  let x = v & 15;
  let c = 0;
  while (x) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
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

export function decodeGenome(g0: number, g1: number, g2: number, g3: number): DecodedGenome {
  const cleaveSteps = g0 & 15;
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
  const detoxKey = (g2 >>> 23) & 15;
  const holdfastGene = ((g2 >>> 27) & 1) === 1;
  const crossLinkGene = ((g2 >>> 28) & 1) === 1;
  const holobiontGene = ((g2 >>> 29) & 1) === 1;
  const reflexGain = (g2 >>> 30) & 3;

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
    detoxKey,
    holdfastGene,
    crossLinkGene,
    holobiontGene,
    reflexGain,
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
  const dKey = (d.detoxKey ?? ((kin ^ seedExtra) & 15)) & 15;
  const hold = d.holdfastGene ? 1 : 0;
  const xLink = d.crossLinkGene ? 1 : 0;
  const holo = d.holobiontGene ? 1 : 0;
  const rGain = clampI(d.reflexGain ?? 1, 0, 3);

  const g2 =
    (rLen |
      (bStiff << 4) |
      (buoy << 8) |
      (sTgt << 12) |
      (bStr << 15) |
      (aTol << 19) |
      (dKey << 23) |
      (hold << 27) |
      (xLink << 28) |
      (holo << 29) |
      (rGain << 30)) >>>
    0;

  const g3 = (d.shadowBits !== undefined ? d.shadowBits : hashU32(g0 ^ g1 ^ Math.imul(seedExtra | 1, 0x9e3779b1))) >>> 0;

  return [g0, g1, g2, g3];
}

export interface GenesisStateBuffers {
  posVel: Float32Array; // vec4 per cell: x, y, vx, vy
  state: Float32Array; // vec4 per cell: energy, angle, phase, age
  meta: Uint32Array; // vec4 per cell: [alive|(role<<1)|(kin<<8)|(gen<<16), lineageId, bondCount, flags]
  // flags (meta.w): bit0=torn, bit1=anchored, bits2..3=originBasin(0..2), bits4..11=excByte(0..255)
  genome: Uint32Array; // vec4 per cell: g0, g1, g2, g3
  bondPartner: Int32Array; // MAX_CELLS * MAX_BONDS (-1 = empty)
  bondRestLen: Float32Array; // MAX_CELLS * MAX_BONDS
  bondRestAng: Float32Array; // MAX_CELLS * MAX_BONDS
  bondPhaseOff: Float32Array; // MAX_CELLS * MAX_BONDS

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
  anchored: boolean;
  exc: number; // 0..1 membrane potential
  lineageId: number;
  neighbors: number[]; // local indices into nodes array
}

export interface ClusterSummary {
  rootCell: number;
  cellIndices: number[];
  size: number;
  bondCount: number;
  cycleCount: number; // E - V + 1 (>0 = closed ring / triangulated truss / hollow cup!)
  anchoredCount: number;
  lineageCount: number; // >1 = true multi-genome holobiont chimera!
  originBasin: number;
  currentBasin: number;
  roleCounts: [number, number, number, number, number, number];
  meanEnergy: number;
  maxGen: number;
  lineageId: number;
  centerX: number;
  centerY: number;
  speed: number;
  elongation: number;
  withinEntropy: number;
  nodes: ClusterNodeSchematic[];
  genome: DecodedGenome;
  archetypeName: string;
}

export interface GenesisHistoryPoint {
  tick: number;
  aliveCells: number;
  clusterCount: number;
  maxClusterSize: number;
  multiFrac: number;
  coralMass: number;
  meanO2: number;
  morphoDiversity: number;
  withinClusterH: number;
  closedLoops: number;
  basinInvasions: number;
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
  // Emergent morphology, topology, speciation & evolutionary selection telemetry
  meanElongation: number;
  meanClusterSpeed: number;
  withinClusterH: number;
  morphoDiversity: number;
  closedLoops: number; // Exact Euler cycle count across live graph: E - V + C!
  anchoredCells: number; // Coral-rooted sessile cells
  holobiontBonds: number; // Cross-lineage mutualistic bonds!
  activeReflexes: number; // Cells firing electrical action potentials (exc > 0.2)
  basinCounts: [number, number, number];
  basinInvasions: number; // Live cells thriving outside their birth basin
  basinDivergence: number; // Between-basin minus within-basin functional genome distance!
  funcDiversity: number;
  shadowDiversity: number;
  selectionRatio: number;
  // Counters
  births: number;
  deaths: number;
  bites: number;
  calcifications: number;
  crossLinks: number;
  holobionts: number;
}

export interface EraGenomeArchive {
  tick: number;
  genomes: Array<[number, number, number, number]>;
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

export function classifyClusterArchetype(
  size: number,
  roles: [number, number, number, number, number, number],
  g: DecodedGenome,
  elongation = 1.0,
  cycleCount = 0,
  anchoredCount = 0,
  lineageCount = 1,
): string {
  if (size === 1) {
    if (anchoredCount > 0) return "Anchored Spore";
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

  if (lineageCount >= 2 && size >= 3) return "Multi-Genome Holobiont";
  if (anchoredCount > 0 && size >= 4) {
    if (hasPhago) return "Rooted Reef Anemone";
    if (hasCalc) return "Calcifying Coral Tree";
    return "Rooted Kelp Stalk";
  }
  if (cycleCount >= 1 && size >= 4) {
    if (hasPhago) return "Hollow Cup Predator";
    if (hasCalc) return "Armored Ring Shell";
    if (hasMuscle) return "Triangulated Hydrofoil";
    return "Closed Blastula Ring";
  }
  if (hasPhago && hasMuscle && size >= 4) {
    return elongation >= 2.2 || g.cleaveAngleDeg <= 36 ? "Apex Reflex-Worm" : "Predatory Medusa";
  }
  if (hasCalc && hasPhoto && size >= 5) return "Calcifying Reef Coral";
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

  // 1. Seed conserved reef grid: 3-basin eroding coral archipelago OR open sculpted reef!
  for (let gy = 0; gy < GH; gy++) {
    const depthFrac = gy / (GH - 1);
    for (let gx = 0; gx < GW; gx++) {
      const idx = gy * GW + gx;
      const r = hash3(seed, gx, gy);
      let coral = 0;
      if (cfg.archipelagoWalls) {
        // Two organic, eroding calcified coral barrier walls (full height gy=0..GH-1) pierced by mid-water coral arch gates!
        const w1Center = BASIN_WALL_1_X + Math.sin(gy * 0.16) * 1.8;
        const w2Center = BASIN_WALL_2_X + Math.cos(gy * 0.15) * 1.8;
        const inWall1 = Math.abs(gx - w1Center) <= 2.1;
        const inWall2 = Math.abs(gx - w2Center) <= 2.1;
        const gate1 = gy >= 24 && gy <= 35; // sunlit mid-water arch between Lagoon & Canyon
        const gate2 = gy >= 48 && gy <= 60; // deep-mid arch between Canyon & Vent Trench
        if ((inWall1 && !gate1) || (inWall2 && !gate2)) {
          coral = 6 + (r & 3);
        }
        // Sculpt distinct basin floors: shallow lagoon shelf, jagged shear canyon, deep vent trench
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
      gridEnv[idx * 4 + 2] = 0;
      gridEnv[idx * 4 + 3] = 0;
    }
  }

  // 2. Seed living founder cells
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
    const arch = r1 % 6;

    let g: DecodedGenome;
    if (cfg.primordialOnly) {
      g = {
        cleaveAngleDeg: (r1 & 15) * 12,
        adhesionProb: 0.2 + ((r1 >>> 4) & 3) * 0.14,
        maxBonds: 1 + ((r1 >>> 8) % 4),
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
        detoxKey: (r2 >>> 8) & 15,
        holdfastGene: ((r2 >>> 12) & 3) === 0,
        crossLinkGene: ((r2 >>> 14) & 3) === 0,
        holobiontGene: ((r2 >>> 16) & 3) === 0,
        reflexGain: (r2 >>> 18) & 3,
        shadowBits: hash3(seed, linId, 991),
      };
    } else if (arch === 0 || arch === 1) {
      // Branching photosynthetic frond / rooted coral architect
      g = {
        cleaveAngleDeg: preset === "coral_architects" ? 60 : 48 + (r1 & 3) * 12,
        adhesionProb: 0.9,
        maxBonds: 5,
        symmetryMirror: true,
        muscleAmp: 0.38,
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
        buoyancyBias: -0.015,
        sensorTarget: 0,
        bondStrength: 56,
        anoxicTol: 0.32,
        detoxKey: (r2 >>> 8) & 15,
        holdfastGene: true,
        crossLinkGene: true,
        holobiontGene: (r2 & 1) === 0,
        reflexGain: 1,
        shadowBits: hash3(seed, linId, 991),
      };
    } else if (arch === 2) {
      // Undulating triangulated muscle swimmer with fast escape reflexes!
      g = {
        cleaveAngleDeg: 0,
        adhesionProb: 0.94,
        maxBonds: 4,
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
        divEnergy: 148,
        morphSecretion: 0.5,
        morphThreshold: 0.52,
        contactInhibit: 8,
        propaguleBurst: true,
        bondRestLen: 16.5,
        bendStiffness: 0.24,
        buoyancyBias: -0.01,
        sensorTarget: 2,
        bondStrength: 58,
        anoxicTol: 0.3,
        detoxKey: (r2 >>> 8) & 15,
        holdfastGene: false,
        crossLinkGene: true,
        holobiontGene: true,
        reflexGain: 3,
        shadowBits: hash3(seed, linId, 991),
      };
    } else if (arch === 3) {
      // Asymmetric Red Queen phagocyte hunter (reflexive lunging + prey-seeking sensors!)
      g = {
        cleaveAngleDeg: preset === "predator_bloom" ? 12 : 24,
        adhesionProb: 0.9,
        maxBonds: 4,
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
        divEnergy: 152,
        morphSecretion: 0.35,
        morphThreshold: 0.48,
        contactInhibit: 9,
        propaguleBurst: true,
        bondRestLen: 14.5,
        bendStiffness: 0.28,
        buoyancyBias: 0.0,
        sensorTarget: 5,
        bondStrength: 56,
        anoxicTol: 0.24,
        detoxKey: (r2 >>> 8) & 15,
        holdfastGene: false,
        crossLinkGene: true,
        holobiontGene: false,
        reflexGain: 3,
        shadowBits: hash3(seed, linId, 991),
      };
    } else if (arch === 4) {
      // Radial pulsing medusa / closed-ring star-jelly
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
        morphSecretion: 0.72,
        morphThreshold: 0.45,
        contactInhibit: 7,
        propaguleBurst: true,
        bondRestLen: 16.0,
        bendStiffness: 0.32,
        buoyancyBias: -0.025,
        sensorTarget: 0,
        bondStrength: 56,
        anoxicTol: 0.32,
        detoxKey: (r2 >>> 8) & 15,
        holdfastGene: false,
        crossLinkGene: true,
        holobiontGene: true,
        reflexGain: 2,
        shadowBits: hash3(seed, linId, 991),
      };
    } else {
      // Abyssal anoxic chemo-catalyst & anchored reef anemone / shell builder
      g = {
        cleaveAngleDeg: 72,
        adhesionProb: 0.88,
        maxBonds: 5,
        symmetryMirror: true,
        muscleAmp: 0.6,
        muscleFreq: 0.14,
        phaseLag: 0.7,
        kinKey: r2 & 255,
        baseRole: depthFrac > 0.5 || (cfg.archipelagoWalls && birthBasin === 2) ? ROLE_ANOXIC : ROLE_CALC,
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
        sensorTarget: 4,
        bondStrength: 60,
        anoxicTol: 0.44,
        detoxKey: (r2 >>> 8) & 15,
        holdfastGene: true,
        crossLinkGene: true,
        holobiontGene: true,
        reflexGain: 2,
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
            : depthFrac > 0.65 || (cfg.archipelagoWalls && birthBasin === 2)
              ? g.anoxicRole
              : g.interiorRole;

      posVel[slot * 4 + 0] = px;
      posVel[slot * 4 + 1] = py;
      posVel[slot * 4 + 2] = 0;
      posVel[slot * 4 + 3] = 0;

      state[slot * 4 + 0] = 88 + (r2 & 31);
      state[slot * 4 + 1] = ang;
      state[slot * 4 + 2] = k * g.phaseLag;
      state[slot * 4 + 3] = 0;

      meta[slot * 4 + 0] = (1 | (role << 1) | (g.kinKey << 8) | (0 << 16)) >>> 0;
      meta[slot * 4 + 1] = linId;
      meta[slot * 4 + 2] = 0;
      meta[slot * 4 + 3] = ((birthBasin & 3) << 2) >>> 0; // originBasin encoded in bits 2..3!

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

/** Sample up to 64 live functional genomes (for Era Duels!). */
export function captureEraArchive(buf: GenesisStateBuffers): EraGenomeArchive {
  const genomes: Array<[number, number, number, number]> = [];
  const aliveIdx: number[] = [];
  for (let i = 0; i < MAX_CELLS; i++) {
    if ((buf.meta[i * 4] & 1) === 1) aliveIdx.push(i);
  }
  const step = Math.max(1, Math.floor(aliveIdx.length / 64));
  for (let k = 0; k < aliveIdx.length && genomes.length < 64; k += step) {
    const c = aliveIdx[k];
    genomes.push([
      buf.genome[c * 4 + 0],
      buf.genome[c * 4 + 1],
      buf.genome[c * 4 + 2],
      buf.genome[c * 4 + 3],
    ]);
  }
  return { tick: buf.tick, genomes };
}

/** Shared metrics + morphospace + topology + speciation + shadow-selection analyzer (CPU & GPU identical!). */
export function computeGenesisMetrics(
  buf: GenesisStateBuffers,
  counters: {
    births: number;
    deaths: number;
    bites: number;
    calcifications: number;
    crossLinks?: number;
    holobionts?: number;
  },
  freeSlotsOverride?: number,
): GenesisMetrics {
  const counts = computeTotalMatter(buf);
  const roleCounts: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  const basinCounts: [number, number, number] = [0, 0, 0];
  let totalBondEndpoints = 0,
    holobiontEndpoints = 0,
    anchoredCells = 0,
    activeReflexes = 0,
    basinInvasions = 0,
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
    // Only count bonded cells conducting a genuine reflex cascade!
    if (bc >= 1 && ((flags >>> 4) & 255) > 51) activeReflexes++;
    const origBasin = (flags >>> 2) & 3;
    if (origBasin <= 2 && origBasin !== curBasin) basinInvasions++;

    if (sampleAlive.length < 96) {
      sampleAlive.push(i);
      sampleBasins.push(curBasin);
    }

    const r = (m0 >>> 1) & 7;
    const gen = (m0 >>> 16) & 0xffff;
    if (r < 6) roleCounts[r]++;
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
      let cx = 0,
        cy = 0,
        vx = 0,
        vy = 0;
      const cRoles = [0, 0, 0, 0, 0, 0];
      let cEdgeEndpoints = 0;
      let cAnchored = 0;
      while (head < q.length) {
        const u = q[head++];
        const ur = (buf.meta[u * 4] >>> 1) & 7;
        if (ur < 6) cRoles[ur]++;
        if ((buf.meta[u * 4 + 3] & 2) !== 0) cAnchored++;
        cx += buf.posVel[u * 4 + 0];
        cy += buf.posVel[u * 4 + 1];
        vx += buf.posVel[u * 4 + 2];
        vy += buf.posVel[u * 4 + 3];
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
        morphoBins.add(
          (hasLoop << 11) |
            ((cAnchored > 0 ? 1 : 0) << 10) |
            (sizeBin << 8) |
            (elongBin << 6) |
            (hBin << 4) |
            ((dom1 & 7) << 1) |
            (cRoles[dom2] > 0 ? 1 : 0),
        );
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

  // Full 96-bit functional (g0..g2) vs 32-bit neutral shadow (g3) diversity + between-basin allopatric divergence!
  let funcDistSum = 0,
    shadowDistSum = 0,
    pairs = 0;
  let sameBasinSum = 0,
    sameBasinPairs = 0,
    diffBasinSum = 0,
    diffBasinPairs = 0;
  const nS = sampleAlive.length;
  for (let a = 0; a < nS; a++) {
    const ia = sampleAlive[a];
    const ba = sampleBasins[a];
    const fa0 = buf.genome[ia * 4 + 0];
    const fa1 = buf.genome[ia * 4 + 1];
    const fa2 = buf.genome[ia * 4 + 2];
    const sa = buf.genome[ia * 4 + 3];
    for (let b = a + 1; b < nS; b += 2) {
      const ib = sampleAlive[b];
      const fDiff =
        (popcount32(fa0 ^ buf.genome[ib * 4 + 0]) +
          popcount32(fa1 ^ buf.genome[ib * 4 + 1]) +
          popcount32(fa2 ^ buf.genome[ib * 4 + 2])) /
        96;
      funcDistSum += fDiff;
      shadowDistSum += popcount32(sa ^ buf.genome[ib * 4 + 3]) / 32;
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
    roleCounts,
    roleEntropy,
    meanElongation: multiClusters > 0 ? elongSum / multiClusters : 1.0,
    meanClusterSpeed: multiClusters > 0 ? speedSum / multiClusters : 0,
    withinClusterH: multiClusters > 0 ? withinHSum / multiClusters : 0,
    morphoDiversity: morphoBins.size,
    closedLoops,
    anchoredCells,
    holobiontBonds: Math.floor(holobiontEndpoints / 2),
    activeReflexes,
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
  };
}

/** Connected-component cluster finder over live adhesion bonds (zero `Organism` class!). */
export function inspectClusterAtCell(buf: GenesisStateBuffers, startCell: number): ClusterSummary | null {
  if (startCell < 0 || startCell >= MAX_CELLS || (buf.meta[startCell * 4] & 1) === 0) return null;
  const visited = new Map<number, number>();
  visited.set(startCell, 0);
  const cells = [startCell];
  let bondEdges = 0;
  let anchoredCount = 0;
  const lineages = new Set<number>();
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
    if ((buf.meta[u * 4 + 3] & 2) !== 0) anchoredCount++;
    lineages.add(buf.meta[u * 4 + 1]);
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
  const bondCount = Math.floor(bondEdges / 2);
  const cycleCount = Math.max(0, bondCount - cells.length + 1);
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
    const fl = buf.meta[u * 4 + 3];
    return {
      id: u,
      dx: buf.posVel[u * 4 + 0] - cx,
      dy: buf.posVel[u * 4 + 1] - cy,
      role: (buf.meta[u * 4] >>> 1) & 7,
      angle: buf.state[u * 4 + 1],
      anchored: (fl & 2) !== 0,
      exc: ((fl >>> 4) & 255) / 255,
      lineageId: buf.meta[u * 4 + 1],
      neighbors,
    };
  });

  const g = decodeGenome(
    buf.genome[startCell * 4 + 0],
    buf.genome[startCell * 4 + 1],
    buf.genome[startCell * 4 + 2],
    buf.genome[startCell * 4 + 3],
  );
  const curBasin = basinOfGridX(Math.max(0, Math.min(GW - 1, Math.floor(cx / CELL_WORLD_SCALE))));
  const origBasin = Math.min(2, (buf.meta[startCell * 4 + 3] >>> 2) & 3);

  return {
    rootCell: startCell,
    cellIndices: cells,
    size: cells.length,
    bondCount,
    cycleCount,
    anchoredCount,
    lineageCount: lineages.size,
    originBasin: origBasin,
    currentBasin: curBasin,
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
    archetypeName: classifyClusterArchetype(
      cells.length,
      roleCounts,
      g,
      elongation,
      cycleCount,
      anchoredCount,
      lineages.size,
    ),
  };
}

/** Exact conserved CPU reference engine (used by unit tests, Era Duels, and automatic non-WebGPU fallback!). */
export function createGenesisCpuEngine(seed: number, preset: GenesisPreset) {
  const cfg = GENESIS_PRESETS[preset];
  const buf = createInitialGenesisState(seed, preset);

  const cellHead = new Int32Array(GSIZE);
  const cellNext = new Int32Array(MAX_CELLS);
  const gridNextN = new Uint32Array(GSIZE);
  const gridNextO = new Uint32Array(GSIZE);
  const envNextO2 = new Float32Array(GSIZE);
  const envNextMorph = new Float32Array(GSIZE);
  const o2EmitBuf = new Float32Array(GSIZE);
  const morphEmitBuf = new Float32Array(GSIZE);
  const wakeX = new Float32Array(GSIZE);
  const wakeY = new Float32Array(GSIZE);
  const forceX = new Float32Array(MAX_CELLS);
  const forceY = new Float32Array(MAX_CELLS);
  const torqueSum = new Float32Array(MAX_CELLS);
  const phaseDelta = new Float32Array(MAX_CELLS);
  const energyDelta = new Float32Array(MAX_CELLS);
  const damageTaken = new Float32Array(MAX_CELLS);
  const tearMarked = new Uint8Array(MAX_CELLS);
  const proposeBond = new Int32Array(MAX_CELLS).fill(-1);
  const excNext = new Float32Array(MAX_CELLS);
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
  let crossLinks = 0;
  let holobionts = 0;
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

  function isBonded(u: number, v: number): boolean {
    const bc = buf.meta[u * 4 + 2];
    for (let k = 0; k < bc; k++) {
      if (buf.bondPartner[u * MAX_BONDS + k] === v) return true;
    }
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

  /** Mutate g0, g1, g2 (all 32 bits!) AND g3 (shadow) with matched per-word rates & isolated RNG! */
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
      if ((h2 & 3) === 0) n2 = (n2 ^ (1 << ((h2 >>> 2) & 31))) >>> 0;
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

    buf.meta[i * 4 + 0] = 0;
    buf.meta[i * 4 + 3] = 0;
    buf.state[i * 4] = 0;
    freeStack[freeTop++] = i;
    deaths++;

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

    // 2. Environment pass: 3-basin biome forcing, ray-marched light, flow + wakes, O2/morphogen, conserved transport
    gridNextN.fill(0);
    gridNextO.fill(0);
    for (let gx = 0; gx < GW; gx++) {
      const basin = basinOfGridX(gx);
      const bLight = cfg.archipelagoWalls ? (basin === 0 ? 1.22 : basin === 1 ? 0.95 : 0.36) : 1.0;
      const bCurr = cfg.archipelagoWalls ? (basin === 0 ? 0.45 : basin === 1 ? 2.3 : 0.85) : 1.0;
      const bVent = cfg.archipelagoWalls ? (basin === 0 ? 0.35 : basin === 1 ? 0.9 : 2.2) : 1.0;

      const shaft = 0.78 + 0.36 * Math.sin(gx * 0.14 + tk * 0.008) * Math.cos(gx * 0.07 - tk * 0.005);
      let ray = sunSurf * bLight * shaft;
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

        let fx = Math.sin(gy * 0.09 + tk * 0.006) * 0.24 * effCurr * bCurr + wakeX[idx];
        let fy = Math.cos(gx * 0.08 + tk * 0.004) * 0.12 * effCurr * bCurr + wakeY[idx];
        if (gy > GH - 24 && (Math.abs(gx - 34) < 5 || Math.abs(gx - 84) < 6 || Math.abs(gx - 130) < 5)) {
          fy -= 0.48 * effVent * bVent;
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

        const mA =
          (buf.gridEnv[idx * 4 + 2] * 0.62 +
            (buf.gridEnv[l * 4 + 2] + buf.gridEnv[r * 4 + 2] + buf.gridEnv[u * 4 + 2] + buf.gridEnv[d * 4 + 2]) * 0.085) *
            0.92 +
          morphEmitBuf[idx];
        morphEmitBuf[idx] = 0;
        envNextMorph[idx] = Math.min(1.0, mA);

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

    // 3. Forces, Springs, Kuramoto, Electrical Action Potentials, Red Queen Bites & 1-to-1 Cross-Link/Holobiont Proposals
    forceX.fill(0);
    forceY.fill(0);
    torqueSum.fill(0);
    phaseDelta.fill(0);
    energyDelta.fill(0);
    damageTaken.fill(0);
    tearMarked.fill(0);
    proposeBond.fill(-1);
    excNext.fill(0);

    const sensorVal = (idx: number, target: number): number => {
      if (target === 0) return buf.gridEnv[idx * 4 + 0] * 4.5;
      if (target === 1) return buf.gridMatter[idx * 4 + 1] * 1.4;
      if (target === 2) return buf.gridMatter[idx * 4 + 0] * 1.4;
      if (target === 3) return buf.gridEnv[idx * 4 + 2] * 5.0;
      if (target === 4) return (1.0 - buf.gridEnv[idx * 4 + 1]) * 4.5 + buf.gridMatter[idx * 4 + 1] * 0.6;
      return buf.gridEnv[idx * 4 + 1] * 2.0 + buf.gridMatter[idx * 4 + 1] * 1.2 + buf.gridEnv[idx * 4 + 2] * 2.5;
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
      const g0 = buf.genome[i * 4 + 0];
      const g1 = buf.genome[i * 4 + 1];
      const g2 = buf.genome[i * 4 + 2];
      const kin = (g0 >>> 24) & 255;
      const bc = buf.meta[i * 4 + 2];
      const flags = buf.meta[i * 4 + 3];
      const curExc = ((flags >>> 4) & 255) / 255;
      const g = decodeGenome(g0, g1, g2, 0);
      const gx = Math.max(0, Math.min(GW - 1, Math.floor(x / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(y / CELL_WORLD_SCALE)));
      const gIdx = gy * GW + gx;

      // Electrical reflex muscle boost (paid from ATP energy!)
      const reflexBoost = role === ROLE_MUSCLE && curExc > 0.15 && g.reflexGain > 0 && energy > 14 ? curExc * (g.reflexGain / 3) : 0;
      if (reflexBoost > 0.05) {
        energyDelta[i] -= 0.18 * reflexBoost;
      }

      let sumCos = 0,
        sumSin = 0;
      let maxNeighborExc = curExc * 0.76;

      for (let k = bc - 1; k >= 0; k--) {
        const j = buf.bondPartner[i * MAX_BONDS + k];
        if (j < 0 || (buf.meta[j * 4] & 1) === 0) {
          removeBondOneSide(i, j);
          continue;
        }
        const dx = buf.posVel[j * 4 + 0] - x;
        const dy = buf.posVel[j * 4 + 1] - y;
        const dist = Math.hypot(dx, dy);
        const jBondStr = 34 + (((buf.genome[j * 4 + 2] >>> 15) & 15) / 15) * 30;
        let cut = dist > Math.min(g.bondStrength, jBondStr);
        // Exact CPU/GPU parity for symmetric delayed predatory bond tearing!
        if (!cut && (((flags | buf.meta[j * 4 + 3]) & 1) !== 0)) {
          const lo = Math.min(i, j);
          const hi = Math.max(i, j);
          if ((hash3(seed, tk, lo * 73 + hi) & 1) === 0) cut = true;
        }
        if (cut) {
          severBond(i, j);
          continue;
        }

        // Propagate electrical action potential across bond!
        const jExc = ((buf.meta[j * 4 + 3] >>> 4) & 255) / 255;
        if (jExc * 0.84 > maxNeighborExc) maxNeighborExc = jExc * 0.84;

        const jRole = (buf.meta[j * 4] >>> 1) & 7;
        const baseM = role === ROLE_MUSCLE || jRole === ROLE_MUSCLE ? g.muscleAmp : g.muscleAmp * 0.22;
        const activeMuscle = Math.min(1.45, baseM * (1 + 0.48 * reflexBoost));
        const pOff = buf.bondPhaseOff[i * MAX_BONDS + k];
        const osc = Math.sin(phase + pOff * 0.5);
        const targetLen = buf.bondRestLen[i * MAX_BONDS + k] * (1 + 0.28 * activeMuscle * osc);

        if (dist > 0.01) {
          const pull = (dist - targetLen) * 0.16;
          const nx = dx / dist;
          const ny = dy / dist;
          forceX[i] += nx * pull;
          forceY[i] += ny * pull;

          const curAng = Math.atan2(dy, dx);
          const wantAng = ang + buf.bondRestAng[i * MAX_BONDS + k] + 0.44 * activeMuscle * osc;
          const diff = wrapAngle(wantAng - curAng);
          const bendForce = Math.max(-1.6, Math.min(1.6, diff * g.bendStiffness));
          forceX[i] += ny * bendForce;
          forceY[i] -= nx * bendForce;
          torqueSum[i] -= diff * 0.07;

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

      const effFreq = g.muscleFreq * (1 + 0.65 * reflexBoost);
      if (bc > 0) {
        phaseDelta[i] += effFreq + 0.18 * Math.atan2(sumSin, sumCos + 0.001);
      } else {
        phaseDelta[i] += effFreq;
      }

      // Sensor gradient steering + electrical action-potential firing on strong gradient!
      if (role === ROLE_SENSOR) {
        const gxL = Math.max(0, gx - 1),
          gxR = Math.min(GW - 1, gx + 1);
        const gyU = Math.max(0, gy - 1),
          gyD = Math.min(GH - 1, gy + 1);
        const gradX = sensorVal(gy * GW + gxR, g.sensorTarget) - sensorVal(gy * GW + gxL, g.sensorTarget);
        const gradY = sensorVal(gyD * GW + gx, g.sensorTarget) - sensorVal(gyU * GW + gx, g.sensorTarget);
        const gMag2 = gradX * gradX + gradY * gradY;
        if (gMag2 > 1e-5) {
          const wantA = Math.atan2(gradY, gradX);
          const dA = wrapAngle(wantA - ang);
          torqueSum[i] += Math.max(-0.2, Math.min(0.2, dA * 0.16));
          if (gMag2 > 0.35 && energy > 14) maxNeighborExc = Math.max(maxNeighborExc, 0.92);
        }
        if (energy > 12) {
          forceX[i] += Math.cos(ang) * 0.15;
          forceY[i] += Math.sin(ang) * 0.15;
          energyDelta[i] -= 0.08;
        }
      }

      // Short-range steric repulsion + Asymmetric Red Queen Phagocyte biting + Secondary Cross-Link / Holobiont Proposal
      const x0 = Math.max(0, gx - 1),
        x1 = Math.min(GW - 1, gx + 1);
      const y0 = Math.max(0, gy - 1),
        y1 = Math.min(GH - 1, gy + 1);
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
              if (d2 < 14 * 14 && d2 > 0.01) {
                const d = Math.sqrt(d2);
                const push = (14 - d) * 0.16;
                forceX[i] -= (dx / d) * push;
                forceY[i] -= (dy / d) * push;

                // Sensor fires alarm spike when encountering foreign predator/prey!
                const jG0 = buf.genome[j * 4 + 0];
                const jKin = (jG0 >>> 24) & 255;
                const kinDiff = popcount8(kin ^ jKin);
                if (role === ROLE_SENSOR && kinDiff >= 3) {
                  maxNeighborExc = 1.0;
                }

                // Asymmetric Red Queen lock-and-key Phagocyte biting (never bites bonded symbiotic partner!)
                if (role === ROLE_PHAGO && d < 12.5 && kinDiff >= 3 && !isBonded(i, j)) {
                  const jM0 = buf.meta[j * 4];
                  const jRole = (jM0 >>> 1) & 7;
                  const preyToxin = jKin & 15;
                  const mismatch = popcount4(preyToxin ^ g.detoxKey);
                  const armorMult = jRole === ROLE_CALC ? 0.24 : 1.0;
                  const keyMult = mismatch === 0 ? 1.45 : mismatch === 1 ? 1.0 : mismatch === 2 ? 0.55 : 0.25;
                  const assim = mismatch === 0 ? 0.85 : mismatch === 1 ? 0.75 : mismatch === 2 ? 0.5 : 0.25;
                  const dmg = 26 * armorMult * keyMult;
                  damageTaken[j] += dmg;
                  energyDelta[i] += dmg * assim;
                  if (mismatch >= 3) {
                    // Toxic defense recoil!
                    energyDelta[i] -= 8.0;
                  }
                  bites++;
                  if (jRole !== ROLE_CALC && mismatch <= 1) tearMarked[j] = 1;
                  // Pain/alarm nerve spike in prey!
                  excNext[j] = 1.0;
                }
              }

              // Candidate for race-free 1-to-1 mutual secondary cross-link (closed ring/truss) OR holobiont docking!
              if (canPropose && d2 > 64 && d2 < bestPropD2 && !isBonded(i, j)) {
                const jG0 = buf.genome[j * 4 + 0];
                const jG2 = buf.genome[j * 4 + 2];
                const jKin = (jG0 >>> 24) & 255;
                const jBc = buf.meta[j * 4 + 2];
                const jMaxB = ((jG0 >>> 4) & 15) === 0 ? 0 : 1 + (((jG0 >>> 8) & 7) % 6);
                if (jBc < jMaxB && jBc < MAX_BONDS && buf.state[j * 4 + 0] > 30) {
                  const kinDiff = popcount8(kin ^ jKin);
                  const jLin = buf.meta[j * 4 + 1];
                  const jRole = (buf.meta[j * 4] >>> 1) & 7;
                  const kinCloseOk =
                    g.crossLinkGene && ((jG2 >>> 28) & 1) === 1 && kinDiff <= 1 && bc >= 1 && jBc >= 1;
                  const holoOk =
                    g.holobiontGene &&
                    ((jG2 >>> 29) & 1) === 1 &&
                    jLin !== linI &&
                    kinDiff >= 3 &&
                    jRole !== role &&
                    role !== ROLE_PHAGO &&
                    jRole !== ROLE_PHAGO &&
                    popcount4((kin & 15) ^ ((jG2 >>> 23) & 15)) <= 1;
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
      excNext[i] = Math.max(excNext[i], Math.min(1.0, maxNeighborExc));

      // Anisotropic fluid drag (Resistive Force Theory)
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

      // Depth-balanced buoyancy: prevents surface ceiling crowding while preserving vertical niche stratification!
      let roleBuoy = role === ROLE_CALC ? 0.09 : role === ROLE_ANOXIC ? 0.05 : role === ROLE_PHOTO ? -0.015 : 0.008;
      if (gy < 12) roleBuoy += 0.065 * (1 - gy / 12);
      forceY[i] += roleBuoy + g.buoyancyBias;
    }

    // 4. Integrate kinematics, coral holdfast anchoring, mutual 1-to-1 secondary bonds, GRN, metabolism, division & death!
    for (let i = 0; i < MAX_CELLS; i++) {
      if (aliveAtStart[i] === 0 || (buf.meta[i * 4] & 1) === 0) continue;

      const g0 = buf.genome[i * 4 + 0];
      const g1 = buf.genome[i * 4 + 1];
      const g2 = buf.genome[i * 4 + 2];
      const g = decodeGenome(g0, g1, g2, 0);

      let vx = (buf.posVel[i * 4 + 2] + forceX[i]) * 0.94;
      let vy = (buf.posVel[i * 4 + 3] + forceY[i]) * 0.94;

      // Coral Holdfast Anchoring: check immediate coral adjacency!
      const curGx = Math.max(0, Math.min(GW - 1, Math.floor(buf.posVel[i * 4 + 0] / CELL_WORLD_SCALE)));
      const curGy = Math.max(0, Math.min(GH - 1, Math.floor(buf.posVel[i * 4 + 1] / CELL_WORLD_SCALE)));
      const touchesCoral =
        curGy >= GH - 2 ||
        (curGy + 1 < GH && buf.gridMatter[((curGy + 1) * GW + curGx) * 4 + 2] >= CORAL_SOLID_THRESHOLD) ||
        (curGy > 0 && buf.gridMatter[((curGy - 1) * GW + curGx) * 4 + 2] >= CORAL_SOLID_THRESHOLD) ||
        (curGx > 0 && buf.gridMatter[(curGy * GW + curGx - 1) * 4 + 2] >= CORAL_SOLID_THRESHOLD) ||
        (curGx + 1 < GW && buf.gridMatter[(curGy * GW + curGx + 1) * 4 + 2] >= CORAL_SOLID_THRESHOLD);
      const isAnchored = g.holdfastGene && touchesCoral && buf.state[i * 4 + 0] > 15;
      if (isAnchored) {
        vx *= 0.16;
        vy *= 0.16;
      }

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

      // Update flags: bit0=tornThisTick (for symmetric next-tick tearing!), bit1=anchored, bits2..3=originBasin, bits4..11=excByte!
      const origBasin = (buf.meta[i * 4 + 3] >>> 2) & 3;
      const excByte = Math.max(0, Math.min(255, Math.round(excNext[i] * 255)));
      buf.meta[i * 4 + 3] = ((tearMarked[i] ? 1 : 0) | (isAnchored ? 2 : 0) | (origBasin << 2) | (excByte << 4)) >>> 0;

      // Commit mutual 1-to-1 secondary cross-link / holobiont bond with shared symmetric phase offset (0.35)!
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
      const bc = buf.meta[i * 4 + 2];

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
        morphEmitBuf[gIdx] += g.morphSecretion * 0.035;
      }

      let energy = buf.state[i * 4 + 0] + energyDelta[i] - damageTaken[i];
      if (role === ROLE_PHOTO) {
        const bleachStress = epochKind === "solar_bleach" && gy < 18 ? 0.55 : 1.0;
        const uvInhib = gy < 10 ? 0.62 : 1.0;
        const nutFactor = Math.min(1.0, 0.26 + 0.37 * buf.gridMatter[gIdx * 4 + 0]);
        energy += light * 3.6 * nutFactor * bleachStress * uvInhib;
        o2EmitBuf[gIdx] += light * 0.028 * nutFactor;
      } else if (role === ROLE_ANOXIC) {
        const anoxicEff = Math.max(0, 1 - o2 * 1.45);
        // Conserved hydrothermal vent mineral chemosynthesis in low-O2 abyssal plumes (zero matter created!)
        if (anoxicEff > 0.08 && gy >= GH - 30) {
          const nut = buf.gridMatter[gIdx * 4 + 0];
          const ventFactor = Math.min(1.0, 0.32 + 0.34 * nut);
          energy += 2.75 * anoxicEff * ventFactor;
        }
        if (anoxicEff > 0.08 && buf.gridMatter[gIdx * 4 + 1] > 0) {
          if ((hash3(seed, tk, i) & 3) === 0) {
            buf.gridMatter[gIdx * 4 + 1]--;
            buf.gridMatter[gIdx * 4 + 0]++;
            energy += 11.5 * anoxicEff;
          }
        }
        if (o2 > 0.62) energy -= (o2 - 0.62) * 2.6;
      } else if (role === ROLE_PHAGO) {
        if (buf.gridMatter[gIdx * 4 + 1] > 0 && (hash3(seed, tk, i + 91) & 7) === 0) {
          buf.gridMatter[gIdx * 4 + 1]--;
          buf.gridMatter[gIdx * 4 + 0]++;
          energy += 11.5;
        }
      }

      const age = buf.state[i * 4 + 3];
      const wear = age > 900 ? (age - 900) * 0.0022 : 0;
      // Surface-area-to-volume metabolic economy for bonded multicellular tissues!
      const baseMaint = bc >= 1 ? 0.35 : 0.48;
      const maint =
        baseMaint +
        (role === ROLE_MUSCLE ? g.muscleAmp * 0.14 : 0) +
        (role === ROLE_PHAGO ? 0.11 : 0) +
        (isAnchored ? 0.04 : 0) +
        wear;
      energy = Math.min(255, energy - maint);
      buf.state[i * 4 + 0] = energy;

      if (energy <= 0) {
        killCell(i);
        continue;
      }

      // Conserved Cell Division + Propagule Budding!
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
          const [cg0, cg1, cg2, cg3] = mutateGenome(g0, g1, g2, buf.genome[i * 4 + 3], rDiv);
          const cg = decodeGenome(cg0, cg1, cg2, 0);
          const nextGen = Math.min(65535, ((m0 >>> 16) & 0xffff) + 1);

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
          buf.meta[child * 4 + 3] = (origBasin << 2) >>> 0; // inherits lineage's originBasin!
          buf.genome[child * 4 + 0] = cg0;
          buf.genome[child * 4 + 1] = cg1;
          buf.genome[child * 4 + 2] = cg2;
          buf.genome[child * 4 + 3] = cg3;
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
      withinClusterH: m.withinClusterH,
      closedLoops: m.closedLoops,
      basinInvasions: m.basinInvasions,
      roleCounts: [...m.roleCounts] as [number, number, number, number, number, number],
    });
    if (history.length > 200) history.shift();
  }

  function metrics(): GenesisMetrics {
    return computeGenesisMetrics(buf, { births, deaths, bites, calcifications, crossLinks, holobionts }, freeTop);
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
      g.reflexGain = 3;
      g.crossLinkGene = true;
    } else if (mode === "radial") {
      g.cleaveAngleDeg = 108;
      g.maxBonds = 5;
      g.adhesionProb = 0.95;
      g.symmetryMirror = true;
      g.muscleAmp = 0.88;
      g.phaseLag = 0.25;
      g.bondRestLen = 16.5;
      g.crossLinkGene = true;
      g.holobiontGene = true;
    } else if (mode === "armor") {
      g.baseRole = ROLE_CALC;
      g.interiorRole = ROLE_CALC;
      g.coreRole = ROLE_CALC;
      g.adhesionProb = 0.92;
      g.maxBonds = 5;
      g.bendStiffness = 0.48;
      g.bondStrength = 62;
      g.holdfastGene = true;
      g.crossLinkGene = true;
    } else if (mode === "hunter") {
      g.baseRole = ROLE_PHAGO;
      g.tipRole = ROLE_PHAGO;
      g.coreRole = ROLE_SENSOR;
      g.muscleAmp = 0.95;
      g.phaseLag = 0.9;
      g.sensorTarget = 5;
      g.reflexGain = 3;
    } else if (mode === "anoxic") {
      g.anoxicRole = ROLE_ANOXIC;
      g.baseRole = ROLE_ANOXIC;
      g.interiorRole = ROLE_ANOXIC;
      g.sensorTarget = 4;
      g.anoxicTol = 0.48;
      g.holobiontGene = true;
    }
    const enc = encodeGenome(g, cl.lineageId);
    for (const c of cl.cellIndices) {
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

/**
 * Paired E1 Era Duel: competes Early-Era genomes (Cohort 1) head-to-head against Late-Era genomes (Cohort 2)
 * in a freshly seeded, strictly conserved shared reef tank (0 mutation during duel for clean fitness readout!).
 */
export function runEraDuel(
  early: EraGenomeArchive,
  late: EraGenomeArchive,
  seed: number,
  duelTicks = 240,
): EraDuelResult {
  const arena = createGenesisCpuEngine(seed ^ 0x517cc1b7, "cambrian_reef");
  arena.setMutationScale(0);
  const b = arena.buf;
  const earlyPool = early.genomes;
  const latePool = late.genomes;
  if (earlyPool.length === 0 || latePool.length === 0) {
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

  // Assign alternating founders symmetrically with UNIQUE lineage IDs whose parity encodes cohort:
  // even lineageId = Early cohort, odd lineageId = Late cohort (preserves within-era holobiont docking fairness!)
  let slotCount = 0;
  for (let i = 0; i < MAX_CELLS; i++) {
    if ((b.meta[i * 4] & 1) === 0) continue;
    const bc = b.meta[i * 4 + 2];
    for (let k = 0; k < bc; k++) b.bondPartner[i * MAX_BONDS + k] = -1;
    b.meta[i * 4 + 2] = 0;

    const isLate = (slotCount & 1) === 1;
    const pool = isLate ? latePool : earlyPool;
    const g = pool[Math.floor(slotCount / 2) % pool.length];
    const dec = decodeGenome(g[0], g[1], g[2], g[3]);

    b.genome[i * 4 + 0] = g[0];
    b.genome[i * 4 + 1] = g[1];
    b.genome[i * 4 + 2] = g[2];
    b.genome[i * 4 + 3] = g[3];
    b.meta[i * 4 + 0] = (1 | ((dec.baseRole & 7) << 1) | ((dec.kinKey & 255) << 8)) >>> 0;
    b.meta[i * 4 + 1] = (slotCount + 1) * 2 + (isLate ? 1 : 0);
    b.state[i * 4 + 0] = 100;
    b.state[i * 4 + 3] = 0;
    slotCount++;
  }

  arena.check();
  for (let t = 0; t < duelTicks; t++) arena.step();
  arena.check();

  let earlyCells = 0,
    lateCells = 0,
    earlyBonds = 0,
    lateBonds = 0;
  for (let i = 0; i < MAX_CELLS; i++) {
    if ((b.meta[i * 4] & 1) === 0) continue;
    const lin = b.meta[i * 4 + 1];
    if ((lin & 1) === 0) {
      earlyCells++;
      earlyBonds += b.meta[i * 4 + 2];
    } else {
      lateCells++;
      lateBonds += b.meta[i * 4 + 2];
    }
  }
  const m = arena.metrics();
  const base = Math.max(1, earlyCells);
  const advantagePct = Math.round(((lateCells - earlyCells) / base) * 100);
  const winner = lateCells > earlyCells ? "late" : earlyCells > lateCells ? "early" : "tie";

  return {
    earlyTick: early.tick,
    lateTick: late.tick,
    duelTicks,
    earlyCells,
    lateCells,
    earlyBonds: Math.floor(earlyBonds / 2),
    lateBonds: Math.floor(lateBonds / 2),
    winner,
    advantagePct,
    matterResidual: m.matterResidual,
  };
}
