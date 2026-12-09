// Canopy ("Roots & Leaves"): a 2D vertical water column, wrapped left to right, floor at the bottom.
//
// Matter (nutrient) lives on the floor; energy (light) comes from the top. Bodies are trees of cells joined
// by parent bonds and nothing more: there is no organism object. A cell divides only when it holds BOTH
// enough matter (store) and enough energy (charge), so a lone cell on the dark floor has matter but starves,
// and a cell up in the light has energy but no matter. Bonds carry store and charge both ways by snapshot
// differences. Weight and lever load relax down the bonds; a cell whose load beats its strength breaks, the
// part above it is orphaned and crumbles into detritus that sinks back to the floor.
//
// Exact integer arithmetic. Matter = floor nutrient + sinking detritus + living cells (structure + store):
// `matterResidual()` is 0 after every step. Charge is energy and is not conserved. Randomness comes from a
// counter-based hash of (seed, step, id, channel), so a step reads only the snapshot and its own keys.

export interface CanopyConfig {
  seed: number
  w: number
  h: number
  /** Control: light the same in every site with no shade, nutrient spread over every row, detritus dissolves where it is. */
  uniform: number
  /** Hook (epiphyte) and grazer bits can arise by mutation. */
  trophic: number
  /** Light entering the top of each column per step, in charge units. */
  sun: number
  /** Light per site in the uniform control, in charge units before absorption. */
  uniformSun: number
  /** Share of passing light a cell takes, /256 (the rest shades on downward). */
  absorb: number
  /** Rows of murky water above the floor, and the share of light each murky row loses (/256). */
  turbid: number
  turbAbs: number
  /** Share of light every clear row loses (/256): a gentle pull upward all the way to the surface. */
  clearAbs: number
  /** Rows above the floor where dissolved nutrient lives (gradient world). */
  band: number
  /** Nutrient per band site at the start (the control spreads the same total over all rows). */
  nut0: number
  uptake: number
  /** Nutrient diffusion: sub-steps per step and the shift (flux = difference >> shift; 2 is the fastest safe value). */
  nutIters: number
  nutShift: number
  /** Matter locked in each cell's structure. */
  cellCost: number
  storeCap: number
  chargeCap: number
  upkeep: number
  woodUpkeep: number
  seedUpkeep: number
  /** Charge burned by one division. */
  birthCharge: number
  /** Store and charge a parent keeps back before it may divide. */
  reserve: number
  flowIters: number
  /** Load relaxation sweeps per step (each carries weight and lever one bond further toward the root). */
  loadIters: number
  flowShift: number
  /** Charge lost in transport: 1/2^lossShift of each transfer. */
  lossShift: number
  /** Crush strength (weight) and bending strength (lever) of a plain cell; wood multiplies both. */
  strW: number
  strM: number
  woodMul: number
  /** A root (no parent bond, held in the sediment) is this much stronger again. */
  rootMul: number
  /** A cell wears out after ageBase + (hash % ageJit) steps. */
  ageBase: number
  ageJit: number
  /** Store lost to detritus per step, /65536. */
  leak: number
  /** Unpaid upkeep steps a cell survives; it counts down to zero only once the cell holds 8 steps of upkeep again. */
  hungerMax: number
  /** Steps a blocked seed slides before it settles where it is. */
  patience: number
  /** Mutation odds per seed, /256: one genome bit, one trait nibble, a hook or grazer bit. */
  mutP: number
  traitP: number
  trophP: number
  founders: number
  /** Store and charge a grazer takes per bite (never more than a quarter of the bitten cell). */
  bite: number
  biteCharge: number
  /** Charge a grazer burns per step (it has no light of its own). */
  grazerUpkeep: number
}

export function defaultConfig(): CanopyConfig {
  return {
    seed: 1, w: 192, h: 96, uniform: 0, trophic: 0,
    sun: 384, uniformSun: 96, absorb: 160, turbid: 16, turbAbs: 82, clearAbs: 0,
    band: 4, nut0: 48, uptake: 16, nutIters: 2, nutShift: 2, cellCost: 8, storeCap: 64, chargeCap: 2048,
    upkeep: 1, woodUpkeep: 1, seedUpkeep: 1, birthCharge: 8, reserve: 4,
    flowIters: 4, loadIters: 4, flowShift: 2, lossShift: 6,
    strW: 48, strM: 32, woodMul: 4, rootMul: 2, ageBase: 120, ageJit: 180, leak: 64, hungerMax: 48, patience: 24,
    mutP: 128, traitP: 64, trophP: 6, founders: 120, bite: 4, biteCharge: 12, grazerUpkeep: 5,
  }
}

// ---- hashing -------------------------------------------------------------------------------------------
export function hash4(seed: number, step: number, id: number, ch: number): number {
  let h = Math.imul(seed ^ 0x3c6ef372, 0x9e3779b1) ^ Math.imul(step + 0x632be5ab, 0x85ebca77) ^ Math.imul(id + 0x1b873593, 0xc2b2ae3d) ^ Math.imul(ch + 0x27d4eb2f, 0x165667b1)
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16
  return h >>> 0
}
const CH = { round: 1, claim: 2, dir: 3, seed: 4, mut: 5, mutb: 6, age: 7, bite: 8, move: 9, found: 10, leak: 11, side: 12, flow: 13, diff: 14, pick: 15 } as const

// ---- genome --------------------------------------------------------------------------------------------
// 12 modes x 16 bits = six u32 words. Entry bits: dirA(2) 0 fwd 1 left 2 right 3 none | nextA(4) |
// dirB(2) 0 none 1 left 2 right 3 fwd | nextB(4) | leaf(1) makes seeds | wood(1) | sense(1) dark: A only,
// lit: B only (otherwise A, then B) | spare(1). Next modes are taken mod 12.
export const MODES = 12
export const GW = 6
export interface Entry { dirA: number; nextA: number; dirB: number; nextB: number; leaf?: number; wood?: number; sense?: number }
export const entry = (e: Entry) => (e.dirA & 3) | ((e.nextA & 15) << 2) | ((e.dirB & 3) << 6) | ((e.nextB & 15) << 8) | ((e.leaf ?? 0) << 12) | ((e.wood ?? 0) << 13) | ((e.sense ?? 0) << 14)
export const TIP: Entry = { dirA: 3, nextA: 0, dirB: 0, nextB: 0 }
export function genomeOf(entries: Entry[]): Uint32Array {
  const g = new Uint32Array(GW)
  for (let m = 0; m < MODES; m++) g[m >> 1] |= entry(entries[m] ?? TIP) << ((m & 1) * 16)
  return g
}
// Traits word: seedStore(4) 4+4t | seedCharge(4) 32+32t | seedRate(4) (t+1)/32 per step | darkT(4) dark when gain < 8t | hook(1) | grazer(1)
export interface Traits { seedStore: number; seedCharge: number; seedRate: number; darkT: number; hook?: number; grazer?: number }
export const traitsOf = (t: Traits) => (t.seedStore & 15) | ((t.seedCharge & 15) << 4) | ((t.seedRate & 15) << 8) | ((t.darkT & 15) << 12) | ((t.hook ?? 0) << 16) | ((t.grazer ?? 0) << 17)
export const seedStoreOf = (t: number) => 4 + 4 * (t & 15)
export const seedChargeOf = (t: number) => 32 + 32 * ((t >>> 4) & 15)
export const HOOK = 1 << 16
export const GRAZER = 1 << 17

/** One cell that divides straight into seeds: matter-and-light both needed at one spot. */
export const SPECK = () => ({ genome: genomeOf([{ dirA: 3, nextA: 0, dirB: 0, nextB: 0, leaf: 1 }]), traits: traitsOf({ seedStore: 3, seedCharge: 5, seedRate: 15, darkT: 4 }) })
/** A woody stalk that grows up while dark, then a small crown of seed-bearing leaves once lit. */
export const TREE = () => ({
  genome: genomeOf([
    { dirA: 0, nextA: 0, dirB: 3, nextB: 1, wood: 1, sense: 1 },
    { dirA: 1, nextA: 2, dirB: 2, nextB: 3, leaf: 1 },
    { dirA: 0, nextA: 4, dirB: 0, nextB: 0, leaf: 1 },
    { dirA: 0, nextA: 5, dirB: 0, nextB: 0, leaf: 1 },
    { dirA: 3, nextA: 0, dirB: 0, nextB: 0, leaf: 1 },
    { dirA: 3, nextA: 0, dirB: 0, nextB: 0, leaf: 1 },
  ]),
  traits: traitsOf({ seedStore: 4, seedCharge: 12, seedRate: 3, darkT: 6 }),
})

// directions: 1 up, 2 right, 3 down, 4 left
const OPP = [0, 3, 4, 1, 2]
const turnL = (d: number) => ((d + 2) % 4) + 1
const turnR = (d: number) => (d % 4) + 1

export const KIND = { empty: 0, seed: 1, body: 2, grazer: 3 } as const

/** Body strategy classes (by the shape a body actually has, not its genome). */
export const CLS = { none: 0, speck: 1, canopy: 2, under: 3, creeper: 4, perched: 5, epi: 6 } as const
export const CLS_NAMES = ['none', 'speck (1-2 cells)', 'canopy (floor to light)', 'understory', 'creeper (wide, low)', 'perched (settled off the floor)', 'epiphyte (hooked on a host)'] as const

export interface Census {
  step: number
  cells: number; seeds: number; grazers: number; bodies: number
  /** Body cells, and bodies, by class (index with CLS). */
  byClass: number[]; bodiesByClass: number[]
  meanGen: number; maxGen: number; meanHeight: number; maxHeight: number; meanCanopyCells: number
  /** Distinct genomes among body cells and the share of the commonest. */
  genotypes: number; topShare: number
  clades: number
  /** Canopy bodies that settled in a gap (floor lit), over all canopy bodies. */
  canopyGapBorn: number
  /** Columns whose floor gets at least half the light an empty column's floor would (gaps). */
  gapFrac: number
  hookCells: number
  /** Living cells (body and seed) whose genome is the lone-cell strategy (mode 0 never grows). */
  speckGenomeShare: number
}

export class Canopy {
  readonly cfg: CanopyConfig
  readonly w: number
  readonly h: number
  readonly nn: number
  step = 0
  nextUid = 1
  total0 = 0
  // counters (cumulative)
  births = 0; seedsMade = 0; deaths = 0; fractures = 0; bigFalls = 0; starved = 0; worn = 0; orphaned = 0; anchors = 0; grafts = 0; bites = 0
  /** Recent big falls: [step, x, weight], newest last (kept short). */
  falls: number[][] = []

  readonly kind: Uint8Array; readonly uid: Int32Array; readonly par: Uint8Array; readonly pUid: Int32Array; readonly graft: Uint8Array
  readonly mode: Uint8Array; readonly head: Uint8Array; readonly store: Int32Array; readonly chg: Int32Array; readonly age: Int32Array
  readonly stuck: Uint8Array; readonly hunger: Uint8Array; readonly gen: Int32Array; readonly clade: Int32Array; readonly gnm: Uint32Array; readonly trt: Uint32Array
  readonly gapBorn: Uint8Array
  W: Int32Array; M: Int32Array; private W2: Int32Array; private M2: Int32Array
  /** Still joined to a root through living bonds (relaxed with the load, so a severed piece learns it fast). */
  conn: Uint8Array; private conn2: Uint8Array
  readonly nut: Int32Array; det: Int32Array; private det2: Int32Array
  /** Light passing each site this step (fixed point, x256), and charge each cell gained. */
  readonly lit: Int32Array; readonly gain: Int32Array
  /** Light reaching the top of the murky layer and the floor, per column (fixed point). */
  readonly skyLit: Int32Array; readonly floorLit: Int32Array
  private live: Int32Array; private nLive = 0
  private sS: Int32Array; private cS: Int32Array; private nS: Int32Array
  private want: Int32Array; private settle: Uint8Array; private wkind: Uint8Array; private wnext: Uint8Array; private wdir: Uint8Array
  private claimP: Uint32Array; private claimS: Int32Array; private claimT: Int32Array
  private dying: Uint8Array
  private biteT: Int32Array; private biteS: Int32Array; private biteC: Int32Array

  constructor(cfg: CanopyConfig, opts: { empty?: boolean } = {}) {
    this.cfg = { ...cfg }
    const w = (this.w = cfg.w), h = (this.h = cfg.h), N = (this.nn = w * h)
    this.kind = new Uint8Array(N); this.uid = new Int32Array(N); this.par = new Uint8Array(N); this.pUid = new Int32Array(N); this.graft = new Uint8Array(N)
    this.mode = new Uint8Array(N); this.head = new Uint8Array(N); this.store = new Int32Array(N); this.chg = new Int32Array(N); this.age = new Int32Array(N)
    this.stuck = new Uint8Array(N); this.hunger = new Uint8Array(N); this.gen = new Int32Array(N); this.clade = new Int32Array(N); this.gnm = new Uint32Array(N * GW); this.trt = new Uint32Array(N)
    this.gapBorn = new Uint8Array(N)
    this.W = new Int32Array(N); this.M = new Int32Array(N); this.W2 = new Int32Array(N); this.M2 = new Int32Array(N)
    this.conn = new Uint8Array(N); this.conn2 = new Uint8Array(N)
    this.nut = new Int32Array(N); this.det = new Int32Array(N); this.det2 = new Int32Array(N)
    this.lit = new Int32Array(N); this.gain = new Int32Array(N); this.skyLit = new Int32Array(w); this.floorLit = new Int32Array(w)
    this.live = new Int32Array(N); this.sS = new Int32Array(N); this.cS = new Int32Array(N); this.nS = new Int32Array(N)
    this.want = new Int32Array(N); this.settle = new Uint8Array(N); this.wkind = new Uint8Array(N); this.wnext = new Uint8Array(N); this.wdir = new Uint8Array(N)
    this.claimP = new Uint32Array(N); this.claimS = new Int32Array(N); this.claimT = new Int32Array(N).fill(-1)
    this.dying = new Uint8Array(N)
    this.biteT = new Int32Array(N); this.biteS = new Int32Array(N); this.biteC = new Int32Array(N)

    // nutrient: band rows in the gradient world; the same total over every row in the control
    const total = cfg.nut0 * cfg.band * w
    if (cfg.uniform) {
      const per = Math.floor(total / N), rem = total - per * N
      for (let i = 0; i < N; i++) this.nut[i] = per + (i < rem ? 1 : 0)
    } else {
      for (let y = h - cfg.band; y < h; y++) for (let x = 0; x < w; x++) this.nut[y * w + x] = cfg.nut0
    }
    if (!opts.empty) this.found()
    this.total0 = this.total()
    this.light()
  }

  /** Founders: a third random genomes, a third mutated trees, a third mutated specks, falling from the upper half. */
  private found() {
    const { w, h, cfg } = this
    for (let k = 0; k < cfg.founders; k++) {
      let i = -1
      for (let t = 0; t < 64; t++) {
        const r = hash4(cfg.seed, -1, k * 64 + t, CH.found)
        const j = (r % w) + Math.floor(((r >>> 16) % (h >> 1))) * w
        if (!this.kind[j]) { i = j; break }
      }
      if (i < 0) continue
      const kind3 = k % 3
      let g: Uint32Array, tr: number
      if (kind3 === 0) {
        g = new Uint32Array(GW)
        for (let q = 0; q < GW; q++) g[q] = hash4(cfg.seed, -2, k * GW + q, CH.found)
        const r = hash4(cfg.seed, -3, k, CH.found)
        tr = traitsOf({ seedStore: r & 15, seedCharge: (r >>> 4) & 15, seedRate: (r >>> 8) & 15, darkT: (r >>> 12) & 15 })
      } else {
        const b = kind3 === 1 ? TREE() : SPECK()
        g = b.genome; tr = b.traits
      }
      this.plantSeed(i, g, tr, k)
      // three rounds of the ordinary seed mutation, so the designed founders start as a spread
      if (kind3) for (let m = 0; m < 3; m++) this.mutate(i, -10 - m)
    }
  }

  /** Put a falling seed at site i (matter comes from the floor nutrient so the world's total is unchanged only if you account for it; tests use plant()). */
  private plantSeed(i: number, g: Uint32Array, tr: number, clade: number) {
    this.kind[i] = KIND.seed; this.uid[i] = this.nextUid++; this.par[i] = 0; this.pUid[i] = 0; this.graft[i] = 0
    this.mode[i] = 0; this.head[i] = 1; this.store[i] = 48; this.chg[i] = 512; this.age[i] = 0; this.stuck[i] = 0; this.hunger[i] = 0; this.gen[i] = 0
    this.clade[i] = clade; this.gnm.set(g, i * GW); this.trt[i] = tr >>> 0; this.W[i] = this.weight(i); this.M[i] = 0
  }

  /** Test helper: place a cell. kind 'seed' falls; 'root' is settled at the spot. Matter is new: call resetTotal() after. */
  plant(x: number, y: number, b: { genome: Uint32Array; traits: number }, opts: { kind?: 'seed' | 'root'; store?: number; charge?: number; clade?: number } = {}) {
    const i = y * this.w + (((x % this.w) + this.w) % this.w)
    this.plantSeed(i, b.genome, b.traits, opts.clade ?? 0)
    if (opts.store !== undefined) this.store[i] = opts.store
    if (opts.charge !== undefined) this.chg[i] = opts.charge
    if (opts.kind === 'root') { this.kind[i] = KIND.body; this.conn[i] = 1 }
    this.W[i] = this.weight(i)
    return i
  }
  resetTotal() { this.total0 = this.total() }

  total(): number {
    let t = 0
    const { nn, cfg } = this
    for (let i = 0; i < nn; i++) { t += this.nut[i] + this.det[i]; if (this.kind[i]) t += this.store[i] + cfg.cellCost }
    return t
  }
  matterResidual(): number { return this.total() - this.total0 }

  // ---- geometry ----
  nb(i: number, d: number): number {
    const w = this.w
    if (d === 1) return i >= w ? i - w : -1
    if (d === 3) return i + w < this.nn ? i + w : -1
    const x = i % w
    if (d === 2) return x === w - 1 ? i - x : i + 1
    return x === 0 ? i + w - 1 : i - 1
  }
  private weight(i: number) { return 2 + (this.store[i] >> 5) }
  entryAt(i: number) { const m = this.mode[i]; return (this.gnm[i * GW + (m >> 1)] >>> ((m & 1) * 16)) & 0xffff }
  isWood(i: number) { return (this.entryAt(i) >> 13) & 1 }
  /** Parent site of body cell i if the bond still holds, else -1 (or -2 for a root). */
  parentOf(i: number): number {
    const d = this.par[i]
    if (!d) return -2
    const p = this.nb(i, d)
    return p >= 0 && this.kind[p] === KIND.body && this.uid[p] === this.pUid[i] ? p : -1
  }

  // ---- the step ----
  advance() {
    const { nn } = this
    let n = 0
    for (let i = 0; i < nn; i++) if (this.kind[i]) this.live[n++] = i
    this.nLive = n
    this.light()
    this.uptake()
    for (let k = 0; k < this.cfg.flowIters; k++) this.flow(k)
    for (let k = 0; k < this.cfg.loadIters; k++) this.load()
    this.upkeepAndDeath()
    this.bitePass()
    this.intents()
    this.sediment()
    this.step++
  }

  /** Sunlight down each column, shaded by cells and murky water (or flat in the control). */
  light() {
    const { w, h, cfg, kind, lit, gain, chg } = this
    const seed = cfg.seed, step = this.step, cap = cfg.chargeCap
    gain.fill(0)
    if (cfg.uniform) {
      const L = cfg.uniformSun << 8
      lit.fill(L); this.skyLit.fill(L); this.floorLit.fill(L)
      const a = (L * cfg.absorb) >> 8, g0 = a >> 8, rem = a & 255
      for (let q = 0; q < this.nLive; q++) {
        const i = this.live[q], k = kind[i]
        if (k !== KIND.seed && k !== KIND.body) continue
        const g = g0 + ((hash4(seed, step, i, CH.round) & 255) < rem ? 1 : 0)
        gain[i] = g; chg[i] = Math.min(cap, chg[i] + g)
      }
      return
    }
    const murk = h - cfg.turbid
    for (let x = 0; x < w; x++) {
      let L = cfg.sun << 8
      for (let y = 0, i = x; y < h; y++, i += w) {
        if (y >= murk) { if (y === murk) this.skyLit[x] = L; L -= (L * cfg.turbAbs) >> 8 } else L -= (L * cfg.clearAbs) >> 8
        lit[i] = L
        const k = kind[i]
        if (k === KIND.seed || k === KIND.body) {
          const a = (L * cfg.absorb) >> 8
          L -= a
          const g = (a >> 8) + ((hash4(seed, step, i, CH.round) & 255) < (a & 255) ? 1 : 0)
          gain[i] = g; chg[i] = Math.min(cap, chg[i] + g)
        }
      }
      this.floorLit[x] = L
    }
  }

  /** Body cells take dissolved nutrient from their own site. */
  private uptake() {
    const { kind, nut, store, cfg } = this
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q]
      if (kind[i] !== KIND.body || !nut[i]) continue
      const t = Math.min(nut[i], cfg.uptake, cfg.storeCap - store[i])
      if (t > 0) { nut[i] -= t; store[i] += t }
    }
  }

  /** One transport sub-step along every bond (indexed by the child), from a snapshot. Grafts only flow into the epiphyte. */
  private flow(it: number) {
    const { kind, store, chg, sS, cS, cfg, graft } = this
    sS.set(store); cS.set(chg)
    const k = cfg.flowShift, ls = cfg.lossShift
    for (let q = 0; q < this.nLive; q++) {
      const c = this.live[q]
      if (kind[c] !== KIND.body || !this.par[c]) continue
      const p = this.parentOf(c)
      if (p < 0) continue
      // stochastic rounding so small differences still move; capped at a quarter of the giver so four bonds never overdraw
      const r = hash4(cfg.seed, this.step * 8 + it, c, CH.flow), rm = (1 << k) - 1
      const ds = sS[c] - sS[p]
      let fs = ds >= 0 ? Math.min((ds + (r & rm)) >> k, sS[c] >> 2) : -Math.min((-ds + (r & rm)) >> k, sS[p] >> 2)
      const dc = cS[c] - cS[p], r2 = (r >>> 8) & rm
      let fc = dc >= 0 ? Math.min((dc + r2) >> k, cS[c] >> 2) : -Math.min((-dc + r2) >> k, cS[p] >> 2)
      if (graft[c]) { if (fs > 0) fs = 0; if (fc > 0) fc = 0 }
      store[c] -= fs; store[p] += fs
      if (fc > 0) { chg[c] -= fc; chg[p] += fc - (fc >> ls) } else if (fc < 0) { chg[p] += fc; chg[c] -= fc + ((-fc) >> ls) }
    }
  }

  /** Weight and lever relax one bond per step: each cell's load = own weight + its children's loads. */
  private load() {
    const { kind, W, M, W2, M2, conn, conn2 } = this
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q]
      if (kind[i] !== KIND.body) continue
      W2[i] = this.weight(i); M2[i] = 0
      if (!this.par[i]) conn2[i] = 1
      else { const p = this.parentOf(i); conn2[i] = p >= 0 ? conn[p] : 0 }
    }
    for (let q = 0; q < this.nLive; q++) {
      const c = this.live[q]
      if (kind[c] !== KIND.body || !this.par[c]) continue
      const p = this.parentOf(c)
      if (p < 0) continue
      const d = this.par[c]
      const dx = d === 2 ? -1 : d === 4 ? 1 : 0 // child sits on the far side of its parent
      W2[p] += W[c]; M2[p] += M[c] + W[c] * dx
    }
    this.W = W2; this.M = M2; this.W2 = W; this.M2 = M; this.conn = conn2; this.conn2 = conn
  }

  /** Upkeep, wear, orphaning and fracture, all judged on the same snapshot; then the dead fall as detritus. */
  private upkeepAndDeath() {
    const { kind, chg, age, cfg, dying, W, M, det, store, conn } = this
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q], k = kind[i]
      let die = 0
      const wood = k === KIND.body ? this.isWood(i) : 0
      const up = k === KIND.seed ? cfg.seedUpkeep : k === KIND.body ? cfg.upkeep + (wood ? cfg.woodUpkeep : 0) : cfg.grazerUpkeep
      const hun = this.hunger
      if (chg[i] >= up) { chg[i] -= up; if (chg[i] >= 8 * up) hun[i] = 0 }
      else if (++hun[i] > cfg.hungerMax) die = 1
      age[i]++
      if (!die && age[i] > cfg.ageBase + (hash4(cfg.seed, 0, this.uid[i], CH.age) % cfg.ageJit)) die = 2
      if (!die && k === KIND.body) {
        if (!conn[i]) die = 3
        else {
          const mul = (wood ? cfg.woodMul : 1) * (this.par[i] ? 1 : cfg.rootMul)
          const m = M[i] < 0 ? -M[i] : M[i]
          if (W[i] > cfg.strW * mul || m > cfg.strM * mul) die = 4
        }
      }
      dying[i] = die
    }
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q], die = dying[i]
      if (!die) continue
      dying[i] = 0
      this.deaths++
      if (die === 1) this.starved++
      else if (die === 2) this.worn++
      else if (die === 3) this.orphaned++
      else {
        this.fractures++
        if (W[i] >= 4 * cfg.strW) { this.bigFalls++; this.falls.push([this.step, i % this.w, W[i]]); if (this.falls.length > 64) this.falls.shift() }
      }
      det[i] += store[i] + cfg.cellCost
      this.clear(i)
    }
    // matter leak from stores: stochastic rounding, to detritus at the cell
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q]
      if (!kind[i] || !store[i]) continue
      const x = store[i] * cfg.leak
      const loss = (x >> 16) + ((hash4(cfg.seed, this.step, i, CH.leak) & 0xffff) < (x & 0xffff) ? 1 : 0)
      if (loss) { store[i] -= loss; det[i] += loss }
    }
  }

  private clear(i: number) {
    this.kind[i] = 0; this.store[i] = 0; this.chg[i] = 0; this.uid[i] = 0; this.par[i] = 0; this.pUid[i] = 0
    this.W[i] = 0; this.M[i] = 0; this.graft[i] = 0; this.conn[i] = 0
  }

  /** Grazers bite a neighbouring body cell: amounts from the snapshot, at most a quarter each, so four bites never overdraw. */
  private bitePass() {
    const { kind, cfg, store, chg, biteT, biteS, biteC } = this
    if (!cfg.trophic) return
    let any = false
    for (let q = 0; q < this.nLive; q++) {
      const g = this.live[q]
      biteT[g] = -1
      if (kind[g] !== KIND.grazer) continue
      const r = hash4(cfg.seed, this.step, g, CH.bite)
      for (let t = 0; t < 4; t++) {
        const p = this.nb(g, ((r + t) & 3) + 1)
        if (p >= 0 && kind[p] === KIND.body) {
          biteT[g] = p
          biteS[g] = Math.max(0, Math.min(cfg.bite, store[p] >> 2, cfg.storeCap - store[g]))
          biteC[g] = Math.max(0, Math.min(cfg.biteCharge, chg[p] >> 2, cfg.chargeCap - chg[g]))
          any = true
          break
        }
      }
    }
    if (!any) return
    for (let q = 0; q < this.nLive; q++) {
      const g = this.live[q], p = biteT[g]
      if (kind[g] !== KIND.grazer || p < 0) continue
      store[p] -= biteS[g]; store[g] += biteS[g]; chg[p] -= biteC[g]; chg[g] += biteC[g]
      this.bites++
    }
  }

  /** Every cell states one wish from the snapshot (grow, seed, fall, slide, swim, split); each empty site picks one winner by hash. */
  private intents() {
    const { kind, cfg, store, chg, want, settle, wkind, wnext, wdir, trt, gain, h, w } = this
    const seed = cfg.seed, step = this.step
    const stamp = step
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q]
      want[i] = -1
      const k = kind[i]
      if (!k) continue
      if (k === KIND.body) {
        const e = this.entryAt(i)
        const dirA = e & 3, nextA = ((e >> 2) & 15) % MODES, dirB = (e >> 6) & 3, nextB = ((e >> 8) & 15) % MODES
        const leaf = (e >> 12) & 1, sense = (e >> 14) & 1
        const hd = this.head[i]
        const canGrow = store[i] >= cfg.cellCost + cfg.reserve && chg[i] >= cfg.birthCharge + cfg.reserve
        if (canGrow) {
          let useA = dirA !== 3, useB = dirB !== 0
          if (sense) { const dark = gain[i] < 8 * ((trt[i] >>> 12) & 15); if (dark) useB = false; else useA = false }
          if (useA) {
            const d = dirA === 0 ? hd : dirA === 1 ? turnL(hd) : turnR(hd)
            const t = this.nb(i, d)
            if (t >= 0 && !kind[t]) { want[i] = t; wkind[i] = 1; wnext[i] = nextA; wdir[i] = d }
          }
          if (want[i] < 0 && useB) {
            const d = dirB === 3 ? hd : dirB === 1 ? turnL(hd) : turnR(hd)
            const t = this.nb(i, d)
            if (t >= 0 && !kind[t]) { want[i] = t; wkind[i] = 1; wnext[i] = nextB; wdir[i] = d }
          }
        }
        if (want[i] < 0 && leaf) {
          const tr = trt[i]
          if (store[i] >= cfg.cellCost + seedStoreOf(tr) + cfg.reserve && chg[i] >= cfg.birthCharge + seedChargeOf(tr) + cfg.reserve) {
            const r = hash4(seed, step, i, CH.seed)
            if ((r & 31) <= ((tr >>> 8) & 15)) {
              for (let t2 = 0; t2 < 4; t2++) {
                const d = (((r >>> 8) + t2) & 3) + 1
                const t = this.nb(i, d)
                if (t >= 0 && !kind[t]) { want[i] = t; wkind[i] = 2; wdir[i] = d; break }
              }
            }
          }
        }
      } else if (k === KIND.seed) {
        const y = (i / w) | 0
        if (y === h - 1) { settle[i] = 1; continue }
        const below = i + w
        if (!kind[below]) { want[i] = below; wkind[i] = 3; continue }
        if ((trt[i] & HOOK) && kind[below] === KIND.body) { settle[i] = 2; continue }
        if (this.stuck[i] >= cfg.patience) { settle[i] = 1; continue }
        this.stuck[i]++
        const d = hash4(seed, step, i, CH.side) & 1 ? 2 : 4
        const t = this.nb(i, d)
        if (!kind[t]) { want[i] = t; wkind[i] = 3 }
      } else if (k === KIND.grazer) {
        if (this.biteT[i] >= 0) continue
        const r = hash4(seed, step, i, CH.move)
        const d = (r & 3) + 1
        const t = this.nb(i, d)
        if (t < 0 || kind[t]) continue
        if (store[i] >= cfg.cellCost + 2 * cfg.reserve && chg[i] >= cfg.birthCharge + 4 * cfg.reserve) { want[i] = t; wkind[i] = 4; wdir[i] = d }
        else if ((r >>> 8) & 1) { want[i] = t; wkind[i] = 3 }
      }
    }
    // claims: each wanted empty site keeps its highest-hash claimant (max is order free)
    const { claimP, claimS, claimT } = this
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q], t = want[i]
      if (t < 0 || !kind[i]) continue
      const pr = hash4(seed, step, i, CH.claim)
      if (claimT[t] !== stamp || pr > claimP[t] || (pr === claimP[t] && i > claimS[t])) { claimT[t] = stamp; claimP[t] = pr; claimS[t] = i }
    }
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q], t = want[i]
      if (t < 0 || !kind[i] || claimS[t] !== i || claimT[t] !== stamp) continue
      const wk = wkind[i]
      if (wk === 3) this.move(i, t)
      else if (wk === 1) this.grow(i, t, wnext[i], wdir[i])
      else if (wk === 2) this.makeSeed(i, t)
      else if (wk === 4) this.splitGrazer(i, t)
    }
    // seeds that settle (on the floor, after sliding too long, or hooked onto a body below) change only themselves
    for (let q = 0; q < this.nLive; q++) {
      const i = this.live[q], s = settle[i]
      if (!s) continue
      settle[i] = 0
      if (s === 1) this.anchor(i)
      else this.graftOn(i, i + w)
    }
  }

  private anchor(i: number) {
    this.kind[i] = KIND.body; this.par[i] = 0; this.mode[i] = 0; this.head[i] = 1; this.graft[i] = 0; this.conn[i] = 1
    this.gapBorn[i] = this.lit[(this.h - 1) * this.w + (i % this.w)] >= this.openFloor ? 1 : 0
    this.anchors++
  }
  private graftOn(i: number, host: number) {
    this.kind[i] = KIND.body; this.par[i] = 3; this.pUid[i] = this.uid[host]; this.mode[i] = 0; this.head[i] = 1; this.graft[i] = 1; this.conn[i] = this.conn[host]
    this.gapBorn[i] = 0
    this.grafts++
  }

  private copyCell(from: number, to: number) {
    this.kind[to] = this.kind[from]; this.uid[to] = this.uid[from]; this.par[to] = this.par[from]; this.pUid[to] = this.pUid[from]; this.graft[to] = this.graft[from]
    this.mode[to] = this.mode[from]; this.head[to] = this.head[from]; this.store[to] = this.store[from]; this.chg[to] = this.chg[from]; this.age[to] = this.age[from]
    this.stuck[to] = this.stuck[from]; this.hunger[to] = this.hunger[from]; this.gen[to] = this.gen[from]; this.clade[to] = this.clade[from]; this.trt[to] = this.trt[from]; this.gapBorn[to] = this.gapBorn[from]
    this.gnm.copyWithin(to * GW, from * GW, from * GW + GW)
    this.W[to] = this.W[from]; this.M[to] = this.M[from]; this.conn[to] = this.conn[from]
  }
  private move(i: number, t: number) {
    this.copyCell(i, t)
    if (t === i + this.w) this.stuck[t] = 0
    this.clear(i)
  }
  private newChild(p: number, t: number) {
    this.copyCell(p, t)
    this.uid[t] = this.nextUid++; this.age[t] = 0; this.stuck[t] = 0; this.hunger[t] = 0; this.graft[t] = 0; this.M[t] = 0
  }
  private grow(p: number, t: number, next: number, d: number) {
    const { cfg } = this
    this.newChild(p, t)
    this.kind[t] = KIND.body; this.par[t] = OPP[d]; this.pUid[t] = this.uid[p]; this.mode[t] = next; this.head[t] = d
    const s = this.store[p] - cfg.cellCost, c = this.chg[p] - cfg.birthCharge
    this.store[t] = s >> 1; this.store[p] = s - (s >> 1)
    this.chg[t] = c >> 1; this.chg[p] = c - (c >> 1)
    this.W[t] = this.weight(t); this.conn[t] = this.conn[p]
    this.births++
  }
  private makeSeed(p: number, t: number) {
    const { cfg } = this
    const tr = this.trt[p], ss = seedStoreOf(tr), sc = seedChargeOf(tr)
    this.newChild(p, t)
    this.par[t] = 0; this.pUid[t] = 0; this.mode[t] = 0; this.head[t] = 1; this.gen[t] = this.gen[p] + 1
    this.gapBorn[t] = 0
    this.store[p] -= cfg.cellCost + ss; this.store[t] = ss
    this.chg[p] -= cfg.birthCharge + sc; this.chg[t] = sc
    this.mutate(t, this.step)
    this.kind[t] = this.trt[t] & GRAZER ? KIND.grazer : KIND.seed
    this.W[t] = this.weight(t)
    this.seedsMade++
  }
  private splitGrazer(p: number, t: number) {
    const { cfg } = this
    this.newChild(p, t)
    this.par[t] = 0; this.gen[t] = this.gen[p] + 1
    const s = this.store[p] - cfg.cellCost, c = this.chg[p] - cfg.birthCharge
    this.store[t] = s >> 1; this.store[p] = s - (s >> 1)
    this.chg[t] = c >> 1; this.chg[p] = c - (c >> 1)
    this.mutate(t, this.step)
    if (!(this.trt[t] & GRAZER)) { this.kind[t] = KIND.seed; this.mode[t] = 0; this.head[t] = 1 }
    this.births++
  }

  /** Copy errors at a seed: one genome bit, one trait nibble +-1, rarely the hook or grazer bit. */
  mutate(i: number, step: number) {
    const { cfg } = this
    const r = hash4(cfg.seed, step, this.uid[i], CH.mut), r2 = hash4(cfg.seed, step, this.uid[i], CH.mutb)
    if ((r & 255) < cfg.mutP) {
      const bit = (r >>> 8) % (GW * 32)
      this.gnm[i * GW + (bit >> 5)] ^= 1 << (bit & 31)
    }
    if (((r >>> 24) & 255) < cfg.traitP) {
      const nib = (r2 & 3) * 4, v = (this.trt[i] >>> nib) & 15
      const nv = (r2 >>> 2) & 1 ? Math.min(15, v + 1) : Math.max(0, v - 1)
      this.trt[i] = ((this.trt[i] & ~(15 << nib)) | (nv << nib)) >>> 0
    }
    if (cfg.trophic) {
      if (((r2 >>> 8) & 255) < cfg.trophP) this.trt[i] = (this.trt[i] ^ HOOK) >>> 0
      if (((r2 >>> 16) & 255) < cfg.trophP >> 2) this.trt[i] = (this.trt[i] ^ GRAZER) >>> 0
    } else this.trt[i] = (this.trt[i] & ~(HOOK | GRAZER)) >>> 0
  }

  /** The one edge (1 up, 2 right, 3 down, 4 left) site i may pass a single nutrient unit down this sub-step. */
  private pick(i: number, it: number) { return (hash4(this.cfg.seed, this.step * 8 + it, i, CH.pick) & 3) + 1 }

  /** Detritus sinks a row a step and dissolves on reaching the band (control: dissolves in place); nutrient diffuses. */
  private sediment() {
    const { w, h, nn, cfg, nut, nS } = this
    let det = this.det
    if (cfg.uniform) {
      for (let i = 0; i < nn; i++) if (det[i]) { nut[i] += det[i]; det[i] = 0 }
    } else {
      const d2 = this.det2
      d2.fill(0)
      const band0 = (h - cfg.band) * w
      for (let i = 0; i < nn; i++) {
        const v = det[i]
        if (!v) continue
        if (i >= band0) nut[i] += v
        else d2[i + w] += v
      }
      this.det2 = det; this.det = d2; det = d2
    }
    // diffusion, each edge owned by its upper/left site: flux = diff >> nutShift with stochastic rounding, capped
    // at a quarter of the giver so its four edges never overdraw (and small differences still move)
    const y0 = cfg.uniform ? 0 : h - cfg.band
    const lo = y0 * w, sh = Math.max(2, cfg.nutShift), rm = (1 << sh) - 1
    for (let it = 0; it < cfg.nutIters; it++) {
      nS.set(nut)
      for (let i = lo; i < nn; i++) {
        const a = nS[i], x = i % w
        const r = x === w - 1 ? i - x : i + 1
        const rnd = hash4(cfg.seed, this.step * 8 + it, i, CH.diff)
        let b = nS[r], d = a - b
        let f = d >= 0 ? Math.min((d + (rnd & rm)) >> sh, a >> 2) : -Math.min((-d + (rnd & rm)) >> sh, b >> 2)
        // a quarter-cap rounds to nothing below 4 units, which would freeze a thin field: each site may also pass
        // one unit down one edge it picks by hash (3 capped edges + 1 <= a for any a >= 1, so still no overdraw)
        if (f === 0 && d !== 0) f = d > 0 ? (this.pick(i, it) === 2 ? 1 : 0) : (this.pick(r, it) === 4 ? -1 : 0)
        nut[i] -= f; nut[r] += f
        if (i + w < nn) {
          b = nS[i + w]; d = a - b
          const r2 = (rnd >>> 8) & rm
          f = d >= 0 ? Math.min((d + r2) >> sh, a >> 2) : -Math.min((-d + r2) >> sh, b >> 2)
          if (f === 0 && d !== 0 && (cfg.uniform || i + w >= lo)) f = d > 0 ? (this.pick(i, it) === 3 ? 1 : 0) : (this.pick(i + w, it) === 1 ? -1 : 0)
          nut[i] -= f; nut[i + w] += f
        }
      }
    }
  }

  // ---- reading the world ----
  /** Root site of each body cell's body (-1 for non-body or broken chains), by walking parent bonds. */
  bodyRoots(): Int32Array {
    const { nn, kind } = this
    const root = new Int32Array(nn).fill(-1)
    const path: number[] = []
    for (let i = 0; i < nn; i++) {
      if (kind[i] !== KIND.body || root[i] !== -1) continue
      path.length = 0
      let c = i, r = -1
      for (let guard = 0; guard < nn; guard++) {
        if (root[c] !== -1) { r = root[c]; break }
        path.push(c)
        if (this.graft[c]) { r = c; break } // a hooked seed's body is its own, not its host's
        const p = this.parentOf(c)
        if (p === -2) { r = c; break }
        if (p === -1) { r = c; break } // orphan: its own (dying) piece
        c = p
      }
      for (const v of path) root[v] = r
    }
    return root
  }

  genomeHash(i: number): number {
    let hsh = 2166136261
    for (let q = 0; q < GW; q++) hsh = Math.imul(hsh ^ this.gnm[i * GW + q], 16777619)
    hsh = Math.imul(hsh ^ (this.trt[i] & 0xffff), 16777619)
    return hsh >>> 0
  }

  /** Half the light that reaches the floor row through empty water: a column whose floor row is lit at least this much
   * (before any cell there takes its share) is a gap. */
  get openFloor(): number {
    const { cfg, h } = this
    let L = cfg.sun << 8
    for (let y = 0; y < h; y++) L -= (L * (y >= h - cfg.turbid ? cfg.turbAbs : cfg.clearAbs)) >> 8
    return L >> 1
  }

  /** Row above which a body counts as reaching the light: where open water still carries a quarter of the sun. */
  get lightLine(): number {
    const { cfg, h } = this
    let L = cfg.sun << 8, y = 0
    for (; y < h; y++) { L -= (L * (y >= h - cfg.turbid ? cfg.turbAbs : cfg.clearAbs)) >> 8; if (L < (cfg.sun << 8) >> 2) break }
    return y
  }

  /** Strategy class of every body cell (by its body), and per-body facts for the census. */
  bodies() {
    const { nn, kind, w, h, cfg } = this
    const root = this.bodyRoots()
    const cells = new Int32Array(nn), minY = new Int32Array(nn).fill(h), maxY = new Int32Array(nn).fill(-1)
    const colMask = new Map<number, Uint8Array>(), width = new Int32Array(nn)
    for (let i = 0; i < nn; i++) {
      if (kind[i] !== KIND.body) continue
      const r = root[i], y = (i / w) | 0, x = i % w
      cells[r]++
      if (y < minY[r]) minY[r] = y
      if (y > maxY[r]) maxY[r] = y
      let m = colMask.get(r); if (!m) colMask.set(r, (m = new Uint8Array(w)))
      if (!m[x]) { m[x] = 1; width[r]++ }
    }
    const line = this.lightLine, band0 = h - cfg.band
    const cls = new Uint8Array(nn)
    const roots: number[] = []
    for (const r of colMask.keys()) {
      roots.push(r)
      const n = cells[r], height = maxY[r] - minY[r] + 1, rootY = (r / w) | 0
      cls[r] = this.graft[r] ? CLS.epi : n <= 2 ? CLS.speck : rootY >= band0 && minY[r] < line ? CLS.canopy
        : rootY < band0 ? CLS.perched : width[r] >= 2 * height ? CLS.creeper : CLS.under
    }
    for (let i = 0; i < nn; i++) if (kind[i] === KIND.body) cls[i] = cls[root[i]]
    return { root, roots, cls, cells, minY, maxY, width }
  }

  /** Mode 0 of this genome can never grow: the lone-cell (speck) strategy. */
  isSpeckGenome(i: number): boolean {
    const e = this.gnm[i * GW] & 0xffff
    return (e & 3) === 3 && ((e >> 6) & 3) === 0
  }

  census(): Census {
    const { nn, kind, gen, w } = this
    const b = this.bodies()
    let nCells = 0, seeds = 0, grazers = 0, gsum = 0, gmax = 0, hookCells = 0, speckGeno = 0, alive = 0
    const geno = new Map<number, number>()
    const clades = new Set<number>()
    for (let i = 0; i < nn; i++) {
      const k = kind[i]
      if (!k) continue
      alive++
      if (k !== KIND.grazer && this.isSpeckGenome(i)) speckGeno++
      if (k === KIND.seed) { seeds++; continue }
      if (k === KIND.grazer) { grazers++; continue }
      nCells++; gsum += gen[i]; if (gen[i] > gmax) gmax = gen[i]
      if (this.trt[i] & HOOK) hookCells++
      const gh = this.genomeHash(i); geno.set(gh, (geno.get(gh) ?? 0) + 1)
      clades.add(this.clade[i])
    }
    const c: Census = {
      step: this.step, cells: nCells, seeds, grazers, bodies: b.roots.length,
      byClass: [0, 0, 0, 0, 0, 0, 0], bodiesByClass: [0, 0, 0, 0, 0, 0, 0],
      meanGen: nCells ? gsum / nCells : 0, maxGen: gmax, meanHeight: 0, maxHeight: 0, meanCanopyCells: 0,
      genotypes: geno.size, topShare: 0, clades: clades.size, canopyGapBorn: 0, gapFrac: 0, hookCells,
      speckGenomeShare: alive ? speckGeno / alive : 0,
    }
    let hsum = 0, gapCan = 0
    for (const r of b.roots) {
      const height = b.maxY[r] - b.minY[r] + 1, k = b.cls[r]
      hsum += height; if (height > c.maxHeight) c.maxHeight = height
      c.byClass[k] += b.cells[r]; c.bodiesByClass[k]++
      if (k === CLS.canopy && this.gapBorn[r]) gapCan++
    }
    c.meanHeight = b.roots.length ? hsum / b.roots.length : 0
    c.meanCanopyCells = c.bodiesByClass[CLS.canopy] ? c.byClass[CLS.canopy] / c.bodiesByClass[CLS.canopy] : 0
    let top = 0; for (const v of geno.values()) if (v > top) top = v
    c.topShare = nCells ? top / nCells : 0
    c.canopyGapBorn = c.bodiesByClass[CLS.canopy] ? gapCan / c.bodiesByClass[CLS.canopy] : 0
    let gaps = 0; const open = this.openFloor
    for (let x = 0; x < w; x++) if (this.lit[(this.h - 1) * w + x] >= open) gaps++
    c.gapFrac = gaps / w
    return c
  }

  /** Bit-level state hash for determinism checks. */
  stateHash(): number {
    let hsh = 2166136261
    const arrs: ArrayLike<number>[] = [this.kind, this.uid, this.par, this.mode, this.store, this.chg, this.age, this.nut, this.det, this.trt, this.gnm]
    for (const a of arrs) for (let i = 0; i < a.length; i++) hsh = Math.imul(hsh ^ a[i], 16777619)
    return hsh >>> 0
  }
}
