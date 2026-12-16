import {
  DAY,
  H,
  L,
  N,
  W,
  X,
  Y,
  Z,
  clip,
  currents,
  key,
  sky,
  water,
} from "../tidepool/water.ts";
import {
  R_CHEM_SQ,
  K_CHEM,
  K_LIGHT,
  NOISE_SIGMA,
  POLICY_LEN,
  computeShaftNormalization,
  evalShaftMultiplier,
  makeFounderPolicy,
} from "../plume/model.ts";
import {
  EXERGONIC_PAIRS,
  CHEM_POTENTIAL,
  C_ENZYME_UPKEEP,
  C_VENOM_UPKEEP,
} from "../accelerator/model.ts";
import { chemicalDose } from "../armsrace/model.ts";
import { computeNewmanModularity } from "../gaia/model.ts";
import {
  ALL_ROLES,
  ALL_SYMS,
  MAX_PLAN_MODULES,
  buildDevPlanGeometry,
  cloneBodyPlan,
  makeFounderBodyPlan,
  mutateBodyPlan,
  type BodyModule,
  type DevPlanGeometry,
  type ModuleRole,
} from "./devplan.ts";

export type BioscapePreset =
  | "redox_reef"
  | "giant_colonies"
  | "venom_queen"
  | "catalytic_soup"
  | "island_divergence";

export type ApertureMode = "sealed" | "narrow" | "wide";
export type ClimatePulse = "normal" | "volcanic" | "bloom";
export type MutationRegime = "stasis" | "normal" | "hyper";

export const MIN_MASS = 1;
export const MAX_MASS = 128;
export const FLOOR_Y = 58;
export const BASAL_REFUGE = 12;
export const TISSUE_BUILD_COST = 16;
export const CATABOLISM_RETURN = 7;
export const DIV_ENERGY_COST = 10;
export const HANDLING_COOLDOWN = 4;
export const DIGESTION_PERIOD = 2;
export const Q_LIGHT = 115;

const BED_COLS = X * Z;
const MAX_SITES = 48;
const MAX_GUT_PER_BODY = 256;
const GUT_MASK = MAX_GUT_PER_BODY - 1;
const MAX_EMITTERS = 8192;
const MAX_BODIES_BASIN = 420; // generous safety buffer; real carrying capacity governs pop (no low pop cap!)
const MAX_SNOW_BASIN = 4096;

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp, tanh, cbrt } = Math;
const margin = round(W * 0.065);
const originTick = 174;

export interface BioscapeBasinProfile {
  name: string;
  subtitle: string;
  biome: "sunlit" | "lagoon" | "deep";
  lightWeight: number;
  tempOffset: number;
  turbidity: number;
  mineralRate: number;
  surfaceO2: number;
  bedO2Sink: number;
}

export const BIOSCAPE_PROFILES: readonly [
  BioscapeBasinProfile,
  BioscapeBasinProfile,
  BioscapeBasinProfile,
] = [
  {
    name: "Sunlit Reef",
    subtitle: "Oxic turquoise shallows · 46% light",
    biome: "sunlit",
    lightWeight: 46,
    tempOffset: -24,
    turbidity: 0.88,
    mineralRate: 3,
    surfaceO2: 74,
    bedO2Sink: 1.2,
  },
  {
    name: "Warm Lagoon",
    subtitle: "Mixed redox kelp canyon · 34% light",
    biome: "lagoon",
    lightWeight: 34,
    tempOffset: +42,
    turbidity: 1.14,
    mineralRate: 4,
    surfaceO2: 64,
    bedO2Sink: 1.6,
  },
  {
    name: "Deep Basin",
    subtitle: "Anoxic twilight vents · 20% light",
    biome: "deep",
    lightWeight: 20,
    tempOffset: -12,
    turbidity: 1.42,
    mineralRate: 6,
    surfaceO2: 26,
    bedO2Sink: 2.4,
  },
];

export const PRESET_META: Record<
  BioscapePreset,
  {
    label: string;
    short: string;
    blurb: string;
    defaultAperture: ApertureMode;
    defaultMutation: MutationRegime;
  }
> = {
  redox_reef: {
    label: "Living Reef 2.0 · Redox & Canyons",
    short: "Open Morphospace + O₂ Split",
    blurb:
      "Variable-length radial/bilateral/branching developmental trees, obligate O₂ vs anoxic catalysis (breaking generalists), calcifying dead-armored reef canyons, and open metabolic carrying capacity.",
    defaultAperture: "narrow",
    defaultMutation: "normal",
  },
  giant_colonies: {
    label: "Giant Colony Wars",
    short: "R28 Gape & Stolons",
    blurb:
      "Broad size & colonial stickiness seed engulf-vs-nip warfare between apex pincers and stolon-linked multicellular chains across growing reef canyons.",
    defaultAperture: "narrow",
    defaultMutation: "normal",
  },
  venom_queen: {
    label: "Venom Red Queen",
    short: "R32 Lock-and-Key",
    blurb:
      "Hyper-mutation drives rapid 8-bit toxin/detox escalation, barbed venom trees, and shifting chemical tribes across all 3 redox basins.",
    defaultAperture: "wide",
    defaultMutation: "hyper",
  },
  catalytic_soup: {
    label: "Anoxic Vent Bloom",
    short: "R31 Redox Chemistry",
    blurb:
      "Organic-rich C0..C3 vent chemistry fuels booming anoxic chemo-alchemists below and oxic reef-builders above.",
    defaultAperture: "narrow",
    defaultMutation: "normal",
  },
  island_divergence: {
    label: "Sealed Islands → Invasion",
    short: "R39 Allopatric Split",
    blurb:
      "Migration gates start SEALED so Sunlit Reef, Warm Lagoon, and Deep Basin evolve completely separate body plans & reef canyons — open the gates to unleash an invasion!",
    defaultAperture: "sealed",
    defaultMutation: "normal",
  },
};

export interface BioscapeGenome {
  plan: BodyModule[]; // Variable-length 1..9 developmental tree (radial/bilateral/branching!)
  duty: number; // 1..8
  divMass: number; // 4..64 (even)
  whiskerLen: number; // 0..5
  eyeSize: number; // 0..5
  stickProb: number; // 0..15 (R28 stolon attachment)
  maxChain: number; // 3..10 (R28 max stolon component size)
  w: number[]; // 14 sensory-motor policy weights
  rxPath: number; // 0..5 exergonic catalysis pathway
  rxRate: number; // 0..3 catalysis rate
  toxinKey: number; // 0..255
  detoxKey: number; // 0..255
  toxinLoad: number; // 0..7
  detoxLoad: number; // 0..7
}

export interface StolonLink {
  aId: number;
  bId: number;
  stretchTicks: number;
  lastFlux: number;
}

export type BioscapeEventKind =
  | "engulf"
  | "venom"
  | "catalysis"
  | "migrate"
  | "colony"
  | "calcify"
  | "eddy";

export interface BioscapeEvent {
  tick: number;
  basin: number;
  kind: BioscapeEventKind;
  x: number;
  y: number;
  z: number;
  x2?: number;
  y2?: number;
  z2?: number;
  hue?: number;
  radius?: number;
}

export interface BioscapeBodyView {
  id: number;
  basin: number;
  slot: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  vyaw: number;
  vpitch: number;
  mass: number;
  divMass: number;
  energy: number;
  maxEnergy: number;
  gutLen: number;
  gutCap: number;
  tp: number;
  generation: number;
  born: number;
  founderId: number;
  cohortTag: number;
  cycleTick: number;
  stroking: boolean;
  lastPhotons: number;
  lastMeal: number;
  lastEngulf: number;
  lastReject: number;
  lastCatalysis: number;
  meals: number;
  offspring: number;
  compSize: number;
  toxinLoad: number;
  detoxLoad: number;
  activeTox: number;
  activeDet: number;
  toxinKey: number;
  detoxKey: number;
  rxPath: number;
  rxRate: number;
  activeRx: number;
  stickProb: number;
  maxChain: number;
  whiskerLen: number;
  eyeSize: number;
  duty: number;
  localO2: number;
  plan: readonly BodyModule[];
  geom: DevPlanGeometry;
  migrated: boolean;
  birthBasin: number;
}

export interface BioscapeBodyDetail extends BioscapeBodyView {
  guildName: string;
  guildCategory: "phototroph" | "predator" | "reefbuilder" | "anoxic" | "colonial" | "mixotroph";
  enzymeLabel: string;
  partnerIds: number[];
}

export interface BioscapeCohortSample {
  mass: number;
  genome: BioscapeGenome;
}

export interface BioscapeCohortSnapshot {
  label: string;
  day: number;
  tick: number;
  meanMass: number;
  meanGen: number;
  samples: BioscapeCohortSample[];
}

export interface BioscapeHistoryPoint {
  day: number;
  pop: [number, number, number];
  totalPop: number;
  meanMass: number;
  colonyFrac: number;
  meanModules: number;
  reefTotal: number;
  anoxicShare: number;
  meanToxin: number;
  chemTotals: [number, number, number, number];
}

export interface BioscapeFoodWebEdge {
  from: number;
  to: number;
  kind: "engulf" | "nip" | "catalysis" | "venom";
  weight: number;
}

export interface BioscapeFoodWebNode {
  id: number;
  name: string;
  short: string;
  color: string;
  count: number;
  biomass: number;
}

export interface BioscapeSplicePatch {
  divMassDelta?: number;
  stickProbDelta?: number;
  toxinLoadDelta?: number;
  detoxLoadDelta?: number;
  rxRateDelta?: number;
  rxPathNext?: boolean;
  flipToxinBit?: number;
  flipDetoxBit?: number;
  addModuleRole?: ModuleRole;
  cycleSymmetry?: boolean;
  boostRole?: ModuleRole;
}

export interface EraDuelResult {
  labelA: string;
  labelB: string;
  shareA: number;
  shareSwap1: number;
  shareSwap2: number;
  massA: number;
  massB: number;
  timeline: Array<{ day: number; shareA: number; popA: number; popB: number }>;
  finalFrame: Array<{ x: number; y: number; r: number; cohort: 1 | -1; jaw: number }>;
}

export function bodyRadius(mass: number): number {
  return round(42 * cbrt(max(1, mass)));
}

export function maxEnergyOf(mass: number): number {
  return 26 + mass * 12;
}

export function gutCapOfRaw(mass: number, gutWeight: number): number {
  if (mass < MIN_MASS) return 0;
  return min(MAX_GUT_PER_BODY, 2 + floor((mass * gutWeight) / 8));
}

export function reefTopYOfMass(reefColMass: number): number {
  return FLOOR_Y + min(round(H * 0.52), reefColMass * 32);
}

export function anoxicEfficiency(o2: number): number {
  const ratio = max(0, o2) / 26;
  return 1 / (1 + ratio * ratio);
}

export function classifyGuild(geom: DevPlanGeometry, compSize: number, rxRate: number, mass: number): {
  index: number;
  name: string;
  short: string;
  category: BioscapeBodyDetail["guildCategory"];
  color: string;
} {
  if (geom.jawShare >= 0.25 && mass >= 12) {
    return { index: 0, name: `Apex ${geom.symmetryFamily}`, short: "Predator", category: "predator", color: "#ff6b6b" };
  }
  if (geom.armorShare >= 0.30) {
    return { index: 1, name: `Reef-Building ${geom.symmetryFamily}`, short: "Reef-Builder", category: "reefbuilder", color: "#9cc5cf" };
  }
  if (compSize >= 2) {
    return { index: 2, name: `Colonial ${geom.symmetryFamily}`, short: "Colony", category: "colonial", color: "#5cf2c7" };
  }
  if (geom.catalystShare >= 0.25 || (rxRate >= 2 && geom.photoShare < 0.2)) {
    return { index: 3, name: `Anoxic ${geom.symmetryFamily}`, short: "Anoxic", category: "anoxic", color: "#c084fc" };
  }
  if (geom.photoShare >= 0.30) {
    return { index: 4, name: `Oxic ${geom.symmetryFamily}`, short: "Phototroph", category: "phototroph", color: "#3ee88a" };
  }
  return { index: 5, name: `Plume ${geom.symmetryFamily}`, short: "Mixotroph", category: "mixotroph", color: "#58c4ff" };
}

export const MACRO_GUILDS: ReadonlyArray<{ index: number; name: string; short: string; color: string }> = [
  { index: 0, name: "Apex Predator", short: "Predator", color: "#ff6b6b" },
  { index: 1, name: "Reef-Builder", short: "Reef-Builder", color: "#9cc5cf" },
  { index: 2, name: "Stolon Colony", short: "Colony", color: "#5cf2c7" },
  { index: 3, name: "Anoxic Catalyst", short: "Anoxic", color: "#c084fc" },
  { index: 4, name: "Oxic Phototroph", short: "Phototroph", color: "#3ee88a" },
  { index: 5, name: "Plume Mixotroph", short: "Mixotroph", color: "#58c4ff" },
];

export function enzymeLabelOf(rxPath: number, rxRate: number): string {
  if (rxRate <= 0) return "Inactive (rate 0)";
  const pair = EXERGONIC_PAIRS[rxPath % EXERGONIC_PAIRS.length];
  return `C${pair[0]} → C${pair[1]} (rate ${rxRate})`;
}

function cellOf(x: number, y: number, z: number): number {
  return clip(x >> 9, 0, X - 1) + X * (clip(z >> 9, 0, Z - 1) + Z * clip(y >> 9, 0, Y - 1));
}

function colOf(x: number, z: number): number {
  return clip(x >> 9, 0, X - 1) + X * clip(z >> 9, 0, Z - 1);
}

function wrapAngle(a: number): number {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  return a;
}

function receptorNoise(seed: number, tick: number, salt: number, sigma: number): number {
  const r = key(seed ^ 0x9e3779b9, tick, salt);
  const u1 = (r & 255) / 255 - 0.5;
  const u2 = ((r >>> 8) & 255) / 255 - 0.5;
  const u3 = ((r >>> 16) & 255) / 255 - 0.5;
  return (u1 + u2 + u3) * 2.0 * sigma;
}

function apportionNoAlloc(
  total: number,
  weights: Int32Array,
  n: number,
  out: Int32Array,
  rem: Float64Array,
  tieOffset: number,
) {
  let wSum = 0;
  for (let i = 0; i < n; i++) wSum += weights[i];
  if (total <= 0 || wSum <= 0) {
    for (let i = 0; i < n; i++) out[i] = 0;
    return;
  }
  let used = 0;
  for (let i = 0; i < n; i++) {
    const exact = (total * weights[i]) / wSum;
    const fl = floor(exact);
    out[i] = fl;
    rem[i] = exact - fl;
    used += fl;
  }
  let left = total - used;
  while (left > 0) {
    let best = 0,
      bestRem = -1;
    for (let k = 0; k < n; k++) {
      const i = (k + tieOffset) % n;
      if (rem[i] > bestRem) {
        bestRem = rem[i];
        best = i;
      }
    }
    out[best]++;
    rem[best] = -1;
    left--;
  }
}

function fineGuildOf(mass: number, rxPath: number, rxRate: number, toxinKey: number): number {
  const mBin = mass <= 4 ? 0 : mass <= 10 ? 1 : mass <= 22 ? 2 : 3;
  const chemClass = rxRate === 0 ? 0 : 1 + (rxPath % 6);
  const kBin = (toxinKey >>> 6) & 3;
  return (mBin * 7 + chemClass) * 4 + kBin;
}

function cloneGenome(g: BioscapeGenome): BioscapeGenome {
  return { ...g, plan: cloneBodyPlan(g.plan), w: [...g.w] };
}

function makeBasinStorage(
  profile: BioscapeBasinProfile,
  idx: number,
  maxBodies: number,
  maxSnow: number,
) {
  const CAP2 = maxBodies * 2;
  return {
    idx,
    profile,
    field: water(),
    chem: new Int32Array(4 * N),
    chemNext: new Int32Array(4 * N),
    o2: new Float32Array(N),
    o2Next: new Float32Array(N),
    lastProdGuild: new Int16Array(4 * N).fill(-1),
    bedSediment: new Int32Array(BED_COLS),
    /** Conserved physical calcified limestone reef rock deposited by dead armored organisms! */
    reefMass: new Int32Array(BED_COLS),
    siteId: new Int32Array(MAX_SITES),
    siteCol: new Int32Array(MAX_SITES),
    siteX: new Int32Array(MAX_SITES),
    siteY: new Int32Array(MAX_SITES),
    siteZ: new Int32Array(MAX_SITES),
    siteHeight: new Int32Array(MAX_SITES),
    siteCap: new Int32Array(MAX_SITES),
    siteMass: new Int32Array(MAX_SITES),
    siteEnergy: new Float64Array(MAX_SITES),
    siteCount: 0,
    mId: new Int32Array(maxSnow),
    mSrc: new Uint8Array(maxSnow),
    mBorn: new Int32Array(maxSnow),
    mSettled: new Int32Array(maxSnow),
    mX: new Int32Array(maxSnow),
    mY: new Int32Array(maxSnow),
    mZ: new Int32Array(maxSnow),
    mE: new Int32Array(maxSnow),
    mRef: new Int32Array(maxSnow),
    mTp: new Float64Array(maxSnow),
    snowCount: 0,
    bodyCount: 0,
    maxBodies,
    maxSnow,
    bId: new Int32Array(CAP2),
    bParent: new Int32Array(CAP2),
    bFounder: new Int32Array(CAP2),
    bGen: new Int32Array(CAP2),
    bBorn: new Int32Array(CAP2),
    bMass: new Int32Array(CAP2),
    bCohort: new Int8Array(CAP2),
    bBirthBasin: new Int8Array(CAP2),
    bMigrated: new Uint8Array(CAP2),
    bX: new Int32Array(CAP2),
    bY: new Int32Array(CAP2),
    bZ: new Int32Array(CAP2),
    bVx: new Float64Array(CAP2),
    bVy: new Float64Array(CAP2),
    bVz: new Float64Array(CAP2),
    bYaw: new Float64Array(CAP2),
    bPitch: new Float64Array(CAP2),
    bVyaw: new Float64Array(CAP2),
    bVpitch: new Float64Array(CAP2),
    bE: new Float64Array(CAP2),
    bTp: new Float64Array(CAP2),
    bCool: new Int32Array(CAP2),
    bDig: new Int32Array(CAP2),
    bCyc: new Int32Array(CAP2),
    bActTox: new Uint8Array(CAP2),
    bActDet: new Uint8Array(CAP2),
    bActRx: new Uint8Array(CAP2),
    bLastPh: new Int32Array(CAP2),
    bLastMeal: new Int32Array(CAP2).fill(-100),
    bLastEngulf: new Int32Array(CAP2).fill(-100),
    bLastRej: new Int32Array(CAP2).fill(-100),
    bLastCat: new Int32Array(CAP2).fill(-100),
    bLastDiv: new Int32Array(CAP2).fill(-100),
    bMeals: new Int32Array(CAP2),
    bOff: new Int32Array(CAP2),
    bCompSize: new Int32Array(CAP2).fill(1),
    // Variable-length developmental body plans & cached mass-normalized geometries!
    bPlan: new Array<BodyModule[]>(CAP2),
    bGeom: new Array<DevPlanGeometry>(CAP2),
    gDuty: new Uint8Array(CAP2),
    gDivM: new Uint8Array(CAP2),
    gWhisk: new Uint8Array(CAP2),
    gEye: new Uint8Array(CAP2),
    gStick: new Uint8Array(CAP2),
    gMaxChain: new Uint8Array(CAP2),
    gW: new Int8Array(CAP2 * POLICY_LEN),
    gRxPath: new Uint8Array(CAP2),
    gRxRate: new Uint8Array(CAP2),
    gToxKey: new Uint8Array(CAP2),
    gDetKey: new Uint8Array(CAP2),
    gToxLoad: new Uint8Array(CAP2),
    gDetLoad: new Uint8Array(CAP2),
    gutHead: new Int32Array(CAP2),
    gutLen: new Int32Array(CAP2),
    gutE: new Int32Array(CAP2 * MAX_GUT_PER_BODY),
    gutRef: new Int32Array(CAP2 * MAX_GUT_PER_BODY),
    gutOrig: new Uint8Array(CAP2 * MAX_GUT_PER_BODY),
    gutTp: new Float64Array(CAP2 * MAX_GUT_PER_BODY),
    migDir: new Int8Array(maxBodies),
    links: [] as StolonLink[],
    slotById: new Map<number, number>(),
    adjById: new Map<number, number[]>(),
    compRootById: new Map<number, number>(),
    eddies: [] as Array<{ x: number; y: number; z: number; strength: number; ttl: number }>,
  };
}

export type BioscapeBasin = ReturnType<typeof makeBasinStorage>;

export interface BioscapeOptions {
  preset?: BioscapePreset;
  singleBasin?: boolean;
  noMutation?: boolean;
  customFounders?: Array<{
    slotIdx: number;
    cohortTag: number;
    mass: number;
    genome: BioscapeGenome;
  }>;
}

export function bioscape(seed: number, options: BioscapeOptions = {}) {
  const preset: BioscapePreset = options.preset ?? "redox_reef";
  const pMeta = PRESET_META[preset];
  const isSingleBasin = Boolean(options.singleBasin);
  const numBasins = isSingleBasin ? 1 : 3;
  const maxBodiesBasin = isSingleBasin ? 480 : MAX_BODIES_BASIN;

  let apertureMode: ApertureMode = isSingleBasin ? "sealed" : pMeta.defaultAperture;
  let climatePulse: ClimatePulse = "normal";
  let mutationRegime: MutationRegime = options.noMutation ? "stasis" : pMeta.defaultMutation;

  const profiles: BioscapeBasinProfile[] = isSingleBasin
    ? [
        {
          ...BIOSCAPE_PROFILES[1],
          name: "Arena Reef",
          lightWeight: 100,
          tempOffset: 0,
          turbidity: 1.05,
          mineralRate: 4,
          surfaceO2: 64,
          bedO2Sink: 0.55,
        },
      ]
    : [...BIOSCAPE_PROFILES];
  const basins: BioscapeBasin[] = profiles.map((p, i) =>
    makeBasinStorage(p, i, maxBodiesBasin, MAX_SNOW_BASIN),
  );

  // Shared scratch buffers
  const cellMoteHead = new Int32Array(N),
    moteNext = new Int32Array(MAX_SNOW_BASIN);
  const cellBodyHead = new Int32Array(N),
    bodyNext = new Int32Array(maxBodiesBasin);
  const cellBodyAscHead = new Int32Array(N),
    bodyAscNext = new Int32Array(maxBodiesBasin);
  const cellSiteAscHead = new Int32Array(N),
    siteAscNext = new Int32Array(MAX_SITES);
  const emHead = new Int32Array(N),
    emNext = new Int32Array(MAX_EMITTERS);
  const emX = new Float32Array(MAX_EMITTERS),
    emY = new Float32Array(MAX_EMITTERS),
    emZ = new Float32Array(MAX_EMITTERS),
    emQ = new Float32Array(MAX_EMITTERS);
  let emCount = 0;

  const nsValid = new Uint8Array(maxBodiesBasin);
  const nsX = new Int32Array(maxBodiesBasin),
    nsY = new Int32Array(maxBodiesBasin),
    nsZ = new Int32Array(maxBodiesBasin);
  const nsVx = new Float64Array(maxBodiesBasin),
    nsVy = new Float64Array(maxBodiesBasin),
    nsVz = new Float64Array(maxBodiesBasin);
  const nsYaw = new Float64Array(maxBodiesBasin),
    nsPitch = new Float64Array(maxBodiesBasin),
    nsVyaw = new Float64Array(maxBodiesBasin),
    nsVpitch = new Float64Array(maxBodiesBasin);
  const nsBurn = new Float64Array(maxBodiesBasin);
  const nsMigrateDir = new Int8Array(maxBodiesBasin);

  const scDst = new Int32Array(8),
    scWts = new Int32Array(8),
    scOut = new Int32Array(8);
  const scRem8 = new Float64Array(8);
  const basinWts = new Int32Array(3),
    basinPh = new Int32Array(3),
    basinRem = new Float64Array(3);
  const colWts = new Int32Array(BED_COLS),
    colPh = new Int32Array(BED_COLS),
    colRem = new Float64Array(BED_COLS);
  const phWts = new Int32Array(maxBodiesBasin * 2 + MAX_SITES + 4);
  const phShares = new Int32Array(maxBodiesBasin * 2 + MAX_SITES + 4);
  const phRem = new Float64Array(maxBodiesBasin * 2 + MAX_SITES + 4);
  const cellBsIdx = new Int32Array(maxBodiesBasin),
    cellSsIdx = new Int32Array(MAX_SITES);
  const reqKind = new Uint8Array(maxBodiesBasin + MAX_SITES),
    reqIdx = new Int32Array(maxBodiesBasin + MAX_SITES);

  let t = 0;
  let serial = 0;
  let births = 0;
  let deaths = 0;
  let maxGeneration = 0;
  let totalMigrations = 0;
  let totalReactions = 0;
  let totalEngulfs = 0;
  let totalNips = 0;
  let totalRejects = 0;
  let totalColonyBirths = 0;
  let totalCalcified = 0;
  let lastMatterResidual = 0;

  const realEdgeCounts = new Map<number, number>();
  const macroEdges = new Map<string, BioscapeFoodWebEdge>();
  const recentEvents: BioscapeEvent[] = [];
  const history: BioscapeHistoryPoint[] = [];

  function pushEvent(ev: BioscapeEvent) {
    recentEvents.push(ev);
    if (recentEvents.length > 96) recentEvents.splice(0, recentEvents.length - 96);
  }

  function recordMacroEdge(from: number, to: number, kind: BioscapeFoodWebEdge["kind"]) {
    const k = `${from}:${to}:${kind}`;
    const existing = macroEdges.get(k);
    if (existing) existing.weight++;
    else macroEdges.set(k, { from, to, kind, weight: 1 });
  }

  function recordFineInteraction(gA: number, gB: number) {
    const u = min(gA, gB),
      v = max(gA, gB);
    const enc = u * 112 + v;
    realEdgeCounts.set(enc, (realEdgeCounts.get(enc) ?? 0) + 1);
  }

  function cacheGeom(bs: BioscapeBasin, idx: number) {
    bs.bGeom[idx] = buildDevPlanGeometry(bs.bPlan[idx], bs.bMass[idx]);
  }

  function gutPush(bs: BioscapeBasin, idx: number, e: number, ref: number, orig: number, tp: number) {
    const len = bs.gutLen[idx];
    if (len >= MAX_GUT_PER_BODY) throw new Error(`Gut ring overflow on body ${bs.bId[idx]}`);
    const slot = idx * MAX_GUT_PER_BODY + ((bs.gutHead[idx] + len) & GUT_MASK);
    bs.gutE[slot] = e;
    bs.gutRef[slot] = ref;
    bs.gutOrig[slot] = orig;
    bs.gutTp[slot] = tp;
    bs.gutLen[idx] = len + 1;
  }

  let popE = 0,
    popRef = 0,
    popOrig = 0,
    popTp = 0;
  function gutPop(bs: BioscapeBasin, idx: number) {
    const len = bs.gutLen[idx] - 1;
    bs.gutLen[idx] = len;
    const slot = idx * MAX_GUT_PER_BODY + ((bs.gutHead[idx] + len) & GUT_MASK);
    popE = bs.gutE[slot];
    popRef = bs.gutRef[slot];
    popOrig = bs.gutOrig[slot];
    popTp = bs.gutTp[slot];
  }
  function gutShift(bs: BioscapeBasin, idx: number) {
    const h = bs.gutHead[idx];
    const slot = idx * MAX_GUT_PER_BODY + h;
    popE = bs.gutE[slot];
    popRef = bs.gutRef[slot];
    popOrig = bs.gutOrig[slot];
    popTp = bs.gutTp[slot];
    bs.gutHead[idx] = (h + 1) & GUT_MASK;
    bs.gutLen[idx]--;
  }

  function emitSnow(
    bs: BioscapeBasin,
    src: number,
    x: number,
    y: number,
    z: number,
    e: number,
    ref: number,
    tp: number,
  ) {
    if (bs.snowCount >= bs.maxSnow) {
      bs.bedSediment[colOf(round(x), round(z))]++;
      return;
    }
    const idx = bs.snowCount++;
    bs.mId[idx] = ++serial;
    bs.mSrc[idx] = src;
    bs.mBorn[idx] = t;
    bs.mSettled[idx] = -1;
    bs.mX[idx] = clip(round(x), 0, W - 1);
    bs.mY[idx] = clip(round(y), 0, H - 1);
    bs.mZ[idx] = clip(round(z), 0, L - 1);
    bs.mE[idx] = e;
    bs.mRef[idx] = ref;
    bs.mTp[idx] = tp;
  }

  function expelExcessGut(bs: BioscapeBasin, idx: number) {
    const cap = gutCapOfRaw(bs.bMass[idx], bs.bGeom[idx].gutWeight);
    while (bs.gutLen[idx] > cap) {
      gutPop(bs, idx);
      emitSnow(bs, 0, bs.bX[idx], bs.bY[idx], bs.bZ[idx], max(1, round(popE * 0.5)), popRef, popTp);
    }
  }

  function copyBodySlot(srcB: BioscapeBasin, src: number, dstB: BioscapeBasin, dst: number) {
    if (srcB === dstB && src === dst) return;
    dstB.bId[dst] = srcB.bId[src];
    dstB.bParent[dst] = srcB.bParent[src];
    dstB.bFounder[dst] = srcB.bFounder[src];
    dstB.bGen[dst] = srcB.bGen[src];
    dstB.bBorn[dst] = srcB.bBorn[src];
    dstB.bMass[dst] = srcB.bMass[src];
    dstB.bCohort[dst] = srcB.bCohort[src];
    dstB.bBirthBasin[dst] = srcB.bBirthBasin[src];
    dstB.bMigrated[dst] = srcB.bMigrated[src];
    dstB.bX[dst] = srcB.bX[src];
    dstB.bY[dst] = srcB.bY[src];
    dstB.bZ[dst] = srcB.bZ[src];
    dstB.bVx[dst] = srcB.bVx[src];
    dstB.bVy[dst] = srcB.bVy[src];
    dstB.bVz[dst] = srcB.bVz[src];
    dstB.bYaw[dst] = srcB.bYaw[src];
    dstB.bPitch[dst] = srcB.bPitch[src];
    dstB.bVyaw[dst] = srcB.bVyaw[src];
    dstB.bVpitch[dst] = srcB.bVpitch[src];
    dstB.bE[dst] = srcB.bE[src];
    dstB.bTp[dst] = srcB.bTp[src];
    dstB.bCool[dst] = srcB.bCool[src];
    dstB.bDig[dst] = srcB.bDig[src];
    dstB.bCyc[dst] = srcB.bCyc[src];
    dstB.bActTox[dst] = srcB.bActTox[src];
    dstB.bActDet[dst] = srcB.bActDet[src];
    dstB.bActRx[dst] = srcB.bActRx[src];
    dstB.bLastPh[dst] = srcB.bLastPh[src];
    dstB.bLastMeal[dst] = srcB.bLastMeal[src];
    dstB.bLastEngulf[dst] = srcB.bLastEngulf[src];
    dstB.bLastRej[dst] = srcB.bLastRej[src];
    dstB.bLastCat[dst] = srcB.bLastCat[src];
    dstB.bLastDiv[dst] = srcB.bLastDiv[src];
    dstB.bMeals[dst] = srcB.bMeals[src];
    dstB.bOff[dst] = srcB.bOff[src];
    dstB.bCompSize[dst] = srcB.bCompSize[src];
    dstB.bPlan[dst] = srcB.bPlan[src];
    dstB.bGeom[dst] = srcB.bGeom[src];
    dstB.gDuty[dst] = srcB.gDuty[src];
    dstB.gDivM[dst] = srcB.gDivM[src];
    dstB.gWhisk[dst] = srcB.gWhisk[src];
    dstB.gEye[dst] = srcB.gEye[src];
    dstB.gStick[dst] = srcB.gStick[src];
    dstB.gMaxChain[dst] = srcB.gMaxChain[src];
    const sw = src * POLICY_LEN,
      dw = dst * POLICY_LEN;
    for (let k = 0; k < POLICY_LEN; k++) dstB.gW[dw + k] = srcB.gW[sw + k];
    dstB.gRxPath[dst] = srcB.gRxPath[src];
    dstB.gRxRate[dst] = srcB.gRxRate[src];
    dstB.gToxKey[dst] = srcB.gToxKey[src];
    dstB.gDetKey[dst] = srcB.gDetKey[src];
    dstB.gToxLoad[dst] = srcB.gToxLoad[src];
    dstB.gDetLoad[dst] = srcB.gDetLoad[src];
    const len = srcB.gutLen[src],
      sh = srcB.gutHead[src];
    dstB.gutHead[dst] = 0;
    dstB.gutLen[dst] = len;
    const sBase = src * MAX_GUT_PER_BODY,
      dBase = dst * MAX_GUT_PER_BODY;
    for (let k = 0; k < len; k++) {
      const sl = sBase + ((sh + k) & GUT_MASK);
      dstB.gutE[dBase + k] = srcB.gutE[sl];
      dstB.gutRef[dBase + k] = srcB.gutRef[sl];
      dstB.gutOrig[dBase + k] = srcB.gutOrig[sl];
      dstB.gutTp[dBase + k] = srcB.gutTp[sl];
    }
  }

  function rebuildColonies(bs: BioscapeBasin) {
    bs.slotById.clear();
    bs.adjById.clear();
    const uf = new Map<number, number>();
    for (let i = 0; i < bs.bodyCount; i++) {
      if (bs.bMass[i] >= MIN_MASS) {
        const id = bs.bId[i];
        bs.slotById.set(id, i);
        uf.set(id, id);
        bs.adjById.set(id, []);
        bs.bCompSize[i] = 1;
      }
    }
    let kept = 0;
    for (let i = 0; i < bs.links.length; i++) {
      const lk = bs.links[i];
      if (bs.slotById.has(lk.aId) && bs.slotById.has(lk.bId)) {
        bs.links[kept++] = lk;
        bs.adjById.get(lk.aId)!.push(lk.bId);
        bs.adjById.get(lk.bId)!.push(lk.aId);
      }
    }
    bs.links.length = kept;
    const find = (x: number): number => {
      let r = x;
      while (uf.get(r)! !== r) r = uf.get(r)!;
      let c = x;
      while (c !== r) {
        const nx = uf.get(c)!;
        uf.set(c, r);
        c = nx;
      }
      return r;
    };
    for (const lk of bs.links) {
      const ra = find(lk.aId),
        rb = find(lk.bId);
      if (ra !== rb) uf.set(ra, rb);
    }
    const counts = new Map<number, number>();
    bs.compRootById.clear();
    for (const id of bs.slotById.keys()) {
      const r = find(id);
      bs.compRootById.set(id, r);
      counts.set(r, (counts.get(r) ?? 0) + 1);
    }
    for (const [id, slot] of bs.slotById) {
      bs.bCompSize[slot] = counts.get(find(id)) ?? 1;
    }
  }

  function projectedColonyWidth(bs: BioscapeBasin, targetSlot: number, ux: number, uy: number, uz: number): number {
    const tid = bs.bId[targetSlot];
    const baseR = bodyRadius(bs.bMass[targetSlot]);
    const adj1 = bs.adjById.get(tid);
    if (!adj1 || adj1.length === 0) return 2 * baseR;
    const visited = new Set<number>([tid]);
    const slots: number[] = [targetSlot];
    for (const n1 of adj1) {
      if (!visited.has(n1)) {
        visited.add(n1);
        const s1 = bs.slotById.get(n1);
        if (s1 !== undefined && bs.bMass[s1] >= MIN_MASS) slots.push(s1);
        const adj2 = bs.adjById.get(n1);
        if (adj2) {
          for (const n2 of adj2) {
            if (!visited.has(n2)) {
              visited.add(n2);
              const s2 = bs.slotById.get(n2);
              if (s2 !== undefined && bs.bMass[s2] >= MIN_MASS) slots.push(s2);
            }
          }
        }
      }
    }
    const uLen = max(1e-5, hypot(ux, uy, uz));
    const nx = ux / uLen,
      ny = uy / uLen,
      nz = uz / uLen;
    let p1x = -nz,
      p1y = 0,
      p1z = nx;
    let p1Len = hypot(p1x, p1y, p1z);
    if (p1Len < 1e-4) {
      p1x = 1;
      p1y = 0;
      p1z = 0;
      p1Len = 1;
    }
    p1x /= p1Len;
    p1z /= p1Len;
    const p2x = ny * p1z - nz * p1y;
    const p2y = nz * p1x - nx * p1z;
    const p2z = nx * p1y - ny * p1x;
    const tx = bs.bX[targetSlot],
      ty = bs.bY[targetSlot],
      tz = bs.bZ[targetSlot];
    let min1 = -baseR,
      max1 = baseR,
      min2 = -baseR,
      max2 = baseR;
    for (let k = 1; k < slots.length; k++) {
      const s = slots[k];
      const dx = bs.bX[s] - tx,
        dy = bs.bY[s] - ty,
        dz = bs.bZ[s] - tz;
      if (hypot(dx, dy, dz) > 440) continue;
      const r = bodyRadius(bs.bMass[s]);
      const q1 = dx * p1x + dy * p1y + dz * p1z;
      const q2 = dx * p2x + dy * p2y + dz * p2z;
      if (q1 - r < min1) min1 = q1 - r;
      if (q1 + r > max1) max1 = q1 + r;
      if (q2 - r < min2) min2 = q2 - r;
      if (q2 + r > max2) max2 = q2 + r;
    }
    return max(2 * baseR, max1 - min1, max2 - min2);
  }

  function stepStolons(bs: BioscapeBasin) {
    if (bs.links.length === 0) return;
    let kept = 0;
    for (let i = 0; i < bs.links.length; i++) {
      const lk = bs.links[i];
      const sa = bs.slotById.get(lk.aId);
      const sb = bs.slotById.get(lk.bId);
      if (sa === undefined || sb === undefined || bs.bMass[sa] < MIN_MASS || bs.bMass[sb] < MIN_MASS) continue;
      const dx = bs.bX[sb] - bs.bX[sa],
        dy = bs.bY[sb] - bs.bY[sa],
        dz = bs.bZ[sb] - bs.bZ[sa];
      const dist = hypot(dx, dy, dz);
      const rest = (bodyRadius(bs.bMass[sa]) + bodyRadius(bs.bMass[sb])) * 1.15 + 24;
      if (dist > rest + 220) {
        lk.stretchTicks++;
        if (lk.stretchTicks > 12) continue;
      } else {
        lk.stretchTicks = max(0, lk.stretchTicks - 1);
      }
      if (dist > rest && dist > 1) {
        const pull = min(14, (dist - rest) * 0.055);
        const nx = dx / dist,
          ny = dy / dist,
          nz = dz / dist;
        const invA = 1 / max(1, bs.bMass[sa]),
          invB = 1 / max(1, bs.bMass[sb]);
        bs.bVx[sa] += nx * pull * invA * 3.5;
        bs.bVy[sa] += ny * pull * invA * 3.5;
        bs.bVz[sa] += nz * pull * invA * 3.5;
        bs.bVx[sb] -= nx * pull * invB * 3.5;
        bs.bVy[sb] -= ny * pull * invB * 3.5;
        bs.bVz[sb] -= nz * pull * invB * 3.5;
      }
      const fracA = bs.bE[sa] / maxEnergyOf(bs.bMass[sa]);
      const fracB = bs.bE[sb] / maxEnergyOf(bs.bMass[sb]);
      lk.lastFlux = 0;
      if (abs(fracA - fracB) > 0.14) {
        const donor = fracA > fracB ? sa : sb;
        const recv = donor === sa ? sb : sa;
        const send = min(2.0, max(0, bs.bE[donor] - 12));
        const room = max(0, maxEnergyOf(bs.bMass[recv]) - bs.bE[recv]);
        const xfer = min(send, room);
        if (xfer > 0.05) {
          bs.bE[donor] -= xfer;
          bs.bE[recv] += xfer * 0.94;
          lk.lastFlux = donor === sa ? xfer : -xfer;
        }
      }
      bs.links[kept++] = lk;
    }
    bs.links.length = kept;
  }

  function addEmitter(bs: BioscapeBasin, x: number, y: number, z: number, q: number) {
    if (q <= 0 || emCount >= MAX_EMITTERS) return;
    const ci = cellOf(round(x), round(y), round(z));
    const ex = clip(x + bs.field.u[ci] * 4, 0, W - 1);
    const ey = clip(y + bs.field.v[ci] * 2, 0, H - 1);
    const ez = clip(z + bs.field.w[ci] * 4, 0, L - 1);
    const eci = cellOf(round(ex), round(ey), round(ez));
    const idx = emCount++;
    emX[idx] = ex;
    emY[idx] = ey;
    emZ[idx] = ez;
    emQ[idx] = q;
    emNext[idx] = emHead[eci];
    emHead[eci] = idx;
  }

  function sampleChem(px: number, py: number, pz: number): number {
    const cx = clip(floor(px / 512), 0, X - 1),
      cy = clip(floor(py / 512), 0, Y - 1),
      cz = clip(floor(pz / 512), 0, Z - 1);
    const x0 = max(0, cx - 1),
      x1 = min(X - 1, cx + 1),
      y0 = max(0, cy - 1),
      y1 = min(Y - 1, cy + 1),
      z0 = max(0, cz - 1),
      z1 = min(Z - 1, cz + 1);
    let sum = 0;
    for (let iy = y0; iy <= y1; iy++) {
      for (let iz = z0; iz <= z1; iz++) {
        for (let ix = x0; ix <= x1; ix++) {
          let idx = emHead[ix + X * (iz + Z * iy)];
          while (idx !== -1) {
            const dx = px - emX[idx],
              dy = py - emY[idx],
              dz = pz - emZ[idx];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < R_CHEM_SQ) {
              const u = 1 - d2 / R_CHEM_SQ;
              sum += emQ[idx] * u * u;
            }
            idx = emNext[idx];
          }
        }
      }
    }
    return sum;
  }

  function sampleIrradiance(
    bs: BioscapeBasin,
    px: number,
    py: number,
    pz: number,
    sunSurf: number,
    shafts: Array<{ x: number; z: number; sigma: number }>,
    meanRaw: number,
  ): number {
    if (sunSurf <= 0) return 0;
    const mult = evalShaftMultiplier(px, pz, shafts, meanRaw);
    const depthFrac = clip((H - py) / H, 0, 1);
    const ci = cellOf(round(px), round(py), round(pz));
    return sunSurf * mult * exp(-depthFrac * 1.15 * bs.profile.turbidity - bs.field.shade[ci] * 0.0032);
  }

  function writeBodyFromGenome(
    bs: BioscapeBasin,
    idx: number,
    g: BioscapeGenome,
    mass: number,
    id: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    cohortTag: number,
    energy: number,
    birthBasin: number,
  ) {
    bs.bId[idx] = id;
    bs.bParent[idx] = 0;
    bs.bFounder[idx] = id;
    bs.bGen[idx] = 0;
    bs.bBorn[idx] = t;
    bs.bMass[idx] = mass;
    bs.bCohort[idx] = cohortTag;
    bs.bBirthBasin[idx] = birthBasin;
    bs.bMigrated[idx] = 0;
    const minBed = reefTopYOfMass(bs.reefMass[colOf(x, z)]) + 24;
    bs.bX[idx] = x;
    bs.bY[idx] = max(y, minBed);
    bs.bZ[idx] = z;
    bs.bVx[idx] = 0;
    bs.bVy[idx] = 0;
    bs.bVz[idx] = 0;
    bs.bYaw[idx] = yaw;
    bs.bPitch[idx] = 0;
    bs.bVyaw[idx] = 0;
    bs.bVpitch[idx] = 0;
    bs.bE[idx] = energy;
    bs.bTp[idx] = 1.5;
    bs.bCool[idx] = 0;
    bs.bDig[idx] = idx % DIGESTION_PERIOD;
    bs.bCyc[idx] = idx & 7;
    bs.bActTox[idx] = 0;
    bs.bActDet[idx] = 0;
    bs.bActRx[idx] = 0;
    bs.bLastPh[idx] = 0;
    bs.bLastMeal[idx] = -100;
    bs.bLastEngulf[idx] = -100;
    bs.bLastRej[idx] = -100;
    bs.bLastCat[idx] = -100;
    bs.bLastDiv[idx] = -100;
    bs.bMeals[idx] = 0;
    bs.bOff[idx] = 0;
    bs.bCompSize[idx] = 1;
    bs.bPlan[idx] = cloneBodyPlan(g.plan);
    bs.gDuty[idx] = g.duty;
    bs.gDivM[idx] = g.divMass;
    bs.gWhisk[idx] = g.whiskerLen;
    bs.gEye[idx] = g.eyeSize;
    bs.gStick[idx] = g.stickProb;
    bs.gMaxChain[idx] = g.maxChain;
    const wO = idx * POLICY_LEN;
    for (let j = 0; j < POLICY_LEN; j++) bs.gW[wO + j] = g.w[j];
    bs.gRxPath[idx] = g.rxPath;
    bs.gRxRate[idx] = g.rxRate;
    bs.gToxKey[idx] = g.toxinKey;
    bs.gDetKey[idx] = g.detoxKey;
    bs.gToxLoad[idx] = g.toxinLoad;
    bs.gDetLoad[idx] = g.detoxLoad;
    bs.gutHead[idx] = 0;
    bs.gutLen[idx] = 0;
    cacheGeom(bs, idx);
  }

  function extractGenome(bs: BioscapeBasin, i: number): BioscapeGenome {
    const wO = i * POLICY_LEN;
    const w: number[] = [];
    for (let k = 0; k < POLICY_LEN; k++) w.push(bs.gW[wO + k]);
    return {
      plan: cloneBodyPlan(bs.bPlan[i]),
      duty: bs.gDuty[i],
      divMass: bs.gDivM[i],
      whiskerLen: bs.gWhisk[i],
      eyeSize: bs.gEye[i],
      stickProb: bs.gStick[i],
      maxChain: bs.gMaxChain[i],
      w,
      rxPath: bs.gRxPath[i],
      rxRate: bs.gRxRate[i],
      toxinKey: bs.gToxKey[i],
      detoxKey: bs.gDetKey[i],
      toxinLoad: bs.gToxLoad[i],
      detoxLoad: bs.gDetLoad[i],
    };
  }

  // Initialize basins (conserved sediment, initial reef outcrops, O2 gradient, C0..C3, kelp sites, diverse 6-archetype founders!)
  for (let b = 0; b < numBasins; b++) {
    const bs = basins[b];
    const bSeed = seed + b * 7919;
    const isCat = preset === "catalytic_soup";

    for (let c = 0; c < BED_COLS; c++) {
      // Seed subtle natural limestone outcrops (strictly conserved matter!) that future armored dead ancestors grow into towering canyons
      const r = key(bSeed, 0, 777 + c);
      const outcrop = (r & 7) === 0 ? 4 + ((r >>> 3) & 7) : (r & 3) === 0 ? 2 : 0;
      bs.reefMass[c] = outcrop;
      bs.bedSediment[c] = max(6, (isCat ? 24 : 30) - outcrop);
    }

    for (let y = 0; y < Y; y++) {
      const yFrac = y / max(1, Y - 1);
      const baseO2 = bs.profile.surfaceO2 * (0.16 + 0.84 * yFrac);
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const i = x + X * (z + Z * y);
          bs.o2[i] = clip(baseO2, 2, 95);
          bs.chem[i] = isCat ? 3 : 4;
          bs.chem[N + i] = isCat ? 3 : 1;
          bs.chem[2 * N + i] = isCat ? 3 : 1;
          bs.chem[3 * N + i] = isCat ? 6 : 2;
        }
      }
    }

    const nSites = 14;
    for (let k = 0; k < nSites; k++) {
      const r = key(bSeed, 0, 1000 + k);
      const sx = clip(round(margin + ((k + 0.5) / nSites) * (W - 2 * margin) + ((r & 255) - 128)), margin, W - margin);
      const sz = clip(round(200 + (((r >>> 8) & 1023) / 1024) * (L - 400)), 180, L - 180);
      const col = colOf(sx, sz);
      const cap = 36 + ((r >>> 18) & 15),
        mass = 16 + ((r >>> 22) & 7),
        height = 420 + ((r >>> 25) & 127) * 3;
      const idx = bs.siteCount++;
      bs.siteId[idx] = ++serial;
      bs.siteCol[idx] = col;
      bs.siteX[idx] = sx;
      bs.siteZ[idx] = sz;
      bs.siteHeight[idx] = height;
      bs.siteCap[idx] = cap;
      bs.siteMass[idx] = mass;
      bs.siteY[idx] = round((height * (mass + 20)) / (cap + 20));
      bs.siteEnergy[idx] = 28;
    }

    if (options.customFounders && b === 0) {
      for (const f of options.customFounders) {
        const r = key(bSeed, 0, 2000 + f.slotIdx);
        const x = clip(round(((r & 1023) / 1024) * (W - 2 * margin) + margin), margin, W - margin);
        const y = clip(FLOOR_Y + 260 + (((r >>> 10) & 511) % (H - 580)), FLOOR_Y + 120, H - 160);
        const z = clip(round((((r >>> 18) & 1023) / 1024) * (L - 320) + 160), 140, L - 140);
        const yaw = (((r >>> 24) & 255) / 255) * 2 * PI - PI;
        writeBodyFromGenome(bs, bs.bodyCount++, f.genome, f.mass, ++serial, x, y, z, yaw, f.cohortTag, 76, bs.idx);
      }
    } else {
      const nFounders = isSingleBasin ? 48 : 36;
      for (let k = 0; k < nFounders; k++) {
        const id = ++serial;
        const r = key(bSeed, 0, 3000 + k);
        const r2 = key(bSeed, 0, 5000 + k);
        const rC = key(bSeed, 0, 7000 + k);
        const isGiantP = preset === "giant_colonies";
        const isVenomP = preset === "venom_queen";
        const archetype = k % 6;
        const plan = makeFounderBodyPlan(archetype, r2);
        const divMass = isGiantP ? 8 + ((r2 >>> 14) % 16) * 2 : 6 + ((r2 >>> 14) % 10) * 2;
        const g: BioscapeGenome = {
          plan,
          duty: 2 + ((r2 >>> 11) % 6),
          divMass,
          whiskerLen: 2 + ((r2 >>> 20) & 3),
          eyeSize: archetype === 0 || archetype === 2 ? (r2 >>> 23) & 1 : 2 + ((r2 >>> 23) & 3),
          stickProb: isGiantP ? 5 + ((r2 >>> 26) % 10) : (r2 >>> 26) % 9,
          maxChain: 4 + ((r2 >>> 29) % 5),
          w: makeFounderPolicy(),
          rxPath: rC % 6,
          rxRate: archetype === 2 || isCat ? 2 + ((rC >>> 4) & 1) : (rC >>> 4) & 3,
          toxinKey: (rC >>> 8) & 255,
          detoxKey: (rC >>> 16) & 255,
          toxinLoad: isVenomP ? 3 + ((rC >>> 24) & 4) : archetype === 5 ? 4 : (rC >>> 24) & 4,
          detoxLoad: isVenomP ? 3 + ((rC >>> 27) & 4) : (rC >>> 27) & 4,
        };
        const mass = isGiantP ? min(divMass - 1, 4 + ((r >>> 20) % 10)) : min(divMass - 1, 3 + ((r >>> 20) % 6));
        const x = clip(round(((r & 1023) / 1024) * (W - 2 * margin) + margin), margin, W - margin);
        const y =
          archetype === 2 || archetype === 1
            ? clip(FLOOR_Y + 140 + ((r >>> 10) % 420), FLOOR_Y + 80, H - 300) // benthic reef-builders & anoxic catalysts start lower
            : clip(FLOOR_Y + 340 + (((r >>> 10) & 511) % (H - 600)), FLOOR_Y + 160, H - 160);
        const z = clip(round((((r >>> 18) & 1023) / 1024) * (L - 320) + 160), 140, L - 140);
        const yaw = (((r >>> 24) & 255) / 255) * 2 * PI - PI;
        writeBodyFromGenome(bs, bs.bodyCount++, g, mass, id, x, y, z, yaw, 0, 74 + ((r >>> 26) & 31), bs.idx);
      }
    }
    rebuildColonies(bs);
  }

  function refreshWater(bs: BioscapeBasin) {
    bs.field.drag.fill(0);
    bs.field.shade.fill(0);
    // Physical calcified reef rock casts real shadows and adds hydrodynamic drag (creating low-O2 reef crevices!)
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const col = x + X * z;
        const rm = bs.reefMass[col];
        if (rm <= 0) continue;
        const topY = reefTopYOfMass(rm);
        const maxCellY = clip(topY >> 9, 0, Y - 1);
        for (let y = 0; y <= maxCellY; y++) {
          const ci = x + X * (z + Z * y);
          bs.field.shade[ci] += rm * 4;
          bs.field.drag[ci] += rm * 3;
        }
      }
    }
    for (let i = 0; i < bs.siteCount; i++) {
      const ci = cellOf(bs.siteX[i], bs.siteY[i], bs.siteZ[i]);
      bs.field.shade[ci] += bs.siteMass[i];
      bs.field.drag[ci] += bs.siteMass[i] >> 1;
    }
    for (let i = 0; i < bs.bodyCount; i++) {
      const gm = bs.bGeom[i];
      const sh = round(gm.photoAreaTop * 0.4 + gm.armorShadeArea * 0.55);
      if (sh > 0) bs.field.shade[cellOf(bs.bX[i], bs.bY[i], bs.bZ[i])] += sh;
    }
    currents(bs.field, originTick + t, "ocean");
    const off = bs.profile.tempOffset;
    if (off !== 0) {
      for (let i = 0; i < N; i++) bs.field.heat[i] = clip(bs.field.heat[i] + off, 40, 320);
    }
  }
  for (const bs of basins) refreshWater(bs);

  /** EXACT integer conserved matter total across ALL reservoirs (including physical calcified reef rock!). */
  function globalMatter(): number {
    let s = 0;
    for (const bs of basins) {
      s += bs.snowCount;
      for (let i = 0; i < BED_COLS; i++) s += bs.bedSediment[i] + bs.reefMass[i];
      for (let i = 0; i < 4 * N; i++) s += bs.chem[i];
      for (let i = 0; i < bs.siteCount; i++) s += bs.siteMass[i];
      for (let i = 0; i < bs.bodyCount; i++) s += bs.bMass[i] + bs.gutLen[i];
    }
    return s;
  }
  const TOTAL_MATTER = globalMatter();

  function mutateChildSlot(
    bs: BioscapeBasin,
    src: number,
    dst: number,
    r1: number,
    r2: number,
    r3: number,
    r4: number,
    rChem: number,
  ) {
    bs.bPlan[dst] = cloneBodyPlan(bs.bPlan[src]);
    bs.gDuty[dst] = bs.gDuty[src];
    bs.gDivM[dst] = bs.gDivM[src];
    bs.gWhisk[dst] = bs.gWhisk[src];
    bs.gEye[dst] = bs.gEye[src];
    bs.gStick[dst] = bs.gStick[src];
    bs.gMaxChain[dst] = bs.gMaxChain[src];
    const sw = src * POLICY_LEN,
      dw = dst * POLICY_LEN;
    for (let k = 0; k < POLICY_LEN; k++) bs.gW[dw + k] = bs.gW[sw + k];
    bs.gRxPath[dst] = bs.gRxPath[src];
    bs.gRxRate[dst] = bs.gRxRate[src];
    bs.gToxKey[dst] = bs.gToxKey[src];
    bs.gDetKey[dst] = bs.gDetKey[src];
    bs.gToxLoad[dst] = bs.gToxLoad[src];
    bs.gDetLoad[dst] = bs.gDetLoad[src];

    if (mutationRegime === "stasis") return;
    const rounds = mutationRegime === "hyper" ? 3 : 1;
    for (let pass = 0; pass < rounds; pass++) {
      const m1 = pass === 0 ? r1 : key(seed, t + pass * 17, r1);
      const m3 = pass === 0 ? r3 : key(seed, t + pass * 47, r3);
      const m4 = pass === 0 ? r4 : key(seed, t + pass * 61, r4);
      const mc = pass === 0 ? rChem : key(seed, t + pass * 73, rChem);

      // True open-ended structural + parametric developmental tree mutation!
      if ((m1 & 1) === 0) {
        bs.bPlan[dst] = mutateBodyPlan(bs.bPlan[dst], seed + bs.idx * 97, t + pass * 13, m1);
      }

      if (((m3 >>> 8) & 7) === 0) {
        const c = bs.gDuty[dst] + (((m3 >>> 11) & 1) === 0 ? 1 : -1);
        if (c >= 1 && c <= 8) bs.gDuty[dst] = c;
      }
      if (((m3 >>> 12) & 3) === 0) {
        const stepMag = max(2, (bs.gDivM[dst] >> 3) & ~1);
        const c = clip(bs.gDivM[dst] + (((m3 >>> 15) & 1) === 0 ? stepMag : -stepMag), 4, 64) & ~1;
        bs.gDivM[dst] = max(4, c);
      }
      if ((m4 & 3) === 0) { const c = bs.gWhisk[dst] + (((m4 >>> 2) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) bs.gWhisk[dst] = c; }
      if (((m4 >>> 3) & 3) === 0) { const c = bs.gEye[dst] + (((m4 >>> 5) & 1) === 0 ? 1 : -1); if (c >= 0 && c <= 5) bs.gEye[dst] = c; }
      if (((m4 >>> 6) & 3) === 0) bs.gStick[dst] = clip(bs.gStick[dst] + (((m4 >>> 8) & 1) === 0 ? 2 : -2), 0, 15);
      if (((m4 >>> 9) & 3) === 0) bs.gMaxChain[dst] = clip(bs.gMaxChain[dst] + (((m4 >>> 11) & 1) === 0 ? 1 : -1), 3, 10);
      const i1 = (m4 >>> 13) % POLICY_LEN;
      bs.gW[dw + i1] = clip(bs.gW[dw + i1] + ((((m4 >>> 19) & 1) === 0 ? 1 : -1) * 2), -15, 15);
      if ((mc & 7) === 0) bs.gToxKey[dst] ^= 1 << ((mc >>> 3) & 7);
      if (((mc >>> 6) & 7) === 0) bs.gDetKey[dst] ^= 1 << ((mc >>> 9) & 7);
      if (((mc >>> 12) & 7) === 0) bs.gToxLoad[dst] = clip(bs.gToxLoad[dst] + (((mc >>> 15) & 1) === 0 ? 1 : -1), 0, 7);
      if (((mc >>> 16) & 7) === 0) bs.gDetLoad[dst] = clip(bs.gDetLoad[dst] + (((mc >>> 19) & 1) === 0 ? 1 : -1), 0, 7);
      if (((mc >>> 20) & 7) === 0) bs.gRxPath[dst] = (bs.gRxPath[dst] + (((mc >>> 23) & 1) === 0 ? 1 : 5)) % 6;
      if (((mc >>> 24) & 7) === 0) bs.gRxRate[dst] = clip(bs.gRxRate[dst] + (((mc >>> 27) & 1) === 0 ? 1 : -1), 0, 3);
    }
  }

  function macroGuildOfSlot(bs: BioscapeBasin, i: number): number {
    return classifyGuild(bs.bGeom[i], bs.bCompSize[i], bs.gRxRate[i], bs.bMass[i]).index;
  }

  /** Conserved physical reef weathering + 3D O2 diffusion/redox balance per basin. */
  function stepRedoxAndReef(bs: BioscapeBasin, bSeed: number) {
    // 1. Slow physical weathering of exposed tall reef rock back into conserved sediment/C0
    for (let c = 0; c < BED_COLS; c++) {
      const rm = bs.reefMass[c];
      if (rm <= 2) continue;
      // Taller spires erode slightly faster, keeping reef canyons dynamic rather than frozen!
      const erodeChance = rm > 14 ? 3 : 1;
      if ((key(bSeed, t, 19417 + c) & 511) < erodeChance) {
        bs.reefMass[c]--;
        bs.bedSediment[c]++;
      }
    }

    // 2. 3D Dissolved O2 diffusion, surface reaeration, and shaded/benthic anoxic consumption
    const surfO2 = bs.profile.surfaceO2;
    const bedSink = bs.profile.bedO2Sink;
    for (let y = 0; y < Y; y++) {
      for (let z = 0; z < Z; z++) {
        for (let x = 0; x < X; x++) {
          const i = x + X * (z + Z * y);
          let sum = bs.o2[i] * 4;
          let cnt = 4;
          if (x > 0) { sum += bs.o2[i - 1]; cnt++; }
          if (x + 1 < X) { sum += bs.o2[i + 1]; cnt++; }
          if (z > 0) { sum += bs.o2[i - X]; cnt++; }
          if (z + 1 < Z) { sum += bs.o2[i + X]; cnt++; }
          if (y > 0) { sum += bs.o2[i - X * Z]; cnt++; }
          if (y + 1 < Y) { sum += bs.o2[i + X * Z]; cnt++; }
          let v = sum / cnt;
          if (y === Y - 1) v += (surfO2 - v) * 0.09; // surface gas exchange
          // Benthic & shaded reef-crevice oxygen consumption (organic decay + sheltered caves create real anoxic pockets!)
          const c3Local = bs.chem[3 * N + i];
          const caveShade = bs.field.shade[i] > 18 ? 1.1 : 0;
          if (y === 0) v -= bedSink + c3Local * 0.35 + caveShade;
          else v -= bedSink * 0.18 + c3Local * 0.12 + caveShade * 0.5;
          bs.o2Next[i] = clip(v, 1, 98);
        }
      }
    }
    const tmpO = bs.o2;
    bs.o2 = bs.o2Next;
    bs.o2Next = tmpO;
  }

  function stepBasin(
    bs: BioscapeBasin,
    basinTotalPhotons: number,
    shafts: Array<{ x: number; z: number; sigma: number }>,
    meanRaw: number,
  ) {
    if ((t & 7) === 0) refreshWater(bs);
    const bSeed = seed + bs.idx * 7919;

    // Update stolon colonies (rebuild after any snap so no stale shielding!)
    rebuildColonies(bs);
    const linksBefore = bs.links.length;
    stepStolons(bs);
    if (bs.links.length !== linksBefore) rebuildColonies(bs);

    stepRedoxAndReef(bs, bSeed);

    for (let e = bs.eddies.length - 1; e >= 0; e--) {
      bs.eddies[e].ttl--;
      bs.eddies[e].strength *= 0.94;
      if (bs.eddies[e].ttl <= 0) bs.eddies.splice(e, 1);
    }

    // 1. Pre-contact upkeep
    for (let i = 0; i < bs.bodyCount; i++) {
      const costT = C_VENOM_UPKEEP * bs.gToxLoad[i];
      if (costT <= 0) bs.bActTox[i] = 0;
      else if (bs.bE[i] >= costT) { bs.bE[i] -= costT; bs.bActTox[i] = bs.gToxLoad[i]; }
      else bs.bActTox[i] = 0;
      const costD = C_VENOM_UPKEEP * bs.gDetLoad[i];
      if (costD <= 0) bs.bActDet[i] = 0;
      else if (bs.bE[i] >= costD) { bs.bE[i] -= costD; bs.bActDet[i] = bs.gDetLoad[i]; }
      else bs.bActDet[i] = 0;
      const costR = C_ENZYME_UPKEEP * bs.gRxRate[i];
      if (costR <= 0) bs.bActRx[i] = 0;
      else if (bs.bE[i] >= costR) { bs.bE[i] -= costR; bs.bActRx[i] = bs.gRxRate[i]; }
      else bs.bActRx[i] = 0;
    }

    // 2. Sediment -> C0 (in oxic water) OR reduced vent C3 (in anoxic water, o2 < 20 — real hydrothermal vents!),
    //    followed by OBLIGATE ANOXIC catalysis + chemosynthetic growth, and C0..C3 transport
    const minRate = bs.profile.mineralRate;
    for (let c = 0; c < BED_COLS; c++) {
      if (bs.bedSediment[c] <= 0) continue;
      if ((key(bSeed, t, 4099 + c) & 31) < minRate) {
        bs.bedSediment[c]--;
        // Anoxic sediments release reduced vent species (C3) fueling dark chemosynthesis; oxic sediments release C0!
        const releaseSpecies = bs.o2[c] < 20 ? 3 : 0;
        bs.chem[releaseSpecies * N + c]++;
      }
    }

    const nB0 = bs.bodyCount;
    if (nB0 > 0) {
      const off = key(bSeed, t, 37221) % nB0;
      for (let idx = 0; idx < nB0; idx++) {
        const i = (idx + off) % nB0;
        const rate = bs.bActRx[i];
        const gm = bs.bGeom[i];
        // Structural anoxic catalyst organs boost reaction throughput (reactions/tick), never per-mole Δμ!
        const effRate = rate + (gm.catalystWeight >= 0.45 ? 2 : gm.catalystWeight >= 0.25 ? 1 : 0);
        if (effRate <= 0) continue;

        const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
        // OBLIGATE REDOX GATE: High O2 inhibits anoxic catalysis AND intracellular photo+catalyst self-poisons!
        const anoxEff = anoxicEfficiency(bs.o2[ci]);
        const selfPoison = 1 - clip(gm.photoShare * 1.4, 0, 0.78);
        const totalEff = clip(anoxEff * selfPoison, 0, 1);
        if (totalEff < 0.14) continue;

        const pair = EXERGONIC_PAIRS[bs.gRxPath[i]];
        const sIdx = pair[0] * N + ci,
          dIdx = pair[1] * N + ci;
        const q = min(effRate, bs.chem[sIdx]);
        if (q <= 0) continue;

        const prevG = bs.lastProdGuild[sIdx];
        const myG = fineGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
        if (prevG >= 0 && prevG !== myG) {
          recordFineInteraction(myG, prevG);
          recordMacroEdge(macroGuildOfSlot(bs, i), 3, "catalysis");
        }
        bs.chem[sIdx] -= q;
        bs.chem[dIdx] += q;
        bs.lastProdGuild[dIdx] = myG;
        // Strict thermodynamic bound: dG <= (μ_in - μ_out) * q (totalEff <= 1.0, zero perpetual motion!)
        const dG = (CHEM_POTENTIAL[pair[0]] - CHEM_POTENTIAL[pair[1]]) * q * totalEff;
        bs.bE[i] = min(maxEnergyOf(bs.bMass[i]), bs.bE[i] + dG);
        bs.bLastCat[i] = t;
        bs.o2[ci] = max(1, bs.o2[ci] - q * 0.32);
        totalReactions += q;

        // Anoxic dark chemosynthetic tissue growth (strictly pays full TISSUE_BUILD_COST = 16 & expels excess gut!)
        const growthCap = min(MAX_MASS, max(bs.gDivM[i] + 4, 12));
        if (
          gm.catalystWeight >= 0.25 &&
          totalEff >= 0.45 &&
          bs.bMass[i] < growthCap &&
          bs.bE[i] >= TISSUE_BUILD_COST + 10 &&
          bs.chem[dIdx] > 0
        ) {
          bs.chem[dIdx]--;
          bs.bMass[i]++;
          bs.bE[i] -= TISSUE_BUILD_COST;
          cacheGeom(bs, i);
          expelExcessGut(bs, i);
          bs.bTp[i] = bs.bTp[i] * 0.88 + 1.0 * 0.12;
        }

        if (q >= 2 && (t + i) % 11 === 0) {
          pushEvent({
            tick: t,
            basin: bs.idx,
            kind: "catalysis",
            x: bs.bX[i],
            y: bs.bY[i],
            z: bs.bZ[i],
            hue: 268 + bs.gRxPath[i] * 14,
          });
        }
      }
    }

    bs.chemNext.fill(0);
    const Q = 256;
    for (let sp = 0; sp < 4; sp++) {
      const baseOff = sp * N;
      for (let y = 0; y < Y; y++) {
        for (let z = 0; z < Z; z++) {
          for (let x = 0; x < X; x++) {
            const i = x + X * (z + Z * y),
              amt = bs.chem[baseOff + i];
            if (amt <= 0) continue;
            let m = 0,
              outSum = 0;
            const u = bs.field.u[i],
              v = bs.field.v[i],
              wv = bs.field.w[i];
            if (x + 1 < X) { const w = 7 + max(0, u >> 2); scDst[m] = baseOff + i + 1; scWts[m++] = w; outSum += w; }
            if (x - 1 >= 0) { const w = 7 + max(0, -u >> 2); scDst[m] = baseOff + i - 1; scWts[m++] = w; outSum += w; }
            if (z + 1 < Z) { const w = 7 + max(0, wv >> 2); scDst[m] = baseOff + i + X; scWts[m++] = w; outSum += w; }
            if (z - 1 >= 0) { const w = 7 + max(0, -wv >> 2); scDst[m] = baseOff + i - X; scWts[m++] = w; outSum += w; }
            if (y + 1 < Y) { const w = 7 + max(0, (v >> 2) + 8); scDst[m] = baseOff + i + X * Z; scWts[m++] = w; outSum += w; }
            if (y - 1 >= 0) { const w = 5 + max(0, -v >> 2); scDst[m] = baseOff + i - X * Z; scWts[m++] = w; outSum += w; }
            scDst[m] = baseOff + i;
            scWts[m++] = max(32, Q - outSum);
            if (amt <= 6) {
              let wSum = 0;
              for (let k = 0; k < m; k++) wSum += scWts[k];
              for (let uIdx = 0; uIdx < amt; uIdx++) {
                const roll = key(bSeed, t, (sp << 24) ^ (i * 31 + uIdx)) % wSum;
                let acc = 0,
                  pick = m - 1;
                for (let k = 0; k < m; k++) { acc += scWts[k]; if (roll < acc) { pick = k; break; } }
                bs.chemNext[scDst[pick]]++;
              }
            } else {
              apportionNoAlloc(amt, scWts, m, scOut, scRem8, (t + i + sp) % m);
              for (let k = 0; k < m; k++) bs.chemNext[scDst[k]] += scOut[k];
            }
          }
        }
      }
    }
    const tmpC = bs.chem;
    bs.chem = bs.chemNext;
    bs.chemNext = tmpC;

    // 3. Exact conserved photons, O2 emission, and OXIC C0 autotrophy (with intracellular redox trade-off!)
    cellBodyAscHead.fill(-1);
    for (let i = bs.bodyCount - 1; i >= 0; i--) {
      bs.bLastPh[i] = 0;
      const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
      bodyAscNext[i] = cellBodyAscHead[ci];
      cellBodyAscHead[ci] = i;
    }
    cellSiteAscHead.fill(-1);
    for (let i = bs.siteCount - 1; i >= 0; i--) {
      const ci = cellOf(bs.siteX[i], bs.siteY[i], bs.siteZ[i]);
      siteAscNext[i] = cellSiteAscHead[ci];
      cellSiteAscHead[ci] = i;
    }
    for (let z = 0; z < Z; z++) {
      const cz = (z + 0.5) * 512;
      for (let x = 0; x < X; x++)
        colWts[x + X * z] = max(1, round(evalShaftMultiplier((x + 0.5) * 512, cz, shafts, meanRaw) * 1000));
    }
    apportionNoAlloc(basinTotalPhotons, colWts, BED_COLS, colPh, colRem, t % BED_COLS);
    const sunSurfApprox = basinTotalPhotons / BED_COLS;

    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        let I = colPh[x + X * z];
        for (let y = Y - 1; y >= 0; y--) {
          const ci = x + X * (z + Z * y);
          if (I <= 0) continue;
          let nb = 0;
          for (let bi = cellBodyAscHead[ci]; bi !== -1; bi = bodyAscNext[bi]) cellBsIdx[nb++] = bi;
          let ns = 0;
          for (let si = cellSiteAscHead[ci]; si !== -1; si = siteAscNext[si]) cellSsIdx[ns++] = si;
          let wl = 0;
          // Calcified reef spires in this cell intercept light strongly, creating shaded anoxic caves below!
          const reefShade = bs.field.shade[ci] > 20 ? round(bs.field.shade[ci] * 0.45) : 0;
          phWts[wl++] = round(8 * bs.profile.turbidity) + reefShade;
          for (let k = 0; k < nb; k++) phWts[wl++] = max(0, round(bs.bGeom[cellBsIdx[k]].photoAreaTop * 2.4));
          for (let k = 0; k < nb; k++) phWts[wl++] = max(0, round(bs.bGeom[cellBsIdx[k]].armorShadeArea * 1.4));
          const siteOff = wl;
          for (let k = 0; k < ns; k++) phWts[wl++] = max(1, round(bs.siteMass[cellSsIdx[k]] * 0.48));
          let A = 0;
          for (let k = 0; k < wl; k++) A += phWts[k];
          const absorbed = floor((I * A) / (Q_LIGHT + A));
          I -= absorbed;
          if (absorbed <= 0) continue;
          apportionNoAlloc(absorbed, phWts, wl, phShares, phRem, (t + ci) % wl);
          for (let k = 0; k < nb; k++) {
            const ph = phShares[1 + k];
            if (ph <= 0) continue;
            const bi = cellBsIdx[k];
            const gm = bs.bGeom[bi];
            // Hard intracellular trade-off: anoxic catalysts interfere with oxic photosystems!
            const redoxPenalty = 1 - clip(gm.catalystWeight * 1.2 + bs.gRxRate[bi] * 0.14, 0, 0.72);
            const eGain = ph * 0.145 * (1 + gm.photoAreaTop * 0.03) * redoxPenalty;
            bs.bE[bi] = min(maxEnergyOf(bs.bMass[bi]), bs.bE[bi] + eGain);
            bs.bLastPh[bi] += ph;
            bs.bTp[bi] = bs.bTp[bi] * 0.96 + 1.0 * 0.04;
            // Oxygenic photosynthesis emits real dissolved O2 (calibrated so deep anoxic basins remain anoxic!)
            bs.o2[ci] = min(98, bs.o2[ci] + ph * 0.09 * redoxPenalty);
          }
          for (let k = 0; k < ns; k++) {
            const ph = phShares[siteOff + k];
            if (ph > 0) {
              const si = cellSsIdx[k];
              bs.siteEnergy[si] = min(200, bs.siteEnergy[si] + ph * 0.30);
              bs.o2[ci] = min(98, bs.o2[ci] + ph * 0.07);
            }
          }
        }
      }
    }
    for (let ci = 0; ci < N; ci++) {
      let avail = bs.chem[ci];
      if (avail <= 0) continue;
      let rn = 0;
      for (let bi = cellBodyAscHead[ci]; bi !== -1; bi = bodyAscNext[bi]) {
        const gm = bs.bGeom[bi];
        const growthCap = min(MAX_MASS, max(bs.gDivM[bi] + 4, 12));
        // Oxic phototrophic growth requires genuine photo tissue (photoShare >= 0.22) and oxygenated water (o2 >= 16)
        if (
          bs.bMass[bi] < growthCap &&
          gm.photoShare >= 0.22 &&
          bs.o2[ci] >= 16 &&
          bs.bE[bi] >= TISSUE_BUILD_COST + 12
        ) {
          reqKind[rn] = 0;
          reqIdx[rn++] = bi;
        }
      }
      for (let si = cellSiteAscHead[ci]; si !== -1; si = siteAscNext[si]) {
        if (bs.siteMass[si] < bs.siteCap[si] && bs.siteEnergy[si] >= 12) {
          reqKind[rn] = 1;
          reqIdx[rn++] = si;
        }
      }
      if (rn === 0) continue;
      const off = key(bSeed, t, 8191 + ci) % rn;
      for (let k = 0; k < rn && avail > 0; k++) {
        const rk = (k + off) % rn;
        if (reqKind[rk] === 0) {
          const bi = reqIdx[rk];
          bs.bMass[bi]++;
          bs.bE[bi] -= TISSUE_BUILD_COST;
          cacheGeom(bs, bi);
          expelExcessGut(bs, bi);
          bs.bTp[bi] = bs.bTp[bi] * 0.88 + 1.0 * 0.12;
          avail--;
        } else {
          const si = reqIdx[rk];
          bs.siteMass[si]++;
          bs.siteEnergy[si] -= 10;
          bs.siteY[si] = round((bs.siteHeight[si] * (bs.siteMass[si] + 20)) / (bs.siteCap[si] + 20));
          avail--;
        }
      }
      bs.chem[ci] = avail;
    }

    // 4. Snow advection & settling onto bed/reef
    let keptM = 0;
    for (let i = 0; i < bs.snowCount; i++) {
      const ci = cellOf(bs.mX[i], bs.mY[i], bs.mZ[i]),
        driftOn = bs.mY[i] > 0 ? 1 : 0;
      const nx = clip(bs.mX[i] + (driftOn ? bs.field.u[ci] >> 1 : 0), 0, W - 1);
      const nz = clip(bs.mZ[i] + (driftOn ? bs.field.w[ci] >> 1 : 0), 0, L - 1);
      const src = bs.mSrc[i];
      const sink = src === 1 ? 8 : src === 2 ? 4 : 9;
      const ny = clip(bs.mY[i] + (driftOn ? round(bs.field.v[ci] / 5) : 0) - sink, 0, H - 1);
      let settled = bs.mSettled[i];
      if (ny === 0) {
        if (settled < 0) settled = t;
        else if (t - settled >= 96) {
          bs.bedSediment[colOf(nx, nz)]++;
          continue;
        }
      } else settled = -1;
      if (keptM !== i) {
        bs.mId[keptM] = bs.mId[i];
        bs.mSrc[keptM] = src;
        bs.mBorn[keptM] = bs.mBorn[i];
        bs.mE[keptM] = bs.mE[i];
        bs.mRef[keptM] = bs.mRef[i];
        bs.mTp[keptM] = bs.mTp[i];
      }
      bs.mX[keptM] = nx;
      bs.mY[keptM] = ny;
      bs.mZ[keptM] = nz;
      bs.mSettled[keptM] = settled;
      keptM++;
    }
    bs.snowCount = keptM;

    // 5. Spatial hashes & emitters
    cellMoteHead.fill(-1);
    for (let i = 0; i < bs.snowCount; i++) {
      const ci = cellOf(bs.mX[i], bs.mY[i], bs.mZ[i]);
      moteNext[i] = cellMoteHead[ci];
      cellMoteHead[ci] = i;
    }
    cellBodyHead.fill(-1);
    for (let i = 0; i < bs.bodyCount; i++) {
      const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
      bodyNext[i] = cellBodyHead[ci];
      cellBodyHead[ci] = i;
    }
    emHead.fill(-1);
    emCount = 0;
    for (let i = 0; i < bs.snowCount; i++)
      addEmitter(
        bs,
        bs.mX[i],
        bs.mY[i],
        bs.mZ[i],
        bs.mSrc[i] === 1 || bs.mSrc[i] === 2 ? 1.15 : bs.mE[i] > 0 ? 0.45 : 0.22,
      );
    for (let i = 0; i < bs.siteCount; i++)
      addEmitter(bs, bs.siteX[i], bs.siteY[i], bs.siteZ[i], 0.75 * (bs.siteMass[i] / bs.siteCap[i]));
    for (let i = 0; i < bs.bodyCount; i++)
      addEmitter(bs, bs.bX[i], bs.bY[i], bs.bZ[i], 0.14 * (bs.bMass[i] / 10));

    // 6. Sensing, policy, mouth-contact feeding, reef-canyon hydrodynamics & aperture check
    const nBodies = bs.bodyCount;
    const apHalfY = apertureMode === "wide" ? 0.32 : apertureMode === "narrow" ? 0.20 : 0;
    const apHalfZ = apertureMode === "wide" ? 0.36 : apertureMode === "narrow" ? 0.25 : 0;
    const apMinY = H * (0.5 - apHalfY),
      apMaxY = H * (0.5 + apHalfY);
    const apMinZ = L * (0.5 - apHalfZ),
      apMaxZ = L * (0.5 + apHalfZ);

    for (let i = 0; i < nBodies; i++) {
      if (bs.bCool[i] > 0) bs.bCool[i]--;
      if (bs.bMass[i] < MIN_MASS) {
        nsValid[i] = 0;
        continue;
      }
      nsValid[i] = 1;
      nsMigrateDir[i] = 0;

      const gm = bs.bGeom[i];
      const bx = bs.bX[i],
        by = bs.bY[i],
        bz = bs.bZ[i],
        id = bs.bId[i];
      const cosY = cos(bs.bYaw[i]),
        sinY = msin(bs.bYaw[i]),
        cosP = cos(bs.bPitch[i]),
        sinP = msin(bs.bPitch[i]);
      const fx = cosP * cosY,
        fy = sinP,
        fz = cosP * sinY,
        lx = -sinY,
        lz = cosY;
      const wl = 48 + bs.gWhisk[i] * 34,
        es = 42 + bs.gEye[i] * 30;
      const cSigma = NOISE_SIGMA / (1 + bs.gWhisk[i] * 0.12),
        lSigma = NOISE_SIGMA / (1 + bs.gEye[i] * 0.2);

      const vCN = sampleChem(bx + fx * wl, by + fy * wl, bz + fz * wl);
      const cN = vCN / (vCN + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 1, cSigma);
      const vCL = sampleChem(bx + fx * (wl * 0.5) + lx * wl, by + fy * (wl * 0.5), bz + fz * (wl * 0.5) + lz * wl);
      const cL = vCL / (vCL + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 2, cSigma);
      const vCR = sampleChem(bx + fx * (wl * 0.5) - lx * wl, by + fy * (wl * 0.5), bz + fz * (wl * 0.5) - lz * wl);
      const cR = vCR / (vCR + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 3, cSigma);
      const vCU = sampleChem(bx + fx * (wl * 0.5), clip(by + wl, 0, H - 1), bz + fz * (wl * 0.5));
      const cU = vCU / (vCU + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 4, cSigma);
      const vCD = sampleChem(bx + fx * (wl * 0.5), clip(by - wl, 0, H - 1), bz + fz * (wl * 0.5));
      const cD = vCD / (vCD + K_CHEM) + receptorNoise(bSeed, t, id * 11 + 5, cSigma);

      const vLN = sampleIrradiance(bs, bx + fx * es, by + fy * es, bz + fz * es, sunSurfApprox, shafts, meanRaw);
      const lN = vLN / (vLN + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 6, lSigma);
      const vLL = sampleIrradiance(bs, bx + lx * es, by, bz + lz * es, sunSurfApprox, shafts, meanRaw);
      const lL = vLL / (vLL + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 7, lSigma);
      const vLR = sampleIrradiance(bs, bx - lx * es, by, bz - lz * es, sunSurfApprox, shafts, meanRaw);
      const lR = vLR / (vLR + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 8, lSigma);
      const vLU = sampleIrradiance(bs, bx, clip(by + es, 0, H - 1), bz, sunSurfApprox, shafts, meanRaw);
      const lU = vLU / (vLU + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 9, lSigma);
      const vLD = sampleIrradiance(bs, bx, clip(by - es, 0, H - 1), bz, sunSurfApprox, shafts, meanRaw);
      const lD = vLD / (vLD + K_LIGHT) + receptorNoise(bSeed, t, id * 11 + 10, lSigma);

      const chemoLR = cL - cR,
        chemoUD = cU - cD,
        chemoSum = clip(cN, 0, 1);
      const lightLR = lL - lR,
        lightUD = lU - lD,
        lightSum = clip(lN, 0, 1);
      const eNorm = clip(bs.bE[i] / maxEnergyOf(bs.bMass[i]), 0, 1);
      const gCap = max(1, gutCapOfRaw(bs.bMass[i], gm.gutWeight));
      const gNorm = clip(bs.gutLen[i] / gCap, 0, 1);
      const wO = i * POLICY_LEN;
      const yawRaw = (bs.gW[wO] * chemoLR * 4.0 + bs.gW[wO + 1] * lightLR * 4.0 + bs.gW[wO + 2] * chemoSum + bs.gW[wO + 3] * 0.22) / 10;
      const pitchRaw = (bs.gW[wO + 4] * chemoUD * 4.0 + bs.gW[wO + 5] * lightUD * 4.0 + bs.gW[wO + 6] * (eNorm - 0.5) + bs.gW[wO + 7] * 0.22) / 10;
      const thrRaw = (bs.gW[wO + 8] * chemoSum * 2.0 + bs.gW[wO + 9] * lightSum * 2.0 + bs.gW[wO + 10] * (eNorm - 0.5) + bs.gW[wO + 11] * (gNorm - 0.5) + bs.gW[wO + 12] * 0.45 + bs.gW[wO + 13] * abs(chemoLR) * 3.0) / 10;
      const yawCmd = tanh(yawRaw),
        pitchCmd = tanh(pitchRaw),
        throttle = clip(0.5 + 0.5 * tanh(thrRaw), 0.12, 1.0);

      const organDrag = 1 + bs.gWhisk[i] * 0.025 + bs.gEye[i] * 0.015;
      const organMaint = bs.gWhisk[i] * 0.004 + bs.gEye[i] * 0.004;
      const torqueMax = 0.14 + gm.turnLever * 0.035;
      const yawTorque = yawCmd * torqueMax,
        pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.5, (gm.rotInertia / 10) * organDrag);
      const newVyaw = (bs.bVyaw[i] + yawTorque / Irot) * 0.65;
      const newVpitch = (bs.bVpitch[i] + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(bs.bYaw[i] + newVyaw);
      const newPitch = clip(bs.bPitch[i] + newVpitch, -1.0, 1.0);
      const ax = cos(newPitch) * cos(newYaw),
        ay = msin(newPitch),
        az = cos(newPitch) * msin(newYaw);

      const cap = gutCapOfRaw(bs.bMass[i], gm.gutWeight);
      if (bs.bCool[i] === 0 && bs.gutLen[i] < cap) {
        const mDist = bodyRadius(bs.bMass[i]) * 0.72 + gm.reach * 0.42;
        const mx = clip(round(bx + ax * mDist), 0, W - 1),
          my = clip(round(by + ay * mDist), 0, H - 1),
          mz = clip(round(bz + az * mDist), 0, L - 1);
        const reach = bodyRadius(bs.bMass[i]) + 46 + gm.reach * 0.85,
          reach2 = reach * reach;
        const jawForce = gm.jawPower * (0.85 + 0.35 * cbrt(bs.bMass[i]));

        const mouthCx = clip(mx >> 9, 0, X - 1),
          mouthCy = clip(my >> 9, 0, Y - 1),
          mouthCz = clip(mz >> 9, 0, Z - 1);
        const rx0 = mx - (mouthCx << 9) < reach && mouthCx > 0 ? mouthCx - 1 : mouthCx;
        const rx1 = ((mouthCx + 1) << 9) - mx < reach && mouthCx + 1 < X ? mouthCx + 1 : mouthCx;
        const ry0 = my - (mouthCy << 9) < reach && mouthCy > 0 ? mouthCy - 1 : mouthCy;
        const ry1 = ((mouthCy + 1) << 9) - my < reach && mouthCy + 1 < Y ? mouthCy + 1 : mouthCy;
        const rz0 = mz - (mouthCz << 9) < reach && mouthCz > 0 ? mouthCz - 1 : mouthCz;
        const rz1 = ((mouthCz + 1) << 9) - mz < reach && mouthCz + 1 < Z ? mouthCz + 1 : mouthCz;
        let fed = false;

        if (jawForce >= 5.5) {
          const gPred = bodyRadius(bs.bMass[i]) * (1.25 + 2.4 * gm.jawShare);
          outerBody: for (let iy = ry0; iy <= ry1; iy++) {
            for (let iz = rz0; iz <= rz1; iz++) {
              for (let ix = rx0; ix <= rx1; ix++) {
                let bi = cellBodyHead[ix + X * (iz + Z * iy)];
                while (bi !== -1) {
                  const dx = mx - bs.bX[bi],
                    dy = my - bs.bY[bi],
                    dz = mz - bs.bZ[bi];
                  if (bs.bId[bi] !== id && bs.bMass[bi] >= MIN_MASS && dx * dx + dy * dy + dz * dz <= reach2) {
                    const pGm = bs.bGeom[bi];
                    // Reef crevice refuge: small prey tucked close to a tall calcified reef pillar are harder for big jaws to engulf!
                    const preyColReef = bs.reefMass[colOf(bs.bX[bi], bs.bZ[bi])];
                    const inCrevice = preyColReef >= 5 && bs.bY[bi] <= reefTopYOfMass(preyColReef) + 120;
                    const creviceShield = inCrevice && bs.bMass[i] > bs.bMass[bi] * 1.5 ? 1.55 : 1.0;

                    const wPrey = projectedColonyWidth(bs, bi, ax, ay, az) * creviceShield;
                    const pTough = pGm.toughness * (1 + bs.bMass[bi] * 0.04);
                    const pBase = clip((jawForce - pTough * 0.28) / (jawForce + pTough * 0.48), 0.14, 0.92);
                    const room = cap - bs.gutLen[i];
                    const canEngulf = wPrey <= gPred && room >= bs.bMass[bi];
                    const roll = (key(bSeed, t, id * 97 + bs.bId[bi]) & 1023) / 1024;
                    const swallow = canEngulf ? 1.0 : clip(gPred / max(1, wPrey), 0.12, 1.0);
                    bs.bCool[i] = HANDLING_COOLDOWN + (canEngulf ? bs.bMass[bi] >> 1 : 1);
                    if (roll < pBase * swallow) {
                      const effPreyTox = min(7, bs.bActTox[bi] + (pGm.venomOrgan >= 0.2 ? 2 : 0));
                      const dose = chemicalDose(bs.gToxKey[bi], bs.gDetKey[i], effPreyTox, bs.bActDet[i]);
                      if (dose > 0 && (key(bSeed, t, id * 193 + bs.bId[bi] * 7) & 63) < dose) {
                        const loss = min(max(0, bs.bE[i]), dose >> 2);
                        bs.bE[i] -= loss;
                        bs.bCool[i] += 4;
                        bs.bLastRej[i] = t;
                        totalRejects++;
                        recordMacroEdge(macroGuildOfSlot(bs, bi), macroGuildOfSlot(bs, i), "venom");
                        pushEvent({
                          tick: t,
                          basin: bs.idx,
                          kind: "venom",
                          x: bs.bX[bi],
                          y: bs.bY[bi],
                          z: bs.bZ[bi],
                          x2: bs.bX[i],
                          y2: bs.bY[i],
                          z2: bs.bZ[i],
                          hue: (bs.gToxKey[bi] * 360) / 256,
                        });
                        fed = true;
                        break outerBody;
                      }
                      const pG = fineGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
                      const vG = fineGuildOf(bs.bMass[bi], bs.gRxPath[bi], bs.gRxRate[bi], bs.gToxKey[bi]);
                      const pMG = macroGuildOfSlot(bs, i),
                        vMG = macroGuildOfSlot(bs, bi);
                      const itemE = floor((17 * (64 - dose)) / 64);
                      const itemRef = min(10, 3 + (dose >> 3) + round(pGm.armorShare * 3));
                      if (canEngulf) {
                        const pmOrig = bs.bMass[bi];
                        for (let u = 0; u < pmOrig; u++) gutPush(bs, i, itemE, itemRef, 1, bs.bTp[bi]);
                        while (bs.gutLen[bi] > 0) {
                          gutPop(bs, bi);
                          if (bs.gutLen[i] < cap) gutPush(bs, i, popE, popRef, popOrig, popTp);
                          else emitSnow(bs, 0, bs.bX[bi], bs.bY[bi], bs.bZ[bi], max(1, round(popE * 0.5)), popRef, popTp);
                        }
                        bs.bMass[bi] = 0;
                        bs.bE[bi] = 0;
                        bs.gutLen[bi] = 0;
                        rebuildColonies(bs);
                        totalEngulfs++;
                        bs.bMeals[i]++;
                        bs.bLastMeal[i] = t;
                        bs.bLastEngulf[i] = t;
                        recordFineInteraction(pG, vG);
                        recordMacroEdge(pMG, vMG, "engulf");
                        pushEvent({
                          tick: t,
                          basin: bs.idx,
                          kind: "engulf",
                          x: bs.bX[i],
                          y: bs.bY[i],
                          z: bs.bZ[i],
                          radius: bodyRadius(bs.bMass[i]),
                        });
                        fed = true;
                        break outerBody;
                      } else {
                        bs.bMass[bi]--;
                        if (bs.bMass[bi] >= MIN_MASS) {
                          cacheGeom(bs, bi);
                          expelExcessGut(bs, bi);
                        } else {
                          while (bs.gutLen[bi] > 0) {
                            gutPop(bs, bi);
                            emitSnow(bs, 1, bs.bX[bi], bs.bY[bi], bs.bZ[bi], popE, popRef, popTp);
                          }
                          bs.bMass[bi] = 0;
                          bs.bE[bi] = 0;
                          rebuildColonies(bs);
                        }
                        gutPush(bs, i, itemE, itemRef, 1, bs.bTp[bi]);
                        totalNips++;
                        bs.bMeals[i]++;
                        bs.bLastMeal[i] = t;
                        recordFineInteraction(pG, vG);
                        recordMacroEdge(pMG, vMG, "nip");
                        fed = true;
                        break outerBody;
                      }
                    }
                    fed = true;
                    break outerBody;
                  }
                  bi = bodyNext[bi];
                }
              }
            }
          }
        }
        if (!fed && jawForce >= 4.5) {
          for (let si = 0; si < bs.siteCount; si++) {
            const dx = mx - bs.siteX[si],
              dy = my - bs.siteY[si],
              dz = mz - bs.siteZ[si];
            if (bs.siteMass[si] > BASAL_REFUGE && dx * dx + dy * dy + dz * dz <= reach2) {
              const pShear = clip(jawForce / (jawForce + 16), 0.14, 0.85);
              bs.bCool[i] = HANDLING_COOLDOWN;
              if ((key(bSeed, t, id * 71 + bs.siteId[si]) & 1023) < pShear * 1024) {
                bs.siteMass[si]--;
                bs.siteY[si] = round((bs.siteHeight[si] * (bs.siteMass[si] + 20)) / (bs.siteCap[si] + 20));
                gutPush(bs, i, 15, 5, 0, 1.0);
                bs.bMeals[i]++;
                bs.bLastMeal[i] = t;
              }
              fed = true;
              break;
            }
          }
        }
        if (!fed) {
          outerSnow: for (let iy = ry0; iy <= ry1; iy++) {
            for (let iz = rz0; iz <= rz1; iz++) {
              for (let ix = rx0; ix <= rx1; ix++) {
                let mi = cellMoteHead[ix + X * (iz + Z * iy)];
                while (mi !== -1) {
                  const dx = mx - bs.mX[mi],
                    dy = my - bs.mY[mi],
                    dz = mz - bs.mZ[mi];
                  if (bs.mE[mi] >= 0 && dx * dx + dy * dy + dz * dz <= reach2) {
                    const pCatch = clip(0.28 + gm.gutWeight * 0.045 + gm.jawShare * 0.25, 0.25, 0.9);
                    bs.bCool[i] = HANDLING_COOLDOWN - 2;
                    if ((key(bSeed, t, id * 53 + bs.mId[mi]) & 1023) < pCatch * 1024) {
                      gutPush(bs, i, bs.mE[mi], bs.mRef[mi], 2, bs.mTp[mi]);
                      bs.bMeals[i]++;
                      bs.bLastMeal[i] = t;
                      bs.mE[mi] = -1;
                    }
                    break outerSnow;
                  }
                  mi = moteNext[mi];
                }
              }
            }
          }
        }
      }

      const ci = cellOf(bx, by, bz);
      let uCell = bs.field.u[ci] / 5,
        vCell = bs.field.v[ci] / 5,
        wCell = bs.field.w[ci] / 5;
      for (const ed of bs.eddies) {
        const edx = bx - ed.x,
          edy = by - ed.y,
          edz = bz - ed.z;
        const d2 = edx * edx + edy * edy + edz * edz;
        if (d2 < 1400 * 1400) {
          const fall = (1 - d2 / (1400 * 1400)) * ed.strength;
          const rHor = max(40, hypot(edx, edy));
          uCell += (-edy / rHor) * fall;
          vCell += (edx / rHor) * fall * 0.85 + fall * 0.22;
        }
      }

      const mEff = max(1, bs.bMass[i] + bs.gutLen[i] * 0.5);
      const stroking = bs.bCyc[i] < bs.gDuty[i];
      const Tcycle = (22 + gm.thrustLever * 22) * cbrt(max(1, bs.bMass[i]) / 8) * throttle;
      const rawT = stroking ? Tcycle / bs.gDuty[i] : 0;
      const waterDensity = 222 - round((by / H) * 78) - round((bs.field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (gm.netDensity + 3 * bs.gutLen[i])) * 0.72, -58, 58);

      const localFloorY = reefTopYOfMass(bs.reefMass[colOf(bx, bz)]);
      const onBed = by <= localFloorY + 8;
      const chi = onBed && fBuoy < 0 ? clip(-fBuoy / 36, 0, 1) : 0;
      const tWater = (1 - chi) * rawT;

      const vxPre = bs.bVx[i] + (tWater * ax) / mEff,
        vyPre = bs.bVy[i] + (tWater * ay + fBuoy) / mEff,
        vzPre = bs.bVz[i] + (tWater * az) / mEff;
      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const ca = 0.0024 * activeDragMult * gm.frontalDrag,
        cl = 0.0032 * activeDragMult * gm.lateralDrag;
      const wx0 = vxPre - uCell,
        wy0 = vyPre - vCell,
        wz0 = vzPre - wCell;
      const sp0 = hypot(wx0, wy0, wz0),
        par = wx0 * ax + wy0 * ay + wz0 * az;
      const px0 = par * ax,
        py0 = par * ay,
        pz0 = par * az;
      const tx0 = wx0 - px0,
        ty0 = wy0 - py0,
        tz0 = wz0 - pz0;
      const dPar = 1 / (1 + (ca * sp0) / mEff),
        dPerp = 1 / (1 + (cl * sp0) / mEff);
      let nvx = uCell + (px0 * dPar + tx0 * dPerp);
      let nvy = vCell + (py0 * dPar + ty0 * dPerp);
      let nvz = wCell + (pz0 * dPar + tz0 * dPerp);

      if (by + nvy <= localFloorY) {
        let normalLoad = 0;
        if (nvy < 0) {
          normalLoad = mEff * (localFloorY - (by + nvy));
          nvy = localFloorY - by;
        }
        if (normalLoad > 0 && chi > 0) {
          const hNorm = hypot(ax, az);
          if (hNorm > 0.05) {
            const mu = 1.3 + min(0.8, gm.bedContactArea * 0.16);
            const fTrac = min(chi * rawT, mu * normalLoad);
            nvx += (fTrac * (ax / hNorm)) / mEff;
            nvz += (fTrac * (az / hNorm)) / mEff;
          }
        }
      }
      const speed = hypot(nvx, nvy, nvz);
      if (speed > 62) {
        const sc = 62 / speed;
        nvx *= sc;
        nvy *= sc;
        nvz *= sc;
      }

      let nx = bx + nvx,
        ny = by + nvy,
        nz = bz + nvz,
        finalYaw = newYaw;

      // Physical collision against vertical calcified reef canyon walls (axis-accurate X vs Z reflection!)
      const curCx = clip(bx >> 9, 0, X - 1),
        curCz = clip(bz >> 9, 0, Z - 1);
      const nextCx = clip(round(nx) >> 9, 0, X - 1),
        nextCz = clip(round(nz) >> 9, 0, Z - 1);
      const nextFloorY = reefTopYOfMass(bs.reefMass[nextCx + X * nextCz]);
      if (ny < nextFloorY) {
        if (by >= nextFloorY - 24) {
          ny = nextFloorY;
          nvy = max(0, nvy);
        } else {
          const hitX = nextCx !== curCx;
          const hitZ = nextCz !== curCz;
          if (hitX) {
            nx = bx;
            nvx = -nvx * 0.55;
            finalYaw = wrapAngle(PI - finalYaw);
          }
          if (hitZ) {
            nz = bz;
            nvz = -nvz * 0.55;
            finalYaw = wrapAngle(-finalYaw);
          }
          if (!hitX && !hitZ) {
            ny = nextFloorY;
            nvy = max(0, nvy);
          }
        }
      }

      const inAperture =
        numBasins === 3 &&
        apertureMode !== "sealed" &&
        ny >= apMinY &&
        ny <= apMaxY &&
        nz >= apMinZ &&
        nz <= apMaxZ;
      if (nx < margin) {
        if (inAperture && nvx < -1.8) {
          nsMigrateDir[i] = -1;
          nx = W - margin - 48;
        } else {
          nx = margin;
          if (nvx < 0) {
            nvx = -nvx * 0.6;
            finalYaw = wrapAngle(PI - finalYaw);
          }
        }
      } else if (nx > W - margin) {
        if (inAperture && nvx > 1.8) {
          nsMigrateDir[i] = +1;
          nx = margin + 48;
        } else {
          nx = W - margin;
          if (nvx > 0) {
            nvx = -nvx * 0.6;
            finalYaw = wrapAngle(PI - finalYaw);
          }
        }
      }
      if (ny < FLOOR_Y) {
        ny = FLOOR_Y;
        nvy = max(0, nvy);
      } else if (ny > H - 150) {
        ny = H - 150;
        nvy = -abs(nvy) * 0.25;
      }
      if (nz < 140) {
        nz = 140;
        if (nvz < 0) {
          nvz = -nvz * 0.6;
          finalYaw = wrapAngle(-finalYaw);
        }
      } else if (nz > L - 140) {
        nz = L - 140;
        if (nvz > 0) {
          nvz = -nvz * 0.6;
          finalYaw = wrapAngle(-finalYaw);
        }
      }

      const relDot = (nvx - uCell) * ax + (nvy - vCell) * ay + (nvz - wCell) * az;
      const waterWork = max(0, tWater * relDot) / 14000;
      const slipLoss = (tWater * tWater) / (26000 * (gm.thrustLever * 0.35 + 1.5));
      const turnWork = (abs(yawTorque) + abs(pitchTorque)) * Irot * 0.015;
      nsX[i] = round(nx);
      nsY[i] = round(ny);
      nsZ[i] = round(nz);
      nsVx[i] = nvx;
      nsVy[i] = nvy;
      nsVz[i] = nvz;
      nsYaw[i] = finalYaw;
      nsPitch[i] = newPitch;
      nsVyaw[i] = newVyaw;
      nsVpitch[i] = newVpitch;
      nsBurn[i] = waterWork + slipLoss + turnWork + organMaint;
    }

    // Compact eaten snow
    let keptM2 = 0;
    for (let i = 0; i < bs.snowCount; i++) {
      if (bs.mE[i] >= 0) {
        if (keptM2 !== i) {
          bs.mId[keptM2] = bs.mId[i];
          bs.mSrc[keptM2] = bs.mSrc[i];
          bs.mBorn[keptM2] = bs.mBorn[i];
          bs.mSettled[keptM2] = bs.mSettled[i];
          bs.mX[keptM2] = bs.mX[i];
          bs.mY[keptM2] = bs.mY[i];
          bs.mZ[keptM2] = bs.mZ[i];
          bs.mE[keptM2] = bs.mE[i];
          bs.mRef[keptM2] = bs.mRef[i];
          bs.mTp[keptM2] = bs.mTp[i];
        }
        keptM2++;
      }
    }
    bs.snowCount = keptM2;

    // 7. Commit movement, digestion, catabolism (with CONSERVED REEF CALCIFICATION!), death & open-cap division!
    let aliveCount = 0;
    let newbornCount = 0;
    const compAdded = new Map<number, number>();
    for (let i = 0; i < nBodies; i++) {
      if (nsValid[i] === 0 || bs.bMass[i] < MIN_MASS) continue;
      bs.bX[i] = nsX[i];
      bs.bY[i] = nsY[i];
      bs.bZ[i] = nsZ[i];
      bs.bVx[i] = nsVx[i];
      bs.bVy[i] = nsVy[i];
      bs.bVz[i] = nsVz[i];
      bs.bYaw[i] = nsYaw[i];
      bs.bPitch[i] = nsPitch[i];
      bs.bVyaw[i] = nsVyaw[i];
      bs.bVpitch[i] = nsVpitch[i];
      bs.bCyc[i] = (bs.bCyc[i] + 1) & 7;

      const gm0 = bs.bGeom[i];
      const ciCur = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
      // Obligate aerobic O2 gating: non-anoxic bodies suffer sharply reduced digestion yield in anoxic water (O2 < 24)!
      const isAnoxicOrg = gm0.catalystShare >= 0.25;
      const aerobicO2Factor = isAnoxicOrg ? 1.0 : clip(0.24 + 0.76 * (bs.o2[ciCur] / 28), 0.24, 1.0);
      if (bs.gutLen[i] > 0) {
        bs.bDig[i]++;
        if (bs.bDig[i] >= DIGESTION_PERIOD) {
          bs.bDig[i] = 0;
          gutShift(bs, i);
          const eff = clip(0.32 + gm0.gutWeight * 0.045 - popRef * 0.032, 0.14, 0.9) * aerobicO2Factor;
          const gain = popE * eff;
          bs.bE[i] = min(maxEnergyOf(bs.bMass[i]), bs.bE[i] + gain);
          const alpha = clip(gain / (gain + 26), 0.04, 0.3);
          bs.bTp[i] = bs.bTp[i] * (1 - alpha) + (popTp + 1.0) * alpha;
          const growthCap = min(MAX_MASS, max(bs.gDivM[i] + 4, 12));
          if (bs.bMass[i] < growthCap && gain >= 4 && bs.bE[i] >= TISSUE_BUILD_COST + 10) {
            bs.bMass[i]++;
            bs.bE[i] -= TISSUE_BUILD_COST;
            cacheGeom(bs, i);
            expelExcessGut(bs, i);
          } else {
            const idx3 = 3 * N + ciCur;
            bs.chem[idx3]++;
            bs.lastProdGuild[idx3] = fineGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
          }
        }
      }

      const ci = ciCur;
      const gmCur = bs.bGeom[i];
      const age = t - bs.bBorn[i];
      // Faster senescence & metabolic turnover keeps evolutionary churn alive instead of immortal homeostasis!
      const wear = age > 900 ? (age - 900) / 1100 : 0;
      const baseMaint = (bs.bMass[i] * (6.2 + bs.field.heat[ci] / 88)) / 620;
      const modMaint = gmCur.activeModules * 0.014;
      // Hypoxia stress increases maintenance burden for strict aerobes caught in anoxic caves!
      const hypoxiaMult = isAnoxicOrg ? 1.0 : 1 + clip((20 - bs.o2[ci]) / 20, 0, 1) * 0.85;
      const respCost = max(0.042, (baseMaint + modMaint + wear * 0.095 + nsBurn[i]) * hypoxiaMult);
      bs.bE[i] -= respCost;
      if (!isAnoxicOrg) bs.o2[ci] = max(1, bs.o2[ci] - respCost * 0.35);

      let massChanged = false;
      while (bs.bE[i] <= 0 && bs.bMass[i] >= MIN_MASS) {
        bs.bMass[i]--;
        bs.bE[i] += CATABOLISM_RETURN;
        // CONSERVED PHYSICAL REEF CALCIFICATION: armored/tough corpses deposit permanent reef rock directly under them!
        const calcRoll = (key(bSeed, t, bs.bId[i] * 311 + bs.bMass[i]) & 255) / 256;
        if (gmCur.calcifyShare > 0.08 && calcRoll < gmCur.calcifyShare) {
          const col = colOf(bs.bX[i], bs.bZ[i]);
          bs.reefMass[col]++;
          totalCalcified++;
          if ((t + bs.bId[i]) % 5 === 0) {
            pushEvent({
              tick: t,
              basin: bs.idx,
              kind: "calcify",
              x: bs.bX[i],
              y: reefTopYOfMass(bs.reefMass[col]),
              z: bs.bZ[i],
            });
          }
        } else {
          const idx3 = 3 * N + ci;
          bs.chem[idx3]++;
          bs.lastProdGuild[idx3] = fineGuildOf(bs.bMass[i] + 1, bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
        }
        massChanged = true;
        if (bs.bMass[i] >= MIN_MASS) {
          cacheGeom(bs, i);
          expelExcessGut(bs, i);
        }
      }
      if (bs.bMass[i] < MIN_MASS) {
        deaths++;
        let u = 0;
        while (bs.gutLen[i] > 0) {
          gutShift(bs, i);
          const r = key(bSeed, t, bs.bId[i] * 173 + u++);
          emitSnow(
            bs,
            1,
            bs.bX[i] + (r & 63) - 32,
            bs.bY[i] + ((r >>> 6) & 63) - 32,
            bs.bZ[i] + ((r >>> 12) & 63) - 32,
            popE,
            popRef,
            popTp,
          );
        }
        bs.bMass[i] = 0;
        bs.bE[i] = 0;
        continue;
      }
      if (massChanged) cacheGeom(bs, i);

      // NO LOW ARTIFICIAL POP CAP: real metabolic carrying capacity + redox + predation regulate pop up to safety memory bound!
      const projectedPop = nBodies - (i - aliveCount) + newbornCount;
      if (
        bs.bMass[i] >= bs.gDivM[i] &&
        bs.bE[i] >= 20 + bs.gDivM[i] * 1.6 &&
        projectedPop + 1 < bs.maxBodies
      ) {
        const dMass = floor(bs.bMass[i] / 2),
          pMass = bs.bMass[i] - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS) {
          const eAvail = bs.bE[i] - DIV_ENERGY_COST;
          const dE = floor(eAvail / 2);
          bs.bMass[i] = pMass;
          bs.bE[i] = min(maxEnergyOf(pMass), eAvail - dE);
          bs.bLastDiv[i] = t;
          bs.bOff[i]++;
          cacheGeom(bs, i);

          const dst = bs.maxBodies + newbornCount;
          const id = bs.bId[i];
          const r1 = key(bSeed, t, id * 257 + births);
          const r2 = key(bSeed, t, id * 521 + births);
          const r3 = key(bSeed, t, id * 773 + births);
          const r4 = key(bSeed, t, id * 1031 + births);
          const rChem = key(bSeed, t, id * 2063 + births);
          mutateChildSlot(bs, i, dst, r1, r2, r3, r4, rChem);

          bs.bMass[dst] = dMass;
          cacheGeom(bs, dst);
          bs.gutHead[dst] = 0;
          bs.gutLen[dst] = 0;
          const pCap = gutCapOfRaw(bs.bMass[i], bs.bGeom[i].gutWeight);
          const cCap = gutCapOfRaw(dMass, bs.bGeom[dst].gutWeight);
          while (bs.gutLen[i] > pCap) {
            gutPop(bs, i);
            if (bs.gutLen[dst] < cCap) gutPush(bs, dst, popE, popRef, popOrig, popTp);
            else emitSnow(bs, 0, bs.bX[i], bs.bY[i], bs.bZ[i], max(1, round(popE * 0.5)), popRef, popTp);
          }

          births++;
          const nextGen = bs.bGen[i] + 1;
          if (nextGen > maxGeneration) maxGeneration = nextGen;
          const childId = ++serial;
          const ang = ((r1 & 63) / 64) * 2 * PI;
          const cx = clip(round(bs.bX[i] + cos(ang) * 58), margin, W - margin);
          const cz = clip(round(bs.bZ[i] + msin(ang) * 46), 140, L - 140);
          const cFloor = reefTopYOfMass(bs.reefMass[colOf(cx, cz)]);
          bs.bId[dst] = childId;
          bs.bParent[dst] = id;
          bs.bFounder[dst] = bs.bFounder[i];
          bs.bGen[dst] = nextGen;
          bs.bBorn[dst] = t;
          bs.bCohort[dst] = bs.bCohort[i];
          bs.bBirthBasin[dst] = bs.idx;
          bs.bMigrated[dst] = 0;
          bs.bX[dst] = cx;
          bs.bY[dst] = clip(round(bs.bY[i] + ((r2 & 31) - 15)), cFloor, H - 160);
          bs.bZ[dst] = cz;
          bs.bVx[dst] = bs.bVx[i];
          bs.bVy[dst] = bs.bVy[i];
          bs.bVz[dst] = bs.bVz[i];
          bs.bYaw[dst] = wrapAngle(bs.bYaw[i] + 0.5);
          bs.bPitch[dst] = bs.bPitch[i];
          bs.bVyaw[dst] = 0;
          bs.bVpitch[dst] = 0;
          bs.bE[dst] = min(maxEnergyOf(dMass), dE);
          bs.bTp[dst] = bs.bTp[i];
          bs.bCool[dst] = HANDLING_COOLDOWN;
          bs.bDig[dst] = r2 % DIGESTION_PERIOD;
          bs.bCyc[dst] = r2 & 7;
          bs.bActTox[dst] = 0;
          bs.bActDet[dst] = 0;
          bs.bActRx[dst] = 0;
          bs.bLastPh[dst] = 0;
          bs.bLastMeal[dst] = -100;
          bs.bLastEngulf[dst] = -100;
          bs.bLastRej[dst] = -100;
          bs.bLastCat[dst] = -100;
          bs.bLastDiv[dst] = t;
          bs.bMeals[dst] = 0;
          bs.bOff[dst] = 0;
          bs.bCompSize[dst] = 1;
          newbornCount++;

          const rootId = bs.compRootById.get(id) ?? id;
          const addedSoFar = compAdded.get(rootId) ?? 0;
          if (bs.bCompSize[i] + addedSoFar < bs.gMaxChain[i] && ((r1 >>> 8) & 15) < bs.gStick[i]) {
            compAdded.set(rootId, addedSoFar + 1);
            bs.links.push({ aId: id, bId: childId, stretchTicks: 0, lastFlux: 0 });
            totalColonyBirths++;
            pushEvent({
              tick: t,
              basin: bs.idx,
              kind: "colony",
              x: bs.bX[i],
              y: bs.bY[i],
              z: bs.bZ[i],
              x2: bs.bX[dst],
              y2: bs.bY[dst],
              z2: bs.bZ[dst],
            });
          }
        }
      }

      const mDir = nsMigrateDir[i];
      if (aliveCount !== i) copyBodySlot(bs, i, bs, aliveCount);
      bs.migDir[aliveCount] = mDir;
      aliveCount++;
    }
    for (let k = 0; k < newbornCount; k++) {
      copyBodySlot(bs, bs.maxBodies + k, bs, aliveCount);
      bs.migDir[aliveCount] = 0;
      aliveCount++;
    }
    bs.bodyCount = aliveCount;
    rebuildColonies(bs);
  }

  function sampleHistoryPoint() {
    let totalPop = 0,
      mSum = 0,
      colCount = 0,
      modSum = 0,
      anoxCount = 0,
      toxSum = 0,
      reefTotal = 0;
    const pop: [number, number, number] = [0, 0, 0];
    const chemTotals: [number, number, number, number] = [0, 0, 0, 0];
    for (let b = 0; b < numBasins; b++) {
      const bs = basins[b];
      pop[b] = bs.bodyCount;
      totalPop += bs.bodyCount;
      for (let c = 0; c < BED_COLS; c++) reefTotal += bs.reefMass[c];
      for (let sp = 0; sp < 4; sp++) {
        let s = 0;
        const off = sp * N;
        for (let i = 0; i < N; i++) s += bs.chem[off + i];
        chemTotals[sp] += s;
      }
      for (let i = 0; i < bs.bodyCount; i++) {
        mSum += bs.bMass[i];
        modSum += bs.bPlan[i].length;
        if (bs.bCompSize[i] >= 2) colCount++;
        if (bs.bGeom[i].catalystShare >= 0.25) anoxCount++;
        toxSum += bs.gToxLoad[i];
      }
    }
    history.push({
      day: t / DAY,
      pop,
      totalPop,
      meanMass: totalPop > 0 ? mSum / totalPop : 0,
      colonyFrac: totalPop > 0 ? colCount / totalPop : 0,
      meanModules: totalPop > 0 ? modSum / totalPop : 0,
      reefTotal,
      anoxicShare: totalPop > 0 ? anoxCount / totalPop : 0,
      meanToxin: totalPop > 0 ? toxSum / totalPop : 0,
      chemTotals,
    });
    if (history.length > 240) history.shift();
  }
  sampleHistoryPoint();

  function step() {
    t++;
    const sSky = sky(t + originTick, "ocean");
    const climateMult = climatePulse === "volcanic" ? 0.35 : climatePulse === "bloom" ? 1.45 : 1.0;
    const wave = 1.0 + 0.16 * msin((2 * PI * t) / (18 * DAY)) + 0.10 * cos((2 * PI * t) / (55 * DAY));
    const totalTickPhotons = max(0, round(sSky.sun * 0.44 * wave * climateMult)) * numBasins * BED_COLS;
    for (let b = 0; b < numBasins; b++) basinWts[b] = basins[b].profile.lightWeight;
    apportionNoAlloc(totalTickPhotons, basinWts, numBasins, basinPh, basinRem, t % numBasins);

    const { shafts, meanRaw } = computeShaftNormalization(t);
    for (let b = 0; b < numBasins; b++) {
      stepBasin(basins[b], basinPh[b], shafts, meanRaw);
    }

    // Atomic conserved migration between basins
    if (numBasins === 3 && apertureMode !== "sealed") {
      const staging: Array<{ srcB: number; srcIdx: number; dstB: number }> = [];
      for (let b = 0; b < 3; b++) {
        const bs = basins[b];
        for (let i = 0; i < bs.bodyCount; i++) {
          const dir = bs.migDir[i];
          if (dir !== 0) {
            const dstB = (b + (dir > 0 ? 1 : 2)) % 3;
            staging.push({ srcB: b, srcIdx: i, dstB });
          }
        }
      }
      if (staging.length > 0) {
        const moved = new Set<string>();
        for (const m of staging) {
          const src = basins[m.srcB],
            dst = basins[m.dstB];
          if (dst.bodyCount < dst.maxBodies - 4) {
            const di = dst.bodyCount++;
            copyBodySlot(src, m.srcIdx, dst, di);
            dst.bMigrated[di] = 1;
            const dFloor = reefTopYOfMass(dst.reefMass[colOf(dst.bX[di], dst.bZ[di])]);
            if (dst.bY[di] < dFloor) dst.bY[di] = dFloor;
            moved.add(`${m.srcB}:${m.srcIdx}`);
            totalMigrations++;
            pushEvent({
              tick: t,
              basin: m.dstB,
              kind: "migrate",
              x: dst.bX[di],
              y: dst.bY[di],
              z: dst.bZ[di],
            });
          } else {
            src.bX[m.srcIdx] = src.migDir[m.srcIdx] > 0 ? W - margin : margin;
            src.bVx[m.srcIdx] = -src.bVx[m.srcIdx] * 0.5;
          }
        }
        for (let b = 0; b < 3; b++) {
          const bs = basins[b];
          let kept = 0;
          for (let i = 0; i < bs.bodyCount; i++) {
            if (moved.has(`${b}:${i}`)) continue;
            if (kept !== i) copyBodySlot(bs, i, bs, kept);
            kept++;
          }
          bs.bodyCount = kept;
          rebuildColonies(bs);
        }
      }
    }

    if (t % 48 === 0) {
      lastMatterResidual = globalMatter() - TOTAL_MATTER;
      sampleHistoryPoint();
    }
  }

  function check() {
    const m = globalMatter();
    lastMatterResidual = m - TOTAL_MATTER;
    if (m !== TOTAL_MATTER) throw new Error(`Matter conservation error at t=${t}: ${m} !== ${TOTAL_MATTER}`);
    for (const bs of basins) {
      for (let i = 0; i < bs.bodyCount; i++) {
        const cap = gutCapOfRaw(bs.bMass[i], bs.bGeom[i].gutWeight);
        if (bs.gutLen[i] > cap) throw new Error(`Gut overflow at t=${t} on body ${bs.bId[i]}: ${bs.gutLen[i]} > ${cap}`);
        if (bs.bMass[i] < MIN_MASS) throw new Error(`Invalid live mass at t=${t} on body ${bs.bId[i]}`);
      }
      for (let i = 0; i < 4 * N; i++) if (bs.chem[i] < 0) throw new Error(`Negative chem at t=${t}`);
      for (let i = 0; i < BED_COLS; i++) {
        if (bs.bedSediment[i] < 0) throw new Error(`Negative sediment at t=${t}`);
        if (bs.reefMass[i] < 0) throw new Error(`Negative reefMass at t=${t}`);
      }
    }
    return true;
  }

  // ==================== CONSERVED INTERACTIVE SANDBOX TOOLS ====================

  function stirUpwelling(basinIdx: number, x: number, y: number, z: number): number {
    const bs = basins[clip(basinIdx, 0, numBasins - 1)];
    const col = colOf(round(x), round(z));
    let lifted = 0;
    const want = 10;
    const colsToCheck = [col, max(0, col - 1), min(BED_COLS - 1, col + 1), max(0, col - X), min(BED_COLS - 1, col + X)];
    for (const c of colsToCheck) {
      while (lifted < want && bs.bedSediment[c] > 0) {
        bs.bedSediment[c]--;
        const r = key(seed, t, serial + lifted * 29 + c);
        if (lifted < 7) {
          emitSnow(
            bs,
            2,
            clip(x + ((r & 255) - 128), 64, W - 64),
            clip(y + (((r >>> 8) & 127) - 64), FLOOR_Y + 40, H - 140),
            clip(z + (((r >>> 16) & 255) - 128), 140, L - 140),
            20,
            2,
            1.0,
          );
        } else {
          const ci = cellOf(round(x), round(y), round(z));
          bs.chem[ci]++;
        }
        lifted++;
      }
      if (lifted >= want) break;
    }
    return lifted;
  }

  function triggerEddy(basinIdx: number, x: number, y: number, z: number, strength = 24): number {
    const bs = basins[clip(basinIdx, 0, numBasins - 1)];
    bs.eddies.push({ x: clip(x, margin, W - margin), y: clip(y, FLOOR_Y, H - 150), z: clip(z, 140, L - 140), strength, ttl: 70 });
    if (bs.eddies.length > 6) bs.eddies.shift();
    pushEvent({ tick: t, basin: bs.idx, kind: "eddy", x, y, z, radius: 520 });
    // Eddy also erodes up to 2 conserved units off a tall calcified reef spire right beneath it!
    const col = colOf(round(x), round(z));
    const erode = min(2, bs.reefMass[col]);
    if (erode > 0) {
      bs.reefMass[col] -= erode;
      bs.bedSediment[col] += erode;
    }
    return stirUpwelling(bs.idx, x, y, z);
  }

  function spliceOrganism(basinIdx: number, bodyId: number, patch: BioscapeSplicePatch): boolean {
    const bs = basins[clip(basinIdx, 0, numBasins - 1)];
    const i = bs.slotById.get(bodyId);
    if (i === undefined || bs.bMass[i] < MIN_MASS) return false;
    if (patch.divMassDelta) bs.gDivM[i] = max(4, clip(bs.gDivM[i] + patch.divMassDelta, 4, 64) & ~1);
    if (patch.stickProbDelta) bs.gStick[i] = clip(bs.gStick[i] + patch.stickProbDelta, 0, 15);
    if (patch.toxinLoadDelta) bs.gToxLoad[i] = clip(bs.gToxLoad[i] + patch.toxinLoadDelta, 0, 7);
    if (patch.detoxLoadDelta) bs.gDetLoad[i] = clip(bs.gDetLoad[i] + patch.detoxLoadDelta, 0, 7);
    if (patch.rxRateDelta) bs.gRxRate[i] = clip(bs.gRxRate[i] + patch.rxRateDelta, 0, 3);
    if (patch.rxPathNext) bs.gRxPath[i] = (bs.gRxPath[i] + 1) % EXERGONIC_PAIRS.length;
    if (patch.flipToxinBit !== undefined) bs.gToxKey[i] ^= 1 << (patch.flipToxinBit & 7);
    if (patch.flipDetoxBit !== undefined) bs.gDetKey[i] ^= 1 << (patch.flipDetoxBit & 7);

    // Structural Body-Plan Splicing!
    if (patch.addModuleRole) {
      const plan = cloneBodyPlan(bs.bPlan[i]);
      if (plan.length < MAX_PLAN_MODULES) {
        const parent = plan.length > 1 ? plan.length - 1 : 0;
        const sym = patch.addModuleRole === "photo" || patch.addModuleRole === "armor" ? "radial4" : "bilateral";
        plan.push({
          parent,
          sym,
          angle: patch.addModuleRole === "jaw" ? 1 : 4,
          aspect: patch.addModuleRole === "photo" || patch.addModuleRole === "armor" ? 6 : 3,
          role: patch.addModuleRole,
          activateMass: 1,
        });
      } else {
        plan[plan.length - 1].role = patch.addModuleRole;
        plan[plan.length - 1].activateMass = 1;
      }
      bs.bPlan[i] = plan;
    }
    if (patch.cycleSymmetry) {
      const plan = cloneBodyPlan(bs.bPlan[i]);
      for (let m = 1; m < plan.length; m++) {
        const curIdx = ALL_SYMS.indexOf(plan[m].sym);
        plan[m].sym = ALL_SYMS[(curIdx + 1) % ALL_SYMS.length];
      }
      bs.bPlan[i] = plan;
    }
    if (patch.boostRole) {
      const plan = cloneBodyPlan(bs.bPlan[i]);
      const targetIdx = plan.length > 1 ? 1 : 0;
      plan[targetIdx].role = patch.boostRole;
      plan[targetIdx].activateMass = 1;
      bs.bPlan[i] = plan;
    }

    cacheGeom(bs, i);
    expelExcessGut(bs, i);
    return true;
  }

  function cloneOrganism(basinIdx: number, bodyId: number): number | null {
    const bs = basins[clip(basinIdx, 0, numBasins - 1)];
    const i = bs.slotById.get(bodyId);
    if (i === undefined || bs.bodyCount >= bs.maxBodies - 12) return null;
    const need = max(MIN_MASS, bs.bMass[i]);
    let avail = 0;
    for (let c = 0; c < BED_COLS; c++) avail += bs.bedSediment[c];
    for (let c = 0; c < N; c++) avail += bs.chem[c];
    if (avail < need) return null;

    let rem = need;
    const col0 = colOf(bs.bX[i], bs.bZ[i]);
    for (let k = 0; k < BED_COLS && rem > 0; k++) {
      const c = (col0 + k) % BED_COLS;
      const take = min(rem, bs.bedSediment[c]);
      bs.bedSediment[c] -= take;
      rem -= take;
    }
    for (let c = 0; c < N && rem > 0; c++) {
      const take = min(rem, bs.chem[c]);
      bs.chem[c] -= take;
      rem -= take;
    }

    const g = extractGenome(bs, i);
    const dst = bs.bodyCount++;
    const newId = ++serial;
    const r = key(seed, t, newId * 97);
    const nx = clip(bs.bX[i] + ((r & 255) - 128), margin, W - margin);
    const ny = clip(bs.bY[i] + (((r >>> 8) & 127) - 64), FLOOR_Y, H - 160);
    const nz = clip(bs.bZ[i] + (((r >>> 16) & 255) - 128), 140, L - 140);
    writeBodyFromGenome(
      bs,
      dst,
      g,
      need,
      newId,
      nx,
      ny,
      nz,
      wrapAngle(bs.bYaw[i] + 0.6),
      bs.bCohort[i],
      min(maxEnergyOf(need), max(48, bs.bE[i])),
      bs.idx,
    );
    bs.bFounder[dst] = bs.bFounder[i];
    bs.bParent[dst] = bs.bId[i];
    bs.bGen[dst] = bs.bGen[i];
    rebuildColonies(bs);
    return newId;
  }

  function snapshotCohort(label: string): BioscapeCohortSnapshot {
    const all: Array<{ b: number; i: number }> = [];
    let mSum = 0,
      gSum = 0;
    for (let b = 0; b < numBasins; b++) {
      const bs = basins[b];
      for (let i = 0; i < bs.bodyCount; i++) {
        all.push({ b, i });
        mSum += bs.bMass[i];
        gSum += bs.bGen[i];
      }
    }
    const samples: BioscapeCohortSample[] = [];
    if (all.length > 0) {
      const want = min(28, all.length);
      for (let k = 0; k < want; k++) {
        const pick = all[floor((k * all.length) / want)];
        const bs = basins[pick.b];
        samples.push({
          mass: max(MIN_MASS, bs.bMass[pick.i]),
          genome: cloneGenome(extractGenome(bs, pick.i)),
        });
      }
    }
    return {
      label,
      day: t / DAY,
      tick: t,
      meanMass: all.length > 0 ? mSum / all.length : 0,
      meanGen: all.length > 0 ? gSum / all.length : 0,
      samples,
    };
  }

  function bodyViews(): BioscapeBodyView[] {
    const out: BioscapeBodyView[] = [];
    for (const bs of basins) {
      for (let i = 0; i < bs.bodyCount; i++) {
        const gm = bs.bGeom[i];
        const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
        out.push({
          id: bs.bId[i],
          basin: bs.idx,
          slot: i,
          x: bs.bX[i],
          y: bs.bY[i],
          z: bs.bZ[i],
          vx: bs.bVx[i],
          vy: bs.bVy[i],
          vz: bs.bVz[i],
          yaw: bs.bYaw[i],
          pitch: bs.bPitch[i],
          vyaw: bs.bVyaw[i],
          vpitch: bs.bVpitch[i],
          mass: bs.bMass[i],
          divMass: bs.gDivM[i],
          energy: bs.bE[i],
          maxEnergy: maxEnergyOf(bs.bMass[i]),
          gutLen: bs.gutLen[i],
          gutCap: gutCapOfRaw(bs.bMass[i], gm.gutWeight),
          tp: bs.bTp[i],
          generation: bs.bGen[i],
          born: bs.bBorn[i],
          founderId: bs.bFounder[i],
          cohortTag: bs.bCohort[i],
          cycleTick: bs.bCyc[i],
          stroking: bs.bCyc[i] < bs.gDuty[i],
          lastPhotons: bs.bLastPh[i],
          lastMeal: bs.bLastMeal[i],
          lastEngulf: bs.bLastEngulf[i],
          lastReject: bs.bLastRej[i],
          lastCatalysis: bs.bLastCat[i],
          meals: bs.bMeals[i],
          offspring: bs.bOff[i],
          compSize: bs.bCompSize[i],
          toxinLoad: bs.gToxLoad[i],
          detoxLoad: bs.gDetLoad[i],
          activeTox: bs.bActTox[i],
          activeDet: bs.bActDet[i],
          toxinKey: bs.gToxKey[i],
          detoxKey: bs.gDetKey[i],
          rxPath: bs.gRxPath[i],
          rxRate: bs.gRxRate[i],
          activeRx: bs.bActRx[i],
          stickProb: bs.gStick[i],
          maxChain: bs.gMaxChain[i],
          whiskerLen: bs.gWhisk[i],
          eyeSize: bs.gEye[i],
          duty: bs.gDuty[i],
          localO2: bs.o2[ci],
          plan: bs.bPlan[i],
          geom: gm,
          migrated: bs.bMigrated[i] === 1,
          birthBasin: bs.bBirthBasin[i],
        });
      }
    }
    return out;
  }

  function getDetailedBody(bodyId: number): BioscapeBodyDetail | null {
    for (const bs of basins) {
      const i = bs.slotById.get(bodyId);
      if (i === undefined) continue;
      const gm = bs.bGeom[i];
      const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
      const gInfo = classifyGuild(gm, bs.bCompSize[i], bs.gRxRate[i], bs.bMass[i]);
      return {
        id: bs.bId[i],
        basin: bs.idx,
        slot: i,
        x: bs.bX[i],
        y: bs.bY[i],
        z: bs.bZ[i],
        vx: bs.bVx[i],
        vy: bs.bVy[i],
        vz: bs.bVz[i],
        yaw: bs.bYaw[i],
        pitch: bs.bPitch[i],
        vyaw: bs.bVyaw[i],
        vpitch: bs.bVpitch[i],
        mass: bs.bMass[i],
        divMass: bs.gDivM[i],
        energy: bs.bE[i],
        maxEnergy: maxEnergyOf(bs.bMass[i]),
        gutLen: bs.gutLen[i],
        gutCap: gutCapOfRaw(bs.bMass[i], gm.gutWeight),
        tp: bs.bTp[i],
        generation: bs.bGen[i],
        born: bs.bBorn[i],
        founderId: bs.bFounder[i],
        cohortTag: bs.bCohort[i],
        cycleTick: bs.bCyc[i],
        stroking: bs.bCyc[i] < bs.gDuty[i],
        lastPhotons: bs.bLastPh[i],
        lastMeal: bs.bLastMeal[i],
        lastEngulf: bs.bLastEngulf[i],
        lastReject: bs.bLastRej[i],
        lastCatalysis: bs.bLastCat[i],
        meals: bs.bMeals[i],
        offspring: bs.bOff[i],
        compSize: bs.bCompSize[i],
        toxinLoad: bs.gToxLoad[i],
        detoxLoad: bs.gDetLoad[i],
        activeTox: bs.bActTox[i],
        activeDet: bs.bActDet[i],
        toxinKey: bs.gToxKey[i],
        detoxKey: bs.gDetKey[i],
        rxPath: bs.gRxPath[i],
        rxRate: bs.gRxRate[i],
        activeRx: bs.bActRx[i],
        stickProb: bs.gStick[i],
        maxChain: bs.gMaxChain[i],
        whiskerLen: bs.gWhisk[i],
        eyeSize: bs.gEye[i],
        duty: bs.gDuty[i],
        localO2: bs.o2[ci],
        plan: bs.bPlan[i],
        geom: gm,
        migrated: bs.bMigrated[i] === 1,
        birthBasin: bs.bBirthBasin[i],
        guildName: gInfo.name,
        guildCategory: gInfo.category,
        enzymeLabel: enzymeLabelOf(bs.gRxPath[i], bs.gRxRate[i]),
        partnerIds: [...(bs.adjById.get(bodyId) ?? [])],
      };
    }
    return null;
  }

  function metrics() {
    let totalPop = 0,
      totalBiomass = 0,
      mSum = 0,
      gSum = 0,
      toxSum = 0,
      detSum = 0,
      rxSum = 0,
      colCount = 0,
      modSum = 0,
      reefTotal = 0,
      o2Sum = 0,
      anoxCount = 0;
    const perBasinPop: number[] = [];
    const chemTotals: [number, number, number, number] = [0, 0, 0, 0];
    const nodeCounts = new Int32Array(6);
    const nodeBiomass = new Int32Array(6);
    const symCounts = new Map<string, number>();

    for (const bs of basins) {
      perBasinPop.push(bs.bodyCount);
      totalPop += bs.bodyCount;
      for (let c = 0; c < BED_COLS; c++) reefTotal += bs.reefMass[c];
      for (let i = 0; i < N; i++) o2Sum += bs.o2[i];
      for (let sp = 0; sp < 4; sp++) {
        let s = 0;
        const off = sp * N;
        for (let i = 0; i < N; i++) s += bs.chem[off + i];
        chemTotals[sp] += s;
      }
      for (let i = 0; i < bs.bodyCount; i++) {
        const gm = bs.bGeom[i];
        totalBiomass += bs.bMass[i];
        mSum += bs.bMass[i];
        gSum += bs.bGen[i];
        modSum += bs.bPlan[i].length;
        toxSum += bs.gToxLoad[i];
        detSum += bs.gDetLoad[i];
        rxSum += bs.gRxRate[i];
        if (bs.bCompSize[i] >= 2) colCount++;
        if (gm.catalystShare >= 0.25) anoxCount++;
        symCounts.set(gm.symmetryFamily, (symCounts.get(gm.symmetryFamily) ?? 0) + 1);
        const gi = macroGuildOfSlot(bs, i);
        nodeCounts[gi]++;
        nodeBiomass[gi] += bs.bMass[i];
      }
    }

    const { q, qNull } = computeNewmanModularity(realEdgeCounts, seed);
    const foodWebNodes: BioscapeFoodWebNode[] = MACRO_GUILDS.map((mg) => ({
      id: mg.index,
      name: mg.name,
      short: mg.short,
      color: mg.color,
      count: nodeCounts[mg.index],
      biomass: nodeBiomass[mg.index],
    }));
    const foodWebEdges = [...macroEdges.values()].sort((a, b) => b.weight - a.weight).slice(0, 18);

    return {
      t,
      day: t / DAY,
      preset,
      totalPop,
      totalBiomass,
      perBasinPop,
      meanMass: totalPop > 0 ? mSum / totalPop : 0,
      meanGen: totalPop > 0 ? gSum / totalPop : 0,
      meanModules: totalPop > 0 ? modSum / totalPop : 0,
      morphFamilies: symCounts.size,
      maxGeneration,
      colonyFrac: totalPop > 0 ? colCount / totalPop : 0,
      anoxicShare: totalPop > 0 ? anoxCount / totalPop : 0,
      meanO2: o2Sum / max(1, numBasins * N),
      reefTotal,
      totalCalcified,
      meanToxinLoad: totalPop > 0 ? toxSum / totalPop : 0,
      meanDetoxLoad: totalPop > 0 ? detSum / totalPop : 0,
      meanRxRate: totalPop > 0 ? rxSum / totalPop : 0,
      totalMigrations,
      totalReactions,
      totalEngulfs,
      totalNips,
      totalRejects,
      totalColonyBirths,
      modularityQ: q,
      modularityQNull: qNull,
      births,
      deaths,
      totalMatter: TOTAL_MATTER,
      matterResidual: lastMatterResidual,
      chemTotals,
      foodWebNodes,
      foodWebEdges,
      apertureMode,
      climatePulse,
      mutationRegime,
      sun: sky(t + originTick, "ocean").sun,
    };
  }

  function cohortBiomass(tag: number): number {
    let s = 0;
    for (const bs of basins) for (let i = 0; i < bs.bodyCount; i++) if (bs.bCohort[i] === tag) s += bs.bMass[i];
    return s;
  }

  function cohortCount(tag: number): number {
    let s = 0;
    for (const bs of basins) for (let i = 0; i < bs.bodyCount; i++) if (bs.bCohort[i] === tag) s++;
    return s;
  }

  return {
    step,
    check,
    matter: globalMatter,
    metrics,
    bodyViews,
    getDetailedBody,
    basins,
    recentEvents,
    history,
    stirUpwelling,
    triggerEddy,
    spliceOrganism,
    cloneOrganism,
    snapshotCohort,
    cohortBiomass,
    cohortCount,
    setApertureMode(m: ApertureMode) { apertureMode = isSingleBasin ? "sealed" : m; },
    setClimatePulse(c: ClimatePulse) { climatePulse = c; },
    setMutationRegime(r: MutationRegime) { mutationRegime = r; },
    get apertureMode() { return apertureMode; },
    get climatePulse() { return climatePulse; },
    get mutationRegime() { return mutationRegime; },
    get t() { return t; },
    get totalMatter() { return TOTAL_MATTER; },
    get numBasins() { return numBasins; },
    get preset() { return preset; },
    get seed() { return seed; },
  };
}

/** Incremental non-blocking paired slot-swapped E1-Direct Era Duel runner. */
export function createEraDuelRunner(
  seed: number,
  snapA: BioscapeCohortSnapshot,
  snapB: BioscapeCohortSnapshot,
  ticks = 2 * DAY,
) {
  const nEach = min(24, snapA.samples.length, snapB.samples.length);
  const sampleEvery = max(32, floor(ticks / 20));
  const buildHalf = (swapped: boolean) => {
    const founders: Array<{ slotIdx: number; cohortTag: number; mass: number; genome: BioscapeGenome }> = [];
    for (let k = 0; k < nEach; k++) {
      const mA = min(snapA.samples[k].genome.divMass - 1, 6);
      const mB = min(snapB.samples[k].genome.divMass - 1, 6);
      const mMatch = max(2, min(mA, mB));
      if (!swapped) {
        founders.push({ slotIdx: k * 2, cohortTag: +1, mass: mMatch, genome: cloneGenome(snapA.samples[k].genome) });
        founders.push({ slotIdx: k * 2 + 1, cohortTag: -1, mass: mMatch, genome: cloneGenome(snapB.samples[k].genome) });
      } else {
        founders.push({ slotIdx: k * 2, cohortTag: -1, mass: mMatch, genome: cloneGenome(snapB.samples[k].genome) });
        founders.push({ slotIdx: k * 2 + 1, cohortTag: +1, mass: mMatch, genome: cloneGenome(snapA.samples[k].genome) });
      }
    }
    return bioscape(seed, { singleBasin: true, noMutation: true, customFounders: founders });
  };

  let halfIdx = 0;
  let stepInHalf = 0;
  let arena = nEach > 0 ? buildHalf(false) : null;
  const hTimeline: Array<Array<{ day: number; shareA: number; popA: number; popB: number }>> = [[], []];
  const hShares = [0.5, 0.5];
  const hMassA = [0, 0];
  const hMassB = [0, 0];
  let finalFrame: EraDuelResult["finalFrame"] = [];
  let done = nEach === 0;

  function stepChunk(maxSteps: number): { done: boolean; progress: number; result?: EraDuelResult } {
    if (done || !arena) {
      return {
        done: true,
        progress: 1,
        result: {
          labelA: snapA.label,
          labelB: snapB.label,
          shareA: 0.5 * (hShares[0] + hShares[1]),
          shareSwap1: hShares[0],
          shareSwap2: hShares[1],
          massA: hMassA[0] + hMassA[1],
          massB: hMassB[0] + hMassB[1],
          timeline: hTimeline[0].map((pt, idx) => ({
            day: pt.day,
            shareA: 0.5 * (pt.shareA + (hTimeline[1][idx]?.shareA ?? pt.shareA)),
            popA: round(0.5 * (pt.popA + (hTimeline[1][idx]?.popA ?? pt.popA))),
            popB: round(0.5 * (pt.popB + (hTimeline[1][idx]?.popB ?? pt.popB))),
          })),
          finalFrame,
        },
      };
    }
    let steps = 0;
    while (steps < maxSteps && !done) {
      arena.step();
      stepInHalf++;
      steps++;
      if (stepInHalf % sampleEvery === 0 || stepInHalf === ticks) {
        const mA = arena.cohortBiomass(+1),
          mB = arena.cohortBiomass(-1);
        hTimeline[halfIdx].push({
          day: stepInHalf / DAY,
          shareA: mA + mB > 0 ? mA / (mA + mB) : 0.5,
          popA: arena.cohortCount(+1),
          popB: arena.cohortCount(-1),
        });
      }
      if (stepInHalf >= ticks) {
        arena.check();
        const mA = arena.cohortBiomass(+1),
          mB = arena.cohortBiomass(-1);
        hShares[halfIdx] = mA + mB > 0 ? mA / (mA + mB) : 0.5;
        hMassA[halfIdx] = mA;
        hMassB[halfIdx] = mB;
        if (halfIdx === 0) {
          finalFrame = arena.bodyViews().map((v) => ({
            x: v.x / W,
            y: v.y / H,
            r: bodyRadius(v.mass),
            cohort: (v.cohortTag >= 0 ? 1 : -1) as 1 | -1,
            jaw: v.geom.jawShare,
          }));
          halfIdx = 1;
          stepInHalf = 0;
          arena = buildHalf(true);
        } else {
          done = true;
        }
      }
    }
    const progress = done ? 1 : (halfIdx * ticks + stepInHalf) / (2 * ticks);
    return done ? stepChunk(0) : { done: false, progress };
  }
  return { stepChunk };
}

export function runEraDuel(
  seed: number,
  snapA: BioscapeCohortSnapshot,
  snapB: BioscapeCohortSnapshot,
  ticks = 2 * DAY,
): EraDuelResult {
  const runner = createEraDuelRunner(seed, snapA, snapB, ticks);
  let out = runner.stepChunk(ticks * 2 + 10);
  while (!out.done) out = runner.stepChunk(ticks * 2 + 10);
  return out.result!;
}

export { ALL_ROLES, ALL_SYMS };
