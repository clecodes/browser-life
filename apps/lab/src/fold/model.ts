// Fold world kernel. Rules in prose: docs/fold-2026-12-15/SPEC.md; wall mechanics, pinch and rupture ported in kind
// from apps/lab/src/vesicle/model.ts (docs/vesicle-2026-11-18/RULES.md).
//
// One particle record with a material, in one slot space:
//   - W, wall beads, bonded into closed oriented loops (interior on the left going `next`). No body ids: a body is
//     whatever a ring of bonds encloses. Each W bead carries G bytes of heredity.
//   - A and B, grains: free particles with a soft core and a tent-shaped well set by the symmetric `eps` matrix.
//   - P, fiber beads, in open chains. Direction: `next` runs from the root toward the tip (the root has prev -1, the
//     tip next -1). A root is linked to its W bead through `side` both ways and has sideDir +1 (hair, outer face) or
//     -1 (strut, inner face); every other P bead has side -1 and sideDir 0. A piece cut off its root (side -1 at its
//     head) keeps existing and decays, but only a rooted chain grows at its tip.
// Food and waste are integer counts on a grid; walls do not stop them. Matter = live particles + food + waste, exact.
// Positions are float64 and the step uses only + - * / and Math.sqrt (Math.floor / Math.imul on integers; the light
// patches' drift also takes a float `%`, which ECMAScript defines exactly), so a run is reproducible bit for bit on
// any JS engine. Draws come from seeded sfc32 streams: one for motion noise, one for events (growth, death, light,
// diffusion), one for setup. Every loop runs in slot order. Every rule added after S2 (fibers, pinch, rupture, the
// neutral twin, hair thrust, self-shading, the mutation mask, wear at sharp bends) is off by default and then draws nothing and changes no
// arithmetic, so S2 runs replay bit for bit.
//
// Explicit-step stability (mobility 1 for wall forces): the second difference used for bending acts on every
// component of a bead's position, so along a straight wall the alternating mode in the bond direction feels stretch
// and bend together and is multiplied by 1 - 4·ks - 8·kb per step (the bend below is SPEC's second difference with
// shared reaction, half Vesicle's 5-point stencil for the same kb). Stability needs 4·ks + 8·kbMax < 2 after any
// `rescale` and stiffness sweep (ks < 0.5 and kb < 0.25 each is not enough); the move clamps bound the error, they
// do not remove it. The same holds for P chains with ks and kbP.

import { A as MA, B as MB, DEAD, G, G_BSHARE, G_C0, G_GRAIN, G_HAIR, G_KB, G_STRUT, G_WALL, P as MP, W as MW } from './types.ts';
import type { Snapshot } from './types.ts';

export interface Params {
  /** Dish size (not to be confused with the material W). */
  W: number; H: number;
  /** Grid cell edge for food and waste and for the bond hash. */
  cell: number;
  /** Slots for all particles together; births are refused when full. */
  maxParticles: number;
  // wall mechanics
  l0: number; ks: number;
  /** Bending stiffness per W bead: kbMin + (kbMax - kbMin) * gene[G_KB] / 255. */
  kbMin: number; kbMax: number;
  /** Spontaneous curvature per W bead: c0Max * (gene[G_C0] - 128) / 128 (0 = inert). */
  c0Max: number;
  beadNoise: number; beadCap: number;
  /** Ambient pressure: an inward force per unit wall length. */
  pOut: number;
  // grain / wall barrier and wall / wall contact
  rp: number; kp: number; rw: number; kw: number;
  // grain pairs
  /** Soft-core radius; the well spans sigma..2 sigma and peaks at 1.5 sigma. */
  sigma: number; kRep: number;
  /** Multiplier on the soft core between a W bead and a grain. `rescale` scales it with the bead spacing so the
   *  core's push per unit wall length does not depend on `l0`. */
  wCore: number;
  /** Well heights, 4 x 4 row-major by material (W, A, B, P), symmetric, positive = attraction. W-W is never read. */
  eps: number[];
  /** Pair-force mobility: a pair force F moves a particle by mob * F per step (wall forces keep mobility 1). */
  mob: number;
  partNoise: number;
  // growth (every birth takes one food from the grid cell of the catalysing wall bead)
  /** Company: a W bead catalyses only with at least `needA` A grains within `rCat` on its inner face (0 = off). */
  needA: number; rCat: number;
  /** Wall insertion: probability kWall * gene[G_WALL] / 255, only into a bond at least minSplit * l0 long. */
  kWall: number; minSplit: number;
  /** Per-byte shift probability on a copy, and the largest shift. */
  mut: number; mutStep: number;
  /** Grain production one sigma inside the wall: probability kGrain * gene[G_GRAIN] / 255, refused with crowdCap grains within rCrowd. */
  kGrain: number; crowdCap: number; rCrowd: number;
  // death (every death puts one waste into the grid cell under the particle)
  kdGrain: number; kdWall: number;
  /** A loop that would fall below this many beads dissolves to waste instead. */
  minBeads: number;
  // light and diffusion
  /** Waste turns to food with this probability per unit per step (uniform, or patchy as in Vesicle). */
  kLight: number; lightPatches: number; patchR: number; patchSpeed: number;
  dFood: number; dWaste: number;
  // fibers (off while kHair, kStrut and kTip are 0)
  /** A W bead with company, no fiber and food starts a hair with probability kHair * gene[G_HAIR] / 255, else a
   *  strut with kStrut * gene[G_STRUT] / 255: a root P bead one l0 along the outer (hair) or inner (strut) normal. */
  kHair: number; kStrut: number;
  /** A rooted chain's free tip with food in its cell extends by one bead with this probability, up to maxChain beads. */
  kTip: number; maxChain: number;
  /** Bend on interior P beads (fixed, no spontaneous curvature), and the hinge pulling a root toward its rest spot. */
  kbP: number; kHinge: number;
  /** Each P bead becomes waste with this probability per step; its chain is cut there. */
  kdFiber: number;
  /** Decay rate of a P bead whose piece has no root any more (0 = the same as kdFiber). */
  kdLoose: number;
  // pinch (Vesicle's tryPinch) and rupture
  pinch: boolean;
  /** A neck pinches only when the bead's inward normal points at the bond: cosine above `facing`. Each daughter needs
   *  minBeads beads and minArea area. */
  facing: number; minArea: number;
  /** A loop with burstRun bonds in a row longer than (1 + sBurst) l0 ruptures: every bead becomes waste. 0 = never. */
  sBurst: number; burstRun: number;
  /** Neutral twin: when set (G bytes), every rule that reads a bead's bytes reads these instead; the bytes are still
   *  carried, copied and mutated as before, with the same draws. */
  neutralGenes: number[] | null;
  // added after the fiber rules, each off by default (draws nothing, changes no arithmetic)
  /** Hair thrust: each outward root P bead pushes its W bead with this force (a displacement, wall mobility 1) along
   *  root -> W bead, through the bead's usual move clamps; no reaction on the fiber (the medium takes it). 0 = off. */
  thrust: number;
  /** Self-shading: light's rate in a food cell is multiplied by max(shadeFloor, 1 / (1 + kShade * n / shadeN0)), n
   *  the live particles (every material) in that cell when light runs. 0 = off. */
  kShade: number; shadeN0: number; shadeFloor: number;
  /** Bit k set: byte k may shift on a copy. A clear bit copies the byte unchanged but still takes its draws. 255 = all. */
  mutMask: number;
  /** Wear at sharp bends: a W bead's death probability per step is kdWall + kdBend * (turn2 - bendFree) where turn2 =
   *  |u2 - u1|^2 > bendFree, u1 and u2 the unit vectors of its two bonds (0 straight, 2 at a right angle, 4 at a
   *  hairpin), capped at 1 and tested with the wall-death draw the bead already takes. 0 = off. */
  kdBend: number; bendFree: number;
}

export const DEFAULTS: Params = {
  W: 192, H: 192, cell: 4, maxParticles: 1 << 15,
  l0: 2, ks: 0.2, kbMin: 0.005, kbMax: 0.055, c0Max: 0, beadNoise: 0.02, beadCap: 0.15, pOut: 0.0067,
  rp: 1, kp: 0.9, rw: 1, kw: 0.8,
  sigma: 1.6, kRep: 15, wCore: 1,
  eps: [
    0, 0.5, -0.3, 0.1,
    0.5, 0.6, -0.2, 0,
    -0.3, -0.2, 0.6, 0,
    0.1, 0, 0, 0.2,
  ],
  mob: 0.02, partNoise: 0.1,
  needA: 2, rCat: 3.2, kWall: 0.002, minSplit: 0.6, mut: 0, mutStep: 8,
  kGrain: 0.002, crowdCap: 6, rCrowd: 2.4,
  kdGrain: 0, kdWall: 0, minBeads: 8,
  kLight: 0, lightPatches: 0, patchR: 40, patchSpeed: 0.004, dFood: 0.1, dWaste: 0.1,
  kHair: 0, kStrut: 0, kTip: 0, maxChain: 24, kbP: 0.02, kHinge: 0.1, kdFiber: 0, kdLoose: 0,
  pinch: false, facing: 0.3, minArea: 12, sBurst: 0, burstRun: 8, neutralGenes: null,
  thrust: 0, kShade: 0, shadeN0: 4, shadeFloor: 0.1, mutMask: 255,
  kdBend: 0, bendFree: 0.5,
};

/** Starting dials for fibers, pinch and rupture (SPEC; pinch and rupture numbers from Vesicle). Spread over a dial
 *  set to turn them all on. */
export const FIBER_DIALS: Partial<Params> = {
  kHair: 0.0005, kStrut: 0.0005, kTip: 0.01, maxChain: 24, kbP: 0.02, kHinge: 0.1, kdFiber: 0.0002,
  pinch: true, facing: 0.3, minBeads: 8, minArea: 12, sBurst: 0.25, burstRun: 8,
};

export interface Events {
  /** W beads inserted, grains made, grains and W beads that died, wall deaths refused (a grain or P bead in the
   *  corner or a crossing shortcut), loops dissolved below minBeads, grain and P bead moves not made (they would
   *  cross a wall), births refused because every slot is taken, waste units turned to food by light. */
  inserts: number; grainsMade: number; grainDeaths: number; wallDeaths: number; wallDeathsRefused: number;
  loopsDissolved: number; rejectedMoves: number; birthsRefused: number; lightUnits: number;
  /** Hairs and struts started, P beads added at tips, P beads that died, loops split by a pinch, loops ruptured and
   *  the W beads they turned to waste, P links cut because a pinch's new wall bond crossed them. */
  hairs: number; struts: number; tips: number; fiberDeaths: number; pinches: number; bursts: number; burstBeads: number; chainsCut: number;
  /** W beads turned to waste by deaths whose draw fell in the wear band (kdWall <= draw < the bead's probability),
   *  counted as wallDeaths counts them (a dissolved loop counts all its beads). Present only when kdBend > 0, so the
   *  events of a run without wear (census rows, summaries) keep their old keys. */
  bendDeaths?: number;
}

const TAU = 6.283185307179586;

/** Deterministic sine and cosine from basic operations only (setup must not depend on the host's Math.sin). */
function sinCos(theta: number, out: Float64Array): void {
  let t = theta - TAU * Math.floor(theta / TAU);
  if (t > TAU / 2) t -= TAU;
  const t2 = t * t;
  let s = t, c = 1, ts = t, tc = 1;
  for (let k = 1; k <= 12; k++) {
    tc = -tc * t2 / ((2 * k - 1) * (2 * k));
    ts = -ts * t2 / ((2 * k) * (2 * k + 1));
    c += tc; s += ts;
  }
  out[0] = s; out[1] = c;
}

export class FoldWorld {
  readonly p: Params;
  step = 0;
  // particles (one slot space for every material)
  readonly x: Float64Array; readonly y: Float64Array;
  readonly mat: Int8Array;
  readonly next: Int32Array; readonly prev: Int32Array;
  readonly side: Int32Array; readonly sideDir: Int8Array;
  readonly genes: Uint8Array;
  /** Step a slot was filled (walked by the crossing check through beads inserted since the bond hash was built). */
  private readonly born: Int32Array;
  private readonly fx: Float64Array; private readonly fy: Float64Array;
  /** Per W bead, this step: the smallest distance to anything its bonds are in contact with (wall or grain), else rw. */
  private readonly gap: Float64Array;
  /** Slots in use: every live particle has an index below `hi`. */
  hi = 0;
  nWall = 0; nGrain = 0; nFiber = 0;
  /** Free slots, and those freed this step (reused from the next step on, so no list built this step sees a new particle in an old slot). */
  private readonly freeSlots: Int32Array; private nFree = 0;
  private readonly freedNow: Int32Array; private nFreedNow = 0;
  /** Particles made this step, every material (not yet in the cell list). */
  private readonly newborn: Int32Array; private nNewborn = 0;
  /** The neutral twin's bytes, or null (read the bead's own). */
  private readonly ng: Uint8Array | null;
  // small molecules
  readonly gw: number; readonly gh: number;
  readonly food: Int32Array; readonly waste: Int32Array;
  private readonly tmp: Int32Array;
  /** Live particles per food cell for self-shading (filled only when kShade > 0; not state). */
  private readonly shadeN: Int32Array;
  /** Grid cells lit by the patches this step (observers and the light step; not state). */
  readonly litMask: Uint8Array;
  private readonly colD: Float64Array; private readonly rowD: Float64Array;
  private readonly cols: Int32Array; private readonly rows: Int32Array;
  // bond hash (on the food grid; a bond is listed in every cell its box, padded by max(rp, rw), touches)
  private readonly hStart: Int32Array; private hItems = new Int32Array(1024);
  /** A bead has left a ring since the hash was built; see Vesicle's `segHit` for the lazy search. */
  private hashStale = false;
  private readonly shortcuts: Int32Array; private nShortcuts = 0;
  // pair cell list (cell edge 2 sigma, rebuilt each step from the positions before anything moves)
  private readonly pcell: number; private readonly pgw: number; private readonly pgh: number;
  private readonly pStart: Int32Array; private readonly pItems: Int32Array;
  // fixed derived numbers
  private readonly eps: Float64Array;
  /** Largest grain move per axis (push cap plus noise); the cell list is stale by at most this much. */
  private readonly gMove: number;
  /** Wall/wall contact skips bonds fewer than ceil(2 rw / l0) + 1 hops from the bead, counting a bead's own two bonds
   *  as one hop (so at l0 = 2 rw only those two are skipped, as in Vesicle): bonds with an end fewer than this many
   *  hops away, ceil(2 rw / l0). */
  private readonly hopSkip: number;
  private readonly skip: Int32Array;
  private readonly sc = new Float64Array(2);
  /** Company of each W bead this step: -1 not yet known, 0 no, 1 yes. */
  private readonly company: Int8Array;
  // rng (sfc32): motion noise, events, setup
  private na: number; private nb: number; private nc: number; private nd: number;
  private ea: number; private eb: number; private ec: number; private ed: number;
  private sa: number; private sb: number; private sc_: number; private sd: number;
  readonly events: Events = { inserts: 0, grainsMade: 0, grainDeaths: 0, wallDeaths: 0, wallDeathsRefused: 0, loopsDissolved: 0, rejectedMoves: 0, birthsRefused: 0, lightUnits: 0,
    hairs: 0, struts: 0, tips: 0, fiberDeaths: 0, pinches: 0, bursts: 0, burstBeads: 0, chainsCut: 0 };

  constructor(seed: number, params: Partial<Params> = {}) {
    const p = (this.p = { ...DEFAULTS, ...params });
    p.eps = (params.eps ?? DEFAULTS.eps).slice();
    if (p.eps.length !== 16) throw new Error('eps is a 4 x 4 matrix (16 entries)');
    for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) if (p.eps[i * 4 + j] !== p.eps[j * 4 + i]) throw new Error('eps must be symmetric');
    const pad = Math.max(p.rp, p.rw);
    if (!(p.beadCap < 0.35 * p.rw)) throw new Error('beadCap must be below 0.35 rw (two beads out of contact must not be able to cross in one step)');
    if (!(p.beadCap < pad)) throw new Error('beadCap must be below the hash padding max(rp, rw)');
    // a grain's move (push cap plus noise, per axis) stays inside the hash padding, so every bond it could reach is
    // listed in its own hash cell
    if (!(0.5 * p.rp + p.partNoise < pad)) throw new Error('0.5 rp + partNoise must be below the hash padding max(rp, rw)');
    if (!(p.sigma > 0 && p.l0 > 0 && p.cell > 0)) throw new Error('sigma, l0 and cell must be positive');
    if (!(Number.isInteger(p.maxParticles) && p.maxParticles > 0)) throw new Error('maxParticles is a positive whole number');
    if (!(Number.isInteger(p.burstRun) && p.burstRun > 0)) throw new Error('burstRun is a positive whole number');
    if (!(Number.isFinite(p.thrust) && p.thrust >= 0)) throw new Error('thrust is a force, 0 or more');
    // a floor above 1 would convert more waste than is there
    if (!(Number.isFinite(p.kShade) && p.kShade >= 0 && Number.isFinite(p.shadeN0) && p.shadeN0 > 0 && p.shadeFloor >= 0 && p.shadeFloor <= 1)) throw new Error('kShade >= 0, shadeN0 > 0 and 0 <= shadeFloor <= 1');
    if (!(Number.isInteger(p.mutMask) && p.mutMask >= 0 && p.mutMask <= 255)) throw new Error('mutMask is a whole number 0..255');
    if (!(Number.isFinite(p.kdBend) && p.kdBend >= 0 && p.bendFree >= 0)) throw new Error('kdBend >= 0 (finite) and bendFree >= 0');
    if (p.kdBend > 0) this.events.bendDeaths = 0;
    if (p.neutralGenes == null) p.neutralGenes = null;
    else {
      const g = p.neutralGenes;
      if (g.length !== G || g.some((v) => !(Number.isInteger(v) && v >= 0 && v <= 255))) throw new Error(`neutralGenes is ${G} bytes`);
      p.neutralGenes = g.slice();
    }
    this.ng = p.neutralGenes === null ? null : Uint8Array.from(p.neutralGenes);
    this.gMove = 0.5 * p.rp + p.partNoise;
    this.hopSkip = Math.ceil((2 * p.rw) / p.l0);
    this.skip = new Int32Array(2 * this.hopSkip + 1);
    this.eps = Float64Array.from(p.eps);
    const n = p.maxParticles;
    this.x = new Float64Array(n); this.y = new Float64Array(n);
    this.mat = new Int8Array(n).fill(DEAD);
    this.next = new Int32Array(n).fill(-1); this.prev = new Int32Array(n).fill(-1);
    this.side = new Int32Array(n).fill(-1); this.sideDir = new Int8Array(n);
    this.genes = new Uint8Array(n * G);
    this.born = new Int32Array(n).fill(-1);
    this.fx = new Float64Array(n); this.fy = new Float64Array(n); this.gap = new Float64Array(n);
    this.company = new Int8Array(n);
    this.freeSlots = new Int32Array(n); this.freedNow = new Int32Array(n); this.newborn = new Int32Array(n);
    this.shortcuts = new Int32Array(n);
    this.gw = Math.ceil(p.W / p.cell); this.gh = Math.ceil(p.H / p.cell);
    const nc = this.gw * this.gh;
    this.food = new Int32Array(nc); this.waste = new Int32Array(nc); this.tmp = new Int32Array(nc); this.shadeN = new Int32Array(nc);
    this.litMask = new Uint8Array(nc);
    this.colD = new Float64Array(this.gw); this.rowD = new Float64Array(this.gh);
    this.cols = new Int32Array(this.gw); this.rows = new Int32Array(this.gh);
    this.hStart = new Int32Array(nc + 1);
    this.pcell = 2 * p.sigma;
    this.pgw = Math.max(1, Math.ceil(p.W / this.pcell)); this.pgh = Math.max(1, Math.ceil(p.H / this.pcell));
    this.pStart = new Int32Array(this.pgw * this.pgh + 1); this.pItems = new Int32Array(n);
    this.na = 0x9e3779b9; this.nb = 0x243f6a88; this.nc = 0xb7e15162; this.nd = seed | 0;
    for (let i = 0; i < 16; i++) this.nrand();
    this.ea = 0x6a09e667; this.eb = 0xbb67ae85; this.ec = 0x3c6ef372; this.ed = (seed ^ 0x5bd1e995) | 0;
    for (let i = 0; i < 16; i++) this.erand();
    this.sa = 0x510e527f; this.sb = 0x9b05688c; this.sc_ = 0x1f83d9ab; this.sd = (seed ^ 0x2545f491) | 0;
    for (let i = 0; i < 16; i++) this.srand();
  }

  /** Dials for the same physics at bead spacing l0 * factor (SPEC, "Changing the bead spacing at fixed physics"):
   *  bending modulus per length kb l0^3, stretch modulus ks l0 and wall adhesion per length eps[W][.] / l0 held fixed.
   *  The preferred radius l0 / c0 is held too (c0Max x factor), P chains scale like the wall (kbP like kb, kHinge like
   *  ks, eps[W][P] like the other wall entries, maxChain x 1 / factor so a chain keeps its length).
   *  Everything else (rp, rw, sigma, pOut, kRep, insertion probability per bead, ...) is unchanged. `thrust` is left
   *  unscaled too: it is a push per hair root, and hair starts are per bead, so a finer wall carries more hairs and
   *  more total thrust unless the caller scales `thrust` itself. Self-shading counts particles per food cell (`cell` is unchanged), so a finer wall shades more per area;
   *  kShade and shadeN0 are left as given. kdBend and bendFree are left as given too: turn2 is a turn per bead (about
   *  (l0 * curvature)^2), so at the same curvature a wall at spacing l0 * factor shows about factor^2 times the turn2
   *  per bead and has 1 / factor times the beads; a caller who wants the same wear per length rescales them itself. */
  static rescale(params: Params, factor: number): Params {
    const f3 = factor * factor * factor, eps = params.eps.slice();
    for (const m of [MA, MB, MP]) { eps[MW * 4 + m] *= factor; eps[m * 4 + MW] = eps[MW * 4 + m]; }
    return {
      ...params, wCore: params.wCore * factor, l0: params.l0 * factor, ks: params.ks / factor, kbMin: params.kbMin / f3, kbMax: params.kbMax / f3, eps,
      c0Max: params.c0Max * factor, kbP: params.kbP / f3, kHinge: params.kHinge / factor, maxChain: params.maxChain / factor,
    };
  }

  /** Byte g as read by the rules at bead i: the neutral twin's when set, else the bead's own. */
  private gene(i: number, g: number): number {
    const n = this.ng;
    return n !== null ? n[g] : this.genes[i * G + g];
  }

  /** Motion noise stream. */
  private nrand(): number {
    let a = this.na | 0, b = this.nb | 0, c = this.nc | 0, d = this.nd | 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
    this.na = a; this.nb = b; this.nc = c; this.nd = d;
    return (t >>> 0) / 4294967296;
  }

  /** Event stream: growth, death, mutation, light, diffusion. */
  private erand(): number {
    let a = this.ea | 0, b = this.eb | 0, c = this.ec | 0, d = this.ed | 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
    this.ea = a; this.eb = b; this.ec = c; this.ed = d;
    return (t >>> 0) / 4294967296;
  }

  /** Setup stream: seeding grains and scattering fields. */
  private srand(): number {
    let a = this.sa | 0, b = this.sb | 0, c = this.sc_ | 0, d = this.sd | 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
    this.sa = a; this.sb = b; this.sc_ = c; this.sd = d;
    return (t >>> 0) / 4294967296;
  }

  cellOf(x: number, y: number): number {
    const c = this.p.cell;
    let cx = Math.floor(x / c), cy = Math.floor(y / c);
    if (cx < 0) cx = 0; else if (cx >= this.gw) cx = this.gw - 1;
    if (cy < 0) cy = 0; else if (cy >= this.gh) cy = this.gh - 1;
    return cy * this.gw + cx;
  }

  // ---- slots and seeding ---------------------------------------------------------------------------------

  private alloc(m: number): number {
    let i: number;
    if (this.nFree > 0) i = this.freeSlots[--this.nFree];
    else if (this.hi < this.p.maxParticles) i = this.hi++;
    else return -1;
    this.mat[i] = m; this.born[i] = this.step;
    this.next[i] = this.prev[i] = this.side[i] = -1; this.sideDir[i] = 0;
    this.fx[i] = this.fy[i] = 0;
    if (m === MW) this.nWall++; else if (m === MP) this.nFiber++; else this.nGrain++;
    return i;
  }

  /** Free slot i. A W bead's fiber, or a root's W bead, loses the link (side and sideDir cleared both ways); a P bead
   *  is cut out of its chain (the piece after it becomes rootless). A W bead's loop links are the caller's job. */
  private kill(i: number): void {
    const { next, prev, side, sideDir } = this, m = this.mat[i];
    if (m === MW) this.nWall--; else if (m === MP) this.nFiber--; else this.nGrain--;
    const s = side[i];
    if (s >= 0) { side[s] = -1; sideDir[s] = 0; }
    if (m === MP) {
      if (next[i] >= 0) prev[next[i]] = -1;
      if (prev[i] >= 0) next[prev[i]] = -1;
    }
    this.mat[i] = DEAD; next[i] = prev[i] = side[i] = -1; sideDir[i] = 0;
    this.freedNow[this.nFreedNow++] = i;
  }

  /** A relaxed round wall of `beads` beads (default: rest spacing), counter-clockwise (interior on the left), every
   *  bead with the bytes `genes` (missing bytes 128). Returns its first bead. */
  addLoop(cx: number, cy: number, radius: number, genes: ArrayLike<number>, beads = Math.max(8, Math.round((TAU * radius) / this.p.l0))): number {
    const inset = 2 * this.p.rp, sc = this.sc;
    if (cx - radius < inset || cx + radius > this.p.W - inset || cy - radius < inset || cy + radius > this.p.H - inset) throw new Error('a ring must start inside the dish inset (2 rp from the edge)');
    if (beads > this.nFree + this.p.maxParticles - this.hi) throw new Error('particle capacity');
    let first = -1, last = -1;
    for (let k = 0; k < beads; k++) {
      sinCos((TAU * k) / beads, sc);
      const i = this.alloc(MW);
      this.x[i] = cx + radius * sc[1]; this.y[i] = cy + radius * sc[0];
      for (let g = 0; g < G; g++) this.genes[i * G + g] = genes[g] ?? 128;
      if (last >= 0) { this.next[last] = i; this.prev[i] = last; } else first = i;
      last = i;
    }
    this.next[last] = first; this.prev[first] = last;
    return first;
  }

  /** One grain of material `mat` (A or B). Returns its slot, or -1 when every slot is taken. */
  addGrain(x: number, y: number, mat: number): number {
    if (mat !== MA && mat !== MB) throw new Error('a grain is A or B');
    const i = this.alloc(mat);
    if (i < 0) return -1;
    this.x[i] = x; this.y[i] = y;
    return i;
  }

  /** `count` grains uniformly inside a disc (setup stream). */
  addGrains(cx: number, cy: number, radius: number, count: number, mat: number): void {
    for (let k = 0; k < count;) {
      const dx = (this.srand() * 2 - 1) * radius, dy = (this.srand() * 2 - 1) * radius;
      if (dx * dx + dy * dy > radius * radius) continue;
      this.addGrain(cx + dx, cy + dy, mat); k++;
    }
  }

  scatterFood(total: number): void { for (let k = 0; k < total; k++) this.food[Math.floor(this.srand() * this.food.length)]++; }
  scatterWaste(total: number): void { for (let k = 0; k < total; k++) this.waste[Math.floor(this.srand() * this.waste.length)]++; }

  // ---- one step ------------------------------------------------------------------------------------------

  /** Phases in order. Fiber forces are part of `forces`, P beads move with the grains, fiber starts and tips are part
   *  of `growth`; pinch and rupture come between `moveBeads` and `deaths`. */
  tick(): void {
    this.recycle();
    this.buildHash();
    this.buildCells();
    this.forces();
    this.moveGrains();
    this.moveBeads();
    if (this.p.pinch) this.pinches();
    if (this.p.sBurst > 0) this.rupture();
    this.deaths();
    this.growth();
    this.light();
    if (this.p.dFood > 0) this.diffuse(this.food, this.p.dFood);
    if (this.p.dWaste > 0) this.diffuse(this.waste, this.p.dWaste);
    this.step++;
  }

  private recycle(): void {
    for (let k = 0; k < this.nFreedNow; k++) this.freeSlots[this.nFree++] = this.freedNow[k];
    this.nFreedNow = 0; this.nNewborn = 0;
  }

  private buildHash(): void {
    const { cell } = this.p, gw = this.gw, gh = this.gh, hs = this.hStart, pad = Math.max(this.p.rp, this.p.rw);
    hs.fill(0);
    this.hashStale = false; this.nShortcuts = 0;
    const { x, y, next, mat } = this, hi = this.hi;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < hi; i++) {
        if (mat[i] !== MW) continue;
        const j = next[i];
        let x0 = x[i], x1 = x[j], y0 = y[i], y1 = y[j];
        if (x0 > x1) { const t = x0; x0 = x1; x1 = t; }
        if (y0 > y1) { const t = y0; y0 = y1; y1 = t; }
        let cx0 = Math.floor((x0 - pad) / cell), cx1 = Math.floor((x1 + pad) / cell), cy0 = Math.floor((y0 - pad) / cell), cy1 = Math.floor((y1 + pad) / cell);
        if (cx0 < 0) cx0 = 0; if (cy0 < 0) cy0 = 0; if (cx1 >= gw) cx1 = gw - 1; if (cy1 >= gh) cy1 = gh - 1;
        for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
          const c = cy * gw + cx;
          if (pass === 0) hs[c + 1]++; else this.hItems[hs[c]++] = i;
        }
      }
      if (pass === 0) {
        for (let c = 0; c < gw * gh; c++) hs[c + 1] += hs[c];
        if (hs[gw * gh] > this.hItems.length) this.hItems = new Int32Array(hs[gw * gh] * 2);
      }
    }
    for (let c = gw * gh; c > 0; c--) hs[c] = hs[c - 1];
    hs[0] = 0;
  }

  private pcellOf(x: number, y: number): number {
    let cx = Math.floor(x / this.pcell), cy = Math.floor(y / this.pcell);
    if (cx < 0) cx = 0; else if (cx >= this.pgw) cx = this.pgw - 1;
    if (cy < 0) cy = 0; else if (cy >= this.pgh) cy = this.pgh - 1;
    return cy * this.pgw + cx;
  }

  /** Every live particle into the pair cell list, slot order within a cell. */
  private buildCells(): void {
    const { x, y, mat, pStart, pItems } = this, hi = this.hi, nc = this.pgw * this.pgh;
    pStart.fill(0);
    for (let i = 0; i < hi; i++) if (mat[i] !== DEAD) pStart[this.pcellOf(x[i], y[i]) + 1]++;
    for (let c = 0; c < nc; c++) pStart[c + 1] += pStart[c];
    for (let i = 0; i < hi; i++) if (mat[i] !== DEAD) pItems[pStart[this.pcellOf(x[i], y[i])]++] = i;
    for (let c = nc; c > 0; c--) pStart[c] = pStart[c - 1];
    pStart[0] = 0;
  }

  private forces(): void {
    const hi = this.hi;
    this.fx.fill(0, 0, hi); this.fy.fill(0, 0, hi); this.gap.fill(this.p.rw, 0, hi);
    this.company.fill(-1, 0, hi);
    this.wallContact();
    this.bondForces();
    if (this.nFiber > 0) { this.fiberForces(); if (this.p.thrust > 0) this.thrustForces(); }
    this.pairForces();
  }

  /** Hair thrust: each outward root P bead pushes its W bead with `thrust` along root -> W bead (a tail pushing the
   *  body away from itself). No reaction on the fiber; the W bead's move clamps apply as to any force. */
  private thrustForces(): void {
    const { x, y, side, sideDir, mat, fx, fy } = this, t = this.p.thrust;
    for (let k = 0; k < this.hi; k++) {
      if (mat[k] !== MP || sideDir[k] <= 0) continue;
      const w = side[k];
      if (w < 0) continue;
      const dx = x[w] - x[k], dy = y[w] - y[k], d2 = dx * dx + dy * dy;
      if (d2 === 0) continue;
      const s = t / Math.sqrt(d2);
      fx[w] += s * dx; fy[w] += s * dy;
    }
  }

  /** Bead against the bonds near it: pushed apart below rw, except its own loop's bonds within `hopSkip` hops, which
   *  only enter the move limit `gap`. */
  private wallContact(): void {
    const { x, y, next, prev, mat, fx, fy, gap, hStart, p, skip } = this, items = this.hItems, K = this.hopSkip, rw2 = p.rw * p.rw;
    for (let c = 0; c < this.hi; c++) {
      if (mat[c] !== MW) continue;
      // c and the beads fewer than K hops from it, both ways (a bond with an end among them is skipped)
      let ns = 0;
      skip[ns++] = c;
      for (let k = 1, u = prev[c], v = next[c]; k < K; k++, u = prev[u], v = next[v]) { skip[ns++] = u; skip[ns++] = v; }
      const cx = x[c], cy = y[c], cellI = this.cellOf(cx, cy);
      for (let h = hStart[cellI]; h < hStart[cellI + 1]; h++) {
        const a = items[h];
        if (mat[a] !== MW) continue;
        const b = next[a];
        if (a === c || b === c) continue;
        let near = false;
        for (let s = 1; s < ns; s++) if (skip[s] === a || skip[s] === b) { near = true; break; }
        const ex = x[b] - x[a], ey = y[b] - y[a], rx = cx - x[a], ry = cy - y[a];
        const e2 = ex * ex + ey * ey;
        if (e2 === 0) continue;
        let t = (rx * ex + ry * ey) / e2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = rx - t * ex, dy = ry - t * ey, d2 = dx * dx + dy * dy;
        if (d2 >= rw2) continue;
        // exactly on the bond (Sol review 1, finding 4): no direction to push along, but it is contact, so the three
        // beads hold still rather than pass through each other
        if (d2 === 0) { gap[c] = gap[a] = gap[b] = 0; continue; }
        const d = Math.sqrt(d2);
        if (d < gap[c]) gap[c] = d;
        if (d < gap[a]) gap[a] = d;
        if (d < gap[b]) gap[b] = d;
        // a skipped bond pushes nothing (no stiffness that depends on the spacing) but still limits the move, so a
        // tight hairpin cannot pass a bead through it
        if (near) continue;
        const f = (p.kw * (p.rw / d - 1)) / d;
        fx[c] += f * dx; fy[c] += f * dy;
        fx[a] -= f * dx * (1 - t); fy[a] -= f * dy * (1 - t);
        fx[b] -= f * dx * t; fy[b] -= f * dy * t;
      }
    }
  }

  /** Stretch, ambient pressure, and bend: kb_i (x_prev - 2 x_i + x_next - c0_i l0 n_i) on bead i, half the reaction on each neighbour. */
  private bondForces(): void {
    const { x, y, next, prev, mat, fx, fy, genes, p, ng } = this;
    const { ks, l0, kbMin, c0Max } = p, kbSpan = (p.kbMax - p.kbMin) / 255, hp = 0.5 * p.pOut;
    for (let i = 0; i < this.hi; i++) {
      if (mat[i] !== MW) continue;
      const j = next[i], q = prev[i], dx = x[j] - x[i], dy = y[j] - y[i], len = Math.sqrt(dx * dx + dy * dy);
      if (len > 0) {
        const f = (ks * (len - l0)) / len;
        fx[i] += f * dx; fy[i] += f * dy; fx[j] -= f * dx; fy[j] -= f * dy;
      }
      // ambient pressure pushes the bond toward its interior (the left of i -> j)
      const hx = -hp * dy, hy = hp * dx;
      fx[i] += hx; fy[i] += hy; fx[j] += hx; fy[j] += hy;
      const kb = kbMin + kbSpan * (ng !== null ? ng[G_KB] : genes[i * G + G_KB]);
      let bx = x[q] - 2 * x[i] + x[j], by = y[q] - 2 * y[i] + y[j];
      if (c0Max !== 0) {
        const c0 = (c0Max * ((ng !== null ? ng[G_C0] : genes[i * G + G_C0]) - 128)) / 128, tx = x[j] - x[q], ty = y[j] - y[q], tl = Math.sqrt(tx * tx + ty * ty);
        if (tl > 0) { const s = (c0 * l0) / tl; bx += s * ty; by -= s * tx; } // inward normal (-ty, tx) / tl
      }
      bx *= kb; by *= kb;
      fx[i] += bx; fy[i] += by;
      fx[q] -= 0.5 * bx; fy[q] -= 0.5 * by; fx[j] -= 0.5 * bx; fy[j] -= 0.5 * by;
    }
  }

  /** P chains: stretch ks on each chain link (k -> next) and on a root's side link, bend kbP on interior beads (the
   *  wall's second difference without spontaneous curvature), and the hinge: a root is pulled with kHinge toward the
   *  point l0 along its W bead's outer (hair) or inner (strut) normal, the reaction on the W bead. */
  private fiberForces(): void {
    const { x, y, next, prev, side, sideDir, mat, fx, fy, p } = this, { ks, l0, kbP, kHinge } = p;
    for (let k = 0; k < this.hi; k++) {
      if (mat[k] !== MP) continue;
      const j = next[k], q = prev[k], w = side[k];
      if (j >= 0) {
        const dx = x[j] - x[k], dy = y[j] - y[k], len = Math.sqrt(dx * dx + dy * dy);
        if (len > 0) { const f = (ks * (len - l0)) / len; fx[k] += f * dx; fy[k] += f * dy; fx[j] -= f * dx; fy[j] -= f * dy; }
        if (q >= 0) {
          const bx = kbP * (x[q] - 2 * x[k] + x[j]), by = kbP * (y[q] - 2 * y[k] + y[j]);
          fx[k] += bx; fy[k] += by;
          fx[q] -= 0.5 * bx; fy[q] -= 0.5 * by; fx[j] -= 0.5 * bx; fy[j] -= 0.5 * by;
        }
      }
      if (w >= 0) {
        const dx = x[w] - x[k], dy = y[w] - y[k], len = Math.sqrt(dx * dx + dy * dy);
        if (len > 0) { const f = (ks * (len - l0)) / len; fx[k] += f * dx; fy[k] += f * dy; fx[w] -= f * dx; fy[w] -= f * dy; }
        const tx = x[next[w]] - x[prev[w]], ty = y[next[w]] - y[prev[w]], tl = Math.sqrt(tx * tx + ty * ty);
        if (tl > 0) {
          // outer normal (ty, -tx) / tl for a hair, inner (-ty, tx) / tl for a strut
          const s = (sideDir[k] * l0) / tl, hx = kHinge * (x[w] + s * ty - x[k]), hy = kHinge * (y[w] - s * tx - y[k]);
          fx[k] += hx; fy[k] += hy; fx[w] -= hx; fy[w] -= hy;
        }
      }
    }
  }

  /** Is (px, py) on the inner face of W bead w: left of both its bonds where the wall bulges outward, left of either where it folds inward. */
  private inner(w: number, px: number, py: number): boolean {
    const { x, y, next, prev } = this, q = prev[w], n = next[w];
    const ax = x[w] - x[q], ay = y[w] - y[q], cx = x[n] - x[w], cy = y[n] - y[w];
    const s1 = ax * (py - y[q]) - ay * (px - x[q]), s2 = cx * (py - y[w]) - cy * (px - x[w]);
    return ax * cy - ay * cx >= 0 ? s1 > 0 && s2 > 0 : s1 > 0 || s2 > 0;
  }

  /** Every pair within 2 sigma, once: each cell against itself and four forward neighbours. */
  private pairForces(): void {
    const { pStart, pItems, pgw, pgh } = this;
    for (let cy = 0; cy < pgh; cy++) for (let cx = 0; cx < pgw; cx++) {
      const c = cy * pgw + cx, s0 = pStart[c], s1 = pStart[c + 1];
      if (s0 === s1) continue;
      for (let a = s0; a < s1; a++) {
        const i = pItems[a];
        for (let b = a + 1; b < s1; b++) this.pair(i, pItems[b]);
        if (cx + 1 < pgw) { const d = c + 1; for (let b = pStart[d]; b < pStart[d + 1]; b++) this.pair(i, pItems[b]); }
        if (cy + 1 < pgh) {
          const o = c + pgw;
          if (cx > 0) for (let b = pStart[o - 1]; b < pStart[o]; b++) this.pair(i, pItems[b]);
          for (let b = pStart[o]; b < pStart[o + 1]; b++) this.pair(i, pItems[b]);
          if (cx + 1 < pgw) for (let b = pStart[o + 1]; b < pStart[o + 2]; b++) this.pair(i, pItems[b]);
        }
      }
    }
  }

  /** Soft core below sigma; above it a tent well of height eps peaking at 1.5 sigma. W-W pairs feel nothing; a W
   *  bead's well (either sign) acts only on a grain on its inner face, but on a P bead on both faces (a hair lives
   *  outside); the core acts on both faces. Chain neighbours and a root with its own W bead feel nothing. */
  private pair(i: number, j: number): void {
    const mi = this.mat[i], mj = this.mat[j];
    if (mi === MW && mj === MW) return;
    if ((mi === MP || mj === MP) && (this.next[i] === j || this.prev[i] === j || this.side[i] === j)) return;
    const { x, y } = this, dx = x[j] - x[i], dy = y[j] - y[i], r2 = dx * dx + dy * dy, sig = this.p.sigma;
    if (r2 >= 4 * sig * sig || r2 === 0) return;
    const r = Math.sqrt(r2);
    let f: number; // along i -> j, positive pushes apart
    if (r < sig) f = (mi === MW || mj === MW ? this.p.wCore : 1) * this.p.kRep * (1 - r / sig);
    else {
      const e = this.eps[mi * 4 + mj];
      if (e === 0) return;
      if (mi === MW) { if (mj !== MP && !this.inner(i, x[j], y[j])) return; }
      else if (mj === MW && mi !== MP && !this.inner(j, x[i], y[i])) return;
      const u = (r - sig) / sig;
      f = -e * (u < 0.5 ? 2 * u : 2 - 2 * u);
    }
    const s = (this.p.mob * f) / r, gx = s * dx, gy = s * dy;
    this.fx[j] += gx; this.fy[j] += gy; this.fx[i] -= gx; this.fy[i] -= gy;
  }

  /** Each grain: pushed off every wall bond within rp (the bond's beads take the reaction), plus its pair force,
   *  clamped per axis, plus noise; a move that would end on or cross a wall bond is not made. Afterwards each bond
   *  within rw of the grain's position records that distance in its beads' `gap`, so the bead moves that follow
   *  cannot sweep the bond over the grain. P beads move the same way, with their chain forces in fx; a root ignores
   *  the two bonds of its own W bead (no push, no crossing check, no gap), which is how a hair stands outside and a
   *  strut inside. */
  private moveGrains(): void {
    const { x, y, mat, next, side, fx, fy, gap, hStart, p } = this, items = this.hItems;
    const lo = p.rp, hiX = p.W - p.rp, hiY = p.H - p.rp, r2 = p.rp * p.rp, pc = 0.5 * p.rp, noise = p.partNoise, rw2 = p.rw * p.rw;
    for (let k = 0; k < this.hi; k++) {
      const m = mat[k];
      if (m !== MA && m !== MB && m !== MP) continue;
      const own = side[k]; // -1 except for a root P bead
      const gx0 = x[k], gy0 = y[k], cellI = this.cellOf(gx0, gy0);
      let gx = fx[k], gy = fy[k], nearest = Infinity;
      for (let h = hStart[cellI]; h < hStart[cellI + 1]; h++) {
        const a = items[h];
        if (mat[a] !== MW) continue;
        const b = next[a];
        if (own >= 0 && (a === own || b === own)) continue;
        const ex = x[b] - x[a], ey = y[b] - y[a], rx = gx0 - x[a], ry = gy0 - y[a];
        const e2 = ex * ex + ey * ey;
        if (e2 === 0) continue;
        let t = (rx * ex + ry * ey) / e2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        let dx = rx - t * ex, dy = ry - t * ey;
        const d2 = dx * dx + dy * dy;
        if (d2 < nearest) nearest = d2;
        if (d2 >= r2) continue;
        let f: number;
        if (d2 === 0) {
          // exactly on the bond there is no direction to push along: push toward the bond's interior at the cap
          const el = Math.sqrt(e2);
          dx = -ey / el; dy = ex / el; f = pc;
        } else { const d = Math.sqrt(d2); f = (p.kp * (p.rp / d - 1)) / d; }
        gx += f * dx; gy += f * dy;
        fx[a] -= f * dx * (1 - t); fy[a] -= f * dy * (1 - t);
        fx[b] -= f * dx * t; fy[b] -= f * dy * t;
      }
      if (gx > pc) gx = pc; else if (gx < -pc) gx = -pc;
      if (gy > pc) gy = pc; else if (gy < -pc) gy = -pc;
      let nx = gx0 + gx + (this.nrand() * 2 - 1) * noise, ny = gy0 + gy + (this.nrand() * 2 - 1) * noise;
      if (nx < lo) nx = lo; else if (nx > hiX) nx = hiX;
      if (ny < lo) ny = lo; else if (ny > hiY) ny = hiY;
      // only a bond no farther away than the move is long can be reached, and all of those are in this cell's list
      if ((nx - gx0) * (nx - gx0) + (ny - gy0) * (ny - gy0) >= nearest && this.segHit(gx0, gy0, nx, ny, own, -1)) { this.events.rejectedMoves++; nx = gx0; ny = gy0; }
      else { x[k] = nx; y[k] = ny; }
      const cellN = this.cellOf(nx, ny);
      for (let h = hStart[cellN]; h < hStart[cellN + 1]; h++) {
        const a = items[h];
        if (mat[a] !== MW) continue;
        const b = next[a];
        if (own >= 0 && (a === own || b === own)) continue;
        const ex = x[b] - x[a], ey = y[b] - y[a], rx = nx - x[a], ry = ny - y[a];
        const e2 = ex * ex + ey * ey;
        if (e2 === 0) continue;
        let t = (rx * ex + ry * ey) / e2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = rx - t * ex, dy = ry - t * ey, d2 = dx * dx + dy * dy;
        if (d2 >= rw2) continue;
        const d = Math.sqrt(d2);
        if (d < gap[a]) gap[a] = d;
        if (d < gap[b]) gap[b] = d;
      }
    }
  }

  private moveBeads(): void {
    const { x, y, mat, fx, fy, gap, p } = this, lo = 2 * p.rp, hiX = p.W - lo, hiY = p.H - lo, noise = p.beadNoise;
    for (let i = 0; i < this.hi; i++) {
      if (mat[i] !== MW) continue;
      // A bead in contact moves at most 0.17 of its smallest gap per axis (under a quarter in length), so neither a
      // wall in contact nor a grain near a bond can be passed in one step; out of contact it moves at most beadCap.
      const near = 0.17 * gap[i], cap = near < p.beadCap ? near : p.beadCap;
      let dx = fx[i] + (this.nrand() * 2 - 1) * noise, dy = fy[i] + (this.nrand() * 2 - 1) * noise;
      if (dx > cap) dx = cap; else if (dx < -cap) dx = -cap;
      if (dy > cap) dy = cap; else if (dy < -cap) dy = -cap;
      let nx = x[i] + dx, ny = y[i] + dy;
      if (nx < lo) nx = lo; else if (nx > hiX) nx = hiX;
      if (ny < lo) ny = lo; else if (ny > hiY) ny = hiY;
      x[i] = nx; y[i] = ny;
    }
  }

  // ---- crossing checks (Vesicle's segHit / chainHit) -------------------------------------------------------

  private wouldCross(u: number, v: number, lazy = false): boolean {
    return this.segHit(this.x[u], this.y[u], this.x[v], this.y[v], u, v, lazy);
  }

  /** Does the segment (x0, y0) -> (x1, y1) reach a wall bond (start strictly on one side, end on the line or past
   *  it, within the bond's span)? Bonds with an end at u or v are left out. See Vesicle's `segHit` for why the hash
   *  cells of the segment's box suffice, for the walk through beads born since the hash, and for `lazy`. */
  private segHit(x0: number, y0: number, x1: number, y1: number, u: number, v: number, lazy = false): boolean {
    const stale = this.hashStale && lazy;
    if (this.hashStale && !lazy) this.buildHash();
    const { gw, gh, hStart } = this, items = this.hItems, cell = this.p.cell;
    let cx0 = Math.floor((x0 < x1 ? x0 : x1) / cell), cx1 = Math.floor((x0 < x1 ? x1 : x0) / cell);
    let cy0 = Math.floor((y0 < y1 ? y0 : y1) / cell), cy1 = Math.floor((y0 < y1 ? y1 : y0) / cell);
    if (cx0 < 0) cx0 = 0; if (cy0 < 0) cy0 = 0; if (cx1 >= gw) cx1 = gw - 1; if (cy1 >= gh) cy1 = gh - 1;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const c = cy * gw + cx;
      for (let h = hStart[c]; h < hStart[c + 1]; h++) if (this.chainHit(items[h], x0, y0, x1, y1, u, v)) return true;
    }
    if (stale) for (let k = 0; k < this.nShortcuts; k++) if (this.chainHit(this.shortcuts[k], x0, y0, x1, y1, u, v)) return true;
    return false;
  }

  private chainHit(a: number, x0: number, y0: number, x1: number, y1: number, u: number, v: number): boolean {
    const { x, y, next, mat, born, step } = this, dx = x1 - x0, dy = y1 - y0;
    if (mat[a] !== MW) return false;
    const first = a;
    for (;;) {
      const b = next[a];
      if (a !== u && a !== v && b !== u && b !== v) {
        const ex = x[b] - x[a], ey = y[b] - y[a];
        const s0 = ex * (y0 - y[a]) - ey * (x0 - x[a]), s1 = ex * (y1 - y[a]) - ey * (x1 - x[a]);
        if ((s0 > 0 && s1 <= 0) || (s0 < 0 && s1 >= 0)) {
          const o3 = dx * (y[a] - y0) - dy * (x[a] - x0), o4 = dx * (y[b] - y0) - dy * (x[b] - x0);
          if ((o3 <= 0 && o4 >= 0) || (o3 >= 0 && o4 <= 0)) return true;
        } else if (s0 === 0 && s1 <= 0) {
          const along = (x0 - x[a]) * ex + (y0 - y[a]) * ey;
          if (along >= 0 && along <= ex * ex + ey * ey) return true;
        }
      }
      if (born[b] !== step || b === first) return false;
      a = b;
    }
  }

  // ---- neighbourhood queries on the pair cell list (positions are current; membership is from this step's start,
  //      so boxes are padded by the largest grain move, and grains made this step are searched separately) -------

  /** Grains within r of (px, py): of material A only (`onlyA`), on the inner face of bead w (w >= 0); stops at `enough`. */
  private countGrains(px: number, py: number, r: number, onlyA: boolean, w: number, enough: number): number {
    const { x, y, mat, pStart, pItems, pgw, pgh, newborn } = this, reach = r + this.gMove, r2 = r * r;
    let n = 0;
    let cx0 = Math.floor((px - reach) / this.pcell), cx1 = Math.floor((px + reach) / this.pcell);
    let cy0 = Math.floor((py - reach) / this.pcell), cy1 = Math.floor((py + reach) / this.pcell);
    if (cx0 < 0) cx0 = 0; if (cy0 < 0) cy0 = 0; if (cx1 >= pgw) cx1 = pgw - 1; if (cy1 >= pgh) cy1 = pgh - 1;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const c = cy * pgw + cx;
      for (let h = pStart[c]; h < pStart[c + 1]; h++) {
        const k = pItems[h], m = mat[k];
        if (onlyA ? m !== MA : m !== MA && m !== MB) continue;
        const dx = x[k] - px, dy = y[k] - py;
        if (dx * dx + dy * dy >= r2 || (w >= 0 && !this.inner(w, x[k], y[k]))) continue;
        if (++n >= enough) return n;
      }
    }
    for (let q = 0; q < this.nNewborn; q++) {
      const k = newborn[q], m = mat[k];
      if (onlyA ? m !== MA : m !== MA && m !== MB) continue;
      const dx = x[k] - px, dy = y[k] - py;
      if (dx * dx + dy * dy >= r2 || (w >= 0 && !this.inner(w, x[k], y[k]))) continue;
      if (++n >= enough) return n;
    }
    return n;
  }

  /** Is any grain or P bead in the closed triangle (a, b, c)? Used before a wall bead leaves, before a split and
   *  before a pinch (nothing may change sides). */
  private grainInTriangle(a: number, b: number, c: number): boolean {
    return this.grainInTriangleXY(this.x[a], this.y[a], this.x[b], this.y[b], this.x[c], this.y[c]);
  }

  private grainInTriangleXY(ax: number, ay: number, bx: number, by: number, cx_: number, cy_: number): boolean {
    const { x, y, mat, pStart, pItems, pgw, pgh, newborn } = this, pad = this.gMove;
    const minX = Math.min(ax, bx, cx_) - pad, maxX = Math.max(ax, bx, cx_) + pad, minY = Math.min(ay, by, cy_) - pad, maxY = Math.max(ay, by, cy_) + pad;
    let cx0 = Math.floor(minX / this.pcell), cx1 = Math.floor(maxX / this.pcell), cy0 = Math.floor(minY / this.pcell), cy1 = Math.floor(maxY / this.pcell);
    if (cx0 < 0) cx0 = 0; if (cy0 < 0) cy0 = 0; if (cx1 >= pgw) cx1 = pgw - 1; if (cy1 >= pgh) cy1 = pgh - 1;
    const hit = (k: number): boolean => {
      const m = mat[k];
      if (m !== MA && m !== MB && m !== MP) return false;
      const px = x[k], py = y[k];
      const d1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      const d2 = (cx_ - bx) * (py - by) - (cy_ - by) * (px - bx);
      const d3 = (ax - cx_) * (py - cy_) - (ay - cy_) * (px - cx_);
      return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
    };
    for (let gy = cy0; gy <= cy1; gy++) for (let gx = cx0; gx <= cx1; gx++) {
      const cc = gy * pgw + gx;
      for (let h = pStart[cc]; h < pStart[cc + 1]; h++) if (hit(pItems[h])) return true;
    }
    for (let q = 0; q < this.nNewborn; q++) if (hit(newborn[q])) return true;
    return false;
  }

  /** No live particle of any material within r of (px, py), counting this step's births. */
  private roomAt(px: number, py: number, r: number): boolean {
    const { x, y, mat, pStart, pItems, pgw, pgh, newborn } = this, reach = r + this.gMove, r2 = r * r;
    let cx0 = Math.floor((px - reach) / this.pcell), cx1 = Math.floor((px + reach) / this.pcell);
    let cy0 = Math.floor((py - reach) / this.pcell), cy1 = Math.floor((py + reach) / this.pcell);
    if (cx0 < 0) cx0 = 0; if (cy0 < 0) cy0 = 0; if (cx1 >= pgw) cx1 = pgw - 1; if (cy1 >= pgh) cy1 = pgh - 1;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const c = cy * pgw + cx;
      for (let h = pStart[c]; h < pStart[c + 1]; h++) {
        const k = pItems[h];
        if (mat[k] === DEAD) continue;
        const dx = x[k] - px, dy = y[k] - py;
        if (dx * dx + dy * dy < r2) return false;
      }
    }
    for (let q = 0; q < this.nNewborn; q++) {
      const k = newborn[q], dx = x[k] - px, dy = y[k] - py;
      if (mat[k] !== DEAD && dx * dx + dy * dy < r2) return false;
    }
    return true;
  }

  /** Company of W bead i this step (cached): at least needA A grains within rCat on its inner face. */
  private hasCompany(i: number): boolean {
    const need = this.p.needA;
    if (need <= 0) return true;
    let c = this.company[i];
    if (c < 0) { c = this.countGrains(this.x[i], this.y[i], this.p.rCat, true, i, need) >= need ? 1 : 0; this.company[i] = c; }
    return c === 1;
  }

  // ---- events --------------------------------------------------------------------------------------------

  /** Grains, then P beads, then W beads, each in slot order with one draw. */
  private deaths(): void {
    const { mat, x, y, waste, p } = this, hi = this.hi;
    if (p.kdGrain > 0) for (let k = 0; k < hi; k++) {
      const m = mat[k];
      if ((m !== MA && m !== MB) || !(this.erand() < p.kdGrain)) continue;
      waste[this.cellOf(x[k], y[k])]++; this.kill(k); this.events.grainDeaths++;
    }
    if ((p.kdFiber > 0 || p.kdLoose > 0) && this.nFiber > 0) for (let k = 0; k < hi; k++) {
      if (mat[k] !== MP) continue;
      let rate = p.kdFiber;
      if (p.kdLoose > 0) { // a piece cut off from its root decays at its own rate
        let r = k, hops = 0;
        while (this.prev[r] >= 0 && hops++ < 4096) r = this.prev[r];
        if (this.side[r] < 0) rate = p.kdLoose;
      }
      if (!(this.erand() < rate)) continue;
      waste[this.cellOf(x[k], y[k])]++; this.kill(k); this.events.fiberDeaths++;
    }
    if (p.kdBend > 0) this.wearDeaths();
    else if (p.kdWall > 0) for (let i = 0; i < hi; i++) {
      if (mat[i] !== MW || !(this.erand() < p.kdWall)) continue;
      this.wallDeath(i);
    }
  }

  /** The wall-death loop with wear at sharp bends (kdBend > 0): the same one draw per W bead in slot order, tested
   *  against kdWall plus the bead's wear, its turn read from the neighbours it has at that moment (earlier deaths this
   *  step have already joined theirs). */
  private wearDeaths(): void {
    const { mat, x, y, prev, next, p, events } = this, hi = this.hi, { kdWall, kdBend, bendFree } = p;
    for (let i = 0; i < hi; i++) {
      if (mat[i] !== MW) continue;
      const r = this.erand();
      let rate = kdWall;
      const q = prev[i], j = next[i];
      const ax = x[i] - x[q], ay = y[i] - y[q], bx = x[j] - x[i], by = y[j] - y[i];
      const l1 = Math.sqrt(ax * ax + ay * ay), l2 = Math.sqrt(bx * bx + by * by);
      if (l1 > 0 && l2 > 0) {
        const dx = bx / l2 - ax / l1, dy = by / l2 - ay / l1, turn2 = dx * dx + dy * dy;
        if (turn2 > bendFree) { rate += kdBend * (turn2 - bendFree); if (rate > 1) rate = 1; }
      }
      if (!(r < rate)) continue;
      const before = events.wallDeaths;
      this.wallDeath(i);
      if (!(r < kdWall)) events.bendDeaths = (events.bendDeaths ?? 0) + (events.wallDeaths - before); // a dial turned on mid-run has no counter yet
    }
  }

  /** W bead i dies: its neighbours are joined, unless a grain or P bead sits in the corner it cuts off or the shortcut
   *  would cross a bond (refused); a loop that would fall below minBeads dissolves to waste instead. Its fiber, if
   *  any, loses its root (in `kill`). */
  private wallDeath(i: number): void {
    const { x, y, next, prev, waste, p } = this;
    let size = 1;
    for (let m = next[i]; m !== i && size <= p.minBeads; m = next[m]) size++;
    if (size - 1 < p.minBeads) {
      for (let m = i; ;) { const nx = next[m]; waste[this.cellOf(x[m], y[m])]++; this.kill(m); if (nx === i) break; m = nx; }
      this.hashStale = true; this.events.loopsDissolved++; this.events.wallDeaths += size;
      return;
    }
    const q = prev[i], j = next[i];
    if (this.grainInTriangle(q, i, j) || this.wouldCross(q, j, true)) { this.events.wallDeathsRefused++; return; }
    next[q] = j; prev[j] = q;
    this.hashStale = true; this.shortcuts[this.nShortcuts++] = q;
    waste[this.cellOf(x[i], y[i])]++; this.kill(i); this.events.wallDeaths++;
  }

  /** Vesicle's neck rule, as a scan after the beads have moved (the hash is rebuilt first, so contact is exact): each
   *  W bead c, in slot order, against the bonds a -> b within rw of it, where c is on the bond's interior side and c's
   *  own inward normal points at the bond (cosine above `facing`). At most one pinch per bead c per step; the hash is
   *  rebuilt after each one. */
  private pinches(): void {
    const { x, y, next, prev, mat, p } = this, rw2 = p.rw * p.rw;
    this.buildHash();
    for (let c = 0; c < this.hi; c++) {
      if (mat[c] !== MW) continue;
      const cx = x[c], cy = y[c], cellI = this.cellOf(cx, cy), items = this.hItems, hs = this.hStart;
      for (let h = hs[cellI]; h < hs[cellI + 1]; h++) {
        const a = items[h];
        if (mat[a] !== MW || a === c) continue;
        const b = next[a];
        if (b === c) continue;
        const ex = x[b] - x[a], ey = y[b] - y[a], rx = cx - x[a], ry = cy - y[a], e2 = ex * ex + ey * ey;
        if (e2 === 0 || !(ex * ry - ey * rx > 0)) continue;
        let t = (rx * ex + ry * ey) / e2;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const dx = rx - t * ex, dy = ry - t * ey, d2 = dx * dx + dy * dy;
        if (d2 >= rw2 || d2 === 0) continue;
        const d = Math.sqrt(d2), tx = x[next[c]] - x[prev[c]], ty = y[next[c]] - y[prev[c]], tl = Math.sqrt(tx * tx + ty * ty);
        if (tl > 0 && ty * dx - tx * dy > p.facing * tl * d && this.tryPinch(c, a)) { this.buildHash(); break; }
      }
    }
  }

  /** Reconnect ... pc -> c ... a -> b ... into the loops c ... a and b ... pc, both still interior-left, only if c and
   *  a are on one loop, both daughters have minBeads beads and minArea area, neither new bond touches a wall bond or
   *  the other, and no grain or P bead lies in the neck quadrilateral pc, c, a, b that changes sides (all four
   *  triangles on its corners are searched, so a non-convex neck is covered; a fiber root standing in the neck blocks
   *  the pinch too). Afterwards every P link that crosses a new bond is cut. */
  private tryPinch(c: number, a: number): boolean {
    const { x, y, next, prev, p } = this, b = next[a], pc = prev[c];
    let n1 = 1, i = c, area1 = 0;
    while (i !== a) {
      const j = next[i];
      area1 += x[i] * y[j] - x[j] * y[i];
      i = j; n1++;
      if (i === c) return false;
    }
    if (n1 < p.minBeads) return false;
    area1 += x[a] * y[c] - x[c] * y[a];
    let n2 = 1, area2 = 0;
    i = b;
    while (i !== pc) {
      const j = next[i];
      area2 += x[i] * y[j] - x[j] * y[i];
      i = j; n2++;
      if (i === b) return false;
    }
    area2 += x[pc] * y[b] - x[b] * y[pc];
    if (n2 < p.minBeads || area1 < 2 * p.minArea || area2 < 2 * p.minArea) return false;
    if (this.wouldCross(a, c) || this.wouldCross(pc, b)) return false;
    // the two new bonds must not cross each other either (neither exists yet, so the checks above cannot see that)
    const acx = x[c] - x[a], acy = y[c] - y[a], pbx = x[b] - x[pc], pby = y[b] - y[pc];
    const s1 = acx * (y[pc] - y[a]) - acy * (x[pc] - x[a]), s2 = acx * (y[b] - y[a]) - acy * (x[b] - x[a]);
    const s3 = pbx * (y[a] - y[pc]) - pby * (x[a] - x[pc]), s4 = pbx * (y[c] - y[pc]) - pby * (x[c] - x[pc]);
    if (((s1 <= 0 && s2 >= 0) || (s1 >= 0 && s2 <= 0)) && ((s3 <= 0 && s4 >= 0) || (s3 >= 0 && s4 <= 0))) return false;
    if (this.grainInTriangle(pc, c, a) || this.grainInTriangle(pc, a, b) || this.grainInTriangle(c, a, b) || this.grainInTriangle(pc, c, b)) return false;
    next[a] = c; prev[c] = a; next[pc] = b; prev[b] = pc;
    this.events.pinches++;
    if (this.nFiber > 0) this.cutAcross(a, c, pc, b);
    return true;
  }

  /** Cut every P link (chain link k -> next, or a root's side link) that touches the wall bond u -> v or s -> t and
   *  shares no bead with it. A cut chain link leaves the far piece rootless; a cut side link unroots the chain. */
  private cutAcross(u: number, v: number, s: number, t: number): void {
    const { mat, next, prev, side, sideDir } = this;
    for (let k = 0; k < this.hi; k++) {
      if (mat[k] !== MP) continue;
      const j = next[k];
      if (j >= 0 && (this.touches(k, j, u, v) || this.touches(k, j, s, t))) { next[k] = -1; prev[j] = -1; this.events.chainsCut++; }
      const w = side[k];
      if (w >= 0 && ((w !== u && w !== v && this.touches(k, w, u, v)) || (w !== s && w !== t && this.touches(k, w, s, t)))) {
        side[k] = side[w] = -1; sideDir[k] = 0; this.events.chainsCut++;
      }
    }
  }

  /** Do segments p0 -> p1 and q0 -> q1 meet (touching counts)? Shared beads are the caller's job. */
  private touches(p0: number, p1: number, q0: number, q1: number): boolean {
    const { x, y } = this;
    const ex = x[q1] - x[q0], ey = y[q1] - y[q0], fx = x[p1] - x[p0], fy = y[p1] - y[p0];
    const s0 = ex * (y[p0] - y[q0]) - ey * (x[p0] - x[q0]), s1 = ex * (y[p1] - y[q0]) - ey * (x[p1] - x[q0]);
    const o0 = fx * (y[q0] - y[p0]) - fy * (x[q0] - x[p0]), o1 = fx * (y[q1] - y[p0]) - fy * (x[q1] - x[p0]);
    return ((s0 <= 0 && s1 >= 0) || (s0 >= 0 && s1 <= 0)) && ((o0 <= 0 && o1 >= 0) || (o0 >= 0 && o1 <= 0));
  }

  /** A loop with burstRun bonds in a row (the whole loop if it is shorter) longer than (1 + sBurst) l0 ruptures:
   *  every bead becomes one waste in its cell, and their fibers lose their roots. Checked after the moves. */
  private rupture(): void {
    const { x, y, next, mat, waste, p } = this, lim = p.l0 * (1 + p.sBurst), lim2 = lim * lim;
    for (let i = 0; i < this.hi; i++) {
      if (mat[i] !== MW) continue;
      let m = i, k = 0;
      for (; k < p.burstRun; k++) {
        const j = next[m], dx = x[j] - x[m], dy = y[j] - y[m];
        if (!(dx * dx + dy * dy > lim2)) break;
        m = j;
        if (m === i) { k = p.burstRun; break; }
      }
      if (k < p.burstRun) continue;
      let n = 0;
      for (m = i; ;) { const nx = next[m]; waste[this.cellOf(x[m], y[m])]++; this.kill(m); n++; if (nx === i) break; m = nx; }
      this.hashStale = true; this.events.bursts++; this.events.burstBeads += n;
    }
  }

  /** Each W bead with company and food in its cell, in slot order: maybe insert a bead into its forward bond, maybe
   *  make a grain one sigma inside, maybe (no fiber yet) start a hair, else maybe a strut. Then each rooted chain's
   *  free tip with food in its cell, in slot order: maybe extend. The draw comes first; company, food, room and
   *  placement are checked after it. */
  private growth(): void {
    const { mat, born, side, food, p } = this, hi = this.hi;
    const kW = p.kWall / 255, kG = p.kGrain / 255, kH = p.kHair / 255, kS = p.kStrut / 255, starts = kH > 0 || kS > 0;
    if (kW <= 0 && kG <= 0 && !starts && !(p.kTip > 0 && this.nFiber > 0)) return;
    for (let i = 0; i < hi; i++) {
      if (mat[i] !== MW || born[i] === this.step) continue;
      const c = this.cellOf(this.x[i], this.y[i]);
      if (food[c] <= 0) continue;
      const gWall = this.gene(i, G_WALL), gGrain = this.gene(i, G_GRAIN);
      if (gWall > 0 && kW > 0 && this.erand() < kW * gWall && this.hasCompany(i)) this.insert(i, c);
      if (gGrain > 0 && kG > 0 && this.erand() < kG * gGrain && food[c] > 0 && this.hasCompany(i)) this.makeGrain(i, c);
      if (starts && side[i] < 0 && food[c] > 0) {
        const gH = this.gene(i, G_HAIR), gS = this.gene(i, G_STRUT);
        if (gH > 0 && kH > 0 && this.erand() < kH * gH) { if (this.hasCompany(i)) this.startFiber(i, c, 1); }
        else if (gS > 0 && kS > 0 && this.erand() < kS * gS && this.hasCompany(i)) this.startFiber(i, c, -1);
      }
    }
    if (p.kTip > 0 && this.nFiber > 0) {
      const { next, prev } = this, cap = p.maxChain;
      for (let k = 0; k < hi; k++) {
        if (mat[k] !== MP || next[k] >= 0 || born[k] === this.step) continue;
        const c = this.cellOf(this.x[k], this.y[k]);
        if (food[c] <= 0) continue;
        // walk to the head: only a rooted chain shorter than maxChain grows
        let h = k, n = 1;
        while (prev[h] >= 0 && n < cap) { h = prev[h]; n++; }
        if (n >= cap || side[h] < 0) continue;
        if (this.erand() < p.kTip) this.extendTip(k, c);
      }
    }
  }

  /** A new W bead at the midpoint of bond i -> next, its bytes copied as one block from i or next (even odds), each
   *  shifted on copy. Refused (before any draw or food) if the rounded midpoint would put a grain or P bead on the
   *  other side or make a new bond touch another (Sol review 1, finding 4), or if a fiber root at i or next stands on
   *  the wrong side of the bond (it is exempt from its own W bead's bonds only, and the split hands half the bond to
   *  the other bead). */
  private insert(i: number, c: number): void {
    const { x, y, next, prev, side, sideDir, genes, p } = this, j = next[i];
    const dx = x[j] - x[i], dy = y[j] - y[i], ms = p.minSplit * p.l0;
    if (dx * dx + dy * dy < ms * ms) return;
    const mx = 0.5 * (x[i] + x[j]), my = 0.5 * (y[i] + y[j]);
    for (let e = 0; e < 2; e++) {
      const r = side[e === 0 ? i : j];
      if (r < 0) continue;
      const s = dx * (y[r] - y[i]) - dy * (x[r] - x[i]); // > 0: on the interior (left) side of i -> j
      if (sideDir[r] > 0 ? s >= 0 : s <= 0) return;
    }
    if (this.grainInTriangleXY(x[i], y[i], mx, my, x[j], y[j]) || this.segHit(x[i], y[i], mx, my, i, -1) || this.segHit(mx, my, x[j], y[j], j, -1)) return;
    const m = this.alloc(MW);
    if (m < 0) { this.events.birthsRefused++; return; }
    x[m] = mx; y[m] = my;
    next[i] = m; prev[m] = i; next[m] = j; prev[j] = m;
    const src = (this.erand() < 0.5 ? j : i) * G, dst = m * G;
    for (let g = 0; g < G; g++) genes[dst + g] = this.copyByte(genes[src + g], g);
    this.newborn[this.nNewborn++] = m;
    this.food[c]--; this.events.inserts++;
  }

  /** A root P bead one l0 along W bead i's outer (dir +1, hair) or inner (dir -1, strut) normal, if the spot is on
   *  that face, the link from i crosses no wall bond, and nothing lies within sigma / 2 of the spot. It copies i's
   *  bytes as they are (P beads carry them; nothing reads them). */
  private startFiber(i: number, c: number, dir: number): void {
    const { x, y, next, prev, side, sideDir, genes, p } = this, q = prev[i], j = next[i];
    const tx = x[j] - x[q], ty = y[j] - y[q], tl = Math.sqrt(tx * tx + ty * ty);
    if (tl === 0) return;
    const s = (dir * p.l0) / tl, sx = x[i] + s * ty, sy = y[i] - s * tx;
    if (sx < p.rp || sx > p.W - p.rp || sy < p.rp || sy > p.H - p.rp) return;
    if (this.inner(i, sx, sy) !== dir < 0 || this.segHit(x[i], y[i], sx, sy, i, -1) || !this.roomAt(sx, sy, 0.5 * p.sigma)) return;
    const k = this.alloc(MP);
    if (k < 0) { this.events.birthsRefused++; return; }
    x[k] = sx; y[k] = sy;
    genes.copyWithin(k * G, i * G, i * G + G);
    side[k] = i; side[i] = k; sideDir[k] = dir;
    this.newborn[this.nNewborn++] = k;
    this.food[c]--;
    if (dir > 0) this.events.hairs++; else this.events.struts++;
  }

  /** Tip k of a rooted chain grows one bead l0 beyond itself along its tangent (a lone root: along root minus its W
   *  bead), if a lone root still stands on its own face, the new link crosses no wall bond, and nothing lies within
   *  sigma / 2 of the spot. The new bead copies k's bytes. */
  private extendTip(k: number, c: number): void {
    const { x, y, next, prev, side, sideDir, genes, p } = this, q = prev[k], w = side[k];
    const from = q >= 0 ? q : w;
    if (from < 0) return;
    if (q < 0 && this.inner(w, x[k], y[k]) !== sideDir[k] < 0) return;
    const tx = x[k] - x[from], ty = y[k] - y[from], tl = Math.sqrt(tx * tx + ty * ty);
    if (tl === 0) return;
    const sx = x[k] + (p.l0 * tx) / tl, sy = y[k] + (p.l0 * ty) / tl;
    if (sx < p.rp || sx > p.W - p.rp || sy < p.rp || sy > p.H - p.rp) return;
    if (this.segHit(x[k], y[k], sx, sy, -1, -1) || !this.roomAt(sx, sy, 0.5 * p.sigma)) return;
    const m = this.alloc(MP);
    if (m < 0) { this.events.birthsRefused++; return; }
    x[m] = sx; y[m] = sy;
    genes.copyWithin(m * G, k * G, k * G + G);
    next[k] = m; prev[m] = k;
    this.newborn[this.nNewborn++] = m;
    this.food[c]--; this.events.tips++;
  }

  /** A grain one sigma inside the wall at bead i (along the inward normal), if the spot is on the inner face, the
   *  path from the bead crosses no bond, and fewer than crowdCap grains are within rCrowd. B with odds gene[G_BSHARE] / 255. */
  private makeGrain(i: number, c: number): void {
    const { x, y, next, prev, p } = this, q = prev[i], j = next[i];
    const tx = x[j] - x[q], ty = y[j] - y[q], tl = Math.sqrt(tx * tx + ty * ty);
    if (tl === 0) return;
    const sx = x[i] - (p.sigma * ty) / tl, sy = y[i] + (p.sigma * tx) / tl;
    if (sx < p.rp || sx > p.W - p.rp || sy < p.rp || sy > p.H - p.rp) return;
    if (!this.inner(i, sx, sy) || this.segHit(x[i], y[i], sx, sy, i, -1)) return;
    if (this.countGrains(sx, sy, p.rCrowd, false, -1, p.crowdCap) >= p.crowdCap) return;
    const share = this.gene(i, G_BSHARE);
    const m = share > 0 && this.erand() * 255 < share ? MB : MA;
    const k = this.alloc(m);
    if (k < 0) { this.events.birthsRefused++; return; }
    x[k] = sx; y[k] = sy;
    this.newborn[this.nNewborn++] = k;
    this.food[c]--; this.events.grainsMade++;
  }

  /** Byte v (index g) copied, shifted with probability mut. A byte masked out by `mutMask` still takes all three draws
   *  and only drops the shift, so a masked run keeps the event stream of the unmasked one and differs from it only in
   *  the masked bytes' values (and in whatever those values then change). */
  private copyByte(v: number, g: number): number {
    const p = this.p;
    if (p.mut <= 0 || this.erand() >= p.mut) return v;
    const d = 1 + Math.floor(this.erand() * p.mutStep), w = this.erand() < 0.5 ? v - d : v + d;
    if (((p.mutMask >> g) & 1) === 0) return v;
    return w < 0 ? 0 : w > 255 ? 255 : w;
  }

  // ---- light and diffusion (Vesicle's integer rules) -------------------------------------------------------

  private light(): void {
    const p = this.p;
    if (p.kLight <= 0) return;
    const { waste, food } = this;
    let rate = Math.min(1, p.kLight), patchy = false; // a rate above 1 would convert more waste than is there
    if (p.lightPatches > 0) {
      const n = this.lightMask();
      if (n === 0) return;
      rate = Math.min(1, (p.kLight * this.gw * this.gh) / n); patchy = true;
    }
    const mask = this.litMask;
    if (p.kShade > 0) { this.shadeLight(rate, patchy); return; }
    for (let c = 0; c < waste.length; c++) {
      const v = waste[c];
      if (v <= 0 || (patchy && !mask[c])) continue;
      const xr = v * rate, m0 = Math.floor(xr), m = m0 + (this.erand() < xr - m0 ? 1 : 0);
      waste[c] -= m; food[c] += m; this.events.lightUnits += m;
    }
  }

  /** `light` with self-shading: one pass counts live particles per food cell, then each cell converts at rate x
   *  max(shadeFloor, 1 / (1 + kShade n / shadeN0)), rounded by one draw as above (the factor is at most 1, so no
   *  cell converts more than it holds). */
  private shadeLight(rate: number, patchy: boolean): void {
    const { waste, food, mat, x, y, p } = this, n = this.shadeN, mask = this.litMask, { kShade, shadeN0, shadeFloor } = p;
    n.fill(0);
    for (let i = 0; i < this.hi; i++) if (mat[i] !== DEAD) n[this.cellOf(x[i], y[i])]++;
    for (let c = 0; c < waste.length; c++) {
      const v = waste[c];
      if (v <= 0 || (patchy && !mask[c])) continue;
      let f = 1 / (1 + (kShade * n[c]) / shadeN0);
      if (f < shadeFloor) f = shadeFloor;
      const xr = v * rate * f, m0 = Math.floor(xr), m = m0 + (this.erand() < xr - m0 ? 1 : 0);
      waste[c] -= m; food[c] += m; this.events.lightUnits += m;
    }
  }

  /** Centre of light patch k at `step` into `out` [x, y]: start spread by the golden angle, straight drift, wrapped. */
  patchCentre(k: number, out: Float64Array, step = this.step): void {
    const { W, H, patchSpeed } = this.p, sc = this.sc;
    sinCos(2.399963229728653 * k + 0.7, sc);
    const px = W * ((0.5 + 0.6180339887498949 * k) % 1) + sc[1] * patchSpeed * step, py = H * ((0.5 + 0.7548776662466927 * k) % 1) + sc[0] * patchSpeed * step;
    out[0] = px - W * Math.floor(px / W); out[1] = py - H * Math.floor(py / H);
  }

  private readonly pc2 = new Float64Array(2);

  /** Fill `litMask` for the current step; returns the number of lit cells (Vesicle's `lightMask`). */
  lightMask(): number {
    const { p, gw, gh, litMask, colD, rowD, cols, rows } = this, { W, H, patchR } = p, r2 = patchR * patchR, pc = this.pc2;
    litMask.fill(0);
    let n = 0;
    for (let k = 0; k < p.lightPatches; k++) {
      this.patchCentre(k, pc);
      const px = pc[0], py = pc[1];
      let nc = 0, nr = 0;
      for (let x = 0; x < gw; x++) { let dx = Math.abs((x + 0.5) * p.cell - px); if (dx > W / 2) dx = W - dx; if (dx * dx <= r2) { colD[x] = dx; cols[nc++] = x; } }
      for (let y = 0; y < gh; y++) { let dy = Math.abs((y + 0.5) * p.cell - py); if (dy > H / 2) dy = H - dy; if (dy * dy <= r2) { rowD[y] = dy; rows[nr++] = y; } }
      for (let b = 0; b < nr; b++) {
        const y = rows[b], dy = rowD[y], o = y * gw;
        for (let a = 0; a < nc; a++) { const x = cols[a], dx = colD[x]; if (!litMask[o + x] && dx * dx + dy * dy <= r2) { litMask[o + x] = 1; n++; } }
      }
    }
    return n;
  }

  /** Each cell sends `rate` of its count to each of its four neighbours (units aimed at the dish edge stay); the
   *  total leaving is rounded by chance and the odd units go to directions picked without a favourite. */
  private diffuse(field: Int32Array, rate: number): void {
    const { gw, gh, tmp } = this;
    tmp.set(field);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const c = y * gw + x, v = field[c];
      if (v <= 0) continue;
      const q = 4 * rate * v, q0 = Math.floor(q);
      let total = q0 + (this.erand() < q - q0 ? 1 : 0);
      if (total > v) total = v;
      if (total === 0) continue;
      const each = total >> 2, odd = total & 3, start = odd ? Math.floor(this.erand() * 4) : 0;
      for (let dir = 0; dir < 4; dir++) {
        const m = each + (((dir - start) & 3) < odd ? 1 : 0);
        if (m === 0) continue;
        const nx = dir === 0 ? x - 1 : dir === 2 ? x + 1 : x, ny = dir === 1 ? y - 1 : dir === 3 ? y + 1 : y;
        if (nx < 0 || nx >= gw || ny < 0 || ny >= gh) continue;
        tmp[c] -= m; tmp[ny * gw + nx] += m;
      }
    }
    field.set(tmp);
  }

  // ---- reading -------------------------------------------------------------------------------------------

  /** Views onto the live arrays (no copy): valid until the next `tick`. */
  snapshot(): Snapshot {
    const { p } = this;
    return {
      step: this.step, W: p.W, H: p.H, l0: p.l0, n: this.hi,
      x: this.x, y: this.y, mat: this.mat, next: this.next, prev: this.prev, side: this.side, sideDir: this.sideDir, genes: this.genes,
      cell: p.cell, gw: this.gw, gh: this.gh, food: this.food, waste: this.waste,
    };
  }

  /** Everything that is matter, in units: live particles, food, waste. */
  matter(): number {
    let s = this.nWall + this.nGrain + this.nFiber;
    const { food, waste } = this;
    for (let c = 0; c < food.length; c++) s += food[c] + waste[c];
    return s;
  }

  /** FNV-1a over the whole state, for pins and replay checks. */
  digest(): string {
    let h = 0x811c9dc5;
    const n = this.hi;
    const parts: ArrayBufferView[] = [new Int32Array([this.step, n, this.nWall, this.nGrain]), this.x.subarray(0, n), this.y.subarray(0, n), this.mat.subarray(0, n),
      this.next.subarray(0, n), this.prev.subarray(0, n), this.side.subarray(0, n), this.sideDir.subarray(0, n), this.genes.subarray(0, n * G), this.food, this.waste];
    for (const a of parts) {
      const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
      for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
}
