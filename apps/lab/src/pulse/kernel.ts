// Pulse: Exact integer 2D active-matter soft-creature kernel ("No Free Thrust").
// Zero magic thrust (gDrive = 0), anisotropic Purcell bond drag, 2-channel bioelectric (u, v)
// excitable bus, 7->4->5 int8 closed-loop GRN, exact matter conservation, strain-fracture fission.

export const GRID = 128;
export const GRID_SIZE = GRID * GRID; // 16384 tiles
export const SCALE = 1024; // 1/1024 tile fixed-point
export const WORLD = GRID * SCALE; // 131072
export const WORLD_MASK = WORLD - 1;
export const HALF_WORLD = WORLD >> 1;

export const MAX_BONDS_PER_CELL = 4;
export const GENOME_LEN = 57; // 7->4->5 int8: W1(28) + B1(4) + W2(20) + B2(5)
export const GRN_IN = 7;
export const GRN_HID = 4;
export const GRN_OUT = 5;

const MAX_V = 960; // high safety bound; pair forces are bounded symmetrically so Newton's 3rd law never clips
const CONTACT_DIST = 1120; // ~1.09 tiles contact diameter
const REST_LEN = 1536; // 1.50 tiles default bond rest length
const BIRTH_DIST = 1040; // slightly compressed at birth -> internal growth packing pressure
const MAX_STORE = 420;

// Exact integer trig LUTs (256 angles = full circle, amplitude 256)
const SIN256 = new Int16Array(256);
const COS256 = new Int16Array(256);
for (let a = 0; a < 256; a++) {
  const rad = (a * Math.PI * 2) / 256;
  SIN256[a] = Math.round(Math.sin(rad) * 256);
  COS256[a] = Math.round(Math.cos(rad) * 256);
}

// Integer octant atan LUT: index 0..64 -> angle 0..32 (0..45 deg)
const ATAN64 = new Uint8Array(65);
for (let k = 0; k <= 64; k++) {
  ATAN64[k] = Math.round((Math.atan(k / 64) * 256) / (Math.PI * 2));
}

/** Deterministic integer atan2 returning angle in [0, 255]. */
export function atan2Int(dy: number, dx: number): number {
  if (dx === 0 && dy === 0) return 0;
  const ax = dx < 0 ? -dx : dx;
  const ay = dy < 0 ? -dy : dy;
  let base: number;
  if (ax >= ay) {
    const idx = Math.trunc((ay * 64) / ax);
    base = ATAN64[idx];
  } else {
    const idx = Math.trunc((ax * 64) / ay);
    base = 64 - ATAN64[idx];
  }
  if (dx >= 0) {
    return dy >= 0 ? base & 255 : (256 - base) & 255;
  }
  return dy >= 0 ? (128 - base) & 255 : (128 + base) & 255;
}

/** Signed 8-bit wrapped angle difference in [-128, 127]. */
function wrapAngle8(a: number): number {
  let d = a & 255;
  if (d >= 128) d -= 256;
  return d;
}

/** Shortest signed torus delta in [-HALF_WORLD, HALF_WORLD - 1]. */
export function wrapDelta(d: number): number {
  return ((d + WORLD + HALF_WORLD) & WORLD_MASK) - HALF_WORLD;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Deterministic order-independent counter PRNG (32-bit unsigned). */
export function hash32(a: number, b: number, c: number, d: number): number {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13) ^ (c >>> 0), 0xc2b2ae35) >>> 0;
  h = Math.imul(h ^ (h >>> 16) ^ (d >>> 0), 0x27d4eb2f) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

export interface PulseConfig {
  seed: number;
  maxCells: number;
  /** 1 = anisotropic Purcell drag, 0 = isotropic drag control */
  anisotropic: number;
  /** 1 = split-screen Purcell assay (top half anisotropic, bottom half isotropic, no food/death) */
  splitAssay: number;
  /** Tangential drag numerator (/256), e.g. 16 = 1/16 */
  dragPar: number;
  /** Normal/broadside drag numerator (/256), e.g. 85 = 1/3 */
  dragPerp: number;
  /** Isotropic drag numerator (/256), e.g. 50 */
  dragIso: number;
  /** Gap junction bioelectric conduction strength (/64) */
  gapCond: number;
  /** Bond spring stiffness (/256) */
  kSpring: number;
  /** Hinge bending stiffness (/64) */
  kBend: number;
  /** Steric contact repulsion stiffness (/256) */
  kContact: number;
  /** Max muscle bond length modulation (in 1/1024 tile units) */
  restAmp: number;
  /** Max muscle hinge bend modulation (in 256-angle units) */
  bendAmp: number;
  /** Bond tensile break extension beyond rest length (1/1024 tile) */
  breakExt: number;
  /** Local food gradient noise amplitude (Colizzi 2020) */
  gradNoise: number;
  /** Number of drifting nutrient blooms */
  bloomCount: number;
  /** Bloom radius in tiles */
  bloomRadius: number;
  /** Bloom drift speed numerator (1/1024 tiles per env update) */
  bloomSpeed: number;
  /** Total initial matter in the world */
  totalMatter: number;
  /** Max ambient food uptake per step at hardness h=0 */
  baseUptake: number;
  /** Hardness difference required to drain softer foreign tissue */
  hardMargin: number;
  /** Predation bite drain rate numerator (/128) */
  biteRate: number;
  /** Store threshold for mitosis */
  divStore: number;
  /** Minimum living store before starvation death */
  minStore: number;
  /** Maximum cell age in steps (0 = disable) */
  maxAge: number;
  /** Muscle effort per 1 unit of metabolic energy */
  effortPerUnit: number;
  /** Mutation probability numerator (/256) per division */
  mutRate: number;
  /** Mutation step amplitude on int8 weights */
  mutAmp: number;
  /** Environment update stride (steps) */
  envPeriod: number;
  /** 1 = enable mitosis/death/feeding; 0 = pure locomotion physics assay */
  ecology: number;
}

export function defaultConfig(): PulseConfig {
  return {
    seed: 1,
    maxCells: 1024,
    anisotropic: 1,
    splitAssay: 0,
    dragPar: 14,
    dragPerp: 140,
    dragIso: 50,
    gapCond: 2,
    kSpring: 96,
    kBend: 148,
    kContact: 88,
    restAmp: 128,
    bendAmp: 66,
    breakExt: 640,
    gradNoise: 52,
    bloomCount: 8,
    bloomRadius: 11,
    bloomSpeed: 160,
    totalMatter: 200000,
    baseUptake: 7,
    hardMargin: 42,
    biteRate: 8,
    divStore: 185,
    minStore: 20,
    maxAge: 3600,
    effortPerUnit: 720,
    mutRate: 40,
    mutAmp: 6,
    envPeriod: 8,
    ecology: 1,
  };
}

export interface PulseCensus {
  step: number;
  cells: number;
  bodies: number;
  specks: number;
  multiBodies: number;
  multiCells: number;
  meanBodySize: number;
  maxBodySize: number;
  grazers: number;
  omnivores: number;
  hunters: number;
  meanHardness: number;
  meanMuscle: number;
  meanSpeedFx: number;
  multiSpeedFx: number;
  /** Mean center-of-mass translation speed of multi-cell bodies (separates true propulsion from in-place wiggling!). */
  multiCmSpeedFx: number;
  speckSpeedFx: number;
  totalFood: number;
  totalCarrion: number;
  totalStore: number;
  reservoir: number;
  residual: number;
  births: number;
  deaths: number;
  fractures: number;
  multiFissions: number;
  predationDrain: number;
  lineageCounts: [number, number, number, number];
}

// Helper to pack a clean 7->4->5 int8 genome from structured specs
// Inputs: 0:store, 1:u, 2:nbU, 3:strain, 4:gradPar, 5:gradPerp, 6:foreign
// Outputs: 0:duGrn, 1:muscleGain, 2:divAngle, 3:braceAff, 4:targetH
export function buildGenome(spec: {
  w1: number[][]; // 4 x 7
  b1: number[]; // 4
  w2: number[][]; // 5 x 4
  b2: number[]; // 5
}): Int8Array {
  const g = new Int8Array(GENOME_LEN);
  let p = 0;
  for (let k = 0; k < GRN_HID; k++) {
    for (let j = 0; j < GRN_IN; j++) g[p++] = clamp(Math.round(spec.w1[k][j]), -127, 127);
  }
  for (let k = 0; k < GRN_HID; k++) g[p++] = clamp(Math.round(spec.b1[k]), -127, 127);
  for (let m = 0; m < GRN_OUT; m++) {
    for (let k = 0; k < GRN_HID; k++) g[p++] = clamp(Math.round(spec.w2[m][k]), -127, 127);
  }
  for (let m = 0; m < GRN_OUT; m++) g[p++] = clamp(Math.round(spec.b2[m]), -127, 127);
  return g;
}

/**
 * Founder Motif 0: Undulating Whip (emerald grazer, traveling wave + klinotaxis steering).
 * Hidden 0: own u (pacemaker excitation)
 * Hidden 1: neighbor u + strain (traveling wave relay + proprioception)
 * Hidden 2: noisy lateral food gradient (steering DC bias into u)
 * Hidden 3: foreign contact (escape burst)
 */
export function whipGenome(): Int8Array {
  return buildGenome({
    w1: [
      [0, 68, 0, 0, 0, 0, 0], // h0: rock-solid self u pacemaker excitation
      [0, 0, 64, -10, 0, 0, 0], // h1: upstream wave relay + proprioceptive stretch reflex
      [0, 0, 0, 0, -10, -48, 0], // h2: chemotactic food steering (-gradPerp curves TOWARD food!)
      [0, 0, 0, 0, 0, 0, 64], // h3: foreign contact reflex
    ],
    b1: [0, 0, 0, 0],
    w2: [
      [56, 44, 48, 12], // out0: duGrn (56*u + 44*nbU -> rock-solid ~75 deg phase lag traveling wave + steering!)
      [0, 0, -8, 22], // out1: muscleGain
      [0, 0, 0, 0], // out2: divAngle (0 = straight whip)
      [0, 0, 0, 0], // out3: braceAff
      [0, 0, 0, 18], // out4: hardness (soft grazer, slightly firms on contact)
    ],
    b2: [0, 98, 0, 14, -110], // soft h~18, strong muscle 98, straight chain, cohesive no-brace
  });
}

/**
 * Founder Motif 1: Pulsing Ring / Bell (curved braced arch/ring, teal-gold omnivore/grazer).
 */
export function bellGenome(): Int8Array {
  return buildGenome({
    w1: [
      [0, 68, 0, 0, 0, 0, 0],
      [0, 0, 64, -10, 0, 0, 0],
      [0, 0, 0, 0, -10, -44, 0],
      [0, 0, 0, 0, 0, 0, 64],
    ],
    b1: [0, 0, 0, 0],
    w2: [
      [56, 42, 46, 12], // duGrn
      [0, 0, -8, 18], // muscleGain
      [0, 0, 0, 0], // divAngle
      [0, 0, 0, 0], // braceAff
      [0, 0, 0, 28], // hardness
    ],
    b2: [0, 100, 42, 84, -86], // h~42, strong braces (+84), curved +42
  });
}

/**
 * Founder Motif 2: Sweeping V-Paddle (bilateral branched arms via u-modulated divAngle, amber-crimson hunter/omnivore).
 */
export function paddleGenome(): Int8Array {
  return buildGenome({
    w1: [
      [0, 68, 0, 0, 0, 0, 0],
      [0, 0, 64, -10, 0, 0, 0],
      [0, 0, 0, 0, -12, -48, 0],
      [0, 0, 0, 0, 0, 0, 72],
    ],
    b1: [0, 0, 0, 0],
    w2: [
      [56, 44, 48, 24], // duGrn (surges on foreign contact!)
      [0, 0, -8, 26], // muscleGain
      [44, 0, 0, 0], // divAngle flips left/right with u -> bilateral V-paddle!
      [0, 0, 0, 0], // braceAff
      [0, 0, 0, 72], // hardness rises sharply on foreign contact -> predatory bite!
    ],
    b2: [0, 98, 0, 28, -28], // baseline h~100 (omnivore-hunter that spikes to h~172 on contact!)
  });
}

/**
 * Founder Motif 3: Passive Unicellular Speck (cheap, ultra-soft fast grazer, non-adhesive, zero muscle).
 */
export function speckGenome(): Int8Array {
  return buildGenome({
    w1: [
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
    ],
    b1: [0, 0, 0, 0],
    w2: [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    b2: [0, 0, 0, -118, -122], // h~6 (ultra-soft grazer), zero muscle, non-adhesive unicellular
  });
}

export class PulseWorld {
  readonly cfg: PulseConfig;
  readonly maxCells: number;
  readonly maxBonds: number;

  step = 0;
  initialMatter = 0;
  reservoir = 0;
  nextUid = 1;

  // Counters
  births = 0;
  deaths = 0;
  fractures = 0;
  multiFissions = 0;
  predationDrain = 0;

  // Environment fields (128x128)
  readonly food = new Int32Array(GRID_SIZE);
  readonly carrion = new Int32Array(GRID_SIZE);

  // Cell state (AoS->SoA typed arrays)
  readonly alive: Uint8Array;
  readonly uid: Int32Array;
  readonly lineage: Uint8Array; // founder motif origin 0..3
  readonly age: Int32Array;
  readonly x: Int32Array;
  readonly y: Int32Array;
  readonly vx: Int32Array;
  readonly vy: Int32Array;
  readonly store: Int32Array;
  readonly u: Int16Array;
  readonly v: Int16Array;
  readonly h: Uint8Array; // membrane hardness [0, 255]
  readonly mother: Int16Array; // parent cell slot or -1
  readonly heading: Uint8Array; // 0..255 fallback heading for unbonded cells
  readonly restBend: Int8Array; // developmental neutral bend angle [-80, 80]
  readonly effortCarry: Int32Array;

  // Per-cell GRN outputs (stored for rendering & diagnostics)
  readonly duGrn: Int16Array;
  readonly muscleGain: Uint8Array;
  readonly divAngle: Int8Array;
  readonly braceAff: Int8Array;
  readonly targetH: Uint8Array;

  // Per-cell genomes (flat Int8Array: maxCells * GENOME_LEN)
  readonly genomes: Int8Array;

  // Bond pool (undirected)
  readonly bondActive: Uint8Array;
  readonly bondA: Int16Array;
  readonly bondB: Int16Array;
  readonly bondRest: Int16Array;
  readonly bondIsBrace: Uint8Array;
  readonly bondStrain: Int16Array; // last step signed stretch (dist - rest)
  bondCount = 0;

  // Per-cell adjacency (up to MAX_BONDS_PER_CELL)
  readonly deg: Uint8Array;
  readonly adjNode: Int16Array;
  readonly adjBond: Int16Array;

  // Connected component info (updated each step)
  readonly bodyId: Int16Array;
  readonly bodySize: Int16Array;

  // Scratch buffers (zero allocation during step!)
  private readonly bucketHead = new Int16Array(GRID_SIZE);
  private readonly bucketNext: Int16Array;
  private readonly fx: Int32Array;
  private readonly fy: Int32Array;
  private readonly uNext: Int16Array;
  private readonly vNext: Int16Array;
  private readonly nbUSum: Int32Array;
  private readonly nbUWt: Int16Array;
  private readonly nbVSum: Int32Array;
  private readonly nbVWt: Int16Array;
  private readonly strainSum: Int32Array;
  private readonly strainCnt: Int16Array;
  private readonly contactStrain: Int16Array;
  private readonly foreignFlag: Uint8Array;
  private readonly axTx: Int32Array;
  private readonly axTy: Int32Array;
  private readonly normVxSum: Int32Array;
  private readonly normVySum: Int32Array;
  private readonly wantUptake: Int16Array;
  private readonly tileWant = new Int32Array(GRID_SIZE);
  private readonly storeSnap: Int32Array;
  private readonly hSnap: Uint8Array;
  private readonly drainAcc: Int32Array;
  private readonly bfsQueue: Int16Array;
  private readonly compRoot: Int16Array;
  private readonly grnIn = new Int32Array(GRN_IN);
  private readonly grnHid = new Int32Array(GRN_HID);
  private readonly grnOut = new Int32Array(GRN_OUT);

  // Drifting bloom parameters (deterministic orbits)
  private readonly bloomX0: Int32Array;
  private readonly bloomY0: Int32Array;
  private readonly bloomVx: Int32Array;
  private readonly bloomVy: Int32Array;
  private readonly bloomPhase: Int32Array;

  constructor(config?: Partial<PulseConfig>, autoSeed = true) {
    this.cfg = { ...defaultConfig(), ...config };
    this.maxCells = this.cfg.maxCells;
    this.maxBonds = this.maxCells * 3;

    const N = this.maxCells;
    const B = this.maxBonds;

    this.alive = new Uint8Array(N);
    this.uid = new Int32Array(N);
    this.lineage = new Uint8Array(N);
    this.age = new Int32Array(N);
    this.x = new Int32Array(N);
    this.y = new Int32Array(N);
    this.vx = new Int32Array(N);
    this.vy = new Int32Array(N);
    this.store = new Int32Array(N);
    this.u = new Int16Array(N);
    this.v = new Int16Array(N);
    this.h = new Uint8Array(N);
    this.mother = new Int16Array(N).fill(-1);
    this.heading = new Uint8Array(N);
    this.restBend = new Int8Array(N);
    this.effortCarry = new Int32Array(N);

    this.duGrn = new Int16Array(N);
    this.muscleGain = new Uint8Array(N);
    this.divAngle = new Int8Array(N);
    this.braceAff = new Int8Array(N);
    this.targetH = new Uint8Array(N);
    this.genomes = new Int8Array(N * GENOME_LEN);

    this.bondActive = new Uint8Array(B);
    this.bondA = new Int16Array(B);
    this.bondB = new Int16Array(B);
    this.bondRest = new Int16Array(B);
    this.bondIsBrace = new Uint8Array(B);
    this.bondStrain = new Int16Array(B);

    this.deg = new Uint8Array(N);
    this.adjNode = new Int16Array(N * MAX_BONDS_PER_CELL).fill(-1);
    this.adjBond = new Int16Array(N * MAX_BONDS_PER_CELL).fill(-1);

    this.bodyId = new Int16Array(N);
    this.bodySize = new Int16Array(N);

    this.bucketNext = new Int16Array(N);
    this.fx = new Int32Array(N);
    this.fy = new Int32Array(N);
    this.uNext = new Int16Array(N);
    this.vNext = new Int16Array(N);
    this.nbUSum = new Int32Array(N);
    this.nbUWt = new Int16Array(N);
    this.nbVSum = new Int32Array(N);
    this.nbVWt = new Int16Array(N);
    this.strainSum = new Int32Array(N);
    this.strainCnt = new Int16Array(N);
    this.contactStrain = new Int16Array(N);
    this.foreignFlag = new Uint8Array(N);
    this.axTx = new Int32Array(N);
    this.axTy = new Int32Array(N);
    this.normVxSum = new Int32Array(N);
    this.normVySum = new Int32Array(N);
    this.wantUptake = new Int16Array(N);
    this.storeSnap = new Int32Array(N);
    this.hSnap = new Uint8Array(N);
    this.drainAcc = new Int32Array(N);
    this.bfsQueue = new Int16Array(N);
    this.compRoot = new Int16Array(N);

    const bc = Math.max(1, this.cfg.bloomCount);
    this.bloomX0 = new Int32Array(bc);
    this.bloomY0 = new Int32Array(bc);
    this.bloomVx = new Int32Array(bc);
    this.bloomVy = new Int32Array(bc);
    this.bloomPhase = new Int32Array(bc);

    for (let k = 0; k < bc; k++) {
      const h1 = hash32(this.cfg.seed, 11, k, 1);
      const h2 = hash32(this.cfg.seed, 11, k, 2);
      const h3 = hash32(this.cfg.seed, 11, k, 3);
      this.bloomX0[k] = (h1 & WORLD_MASK);
      this.bloomY0[k] = (h2 & WORLD_MASK);
      const ang = h3 & 255;
      this.bloomVx[k] = Math.trunc((COS256[ang] * this.cfg.bloomSpeed) / 256);
      this.bloomVy[k] = Math.trunc((SIN256[ang] * this.cfg.bloomSpeed) / 256);
      this.bloomPhase[k] = (h3 >>> 8) & 255;
    }

    if (autoSeed) {
      if (this.cfg.splitAssay) {
        this.seedPurcellAssay();
      } else {
        this.seedEcosystem();
      }
    }
  }

  /** Allocate a free cell slot, or -1 if full. */
  private allocCell(): number {
    for (let i = 0; i < this.maxCells; i++) {
      if (!this.alive[i]) return i;
    }
    return -1;
  }

  /** Spawn a single cell using matter taken from reservoir (if takeFromReservoir=true). */
  spawnCell(
    x: number,
    y: number,
    store: number,
    genome: Int8Array,
    opts?: {
      lineage?: number;
      u?: number;
      v?: number;
      h?: number;
      heading?: number;
      restBend?: number;
      mother?: number;
      fromReservoir?: boolean;
    },
  ): number {
    const id = this.allocCell();
    if (id < 0) return -1;
    const s = Math.max(1, Math.trunc(store));
    if (opts?.fromReservoir) {
      if (this.reservoir < s) return -1;
      this.reservoir -= s;
    }
    this.alive[id] = 1;
    this.uid[id] = this.nextUid++;
    this.lineage[id] = opts?.lineage ?? 0;
    this.age[id] = 0;
    this.x[id] = ((x % WORLD) + WORLD) & WORLD_MASK;
    this.y[id] = ((y % WORLD) + WORLD) & WORLD_MASK;
    this.vx[id] = 0;
    this.vy[id] = 0;
    this.store[id] = s;
    this.u[id] = clamp(Math.trunc(opts?.u ?? 0), -127, 127);
    this.v[id] = clamp(Math.trunc(opts?.v ?? 0), -127, 127);
    const defaultH = clamp(genome[GENOME_LEN - 1] + 128, 0, 255);
    this.h[id] = clamp(Math.trunc(opts?.h ?? defaultH), 0, 255);
    this.targetH[id] = this.h[id];
    this.mother[id] = opts?.mother ?? -1;
    this.heading[id] = (opts?.heading ?? 0) & 255;
    this.restBend[id] = clamp(Math.trunc(opts?.restBend ?? 0), -80, 80);
    this.effortCarry[id] = 0;
    this.duGrn[id] = 0;
    this.muscleGain[id] = Math.max(0, genome[GENOME_LEN - 4]);
    this.divAngle[id] = genome[GENOME_LEN - 3];
    this.braceAff[id] = genome[GENOME_LEN - 2];
    this.deg[id] = 0;
    const base = id * MAX_BONDS_PER_CELL;
    for (let k = 0; k < MAX_BONDS_PER_CELL; k++) {
      this.adjNode[base + k] = -1;
      this.adjBond[base + k] = -1;
    }
    this.genomes.set(genome, id * GENOME_LEN);
    return id;
  }

  hasBond(a: number, b: number): boolean {
    const da = this.deg[a];
    const base = a * MAX_BONDS_PER_CELL;
    for (let k = 0; k < da; k++) if (this.adjNode[base + k] === b) return true;
    return false;
  }

  addBond(a: number, b: number, rest = REST_LEN, isBrace = 0): number {
    if (a === b || a < 0 || b < 0 || !this.alive[a] || !this.alive[b]) return -1;
    if (this.deg[a] >= MAX_BONDS_PER_CELL || this.deg[b] >= MAX_BONDS_PER_CELL) return -1;
    if (this.hasBond(a, b)) return -1;
    let slot = -1;
    for (let e = 0; e < this.maxBonds; e++) {
      if (!this.bondActive[e]) {
        slot = e;
        break;
      }
    }
    if (slot < 0) return -1;
    this.bondActive[slot] = 1;
    this.bondA[slot] = a;
    this.bondB[slot] = b;
    this.bondRest[slot] = rest;
    this.bondIsBrace[slot] = isBrace ? 1 : 0;
    this.bondStrain[slot] = 0;
    const da = this.deg[a]++;
    this.adjNode[a * MAX_BONDS_PER_CELL + da] = b;
    this.adjBond[a * MAX_BONDS_PER_CELL + da] = slot;
    const db = this.deg[b]++;
    this.adjNode[b * MAX_BONDS_PER_CELL + db] = a;
    this.adjBond[b * MAX_BONDS_PER_CELL + db] = slot;
    this.bondCount++;
    return slot;
  }

  removeBond(e: number): void {
    if (!this.bondActive[e]) return;
    const a = this.bondA[e];
    const b = this.bondB[e];
    this.bondActive[e] = 0;
    this.bondCount--;
    this.detachAdj(a, e);
    this.detachAdj(b, e);
    if (this.mother[a] === b) this.mother[a] = -1;
    if (this.mother[b] === a) this.mother[b] = -1;
  }

  private detachAdj(node: number, e: number): void {
    const d = this.deg[node];
    const base = node * MAX_BONDS_PER_CELL;
    for (let k = 0; k < d; k++) {
      if (this.adjBond[base + k] === e) {
        const last = d - 1;
        this.adjNode[base + k] = this.adjNode[base + last];
        this.adjBond[base + k] = this.adjBond[base + last];
        this.adjNode[base + last] = -1;
        this.adjBond[base + last] = -1;
        this.deg[node] = last;
        return;
      }
    }
  }

  /** Spawn a 4-cell undulating whip centered near (cx, cy) heading along angle `ang`. */
  spawnWhip(cx: number, cy: number, ang: number, genome: Int8Array, store = 130, lineage = 0, phaseOffset = 0, fromReservoir = true): number[] {
    const dx = Math.trunc((COS256[ang & 255] * REST_LEN) / 256);
    const dy = Math.trunc((SIN256[ang & 255] * REST_LEN) / 256);
    const ids: number[] = [];
    // Head at 0, tail at 3; wave travels 0 -> 1 -> 2 -> 3 propelling toward 0 (heading `ang`)
    for (let k = 0; k < 4; k++) {
      const px = cx - dx * k;
      const py = cy - dy * k;
      const ph = (phaseOffset - k * 56) & 255;
      const u0 = Math.trunc((SIN256[ph] * 90) / 256);
      const v0 = Math.trunc((-COS256[ph] * 60) / 256);
      const id = this.spawnCell(px, py, store, genome, {
        lineage,
        u: u0,
        v: v0,
        heading: ang,
        mother: k > 0 ? ids[k - 1] : -1,
        fromReservoir,
      });
      if (id < 0) break;
      ids.push(id);
      if (k > 0) this.addBond(ids[k - 1], id, REST_LEN, 0);
    }
    return ids;
  }

  /** Spawn a 5-cell pulsing braced bell / ring. */
  spawnBell(cx: number, cy: number, ang: number, genome: Int8Array, store = 130, lineage = 1, fromReservoir = true): number[] {
    const fx = COS256[ang & 255];
    const fy = SIN256[ang & 255];
    const nx = -fy;
    const ny = fx;
    const pt = (f: number, n: number): [number, number] => [
      cx + Math.trunc((fx * f + nx * n) / 256),
      cy + Math.trunc((fy * f + ny * n) / 256),
    ];
    // 0: apex, 1: left shoulder, 2: right shoulder, 3: left rim, 4: right rim
    const coords: [number, number][] = [
      pt(1200, 0),
      pt(0, 1050),
      pt(0, -1050),
      pt(-1350, 1200),
      pt(-1350, -1200),
    ];
    const parents = [-1, 0, 0, 1, 2];
    const uInit = [95, 25, 25, -75, -75];
    const vInit = [-30, 50, 50, 40, 40];
    const bends = [0, 32, -32, 0, 0];
    const ids: number[] = [];
    for (let k = 0; k < 5; k++) {
      const id = this.spawnCell(coords[k][0], coords[k][1], store, genome, {
        lineage,
        u: uInit[k],
        v: vInit[k],
        heading: ang,
        restBend: bends[k],
        mother: parents[k] >= 0 ? ids[parents[k]] : -1,
        fromReservoir,
      });
      if (id < 0) return ids;
      ids.push(id);
    }
    this.addBond(ids[0], ids[1], REST_LEN, 0);
    this.addBond(ids[0], ids[2], REST_LEN, 0);
    this.addBond(ids[1], ids[2], 1950, 1); // muscular cross-brace!
    this.addBond(ids[1], ids[3], REST_LEN, 0);
    this.addBond(ids[2], ids[4], REST_LEN, 0);
    return ids;
  }

  /** Spawn a 5-cell sweeping V-paddle (apex + two articulated rowing wings). */
  spawnPaddle(cx: number, cy: number, ang: number, genome: Int8Array, store = 130, lineage = 2, fromReservoir = true): number[] {
    const fx = COS256[ang & 255];
    const fy = SIN256[ang & 255];
    const nx = -fy;
    const ny = fx;
    const pt = (f: number, n: number): [number, number] => [
      cx + Math.trunc((fx * f + nx * n) / 256),
      cy + Math.trunc((fy * f + ny * n) / 256),
    ];
    const coords: [number, number][] = [
      pt(1200, 0),
      pt(0, 1000),
      pt(0, -1000),
      pt(-1350, 1650),
      pt(-1350, -1650),
    ];
    const parents = [-1, 0, 0, 1, 2];
    const uInit = [90, 20, -20, -70, 70];
    const vInit = [-35, 55, -55, 35, -35];
    const bends = [0, 18, -18, 0, 0];
    const ids: number[] = [];
    for (let k = 0; k < 5; k++) {
      const id = this.spawnCell(coords[k][0], coords[k][1], store, genome, {
        lineage,
        u: uInit[k],
        v: vInit[k],
        heading: ang,
        restBend: bends[k],
        mother: parents[k] >= 0 ? ids[parents[k]] : -1,
        fromReservoir,
      });
      if (id < 0) return ids;
      ids.push(id);
    }
    this.addBond(ids[0], ids[1], REST_LEN, 0);
    this.addBond(ids[0], ids[2], REST_LEN, 0);
    this.addBond(ids[1], ids[3], REST_LEN, 0);
    this.addBond(ids[2], ids[4], REST_LEN, 0);
    return ids;
  }

  /** Seed the full Active Matter Ecosystem with 4 founder motifs & drifting blooms. */
  seedEcosystem(): void {
    this.food.fill(0);
    this.carrion.fill(0);
    this.reservoir = this.cfg.totalMatter;

    const gWhip = whipGenome();
    const gBell = bellGenome();
    const gPaddle = paddleGenome();
    const gSpeck = speckGenome();

    // Seed 14 whips (56 cells), 10 bells (50 cells), 10 V-paddles (50 cells), 48 specks (48 cells)
    // Placed near blooms and across the torus deterministically
    const bc = Math.max(1, this.cfg.bloomCount);
    const placeAroundBloom = (idx: number, stream: number): [number, number, number] => {
      const bk = idx % bc;
      const h1 = hash32(this.cfg.seed, stream, idx, 1);
      const h2 = hash32(this.cfg.seed, stream, idx, 2);
      const ang = h1 & 255;
      const rad = ((h2 & 1023) * 12); // 0..12 tiles from bloom center
      const cx = (this.bloomX0[bk] + Math.trunc((COS256[ang] * rad) / 256) + WORLD) & WORLD_MASK;
      const cy = (this.bloomY0[bk] + Math.trunc((SIN256[ang] * rad) / 256) + WORLD) & WORLD_MASK;
      const heading = (h2 >>> 10) & 255;
      return [cx, cy, heading];
    };

    for (let i = 0; i < 14; i++) {
      const [cx, cy, ang] = placeAroundBloom(i, 101);
      this.spawnWhip(cx, cy, ang, gWhip, 130, 0, (i * 37) & 255, true);
    }
    for (let i = 0; i < 10; i++) {
      const [cx, cy, ang] = placeAroundBloom(i, 102);
      this.spawnBell(cx, cy, ang, gBell, 130, 1, true);
    }
    for (let i = 0; i < 10; i++) {
      const [cx, cy, ang] = placeAroundBloom(i, 103);
      this.spawnPaddle(cx, cy, ang, gPaddle, 135, 2, true);
    }
    for (let i = 0; i < 48; i++) {
      const [cx, cy, ang] = placeAroundBloom(i, 104);
      this.spawnCell(cx, cy, 130, gSpeck, { lineage: 3, heading: ang, fromReservoir: true });
    }

    // Warm-start the drifting blooms using remaining reservoir (keeping ~30% in reservoir for recycling)
    for (let k = 0; k < 6; k++) {
      this.updateEnvironment(true);
    }

    this.initialMatter = this.matterTotal();
    this.computeComponents();
  }

  /**
   * Seed the split-screen Purcell Swim Assay:
   * Top half (y < 64): Anisotropic Purcell drag -> wave whip, bell, and V-paddle glide swiftly!
   * Bottom half (y >= 64): Isotropic drag twin -> identical twins wiggle in place with ~0 net thrust!
   */
  seedPurcellAssay(): void {
    this.food.fill(0);
    this.carrion.fill(0);
    this.reservoir = this.cfg.totalMatter;

    const gWhip = whipGenome();
    const gBell = bellGenome();
    const gPaddle = paddleGenome();

    // Top lane (Anisotropic drag: y = 18, 34, 50 tiles)
    this.spawnWhip(28 * SCALE, 18 * SCALE, 0, gWhip, 300, 0, 0, true);
    this.spawnBell(28 * SCALE, 34 * SCALE, 0, gBell, 300, 1, true);
    this.spawnPaddle(28 * SCALE, 50 * SCALE, 0, gPaddle, 300, 2, true);

    // Bottom lane (Isotropic drag control twins: y = 82, 98, 114 tiles)
    this.spawnWhip(28 * SCALE, 82 * SCALE, 0, gWhip, 300, 0, 0, true);
    this.spawnBell(28 * SCALE, 98 * SCALE, 0, gBell, 300, 1, true);
    this.spawnPaddle(28 * SCALE, 114 * SCALE, 0, gPaddle, 300, 2, true);

    this.initialMatter = this.matterTotal();
    this.computeComponents();
  }

  /** Finalize initialMatter after manual custom seeding in tests. */
  lockInitialMatter(): void {
    this.initialMatter = this.matterTotal();
    this.computeComponents();
  }

  matterTotal(): number {
    let s = this.reservoir;
    for (let i = 0; i < GRID_SIZE; i++) s += this.food[i] + this.carrion[i];
    for (let i = 0; i < this.maxCells; i++) if (this.alive[i]) s += this.store[i];
    return s;
  }

  matterResidual(): number {
    return this.matterTotal() - this.initialMatter;
  }

  /** Connected components via iterative BFS, labeling each component by its min slot id. */
  computeComponents(): void {
    const N = this.maxCells;
    this.bodyId.fill(-1);
    this.bodySize.fill(0);
    const q = this.bfsQueue;
    for (let i = 0; i < N; i++) {
      if (!this.alive[i] || this.bodyId[i] !== -1) continue;
      let head = 0;
      let tail = 0;
      q[tail++] = i;
      this.bodyId[i] = i;
      while (head < tail) {
        const cur = q[head++];
        const d = this.deg[cur];
        const base = cur * MAX_BONDS_PER_CELL;
        for (let k = 0; k < d; k++) {
          const nb = this.adjNode[base + k];
          if (nb >= 0 && this.alive[nb] && this.bodyId[nb] === -1) {
            this.bodyId[nb] = i;
            q[tail++] = nb;
          }
        }
      }
      this.bodySize[i] = tail;
    }
  }

  private rebuildSpatialHash(): void {
    this.bucketHead.fill(-1);
    const N = this.maxCells;
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const tx = this.x[i] >> 10;
      const ty = this.y[i] >> 10;
      const tile = (ty << 7) | tx;
      this.bucketNext[i] = this.bucketHead[tile];
      this.bucketHead[tile] = i;
    }
  }

  private evalGrn(cellIdx: number): void {
    const g = this.genomes;
    const inp = this.grnIn;
    const hid = this.grnHid;
    const out = this.grnOut;
    let p = cellIdx * GENOME_LEN;

    // Hidden layer: W1 (4x7) + B1 (4)
    const b1Start = p + GRN_HID * GRN_IN;
    for (let k = 0; k < GRN_HID; k++) {
      let acc = g[b1Start + k] << 6;
      for (let j = 0; j < GRN_IN; j++) {
        acc += g[p++] * inp[j];
      }
      hid[k] = clamp(acc >> 6, -127, 127);
    }

    // Output layer: W2 (5x4) + B2 (5)
    p = b1Start + GRN_HID;
    const b2Start = p + GRN_OUT * GRN_HID;
    for (let m = 0; m < GRN_OUT; m++) {
      let acc = g[b2Start + m] << 6;
      for (let k = 0; k < GRN_HID; k++) {
        acc += g[p++] * hid[k];
      }
      out[m] = clamp(acc >> 6, -127, 127);
    }
  }

  private getBloomPos(k: number): [number, number] {
    const t = Math.trunc(this.step / Math.max(1, this.cfg.envPeriod));
    const bx = (this.bloomX0[k] + this.bloomVx[k] * t) & WORLD_MASK;
    const by = (this.bloomY0[k] + this.bloomVy[k] * t) & WORLD_MASK;
    return [bx >> 10, by >> 10];
  }

  private updateEnvironment(warmup = false): void {
    const food = this.food;
    const carrion = this.carrion;
    const bc = Math.max(1, this.cfg.bloomCount);
    const rad = this.cfg.bloomRadius;
    const rad2 = rad * rad;

    // 1. Slow carrion recycling -> reservoir, and crisp bloom wake fade -> reservoir
    if (!warmup) {
      const phase = (this.step >> 3) & 7;
      for (let t = 0; t < GRID_SIZE; t++) {
        const c = carrion[t];
        if (c > 0) {
          // Slow organic recycling (~250-350 step lifetime, zero permanent traps!)
          const dec = c >= 32 ? c >> 5 : ((t + phase) & 7) === 0 ? 1 : 0;
          if (dec > 0) {
            carrion[t] = c - dec;
            this.reservoir += dec;
          }
        }
        const f = food[t];
        if (f > 0) {
          // Clean wake decay so abandoned blooms clear out and stationary specks starve between blooms
          const dec = f >= 32 ? Math.max(2, f >> 4) : ((t + phase) & 1) === 0 ? 1 : 0;
          if (dec > 0) {
            const actual = Math.min(dec, f);
            food[t] = f - actual;
            this.reservoir += actual;
          }
        }
      }
    }

    // 2. Deposit reservoir into drifting nutrient blooms: rich core (rad) + crisp scent halo (1.5*rad)
    const maxTileFood = 110;
    const haloRad = Math.max(rad + 3, Math.trunc((rad * 3) / 2));
    const haloRad2 = haloRad * haloRad;
    for (let k = 0; k < bc; k++) {
      if (this.reservoir <= 0) break;
      const [cx, cy] = this.getBloomPos(k);
      const seasonAng = ((this.step >> 5) + this.bloomPhase[k]) & 255;
      const pulse = 5 + ((SIN256[seasonAng] + 256) >> 7); // 5..9
      for (let dy = -haloRad; dy <= haloRad; dy++) {
        const ty = (cy + dy + GRID) & (GRID - 1);
        const row = ty << 7;
        for (let dx = -haloRad; dx <= haloRad; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > haloRad2) continue;
          const tx = (cx + dx + GRID) & (GRID - 1);
          const tile = row | tx;
          const cur = food[tile];
          // Rich core inside rad, subtle scent gradient halo in [rad, 2*rad]
          const cap = d2 <= rad2 ? maxTileFood : Math.max(4, Math.trunc(((haloRad2 - d2) * 28) / (haloRad2 - rad2)));
          if (cur >= cap) continue;
          const weight = d2 <= rad2 ? Math.trunc(((rad2 - d2) * pulse) / rad2) + 2 : 2;
          const room = cap - cur;
          const add = Math.min(weight, room, this.reservoir);
          if (add > 0) {
            food[tile] = cur + add;
            this.reservoir -= add;
          }
          if (this.reservoir <= 0) break;
        }
        if (this.reservoir <= 0) break;
      }
    }
  }

  /** Advance the world by 1 exact integer deterministic step. */
  advance(): void {
    const N = this.maxCells;
    const B = this.maxBonds;
    const cfg = this.cfg;

    // Pass 0: Connected components (bodyId, bodySize)
    this.computeComponents();

    // Pass 1: Spatial hash
    this.rebuildSpatialHash();

    // Pass 2: Snapshot neighbor bioelectric (u, v), bond strain, local axis, contact & GRN
    this.nbUSum.fill(0);
    this.nbUWt.fill(0);
    this.nbVSum.fill(0);
    this.nbVWt.fill(0);
    this.strainSum.fill(0);
    this.strainCnt.fill(0);
    this.contactStrain.fill(0);
    this.foreignFlag.fill(0);
    this.axTx.fill(0);
    this.axTy.fill(0);

    // 2a. Accumulate bond-derived axis, weighted nbU, and bond strain
    for (let e = 0; e < B; e++) {
      if (!this.bondActive[e]) continue;
      const a = this.bondA[e];
      const b = this.bondB[e];
      const dx = wrapDelta(this.x[b] - this.x[a]);
      const dy = wrapDelta(this.y[b] - this.y[a]);
      const dist = Math.trunc(Math.sqrt(dx * dx + dy * dy)) || 1;
      const ux = Math.trunc((dx * 256) / dist);
      const uy = Math.trunc((dy * 256) / dist);
      const str = clamp(Math.trunc(((dist - this.bondRest[e]) * 127) / 640), -127, 127);
      this.bondStrain[e] = dist - this.bondRest[e];

      this.strainSum[a] += str;
      this.strainCnt[a]++;
      this.strainSum[b] += str;
      this.strainCnt[b]++;

      // Polarized developmental gap junction for fast wave u (mother -> daughter),
      // plus symmetric gap junction diffusion for slow recovery/tonic channel v (multi-cell noise averaging!)
      if (this.mother[a] === b) {
        this.nbUSum[a] += this.u[b];
        this.nbUWt[a] += 1;
      }
      if (this.mother[b] === a) {
        this.nbUSum[b] += this.u[a];
        this.nbUWt[b] += 1;
      }
      this.nbVSum[a] += this.v[b];
      this.nbVWt[a] += 1;
      this.nbVSum[b] += this.v[a];
      this.nbVWt[b] += 1;

      // Local forward tangent axis: points from tail/daughter toward head/mother!
      if (!this.bondIsBrace[e]) {
        if (this.mother[b] === a) {
          // b's mother is a -> forward for both is b -> a = (-ux, -uy)
          this.axTx[a] -= ux;
          this.axTy[a] -= uy;
          this.axTx[b] -= ux;
          this.axTy[b] -= uy;
        } else if (this.mother[a] === b) {
          // a's mother is b -> forward for both is a -> b = (+ux, +uy)
          this.axTx[a] += ux;
          this.axTy[a] += uy;
          this.axTx[b] += ux;
          this.axTy[b] += uy;
        } else {
          this.axTx[a] += ux;
          this.axTy[a] += uy;
          this.axTx[b] -= ux;
          this.axTy[b] -= uy;
        }
      }
    }

    // 2b. Contact sensing & equal-and-opposite steric repulsion forces (Pass 4c computed here to avoid double spatial query)
    this.fx.fill(0);
    this.fy.fill(0);
    this.drainAcc.fill(0);
    for (let i = 0; i < N; i++) {
      this.storeSnap[i] = this.store[i];
      this.hSnap[i] = this.h[i];
    }

    const contactDist2 = CONTACT_DIST * CONTACT_DIST;
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const txi = this.x[i] >> 10;
      const tyi = this.y[i] >> 10;
      const bi = this.bodyId[i];

      for (let oy = -1; oy <= 1; oy++) {
        const ty = (tyi + oy + GRID) & (GRID - 1);
        const row = ty << 7;
        for (let ox = -1; ox <= 1; ox++) {
          const tx = (txi + ox + GRID) & (GRID - 1);
          let j = this.bucketHead[row | tx];
          while (j !== -1) {
            if (j > i) {
              const dx = wrapDelta(this.x[j] - this.x[i]);
              const dy = wrapDelta(this.y[j] - this.y[i]);
              const d2 = dx * dx + dy * dy;
              if (d2 < contactDist2) {
                const dist = Math.trunc(Math.sqrt(d2)) || 1;
                const overlap = CONTACT_DIST - dist;
                // Deterministic tiebreak if exactly coincident
                let ux: number;
                let uy: number;
                if (dx === 0 && dy === 0) {
                  const a = hash32(cfg.seed, this.step, 9, this.uid[i] ^ this.uid[j]) & 255;
                  ux = COS256[a];
                  uy = SIN256[a];
                } else {
                  ux = Math.trunc((dx * 256) / dist);
                  uy = Math.trunc((dy * 256) / dist);
                }
                const fMag = Math.trunc((overlap * cfg.kContact) / 256);
                const pfx = Math.trunc((ux * fMag) / 256);
                const pfy = Math.trunc((uy * fMag) / 256);
                // Strictly equal and opposite steric repulsion
                this.fx[i] -= pfx;
                this.fy[i] -= pfy;
                this.fx[j] += pfx;
                this.fy[j] += pfy;

                const cStr = Math.trunc((overlap * 64) / CONTACT_DIST);
                this.contactStrain[i] -= cStr;
                this.contactStrain[j] -= cStr;

                if (bi !== this.bodyId[j]) {
                  this.foreignFlag[i] = 127;
                  this.foreignFlag[j] = 127;
                }
              }
            }
            j = this.bucketNext[j];
          }
        }
      }
    }

    // 2c. Evaluate per-cell closed-loop GRN (reads snapshot only)
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;

      // Normalize local forward tangent (tx, ty) and left normal (nx, ny) = (-ty, tx)
      let tx = this.axTx[i];
      let ty = this.axTy[i];
      const tLen = Math.trunc(Math.sqrt(tx * tx + ty * ty));
      if (tLen > 8) {
        tx = Math.trunc((tx * 256) / tLen);
        ty = Math.trunc((ty * 256) / tLen);
        this.heading[i] = atan2Int(ty, tx);
      } else {
        tx = COS256[this.heading[i]];
        ty = SIN256[this.heading[i]];
      }
      const nx = -ty;
      const ny = tx;

      // Noisy local food gradient (Colizzi 2020: strong noise makes 1-cell specks random-walk!)
      const tileX = this.x[i] >> 10;
      const tileY = this.y[i] >> 10;
      const xp = (tileX + 3) & (GRID - 1);
      const xm = (tileX - 3 + GRID) & (GRID - 1);
      const yp = (tileY + 3) & (GRID - 1);
      const ym = (tileY - 3 + GRID) & (GRID - 1);
      let gx = this.food[(tileY << 7) | xp] - this.food[(tileY << 7) | xm];
      let gy = this.food[(yp << 7) | tileX] - this.food[(ym << 7) | tileX];

      if (cfg.gradNoise > 0) {
        const rn = hash32(cfg.seed, this.step, 17, this.uid[i]);
        const span = cfg.gradNoise * 2 + 1;
        const n1 = (rn % span) - cfg.gradNoise;
        const n2 = (((rn >>> 16) % span) - cfg.gradNoise);
        gx += n1;
        gy += n2;
      }

      const gradPar = clamp(Math.trunc((gx * tx + gy * ty) / 96), -127, 127);
      const gradPerp = clamp(Math.trunc((gx * nx + gy * ny) / 96), -127, 127);

      const wt = this.nbUWt[i];
      const nbU = wt > 0 ? Math.trunc(this.nbUSum[i] / wt) : 0;
      const sc = this.strainCnt[i];
      const meanBondStrain = sc > 0 ? Math.trunc(this.strainSum[i] / sc) : 0;
      const totalStrain = clamp(meanBondStrain + this.contactStrain[i], -127, 127);
      const storeCentered = clamp(this.store[i] - 130, -127, 127);

      this.grnIn[0] = storeCentered;
      this.grnIn[1] = this.u[i];
      this.grnIn[2] = nbU;
      this.grnIn[3] = totalStrain;
      this.grnIn[4] = gradPar;
      this.grnIn[5] = gradPerp;
      this.grnIn[6] = this.foreignFlag[i];

      this.evalGrn(i);
      this.duGrn[i] = this.grnOut[0];
      this.muscleGain[i] = this.grnOut[1] > 0 ? this.grnOut[1] : 0;
      this.divAngle[i] = this.grnOut[2];
      this.braceAff[i] = this.grnOut[3];
      const th = clamp(this.grnOut[4] + 128, 0, 255);
      this.targetH[i] = th;

      // Smooth morphological relaxation of membrane hardness (max ±4/step)
      const curH = this.h[i];
      if (th > curH) this.h[i] = Math.min(th, curH + 4);
      else if (th < curH) this.h[i] = Math.max(th, curH - 4);
    }

    // Pass 3: 2-channel bioelectric excitable bus (u, v) snapshot update
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const ui = this.u[i];
      const vi = this.v[i];
      const wt = this.nbUWt[i];
      const diffU = wt > 0 ? Math.trunc(((Math.trunc(this.nbUSum[i] / wt) - ui) * cfg.gapCond) / 64) : 0;
      const vwt = this.nbVWt[i];
      const diffV = vwt > 0 ? Math.trunc(((Math.trunc(this.nbVSum[i] / vwt) - vi) * 1) / 64) : 0;

      // Fast integer FitzHugh-Nagumo excitable oscillator (period ~20 steps, ~75 deg phase lag/cell!)
      // Note: v integrates DC sensory bias (v_mean = 4 * u_mean) and averages it across gap junctions!
      const uCub = Math.trunc((ui * ui * ui) / 11000);
      const duFhn = Math.trunc((Math.trunc(ui / 3) - uCub - vi) / 2);
      const duDrive = Math.trunc(this.duGrn[i] / 4);
      const dv = Math.trunc((ui - (vi >> 2)) / 3) + diffV;

      this.uNext[i] = clamp(ui + duFhn + diffU + duDrive, -127, 127);
      this.vNext[i] = clamp(vi + dv, -127, 127);
    }
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      this.u[i] = this.uNext[i];
      this.v[i] = this.vNext[i];
    }

    // Pass 4: Internal muscle bond springs + internal hinge bending muscles (strictly equal-and-opposite!)
    // 4a. Bond muscle springs
    for (let e = 0; e < B; e++) {
      if (!this.bondActive[e]) continue;
      const a = this.bondA[e];
      const b = this.bondB[e];
      const dx = wrapDelta(this.x[b] - this.x[a]);
      const dy = wrapDelta(this.y[b] - this.y[a]);
      const dist = Math.trunc(Math.sqrt(dx * dx + dy * dy)) || 1;

      const uAvg = (this.u[a] + this.u[b]) >> 1;
      const gainAvg = (this.muscleGain[a] + this.muscleGain[b]) >> 1;
      // Full Δrest = trunc(u_avg * muscleGain / 128) on cross-braces; 1/3 amplitude on backbone chains
      const amp = this.bondIsBrace[e] ? cfg.restAmp * 2 : Math.trunc(cfg.restAmp / 3);
      const deltaRest = Math.trunc((uAvg * gainAvg * amp) / 16384);
      const targetRest = this.bondRest[e] + deltaRest;

      const fMag = clamp(Math.trunc(((dist - targetRest) * cfg.kSpring) / 256), -180, 180);
      const ux = Math.trunc((dx * 256) / dist);
      const uy = Math.trunc((dy * 256) / dist);
      const bfx = Math.trunc((ux * fMag) / 256);
      const bfy = Math.trunc((uy * fMag) / 256);

      // Strictly equal and opposite
      this.fx[a] += bfx;
      this.fy[a] += bfy;
      this.fx[b] -= bfx;
      this.fy[b] -= bfy;

      const absDelta = deltaRest < 0 ? -deltaRest : deltaRest;
      this.effortCarry[a] += absDelta;
      this.effortCarry[b] += absDelta;
    }

    // 4b. Hinge bending muscles (strictly zero net linear force: F_b = -(F_a + F_c))
    for (let b = 0; b < N; b++) {
      if (!this.alive[b] || this.deg[b] < 2) continue;
      const d = this.deg[b];
      const base = b * MAX_BONDS_PER_CELL;

      // Pick primary hinge endpoints (a, c): prefer (mother, first non-brace child), else first two non-brace bonds
      let a = -1;
      let c = -1;
      const mom = this.mother[b];
      if (mom >= 0 && this.alive[mom] && this.hasBond(b, mom)) {
        a = mom;
        for (let k = 0; k < d; k++) {
          const nb = this.adjNode[base + k];
          const be = this.adjBond[base + k];
          if (nb !== a && !this.bondIsBrace[be]) {
            c = nb;
            break;
          }
        }
      }
      if (a < 0 || c < 0) {
        a = -1;
        c = -1;
        for (let k = 0; k < d; k++) {
          const be = this.adjBond[base + k];
          if (!this.bondIsBrace[be]) {
            if (a < 0) a = this.adjNode[base + k];
            else if (c < 0) {
              c = this.adjNode[base + k];
              break;
            }
          }
        }
      }
      if (a < 0 || c < 0) continue;

      const dx1 = wrapDelta(this.x[a] - this.x[b]);
      const dy1 = wrapDelta(this.y[a] - this.y[b]);
      const dx2 = wrapDelta(this.x[c] - this.x[b]);
      const dy2 = wrapDelta(this.y[c] - this.y[b]);
      const len1 = Math.trunc(Math.sqrt(dx1 * dx1 + dy1 * dy1)) || 1;
      const len2 = Math.trunc(Math.sqrt(dx2 * dx2 + dy2 * dy2)) || 1;

      const ang1 = atan2Int(-dy1, -dx1); // direction a -> b
      const ang2 = atan2Int(dy2, dx2); // direction b -> c
      const bend = wrapAngle8(ang2 - ang1);

      // Phasic traveling wave from u[b] + smooth multi-cell-averaged tonic steering posture from v[b]
      const deltaBend = Math.trunc((this.u[b] * this.muscleGain[b] * cfg.bendAmp) / 16384);
      const tonicBend = Math.trunc((this.v[b] * this.muscleGain[b] * ((cfg.bendAmp * 3) >> 2)) / 16384);
      const targetBend = clamp(this.restBend[b] + deltaBend + tonicBend, -88, 88);
      const err = wrapAngle8(targetBend - bend);
      const tau = clamp(Math.trunc((err * cfg.kBend) / 64), -140, 140);

      // Force on c perpendicular CCW to (dx2, dy2): (-dy2, +dx2) / len2
      // Force on a perpendicular CW to (dx1, dy1): (+dy1, -dx1) / len1
      const fcx = Math.trunc((tau * -dy2) / len2);
      const fcy = Math.trunc((tau * dx2) / len2);
      const fax = Math.trunc((tau * dy1) / len1);
      const fay = Math.trunc((tau * -dx1) / len1);

      this.fx[a] += fax;
      this.fy[a] += fay;
      this.fx[c] += fcx;
      this.fy[c] += fcy;
      // Exact Newton's 3rd law on hinge center b:
      this.fx[b] -= fax + fcx;
      this.fy[b] -= fay + fcy;

      const absBend = deltaBend < 0 ? -deltaBend : deltaBend;
      this.effortCarry[b] += absBend * 5;
    }

    // 4d. Exact metabolic cost (muscle effort + basal tax) -> reservoir
    if (cfg.ecology) {
      const basalTick = (this.step & 3) === 0 ? 1 : 0;
      const hardTick = this.step % 5 === 0 ? 1 : 0;
      for (let i = 0; i < N; i++) {
        if (!this.alive[i]) continue;
        let cost = basalTick + (this.h[i] >= 128 ? hardTick : 0);
        if (this.effortCarry[i] >= cfg.effortPerUnit) {
          const mCost = Math.trunc(this.effortCarry[i] / cfg.effortPerUnit);
          this.effortCarry[i] -= mCost * cfg.effortPerUnit;
          cost += mCost;
        }
        if (cost > 0) {
          const pay = Math.min(cost, this.store[i]);
          this.store[i] -= pay;
          this.reservoir += pay;
        }
      }
    }

    // Pass 5: Integrate velocity from strictly internal forces + anisotropic hydrodynamic drag (gDrive = 0!)
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      // Hardness adds real mass/inertia (keel/armor trade-off)
      const mass = 256 + this.h[i] * 2;
      const dvx = Math.trunc((this.fx[i] * 256) / mass);
      const dvy = Math.trunc((this.fy[i] * 256) / mass);
      this.vx[i] = clamp(this.vx[i] + dvx, -MAX_V, MAX_V);
      this.vy[i] = clamp(this.vy[i] + dvy, -MAX_V, MAX_V);
    }

    // Accumulate normal-velocity projections across each active bond (anisotropic Purcell drag tensor)
    this.normVxSum.fill(0);
    this.normVySum.fill(0);
    for (let e = 0; e < B; e++) {
      if (!this.bondActive[e]) continue;
      const a = this.bondA[e];
      const b = this.bondB[e];
      const dx = wrapDelta(this.x[b] - this.x[a]);
      const dy = wrapDelta(this.y[b] - this.y[a]);
      const dist = Math.trunc(Math.sqrt(dx * dx + dy * dy)) || 1;
      const tx = Math.trunc((dx * 256) / dist);
      const ty = Math.trunc((dy * 256) / dist);
      const nx = -ty;
      const ny = tx;

      // Cell a normal velocity component relative to bond axis
      const vna = (this.vx[a] * nx + this.vy[a] * ny) >> 8;
      this.normVxSum[a] += (vna * nx) >> 8;
      this.normVySum[a] += (vna * ny) >> 8;

      // Cell b normal velocity component relative to bond axis
      const vnb = (this.vx[b] * nx + this.vy[b] * ny) >> 8;
      this.normVxSum[b] += (vnb * nx) >> 8;
      this.normVySum[b] += (vnb * ny) >> 8;
    }

    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const d = this.deg[i];
      const useIso = !cfg.anisotropic || (cfg.splitAssay && this.y[i] >= HALF_WORLD) || d === 0;
      if (useIso) {
        this.vx[i] -= Math.trunc((this.vx[i] * cfg.dragIso) / 256);
        this.vy[i] -= Math.trunc((this.vy[i] * cfg.dragIso) / 256);
      } else {
        const normVx = Math.trunc(this.normVxSum[i] / d);
        const normVy = Math.trunc(this.normVySum[i] / d);
        const cPar = cfg.dragPar;
        // Hardness adds normal keel drag too!
        const cPerp = Math.min(168, cfg.dragPerp + (this.h[i] >> 4));
        const cDiff = cPerp > cPar ? cPerp - cPar : 0;
        const dvDragX = Math.trunc((this.vx[i] * cPar + normVx * cDiff) / 256);
        const dvDragY = Math.trunc((this.vy[i] * cPar + normVy * cDiff) / 256);
        this.vx[i] -= dvDragX;
        this.vy[i] -= dvDragY;
      }

      this.x[i] = (this.x[i] + this.vx[i] + WORLD) & WORLD_MASK;
      this.y[i] = (this.y[i] + this.vy[i] + WORLD) & WORLD_MASK;
      this.age[i]++;
    }

    // Pass 6: Strain-fracture bond breaking (ONLY mechanism for body fission—no RELEASE flag!)
    let brokeAny = false;
    for (let e = 0; e < B; e++) {
      if (!this.bondActive[e]) continue;
      const a = this.bondA[e];
      const b = this.bondB[e];
      const dx = wrapDelta(this.x[b] - this.x[a]);
      const dy = wrapDelta(this.y[b] - this.y[a]);
      const dist = Math.trunc(Math.sqrt(dx * dx + dy * dy));

      const minAff = this.braceAff[a] < this.braceAff[b] ? this.braceAff[a] : this.braceAff[b];
      let extLimit = cfg.breakExt;
      if (minAff < -20) {
        // Continuous adhesion trade-off down to unicellular specks (at -127 -> weak ~90 ext)
        const t = -20 - minAff; // 1..107
        extLimit = Math.max(90, Math.trunc((cfg.breakExt * (107 - t)) / 107) + 90);
      }
      const breakDist = this.bondRest[e] + extLimit;
      // Internal growth packing stress: steric crowding on bonded cells shears stressed bonds too!
      const crushStress = -(this.contactStrain[a] + this.contactStrain[b]);
      const packBreak = crushStress > 45 && dist > this.bondRest[e] + 60;
      if (dist > breakDist || dist < 320 || packBreak) {
        const preSize = this.bodySize[this.bodyId[a]];
        this.removeBond(e);
        this.fractures++;
        brokeAny = true;
        if (preSize >= 4) {
          // Will verify multi-cell fission after component recompute below
        }
      }
    }

    if (brokeAny) {
      // Check if any fracture split a body into two multi-cell fragments
      this.compRoot.set(this.bodyId);
      const prevBodyCount = this.countMultiBodies();
      this.computeComponents();
      const nextBodyCount = this.countMultiBodies();
      if (nextBodyCount > prevBodyCount) {
        this.multiFissions += nextBodyCount - prevBodyCount;
      }
    }

    // Pass 7 & 8: Trophic ecology, mitosis, death, and drifting nutrient blooms
    if (cfg.ecology) {
      this.stepEcology();
      if (this.step % cfg.envPeriod === 0) {
        this.updateEnvironment(false);
      }
    }

    this.step++;
  }

  private countMultiBodies(): number {
    let cnt = 0;
    for (let i = 0; i < this.maxCells; i++) {
      if (this.alive[i] && this.bodyId[i] === i && this.bodySize[i] >= 2) cnt++;
    }
    return cnt;
  }

  private stepEcology(): void {
    const N = this.maxCells;
    const B = this.maxBonds;
    const cfg = this.cfg;

    // 7a. Ambient food uptake (hardness trade-off: quadratic falloff with h!)
    this.tileWant.fill(0);
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const soft = 255 - this.h[i];
      const rate = Math.trunc((cfg.baseUptake * soft * soft) / 65025);
      const room = Math.max(0, MAX_STORE - this.store[i]);
      const want = Math.min(rate, room);
      this.wantUptake[i] = want;
      if (want > 0) {
        const tile = ((this.y[i] >> 10) << 7) | (this.x[i] >> 10);
        this.tileWant[tile] += want;
      }
    }
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const want = this.wantUptake[i];
      if (want <= 0) continue;
      const tile = ((this.y[i] >> 10) << 7) | (this.x[i] >> 10);
      const avail = this.food[tile];
      if (avail <= 0) continue;
      const totW = this.tileWant[tile];
      const take = totW <= avail ? want : Math.trunc((want * avail) / totW);
      if (take > 0) {
        const actual = Math.min(take, this.food[tile]);
        this.food[tile] -= actual;
        this.store[i] += actual;
      }
    }

    // 7b. Hardness predation on foreign contact (order-independent from snapshot!)
    for (let i = 0; i < N; i++) {
      this.storeSnap[i] = this.store[i];
      this.hSnap[i] = this.h[i];
      this.drainAcc[i] = 0;
    }
    this.rebuildSpatialHash();
    const contactDist2 = CONTACT_DIST * CONTACT_DIST;

    // First pass: accumulate total desired drain on each victim to prevent overdraw
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const txi = this.x[i] >> 10;
      const tyi = this.y[i] >> 10;
      const bi = this.bodyId[i];
      for (let oy = -1; oy <= 1; oy++) {
        const ty = (tyi + oy + GRID) & (GRID - 1);
        const row = ty << 7;
        for (let ox = -1; ox <= 1; ox++) {
          const tx = (txi + ox + GRID) & (GRID - 1);
          let j = this.bucketHead[row | tx];
          while (j !== -1) {
            if (j > i && bi !== this.bodyId[j]) {
              const dx = wrapDelta(this.x[j] - this.x[i]);
              const dy = wrapDelta(this.y[j] - this.y[i]);
              if (dx * dx + dy * dy < contactDist2) {
                const dh = this.hSnap[i] - this.hSnap[j];
                if (dh > cfg.hardMargin) {
                  const raw = Math.max(1, Math.trunc(((dh - cfg.hardMargin) * cfg.biteRate) / 128));
                  this.drainAcc[j] += raw;
                } else if (-dh > cfg.hardMargin) {
                  const raw = Math.max(1, Math.trunc(((-dh - cfg.hardMargin) * cfg.biteRate) / 128));
                  this.drainAcc[i] += raw;
                }
              }
            }
            j = this.bucketNext[j];
          }
        }
      }
    }

    // Second pass: apply exact conserving transfers (victim -> attacker + carrion spill)
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const txi = this.x[i] >> 10;
      const tyi = this.y[i] >> 10;
      const bi = this.bodyId[i];
      for (let oy = -1; oy <= 1; oy++) {
        const ty = (tyi + oy + GRID) & (GRID - 1);
        const row = ty << 7;
        for (let ox = -1; ox <= 1; ox++) {
          const tx = (txi + ox + GRID) & (GRID - 1);
          let j = this.bucketHead[row | tx];
          while (j !== -1) {
            if (j > i && bi !== this.bodyId[j]) {
              const dx = wrapDelta(this.x[j] - this.x[i]);
              const dy = wrapDelta(this.y[j] - this.y[i]);
              if (dx * dx + dy * dy < contactDist2) {
                const dh = this.hSnap[i] - this.hSnap[j];
                let atk = -1;
                let vic = -1;
                let raw = 0;
                if (dh > cfg.hardMargin) {
                  atk = i;
                  vic = j;
                  raw = Math.max(1, Math.trunc(((dh - cfg.hardMargin) * cfg.biteRate) / 128));
                } else if (-dh > cfg.hardMargin) {
                  atk = j;
                  vic = i;
                  raw = Math.max(1, Math.trunc(((-dh - cfg.hardMargin) * cfg.biteRate) / 128));
                }
                if (atk >= 0) {
                  const avail = this.storeSnap[vic];
                  const totD = this.drainAcc[vic];
                  const scaled = totD <= avail ? raw : Math.trunc((raw * avail) / totD);
                  const take = Math.min(scaled, this.store[vic]);
                  if (take > 0) {
                    const spill = take >> 2;
                    const gain = take - spill;
                    const vTile = ((this.y[vic] >> 10) << 7) | (this.x[vic] >> 10);
                    this.store[vic] -= take;
                    this.store[atk] += gain;
                    this.carrion[vTile] += spill;
                    this.predationDrain += take;
                  }
                }
              }
            }
            j = this.bucketNext[j];
          }
        }
      }
    }

    // 7c. Vascular store equalization along bonds (exact pairwise conservation)
    for (let e = 0; e < B; e++) {
      if (!this.bondActive[e]) continue;
      const a = this.bondA[e];
      const b = this.bondB[e];
      const diff = this.store[a] - this.store[b];
      if (diff >= 16) {
        const flow = Math.min(diff >> 4, Math.max(0, this.store[a] - cfg.minStore));
        this.store[a] -= flow;
        this.store[b] += flow;
      } else if (diff <= -16) {
        const flow = Math.min((-diff) >> 4, Math.max(0, this.store[b] - cfg.minStore));
        this.store[b] -= flow;
        this.store[a] += flow;
      }
    }

    // 8a. Death (starvation or senescence) -> exact dump to carrion
    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      const agedOut = cfg.maxAge > 0 && this.age[i] >= cfg.maxAge;
      if (this.store[i] < cfg.minStore || agedOut) {
        // Remove all incident bonds cleanly
        while (this.deg[i] > 0) {
          const be = this.adjBond[i * MAX_BONDS_PER_CELL];
          this.removeBond(be);
        }
        const tile = ((this.y[i] >> 10) << 7) | (this.x[i] >> 10);
        this.carrion[tile] += this.store[i];
        this.store[i] = 0;
        this.alive[i] = 0;
        this.deaths++;
      }
    }

    // 8b. Mitosis (growth + continuous divAngle + brace affinity -> strain-fracture fission!)
    // Snapshot ready dividers so newly born cells don't divide on the same step
    let readyCount = 0;
    for (let i = 0; i < N; i++) {
      if (this.alive[i] && this.store[i] >= cfg.divStore && this.deg[i] < MAX_BONDS_PER_CELL) {
        this.bfsQueue[readyCount++] = i;
      }
    }
    if (readyCount > 0) {
      this.rebuildSpatialHash();
      for (let r = 0; r < readyCount; r++) {
        const parent = this.bfsQueue[r];
        if (!this.alive[parent] || this.store[parent] < cfg.divStore || this.deg[parent] >= MAX_BONDS_PER_CELL) continue;
        const childSlot = this.allocCell();
        if (childSlot < 0) break;

        // Place daughter using continuous relative division angle (from posterior or heading)
        // For a chain (mother -> parent), growing off the tail means placing opposite the forward heading (heading + 128) + divAngle!
        const spawnAng = (this.heading[parent] + 128 + this.divAngle[parent]) & 255;
        const cx = (this.x[parent] + Math.trunc((COS256[spawnAng] * BIRTH_DIST) / 256) + WORLD) & WORLD_MASK;
        const cy = (this.y[parent] + Math.trunc((SIN256[spawnAng] * BIRTH_DIST) / 256) + WORLD) & WORLD_MASK;

        const childStore = this.store[parent] >> 1;
        this.store[parent] -= childStore;

        // Copy genome + deterministic integer point mutations
        const childGenome = this.genomes.slice(parent * GENOME_LEN, (parent + 1) * GENOME_LEN);
        const mr = hash32(cfg.seed, this.step, 53, this.uid[parent]);
        if ((mr & 255) < cfg.mutRate) {
          const nMut = 1 + ((mr >>> 8) & 1); // 1 or 2 weight tweaks
          for (let m = 0; m < nMut; m++) {
            const hMut = hash32(cfg.seed, this.step, 59 + m, this.uid[parent]);
            const idx = hMut % GENOME_LEN;
            const span = cfg.mutAmp * 2 + 1;
            const delta = ((hMut >>> 8) % span) - cfg.mutAmp;
            childGenome[idx] = clamp(childGenome[idx] + delta, -127, 127);
          }
        }

        // Initialize cell directly using the carved-out childStore (fromReservoir = false -> exact conservation!)
        this.alive[childSlot] = 1;
        this.uid[childSlot] = this.nextUid++;
        this.lineage[childSlot] = this.lineage[parent];
        this.age[childSlot] = 0;
        this.x[childSlot] = cx;
        this.y[childSlot] = cy;
        this.vx[childSlot] = this.vx[parent];
        this.vy[childSlot] = this.vy[parent];
        this.store[childSlot] = childStore;
        this.u[childSlot] = clamp(-this.u[parent] >> 1, -127, 127);
        this.v[childSlot] = 0;
        this.h[childSlot] = this.h[parent];
        this.targetH[childSlot] = this.h[parent];
        this.mother[childSlot] = parent;
        this.heading[childSlot] = this.heading[parent];
        this.restBend[childSlot] = clamp(this.divAngle[parent] >> 1, -64, 64);
        this.effortCarry[childSlot] = 0;
        this.duGrn[childSlot] = 0;
        this.muscleGain[childSlot] = this.muscleGain[parent];
        this.divAngle[childSlot] = this.divAngle[parent];
        this.braceAff[childSlot] = this.braceAff[parent];
        this.deg[childSlot] = 0;
        const cBase = childSlot * MAX_BONDS_PER_CELL;
        for (let k = 0; k < MAX_BONDS_PER_CELL; k++) {
          this.adjNode[cBase + k] = -1;
          this.adjBond[cBase + k] = -1;
        }
        this.genomes.set(childGenome, childSlot * GENOME_LEN);
        this.bodyId[childSlot] = this.bodyId[parent];

        // Primary developmental bond (no RELEASE flag: bond always forms; low braceAff makes weak speck adhesion)
        this.addBond(parent, childSlot, REST_LEN, 0);

        // Brace formation for cohesive morphologies (rings, bells, paddles)
        const aff = this.braceAff[parent];
        if (aff > 20 && this.deg[childSlot] < MAX_BONDS_PER_CELL) {
          const braceR = 1400 + aff * 8; // up to ~2.35 tiles
          const braceR2 = braceR * braceR;
          const txc = cx >> 10;
          const tyc = cy >> 10;
          let bestK = -1;
          let bestD2 = braceR2;
          const pBody = this.bodyId[parent];
          for (let oy = -2; oy <= 2; oy++) {
            const ty = (tyc + oy + GRID) & (GRID - 1);
            const row = ty << 7;
            for (let ox = -2; ox <= 2; ox++) {
              const tx = (txc + ox + GRID) & (GRID - 1);
              let k = this.bucketHead[row | tx];
              while (k !== -1) {
                if (
                  k !== parent &&
                  k !== childSlot &&
                  this.bodyId[k] === pBody &&
                  this.deg[k] < MAX_BONDS_PER_CELL &&
                  !this.hasBond(childSlot, k)
                ) {
                  const dx = wrapDelta(this.x[k] - cx);
                  const dy = wrapDelta(this.y[k] - cy);
                  const d2 = dx * dx + dy * dy;
                  if (d2 > 400 * 400 && d2 < bestD2) {
                    bestD2 = d2;
                    bestK = k;
                  }
                }
                k = this.bucketNext[k];
              }
            }
          }
          if (bestK >= 0) {
            const bDist = clamp(Math.trunc(Math.sqrt(bestD2)), 1200, 2200);
            this.addBond(childSlot, bestK, bDist, 1);
          }
        }

        this.births++;
      }
    }
  }

  /** Compute comprehensive live telemetry & matter conservation check. */
  census(): PulseCensus {
    this.computeComponents();
    const N = this.maxCells;
    let cells = 0;
    let bodies = 0;
    let specks = 0;
    let multiBodies = 0;
    let multiCells = 0;
    let maxBodySize = 0;
    let grazers = 0;
    let omnivores = 0;
    let hunters = 0;
    let sumH = 0;
    let sumMuscle = 0;
    let sumSpeed = 0;
    let multiSpeed = 0;
    let speckSpeed = 0;
    let totalStore = 0;
    const lineageCounts: [number, number, number, number] = [0, 0, 0, 0];

    // Accumulate body center-of-mass velocities to separate true swimming from in-place wiggling
    this.fx.fill(0);
    this.fy.fill(0);

    for (let i = 0; i < N; i++) {
      if (!this.alive[i]) continue;
      cells++;
      totalStore += this.store[i];
      const hi = this.h[i];
      sumH += hi;
      sumMuscle += this.muscleGain[i];
      if (hi < 75) grazers++;
      else if (hi < 150) omnivores++;
      else hunters++;

      const lin = this.lineage[i] & 3;
      lineageCounts[lin]++;

      const spd = Math.trunc(Math.sqrt(this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i]));
      sumSpeed += spd;
      const root = this.bodyId[i];
      const bSz = this.bodySize[root];
      this.fx[root] += this.vx[i];
      this.fy[root] += this.vy[i];
      if (bSz >= 2) {
        multiCells++;
        multiSpeed += spd;
      } else {
        speckSpeed += spd;
      }

      if (root === i) {
        bodies++;
        if (bSz === 1) specks++;
        else multiBodies++;
        if (bSz > maxBodySize) maxBodySize = bSz;
      }
    }

    let sumMultiCmSpeed = 0;
    for (let i = 0; i < N; i++) {
      if (this.alive[i] && this.bodyId[i] === i && this.bodySize[i] >= 2) {
        const sz = this.bodySize[i];
        const cvx = this.fx[i] / sz;
        const cvy = this.fy[i] / sz;
        sumMultiCmSpeed += Math.hypot(cvx, cvy);
      }
    }

    let totalFood = 0;
    let totalCarrion = 0;
    for (let t = 0; t < GRID_SIZE; t++) {
      totalFood += this.food[t];
      totalCarrion += this.carrion[t];
    }

    const totalMatter = totalFood + totalCarrion + totalStore + this.reservoir;
    return {
      step: this.step,
      cells,
      bodies,
      specks,
      multiBodies,
      multiCells,
      meanBodySize: bodies > 0 ? cells / bodies : 0,
      maxBodySize,
      grazers,
      omnivores,
      hunters,
      meanHardness: cells > 0 ? sumH / cells : 0,
      meanMuscle: cells > 0 ? sumMuscle / cells : 0,
      meanSpeedFx: cells > 0 ? sumSpeed / cells : 0,
      multiSpeedFx: multiCells > 0 ? multiSpeed / multiCells : 0,
      multiCmSpeedFx: multiBodies > 0 ? sumMultiCmSpeed / multiBodies : 0,
      speckSpeedFx: specks > 0 ? speckSpeed / specks : 0,
      totalFood,
      totalCarrion,
      totalStore,
      reservoir: this.reservoir,
      residual: totalMatter - this.initialMatter,
      births: this.births,
      deaths: this.deaths,
      fractures: this.fractures,
      multiFissions: this.multiFissions,
      predationDrain: this.predationDrain,
      lineageCounts,
    };
  }
}
