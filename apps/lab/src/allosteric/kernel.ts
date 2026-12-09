// Allosteric Reef: 2D patchy allosteric assembly riding inside a periodic integer Darcy baffle stream,
// with chamber-catalyzed heredity, wear/dissolution turnover, and heritable geometry.
//
// Five layers stack without declaring any organism or reproduce() primitive:
//   1. Patchy monomers with strict valence gating (allostery): free ARC/JOINT monomers expose only 2 strong
//      Tier-1 ports, so they form clean rings, arcs, and rods instead of tangled gels. Only when both Tier-1
//      ports are bound do outer Tier-2 ports unlock.
//   2. Spring + angular mechanics: Tier-1 motifs move, rotate, and collide as intact rigid-ish bodies. CAP
//      connectors bridge unlocked Tier-2 ports into Level-2 modules (cups, arches, chains), which in turn
//      allosterically unlock CAP's outer Tier-3 port.
//   3. Integer Darcy baffle stream: bonded segments rasterize as low-conductance barriers on a 128x96 periodic
//      pressure grid. Level-2+ modules bend the current, casting sheltered wakes that herd drifting modules
//      together and fast jets around their flanks.
//   4. Fern-style calm anchoring + tiered shear erosion: bridging CAPs sitting in calm, nutrient-fed wakes
//      sequester conserved integer nutrient A into anchor cement, turning modules into fixed baffles. High
//      flow shear snaps weak Tier-3 and anchor bonds first, shedding intact Level-1/2 modules downstream.
//   5. Chamber-catalyzed heredity & corrosion turnover (when cfg.heredity is on):
//      - Closed/concave Tier-1 pockets sitting in calm, nutrient-rich water catalyze new monomers directly
//        out of gridA (each active particle locks PARTICLE_MASS quanta of conserved matter).
//      - Each particle carries a heritable 4-parameter architectural recipe: (arcDeg, capDeg, mixArc, mixJoint),
//        which physically sets its port angles, geometric compatibility, and daughter monomer mix.
//      - Exposed/unbonded particles wear down fastest and dissolve back into gridA; intact rings and anchored
//        baffle modules persist far longer and retain their progeny inside calm wakes.
//
// Exact integer matter conservation:
//   sum(gridA) + sum(particle.cement[alive]) + activeCount * PARTICLE_MASS === initialMatter at every step.

export const WORLD_W = 128;
export const WORLD_H = 96;
export const CELL_COUNT = WORLD_W * WORLD_H;

export const HEAD_SLOPE = 256;
export const HEAD_JUMP = WORLD_W * HEAD_SLOPE;
export const FLOW_UPDATE = 10;
export const NUTRIENT_STEP = 2;
export const TIDE_PERIOD = 1600;
export const INIT_NUTRIENT = 24;
export const PARTICLE_MASS = 16;

export const CATALYSIS_EVERY = 6;
export const WEAR_LIMIT = 1150;

export const TYPE_ARC = 0;
export const TYPE_JOINT = 1;
export const TYPE_CAP = 2;

export const KEY_NONE = 0;
export const KEY_T1_PLUS = 1;
export const KEY_T1_MINUS = 2;
export const KEY_T2_OUT = 3;
export const KEY_T2_IN = 4;
export const KEY_T3 = 5;
/** Tier-4 key: free rim arcs of a full reef dock reef-to-reef. */
export const KEY_T4 = 8;
/** Rods (JOINT) use their own Tier-1 key pair so they never splice into arc rings. */
export const KEY_ROD_PLUS = 6;
export const KEY_ROD_MINUS = 7;
/** Longest Tier-1 ring the closure walk looks for. */
export const RING_MAX = 8;

export const MAX_PORTS = 4;
export const PARTICLE_RADIUS = 0.54;
export const BOND_LEN_T1 = 1.36;
export const BOND_LEN_T2 = 1.88;
export const BOND_LEN_T3 = 2.85;
export const CAPTURE_DIST_T1 = 1.92;
export const CAPTURE_DIST_T2 = 2.65;
export const BOND_LEN_T4 = 3.3;
export const CAPTURE_DIST_T4 = 3.9;
/** Widest capture of any tier; must stay < 4 so the 4-unit spatial hash's 3x3 scan sees every pair. */
export const CAPTURE_DIST_MAX = 3.9;
export const CAPTURE_DIST_T3 = 3.85; // stays < 4 so the 4-unit spatial hash's 3x3 scan sees every pair

/** Capture cones (radians) per tier: how far off a port's axis a partner may sit when a bond forms.
 * Tier 1 is tight so rings close only at their designed size (hexagons for 120-degree arcs). */
export const CAPTURE_CONE_T1 = 0.56;
export const CAPTURE_CONE_T2 = 0.7;
export const CAPTURE_CONE_T3 = 1.45;
export const CAPTURE_CONE_T4 = 1.45;
/** A bridging cap's two Tier-3 docking ports sit at +-148 deg (independent of capDeg), so a module docks with
 * valence 2: chains and arches of modules, never a valence-3 gel. */
export const T3_DOCK_ANGLE = 148 * (Math.PI / 180);
/** Break limits on bond stress. Tiers 1-2 feel strain only; Tier 3 also feels flow load, so reefs shed intact modules. */
export const BREAK_LIMIT_T1 = 5.4;
export const BREAK_LIMIT_T2 = 2.9;
export const BREAK_LIMIT_T3 = 2.1;
export const BREAK_LIMIT_T4 = 2.6;
/** A full reef holds at most this many Tier-4 bonds, so reefs chain into colonies instead of gelling. */
export const REEF_T4_VALENCE = 2;
/** A break only counts as shedding when the bond had lasted this long (not dock-and-snap chatter). */
export const SHED_MIN_AGE = 30;
/** With calm docking on, a Tier-3 dock forms only where the flow at both caps is slower than this
 * (open water runs at about 0.85-0.95; a module's own shelter is about 0.25). */
export const CALM_DOCK_SPEED = 0.45;
/** A cap holding one ring but no partner lets go after this many steps, so capped rings do not deadlock. */
export const HALF_BRIDGE_LIFE = 600;

export const ANCHOR_THRESH = 14;
export const CEMENT_MAX = 32;

export const ARC_DEG_MIN = 42;
export const ARC_DEG_MAX = 72;
export const CAP_DEG_MIN = 36;
export const CAP_DEG_MAX = 86;

export interface PortDef {
  readonly angle: number;
  readonly key: number;
  readonly tier: 1 | 2 | 3 | 4;
  /** Port stays locked while allostery is on until ports 0 and 1 are both bound. */
  readonly gated: boolean;
}

const DEG = Math.PI / 180;

export const PORT_DEFS: readonly (readonly PortDef[])[] = [
  // TYPE_ARC (0): interior 2*arcDeg -> closed 4..8-rings and arcs; outer radial Tier-2 port at 180 deg.
  [
    { angle: 60 * DEG, key: KEY_T1_PLUS, tier: 1, gated: false },
    { angle: -60 * DEG, key: KEY_T1_MINUS, tier: 1, gated: false },
    { angle: 180 * DEG, key: KEY_T2_OUT, tier: 2, gated: true },
    // Tier-4 port, same outward axis: opens only on a free rim arc of a full reef (see updateAllostery).
    { angle: 180 * DEG, key: KEY_T4, tier: 4, gated: true },
  ],
  // TYPE_JOINT (1): straight 180 deg spacer/rod; lateral Tier-2 rails at +-90 deg unlock once embedded.
  [
    { angle: 0, key: KEY_ROD_PLUS, tier: 1, gated: false },
    { angle: 180 * DEG, key: KEY_ROD_MINUS, tier: 1, gated: false },
    { angle: 90 * DEG, key: KEY_T2_OUT, tier: 2, gated: true },
    { angle: -90 * DEG, key: KEY_T2_OUT, tier: 2, gated: true },
  ],
  // TYPE_CAP (2): bridges two unlocked Tier-2 motifs (+-capDeg); unlocks two outer Tier-3 docking ports
  // (+-148 deg) once bridging both.
  [
    { angle: 68 * DEG, key: KEY_T2_IN, tier: 2, gated: false },
    { angle: -68 * DEG, key: KEY_T2_IN, tier: 2, gated: false },
    { angle: 148 * DEG, key: KEY_T3, tier: 3, gated: true },
    { angle: -148 * DEG, key: KEY_T3, tier: 3, gated: true },
  ],
];

export function keysCompatible(a: number, b: number): 0 | 1 | 2 | 3 | 4 {
  if (a === KEY_T4 && b === KEY_T4) return 4;
  if ((a === KEY_T1_PLUS && b === KEY_T1_MINUS) || (a === KEY_T1_MINUS && b === KEY_T1_PLUS)) return 1;
  if ((a === KEY_ROD_PLUS && b === KEY_ROD_MINUS) || (a === KEY_ROD_MINUS && b === KEY_ROD_PLUS)) return 1;
  if ((a === KEY_T2_OUT && b === KEY_T2_IN) || (a === KEY_T2_IN && b === KEY_T2_OUT)) return 2;
  if (a === KEY_T3 && b === KEY_T3) return 3;
  return 0;
}

export interface MonomerRecipe {
  arcDeg: number;
  capDeg: number;
  mixArc: number;
  mixJoint: number;
  cladeId?: number;
}

export const FOUNDER_RECIPE: Required<MonomerRecipe> = {
  // 60 deg half-angle = 120 deg between Tier-1 ports, which closes hexagons (54 -> pentagons, 67 -> octagons).
  arcDeg: 60,
  capDeg: 82,
  mixArc: 76,
  mixJoint: 14,
  cladeId: 1,
};

export interface AllostericConfig {
  seed: number;
  count: number;
  maxParticles: number;
  initNutrient: number;
  arcShare: number;
  jointShare: number;
  allostery: boolean;
  baffleFlow: boolean;
  shearErosion: boolean;
  anchoring: boolean;
  tidal: boolean;
  /** Layer 5: enable chamber-catalyzed monomer synthesis and corrosion/dissolution turnover. */
  heredity: boolean;
  /** Enable heritable recipe mutations at synthesis time (only active when heredity is on). */
  mutation: boolean;
  /** Neutral drift control: recipes mutate & inherit normally, but physics expresses founder geometry/mix. */
  neutral: boolean;
  /** Per-birth probability of mutating one or more recipe traits. */
  mutRate: number;
  /** Starting recipe for all founder particles when heredity is on (or for neutral expression). */
  founderRecipe: MonomerRecipe;
  flowStrength: number;
  pebbles: number;
  /** Control: obstacles still shape the Darcy flow, but rasterized at a mirrored, half-shifted position, so the
   * flow statistics match while no assembly sits in its own wake. */
  ghostWake: boolean;
  /** Tier-3 docking forms only in calm water (see CALM_DOCK_SPEED), so where reefs grow depends on the flow. */
  calmDocking: boolean;
  /** Level 4: a reef saturates at reefSize modules (its free docking ports lock) and opens Tier-4 ports. */
  reefPorts: boolean;
  reefSize: number;
}

export const DEFAULT_CONFIG: AllostericConfig = {
  seed: 1,
  count: 1120,
  maxParticles: 1200,
  initNutrient: INIT_NUTRIENT,
  arcShare: 0.82,
  jointShare: 0.08,
  allostery: true,
  baffleFlow: true,
  shearErosion: true,
  anchoring: true,
  tidal: false,
  heredity: false,
  mutation: false,
  neutral: false,
  mutRate: 0.22,
  founderRecipe: { ...FOUNDER_RECIPE },
  flowStrength: 1.0,
  pebbles: 0,
  ghostWake: false,
  calmDocking: true,
  reefPorts: true,
  reefSize: 3,
};

export interface BreakFlash {
  x: number;
  y: number;
  tier: 1 | 2 | 3 | 4 | 5 | 6; // 4 = anchor unpin, 5 = chamber synthesis spark, 6 = Tier-4 break
  ttl: number;
}

export function mix32(a: number, b: number, c: number, d: number): number {
  let h = (a ^ Math.imul(b, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16) ^ c, 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15) ^ d, 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function rand01(seed: number, stream: number, step: number, id: number): number {
  return mix32(seed, stream, step, id) / 4294967296;
}

export function wrapX(x: number): number {
  const m = x % WORLD_W;
  return m < 0 ? m + WORLD_W : m;
}

export function wrapDx(dx: number): number {
  if (dx > WORLD_W * 0.5) return dx - WORLD_W;
  if (dx < -WORLD_W * 0.5) return dx + WORLD_W;
  return dx;
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (2 * Math.PI);
  if (r < 0) r += 2 * Math.PI;
  return r - Math.PI;
}

function clampInt(v: number, lo: number, hi: number): number {
  const r = Math.round(v);
  return r < lo ? lo : r > hi ? hi : r;
}

function rateFromFlux(flux: number): number {
  return 2 + Math.min(60, Math.max(0, flux >> 3));
}

function shares(
  stock: number,
  rates: number,
  roll: number,
  out: Uint32Array,
  i: number,
  east: number,
  south: number,
  west: number,
  north: number,
): void {
  const a = rates & 255;
  const b = a + ((rates >>> 8) & 255);
  const c = b + ((rates >>> 16) & 255);
  const d = c + (rates >>> 24);
  const ga = (stock * a + roll) >>> 8;
  const gb = (stock * b + roll) >>> 8;
  const gc = (stock * c + roll) >>> 8;
  const gd = (stock * d + roll) >>> 8;
  if (ga) out[east] += ga;
  if (gb > ga) out[south] += gb - ga;
  if (gc > gb) out[west] += gc - gb;
  if (gd > gc) out[north] += gd - gc;
  out[i] += stock - gd;
}

/**
 * Periodic-X, no-flux-Y integer Darcy pressure solver with a uniform head jump across the wrap seam.
 */
export class PeriodicDarcy {
  readonly pressure = new Int32Array(CELL_COUNT);
  readonly east = new Uint16Array(CELL_COUNT);
  readonly south = new Uint16Array(CELL_COUNT);
  readonly fluxX = new Int32Array(CELL_COUNT);
  readonly fluxY = new Int32Array(CELL_COUNT);
  readonly speed = new Float32Array(CELL_COUNT);
  readonly shear = new Float32Array(CELL_COUNT);
  readonly rates = new Uint32Array(CELL_COUNT);
  direction = 1;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.direction = 1;
    for (let y = 0; y < WORLD_H; y++) {
      const row = y * WORLD_W;
      for (let x = 0; x < WORLD_W; x++) {
        this.pressure[row + x] = (WORLD_W - 1 - x) * HEAD_SLOPE;
      }
    }
    this.east.fill(256);
    this.south.fill(256);
    this.computeFields(false, 1.0);
  }

  flipDirection(dir: 1 | -1): void {
    if (this.direction === dir) return;
    this.direction = dir;
    // Negating the pressure field preserves exact periodicity with the reversed head jump (zero seam shock).
    for (let i = 0; i < CELL_COUNT; i++) this.pressure[i] = -this.pressure[i];
  }

  clearConductance(): void {
    this.east.fill(256);
    this.south.fill(256);
  }

  occludeCell(gx: number, gy: number, g: number): void {
    if (gy < 0 || gy >= WORLD_H) return;
    const x = ((gx % WORLD_W) + WORLD_W) % WORLD_W;
    const xm = (x + WORLD_W - 1) % WORLD_W;
    const i = gy * WORLD_W + x;
    const il = gy * WORLD_W + xm;
    if (g < this.east[i]) this.east[i] = g;
    if (g < this.east[il]) this.east[il] = g;
    if (g < this.south[i]) this.south[i] = g;
    if (gy > 0) {
      const iu = i - WORLD_W;
      if (g < this.south[iu]) this.south[iu] = g;
    }
  }

  relax(sweeps: number, baffleFlow: boolean, flowStrength: number): void {
    if (!baffleFlow) {
      this.computeFields(false, flowStrength);
      return;
    }
    const { pressure: p, east: gx, south: gy } = this;
    const jump = this.direction * HEAD_JUMP;
    for (let s = 0; s < sweeps; s++) {
      for (let color = 0; color < 2; color++) {
        for (let y = 0; y < WORLD_H; y++) {
          const row = y * WORLD_W;
          const hasUp = y > 0;
          const hasDown = y + 1 < WORLD_H;
          for (let x = (color + y) & 1; x < WORLD_W; x += 2) {
            const i = row + x;
            const xl = x === 0 ? WORLD_W - 1 : x - 1;
            const xr = x === WORLD_W - 1 ? 0 : x + 1;
            const l = gx[row + xl];
            const r = gx[i];
            const u = hasUp ? gy[i - WORLD_W] : 0;
            const d = hasDown ? gy[i] : 0;
            const pl = p[row + xl] + (x === 0 ? jump : 0);
            const pr = p[row + xr] - (x === WORLD_W - 1 ? jump : 0);
            let total = l * pl + r * pr;
            if (u) total += u * p[i - WORLD_W];
            if (d) total += d * p[i + WORLD_W];
            const sum = l + r + u + d;
            const avg = Math.trunc(total / sum);
            p[i] = p[i] + (((avg - p[i]) * 3) >> 1);
          }
        }
      }
    }
    const anchorP = p[0];
    if (anchorP > 1 << 24 || anchorP < -(1 << 24)) {
      for (let i = 0; i < CELL_COUNT; i++) p[i] -= anchorP;
    }
    this.computeFields(true, flowStrength);
  }

  private computeFields(baffleFlow: boolean, flowStrength: number): void {
    const { pressure: p, east: gx, south: gy, fluxX, fluxY, speed, shear, rates } = this;
    const baseFlux = Math.round(HEAD_SLOPE * flowStrength);
    if (!baffleFlow) {
      const fx = this.direction * baseFlux;
      const spd = Math.abs(flowStrength);
      const rE = rateFromFlux(fx);
      const rW = rateFromFlux(-fx);
      const rY = rateFromFlux(0);
      const packed = (rE & 255) | ((rY & 255) << 8) | ((rW & 255) << 16) | ((rY & 255) << 24);
      fluxX.fill(fx);
      fluxY.fill(0);
      speed.fill(spd);
      shear.fill(spd * 0.35);
      rates.fill(packed);
      return;
    }

    const jump = this.direction * HEAD_JUMP;
    const invBase = 1 / HEAD_SLOPE;
    for (let y = 0; y < WORLD_H; y++) {
      const row = y * WORLD_W;
      const hasUp = y > 0;
      const hasDown = y + 1 < WORLD_H;
      for (let x = 0; x < WORLD_W; x++) {
        const i = row + x;
        const xl = x === 0 ? WORLD_W - 1 : x - 1;
        const xr = x === WORLD_W - 1 ? 0 : x + 1;
        const pl = p[row + xl] + (x === 0 ? jump : 0);
        const pr = p[row + xr] - (x === WORLD_W - 1 ? jump : 0);
        const fe = Math.trunc((gx[i] * (p[i] - pr)) / 256);
        const fw = Math.trunc((gx[row + xl] * (pl - p[i])) / 256);
        const fs = hasDown ? Math.trunc((gy[i] * (p[i] - p[i + WORLD_W])) / 256) : 0;
        const fn = hasUp ? Math.trunc((gy[i - WORLD_W] * (p[i - WORLD_W] - p[i])) / 256) : 0;
        const fx = (fe + fw) >> 1;
        const fy = (fs + fn) >> 1;
        fluxX[i] = fx;
        fluxY[i] = fy;
        speed[i] = Math.hypot(fx, fy) * invBase * flowStrength;
        const rE = rateFromFlux(fe);
        const rS = hasDown ? rateFromFlux(fs) : 0;
        const rW = rateFromFlux(-fw);
        const rN = hasUp ? rateFromFlux(-fn) : 0;
        rates[i] = (rE & 255) | ((rS & 255) << 8) | ((rW & 255) << 16) | ((rN & 255) << 24);
      }
    }

    for (let y = 0; y < WORLD_H; y++) {
      const row = y * WORLD_W;
      const yu = y > 0 ? y - 1 : y;
      const yd = y + 1 < WORLD_H ? y + 1 : y;
      for (let x = 0; x < WORLD_W; x++) {
        const i = row + x;
        const xl = x === 0 ? WORLD_W - 1 : x - 1;
        const xr = x === WORLD_W - 1 ? 0 : x + 1;
        const dux = (fluxX[row + xr] - fluxX[row + xl]) * 0.5;
        const duy = (fluxX[yd * WORLD_W + x] - fluxX[yu * WORLD_W + x]) * 0.5;
        const dvx = (fluxY[row + xr] - fluxY[row + xl]) * 0.5;
        const dvy = (fluxY[yd * WORLD_W + x] - fluxY[yu * WORLD_W + x]) * 0.5;
        const grad = Math.hypot(dux, duy, dvx, dvy) * invBase * flowStrength;
        shear[i] = speed[i] * 0.45 + grad * 1.15;
      }
    }
  }
}

export class AllostericWorld {
  readonly cfg: AllostericConfig;
  /** Fixed slot capacity (iterate 0..n-1 skipping alive[i] === 0). */
  readonly n: number;
  readonly alive: Uint8Array;
  activeCount = 0;

  readonly type: Uint8Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  readonly theta: Float64Array;
  readonly omega: Float64Array;

  /** Bond table: partner particle index (-1 if unbound), partner port index, bond tier (0 if unbound). */
  readonly bondTarget: Int32Array;
  readonly bondPort: Int8Array;
  readonly bondTier: Uint8Array;
  readonly bondAge: Uint16Array;
  readonly portUnlocked: Uint8Array;

  /** Fern-style anchor cement (exact integer matter sequestered from gridA). */
  readonly cement: Uint16Array;
  readonly anchored: Uint8Array;
  readonly anchorX: Float64Array;
  readonly anchorY: Float64Array;

  /** Layer 5: Heritable monomer geometry & daughter-mix recipe + physical wear. */
  readonly gArcDeg: Uint8Array;
  readonly gCapDeg: Uint8Array;
  readonly gMixArc: Uint8Array;
  readonly gMixJoint: Uint8Array;
  readonly cladeId: Uint32Array;
  readonly wear: Float32Array;
  readonly generation: Uint16Array;

  readonly pebbleX: Float64Array;
  readonly pebbleY: Float64Array;
  readonly pebbleR: Float64Array;

  /** Conserved integer nutrient field on the 128x96 grid. */
  gridA = new Uint32Array(CELL_COUNT);
  private nextA = new Uint32Array(CELL_COUNT);
  readonly initialMatter: number;

  readonly flow = new PeriodicDarcy();
  /** Erosion load per cell: 3x3 max speed and shear, and head drop across the cell (1.0 in open water). */
  readonly envSpeed = new Float32Array(CELL_COUNT);
  readonly envShear = new Float32Array(CELL_COUNT);
  readonly headDrop = new Float32Array(CELL_COUNT);
  /** Tier-1+2 component id per particle, rebuilt each step before bonding (blocks a module docking to itself). */
  private readonly modId: Int32Array;
  private readonly modQueue: Int32Array;
  /** Tier-1..3 component id per particle; per-root module count (bridging caps) and Tier-4 bond ends. */
  private readonly reefId: Int32Array;
  private readonly reefMods: Int32Array;
  private readonly reefT4: Int32Array;
  private readonly modStamp: Int32Array;

  stepCount = 0;
  tier1Breaks = 0;
  tier2Breaks = 0;
  tier3Breaks = 0;
  tier4Breaks = 0;
  anchorBreaks = 0;
  shedEvents = 0;
  births = 0;
  deaths = 0;
  mutations = 0;
  private nextCladeId = 2;
  readonly flashes: BreakFlash[] = [];

  // Reusable spatial hash buffers (cell size 4 -> 32x24 hash grid).
  private readonly hashW = WORLD_W >> 2;
  private readonly hashH = WORLD_H >> 2;
  private readonly head: Int32Array;
  private readonly next: Int32Array;
  private readonly fx: Float64Array;
  private readonly fy: Float64Array;
  private readonly tau: Float64Array;

  constructor(options: Partial<AllostericConfig> = {}, seedStocks?: readonly MonomerRecipe[]) {
    const merged: AllostericConfig = {
      ...DEFAULT_CONFIG,
      ...options,
      founderRecipe: { ...FOUNDER_RECIPE, ...(options.founderRecipe ?? {}) },
    };
    merged.maxParticles = Math.max(merged.maxParticles, merged.count);
    this.cfg = merged;
    this.n = merged.maxParticles;

    this.alive = new Uint8Array(this.n);
    this.type = new Uint8Array(this.n);
    this.x = new Float64Array(this.n);
    this.y = new Float64Array(this.n);
    this.vx = new Float64Array(this.n);
    this.vy = new Float64Array(this.n);
    this.theta = new Float64Array(this.n);
    this.omega = new Float64Array(this.n);

    this.bondTarget = new Int32Array(this.n * MAX_PORTS).fill(-1);
    this.bondPort = new Int8Array(this.n * MAX_PORTS).fill(-1);
    this.bondTier = new Uint8Array(this.n * MAX_PORTS);
    this.bondAge = new Uint16Array(this.n * MAX_PORTS);
    this.portUnlocked = new Uint8Array(this.n);

    this.cement = new Uint16Array(this.n);
    this.anchored = new Uint8Array(this.n);
    this.anchorX = new Float64Array(this.n);
    this.anchorY = new Float64Array(this.n);

    this.gArcDeg = new Uint8Array(this.n);
    this.gCapDeg = new Uint8Array(this.n);
    this.gMixArc = new Uint8Array(this.n);
    this.gMixJoint = new Uint8Array(this.n);
    this.cladeId = new Uint32Array(this.n);
    this.wear = new Float32Array(this.n);
    this.generation = new Uint16Array(this.n);

    this.pebbleX = new Float64Array(this.cfg.pebbles);
    this.pebbleY = new Float64Array(this.cfg.pebbles);
    this.pebbleR = new Float64Array(this.cfg.pebbles);

    this.head = new Int32Array(this.hashW * this.hashH);
    this.next = new Int32Array(this.n);
    this.fx = new Float64Array(this.n);
    this.fy = new Float64Array(this.n);
    this.tau = new Float64Array(this.n);
    this.modId = new Int32Array(this.n);
    this.modQueue = new Int32Array(this.n);
    this.reefId = new Int32Array(this.n);
    this.reefMods = new Int32Array(this.n);
    this.reefT4 = new Int32Array(this.n);
    this.modStamp = new Int32Array(this.n);

    this.gridA.fill(this.cfg.initNutrient);
    this.initParticles(seedStocks);
    this.initialMatter = CELL_COUNT * this.cfg.initNutrient + this.activeCount * PARTICLE_MASS;

    this.updateAllostery();
    this.updateFlow(24);
  }

  /** Effective expressed arc half-angle (degrees) for particle i. */
  effectiveArcDeg(i: number): number {
    if (!this.cfg.heredity) return 60;
    return this.cfg.neutral ? this.cfg.founderRecipe.arcDeg : this.gArcDeg[i];
  }

  /** Effective expressed cap bridge half-angle (degrees) for particle i. */
  effectiveCapDeg(i: number): number {
    if (!this.cfg.heredity) return 68;
    return this.cfg.neutral ? this.cfg.founderRecipe.capDeg : this.gCapDeg[i];
  }

  /** Local port angle (radians) for particle i, port p. */
  portAngle(i: number, p: number): number {
    const t = this.type[i];
    if (t === TYPE_ARC) {
      if (p >= 2) return Math.PI;
      const a = this.effectiveArcDeg(i) * DEG;
      return p === 0 ? a : -a;
    }
    if (t === TYPE_CAP) {
      if (p === 2) return T3_DOCK_ANGLE;
      if (p === 3) return -T3_DOCK_ANGLE;
      const a = this.effectiveCapDeg(i) * DEG;
      return p === 0 ? a : -a;
    }
    return PORT_DEFS[TYPE_JOINT][p].angle;
  }

  private initParticles(seedStocks?: readonly MonomerRecipe[]): void {
    const { seed, count, arcShare, jointShare, pebbles, heredity, founderRecipe } = this.cfg;
    for (let k = 0; k < pebbles; k++) {
      this.pebbleX[k] = 24 + ((k + 0.5) * (WORLD_W - 40)) / Math.max(1, pebbles);
      this.pebbleY[k] = 24 + rand01(seed, 91, 0, k) * (WORLD_H - 48);
      this.pebbleR[k] = 2.6;
    }

    const cols = Math.ceil(Math.sqrt((count * WORLD_W) / WORLD_H));
    const rows = Math.ceil(count / cols);
    const dx = WORLD_W / cols;
    const dy = (WORLD_H - 6) / rows;

    const perm = new Int32Array(count);
    for (let i = 0; i < count; i++) perm[i] = i;
    for (let i = count - 1; i > 0; i--) {
      const j = mix32(seed, 17, 0, i) % (i + 1);
      const tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }

    let maxClade = 1;
    const baseArcShare = heredity ? founderRecipe.mixArc / 100 : arcShare;
    const baseJointShare = heredity ? founderRecipe.mixJoint / 100 : jointShare;

    for (let idx = 0; idx < count; idx++) {
      const i = perm[idx];
      this.alive[i] = 1;
      this.activeCount++;

      const recipe = seedStocks && seedStocks.length > 0 ? seedStocks[idx % seedStocks.length] : founderRecipe;
      const aShare = seedStocks && seedStocks.length > 0 ? recipe.mixArc / 100 : baseArcShare;
      const jShare = seedStocks && seedStocks.length > 0 ? recipe.mixJoint / 100 : baseJointShare;
      const rType = rand01(seed, 19, 0, idx);
      if (!heredity && !seedStocks) {
        const arcEnd = Math.floor(count * arcShare);
        const jointEnd = arcEnd + Math.floor(count * jointShare);
        this.type[i] = idx < arcEnd ? TYPE_ARC : idx < jointEnd ? TYPE_JOINT : TYPE_CAP;
      } else {
        this.type[i] = rType < aShare ? TYPE_ARC : rType < aShare + jShare ? TYPE_JOINT : TYPE_CAP;
      }

      const c = i % cols;
      const r = Math.floor(i / cols);
      const jx = (rand01(seed, 1, 0, i) - 0.5) * dx * 0.65;
      const jy = (rand01(seed, 2, 0, i) - 0.5) * dy * 0.65;
      this.x[i] = wrapX((c + 0.5) * dx + jx);
      this.y[i] = Math.max(2.5, Math.min(WORLD_H - 2.5, 3 + (r + 0.5) * dy + jy));
      this.theta[i] = (rand01(seed, 3, 0, i) * 2 - 1) * Math.PI;
      this.vx[i] = (rand01(seed, 4, 0, i) - 0.5) * 0.08;
      this.vy[i] = (rand01(seed, 5, 0, i) - 0.5) * 0.08;
      this.omega[i] = (rand01(seed, 6, 0, i) - 0.5) * 0.04;

      this.gArcDeg[i] = clampInt(recipe.arcDeg, ARC_DEG_MIN, ARC_DEG_MAX);
      this.gCapDeg[i] = clampInt(recipe.capDeg, CAP_DEG_MIN, CAP_DEG_MAX);
      this.gMixArc[i] = clampInt(recipe.mixArc, 25, 84);
      this.gMixJoint[i] = clampInt(recipe.mixJoint, 0, Math.min(38, 92 - this.gMixArc[i]));
      const cid = recipe.cladeId ?? 1;
      this.cladeId[i] = cid;
      if (cid > maxClade) maxClade = cid;
      this.wear[i] = rand01(seed, 23, 0, i) * 180;
      this.generation[i] = 0;
    }
    this.nextCladeId = maxClade + 1;
  }

  /** Export a snapshot of active monomer recipes (used for head-to-head evolutionary contests). */
  sampleRecipes(limit = 320): MonomerRecipe[] {
    const active: number[] = [];
    for (let i = 0; i < this.n; i++) if (this.alive[i]) active.push(i);
    if (active.length === 0) return [];
    const out: MonomerRecipe[] = [];
    const stride = Math.max(1, Math.floor(active.length / limit));
    for (let k = 0; k < active.length && out.length < limit; k += stride) {
      const i = active[k];
      out.push({
        arcDeg: this.gArcDeg[i],
        capDeg: this.gCapDeg[i],
        mixArc: this.gMixArc[i],
        mixJoint: this.gMixJoint[i],
        cladeId: this.cladeId[i],
      });
    }
    return out;
  }

  /** Exact integer conservation residual: always 0. */
  matterResidual(): number {
    let sum = this.activeCount * PARTICLE_MASS;
    for (let i = 0; i < CELL_COUNT; i++) sum += this.gridA[i];
    for (let i = 0; i < this.n; i++) {
      if (this.alive[i]) sum += this.cement[i];
    }
    return sum - this.initialMatter;
  }

  /** Deterministic state digest for exact-replay verification. */
  digest(): number {
    let h = mix32(this.cfg.seed, 0x51a7e, this.stepCount, this.activeCount);
    for (let i = 0; i < this.n; i += 7) {
      if (!this.alive[i]) continue;
      const qx = Math.round(this.x[i] * 256) | 0;
      const qy = Math.round(this.y[i] * 256) | 0;
      const qt = Math.round(this.theta[i] * 256) | 0;
      const gPack = this.gArcDeg[i] | (this.gCapDeg[i] << 8) | (this.gMixArc[i] << 16) | (this.gMixJoint[i] << 24);
      h = mix32(h, qx ^ (this.cement[i] << 16), qy ^ (this.anchored[i] << 20), qt ^ gPack);
    }
    for (let i = 0; i < CELL_COUNT; i += 97) {
      h = mix32(h, this.gridA[i], this.flow.pressure[i], i);
    }
    return h >>> 0;
  }

  /** Interactive helper: inject a brief radial swirl/scatter pulse at world coordinates (wx, wy). */
  disturb(wx: number, wy: number, radius = 9, strength = 0.42): void {
    const r2 = radius * radius;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const dx = wrapDx(this.x[i] - wx);
      const dy = this.y[i] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const w = (1 - d / radius) * strength;
      this.vx[i] += (dx / d) * w;
      this.vy[i] += (dy / d) * w;
      if (this.anchored[i] && d < radius * 0.55) {
        this.unpinParticle(i);
      }
    }
  }

  step(): void {
    this.stepCount++;

    if (this.cfg.tidal) {
      const half = Math.floor(this.stepCount / TIDE_PERIOD) & 1;
      const dir: 1 | -1 = half === 0 ? 1 : -1;
      if (dir !== this.flow.direction) {
        this.flow.flipDirection(dir);
        this.updateFlow(24);
      }
    } else if (this.flow.direction !== 1) {
      this.flow.flipDirection(1);
      this.updateFlow(24);
    }

    if (this.stepCount % FLOW_UPDATE === 0) {
      this.updateFlow(18);
    }

    if (this.stepCount % NUTRIENT_STEP === 0) {
      this.stepNutrient();
    }

    this.labelModules();
    this.labelReefs();
    this.updateAllostery();
    this.buildSpatialHash();
    this.formBonds();
    this.applyForcesAndErosion();
    this.stepAnchoring();
    if (this.cfg.heredity) {
      this.stepWearAndDissolution();
      if (this.stepCount % CATALYSIS_EVERY === 0) {
        this.buildSpatialHash();
        this.stepChamberCatalysis();
      }
    }
    this.integrate();
    this.tickFlashes();
  }

  stepMany(steps: number): void {
    for (let s = 0; s < steps; s++) this.step();
  }

  private updateFlow(sweeps: number): void {
    this.flow.clearConductance();
    if (this.cfg.baffleFlow) {
      for (let k = 0; k < this.cfg.pebbles; k++) {
        const px = this.pebbleX[k];
        const py = this.pebbleY[k];
        const r = Math.ceil(this.pebbleR[k]);
        const cx = Math.floor(px);
        const cy = Math.floor(py);
        for (let oy = -r; oy <= r; oy++) {
          for (let ox = -r; ox <= r; ox++) {
            if (ox * ox + oy * oy <= this.pebbleR[k] * this.pebbleR[k]) {
              this.occlude(cx + ox, cy + oy, 10);
            }
          }
        }
      }

      for (let i = 0; i < this.n; i++) {
        if (!this.alive[i]) continue;
        const base = i * MAX_PORTS;
        let maxTier = 0;
        let deg = 0;
        for (let p = 0; p < MAX_PORTS; p++) {
          const t = this.bondTier[base + p];
          if (t > 0) {
            deg++;
            if (t > maxTier) maxTier = t;
          }
        }
        if (deg === 0 && !this.anchored[i]) continue;

        const gx = Math.floor(this.x[i]);
        const gy = Math.floor(this.y[i]);
        const gSelf = this.anchored[i]
          ? 14
          : maxTier >= 3
            ? 22
            : maxTier === 2
              ? 38
              : deg >= 2
                ? 76
                : 150;
        this.occlude(gx, gy, gSelf);

        for (let p = 0; p < MAX_PORTS; p++) {
          const j = this.bondTarget[base + p];
          if (j <= i) continue;
          const t = this.bondTier[base + p];
          const dx = wrapDx(this.x[j] - this.x[i]);
          const dy = this.y[j] - this.y[i];
          const mx = Math.floor(wrapX(this.x[i] + dx * 0.5));
          const my = Math.floor(this.y[i] + dy * 0.5);
          const gEdge = this.anchored[i] || this.anchored[j] ? 16 : t >= 2 ? 32 : 84;
          this.occlude(mx, my, gEdge);
          if (t >= 2 || this.anchored[i] || this.anchored[j]) {
            this.occlude(mx, my + 1, Math.min(256, gEdge + 48));
            this.occlude(mx, my - 1, Math.min(256, gEdge + 48));
          }
        }
      }
    }
    this.flow.relax(sweeps, this.cfg.baffleFlow, this.cfg.flowStrength);
    this.computeErosionLoad();
  }

  private occlude(gx: number, gy: number, g: number): void {
    if (this.cfg.ghostWake) this.flow.occludeCell(gx + (WORLD_W >> 1), WORLD_H - 1 - gy, g);
    else this.flow.occludeCell(gx, gy, g);
  }

  /** Bonded particles shelter their own cell, so erosion reads the 3x3 neighbourhood and the head drop instead. */
  private computeErosionLoad(): void {
    const { speed, shear, pressure: p } = this.flow;
    const jump = this.flow.direction * HEAD_JUMP;
    const inv = 1 / (2 * HEAD_SLOPE);
    for (let y = 0; y < WORLD_H; y++) {
      const row = y * WORLD_W;
      for (let x = 0; x < WORLD_W; x++) {
        let ms = 0;
        let mh = 0;
        for (let oy = -1; oy <= 1; oy++) {
          const yy = y + oy;
          if (yy < 0 || yy >= WORLD_H) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const c = yy * WORLD_W + ((x + ox + WORLD_W) % WORLD_W);
            if (speed[c] > ms) ms = speed[c];
            if (shear[c] > mh) mh = shear[c];
          }
        }
        const i = row + x;
        this.envSpeed[i] = ms;
        this.envShear[i] = mh;
        if (!this.cfg.baffleFlow) {
          this.headDrop[i] = 1;
          continue;
        }
        const pl = p[row + (x === 0 ? WORLD_W - 1 : x - 1)] + (x === 0 ? jump : 0);
        const pr = p[row + (x === WORLD_W - 1 ? 0 : x + 1)] - (x === WORLD_W - 1 ? jump : 0);
        const pu = y > 0 ? p[i - WORLD_W] : p[i];
        const pd = y + 1 < WORLD_H ? p[i + WORLD_W] : p[i];
        const yScale = y > 0 && y + 1 < WORLD_H ? 1 : 2;
        this.headDrop[i] = Math.hypot(pl - pr, (pu - pd) * yScale) * inv * this.cfg.flowStrength;
      }
    }
  }

  /** Label Tier-1..3 components (reefs), counting their distinct modules (Tier-1+2 components holding a
   * bridging cap, as measure.ts counts them) and their Tier-4 bond ends. */
  private labelReefs(): void {
    const id = this.reefId;
    id.fill(-1);
    this.reefMods.fill(0);
    this.reefT4.fill(0);
    this.modStamp.fill(-1);
    const q = this.modQueue;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i] || id[i] >= 0) continue;
      let qh = 0;
      let qt = 0;
      id[i] = i;
      q[qt++] = i;
      let mods = 0;
      let t4 = 0;
      while (qh < qt) {
        const u = q[qh++];
        const base = u * MAX_PORTS;
        if (this.type[u] === TYPE_CAP && this.bondTier[base] === 2 && this.bondTier[base + 1] === 2) {
          const m = this.modId[u];
          if (this.modStamp[m] !== i) {
            this.modStamp[m] = i;
            mods++;
          }
        }
        for (let p = 0; p < MAX_PORTS; p++) {
          const t = this.bondTier[base + p];
          if (t === 0) continue;
          if (t === 4) {
            t4++;
            continue;
          }
          const v = this.bondTarget[base + p];
          if (id[v] < 0) {
            id[v] = i;
            q[qt++] = v;
          }
        }
      }
      this.reefMods[i] = mods;
      this.reefT4[i] = t4;
    }
  }

  /** Label Tier-1+2 components so Tier-3 docking can refuse two ports of one module. */
  private labelModules(): void {
    const id = this.modId;
    id.fill(-1);
    const q = this.modQueue;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i] || id[i] >= 0) continue;
      let qh = 0;
      let qt = 0;
      id[i] = i;
      q[qt++] = i;
      while (qh < qt) {
        const u = q[qh++];
        const base = u * MAX_PORTS;
        for (let p = 0; p < MAX_PORTS; p++) {
          const t = this.bondTier[base + p];
          if (t !== 1 && t !== 2) continue;
          const v = this.bondTarget[base + p];
          if (id[v] < 0) {
            id[v] = i;
            q[qt++] = v;
          }
        }
      }
    }
  }

  private stepNutrient(): void {
    const src = this.gridA;
    const dst = this.nextA;
    dst.fill(0);
    const rates = this.flow.rates;
    const seed = this.cfg.seed;
    const step = this.stepCount;

    for (let y = 0; y < WORLD_H; y++) {
      const row = y * WORLD_W;
      const southRow = y + 1 < WORLD_H ? row + WORLD_W : row;
      const northRow = y > 0 ? row - WORLD_W : row;
      for (let x = 0; x < WORLD_W; x++) {
        const i = row + x;
        const stock = src[i];
        if (stock === 0) continue;
        const east = row + (x === WORLD_W - 1 ? 0 : x + 1);
        const west = row + (x === 0 ? WORLD_W - 1 : x - 1);
        const roll = mix32(seed, 41, step, i) & 255;
        shares(stock, rates[i], roll, dst, i, east, southRow + x, west, northRow + x);
      }
    }
    this.gridA = dst;
    this.nextA = src;
  }

  private updateAllostery(): void {
    const allostery = this.cfg.allostery;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const defs = PORT_DEFS[this.type[i]];
      const base = i * MAX_PORTS;
      // Arcs promote only inside a closed ring, and a ring saturates at one Tier-2 bond: once any vertex holds a
      // cap, the other vertices relock, so a ring has Tier-2 valence 1 and modules close as ring-cap-ring units
      // instead of percolating into one Tier-2 network. Rods (and caps) promote once both core ports are bound.
      const coreBound =
        this.type[i] === TYPE_ARC
          ? this.inClosedRing(i) && (this.bondTier[base + 2] === 2 || !this.ringHoldsTier2(i))
          : this.bondTarget[base] >= 0 && this.bondTarget[base + 1] >= 0;
      let mask = 0;
      for (let p = 0; p < defs.length; p++) {
        if (defs[p].tier === 4) {
          if (this.tier4Open(i, p)) mask |= 1 << p;
          continue;
        }
        if (defs[p].tier === 3 && allostery && this.cfg.reefPorts && coreBound && this.bondTarget[base + p] < 0) {
          // A full reef stops docking more modules: its free Tier-3 ports relock.
          if (this.reefMods[this.reefId[i]] >= this.cfg.reefSize) continue;
        }
        if (!defs[p].gated || !allostery || coreBound) {
          mask |= 1 << p;
        }
      }
      this.portUnlocked[i] = mask;
    }
  }

  /** Tier-4 port p of arc i: open on a free rim arc (closed ring, no cap) of a full reef with spare valence. */
  private tier4Open(i: number, p: number): boolean {
    if (!this.cfg.reefPorts) return false;
    const b = i * MAX_PORTS;
    if (!this.cfg.allostery) return true;
    // A held link survives its reef dropping below reefSize (merges still respect valence), but not its ring
    // opening or being capped.
    if (this.bondTier[b + p] === 4) return this.bondTarget[b + 2] < 0 && this.inClosedRing(i);
    if (this.bondTarget[b + 2] >= 0 || !this.inClosedRing(i)) return false;
    const r = this.reefId[i];
    return this.reefMods[r] >= this.cfg.reefSize && this.reefT4[r] < REEF_T4_VALENCE;
  }

  /** True when walking arc i's port-0 Tier-1 bonds returns to i within RING_MAX hops. */
  inClosedRing(i: number): boolean {
    let cur = i;
    for (let hop = 0; hop < RING_MAX; hop++) {
      const b = cur * MAX_PORTS;
      if (this.bondTier[b] !== 1) return false;
      cur = this.bondTarget[b];
      if (cur === i) return hop >= 2;
      if (this.type[cur] !== TYPE_ARC) return false;
    }
    return false;
  }

  /** True when the cap end of Tier-2 bond i-j bridges nothing else (its other Tier-2 port is empty). */
  private isHalfBridge(i: number, j: number): boolean {
    const cap = this.type[i] === TYPE_CAP ? i : this.type[j] === TYPE_CAP ? j : -1;
    if (cap < 0) return false;
    const b = cap * MAX_PORTS;
    return this.bondTarget[b] < 0 || this.bondTarget[b + 1] < 0;
  }

  /** True when some vertex of arc i's closed ring holds a Tier-2 bond on its outer port. */
  private ringHoldsTier2(i: number): boolean {
    let cur = i;
    for (let hop = 0; hop < RING_MAX; hop++) {
      if (this.bondTier[cur * MAX_PORTS + 2] === 2) return true;
      cur = this.bondTarget[cur * MAX_PORTS];
      if (cur === i || cur < 0) return false;
    }
    return false;
  }

  private buildSpatialHash(): void {
    this.head.fill(-1);
    const hw = this.hashW;
    const hh = this.hashH;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const cx = Math.floor(this.x[i] * 0.25) % hw;
      const cy = Math.max(0, Math.min(hh - 1, Math.floor(this.y[i] * 0.25)));
      const cell = cy * hw + (cx < 0 ? cx + hw : cx);
      this.next[i] = this.head[cell];
      this.head[cell] = i;
    }
  }

  private alreadyBondedOrNearLoop(i: number, j: number, tier: 1 | 2 | 3 | 4): boolean {
    const bi = i * MAX_PORTS;
    for (let p = 0; p < MAX_PORTS; p++) {
      const nb = this.bondTarget[bi + p];
      if (nb === j) return true;
      if (tier === 1 && nb >= 0 && this.bondTier[bi + p] === 1) {
        const bnb = nb * MAX_PORTS;
        for (let q = 0; q < MAX_PORTS; q++) {
          if (this.bondTarget[bnb + q] === j) return true;
        }
      }
      if (tier === 2 && nb >= 0) {
        const bnb = nb * MAX_PORTS;
        for (let q = 0; q < MAX_PORTS; q++) {
          const n2 = this.bondTarget[bnb + q];
          if (n2 === j) return true;
          if (n2 >= 0 && this.bondTier[bnb + q] === 1) {
            const bn2 = n2 * MAX_PORTS;
            for (let r = 0; r < MAX_PORTS; r++) {
              if (this.bondTarget[bn2 + r] === j) return true;
            }
          }
        }
      }
    }
    return false;
  }

  private formBonds(): void {
    const hw = this.hashW;
    const hh = this.hashH;
    const shearField = this.flow.shear;
    const speedField = this.flow.speed;
    const erosionOn = this.cfg.shearErosion;
    const heredityGeom = this.cfg.heredity && !this.cfg.neutral;

    const candI: number[] = [];
    const candJ: number[] = [];
    const candP: number[] = [];
    const candQ: number[] = [];
    const candTier: number[] = [];
    const candScore: number[] = [];

    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const defsI = PORT_DEFS[this.type[i]];
      const maskI = this.portUnlocked[i];
      const baseI = i * MAX_PORTS;
      let hasFreeI = false;
      for (let p = 0; p < defsI.length; p++) {
        if ((maskI & (1 << p)) !== 0 && this.bondTarget[baseI + p] < 0) {
          hasFreeI = true;
          break;
        }
      }
      if (!hasFreeI) continue;

      const xi = this.x[i];
      const yi = this.y[i];
      const cx0 = Math.floor(xi * 0.25) % hw;
      const cy0 = Math.max(0, Math.min(hh - 1, Math.floor(yi * 0.25)));

      for (let oy = -1; oy <= 1; oy++) {
        const cy = cy0 + oy;
        if (cy < 0 || cy >= hh) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const cx = (cx0 + ox + hw) % hw;
          for (let j = this.head[cy * hw + cx]; j >= 0; j = this.next[j]) {
            if (j <= i) continue;
            const dx = wrapDx(this.x[j] - xi);
            const dy = this.y[j] - yi;
            const d2 = dx * dx + dy * dy;
            if (d2 > CAPTURE_DIST_MAX * CAPTURE_DIST_MAX || d2 < 0.25) continue;

            const defsJ = PORT_DEFS[this.type[j]];
            const maskJ = this.portUnlocked[j];
            const baseJ = j * MAX_PORTS;
            const d = Math.sqrt(d2);
            const dirIJ = Math.atan2(dy, dx);
            const dirJI = dirIJ > 0 ? dirIJ - Math.PI : dirIJ + Math.PI;

            const cell = Math.max(0, Math.min(WORLD_H - 1, Math.floor(yi))) * WORLD_W + (Math.floor(xi) % WORLD_W);
            const locShear = shearField[cell];
            const locSpeed = speedField[cell];

            let bestP = -1;
            let bestQ = -1;
            let bestTier: 0 | 1 | 2 | 3 | 4 = 0;
            let bestScore = -1e9;

            for (let p = 0; p < defsI.length; p++) {
              if ((maskI & (1 << p)) === 0 || this.bondTarget[baseI + p] >= 0) continue;
              const ki = defsI[p].key;
              const errI = Math.abs(wrapAngle(this.theta[i] + this.portAngle(i, p) - dirIJ));
              if (errI > CAPTURE_CONE_T3) continue;

              for (let q = 0; q < defsJ.length; q++) {
                if ((maskJ & (1 << q)) === 0 || this.bondTarget[baseJ + q] >= 0) continue;
                const tier = keysCompatible(ki, defsJ[q].key);
                if (tier === 0) continue;

                // Pure geometric compatibility: rings/bridges snap cleanly only with matching-geometry partners;
                // Tier-3 docking stays universal so distinct clades can form chimeric reefs or compete directly.
                if (heredityGeom) {
                  if (tier === 1 && Math.abs(this.gArcDeg[i] - this.gArcDeg[j]) > 7) continue;
                  if (tier === 2 && Math.abs(this.gCapDeg[i] - this.gCapDeg[j]) > 14) continue;
                }

                const maxD =
                  tier === 1 ? CAPTURE_DIST_T1 : tier === 2 ? CAPTURE_DIST_T2 : tier === 3 ? CAPTURE_DIST_T3 : CAPTURE_DIST_T4;
                if (d > maxD) continue;
                if (tier === 3 && this.modId[i] === this.modId[j]) continue;
                if (tier === 4 && this.reefId[i] === this.reefId[j]) continue;
                if (tier >= 3 && this.cfg.calmDocking) {
                  const cellJ =
                    Math.max(0, Math.min(WORLD_H - 1, Math.floor(this.y[j]))) * WORLD_W + (Math.floor(this.x[j]) % WORLD_W);
                  if (locSpeed >= CALM_DOCK_SPEED || speedField[cellJ] >= CALM_DOCK_SPEED) continue;
                }
                if (erosionOn && tier >= 3 && (locShear > 1.75 || locSpeed > 1.65)) continue;
                if (erosionOn && tier === 2 && locShear > 1.95) continue;

                const errJ = Math.abs(wrapAngle(this.theta[j] + this.portAngle(j, q) - dirJI));
                const cone =
                  tier === 1 ? CAPTURE_CONE_T1 : tier === 2 ? CAPTURE_CONE_T2 : tier === 3 ? CAPTURE_CONE_T3 : CAPTURE_CONE_T4;
                if (errI > cone || errJ > cone) continue;

                const score = (4 - tier) * 10 - (errI + errJ) * 2 - d;
                if (score > bestScore) {
                  bestScore = score;
                  bestP = p;
                  bestQ = q;
                  bestTier = tier;
                }
              }
            }

            if (bestTier !== 0 && !this.alreadyBondedOrNearLoop(i, j, bestTier)) {
              candI.push(i);
              candJ.push(j);
              candP.push(bestP);
              candQ.push(bestQ);
              candTier.push(bestTier);
              candScore.push(bestScore);
            }
          }
        }
      }
    }

    if (candI.length === 0) return;
    const order = new Int32Array(candI.length);
    for (let k = 0; k < order.length; k++) order[k] = k;
    order.sort((a, b) => candScore[b] - candScore[a] || candI[a] - candI[b] || candJ[a] - candJ[b]);

    for (let idx = 0; idx < order.length; idx++) {
      const k = order[idx];
      const i = candI[k];
      const j = candJ[k];
      const p = candP[k];
      const q = candQ[k];
      const tier = candTier[k] as 1 | 2 | 3 | 4;
      const bi = i * MAX_PORTS + p;
      const bj = j * MAX_PORTS + q;
      if (this.bondTarget[bi] >= 0 || this.bondTarget[bj] >= 0) continue;
      if (this.alreadyBondedOrNearLoop(i, j, tier)) continue;
      // Reef bookkeeping for this step's commits: a dock may not push a reef past reefSize modules, and a reef
      // may not exceed its Tier-4 valence. A Tier-2 bond between two reefs (through a rod rail or a dangling cap)
      // may complete one new module, so it is bounded by the sum plus one.
      if (this.cfg.reefPorts && this.cfg.allostery && tier === 2) {
        const ri = this.reefId[i];
        const rj = this.reefId[j];
        if (ri !== rj && this.reefMods[ri] + this.reefMods[rj] + 1 > this.cfg.reefSize) continue;
        if (ri !== rj && this.reefT4[ri] + this.reefT4[rj] > REEF_T4_VALENCE) continue;
      }
      if (this.cfg.reefPorts && this.cfg.allostery && tier >= 3) {
        const ri = this.reefId[i];
        const rj = this.reefId[j];
        if (tier === 3) {
          if (ri === rj) continue;
          const merged = this.reefMods[ri] + this.reefMods[rj];
          if (merged > this.cfg.reefSize) continue;
          if (this.reefT4[ri] + this.reefT4[rj] > REEF_T4_VALENCE) continue;
        } else {
          if (ri === rj || this.reefT4[ri] >= REEF_T4_VALENCE || this.reefT4[rj] >= REEF_T4_VALENCE) continue;
        }
      }
      // Several caps can reach one ring in the same step; only the first commit may saturate it.
      if (tier === 2 && this.cfg.allostery) {
        if (this.type[i] === TYPE_ARC && p === 2 && this.ringHoldsTier2(i)) continue;
        if (this.type[j] === TYPE_ARC && q === 2 && this.ringHoldsTier2(j)) continue;
      }
      this.bondTarget[bi] = j;
      this.bondPort[bi] = q;
      this.bondTier[bi] = tier;
      this.bondAge[bi] = 0;
      this.bondTarget[bj] = i;
      this.bondPort[bj] = p;
      this.bondTier[bj] = tier;
      this.bondAge[bj] = 0;
      if ((tier === 2 || tier === 3) && this.reefId[i] !== this.reefId[j]) {
        // Merge reefs: every later check this step must see the combined size, whichever root it reads (a Tier-2
        // merge conservatively counts one new module until next step's relabel).
        const ri = this.reefId[i];
        const rj = this.reefId[j];
        const merged = this.reefMods[ri] + this.reefMods[rj] + (tier === 2 ? 1 : 0);
        const t4 = this.reefT4[ri] + this.reefT4[rj];
        for (let u = 0; u < this.n; u++) if (this.reefId[u] === rj) this.reefId[u] = ri;
        this.reefMods[ri] = merged;
        this.reefT4[ri] = t4;
      } else if (tier === 4) {
        this.reefT4[this.reefId[i]]++;
        this.reefT4[this.reefId[j]]++;
      }
    }
  }

  private breakBond(i: number, p: number, tier: 1 | 2 | 3 | 4, recordFlash = true): void {
    const bi = i * MAX_PORTS + p;
    const j = this.bondTarget[bi];
    const q = this.bondPort[bi];
    if (j < 0) return;
    const bj = j * MAX_PORTS + q;
    const age = this.bondAge[bi];
    this.bondTarget[bi] = -1;
    this.bondPort[bi] = -1;
    this.bondTier[bi] = 0;
    this.bondAge[bi] = 0;
    this.bondTarget[bj] = -1;
    this.bondPort[bj] = -1;
    this.bondTier[bj] = 0;
    this.bondAge[bj] = 0;

    if (recordFlash) {
      if (tier === 1) this.tier1Breaks++;
      else if (tier === 2) this.tier2Breaks++;
      else if (tier === 3) this.tier3Breaks++;
      else this.tier4Breaks++;
      if (tier >= 3 && age >= SHED_MIN_AGE) this.shedEvents++;
      if (this.flashes.length < 96) {
        const dx = wrapDx(this.x[j] - this.x[i]);
        this.flashes.push({
          x: wrapX(this.x[i] + dx * 0.5),
          y: (this.y[i] + this.y[j]) * 0.5,
          tier: tier === 4 ? 6 : tier,
          ttl: 18,
        });
      }
    }
  }

  private applyForcesAndErosion(): void {
    const fx = this.fx;
    const fy = this.fy;
    const tau = this.tau;
    fx.fill(0);
    fy.fill(0);
    tau.fill(0);

    const hw = this.hashW;
    const hh = this.hashH;
    const minSep = PARTICLE_RADIUS * 2.02;
    const minSep2 = minSep * minSep;

    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const xi = this.x[i];
      const yi = this.y[i];
      const cx0 = Math.floor(xi * 0.25) % hw;
      const cy0 = Math.max(0, Math.min(hh - 1, Math.floor(yi * 0.25)));
      for (let oy = -1; oy <= 1; oy++) {
        const cy = cy0 + oy;
        if (cy < 0 || cy >= hh) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const cx = (cx0 + ox + hw) % hw;
          for (let j = this.head[cy * hw + cx]; j >= 0; j = this.next[j]) {
            if (j <= i) continue;
            const dx = wrapDx(this.x[j] - xi);
            const dy = this.y[j] - yi;
            const d2 = dx * dx + dy * dy;
            if (d2 >= minSep2 || d2 < 1e-8) continue;
            const d = Math.sqrt(d2);
            const overlap = minSep - d;
            const rep = overlap * 0.36;
            const nx = dx / d;
            const ny = dy / d;
            fx[i] -= nx * rep;
            fy[i] -= ny * rep;
            fx[j] += nx * rep;
            fy[j] += ny * rep;
          }
        }
      }
    }

    for (let k = 0; k < this.cfg.pebbles; k++) {
      const px = this.pebbleX[k];
      const py = this.pebbleY[k];
      const minR = this.pebbleR[k] + PARTICLE_RADIUS;
      const minR2 = minR * minR;
      for (let i = 0; i < this.n; i++) {
        if (!this.alive[i]) continue;
        const dx = wrapDx(this.x[i] - px);
        const dy = this.y[i] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < minR2 && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = (minR - d) * 0.45;
          fx[i] += (dx / d) * push;
          fy[i] += (dy / d) * push;
        }
      }
    }

    const erosionOn = this.cfg.shearErosion;
    const allosteryOn = this.cfg.allostery;

    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const baseI = i * MAX_PORTS;
      const defsI = PORT_DEFS[this.type[i]];
      for (let p = 0; p < defsI.length; p++) {
        const j = this.bondTarget[baseI + p];
        if (j <= i) continue;
        const q = this.bondPort[baseI + p];
        const tier = this.bondTier[baseI + p] as 1 | 2 | 3 | 4;
        const bi = baseI + p;
        const bj = j * MAX_PORTS + q;
        if (this.bondAge[bi] < 65535) {
          this.bondAge[bi]++;
          this.bondAge[bj]++;
        }

        if (allosteryOn) {
          const defsJ = PORT_DEFS[this.type[j]];
          const iGateBroken = defsI[p].gated && (this.portUnlocked[i] & (1 << p)) === 0;
          const jGateBroken = defsJ[q].gated && (this.portUnlocked[j] & (1 << q)) === 0;
          if (iGateBroken || jGateBroken) {
            this.breakBond(i, p, tier);
            continue;
          }
        }

        // Two reefs linked by Tier 4 that then dock through Tier 3 become one reef; the old link is redundant.
        if (tier === 4 && this.reefId[i] === this.reefId[j]) {
          this.breakBond(i, p, tier, false);
          continue;
        }
        if (tier === 2 && this.bondAge[bi] > HALF_BRIDGE_LIFE && this.isHalfBridge(i, j)) {
          this.breakBond(i, p, tier, false);
          continue;
        }

        const dx = wrapDx(this.x[j] - this.x[i]);
        const dy = this.y[j] - this.y[i];
        const d = Math.hypot(dx, dy) || 1e-6;
        const rest = tier === 1 ? BOND_LEN_T1 : tier === 2 ? BOND_LEN_T2 : tier === 3 ? BOND_LEN_T3 : BOND_LEN_T4;
        const stretch = d - rest;

        const kLin = tier === 1 ? 0.34 : tier === 2 ? 0.22 : tier === 3 ? 0.12 : 0.08;
        const kAng = tier === 1 ? 0.32 : tier === 2 ? 0.10 : tier === 3 ? 0.05 : 0.03;
        const kDamp = tier === 1 ? 0.18 : tier === 2 ? 0.14 : tier === 3 ? 0.09 : 0.07;

        const nx = dx / d;
        const ny = dy / d;
        const rvx = this.vx[j] - this.vx[i];
        const rvy = this.vy[j] - this.vy[i];
        const damp = (rvx * nx + rvy * ny) * kDamp;
        const fMag = stretch * kLin + damp;
        fx[i] += nx * fMag;
        fy[i] += ny * fMag;
        fx[j] -= nx * fMag;
        fy[j] -= ny * fMag;

        const dirIJ = Math.atan2(dy, dx);
        const dirJI = dirIJ > 0 ? dirIJ - Math.PI : dirIJ + Math.PI;
        const errI = wrapAngle(dirIJ - (this.theta[i] + this.portAngle(i, p)));
        const errJ = wrapAngle(dirJI - (this.theta[j] + this.portAngle(j, q)));
        tau[i] += errI * kAng;
        tau[j] += errJ * kAng;

        const tx = -ny;
        const ty = nx;
        // Swing each partner around the other so both ports point along the bond. Rotating j about i by -errI
        // and i about j by -errJ both move i along +t and j along -t, so the two errors add.
        const bendF = (errI + errJ) * (kAng * 0.45);
        fx[i] += tx * bendF;
        fy[i] += ty * bendF;
        fx[j] -= tx * bendF;
        fy[j] -= ty * bendF;

        if (erosionOn) {
          const ci = Math.max(0, Math.min(WORLD_H - 1, Math.floor(this.y[i]))) * WORLD_W + (Math.floor(this.x[i]) % WORLD_W);
          const cj = Math.max(0, Math.min(WORLD_H - 1, Math.floor(this.y[j]))) * WORLD_W + (Math.floor(this.x[j]) % WORLD_W);
          const envShear = Math.max(this.envShear[ci], this.envShear[cj]);
          const envSpeed = Math.max(this.envSpeed[ci], this.envSpeed[cj]);
          const dP = Math.max(this.headDrop[ci], this.headDrop[cj]);
          const strain = Math.abs(stretch) * 1.3 + (Math.abs(errI) + Math.abs(errJ)) * 0.2;
          const hydroStress = Math.min(
            3.8,
            envShear * 0.72 + Math.max(0, envSpeed - 0.95) * 1.25 + Math.max(0, dP - 1.25) * 0.5,
          );
          // Flow load acts only on Tier-3 docking seams: rings and ring-cap-ring modules break only when strained,
          // so a jet sheds whole modules from a reef instead of splitting them.
          const stress = tier >= 3 ? strain + hydroStress : strain;

          const breakLimit =
            tier === 1 ? BREAK_LIMIT_T1 : tier === 2 ? BREAK_LIMIT_T2 : tier === 3 ? BREAK_LIMIT_T3 : BREAK_LIMIT_T4;
          if (stress > breakLimit) {
            const excess = stress - breakLimit;
            const prob = Math.min(0.45, 0.04 + excess * 0.26);
            if (rand01(this.cfg.seed, 73 + tier, this.stepCount, bi) < prob) {
              this.breakBond(i, p, tier);
            }
          }
        } else {
          if (Math.abs(stretch) > 2.6) {
            this.breakBond(i, p, tier);
          }
        }
      }
    }

    const fluxX = this.flow.fluxX;
    const fluxY = this.flow.fluxY;
    const flowScale = (0.19 / HEAD_SLOPE) * this.cfg.flowStrength;
    const seed = this.cfg.seed;
    const step = this.stepCount;

    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const gx = Math.floor(this.x[i]) % WORLD_W;
      const gy = Math.max(0, Math.min(WORLD_H - 1, Math.floor(this.y[i])));
      const cell = gy * WORLD_W + (gx < 0 ? gx + WORLD_W : gx);

      const ux = fluxX[cell] * flowScale;
      const uy = fluxY[cell] * flowScale;

      // Free parts search fast and ride the current hardest; bonded parts are calmer and lag, so free monomers
      // overtake assemblies instead of drifting with them in lockstep.
      const bi4 = i * MAX_PORTS;
      let deg = 0;
      for (let p = 0; p < MAX_PORTS; p++) if (this.bondTarget[bi4 + p] >= 0) deg++;
      const drag = this.anchored[i] ? 0.08 : deg === 0 ? 0.27 : deg === 1 ? 0.22 : 0.15;
      fx[i] += (ux - this.vx[i]) * drag;
      fy[i] += (uy - this.vy[i]) * drag;

      const jScale = this.anchored[i] ? 0.008 : deg === 0 ? 0.13 : deg === 1 ? 0.085 : 0.045;
      const aScale = this.anchored[i] ? 0.015 : deg === 0 ? 0.24 : deg === 1 ? 0.16 : 0.075;
      fx[i] += (rand01(seed, 11, step, i) - 0.5) * jScale;
      fy[i] += (rand01(seed, 12, step, i) - 0.5) * jScale;
      tau[i] += (rand01(seed, 13, step, i) - 0.5) * aScale;

      if (this.anchored[i]) {
        const adx = wrapDx(this.anchorX[i] - this.x[i]);
        const ady = this.anchorY[i] - this.y[i];
        fx[i] += adx * 0.28 - this.vx[i] * 0.35;
        fy[i] += ady * 0.28 - this.vy[i] * 0.35;
        tau[i] -= this.omega[i] * 0.35;
      }
    }
  }

  private unpinParticle(i: number, recordFlash = true): void {
    if (!this.anchored[i] && this.cement[i] === 0) return;
    const gx = Math.floor(this.x[i]) % WORLD_W;
    const gy = Math.max(0, Math.min(WORLD_H - 1, Math.floor(this.y[i])));
    const cell = gy * WORLD_W + (gx < 0 ? gx + WORLD_W : gx);
    this.gridA[cell] += this.cement[i];
    this.cement[i] = 0;
    if (this.anchored[i]) {
      this.anchored[i] = 0;
      if (recordFlash) {
        this.anchorBreaks++;
        this.shedEvents++;
        if (this.flashes.length < 96) {
          this.flashes.push({ x: this.x[i], y: this.y[i], tier: 4, ttl: 20 });
        }
      }
    }
  }

  private stepAnchoring(): void {
    const anchoringOn = this.cfg.anchoring;
    const allosteryOn = this.cfg.allostery;
    const erosionOn = this.cfg.shearErosion;
    const speedField = this.flow.speed;
    const shearField = this.flow.shear;

    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      if (!anchoringOn) {
        if (this.anchored[i] || this.cement[i] > 0) this.unpinParticle(i);
        continue;
      }
      if (this.type[i] !== TYPE_CAP) continue;

      const base = i * MAX_PORTS;
      const bridging = this.bondTarget[base] >= 0 && this.bondTarget[base + 1] >= 0;
      const eligible = allosteryOn ? bridging : this.bondTarget[base] >= 0 || this.bondTarget[base + 1] >= 0;

      const gx = Math.floor(this.x[i]) % WORLD_W;
      const gy = Math.max(0, Math.min(WORLD_H - 1, Math.floor(this.y[i])));
      const cell = gy * WORLD_W + (gx < 0 ? gx + WORLD_W : gx);
      const spd = speedField[cell];
      const sh = shearField[cell];

      if (!eligible) {
        if (this.anchored[i] || this.cement[i] > 0) this.unpinParticle(i);
        continue;
      }

      // Load on the anchor: jets around the reef and the head drop across it wear the cement away.
      if (
        erosionOn &&
        (this.envShear[cell] > 1.15 || this.envSpeed[cell] > 1.28 || this.headDrop[cell] > 2.3)
      ) {
        if (this.cement[i] > 0 && (this.stepCount & 1) === (i & 1)) {
          this.cement[i] -= 1;
          this.gridA[cell] += 1;
          if (this.anchored[i] && this.cement[i] < (ANCHOR_THRESH >> 1)) this.unpinParticle(i);
        }
        continue;
      }

      const calm = spd < 0.86 && sh < 0.92;
      if (calm && this.gridA[cell] >= 3 && this.cement[i] < CEMENT_MAX) {
        if (this.stepCount % 4 === (i & 3)) {
          this.gridA[cell] -= 1;
          this.cement[i] += 1;
          if (!this.anchored[i] && this.cement[i] >= ANCHOR_THRESH) {
            this.anchored[i] = 1;
            this.anchorX[i] = this.x[i];
            this.anchorY[i] = this.y[i];
          }
        }
      } else if (this.cement[i] > 0) {
        const leakEvery = this.gridA[cell] < 2 ? 6 : 16;
        if (this.stepCount % leakEvery === (i % leakEvery)) {
          this.cement[i] -= 1;
          this.gridA[cell] += 1;
          if (this.anchored[i] && this.cement[i] < (ANCHOR_THRESH >> 1)) {
            this.anchored[i] = 0;
            this.anchorBreaks++;
          }
        }
      }

      if (this.anchored[i] && erosionOn) {
        const ad = Math.hypot(wrapDx(this.anchorX[i] - this.x[i]), this.anchorY[i] - this.y[i]);
        if (ad > 1.2) this.unpinParticle(i);
      }
    }
  }

  /**
   * Layer 5A: Physical wear and corrosion back into conserved nutrient gridA.
   * Free monomers corrode fast; intact Tier-1 rings last much longer; bridged & anchored modules persist longest,
   * unless blasted by high shear jets or starved of nutrient inside a clogged dead zone.
   */
  private stepWearAndDissolution(): void {
    const shearField = this.flow.shear;
    const seed = this.cfg.seed;
    const step = this.stepCount;

    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      const base = i * MAX_PORTS;
      let t1 = 0;
      let t2 = 0;
      let t3 = 0;
      for (let p = 0; p < MAX_PORTS; p++) {
        const t = this.bondTier[base + p];
        if (t === 1) t1++;
        else if (t === 2) t2++;
        else if (t === 3) t3++;
      }

      const gx = Math.floor(this.x[i]) % WORLD_W;
      const gy = Math.max(0, Math.min(WORLD_H - 1, Math.floor(this.y[i])));
      const cell = gy * WORLD_W + (gx < 0 ? gx + WORLD_W : gx);
      const locShear = shearField[cell];
      const starved = this.gridA[cell] < 2 ? 0.95 : 0;

      let rate: number;
      if (t1 + t2 + t3 === 0) {
        // Free unbonded dust corrodes fastest.
        rate = 1.35 + locShear * 0.55;
      } else if (this.anchored[i] || t3 > 0) {
        // Anchored / Tier-3 reef nodes persist longest unless sheared hard or starved inside a clogged dam.
        rate = 0.17 + Math.max(0, locShear - 0.88) * 0.85 + starved;
      } else if (t2 > 0) {
        // Bridged Level-2 module members.
        rate = 0.24 + Math.max(0, locShear - 0.9) * 0.7 + starved * 0.7;
      } else if (t1 >= 2) {
        // Intact Tier-1 motif core (rings / arcs / rods).
        rate = 0.36 + Math.max(0, locShear - 0.82) * 0.7 + starved * 0.5;
      } else {
        // Dangling 1-bond fragment.
        rate = 0.88 + locShear * 0.45;
      }

      this.wear[i] += rate;
      const limit = WEAR_LIMIT * (0.85 + rand01(seed, 61, step >> 5, i) * 0.3);
      if (this.wear[i] >= limit) {
        this.dissolveParticle(i, cell);
      }
    }
  }

  private dissolveParticle(i: number, cell: number): void {
    const base = i * MAX_PORTS;
    for (let p = 0; p < MAX_PORTS; p++) {
      const t = this.bondTier[base + p];
      if (t > 0) this.breakBond(i, p, t as 1 | 2 | 3 | 4, false);
    }
    this.gridA[cell] += PARTICLE_MASS + this.cement[i];
    this.cement[i] = 0;
    this.anchored[i] = 0;
    this.portUnlocked[i] = 0;
    this.wear[i] = 0;
    this.alive[i] = 0;
    this.activeCount--;
    this.deaths++;
  }

  private findFreeSlot(hint: number): number {
    if (this.activeCount >= this.n) return -1;
    const start = hint % this.n;
    for (let k = 0; k < this.n; k++) {
      const idx = (start + k) % this.n;
      if (!this.alive[idx]) return idx;
    }
    return -1;
  }

  /**
   * Harvest exactly PARTICLE_MASS quanta from the 3x3 neighborhood around (gx, gy), returning false if
   * insufficient nutrient is present (no partial deduction on failure -> exact conservation).
   */
  private harvestPocketNutrient(gx: number, gy: number): boolean {
    let avail = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const y = gy + oy;
      if (y < 0 || y >= WORLD_H) continue;
      const row = y * WORLD_W;
      for (let ox = -1; ox <= 1; ox++) {
        const x = (gx + ox + WORLD_W) % WORLD_W;
        avail += this.gridA[row + x];
      }
    }
    if (avail < PARTICLE_MASS) return false;

    let need = PARTICLE_MASS;
    // Draw from center first, then deterministically from surrounding pocket cells until need === 0.
    // Because avail >= PARTICLE_MASS was verified above, this is guaranteed to deduct exact PARTICLE_MASS.
    const centerCell = gy * WORLD_W + gx;
    const takeCenter = Math.min(need, this.gridA[centerCell]);
    this.gridA[centerCell] -= takeCenter;
    need -= takeCenter;

    for (let oy = -1; oy <= 1 && need > 0; oy++) {
      const y = gy + oy;
      if (y < 0 || y >= WORLD_H) continue;
      const row = y * WORLD_W;
      for (let ox = -1; ox <= 1 && need > 0; ox++) {
        if (ox === 0 && oy === 0) continue;
        const x = (gx + ox + WORLD_W) % WORLD_W;
        const c = row + x;
        if (this.gridA[c] > 0) {
          const take = Math.min(need, this.gridA[c]);
          this.gridA[c] -= take;
          need -= take;
        }
      }
    }
    return need === 0;
  }

  /**
   * Layer 5B: Chamber-catalyzed synthesis.
   * Only concave/closed Tier-1 pockets (ARC particles with both Tier-1 ports bound and >= 3 bonded neighbors
   * framing their inward cavity) can catalyze a fresh monomer out of conserved gridA.
   * Calm wakes (low flow speed) and larger enclosed lumens boost catalytic success naturally without any
   * declared organism or fitness function.
   */
  private stepChamberCatalysis(): void {
    if (this.activeCount >= this.n) return;
    const hw = this.hashW;
    const hh = this.hashH;
    const speedField = this.flow.speed;
    const seed = this.cfg.seed;
    const step = this.stepCount;
    const mutOn = this.cfg.mutation;
    const mutRate = this.cfg.mutRate;

    // Deterministic sweep offset so slot index doesn't systematically win nutrient first.
    const offset = mix32(seed, 83, step, 0) % this.n;

    for (let k = 0; k < this.n; k++) {
      if (this.activeCount >= this.n) break;
      const i = (offset + k) % this.n;
      if (!this.alive[i] || this.type[i] !== TYPE_ARC) continue;

      const base = i * MAX_PORTS;
      // Must be locked inside a Tier-1 motif (both Tier-1 ports bound).
      if (this.bondTarget[base] < 0 || this.bondTarget[base + 1] < 0) continue;
      // Gate check so ~1-2 vertices per ring attempt catalysis on a given cycle.
      if (rand01(seed, 85, step, i) > 0.36) continue;

      const effArc = this.effectiveArcDeg(i) * DEG;
      const cosA = Math.max(0.24, Math.cos(effArc));
      const rRing = Math.max(0.85, Math.min(2.65, BOND_LEN_T1 / (2 * cosA)));
      const px = wrapX(this.x[i] + Math.cos(this.theta[i]) * rRing);
      const py = this.y[i] + Math.sin(this.theta[i]) * rRing;
      if (py < 2.2 || py > WORLD_H - 2.2) continue;

      const gx = Math.floor(px) % WORLD_W;
      const gy = Math.max(0, Math.min(WORLD_H - 1, Math.floor(py)));
      const pCell = gy * WORLD_W + (gx < 0 ? gx + WORLD_W : gx);
      const spd = speedField[pCell];
      // Violent jets flush catalytic intermediates out of the pocket before synthesis finishes.
      if (spd > 1.32) continue;

      // Count Tier-1-bonded rim particles enclosing this pocket AND nearby Tier-2/3 bridges (baffle shelter).
      const cx0 = Math.floor(px * 0.25) % hw;
      const cy0 = Math.max(0, Math.min(hh - 1, Math.floor(py * 0.25)));
      const rimMax = rRing + 1.05;
      const rimMax2 = rimMax * rimMax;
      const nearMax2 = (rRing + 2.6) * (rRing + 2.6);
      let rimBonded = 0;
      let crowdedCenter = 0;
      let nearbyBridges = 0;

      for (let oy = -1; oy <= 1; oy++) {
        const cy = cy0 + oy;
        if (cy < 0 || cy >= hh) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const cx = (cx0 + ox + hw) % hw;
          for (let j = this.head[cy * hw + cx]; j >= 0; j = this.next[j]) {
            const dx = wrapDx(this.x[j] - px);
            const dy = this.y[j] - py;
            const d2 = dx * dx + dy * dy;
            if (d2 < 0.65 * 0.65) crowdedCenter++;
            if (d2 <= rimMax2) {
              const bj = j * MAX_PORTS;
              if (this.bondTier[bj] === 1 || this.bondTier[bj + 1] === 1) rimBonded++;
            }
            if (d2 <= nearMax2 && this.type[j] === TYPE_CAP) {
              const bj = j * MAX_PORTS;
              if (this.bondTarget[bj] >= 0 && this.bondTarget[bj + 1] >= 0) nearbyBridges++;
            }
          }
        }
      }

      // Require an actual enclosed/concave pocket (>= 4 rim nodes) and room to emit a monomer.
      if (rimBonded < 4 || crowdedCenter >= 3) continue;

      // Physical probability: calmer wakes and larger closed lumens retain substrates longer.
      const calmFactor = Math.max(0.24, Math.min(1.45, (1.35 - spd) / 0.65));
      const areaFactor = Math.min(2.2, (rRing * rRing) / 1.15);
      const pocketFactor = Math.min(2.4, (0.55 + (rimBonded - 3) * 0.24 + Math.min(3, nearbyBridges) * 0.22) * areaFactor);
      const prob = Math.min(0.92, 0.38 * calmFactor * pocketFactor);
      if (rand01(seed, 87, step, i) >= prob) continue;

      if (!this.harvestPocketNutrient(gx, gy)) continue;

      const slot = this.findFreeSlot(i + step);
      if (slot < 0) {
        // Restore nutrient if pool filled concurrently (defensive exact conservation).
        this.gridA[pCell] += PARTICLE_MASS;
        continue;
      }

      // Inherit parent recipe + optional mutation.
      let arcDeg = this.gArcDeg[i];
      let capDeg = this.gCapDeg[i];
      let mixArc = this.gMixArc[i];
      let mixJoint = this.gMixJoint[i];
      let cid = this.cladeId[i];

      if (mutOn && rand01(seed, 89, step, slot) < mutRate) {
        this.mutations++;
        const pick = mix32(seed, 93, step, slot) % 4;
        const delta = (mix32(seed, 97, step, slot) % 13) - 6; // -6..+6
        const stepDelta = delta === 0 ? 3 : delta;
        if (pick === 0) arcDeg = clampInt(arcDeg + stepDelta, ARC_DEG_MIN, ARC_DEG_MAX);
        else if (pick === 1) capDeg = clampInt(capDeg + stepDelta * 2, CAP_DEG_MIN, CAP_DEG_MAX);
        else if (pick === 2) {
          mixArc = clampInt(mixArc + stepDelta * 2, 28, 86);
          mixJoint = clampInt(mixJoint, 0, Math.min(38, 94 - mixArc));
        } else {
          mixJoint = clampInt(mixJoint + stepDelta * 2, 0, Math.min(38, 94 - mixArc));
        }
        cid = this.nextCladeId++;
      }

      // Daughter monomer type is drawn from the expressed recipe (founder mix under neutral control).
      const expArc = this.cfg.neutral ? this.cfg.founderRecipe.mixArc : mixArc;
      const expJoint = this.cfg.neutral ? this.cfg.founderRecipe.mixJoint : mixJoint;
      const rType = rand01(seed, 99, step, slot) * 100;
      const mType = rType < expArc ? TYPE_ARC : rType < expArc + expJoint ? TYPE_JOINT : TYPE_CAP;

      // Spawn just outside/beside the pocket center with gentle outward kick.
      const ang = rand01(seed, 101, step, slot) * Math.PI * 2;
      const sx = wrapX(px + Math.cos(ang) * 0.45);
      const sy = Math.max(2.2, Math.min(WORLD_H - 2.2, py + Math.sin(ang) * 0.45));

      this.alive[slot] = 1;
      this.activeCount++;
      // The slot may have been freed this step after forces were accumulated for its previous occupant.
      this.fx[slot] = 0;
      this.fy[slot] = 0;
      this.tau[slot] = 0;
      this.type[slot] = mType;
      this.x[slot] = sx;
      this.y[slot] = sy;
      this.vx[slot] = this.vx[i] + Math.cos(ang) * 0.08;
      this.vy[slot] = this.vy[i] + Math.sin(ang) * 0.08;
      this.theta[slot] = (rand01(seed, 103, step, slot) * 2 - 1) * Math.PI;
      this.omega[slot] = 0;
      this.cement[slot] = 0;
      this.anchored[slot] = 0;
      this.wear[slot] = 0;
      this.gArcDeg[slot] = arcDeg;
      this.gCapDeg[slot] = capDeg;
      this.gMixArc[slot] = mixArc;
      this.gMixJoint[slot] = mixJoint;
      this.cladeId[slot] = cid;
      this.generation[slot] = Math.min(65535, this.generation[i] + 1);
      const sb = slot * MAX_PORTS;
      for (let p = 0; p < MAX_PORTS; p++) {
        this.bondTarget[sb + p] = -1;
        this.bondPort[sb + p] = -1;
        this.bondTier[sb + p] = 0;
        this.bondAge[sb + p] = 0;
      }
      this.births++;

      if (this.flashes.length < 96) {
        this.flashes.push({ x: sx, y: sy, tier: 5, ttl: 14 });
      }
    }
  }

  private integrate(): void {
    const maxV = 0.72;
    const maxW = 0.28;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      let vx = (this.vx[i] + this.fx[i]) * 0.90;
      let vy = (this.vy[i] + this.fy[i]) * 0.90;
      const spd = Math.hypot(vx, vy);
      if (spd > maxV) {
        const s = maxV / spd;
        vx *= s;
        vy *= s;
      }
      let w = (this.omega[i] + this.tau[i]) * 0.82;
      if (w > maxW) w = maxW;
      else if (w < -maxW) w = -maxW;

      const nx = wrapX(this.x[i] + vx);
      let ny = this.y[i] + vy;
      if (ny < 1.8) {
        ny = 1.8;
        if (vy < 0) vy = -vy * 0.4;
      } else if (ny > WORLD_H - 1.8) {
        ny = WORLD_H - 1.8;
        if (vy > 0) vy = -vy * 0.4;
      }

      this.x[i] = nx;
      this.y[i] = ny;
      this.vx[i] = vx;
      this.vy[i] = vy;
      this.theta[i] = wrapAngle(this.theta[i] + w);
      this.omega[i] = w;
    }
  }

  private tickFlashes(): void {
    let write = 0;
    for (let i = 0; i < this.flashes.length; i++) {
      const f = this.flashes[i];
      f.ttl--;
      if (f.ttl > 0) this.flashes[write++] = f;
    }
    this.flashes.length = write;
  }
}
