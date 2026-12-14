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
  buildBodyGeometry,
  type BodyGeometry,
  type MorphGenome,
  type TissueMix,
} from "../morph/geometry.ts";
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

export type BioscapePreset =
  | "gaia_reef"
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
export const DIV_ENERGY_COST = 8;
export const HANDLING_COOLDOWN = 4;
export const DIGESTION_PERIOD = 2;
export const Q_LIGHT = 115;

const BED_COLS = X * Z;
const MAX_SITES = 48;
const MAX_GUT_PER_BODY = 256;
const GUT_MASK = MAX_GUT_PER_BODY - 1;
const MAX_EMITTERS = 8192;
const MAX_BODIES_BASIN = 640;
const MAX_SNOW_BASIN = 4096;
const POP_CAP_BASIN = 96;

const round = Math.round;
const { cos, sin: msin, hypot, abs, max, min, PI, floor, exp, tanh, cbrt, log2 } = Math;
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
}

export const BIOSCAPE_PROFILES: readonly [
  BioscapeBasinProfile,
  BioscapeBasinProfile,
  BioscapeBasinProfile,
] = [
  {
    name: "Sunlit Reef",
    subtitle: "Bright turquoise shallows · 46% light",
    biome: "sunlit",
    lightWeight: 46,
    tempOffset: -24,
    turbidity: 0.88,
    mineralRate: 3,
  },
  {
    name: "Warm Lagoon",
    subtitle: "Thermal kelp garden · 34% light",
    biome: "lagoon",
    lightWeight: 34,
    tempOffset: +42,
    turbidity: 1.12,
    mineralRate: 4,
  },
  {
    name: "Deep Basin",
    subtitle: "Mineral-rich twilight · 20% light",
    biome: "deep",
    lightWeight: 20,
    tempOffset: -12,
    turbidity: 1.38,
    mineralRate: 6,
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
  gaia_reef: {
    label: "3-Basin Gaia Reef",
    short: "All 5 Breakthroughs",
    blurb:
      "Full 40-round synthesis: sub-cell chemotaxis, 1..128 gape giants & stolon colonies, C0..C3 catalytic chemistry, 8-bit venom arms race, and 3 interconnected reef basins.",
    defaultAperture: "narrow",
    defaultMutation: "normal",
  },
  giant_colonies: {
    label: "Giant Colony Wars",
    short: "R28 Gape & Stolons",
    blurb:
      "Broad founder size & colonial stickiness seed rapid engulf-vs-nip warfare between apex leviathans and stolon-linked multicellular chains.",
    defaultAperture: "narrow",
    defaultMutation: "normal",
  },
  venom_queen: {
    label: "Venom Red Queen",
    short: "R32 Lock-and-Key",
    blurb:
      "High chemical turnover & hyper-evolution drive rapid 8-bit toxin/detox escalation, bite rejections, and shifting chemical tribes.",
    defaultAperture: "wide",
    defaultMutation: "hyper",
  },
  catalytic_soup: {
    label: "Catalytic Bloom",
    short: "R31 C0..C3 Web",
    blurb:
      "Rich multi-species stoichiometric pools (C0..C3) kick off vigorous enzyme cross-feeding and dense catalytic food webs.",
    defaultAperture: "narrow",
    defaultMutation: "normal",
  },
  island_divergence: {
    label: "Sealed Islands → Invasion",
    short: "R39 Allopatric Split",
    blurb:
      "Basin apertures start SEALED so Sunlit Reef, Warm Lagoon, and Deep Basin diverge independently — flip the gates open whenever you're ready for an invasion!",
    defaultAperture: "sealed",
    defaultMutation: "normal",
  },
};

const T_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [1, 2], [1, 3], [1, 4],
  [2, 3], [2, 4], [3, 4],
];

export interface BioscapeGenome extends MorphGenome {
  whiskerLen: number;
  eyeSize: number;
  stickProb: number; // 0..15 (R28 stolon attachment probability)
  maxChain: number; // 3..10 (R28 max stolon component size)
  w: number[];
  rxPath: number;
  rxRate: number;
  toxinKey: number;
  detoxKey: number;
  toxinLoad: number;
  detoxLoad: number;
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
  label?: string;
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
  budN: number;
  angle: number;
  aspect: number;
  axialBias: number;
  duty: number;
  ax: TissueMix;
  lat: TissueMix;
  photo: number;
  jaw: number;
  gut: number;
  fin: number;
  vac: number;
  migrated: boolean;
  birthBasin: number;
}

export interface BioscapeBodyDetail extends BioscapeBodyView {
  geom: BodyGeometry;
  guildName: string;
  guildCategory: "phototroph" | "predator" | "grazer" | "catalytic" | "colonial" | "mixotroph";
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
  meanToxin: number;
  meanDetox: number;
  meanRxRate: number;
  guildEntropy: number;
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
  boostTissue?: keyof TissueMix;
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

export function gutCapOfRaw(mass: number, gutSum: number): number {
  if (mass < MIN_MASS) return 0;
  return min(MAX_GUT_PER_BODY, 2 + floor((mass * gutSum) / 8));
}

export function classifyGuild(v: {
  mass: number;
  photo: number;
  jaw: number;
  rxRate: number;
  toxinLoad: number;
  compSize: number;
  tp: number;
}): {
  index: number;
  name: string;
  short: string;
  category: BioscapeBodyDetail["guildCategory"];
  color: string;
} {
  if (v.jaw >= 6 && v.mass >= 14) {
    return { index: 0, name: "Apex Leviathan", short: "Leviathan", category: "predator", color: "#ff6b6b" };
  }
  if (v.jaw >= 5) {
    return {
      index: 1,
      name: v.toxinLoad >= 4 ? "Venom Hunter" : "Reef Hunter",
      short: "Hunter",
      category: "predator",
      color: "#ff9f59",
    };
  }
  if (v.compSize >= 2) {
    return { index: 2, name: "Stolon Colony", short: "Colony", category: "colonial", color: "#5cf2c7" };
  }
  if (v.rxRate >= 2 && v.photo < 6) {
    return { index: 3, name: "Catalytic Alchemist", short: "Catalyst", category: "catalytic", color: "#c084fc" };
  }
  if (v.photo >= 6) {
    return {
      index: 4,
      name: v.toxinLoad >= 4 ? "Toxic Phototroph" : "Sunlit Phototroph",
      short: "Phototroph",
      category: "phototroph",
      color: "#3ee88a",
    };
  }
  return { index: 5, name: "Plume Mixotroph", short: "Mixotroph", category: "mixotroph", color: "#58c4ff" };
}

export const MACRO_GUILDS: ReadonlyArray<{ index: number; name: string; short: string; color: string }> = [
  { index: 0, name: "Apex Leviathan", short: "Leviathan", color: "#ff6b6b" },
  { index: 1, name: "Reef Hunter", short: "Hunter", color: "#ff9f59" },
  { index: 2, name: "Stolon Colony", short: "Colony", color: "#5cf2c7" },
  { index: 3, name: "Catalytic Alchemist", short: "Catalyst", color: "#c084fc" },
  { index: 4, name: "Sunlit Phototroph", short: "Phototroph", color: "#3ee88a" },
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
  return { ...g, ax: { ...g.ax }, lat: { ...g.lat }, w: [...g.w] };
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
    lastProdGuild: new Int16Array(4 * N).fill(-1),
    bedSediment: new Int32Array(BED_COLS),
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
    gBudN: new Uint8Array(CAP2),
    gAngle: new Uint8Array(CAP2),
    gAspect: new Uint8Array(CAP2),
    gAxBias: new Uint8Array(CAP2),
    gDuty: new Uint8Array(CAP2),
    gDivM: new Uint8Array(CAP2),
    gWhisk: new Uint8Array(CAP2),
    gEye: new Uint8Array(CAP2),
    gStick: new Uint8Array(CAP2),
    gMaxChain: new Uint8Array(CAP2),
    gAx: new Uint8Array(CAP2 * 5),
    gLat: new Uint8Array(CAP2 * 5),
    gW: new Int8Array(CAP2 * POLICY_LEN),
    gRxPath: new Uint8Array(CAP2),
    gRxRate: new Uint8Array(CAP2),
    gToxKey: new Uint8Array(CAP2),
    gDetKey: new Uint8Array(CAP2),
    gToxLoad: new Uint8Array(CAP2),
    gDetLoad: new Uint8Array(CAP2),
    gmPhotoTop: new Float64Array(CAP2),
    gmArmorShade: new Float64Array(CAP2),
    gmReach: new Float64Array(CAP2),
    gmJawCrush: new Float64Array(CAP2),
    gmTough: new Float64Array(CAP2),
    gmTurnLev: new Float64Array(CAP2),
    gmRotI: new Float64Array(CAP2),
    gmThrustLev: new Float64Array(CAP2),
    gmNetDens: new Float64Array(CAP2),
    gmFrontDrag: new Float64Array(CAP2),
    gmLatDrag: new Float64Array(CAP2),
    gmBedArea: new Float64Array(CAP2),
    gmSegCount: new Int32Array(CAP2),
    gutHead: new Int32Array(CAP2),
    gutLen: new Int32Array(CAP2),
    gutE: new Int32Array(CAP2 * MAX_GUT_PER_BODY),
    gutRef: new Int32Array(CAP2 * MAX_GUT_PER_BODY),
    gutOrig: new Uint8Array(CAP2 * MAX_GUT_PER_BODY),
    gutTp: new Float64Array(CAP2 * MAX_GUT_PER_BODY),
    migDir: new Int8Array(maxBodies),
    // R28 Stolon Colony links per basin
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
  const preset: BioscapePreset = options.preset ?? "gaia_reef";
  const pMeta = PRESET_META[preset];
  const isSingleBasin = Boolean(options.singleBasin);
  const numBasins = isSingleBasin ? 1 : 3;
  const maxBodiesBasin = isSingleBasin ? 512 : MAX_BODIES_BASIN;
  const popCapPerBasin = isSingleBasin ? 140 : POP_CAP_BASIN;

  let apertureMode: ApertureMode = isSingleBasin ? "sealed" : pMeta.defaultAperture;
  let climatePulse: ClimatePulse = "normal";
  let mutationRegime: MutationRegime = options.noMutation ? "stasis" : pMeta.defaultMutation;

  const profiles: BioscapeBasinProfile[] = isSingleBasin
    ? [{ ...BIOSCAPE_PROFILES[0], name: "Arena Reef", lightWeight: 100, tempOffset: 0, turbidity: 1.05, mineralRate: 4 }]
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

  const tmpAx: TissueMix = { photo: 0, jaw: 0, gut: 0, fin: 0, vac: 0 };
  const tmpLat: TissueMix = { photo: 0, jaw: 0, gut: 0, fin: 0, vac: 0 };
  const tmpMorph: MorphGenome = {
    budN: 0,
    angle: 1,
    aspect: 1,
    axialBias: 0,
    ax: tmpAx,
    lat: tmpLat,
    duty: 1,
    divMass: 4,
  };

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
  let lastMatterResidual = 0;

  // Fine interaction graph for Newman Q + Macro 6-guild graph for live UI visualization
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
    const aOff = idx * 5;
    tmpAx.photo = bs.gAx[aOff];
    tmpAx.jaw = bs.gAx[aOff + 1];
    tmpAx.gut = bs.gAx[aOff + 2];
    tmpAx.fin = bs.gAx[aOff + 3];
    tmpAx.vac = bs.gAx[aOff + 4];
    tmpLat.photo = bs.gLat[aOff];
    tmpLat.jaw = bs.gLat[aOff + 1];
    tmpLat.gut = bs.gLat[aOff + 2];
    tmpLat.fin = bs.gLat[aOff + 3];
    tmpLat.vac = bs.gLat[aOff + 4];
    tmpMorph.budN = bs.gBudN[idx];
    tmpMorph.angle = bs.gAngle[idx];
    tmpMorph.aspect = bs.gAspect[idx];
    tmpMorph.axialBias = bs.gAxBias[idx];
    tmpMorph.duty = bs.gDuty[idx];
    tmpMorph.divMass = bs.gDivM[idx];
    const gm = buildBodyGeometry(tmpMorph, bs.bMass[idx]);
    bs.gmPhotoTop[idx] = gm.photoAreaTop;
    bs.gmArmorShade[idx] = gm.armorShadeArea;
    bs.gmReach[idx] = gm.reach;
    bs.gmJawCrush[idx] = gm.jawCrushFactor;
    bs.gmTough[idx] = gm.toughness;
    bs.gmTurnLev[idx] = gm.turnLever;
    bs.gmRotI[idx] = gm.rotInertia;
    bs.gmThrustLev[idx] = gm.thrustLever;
    bs.gmNetDens[idx] = gm.netDensity;
    bs.gmFrontDrag[idx] = gm.frontalDrag;
    bs.gmLatDrag[idx] = gm.lateralDrag;
    bs.gmBedArea[idx] = gm.bedContactArea;
    bs.gmSegCount[idx] = gm.segCount;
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
      // Conserved fallback to sediment if snow ring hits cap
      const col = clip(round(x) >> 9, 0, X - 1) + X * clip(round(z) >> 9, 0, Z - 1);
      bs.bedSediment[col]++;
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
    const cap = gutCapOfRaw(bs.bMass[idx], bs.gAx[idx * 5 + 2] + bs.gLat[idx * 5 + 2]);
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
    dstB.gBudN[dst] = srcB.gBudN[src];
    dstB.gAngle[dst] = srcB.gAngle[src];
    dstB.gAspect[dst] = srcB.gAspect[src];
    dstB.gAxBias[dst] = srcB.gAxBias[src];
    dstB.gDuty[dst] = srcB.gDuty[src];
    dstB.gDivM[dst] = srcB.gDivM[src];
    dstB.gWhisk[dst] = srcB.gWhisk[src];
    dstB.gEye[dst] = srcB.gEye[src];
    dstB.gStick[dst] = srcB.gStick[src];
    dstB.gMaxChain[dst] = srcB.gMaxChain[src];
    const sa = src * 5,
      da = dst * 5;
    for (let k = 0; k < 5; k++) {
      dstB.gAx[da + k] = srcB.gAx[sa + k];
      dstB.gLat[da + k] = srcB.gLat[sa + k];
    }
    const sw = src * POLICY_LEN,
      dw = dst * POLICY_LEN;
    for (let k = 0; k < POLICY_LEN; k++) dstB.gW[dw + k] = srcB.gW[sw + k];
    dstB.gRxPath[dst] = srcB.gRxPath[src];
    dstB.gRxRate[dst] = srcB.gRxRate[src];
    dstB.gToxKey[dst] = srcB.gToxKey[src];
    dstB.gDetKey[dst] = srcB.gDetKey[src];
    dstB.gToxLoad[dst] = srcB.gToxLoad[src];
    dstB.gDetLoad[dst] = srcB.gDetLoad[src];
    dstB.gmPhotoTop[dst] = srcB.gmPhotoTop[src];
    dstB.gmArmorShade[dst] = srcB.gmArmorShade[src];
    dstB.gmReach[dst] = srcB.gmReach[src];
    dstB.gmJawCrush[dst] = srcB.gmJawCrush[src];
    dstB.gmTough[dst] = srcB.gmTough[src];
    dstB.gmTurnLev[dst] = srcB.gmTurnLev[src];
    dstB.gmRotI[dst] = srcB.gmRotI[src];
    dstB.gmThrustLev[dst] = srcB.gmThrustLev[src];
    dstB.gmNetDens[dst] = srcB.gmNetDens[src];
    dstB.gmFrontDrag[dst] = srcB.gmFrontDrag[src];
    dstB.gmLatDrag[dst] = srcB.gmLatDrag[src];
    dstB.gmBedArea[dst] = srcB.gmBedArea[src];
    dstB.gmSegCount[dst] = srcB.gmSegCount[src];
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

  /** R28 physical projected width of a target body + live 2-hop stolon neighbors across BOTH axes perpendicular to bite vector. */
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
    // Build FULL 2D orthonormal basis (p1, p2) perpendicular to normalized attack direction (ux, uy, uz)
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
    // p2 = n x p1 (captures full vertical + oblique transverse span!)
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
      const dist = hypot(dx, dy, dz);
      if (dist > 440) continue;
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
      const dx = bs.bX[sb] - bs.bX[sa];
      const dy = bs.bY[sb] - bs.bY[sa];
      const dz = bs.bZ[sb] - bs.bZ[sa];
      const dist = hypot(dx, dy, dz);
      const rest = (bodyRadius(bs.bMass[sa]) + bodyRadius(bs.bMass[sb])) * 1.15 + 24;
      if (dist > rest + 220) {
        lk.stretchTicks++;
        if (lk.stretchTicks > 12) continue; // snap cleanly
      } else {
        lk.stretchTicks = max(0, lk.stretchTicks - 1);
      }
      if (dist > rest && dist > 1) {
        const pull = min(14, (dist - rest) * 0.055);
        const nx = dx / dist,
          ny = dy / dist,
          nz = dz / dist;
        const invA = 1 / max(1, bs.bMass[sa]);
        const invB = 1 / max(1, bs.bMass[sb]);
        bs.bVx[sa] += nx * pull * invA * 3.5;
        bs.bVy[sa] += ny * pull * invA * 3.5;
        bs.bVz[sa] += nz * pull * invA * 3.5;
        bs.bVx[sb] -= nx * pull * invB * 3.5;
        bs.bVy[sb] -= ny * pull * invB * 3.5;
        bs.bVz[sb] -= nz * pull * invB * 3.5;
      }
      // Conserved energy sharing across stolon bridge (zero energy created!)
      const fracA = bs.bE[sa] / maxEnergyOf(bs.bMass[sa]);
      const fracB = bs.bE[sb] / maxEnergyOf(bs.bMass[sb]);
      lk.lastFlux = 0;
      if (abs(fracA - fracB) > 0.14) {
        const donor = fracA > fracB ? sa : sb;
        const recv = donor === sa ? sb : sa;
        const send = min(1.8, max(0, bs.bE[donor] - 12));
        const room = max(0, maxEnergyOf(bs.bMass[recv]) - bs.bE[recv]);
        const xfer = min(send, room);
        if (xfer > 0.05) {
          bs.bE[donor] -= xfer;
          bs.bE[recv] += xfer * 0.94; // 6% metabolic transport loss
          lk.lastFlux = donor === sa ? xfer : -xfer;
        }
      }
      bs.links[kept++] = lk;
    }
    bs.links.length = kept;
  }

  function addEmitter(bs: BioscapeBasin, x: number, y: number, z: number, q: number) {
    if (q <= 0 || emCount >= MAX_EMITTERS) return;
    const ci =
      clip(floor(x / 512), 0, X - 1) +
      X * (clip(floor(z / 512), 0, Z - 1) + Z * clip(floor(y / 512), 0, Y - 1));
    const ex = clip(x + bs.field.u[ci] * 4, 0, W - 1);
    const ey = clip(y + bs.field.v[ci] * 2, 0, H - 1);
    const ez = clip(z + bs.field.w[ci] * 4, 0, L - 1);
    const eci =
      clip(floor(ex / 512), 0, X - 1) +
      X * (clip(floor(ez / 512), 0, Z - 1) + Z * clip(floor(ey / 512), 0, Y - 1));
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
    const ci =
      clip(floor(px / 512), 0, X - 1) +
      X * (clip(floor(pz / 512), 0, Z - 1) + Z * clip(floor(py / 512), 0, Y - 1));
    return sunSurf * mult * exp(-depthFrac * 1.15 * bs.profile.turbidity - bs.field.shade[ci] * 0.003);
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
    bs.bX[idx] = x;
    bs.bY[idx] = y;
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
    bs.gBudN[idx] = g.budN;
    bs.gAngle[idx] = g.angle;
    bs.gAspect[idx] = g.aspect;
    bs.gAxBias[idx] = g.axialBias;
    bs.gDuty[idx] = g.duty;
    bs.gDivM[idx] = g.divMass;
    bs.gWhisk[idx] = g.whiskerLen;
    bs.gEye[idx] = g.eyeSize;
    bs.gStick[idx] = g.stickProb;
    bs.gMaxChain[idx] = g.maxChain;
    const aO = idx * 5;
    bs.gAx[aO] = g.ax.photo;
    bs.gAx[aO + 1] = g.ax.jaw;
    bs.gAx[aO + 2] = g.ax.gut;
    bs.gAx[aO + 3] = g.ax.fin;
    bs.gAx[aO + 4] = g.ax.vac;
    bs.gLat[aO] = g.lat.photo;
    bs.gLat[aO + 1] = g.lat.jaw;
    bs.gLat[aO + 2] = g.lat.gut;
    bs.gLat[aO + 3] = g.lat.fin;
    bs.gLat[aO + 4] = g.lat.vac;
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
    const aO = i * 5,
      wO = i * POLICY_LEN;
    const w: number[] = [];
    for (let k = 0; k < POLICY_LEN; k++) w.push(bs.gW[wO + k]);
    return {
      budN: bs.gBudN[i],
      angle: bs.gAngle[i],
      aspect: bs.gAspect[i],
      axialBias: bs.gAxBias[i],
      duty: bs.gDuty[i],
      divMass: bs.gDivM[i],
      whiskerLen: bs.gWhisk[i],
      eyeSize: bs.gEye[i],
      stickProb: bs.gStick[i],
      maxChain: bs.gMaxChain[i],
      ax: {
        photo: bs.gAx[aO],
        jaw: bs.gAx[aO + 1],
        gut: bs.gAx[aO + 2],
        fin: bs.gAx[aO + 3],
        vac: bs.gAx[aO + 4],
      },
      lat: {
        photo: bs.gLat[aO],
        jaw: bs.gLat[aO + 1],
        gut: bs.gLat[aO + 2],
        fin: bs.gLat[aO + 3],
        vac: bs.gLat[aO + 4],
      },
      w,
      rxPath: bs.gRxPath[i],
      rxRate: bs.gRxRate[i],
      toxinKey: bs.gToxKey[i],
      detoxKey: bs.gDetKey[i],
      toxinLoad: bs.gToxLoad[i],
      detoxLoad: bs.gDetLoad[i],
    };
  }

  // Initialize basins
  for (let b = 0; b < numBasins; b++) {
    const bs = basins[b];
    const bSeed = seed + b * 7919;
    const isCat = preset === "catalytic_soup";
    for (let c = 0; c < BED_COLS; c++) bs.bedSediment[c] = isCat ? 28 : 34;
    for (let i = 0; i < N; i++) {
      bs.chem[i] = isCat ? 5 : 4;
      bs.chem[N + i] = isCat ? 3 : 1;
      bs.chem[2 * N + i] = isCat ? 3 : 1;
      bs.chem[3 * N + i] = isCat ? 6 : 2;
    }
    const nSites = 20;
    for (let k = 0; k < nSites; k++) {
      const r = key(bSeed, 0, 1000 + k);
      const sx = clip(round(margin + ((k + 0.5) / nSites) * (W - 2 * margin) + ((r & 255) - 128)), margin, W - margin);
      const sz = clip(round(200 + (((r >>> 8) & 1023) / 1024) * (L - 400)), 180, L - 180);
      const col = clip(sx >> 9, 0, X - 1) + X * clip(sz >> 9, 0, Z - 1);
      const cap = 40 + ((r >>> 18) & 15),
        mass = 18 + ((r >>> 22) & 7),
        height = 460 + ((r >>> 25) & 127) * 3;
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
        const y = clip(FLOOR_Y + 180 + (((r >>> 10) & 511) % (H - 520)), FLOOR_Y, H - 160);
        const z = clip(round((((r >>> 18) & 1023) / 1024) * (L - 320) + 160), 140, L - 140);
        const yaw = (((r >>> 24) & 255) / 255) * 2 * PI - PI;
        writeBodyFromGenome(bs, bs.bodyCount++, f.genome, f.mass, ++serial, x, y, z, yaw, f.cohortTag, 76, bs.idx);
      }
    } else {
      const nFounders = isSingleBasin ? 48 : 32;
      for (let k = 0; k < nFounders; k++) {
        const id = ++serial;
        const r = key(bSeed, 0, 3000 + k);
        const r2 = key(bSeed, 0, 5000 + k);
        const rC = key(bSeed, 0, 7000 + k);
        const isGiantP = preset === "giant_colonies";
        const isVenomP = preset === "venom_queen";
        const divMass = isGiantP
          ? 8 + ((r2 >>> 14) % 18) * 2 // 8..42
          : 6 + ((r2 >>> 14) % 10) * 2; // 6..24
        // Seed balanced morphological archetypes (phototroph, hunter, mixotroph, colonial) so reefs burst with life immediately!
        const archetype = k % 4;
        const ax: TissueMix =
          archetype === 0
            ? { photo: 4, jaw: 0, gut: 1, fin: 2, vac: 1 }
            : archetype === 1
              ? { photo: 0, jaw: 4, gut: 2, fin: 2, vac: 0 }
              : archetype === 2
                ? { photo: 2, jaw: 2, gut: 2, fin: 1, vac: 1 }
                : { photo: 3, jaw: 1, gut: 2, fin: 1, vac: 1 };
        const lat: TissueMix =
          archetype === 0
            ? { photo: 3, jaw: 0, gut: 1, fin: 2, vac: 2 }
            : archetype === 1
              ? { photo: 0, jaw: 3, gut: 1, fin: 3, vac: 1 }
              : { photo: 2, jaw: 1, gut: 2, fin: 2, vac: 1 };
        const g: BioscapeGenome = {
          budN: 1 + (r2 & 3),
          angle: 1 + ((r2 >>> 2) % 7),
          aspect: 2 + ((r2 >>> 5) % 6),
          axialBias: 2 + ((r2 >>> 8) & 5),
          ax,
          lat,
          duty: 2 + ((r2 >>> 11) % 6),
          divMass,
          whiskerLen: 2 + ((r2 >>> 20) & 3),
          eyeSize: 1 + ((r2 >>> 23) & 3),
          stickProb: isGiantP ? 4 + ((r2 >>> 26) % 10) : (r2 >>> 26) % 8,
          maxChain: 4 + ((r2 >>> 29) % 5),
          w: makeFounderPolicy(),
          rxPath: rC % 6,
          rxRate: isCat ? 1 + ((rC >>> 4) & 2) : (rC >>> 4) & 3,
          toxinKey: (rC >>> 8) & 255,
          detoxKey: (rC >>> 16) & 255,
          toxinLoad: isVenomP ? 2 + ((rC >>> 24) & 4) : (rC >>> 24) & 4,
          detoxLoad: isVenomP ? 2 + ((rC >>> 27) & 4) : (rC >>> 27) & 4,
        };
        const mass = isGiantP
          ? min(divMass - 1, 4 + ((r >>> 20) % 10))
          : min(divMass - 1, 3 + ((r >>> 20) % 6));
        const x = clip(round(((r & 1023) / 1024) * (W - 2 * margin) + margin), margin, W - margin);
        const y = clip(FLOOR_Y + 180 + (((r >>> 10) & 511) % (H - 520)), FLOOR_Y, H - 160);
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
    for (let i = 0; i < bs.siteCount; i++) {
      const ci = cellOf(bs.siteX[i], bs.siteY[i], bs.siteZ[i]);
      bs.field.shade[ci] += bs.siteMass[i];
      bs.field.drag[ci] += bs.siteMass[i] >> 1;
    }
    for (let i = 0; i < bs.bodyCount; i++) {
      const sh = round(bs.gmPhotoTop[i] * 0.4 + bs.gmArmorShade[i] * 0.5);
      if (sh > 0) bs.field.shade[cellOf(bs.bX[i], bs.bY[i], bs.bZ[i])] += sh;
    }
    currents(bs.field, originTick + t, "ocean");
    const off = bs.profile.tempOffset;
    if (off !== 0) {
      for (let i = 0; i < N; i++) bs.field.heat[i] = clip(bs.field.heat[i] + off, 40, 320);
    }
  }
  for (const bs of basins) refreshWater(bs);

  function globalMatter(): number {
    let s = 0;
    for (const bs of basins) {
      s += bs.snowCount;
      for (let i = 0; i < BED_COLS; i++) s += bs.bedSediment[i];
      for (let i = 0; i < 4 * N; i++) s += bs.chem[i];
      for (let i = 0; i < bs.siteCount; i++) s += bs.siteMass[i];
      for (let i = 0; i < bs.bodyCount; i++) s += bs.bMass[i] + bs.gutLen[i];
    }
    return s;
  }
  const TOTAL_MATTER = globalMatter();

  function mutateMixSlot(arr: Uint8Array, base: number, r: number) {
    const pair = T_PAIRS[(r >>> 2) % T_PAIRS.length];
    const fwd = ((r >>> 6) & 1) === 0;
    const d = fwd ? pair[0] : pair[1],
      rc = fwd ? pair[1] : pair[0];
    if (arr[base + d] > 0 && arr[base + rc] < 8) {
      arr[base + d]--;
      arr[base + rc]++;
    }
  }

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
    bs.gBudN[dst] = bs.gBudN[src];
    bs.gAngle[dst] = bs.gAngle[src];
    bs.gAspect[dst] = bs.gAspect[src];
    bs.gAxBias[dst] = bs.gAxBias[src];
    bs.gDuty[dst] = bs.gDuty[src];
    bs.gDivM[dst] = bs.gDivM[src];
    bs.gWhisk[dst] = bs.gWhisk[src];
    bs.gEye[dst] = bs.gEye[src];
    bs.gStick[dst] = bs.gStick[src];
    bs.gMaxChain[dst] = bs.gMaxChain[src];
    const sa = src * 5,
      da = dst * 5;
    for (let k = 0; k < 5; k++) {
      bs.gAx[da + k] = bs.gAx[sa + k];
      bs.gLat[da + k] = bs.gLat[sa + k];
    }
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
      const m2 = pass === 0 ? r2 : key(seed, t + pass * 31, r2);
      const m3 = pass === 0 ? r3 : key(seed, t + pass * 47, r3);
      const m4 = pass === 0 ? r4 : key(seed, t + pass * 61, r4);
      const mc = pass === 0 ? rChem : key(seed, t + pass * 73, rChem);
      if ((m1 & 1) === 0) mutateMixSlot(bs.gAx, da, m1);
      if ((m2 & 1) === 0) mutateMixSlot(bs.gLat, da, m2);
      if ((m3 & 1) === 0) {
        const which = (m3 >>> 2) & 3,
          stepDir = ((m3 >>> 4) & 1) === 0 ? 1 : -1;
        if (which === 0) { const c = bs.gBudN[dst] + stepDir; if (c >= 0 && c <= 4) bs.gBudN[dst] = c; }
        else if (which === 1) { const c = bs.gAngle[dst] + stepDir; if (c >= 1 && c <= 7) bs.gAngle[dst] = c; }
        else if (which === 2) { const c = bs.gAspect[dst] + stepDir; if (c >= 1 && c <= 8) bs.gAspect[dst] = c; }
        else { const c = bs.gAxBias[dst] + stepDir; if (c >= 0 && c <= 7) bs.gAxBias[dst] = c; }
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
      if (((m4 >>> 6) & 3) === 0) { bs.gStick[dst] = clip(bs.gStick[dst] + (((m4 >>> 8) & 1) === 0 ? 2 : -2), 0, 15); }
      if (((m4 >>> 9) & 3) === 0) { bs.gMaxChain[dst] = clip(bs.gMaxChain[dst] + (((m4 >>> 11) & 1) === 0 ? 1 : -1), 3, 10); }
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
    return classifyGuild({
      mass: bs.bMass[i],
      photo: bs.gAx[i * 5] + bs.gLat[i * 5],
      jaw: bs.gAx[i * 5 + 1] + bs.gLat[i * 5 + 1],
      rxRate: bs.gRxRate[i],
      toxinLoad: bs.gToxLoad[i],
      compSize: bs.bCompSize[i],
      tp: bs.bTp[i],
    }).index;
  }

  function stepBasin(
    bs: BioscapeBasin,
    basinTotalPhotons: number,
    shafts: Array<{ x: number; z: number; sigma: number }>,
    meanRaw: number,
  ) {
    if ((t & 7) === 0) refreshWater(bs);
    const bSeed = seed + bs.idx * 7919;

    // Update stolon colonies (springs, energy sharing, live components — rebuild after snaps so no stale shielding!)
    rebuildColonies(bs);
    const linksBefore = bs.links.length;
    stepStolons(bs);
    if (bs.links.length !== linksBefore) rebuildColonies(bs);

    // Decay interactive eddies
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

    // 2. Sediment -> C0, catalysis, and C0..C3 transport
    const minRate = bs.profile.mineralRate;
    for (let c = 0; c < BED_COLS; c++) {
      if (bs.bedSediment[c] <= 0) continue;
      if ((key(bSeed, t, 4099 + c) & 31) < minRate) {
        bs.bedSediment[c]--;
        bs.chem[c]++;
      }
    }
    const nB0 = bs.bodyCount;
    if (nB0 > 0) {
      const off = key(bSeed, t, 37221) % nB0;
      for (let idx = 0; idx < nB0; idx++) {
        const i = (idx + off) % nB0;
        const rate = bs.bActRx[i];
        if (rate <= 0) continue;
        const pair = EXERGONIC_PAIRS[bs.gRxPath[i]];
        const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
        const sIdx = pair[0] * N + ci,
          dIdx = pair[1] * N + ci;
        const q = min(rate, bs.chem[sIdx]);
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
        const dG = (CHEM_POTENTIAL[pair[0]] - CHEM_POTENTIAL[pair[1]]) * q;
        bs.bE[i] = min(maxEnergyOf(bs.bMass[i]), bs.bE[i] + dG);
        bs.bLastCat[i] = t;
        totalReactions += q;
        if (q >= 2 && (t + i) % 11 === 0) {
          pushEvent({
            tick: t,
            basin: bs.idx,
            kind: "catalysis",
            x: bs.bX[i],
            y: bs.bY[i],
            z: bs.bZ[i],
            hue: 155 + bs.gRxPath[i] * 26,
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

    // 3. Exact conserved photons & C0 autotrophy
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
          phWts[wl++] = round(8 * bs.profile.turbidity);
          for (let k = 0; k < nb; k++) phWts[wl++] = max(0, round(bs.gmPhotoTop[cellBsIdx[k]] * 2.2));
          for (let k = 0; k < nb; k++) phWts[wl++] = max(0, round(bs.gmArmorShade[cellBsIdx[k]] * 1.4));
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
            const eGain = ph * 0.20 * (1 + bs.gmPhotoTop[bi] * 0.035);
            bs.bE[bi] = min(maxEnergyOf(bs.bMass[bi]), bs.bE[bi] + eGain);
            bs.bLastPh[bi] += ph;
            bs.bTp[bi] = bs.bTp[bi] * 0.96 + 1.0 * 0.04;
          }
          for (let k = 0; k < ns; k++) {
            const ph = phShares[siteOff + k];
            if (ph > 0) {
              const si = cellSsIdx[k];
              bs.siteEnergy[si] = min(200, bs.siteEnergy[si] + ph * 0.35);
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
        const growthCap = min(MAX_MASS, max(bs.gDivM[bi] + 4, 12));
        if (bs.bMass[bi] < growthCap && bs.gmPhotoTop[bi] >= 0.4 && bs.bE[bi] >= TISSUE_BUILD_COST + 12) {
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

    // 4. Snow advection & settling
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
          bs.bedSediment[clip(nx >> 9, 0, X - 1) + X * clip(nz >> 9, 0, Z - 1)]++;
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

    // 6. Sensing, policy, mouth-contact feeding, hydrodynamics & physical aperture check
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
      const gutSum = bs.gAx[i * 5 + 2] + bs.gLat[i * 5 + 2];
      const gCap = max(1, gutCapOfRaw(bs.bMass[i], gutSum));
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
      const torqueMax = 0.14 + bs.gmTurnLev[i] * 0.03;
      const yawTorque = yawCmd * torqueMax,
        pitchTorque = pitchCmd * torqueMax * 0.85;
      const Irot = max(0.5, (bs.gmRotI[i] / 12) * organDrag);
      const newVyaw = (bs.bVyaw[i] + yawTorque / Irot) * 0.65;
      const newVpitch = (bs.bVpitch[i] + pitchTorque / Irot) * 0.65;
      const newYaw = wrapAngle(bs.bYaw[i] + newVyaw);
      const newPitch = clip(bs.bPitch[i] + newVpitch, -1.0, 1.0);
      const ax = cos(newPitch) * cos(newYaw),
        ay = msin(newPitch),
        az = cos(newPitch) * msin(newYaw);

      const cap = gutCapOfRaw(bs.bMass[i], gutSum);
      if (bs.bCool[i] === 0 && bs.gutLen[i] < cap) {
        const mDist = bodyRadius(bs.bMass[i]) * 0.75 + bs.gmReach[i] * 0.45;
        const mx = clip(round(bx + ax * mDist), 0, W - 1),
          my = clip(round(by + ay * mDist), 0, H - 1),
          mz = clip(round(bz + az * mDist), 0, L - 1);
        const reach = bodyRadius(bs.bMass[i]) + 46 + bs.gmReach[i] * 0.9,
          reach2 = reach * reach;
        const jTot = bs.gAx[i * 5 + 1] + bs.gLat[i * 5 + 1];
        const jawForce = jTot * jTot * bs.gmJawCrush[i] * (0.6 + 0.4 * cbrt(bs.bMass[i]));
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

        if (jawForce >= 7) {
          const gPred = bodyRadius(bs.bMass[i]) * (1.25 + 0.25 * jTot);
          outerBody: for (let iy = ry0; iy <= ry1; iy++) {
            for (let iz = rz0; iz <= rz1; iz++) {
              for (let ix = rx0; ix <= rx1; ix++) {
                let bi = cellBodyHead[ix + X * (iz + Z * iy)];
                while (bi !== -1) {
                  const dx = mx - bs.bX[bi],
                    dy = my - bs.bY[bi],
                    dz = mz - bs.bZ[bi];
                  if (bs.bId[bi] !== id && bs.bMass[bi] >= MIN_MASS && dx * dx + dy * dy + dz * dz <= reach2) {
                    // R28 live colonial gape shielding!
                    const wPrey = projectedColonyWidth(bs, bi, ax, ay, az);
                    const pTough = bs.gmTough[bi] * (1 + bs.bMass[bi] * 0.04);
                    const pBase = clip((jawForce - pTough * 0.32) / (jawForce + pTough * 0.5), 0.16, 0.92);
                    const room = cap - bs.gutLen[i];
                    const canEngulf = wPrey <= gPred && room >= bs.bMass[bi];
                    const roll = (key(bSeed, t, id * 97 + bs.bId[bi]) & 1023) / 1024;
                    const swallow = canEngulf ? 1.0 : clip(gPred / max(1, wPrey), 0.12, 1.0);
                    bs.bCool[i] = HANDLING_COOLDOWN + (canEngulf ? bs.bMass[bi] >> 1 : 1);
                    if (roll < pBase * swallow) {
                      const dose = chemicalDose(bs.gToxKey[bi], bs.gDetKey[i], bs.bActTox[bi], bs.bActDet[i]);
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
                      const itemRef = min(10, 3 + (dose >> 3));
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
        if (!fed && jawForce >= 6) {
          for (let si = 0; si < bs.siteCount; si++) {
            const dx = mx - bs.siteX[si],
              dy = my - bs.siteY[si],
              dz = mz - bs.siteZ[si];
            if (bs.siteMass[si] > BASAL_REFUGE && dx * dx + dy * dy + dz * dz <= reach2) {
              const pShear = clip(jawForce / (jawForce + 18), 0.12, 0.85);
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
                    const pCatch = clip(0.28 + gutSum * 0.06 + jTot * 0.03, 0.25, 0.9);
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
      // Add live interactive eddy swirl currents!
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
      const Tcycle = (26 + bs.gmThrustLev[i] * 20) * cbrt(max(1, bs.bMass[i]) / 8) * throttle;
      const rawT = stroking ? Tcycle / bs.gDuty[i] : 0;
      const waterDensity = 222 - round((by / H) * 78) - round((bs.field.heat[ci] - 180) * 0.14);
      const fBuoy = clip((waterDensity - (bs.gmNetDens[i] + 3 * bs.gutLen[i])) * 0.72, -58, 58);
      const onBed = by <= FLOOR_Y + 6;
      const chi = onBed && fBuoy < 0 ? clip(-fBuoy / 36, 0, 1) : 0;
      const tWater = (1 - chi) * rawT;

      const vxPre = bs.bVx[i] + (tWater * ax) / mEff,
        vyPre = bs.bVy[i] + (tWater * ay + fBuoy) / mEff,
        vzPre = bs.bVz[i] + (tWater * az) / mEff;
      const activeDragMult = (stroking ? 2.0 : 1.0) * organDrag;
      const ca = 0.0024 * activeDragMult * bs.gmFrontDrag[i],
        cl = 0.0032 * activeDragMult * bs.gmLatDrag[i];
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

      if (by + nvy <= FLOOR_Y) {
        let normalLoad = 0;
        if (nvy < 0) {
          normalLoad = mEff * (FLOOR_Y - (by + nvy));
          nvy = FLOOR_Y - by;
        }
        if (normalLoad > 0 && chi > 0) {
          const hNorm = hypot(ax, az);
          if (hNorm > 0.05) {
            const mu = 1.3 + min(0.8, bs.gmBedArea[i] * 0.15);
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
      const slipLoss = (tWater * tWater) / (26000 * (bs.gmThrustLev[i] * 0.35 + 1.5));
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

    // 7. Commit movement, digestion, catabolism, death, division + R28 stolon attachment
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

      if (bs.gutLen[i] > 0) {
        bs.bDig[i]++;
        if (bs.bDig[i] >= DIGESTION_PERIOD) {
          bs.bDig[i] = 0;
          gutShift(bs, i);
          const gutSum = bs.gAx[i * 5 + 2] + bs.gLat[i * 5 + 2];
          const eff = clip(0.32 + gutSum * 0.06 - popRef * 0.032, 0.14, 0.9);
          const gain = popE * eff;
          bs.bE[i] = min(maxEnergyOf(bs.bMass[i]), bs.bE[i] + gain);
          const alpha = clip(gain / (gain + 26), 0.04, 0.3);
          bs.bTp[i] = bs.bTp[i] * (1 - alpha) + (popTp + 1.0) * alpha;
          const growthCap = min(MAX_MASS, max(bs.gDivM[i] + 4, 12));
          if (bs.bMass[i] < growthCap && gain >= 4 && bs.bE[i] >= TISSUE_BUILD_COST + 10) {
            bs.bMass[i]++;
            bs.bE[i] -= TISSUE_BUILD_COST;
            cacheGeom(bs, i);
          } else {
            const idx3 = 3 * N + cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
            bs.chem[idx3]++;
            bs.lastProdGuild[idx3] = fineGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
          }
        }
      }

      const ci = cellOf(bs.bX[i], bs.bY[i], bs.bZ[i]);
      const age = t - bs.bBorn[i];
      const wear = age > 1400 ? (age - 1400) / 2100 : 0;
      const baseMaint = (bs.bMass[i] * (5.2 + bs.field.heat[ci] / 95)) / 720;
      const segMaint = bs.gmSegCount[i] * 0.012;
      bs.bE[i] -= max(0.035, baseMaint + segMaint + wear * 0.065 + nsBurn[i]);

      let massChanged = false;
      while (bs.bE[i] <= 0 && bs.bMass[i] >= MIN_MASS) {
        bs.bMass[i]--;
        bs.bE[i] += CATABOLISM_RETURN;
        const idx3 = 3 * N + ci;
        bs.chem[idx3]++;
        bs.lastProdGuild[idx3] = fineGuildOf(bs.bMass[i] + 1, bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
        massChanged = true;
        if (bs.bMass[i] >= MIN_MASS) expelExcessGut(bs, i);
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

      const projectedPop = nBodies - (i - aliveCount) + newbornCount;
      if (
        bs.bMass[i] >= bs.gDivM[i] &&
        bs.bE[i] >= 18 + bs.gDivM[i] * 1.5 &&
        projectedPop < popCapPerBasin
      ) {
        const dMass = floor(bs.bMass[i] / 2),
          pMass = bs.bMass[i] - dMass;
        if (dMass >= MIN_MASS && pMass >= MIN_MASS && projectedPop + 1 < bs.maxBodies) {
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

          bs.gutHead[dst] = 0;
          bs.gutLen[dst] = 0;
          const pCap = gutCapOfRaw(bs.bMass[i], bs.gAx[i * 5 + 2] + bs.gLat[i * 5 + 2]);
          const cCap = gutCapOfRaw(dMass, bs.gAx[dst * 5 + 2] + bs.gLat[dst * 5 + 2]);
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
          bs.bId[dst] = childId;
          bs.bParent[dst] = id;
          bs.bFounder[dst] = bs.bFounder[i];
          bs.bGen[dst] = nextGen;
          bs.bBorn[dst] = t;
          bs.bMass[dst] = dMass;
          bs.bCohort[dst] = bs.bCohort[i];
          bs.bBirthBasin[dst] = bs.idx;
          bs.bMigrated[dst] = 0;
          bs.bX[dst] = clip(round(bs.bX[i] + cos(ang) * 58), margin, W - margin);
          bs.bY[dst] = clip(round(bs.bY[i] + ((r2 & 31) - 15)), FLOOR_Y, H - 160);
          bs.bZ[dst] = clip(round(bs.bZ[i] + msin(ang) * 46), 140, L - 140);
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
          cacheGeom(bs, dst);
          newbornCount++;

          // R28 Stolon colony birth attachment (tracks simultaneous same-tick births so maxChain is never exceeded!)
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
      toxSum = 0,
      detSum = 0,
      rxSum = 0;
    const pop: [number, number, number] = [0, 0, 0];
    const chemTotals: [number, number, number, number] = [0, 0, 0, 0];
    const gCounts = new Map<number, number>();
    for (let b = 0; b < numBasins; b++) {
      const bs = basins[b];
      pop[b] = bs.bodyCount;
      totalPop += bs.bodyCount;
      for (let sp = 0; sp < 4; sp++) {
        let s = 0;
        const off = sp * N;
        for (let i = 0; i < N; i++) s += bs.chem[off + i];
        chemTotals[sp] += s;
      }
      for (let i = 0; i < bs.bodyCount; i++) {
        mSum += bs.bMass[i];
        if (bs.bCompSize[i] >= 2) colCount++;
        toxSum += bs.gToxLoad[i];
        detSum += bs.gDetLoad[i];
        rxSum += bs.gRxRate[i];
        const g = fineGuildOf(bs.bMass[i], bs.gRxPath[i], bs.gRxRate[i], bs.gToxKey[i]);
        gCounts.set(g, (gCounts.get(g) ?? 0) + 1);
      }
    }
    let guildH = 0;
    for (const c of gCounts.values()) {
      const p = c / max(1, totalPop);
      guildH -= p * log2(p);
    }
    history.push({
      day: t / DAY,
      pop,
      totalPop,
      meanMass: totalPop > 0 ? mSum / totalPop : 0,
      colonyFrac: totalPop > 0 ? colCount / totalPop : 0,
      meanToxin: totalPop > 0 ? toxSum / totalPop : 0,
      meanDetox: totalPop > 0 ? detSum / totalPop : 0,
      meanRxRate: totalPop > 0 ? rxSum / totalPop : 0,
      guildEntropy: guildH,
      chemTotals,
    });
    if (history.length > 240) history.shift();
  }
  sampleHistoryPoint();

  function step() {
    t++;
    const sSky = sky(t + originTick, "ocean");
    const climateMult = climatePulse === "volcanic" ? 0.35 : climatePulse === "bloom" ? 1.45 : 1.0;
    const wave = 1.0 + 0.14 * msin((2 * PI * t) / (25 * DAY)) + 0.08 * cos((2 * PI * t) / (70 * DAY));
    const totalTickPhotons = max(0, round(sSky.sun * 0.48 * wave * climateMult)) * numBasins * BED_COLS;
    for (let b = 0; b < numBasins; b++) basinWts[b] = basins[b].profile.lightWeight;
    apportionNoAlloc(totalTickPhotons, basinWts, numBasins, basinPh, basinRem, t % numBasins);

    const { shafts, meanRaw } = computeShaftNormalization(t);
    for (let b = 0; b < numBasins; b++) {
      stepBasin(basins[b], basinPh[b], shafts, meanRaw);
    }

    // Atomic conserved migration between basins!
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
          if (dst.bodyCount < popCapPerBasin && dst.bodyCount < dst.maxBodies) {
            const di = dst.bodyCount++;
            copyBodySlot(src, m.srcIdx, dst, di);
            dst.bMigrated[di] = 1;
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
        const cap = gutCapOfRaw(bs.bMass[i], bs.gAx[i * 5 + 2] + bs.gLat[i * 5 + 2]);
        if (bs.gutLen[i] > cap) throw new Error(`Gut overflow at t=${t} on body ${bs.bId[i]}: ${bs.gutLen[i]} > ${cap}`);
        if (bs.bMass[i] < MIN_MASS) throw new Error(`Invalid live mass at t=${t} on body ${bs.bId[i]}`);
      }
      for (let i = 0; i < 4 * N; i++) if (bs.chem[i] < 0) throw new Error(`Negative chem at t=${t}`);
      for (let i = 0; i < BED_COLS; i++) if (bs.bedSediment[i] < 0) throw new Error(`Negative sediment at t=${t}`);
    }
    return true;
  }

  // ==================== CONSERVED INTERACTIVE SANDBOX TOOLS ====================

  /** Lifts conserved integer matter from bedSediment under (x,z) into buoyant glowing feed motes & dissolved C0. */
  function stirUpwelling(basinIdx: number, x: number, y: number, z: number): number {
    const bs = basins[clip(basinIdx, 0, numBasins - 1)];
    const col = clip(round(x) >> 9, 0, X - 1) + X * clip(round(z) >> 9, 0, Z - 1);
    let lifted = 0;
    const want = 10;
    // Draw first from the clicked column, then adjacent columns if empty (strictly conserved!)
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
          bs.chem[ci]++; // Dissolved C0 nutrient puff!
        }
        lifted++;
      }
      if (lifted >= want) break;
    }
    return lifted;
  }

  /** Injects a localized decaying swirl eddy and lifts up to 6 conserved sediment motes. */
  function triggerEddy(basinIdx: number, x: number, y: number, z: number, strength = 24): number {
    const bs = basins[clip(basinIdx, 0, numBasins - 1)];
    bs.eddies.push({ x: clip(x, margin, W - margin), y: clip(y, FLOOR_Y, H - 150), z: clip(z, 140, L - 140), strength, ttl: 70 });
    if (bs.eddies.length > 6) bs.eddies.shift();
    pushEvent({ tick: t, basin: bs.idx, kind: "eddy", x, y, z, radius: 520 });
    return stirUpwelling(bs.idx, x, y, z);
  }

  /** Live genome editor for a selected organism — strictly preserves mass, gut capacity, and exact conservation! */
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
    if (patch.boostTissue) {
      const mapIdx: Record<keyof TissueMix, number> = { photo: 0, jaw: 1, gut: 2, fin: 3, vac: 4 };
      const target = mapIdx[patch.boostTissue];
      const base = i * 5;
      // Transfer 1 unit from largest other tissue in ax and/or lat (preserves exact simplex sum = 8)
      for (const arr of [bs.gAx, bs.gLat]) {
        if (arr[base + target] < 8) {
          let donor = -1,
            best = 0;
          for (let k = 0; k < 5; k++) {
            if (k !== target && arr[base + k] > best) {
              best = arr[base + k];
              donor = k;
            }
          }
          if (donor >= 0) {
            arr[base + donor]--;
            arr[base + target]++;
          }
        }
      }
    }
    cacheGeom(bs, i);
    expelExcessGut(bs, i);
    return true;
  }

  /** Spawns a conserved clone of `bodyId` nearby by withdrawing exact `mass` units from local bedSediment & C0. */
  function cloneOrganism(basinIdx: number, bodyId: number): number | null {
    const bs = basins[clip(basinIdx, 0, numBasins - 1)];
    const i = bs.slotById.get(bodyId);
    if (i === undefined || bs.bodyCount >= bs.maxBodies - 16) return null;
    const need = max(MIN_MASS, bs.bMass[i]);
    // Verify we have enough conserved local matter in sediment + C0 before debiting!
    let avail = 0;
    for (let c = 0; c < BED_COLS; c++) avail += bs.bedSediment[c];
    for (let c = 0; c < N; c++) avail += bs.chem[c];
    if (avail < need) return null;

    let rem = need;
    const col0 = clip(bs.bX[i] >> 9, 0, X - 1) + X * clip(bs.bZ[i] >> 9, 0, Z - 1);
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
    writeBodyFromGenome(bs, dst, g, need, newId, nx, ny, nz, wrapAngle(bs.bYaw[i] + 0.6), bs.bCohort[i], min(maxEnergyOf(need), max(48, bs.bE[i])), bs.idx);
    bs.bFounder[dst] = bs.bFounder[i];
    bs.bParent[dst] = bs.bId[i];
    bs.bGen[dst] = bs.bGen[i];
    rebuildColonies(bs);
    return newId;
  }

  function snapshotCohort(label: string): BioscapeCohortSnapshot {
    const all: Array<{ b: number; i: number; id: number }> = [];
    let mSum = 0,
      gSum = 0;
    for (let b = 0; b < numBasins; b++) {
      const bs = basins[b];
      for (let i = 0; i < bs.bodyCount; i++) {
        all.push({ b, i, id: bs.bId[i] });
        mSum += bs.bMass[i];
        gSum += bs.bGen[i];
      }
    }
    const samples: BioscapeCohortSample[] = [];
    if (all.length > 0) {
      const want = min(32, all.length);
      for (let k = 0; k < want; k++) {
        const idx = floor((k * all.length) / want);
        const pick = all[idx];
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
        const aO = i * 5;
        const ax: TissueMix = {
          photo: bs.gAx[aO],
          jaw: bs.gAx[aO + 1],
          gut: bs.gAx[aO + 2],
          fin: bs.gAx[aO + 3],
          vac: bs.gAx[aO + 4],
        };
        const lat: TissueMix = {
          photo: bs.gLat[aO],
          jaw: bs.gLat[aO + 1],
          gut: bs.gLat[aO + 2],
          fin: bs.gLat[aO + 3],
          vac: bs.gLat[aO + 4],
        };
        const gutSum = ax.gut + lat.gut;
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
          gutCap: gutCapOfRaw(bs.bMass[i], gutSum),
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
          budN: bs.gBudN[i],
          angle: bs.gAngle[i],
          aspect: bs.gAspect[i],
          axialBias: bs.gAxBias[i],
          duty: bs.gDuty[i],
          ax,
          lat,
          photo: ax.photo + lat.photo,
          jaw: ax.jaw + lat.jaw,
          gut: gutSum,
          fin: ax.fin + lat.fin,
          vac: ax.vac + lat.vac,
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
      const aO = i * 5;
      const ax: TissueMix = {
        photo: bs.gAx[aO],
        jaw: bs.gAx[aO + 1],
        gut: bs.gAx[aO + 2],
        fin: bs.gAx[aO + 3],
        vac: bs.gAx[aO + 4],
      };
      const lat: TissueMix = {
        photo: bs.gLat[aO],
        jaw: bs.gLat[aO + 1],
        gut: bs.gLat[aO + 2],
        fin: bs.gLat[aO + 3],
        vac: bs.gLat[aO + 4],
      };
      const morph: MorphGenome = {
        budN: bs.gBudN[i],
        angle: bs.gAngle[i],
        aspect: bs.gAspect[i],
        axialBias: bs.gAxBias[i],
        duty: bs.gDuty[i],
        divMass: bs.gDivM[i],
        ax,
        lat,
      };
      const gutSum = ax.gut + lat.gut;
      const gInfo = classifyGuild({
        mass: bs.bMass[i],
        photo: ax.photo + lat.photo,
        jaw: ax.jaw + lat.jaw,
        rxRate: bs.gRxRate[i],
        toxinLoad: bs.gToxLoad[i],
        compSize: bs.bCompSize[i],
        tp: bs.bTp[i],
      });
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
        gutCap: gutCapOfRaw(bs.bMass[i], gutSum),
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
        budN: bs.gBudN[i],
        angle: bs.gAngle[i],
        aspect: bs.gAspect[i],
        axialBias: bs.gAxBias[i],
        duty: bs.gDuty[i],
        ax,
        lat,
        photo: ax.photo + lat.photo,
        jaw: ax.jaw + lat.jaw,
        gut: gutSum,
        fin: ax.fin + lat.fin,
        vac: ax.vac + lat.vac,
        migrated: bs.bMigrated[i] === 1,
        birthBasin: bs.bBirthBasin[i],
        geom: buildBodyGeometry(morph, bs.bMass[i]),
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
      colCount = 0;
    const perBasinPop: number[] = [];
    const chemTotals: [number, number, number, number] = [0, 0, 0, 0];
    const nodeCounts = new Int32Array(6);
    const nodeBiomass = new Int32Array(6);

    for (const bs of basins) {
      perBasinPop.push(bs.bodyCount);
      totalPop += bs.bodyCount;
      for (let sp = 0; sp < 4; sp++) {
        let s = 0;
        const off = sp * N;
        for (let i = 0; i < N; i++) s += bs.chem[off + i];
        chemTotals[sp] += s;
      }
      for (let i = 0; i < bs.bodyCount; i++) {
        totalBiomass += bs.bMass[i];
        mSum += bs.bMass[i];
        gSum += bs.bGen[i];
        toxSum += bs.gToxLoad[i];
        detSum += bs.gDetLoad[i];
        rxSum += bs.gRxRate[i];
        if (bs.bCompSize[i] >= 2) colCount++;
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
      maxGeneration,
      colonyFrac: totalPop > 0 ? colCount / totalPop : 0,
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

/** Incremental non-blocking paired slot-swapped E1-Direct Era Duel runner (keeps browser UI responsive!). */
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
            jaw: v.jaw,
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

/** Exact paired slot-swapped E1-Direct Era Duel (Cohort A vs Cohort B in a common arena with mutation frozen). */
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
