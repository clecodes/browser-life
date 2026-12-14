/**
 * GENESIS — Bottom-Up Cellular Multicellularity Engine (Shared Spec + CPU Reference).
 *
 * ZERO `Organism` class. ZERO `reproduce()`.
 * Every living cell is 1 integer quantum of conserved matter.
 * Organisms, locomotion, cell differentiation, predation, regeneration, and
 * 3D-shaded calcified coral caves emerge strictly from local cell rules:
 *   - 128-bit compact cell genome (`u32[4]`)
 *   - Physical adhesion bonds (up to 6 spring-muscle tendons per cell)
 *   - Kuramoto-coupled muscle contraction waves + anisotropic fluid drag
 *   - Local GRN cell fate differentiation (Photo / Muscle / Phagocyte / Anoxic / Calcifier / Sensor)
 *   - Obligate O2 / anoxic metabolic trade-off (breaks generalist homeostasis!)
 *   - Calcifying coral terrain built physically from dead Armor/Calcifier cells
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
export const ROLE_PHAGO = 2; // Coral-Red: bites foreign unbonded cells, breaks rival bonds
export const ROLE_ANOXIC = 3; // Violet: converts organics -> nutrient + high ATP (poisoned by high O2!)
export const ROLE_CALC = 4; // Ivory-Gold: tough armor; calcifies into solid coral rock on death
export const ROLE_SENSOR = 5; // Amber-White: senses local food/light gradients & steers muscle pacemaker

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

export type GenesisPreset =
  | "cambrian_reef"
  | "abyssal_vents"
  | "coral_architects"
  | "predator_bloom"
  | "primordial_soup";

export type GenesisLens = "natural" | "oxygen" | "nutrients" | "muscles" | "lineages";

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
      "Sunlit surface + deep anoxic vents + calcified coral ridges. Watch phototroph canopies, anoxic benthic mats, swimming muscle-chains, and phagocyte hunters co-evolve.",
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
      "Dim twilight waters powered by hot hydrothermal vents along the abyssal floor. Violet anoxic catalysts, glowing sensors, and crawling worm-chains dominate the dark.",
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
      "Rich mineral flux and high calcifier abundance sculpt living towers, arches, and shaded caves out of dead cell skeletons — constantly rewriting light & current paths.",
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
      "Fast phagocyte hunters tear through soft clusters, driving selection for armored calcified shells, pulsing jellyfish escapes, and huge cooperative colonies.",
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
      "Starts with 100% unbonded single cells and flat sand. Watch adhesion bonds, multicellular clusters, muscle-wave swimming, and coral reefs emerge completely from scratch.",
    surfaceLight: 1.0,
    ventStrength: 1.0,
    currentStrength: 0.85,
    initialCells: 1600,
    initialCoralArch: false,
    primordialOnly: true,
  },
};

export interface DecodedGenome {
  cleaveAngleDeg: number; // 0..180 deg
  adhesionProb: number; // 0..1
  maxBonds: number; // 0..6
  symmetryMirror: boolean;
  muscleAmp: number; // 0..1
  muscleFreq: number; // 0.05..0.28 rad/tick
  phaseLag: number; // -1.5..+1.5 rad
  kinKey: number; // 0..255
  baseRole: number; // 0..5
  interiorRole: number; // 0..5 (expressed when neighborCount >= 2)
  anoxicRole: number; // 0..5 (expressed when O2 < 0.35)
  tipRole: number; // 0..5 (expressed at exposed ends: neighborCount == 1)
  divEnergy: number; // 110..210
  morphSecretion: number; // 0..1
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

export function decodeGenome(g0: number, g1: number, g2: number, g3: number): DecodedGenome {
  const cleaveSteps = g0 & 15; // 0..15 -> 0..180 deg in 12 deg steps
  const adhesion = ((g0 >>> 4) & 15) / 15;
  const maxBonds = 1 + ((g0 >>> 8) & 7) % 6; // 1..6 (0 if adhesion==0)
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
  void g2;
  void g3;

  return {
    cleaveAngleDeg: cleaveSteps * 12,
    adhesionProb: adhesion,
    maxBonds: adhesion < 0.08 ? 0 : maxBonds,
    symmetryMirror,
    muscleAmp,
    muscleFreq,
    phaseLag,
    kinKey,
    baseRole,
    interiorRole,
    anoxicRole,
    tipRole,
    divEnergy,
    morphSecretion,
  };
}

export function encodeGenome(d: DecodedGenome, seedExtra = 0): [number, number, number, number] {
  const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  const cleaveSteps = clampI(d.cleaveAngleDeg / 12, 0, 15);
  const adh = clampI(d.adhesionProb * 15, 0, 15);
  const mb = clampI(d.maxBonds - 1, 0, 5);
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
  const g1 =
    ((d.baseRole % 6) |
      ((d.interiorRole % 6) << 3) |
      ((d.anoxicRole % 6) << 6) |
      ((d.tipRole % 6) << 9) |
      (divE << 12) |
      (mSec << 16) |
      ((seedExtra & 0xfff) << 20)) >>>
    0;

  return [g0, g1, hashU32(g0 ^ 0x51a7c3) >>> 0, hashU32(g1 ^ 0x9b42e1) >>> 0];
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
  births: number;
  deaths: number;
  bites: number;
  calcifications: number;
}

export function classifyClusterArchetype(
  size: number,
  roles: [number, number, number, number, number, number],
  g: DecodedGenome,
): string {
  if (size === 1) {
    if (roles[ROLE_PHAGO]) return "Free Phagocyte";
    if (roles[ROLE_ANOXIC]) return "Anoxic Microbe";
    if (roles[ROLE_CALC]) return "Spore Cyst";
    return "Single Photocyte";
  }
  const hasMuscle = roles[ROLE_MUSCLE] > 0;
  const hasPhago = roles[ROLE_PHAGO] > 0;
  const hasCalc = roles[ROLE_CALC] > 0;
  const hasAnoxic = roles[ROLE_ANOXIC] > 0;
  const hasPhoto = roles[ROLE_PHOTO] > 0;
  const distinctRoles = roles.filter((c) => c > 0).length;

  if (hasPhago && hasMuscle && size >= 4) return g.cleaveAngleDeg <= 36 ? "Apex Swimmer-Worm" : "Predatory Medusa";
  if (hasCalc && hasPhoto && size >= 5) return "Calcifying Reef Coral";
  if (hasAnoxic && hasPhoto && distinctRoles >= 3) return "Redox Chimera Holobiont";
  if (hasAnoxic && hasMuscle) return "Abyssal Chemo-Crawler";
  if (hasMuscle && size >= 4) return g.cleaveAngleDeg <= 36 ? "Undulating Ribbon" : g.cleaveAngleDeg >= 100 ? "Pulsing Star-Jelly" : "Ciliated Siphonophore";
  if (hasPhoto && size >= 4) return "Colonial Frond Cluster";
  if (hasPhago) return "Hunter Pack";
  if (hasCalc) return "Armored Cyst Colony";
  return `Emergent ${size}-Cell Cluster`;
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
        // Sculpt 3 organic reef spires/overhangs along the floor so shadows & caves exist from tick 0!
        const xNorm = gx / GW;
        const mound1 = Math.exp(-((xNorm - 0.22) ** 2) / 0.0045) * 18;
        const mound2 = Math.exp(-((xNorm - 0.52) ** 2) / 0.0065) * 24;
        const mound3 = Math.exp(-((xNorm - 0.80) ** 2) / 0.0048) * 19;
        const floorH = 5 + mound1 + mound2 + mound3 + Math.sin(gx * 0.25) * 2;
        const distFromBot = GH - 1 - gy;
        if (distFromBot < floorH) {
          // Carve natural caves under the central spire!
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

  // 2. Seed living founder cells (either unbonded primordial spores or rich multi-cell founders!)
  let nextSlot = 0;
  let nextLineage = 1;
  const targetCells = Math.min(MAX_CELLS - 512, cfg.initialCells);

  const addBond = (a: number, b: number, restLen: number, restAng: number, phaseOff: number) => {
    const ca = meta[a * 4 + 2];
    const cb = meta[b * 4 + 2];
    if (ca >= MAX_BONDS || cb >= MAX_BONDS) return;
    bondPartner[a * MAX_BONDS + ca] = b;
    bondRestLen[a * MAX_BONDS + ca] = restLen;
    bondRestAng[a * MAX_BONDS + ca] = restAng;
    bondPhaseOff[a * MAX_BONDS + ca] = phaseOff;
    meta[a * 4 + 2] = ca + 1;

    bondPartner[b * MAX_BONDS + cb] = a;
    bondRestLen[b * MAX_BONDS + cb] = restLen;
    bondRestAng[b * MAX_BONDS + cb] = restAng + Math.PI;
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
        adhesionProb: 0.15 + ((r1 >>> 4) & 3) * 0.12,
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
        divEnergy: 145,
        morphSecretion: 0.4,
      };
    } else if (arch === 0 || arch === 1) {
      // Sunlit branching photosynthetic frond / coral builder
      g = {
        cleaveAngleDeg: preset === "coral_architects" ? 60 : 48 + (r1 & 3) * 12,
        adhesionProb: 0.85,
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
        divEnergy: 140,
        morphSecretion: 0.6,
      };
    } else if (arch === 2) {
      // Undulating muscle swimmer / worm
      g = {
        cleaveAngleDeg: 12,
        adhesionProb: 0.92,
        maxBonds: 2,
        symmetryMirror: false,
        muscleAmp: 0.92,
        muscleFreq: 0.21,
        phaseLag: 0.95,
        kinKey: r2 & 255,
        baseRole: ROLE_MUSCLE,
        interiorRole: ROLE_MUSCLE,
        anoxicRole: ROLE_ANOXIC,
        tipRole: ROLE_SENSOR,
        divEnergy: 150,
        morphSecretion: 0.5,
      };
    } else if (arch === 3) {
      // Phagocyte hunter cluster (coral-red fangs + cyan tail muscles)
      g = {
        cleaveAngleDeg: preset === "predator_bloom" ? 24 : 36,
        adhesionProb: 0.88,
        maxBonds: 3,
        symmetryMirror: true,
        muscleAmp: 0.88,
        muscleFreq: 0.23,
        phaseLag: 0.85,
        kinKey: r2 & 255,
        baseRole: ROLE_PHAGO,
        interiorRole: ROLE_MUSCLE,
        anoxicRole: ROLE_PHAGO,
        tipRole: ROLE_PHAGO,
        divEnergy: 155,
        morphSecretion: 0.3,
      };
    } else if (arch === 4) {
      // Radial pulsing medusa / star-jelly
      g = {
        cleaveAngleDeg: 108,
        adhesionProb: 0.90,
        maxBonds: 5,
        symmetryMirror: true,
        muscleAmp: 0.82,
        muscleFreq: 0.16,
        phaseLag: 0.25,
        kinKey: r2 & 255,
        baseRole: ROLE_PHOTO,
        interiorRole: ROLE_SENSOR,
        anoxicRole: ROLE_ANOXIC,
        tipRole: ROLE_MUSCLE,
        divEnergy: 148,
        morphSecretion: 0.75,
      };
    } else {
      // Abyssal anoxic chemo-catalyst & armored shell builder
      g = {
        cleaveAngleDeg: 72,
        adhesionProb: 0.86,
        maxBonds: 4,
        symmetryMirror: true,
        muscleAmp: 0.55,
        muscleFreq: 0.14,
        phaseLag: 0.7,
        kinKey: r2 & 255,
        baseRole: depthFrac > 0.5 ? ROLE_ANOXIC : ROLE_CALC,
        interiorRole: ROLE_CALC,
        anoxicRole: ROLE_ANOXIC,
        tipRole: ROLE_SENSOR,
        divEnergy: 145,
        morphSecretion: 0.55,
      };
    }

    const enc = encodeGenome(g, linId);
    const clusterInitSize = cfg.primordialOnly ? 1 : Math.min(targetCells - nextSlot, 3 + (r2 % 5));
    const baseAngle = ((r1 >>> 16) / 65535) * Math.PI * 2;
    const prevSlots: number[] = [];

    for (let k = 0; k < clusterInitSize; k++) {
      const slot = nextSlot++;
      const ang = baseAngle + k * ((g.cleaveAngleDeg * Math.PI) / 180) * (g.symmetryMirror && k % 2 === 1 ? -1 : 1);
      const px = Math.max(24, Math.min(WORLD_W - 24, cx + (k === 0 ? 0 : Math.cos(ang) * 14 * Math.min(k, 3))));
      const py = Math.max(24, Math.min(WORLD_H - 48, cy + (k === 0 ? 0 : Math.sin(ang) * 14 * Math.min(k, 3))));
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

      if (prevSlots.length > 0 && !cfg.primordialOnly) {
        const parent = g.cleaveAngleDeg >= 96 ? prevSlots[0] : prevSlots[prevSlots.length - 1];
        addBond(parent, slot, 15.5, ang, g.phaseLag);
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

/** Connected-component cluster finder over live adhesion bonds (zero `Organism` class — inferred purely from bonds!). */
export function inspectClusterAtCell(buf: GenesisStateBuffers, startCell: number): ClusterSummary | null {
  if (startCell < 0 || startCell >= MAX_CELLS || (buf.meta[startCell * 4] & 1) === 0) return null;
  const visited = new Set<number>([startCell]);
  const queue = [startCell];
  let bondEdges = 0;
  const roleCounts: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  let eSum = 0,
    xSum = 0,
    ySum = 0,
    maxGen = 0;

  while (queue.length > 0) {
    const u = queue.shift()!;
    const m0 = buf.meta[u * 4];
    const role = (m0 >>> 1) & 7;
    const gen = (m0 >>> 16) & 0xffff;
    if (role < 6) roleCounts[role]++;
    if (gen > maxGen) maxGen = gen;
    eSum += buf.state[u * 4];
    xSum += buf.posVel[u * 4];
    ySum += buf.posVel[u * 4 + 1];

    const bc = buf.meta[u * 4 + 2];
    for (let k = 0; k < bc; k++) {
      const v = buf.bondPartner[u * MAX_BONDS + k];
      if (v >= 0 && v < MAX_CELLS && (buf.meta[v * 4] & 1) === 1) {
        bondEdges++;
        if (!visited.has(v)) {
          visited.add(v);
          queue.push(v);
        }
      }
    }
  }

  const cells = [...visited];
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
    centerX: xSum / cells.length,
    centerY: ySum / cells.length,
    genome: g,
    archetypeName: classifyClusterArchetype(cells.length, roleCounts, g),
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
  const forceX = new Float32Array(MAX_CELLS);
  const forceY = new Float32Array(MAX_CELLS);
  const torqueSum = new Float32Array(MAX_CELLS);
  const phaseDelta = new Float32Array(MAX_CELLS);
  const energyDelta = new Float32Array(MAX_CELLS);
  const damageTaken = new Float32Array(MAX_CELLS);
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
  let maxGeneration = 0;
  let mutationScale = 1;
  let lightOverride = 1;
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

  function addBondSymmetric(u: number, v: number, restLen: number, restAng: number, phaseOff: number) {
    const cu = buf.meta[u * 4 + 2];
    const cv = buf.meta[v * 4 + 2];
    if (cu >= MAX_BONDS || cv >= MAX_BONDS) return;
    // Prevent duplicate bond
    for (let k = 0; k < cu; k++) if (buf.bondPartner[u * MAX_BONDS + k] === v) return;
    buf.bondPartner[u * MAX_BONDS + cu] = v;
    buf.bondRestLen[u * MAX_BONDS + cu] = restLen;
    buf.bondRestAng[u * MAX_BONDS + cu] = restAng;
    buf.bondPhaseOff[u * MAX_BONDS + cu] = phaseOff;
    buf.meta[u * 4 + 2] = cu + 1;

    buf.bondPartner[v * MAX_BONDS + cv] = u;
    buf.bondRestLen[v * MAX_BONDS + cv] = restLen;
    buf.bondRestAng[v * MAX_BONDS + cv] = restAng + Math.PI;
    buf.bondPhaseOff[v * MAX_BONDS + cv] = -phaseOff;
    buf.meta[v * 4 + 2] = cv + 1;
  }

  function mutateGenome(g0: number, g1: number, r: number): [number, number] {
    if (mutationScale <= 0) return [g0 >>> 0, g1 >>> 0];
    let n0 = g0 >>> 0;
    let n1 = g1 >>> 0;
    const tries = mutationScale >= 2 ? 3 : 1;
    for (let pass = 0; pass < tries; pass++) {
      const h = pass === 0 ? r : hashU32(r ^ (pass * 0x9e3779b9));
      if ((h & 3) === 0) {
        const bit = (h >>> 2) & 31;
        n0 = (n0 ^ (1 << bit)) >>> 0;
      }
      if (((h >>> 8) & 3) === 0) {
        const bit = (h >>> 10) % 20;
        n1 = (n1 ^ (1 << bit)) >>> 0;
      }
    }
    return [n0, n1];
  }

  function killCell(i: number) {
    if ((buf.meta[i * 4] & 1) === 0) return;
    const m0 = buf.meta[i * 4];
    const role = (m0 >>> 1) & 7;
    const gx = Math.max(0, Math.min(GW - 1, Math.floor(buf.posVel[i * 4] / CELL_WORLD_SCALE)));
    const gy = Math.max(0, Math.min(GH - 1, Math.floor(buf.posVel[i * 4 + 1] / CELL_WORLD_SCALE)));
    const gIdx = gy * GW + gx;

    // Sever all bonds cleanly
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
    const dayPhase = Math.sin((tk / 960) * Math.PI * 2);
    const sunSurf = Math.max(0.14, (0.68 + 0.32 * dayPhase) * cfg.surfaceLight * lightOverride);

    // Decay interactive swirl eddies
    for (let e = eddies.length - 1; e >= 0; e--) {
      eddies[e].ttl--;
      eddies[e].strength *= 0.96;
      if (eddies[e].ttl <= 0) eddies.splice(e, 1);
    }

    // 1. Build spatial hash of all alive cells & snapshot aliveAtStart (prevents newborns stepping on birth tick!)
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

    // 2. Environment pass: ray-marched light with REAL coral + living canopy shadows, O2 & morphogen diffusion, conserved integer transport!
    gridNextN.fill(0);
    gridNextO.fill(0);
    for (let gx = 0; gx < GW; gx++) {
      const shaft = 0.78 + 0.36 * Math.sin(gx * 0.14 + tk * 0.008) * Math.cos(gx * 0.07 - tk * 0.005);
      let ray = sunSurf * shaft;
      for (let gy = 0; gy < GH; gy++) {
        const idx = gy * GW + gx;
        const coral = buf.gridMatter[idx * 4 + 2];
        // Count living cells in this grid cell for real canopy shading
        let cellCount = 0;
        for (let ci = cellHead[idx]; ci !== -1; ci = cellNext[ci]) cellCount++;
        buf.gridEnv[idx * 4 + 0] = ray;
        const atten = coral >= CORAL_SOLID_THRESHOLD ? 0.08 : Math.max(0.55, 0.986 - cellCount * 0.055);
        ray *= atten;

        // Flow field: gentle reef circulation deflected around solid coral + interactive eddies
        let fx = Math.sin(gy * 0.09 + tk * 0.006) * 0.24 * cfg.currentStrength;
        let fy = Math.cos(gx * 0.08 + tk * 0.004) * 0.12 * cfg.currentStrength;
        // Hydrothermal updraft plumes at 3 abyssal vent columns!
        if (gy > GH - 24 && (Math.abs(gx - 34) < 5 || Math.abs(gx - 84) < 6 || Math.abs(gx - 130) < 5)) {
          fy -= 0.48 * cfg.ventStrength;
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
        buf.gridFlow[idx * 2 + 0] = fx;
        buf.gridFlow[idx * 2 + 1] = fy;
      }
    }

    // O2 & Morphogen diffusion + hydrothermal anoxic sinks + conserved integer nutrient/organics transport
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
        if (gy < 4) o2 = o2 * 0.80 + 0.94 * 0.20; // vigorous surface air-water oxygenation
        else if (gy < Math.floor(GH * 0.5)) o2 = o2 * 0.992 + 0.72 * 0.008; // gentle photic-zone mixing
        // Abyssal hydrothermal vents & deep floor scrub O2 -> sharp redox boundary!
        if (gy >= GH - 18 && (Math.abs(gx - 34) < 8 || Math.abs(gx - 84) < 9 || Math.abs(gx - 130) < 8)) {
          o2 *= Math.max(0.45, 0.84 - 0.16 * cfg.ventStrength);
        } else if (gy >= GH - 6) {
          o2 *= 0.96;
        }
        envNextO2[idx] = Math.max(0.02, Math.min(1.0, o2 * 0.9994));

        const mA =
          buf.gridEnv[idx * 4 + 2] * 0.62 +
          (buf.gridEnv[l * 4 + 2] + buf.gridEnv[r * 4 + 2] + buf.gridEnv[u * 4 + 2] + buf.gridEnv[d * 4 + 2]) * 0.085;
        envNextMorph[idx] = mA * 0.92;

        // Slow physical coral erosion at exposed edges back into dissolved nutrient (exact integer transfer!)
        if (coral > 0 && gy < GH - 3) {
          const exposed =
            (gy > 0 && buf.gridMatter[u * 4 + 2] < CORAL_SOLID_THRESHOLD) ||
            (gx > 0 && buf.gridMatter[l * 4 + 2] < CORAL_SOLID_THRESHOLD) ||
            (gx + 1 < GW && buf.gridMatter[r * 4 + 2] < CORAL_SOLID_THRESHOLD);
          if (exposed && (hash3(seed, tk, idx) & 2047) === 0) {
            buf.gridMatter[idx * 4 + 2]--;
            buf.gridMatter[idx * 4 + 0]++;
          }
        }

        // Conserved integer stochastic transport of nutrient & organics (never enters solid coral!)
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
            // Pick one valid non-coral neighbor biased by flow (organics gently sink!)
            const dirRoll = ((h >>> 4) & 255) / 255;
            let tx = gx;
            let ty = gy;
            if (dirRoll < 0.25 + fx * 0.35) tx = Math.min(GW - 1, gx + 1);
            else if (dirRoll < 0.50) tx = Math.max(0, gx - 1);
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

    // 3. Physical Forces, Muscle Springs, Kuramoto Coupling, Gap-Junction Sharing & Phagocyte Biting
    forceX.fill(0);
    forceY.fill(0);
    torqueSum.fill(0);
    phaseDelta.fill(0);
    energyDelta.fill(0);
    damageTaken.fill(0);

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
      const kin = (m0 >>> 8) & 255;
      const bc = buf.meta[i * 4 + 2];
      const g = decodeGenome(buf.genome[i * 4], buf.genome[i * 4 + 1], buf.genome[i * 4 + 2], buf.genome[i * 4 + 3]);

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
        if (dist > 54) {
          // Mechanical bond rupture under extreme stretch!
          severBond(i, j);
          continue;
        }
        const jRole = (buf.meta[j * 4] >>> 1) & 7;
        const activeMuscle = role === ROLE_MUSCLE || jRole === ROLE_MUSCLE ? g.muscleAmp : g.muscleAmp * 0.25;
        const pOff = buf.bondPhaseOff[i * MAX_BONDS + k];
        const osc = Math.sin(phase + pOff * 0.5);
        const targetLen = buf.bondRestLen[i * MAX_BONDS + k] * (1 + 0.28 * activeMuscle * osc);

        if (dist > 0.01) {
          const pull = (dist - targetLen) * 0.16;
          const nx = dx / dist;
          const ny = dy / dist;
          forceX[i] += nx * pull;
          forceY[i] += ny * pull;

          // Angular muscle bending torque (creates real eel undulation & jellyfish bell pulsing!)
          const curAng = Math.atan2(dy, dx);
          const wantAng = ang + buf.bondRestAng[i * MAX_BONDS + k] + 0.42 * activeMuscle * osc;
          let diff = wantAng - curAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const bendForce = Math.max(-1.4, Math.min(1.4, diff * 0.28));
          // Tangential reaction pushes water sideways -> anisotropic drag converts to forward thrust!
          forceX[i] += ny * bendForce;
          forceY[i] -= nx * bendForce;
          torqueSum[i] -= diff * 0.06;
        }

        // Kuramoto phase synchronization with phase lag across bonded body
        const jPhase = buf.state[j * 4 + 2];
        const targetP = jPhase - pOff;
        sumSin += Math.sin(targetP - phase);
        sumCos += Math.cos(targetP - phase);

        // Conserved gap-junction energy sharing between bonded cells!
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

      // 3b. Sensor cell gradient steering (biases own orientation & pacemaker toward food/light!)
      const gx = Math.max(0, Math.min(GW - 1, Math.floor(x / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(y / CELL_WORLD_SCALE)));
      if (role === ROLE_SENSOR) {
        const gxL = Math.max(0, gx - 1),
          gxR = Math.min(GW - 1, gx + 1);
        const gyU = Math.max(0, gy - 1),
          gyD = Math.min(GH - 1, gy + 1);
        const gradX =
          (buf.gridEnv[(gy * GW + gxR) * 4 + 0] * 4 + buf.gridMatter[(gy * GW + gxR) * 4 + 1]) -
          (buf.gridEnv[(gy * GW + gxL) * 4 + 0] * 4 + buf.gridMatter[(gy * GW + gxL) * 4 + 1]);
        const gradY =
          (buf.gridEnv[(gyD * GW + gx) * 4 + 0] * 4 + buf.gridMatter[(gyD * GW + gx) * 4 + 1]) -
          (buf.gridEnv[(gyU * GW + gx) * 4 + 0] * 4 + buf.gridMatter[(gyU * GW + gx) * 4 + 1]);
        const wantA = Math.atan2(gradY, gradX);
        let dA = wantA - ang;
        while (dA > Math.PI) dA -= Math.PI * 2;
        while (dA < -Math.PI) dA += Math.PI * 2;
        torqueSum[i] += Math.max(-0.18, Math.min(0.18, dA * 0.15));
        // Gentle ciliary steering impulse paid from energy
        if (energy > 12) {
          forceX[i] += Math.cos(ang) * 0.14;
          forceY[i] += Math.sin(ang) * 0.14;
          energyDelta[i] -= 0.08;
        }
      }

      // 3c. Short-range steric repulsion + Phagocyte contact biting in 3x3 neighborhood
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

                // Phagocyte contact predation against non-kin cells!
                if (role === ROLE_PHAGO && d < 12.5) {
                  const jM0 = buf.meta[j * 4];
                  const jKin = (jM0 >>> 8) & 255;
                  const jRole = (jM0 >>> 1) & 7;
                  if (popcount8(kin ^ jKin) >= 3) {
                    const armorMult = jRole === ROLE_CALC ? 0.24 : 1.0;
                    const dmg = 26 * armorMult;
                    damageTaken[j] += dmg;
                    energyDelta[i] += dmg * 0.65;
                    bites++;
                  }
                }
              }
            }
            j = cellNext[j];
          }
        }
      }

      // 3d. Anisotropic fluid drag (Resistive Force Theory: broadside drag > axial drag -> real swimming!)
      const gIdx = gy * GW + gx;
      const relX = vx - buf.gridFlow[gIdx * 2 + 0];
      const relY = vy - buf.gridFlow[gIdx * 2 + 1];
      const cxA = Math.cos(ang),
        syA = Math.sin(ang);
      const vPar = relX * cxA + relY * syA;
      const vPerp = -relX * syA + relY * cxA;
      const cPar = role === ROLE_MUSCLE ? 0.09 : 0.14;
      const cPerp = role === ROLE_MUSCLE ? 0.42 : 0.24;
      forceX[i] -= cxA * vPar * cPar - syA * vPerp * cPerp;
      forceY[i] -= syA * vPar * cPar + cxA * vPerp * cPerp;

      // Subtle buoyancy per role (Calcifiers sink, Photos slightly buoyant, Anoxics sink toward vents)
      const buoy = role === ROLE_CALC ? 0.09 : role === ROLE_ANOXIC ? 0.05 : role === ROLE_PHOTO ? -0.025 : 0.008;
      forceY[i] += buoy;
    }

    // 4. Integrate kinematics, solid coral rock collisions, GRN differentiation, metabolism, division & death!
    for (let i = 0; i < MAX_CELLS; i++) {
      if (aliveAtStart[i] === 0 || (buf.meta[i * 4] & 1) === 0) continue;
      let vx = (buf.posVel[i * 4 + 2] + forceX[i]) * 0.94;
      let vy = (buf.posVel[i * 4 + 3] + forceY[i]) * 0.94;
      const sp = Math.hypot(vx, vy);
      if (sp > 6.5) {
        vx = (vx / sp) * 6.5;
        vy = (vy / sp) * 6.5;
      }
      let nx = buf.posVel[i * 4 + 0] + vx;
      let ny = buf.posVel[i * 4 + 1] + vy;

      // World boundaries
      if (nx < 16) { nx = 16; vx = Math.abs(vx) * 0.5; }
      else if (nx > WORLD_W - 16) { nx = WORLD_W - 16; vx = -Math.abs(vx) * 0.5; }
      if (ny < 16) { ny = 16; vy = Math.abs(vy) * 0.5; }
      else if (ny > WORLD_H - 18) { ny = WORLD_H - 18; vy = -Math.abs(vy) * 0.4; }

      // Solid calcified coral rock collision!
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

      let ang = buf.state[i * 4 + 1] + torqueSum[i];
      if (ang > Math.PI) ang -= Math.PI * 2;
      if (ang < -Math.PI) ang += Math.PI * 2;
      buf.state[i * 4 + 1] = ang;
      buf.state[i * 4 + 2] = (buf.state[i * 4 + 2] + phaseDelta[i]) % (Math.PI * 2);
      buf.state[i * 4 + 3] += 1; // age

      // Local GRN differentiation every 16 ticks (depends strictly on local context: bonds, O2, light!)
      const gx = Math.max(0, Math.min(GW - 1, Math.floor(nx / CELL_WORLD_SCALE)));
      const gy = Math.max(0, Math.min(GH - 1, Math.floor(ny / CELL_WORLD_SCALE)));
      const gIdx = gy * GW + gx;
      const light = buf.gridEnv[gIdx * 4 + 0];
      const o2 = buf.gridEnv[gIdx * 4 + 1];
      const bc = buf.meta[i * 4 + 2];
      const g = decodeGenome(buf.genome[i * 4], buf.genome[i * 4 + 1], buf.genome[i * 4 + 2], buf.genome[i * 4 + 3]);

      let m0 = buf.meta[i * 4 + 0];
      let role = (m0 >>> 1) & 7;
      if (((tk + i) & 15) === 0) {
        if (o2 < 0.34) role = g.anoxicRole;
        else if (bc >= 2) role = g.interiorRole;
        else if (bc === 1) role = g.tipRole;
        else role = g.baseRole;
        m0 = ((m0 & ~(7 << 1)) | ((role & 7) << 1)) >>> 0;
        buf.meta[i * 4 + 0] = m0;
      }

      // Secrete local morphogen A
      if (g.morphSecretion > 0.25) {
        buf.gridEnv[gIdx * 4 + 2] = Math.min(1.0, buf.gridEnv[gIdx * 4 + 2] + g.morphSecretion * 0.04);
      }

      // Metabolism with OBLIGATE O2 / ANOXIC INCOMPATIBILITY!
      let energy = buf.state[i * 4 + 0] + energyDelta[i] - damageTaken[i];
      if (role === ROLE_PHOTO) {
        const gain = light * 3.4;
        energy += gain;
        buf.gridEnv[gIdx * 4 + 1] = Math.min(1.0, buf.gridEnv[gIdx * 4 + 1] + light * 0.025); // emits O2!
      } else if (role === ROLE_ANOXIC) {
        // High-yield anoxic catalysis: converts organics -> nutrient + ATP, POISONED by high O2!
        const anoxicEff = Math.max(0, 1 - o2 * 1.45);
        if (anoxicEff > 0.08 && buf.gridMatter[gIdx * 4 + 1] > 0) {
          // Exact conserved integer stoichiometry: 1 organics -> 1 nutrient!
          if ((hash3(seed, tk, i) & 7) === 0) {
            buf.gridMatter[gIdx * 4 + 1]--;
            buf.gridMatter[gIdx * 4 + 0]++;
            energy += 14.5 * anoxicEff;
          }
        }
        // Oxidative stress penalty if exposed to sunlit oxygenated water!
        if (o2 > 0.62) energy -= (o2 - 0.62) * 2.6;
      } else if (role === ROLE_PHAGO) {
        // Can also scavenge local organics weakly
        if (buf.gridMatter[gIdx * 4 + 1] > 0 && (hash3(seed, tk, i + 91) & 15) === 0) {
          energy += 5.5;
        }
      }

      // Basal upkeep + muscle activity cost + senescence
      const age = buf.state[i * 4 + 3];
      const wear = age > 900 ? (age - 900) * 0.0022 : 0;
      const maint = 0.42 + (role === ROLE_MUSCLE ? g.muscleAmp * 0.34 : 0) + (role === ROLE_PHAGO ? 0.22 : 0) + wear;
      energy = Math.min(255, energy - maint);
      buf.state[i * 4 + 0] = energy;

      // Death (exact conserved integer matter return!)
      if (energy <= 0) {
        killCell(i);
        continue;
      }

      // Conserved Cell Division: requires energy >= divEnergy, an empty slot, AND 1 integer unit from local nutrient/organics!
      if (energy >= g.divEnergy && freeTop > 0) {
        // Check local cell or immediate neighbors for 1 conserved nutrient (or organics for anoxic/phago!)
        let srcIdx = -1;
        let srcPool = 0; // 0=nutrient, 1=organics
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
          buf.gridMatter[srcIdx * 4 + srcPool]--; // EXACT CONSERVED INTEGER DEBIT (-1 grid -> +1 alive cell!)
          const rDiv = hash3(seed, tk, i * 131 + births);
          const sign = g.symmetryMirror && (bc & 1) === 1 ? -1 : 1;
          const cleaveRad = ((g.cleaveAngleDeg * Math.PI) / 180) * sign;
          const childAng = ang + cleaveRad;
          const cx = Math.max(18, Math.min(WORLD_W - 18, nx + Math.cos(childAng) * 14));
          const cy = Math.max(18, Math.min(WORLD_H - 22, ny + Math.sin(childAng) * 14));

          // Check solid coral collision for daughter placement
          const dgx = Math.max(0, Math.min(GW - 1, Math.floor(cx / CELL_WORLD_SCALE)));
          const dgy = Math.max(0, Math.min(GH - 1, Math.floor(cy / CELL_WORLD_SCALE)));
          if (buf.gridMatter[(dgy * GW + dgx) * 4 + 2] >= CORAL_SOLID_THRESHOLD) {
            // Abort cleanly and refund integer matter!
            buf.gridMatter[srcIdx * 4 + srcPool]++;
            freeStack[freeTop++] = child;
            continue;
          }

          const halfE = (energy - 14) * 0.5;
          buf.state[i * 4 + 0] = halfE;
          const [cg0, cg1] = mutateGenome(buf.genome[i * 4], buf.genome[i * 4 + 1], rDiv);
          const cg = decodeGenome(cg0, cg1, 0, 0);
          const nextGen = Math.min(65535, ((m0 >>> 16) & 0xffff) + 1);
          if (nextGen > maxGeneration) maxGeneration = nextGen;

          buf.posVel[child * 4 + 0] = cx;
          buf.posVel[child * 4 + 1] = cy;
          buf.posVel[child * 4 + 2] = vx;
          buf.posVel[child * 4 + 3] = vy;
          buf.state[child * 4 + 0] = halfE;
          buf.state[child * 4 + 1] = childAng;
          buf.state[child * 4 + 2] = (buf.state[i * 4 + 2] + g.phaseLag) % (Math.PI * 2);
          buf.state[child * 4 + 3] = 0;
          buf.meta[child * 4 + 0] = (1 | ((cg.tipRole & 7) << 1) | ((cg.kinKey & 255) << 8) | (nextGen << 16)) >>> 0;
          buf.meta[child * 4 + 1] = buf.meta[i * 4 + 1];
          buf.meta[child * 4 + 2] = 0;
          buf.meta[child * 4 + 3] = 0;
          buf.genome[child * 4 + 0] = cg0;
          buf.genome[child * 4 + 1] = cg1;
          buf.genome[child * 4 + 2] = hashU32(cg0 ^ 0x51a7c3);
          buf.genome[child * 4 + 3] = hashU32(cg1 ^ 0x9b42e1);
          for (let b = 0; b < MAX_BONDS; b++) buf.bondPartner[child * MAX_BONDS + b] = -1;

          // Form physical adhesion bond with mother!
          const rollAdh = ((rDiv >>> 16) & 255) / 255;
          if (bc < g.maxBonds && rollAdh < g.adhesionProb) {
            addBondSymmetric(i, child, 15.5, cleaveRad, g.phaseLag);
          }
          births++;
        }
      }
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
      roleCounts: [...m.roleCounts] as [number, number, number, number, number, number],
    });
    if (history.length > 200) history.shift();
  }

  function metrics(): GenesisMetrics {
    const counts = computeTotalMatter(buf);
    const roleCounts: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    let totalBonds = 0;
    const seen = new Uint8Array(MAX_CELLS);
    let clusterCount = 0,
      maxClusterSize = 0,
      multiCells = 0;
    const q: number[] = [];

    for (let i = 0; i < MAX_CELLS; i++) {
      if ((buf.meta[i * 4] & 1) === 0) continue;
      const r = (buf.meta[i * 4] >>> 1) & 7;
      if (r < 6) roleCounts[r]++;
      totalBonds += buf.meta[i * 4 + 2];
      if (!seen[i]) {
        clusterCount++;
        seen[i] = 1;
        q.length = 0;
        q.push(i);
        let head = 0;
        while (head < q.length) {
          const u = q[head++];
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
        if (sz >= 3) multiCells += sz;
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

    return {
      tick: buf.tick,
      aliveCells: counts.alive,
      freeSlots: freeTop,
      clusterCount,
      maxClusterSize,
      meanClusterSize: clusterCount > 0 ? counts.alive / clusterCount : 0,
      multiFrac: counts.alive > 0 ? multiCells / counts.alive : 0,
      totalBonds: Math.floor(totalBonds / 2),
      maxGeneration,
      nutrientTotal: counts.nutrient,
      organicsTotal: counts.organics,
      coralTotal: counts.coral,
      totalMatter: buf.totalMatter,
      matterResidual: counts.total - buf.totalMatter,
      meanO2: o2Sum / GSIZE,
      roleCounts,
      roleEntropy,
      births,
      deaths,
      bites,
      calcifications,
    };
  }

  function check() {
    const c = computeTotalMatter(buf);
    if (c.total !== buf.totalMatter) {
      throw new Error(`Genesis matter residual at t=${buf.tick}: ${c.total} !== ${buf.totalMatter}`);
    }
    return true;
  }

  // ==================== CONSERVED INTERACTIVE SANDBOX TOOLS ====================

  /** Conserved upwelling: lifts dissolved nutrient/organics & erodes up to 12 reef-edge coral units into a rich plume! */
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
        // Lift organics or edge coral conservatively into dstIdx nutrient!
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

  /** Local anoxic plume or O2 burst (energy/redox shift — zero matter created!). */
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

  /** Scalpel tool: physically sever all adhesion bonds crossing within radius of (wx, wy) — watch halves swim away or regenerate! */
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

  /** Mutate every cell in a selected multicellular cluster (live developmental gene splice!). */
  function mutateCluster(rootCell: number, mode: "muscle" | "radial" | "armor" | "hunter" | "anoxic"): boolean {
    const cl = inspectClusterAtCell(buf, rootCell);
    if (!cl) return false;
    const g = { ...cl.genome };
    if (mode === "muscle") {
      g.muscleAmp = Math.min(1, g.muscleAmp + 0.35);
      g.cleaveAngleDeg = 12;
      g.adhesionProb = 0.95;
      g.tipRole = ROLE_MUSCLE;
      g.interiorRole = ROLE_MUSCLE;
    } else if (mode === "radial") {
      g.cleaveAngleDeg = 108;
      g.maxBonds = 5;
      g.adhesionProb = 0.95;
      g.symmetryMirror = true;
      g.muscleAmp = 0.85;
      g.phaseLag = 0.25;
    } else if (mode === "armor") {
      g.baseRole = ROLE_CALC;
      g.interiorRole = ROLE_CALC;
      g.adhesionProb = 0.92;
      g.maxBonds = 5;
    } else if (mode === "hunter") {
      g.baseRole = ROLE_PHAGO;
      g.tipRole = ROLE_PHAGO;
      g.muscleAmp = 0.95;
      g.phaseLag = 0.9;
    } else if (mode === "anoxic") {
      g.anoxicRole = ROLE_ANOXIC;
      g.baseRole = ROLE_ANOXIC;
      g.interiorRole = ROLE_ANOXIC;
    }
    const enc = encodeGenome(g, cl.lineageId);
    for (const c of cl.cellIndices) {
      buf.genome[c * 4 + 0] = enc[0];
      buf.genome[c * 4 + 1] = enc[1];
      const m0 = buf.meta[c * 4];
      buf.meta[c * 4] = ((m0 & ~(7 << 1)) | ((g.baseRole & 7) << 1)) >>> 0;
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
    mutateCluster,
    pickCellAt,
    setMutationScale(s: number) { mutationScale = s; },
    setLightOverride(l: number) { lightOverride = l; },
    get preset() { return preset; },
    get seed() { return seed; },
  };
}
