// vmbody: embodied micro-VMs and body-plan viruses. A local probe, not on the site.
//
// One cell per site on an n x n torus. Every cell runs a 24-byte circular tape for 12 cycles a step (every byte is a
// valid instruction), with four int8 registers, a mailbox per bond port and a lifetime `execMask` of the slots that
// ran and did something. Cells bond to neighbours; a body is a bonded component, found fresh each step. Bodies grow
// (GROW), share food (PUMP), talk (SEND_MAIL / READ_MAIL), step as one piece when enough of their cells vote
// (STEP_BODY), and cut bonds (SEVER). Nothing about "organisms" is declared.
//
// Matter is closed and integer: ground nutrient + detritus + cell store, exactly constant (`matterResidual() === 0`).
// Detritus turns back into nutrient slowly, and fast inside a few drifting fertile patches.
//
// Viruses are information only: a 3-byte element (m0, m1, m2) a cell may carry. In "plan" mode a virus can enter a
// cell only if (m0, m1) matches two consecutive tape slots that cell has actually executed with effect, compared on
// the instruction's motif (opcode plus its port or direction; register selects and LDI immediates do not count, and
// an immediate slot is never marked executed). In "coat" mode (the control) the same virus matches a neutral 16-bit
// coat the cell carries instead. An infected cell lives on, but half its GROW actions are hijacked: the growth matter
// goes to detritus and a spore carrying a slightly mutated virus lands nearby. Infected cells also leak extra upkeep.
// Viruses arise by capture: now and then a random cell's executed pair (or coat) becomes a new virus in that cell.
//
// Every pass reads start-of-pass snapshots and resolves conflicts by fixed rules (lowest key wins, contested body
// moves all fail), so the result does not depend on the order cells are visited (`reverse` checks this in tests).
// All randomness is a counter hash keyed on seed, stream, step and site; viral events use their own streams, so a
// world with viruses off is identical to the same world with viruses on until the first capture.

export type VirusMode = 'plan' | 'off' | 'coat'

export interface VmConfig {
  /** Side of the square world, in sites. */
  n: number
  seed: number
  /** Ground nutrient on every site at the start (the whole matter budget). */
  nut0: number
  /** Founder cells placed at the start. */
  founders: number
  /** Most nutrient a cell takes from its own site per step. */
  bite: number
  /** Upkeep per cell per step, in 256ths of a unit (paid to detritus). */
  upBase: number
  /** Extra upkeep per unbonded face (256ths): a lone cell pays 4x this, a cell inside a solid body none. */
  faceCost: number
  /** Matter a GROW moves from parent to daughter. */
  growCost: number
  /** A body at or above this many cells buds its daughters off unbonded, with a fresh random frame. */
  bodyCap: number
  /** Such a bud lands on the farthest empty site up to this many sites out along the growth direction (1 = adjacent). */
  budReach: number
  /** 1 = a cell may grow only into a site with no other body's cell beside it, and a thrown bud lands only on a site
   *  with no cell beside it, so bodies keep a gap between them. 0 = anywhere empty. */
  spacing: number
  /** A cell dies of age with chance 1 in this each step. */
  ageDen: number
  /** Cost of each executed physical op, in 256ths of a unit. */
  costPump: number
  costGrow: number
  costVote: number
  costSever: number
  costMail: number
  /** Body step cost per cell, in 256ths: for cells bonded along the step axis, and for the rest. */
  moveAligned: number
  moveCross: number
  /** Share of a body's cells (net votes, in 256ths of its size) needed to step. */
  voteShare: number
  /** Smallest body that can step at all (a lone cell cannot move when this is 2 or more). */
  moveMin: number
  /** Per-byte point mutation chance at GROW, in 65536ths (the coat uses the same rate). */
  mutByte: number
  /** 4-byte block duplication / rotation chance per GROW, in 256ths. */
  dupRate: number
  rotRate: number
  /** Nutrient spreads: each site sends about 4 * nut / 2^diffShift in all to its neighbours (below 2 = none). Same for detritus. */
  diffShift: number
  detDiffShift: number
  /** Detritus turning into nutrient per step, in 256ths: inside a fertile patch, and elsewhere. */
  rotFast: number
  rotSlow: number
  /** Fertile patches: count, radius, and steps per one-site drift (0 = fixed). */
  patches: number
  patchR: number
  patchDrift: number
  virus: VirusMode
  /** First capture step, then one capture every `captureEvery` steps (`captureBurst` at onset). */
  virusOnset: number
  captureEvery: number
  captureBurst: number
  /** Per-step chance (256ths) an infected neighbour passes the virus: across a bond, and on unbonded contact. */
  pBond: number
  pContact: number
  /** 1 in this of an infected cell's GROWs is hijacked into a spore (2 = half). */
  hijackDen: number
  /** Extra upkeep of an infected cell, 256ths. */
  leak: number
  /** Spores land within this many sites and wait this many steps. */
  sporeR: number
  sporeTtl: number
  /** Chance (256ths) per virus byte of one bit flip when a spore is made. */
  vMut: number
}

export const TAPE = 24
export const CYCLES = 12

export const OP = {
  NOP: 0, SENSE_FOOD: 1, SENSE_NEIGHBOR: 2, SENSE_LOAD: 3, READ_MAIL: 4, SEND_MAIL: 5, ADD: 6, SUB: 7,
  SKIP_IF_GT: 8, PUMP: 9, STEP_BODY: 10, GROW: 11, SEVER: 12, LDI: 13, JMP: 14, MOV: 15,
} as const
export const OP_NAMES = ['NOP', 'SENSE_FOOD', 'SENSE_NBR', 'SENSE_LOAD', 'READ_MAIL', 'SEND_MAIL', 'ADD', 'SUB',
  'SKIP_GT', 'PUMP', 'STEP_BODY', 'GROW', 'SEVER', 'LDI', 'JMP', 'MOV']
/** Ops whose `a` field is a port or direction (so it is part of the motif). */
const PORT_OP = new Uint8Array(16)
for (const o of [1, 2, 4, 5, 9, 10, 11, 12]) PORT_OP[o] = 1

/** The motif of a byte as an instruction: opcode, plus port/direction for port ops. What viruses match on. */
export function motif(b: number): number {
  const op = b & 15
  return PORT_OP[op] ? op | (b & 0x30) : op
}
export function motifName(m: number): string {
  const op = m & 15
  return PORT_OP[op] ? `${OP_NAMES[op]}.${'NESW'[(m >> 4) & 3]}` : OP_NAMES[op]
}

/** Assemble one instruction byte: op, a (port/dir/dest), c (register). */
export const ins = (op: number, a = 0, c = 0) => (op & 15) | ((a & 3) << 4) | ((c & 3) << 6)

/**
 * The founder: a chain grower. While its store is high (store / 2 > `grow`) it grows along its frame's E/W axis
 * (daughters start at slot 0), sniffs food east and west and votes to step towards the richer side (on a tie the west
 * vote, cast last, wins; frames are random per lineage, so this is no global drift), and shares an eighth of its store
 * with each bonded neighbour along the chain every loop. Slots 17..23 are spare NOPs.
 */
export function founderTape(grow = 20): Uint8Array {
  const t = new Uint8Array(TAPE)
  const code = [
    ins(OP.SENSE_LOAD, 0, 1), // 0  r0 = store >> 1
    ins(OP.LDI, 1), grow, //      1,2 r1 = grow threshold
    ins(OP.SKIP_IF_GT, 1, 0), //  3  if r1 > r0 skip the grow
    ins(OP.GROW, 1, 2), //        4  grow east, daughter starts at r2 (0)
    ins(OP.SKIP_IF_GT, 1, 0), //  5
    ins(OP.GROW, 3, 2), //        6  grow west
    ins(OP.SENSE_FOOD, 1, 3), //  7  r3 = food east - food here
    ins(OP.SKIP_IF_GT, 2, 3), //  8  if 0 > r3 skip
    ins(OP.STEP_BODY, 1), //      9  vote east
    ins(OP.SENSE_FOOD, 3, 3), //  10 r3 = food west - food here
    ins(OP.SKIP_IF_GT, 2, 3), //  11
    ins(OP.STEP_BODY, 3), //      12 vote west
    ins(OP.SENSE_LOAD, 0, 3), //  13 r0 = store >> 3
    ins(OP.PUMP, 1, 0), //        14 share east
    ins(OP.PUMP, 3, 0), //        15 share west
    ins(OP.JMP, 3, 3), //         16 back 1+3+12 = 16 -> slot 0
  ]
  t.set(code)
  return t
}

export function defaultConfig(seed = 1): VmConfig {
  return {
    n: 160, seed, nut0: 8, founders: 40, bite: 3, upBase: 8, faceCost: 20, growCost: 16, bodyCap: 12, budReach: 4,
    spacing: 1, ageDen: 600, costPump: 8, costGrow: 32, costVote: 2, costSever: 16, costMail: 4, moveAligned: 24,
    moveCross: 160, voteShare: 96, moveMin: 3, mutByte: 160, dupRate: 6, rotRate: 4,
    diffShift: 4, detDiffShift: 3, rotFast: 96, rotSlow: 1, patches: 5, patchR: 16, patchDrift: 24,
    virus: 'plan', virusOnset: 3000, captureEvery: 200, captureBurst: 8, pBond: 64, pContact: 160, hijackDen: 2,
    leak: 16, sporeR: 10, sporeTtl: 300, vMut: 48,
  }
}

const S = { // PRNG streams
  FOUNDER: 1, UPKEEP: 2, AGE: 3, GROWKEY: 4, MUT: 5, MOVE: 6, FIELD: 7, PATCH: 8,
  V_HIJACK: 101, V_SPORE: 102, V_CONTACT: 103, V_SPORE_HIT: 104, V_CAPTURE: 105, V_MUT: 106, V_LEAK: 107,
} as const

export function mix(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}

const wrap8 = (x: number) => (x << 24) >> 24
const clamp8 = (x: number) => (x > 127 ? 127 : x < -128 ? -128 : x)

export interface Census {
  step: number
  cells: number
  bodies: number
  multi: number
  meanBody: number
  infected: number
  spores: number
  signatures: number
  births: number
  deaths: number
  hijacks: number
  infections: number
  moves: number
  severs: number
  nut: number
  det: number
  store: number
  residual: number
}

export class VmWorld {
  readonly n: number
  readonly nn: number
  readonly cfg: VmConfig
  // fields
  readonly nut: Int32Array
  readonly det: Int32Array
  // cells (one per site)
  readonly alive: Uint8Array
  readonly store: Int32Array
  readonly tape: Uint8Array
  readonly regs: Int8Array
  readonly pc: Uint8Array
  readonly mailIn: Int8Array
  readonly mailNext: Int8Array
  readonly bonds: Uint8Array
  readonly rot: Uint8Array
  readonly execMask: Int32Array
  /** Lineage footprint: every slot this cell or its ancestors executed with effect (colour only, never infection). */
  readonly foot: Int32Array
  readonly virus: Int32Array
  readonly coat: Uint16Array
  readonly age: Int32Array
  /** Cosmetic per-step marks for drawing: bits 0..3 = pumped or mailed along that absolute direction. */
  readonly spark: Uint8Array
  readonly spore: Int32Array
  readonly sporeTtl: Int32Array
  /** Body root per site (lowest index in the bonded component), -1 when empty. Valid after a step. */
  readonly root: Int32Array
  readonly size: Int32Array
  step = 0
  total0 = 0
  /** Visit cells in reverse order (tests: results must not change). */
  reverse = false
  // running counts (since the last census read)
  births = 0
  deaths = 0
  hijacks = 0
  infections = 0
  moves = 0
  severs = 0
  captures = 0
  readonly nb: Int32Array
  private readonly seedMix: number
  // scratch
  private readonly pumpOut: Int32Array
  private readonly growDir: Int8Array
  private readonly growPc: Uint8Array
  private readonly growSlot: Int8Array
  private readonly vote: Int8Array
  private readonly sever: Uint8Array
  private readonly opCost: Int32Array
  private readonly votes: Int32Array
  private readonly moveDir: Int8Array
  private readonly stampA: Int32Array
  private readonly ownerA: Int32Array
  private readonly keyA: Uint32Array
  private readonly stampB: Int32Array
  private readonly ownerB: Int32Array
  private readonly keyB: Uint32Array
  private readonly virus0: Int32Array
  private readonly fertile: Uint8Array
  private patchKey = ''
  private readonly tmpN: Int32Array
  private readonly tmpD: Int32Array
  private readonly failA: Int32Array
  private readonly seenA: Int32Array
  private seenStamp = 0

  constructor(cfg: VmConfig, opts: { empty?: boolean } = {}) {
    this.cfg = { ...cfg }
    const n = (this.n = cfg.n), nn = (this.nn = n * n)
    this.nut = new Int32Array(nn).fill(cfg.nut0)
    this.det = new Int32Array(nn)
    this.alive = new Uint8Array(nn)
    this.store = new Int32Array(nn)
    this.tape = new Uint8Array(nn * TAPE)
    this.regs = new Int8Array(nn * 4)
    this.pc = new Uint8Array(nn)
    this.mailIn = new Int8Array(nn * 4)
    this.mailNext = new Int8Array(nn * 4)
    this.bonds = new Uint8Array(nn)
    this.rot = new Uint8Array(nn)
    this.execMask = new Int32Array(nn)
    this.foot = new Int32Array(nn)
    this.virus = new Int32Array(nn).fill(-1)
    this.coat = new Uint16Array(nn)
    this.age = new Int32Array(nn)
    this.spark = new Uint8Array(nn)
    this.spore = new Int32Array(nn).fill(-1)
    this.sporeTtl = new Int32Array(nn)
    this.root = new Int32Array(nn).fill(-1)
    this.size = new Int32Array(nn)
    this.pumpOut = new Int32Array(nn * 4)
    this.growDir = new Int8Array(nn).fill(-1)
    this.growPc = new Uint8Array(nn)
    this.growSlot = new Int8Array(nn)
    this.vote = new Int8Array(nn).fill(-1)
    this.sever = new Uint8Array(nn)
    this.opCost = new Int32Array(nn)
    this.votes = new Int32Array(nn * 4)
    this.moveDir = new Int8Array(nn).fill(-1)
    this.stampA = new Int32Array(nn).fill(-1)
    this.ownerA = new Int32Array(nn)
    this.keyA = new Uint32Array(nn)
    this.stampB = new Int32Array(nn).fill(-1)
    this.ownerB = new Int32Array(nn)
    this.keyB = new Uint32Array(nn)
    this.virus0 = new Int32Array(nn)
    this.fertile = new Uint8Array(nn)
    this.tmpN = new Int32Array(nn)
    this.tmpD = new Int32Array(nn)
    this.failA = new Int32Array(nn)
    this.seenA = new Int32Array(nn)
    this.seedMix = mix((cfg.seed >>> 0) + 0x9e3779b9)
    const nb = (this.nb = new Int32Array(nn * 4))
    for (let i = 0; i < nn; i++) {
      const x = i % n, y = (i / n) | 0
      nb[i * 4] = ((y + n - 1) % n) * n + x // N
      nb[i * 4 + 1] = y * n + ((x + 1) % n) // E
      nb[i * 4 + 2] = ((y + 1) % n) * n + x // S
      nb[i * 4 + 3] = y * n + ((x + n - 1) % n) // W
    }
    this.total0 = nn * cfg.nut0
    if (!opts.empty) {
      const ft = founderTape()
      for (let k = 0; k < cfg.founders; k++) {
        const i = this.h(S.FOUNDER, 0, k, 0) % nn
        if (this.alive[i]) continue
        const r = this.h(S.FOUNDER, 0, k, 1)
        this.placeCell(i, ft, { store: Math.min(cfg.nut0, this.nut[i]), rot: r & 3, coat: (r >>> 8) & 0xffff })
      }
    }
    this.updatePatches()
    this.computeBodies()
  }

  /** Counter hash: seed, stream, step, a, b. */
  h(stream: number, step: number, a: number, b: number): number {
    return mix(mix(mix(this.seedMix ^ Math.imul(stream, 0x9e3779b9)) + step) ^ Math.imul(a, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35))
  }

  /** Put a cell on an empty site, moving `store` matter from that site's nutrient (then detritus) into it. */
  placeCell(i: number, tape: ArrayLike<number>, o: { store?: number; rot?: number; coat?: number; pc?: number; bonds?: number } = {}) {
    if (this.alive[i]) throw new Error(`site ${i} is taken`)
    let need = o.store ?? this.cfg.growCost
    const a = Math.min(need, this.nut[i]); this.nut[i] -= a; need -= a
    const b = Math.min(need, this.det[i]); this.det[i] -= b; need -= b
    if (need > 0) throw new Error('not enough matter on the site for this cell')
    this.alive[i] = 1
    this.store[i] = (o.store ?? this.cfg.growCost)
    for (let k = 0; k < TAPE; k++) this.tape[i * TAPE + k] = (tape[k] ?? 0) & 255
    this.regs.fill(0, i * 4, i * 4 + 4)
    this.pc[i] = (o.pc ?? 0) % TAPE
    this.bonds[i] = 0
    this.rot[i] = (o.rot ?? 0) & 3
    this.execMask[i] = 0
    this.foot[i] = 0
    this.virus[i] = -1
    this.coat[i] = (o.coat ?? 0) & 0xffff
    this.age[i] = 0
    if (o.bonds) for (let d = 0; d < 4; d++) if (o.bonds & (1 << d)) this.bond(i, d)
  }

  /** Bond site i to its neighbour in absolute direction d (both must be cells). */
  bond(i: number, d: number) {
    const j = this.nb[i * 4 + d]
    if (!this.alive[i] || !this.alive[j]) throw new Error('bond needs two cells')
    this.bonds[i] |= 1 << d
    this.bonds[j] |= 1 << (d ^ 2)
  }

  /** Total matter now minus at the start, recounted from scratch. */
  matterResidual(): number {
    let t = 0
    for (let i = 0; i < this.nn; i++) {
      t += this.nut[i] + this.det[i] + this.store[i]
      if (!this.alive[i] && this.store[i] !== 0) return Number.NaN
    }
    return t - this.total0
  }

  // ---- bodies ------------------------------------------------------------------------------------------------------
  private find(i: number): number {
    const r = this.root
    while (r[i] !== i) { r[i] = r[r[i]]; i = r[i] }
    return i
  }
  /** Bonded components; each body's root is its lowest site index, whatever the visiting order. */
  computeBodies() {
    const { nn, alive, bonds, nb, root, size } = this
    for (let i = 0; i < nn; i++) root[i] = alive[i] ? i : -1
    for (let i = 0; i < nn; i++) {
      if (!alive[i]) continue
      const b = bonds[i]
      for (let d = 1; d <= 2; d++) { // E and S cover every bond once
        if (!(b & (1 << d))) continue
        const a = this.find(i), c = this.find(nb[i * 4 + d])
        if (a !== c) { if (a < c) root[c] = a; else root[a] = c }
      }
    }
    size.fill(0)
    for (let i = 0; i < nn; i++) if (alive[i]) { const r = this.find(i); root[i] = r; size[r]++ }
  }

  private updatePatches() {
    const { n, cfg } = this
    const shift = cfg.patchDrift > 0 ? Math.floor(this.step / cfg.patchDrift) : 0
    const centres: number[] = []
    for (let p = 0; p < cfg.patches; p++) {
      const h0 = this.h(S.PATCH, 0, p, 0), h1 = this.h(S.PATCH, 0, p, 1)
      const vx = (h1 % 3) - 1, vy = ((h1 >>> 4) % 3) - 1
      const sx = vx === 0 && vy === 0 ? 1 : vx
      const x = (((h0 % n) + sx * shift) % n + n) % n, y = ((((h0 >>> 12) % n) + vy * shift) % n + n) % n
      centres.push(x, y)
    }
    const key = centres.join(',')
    if (key === this.patchKey) return
    this.patchKey = key
    this.fertile.fill(0)
    const r = cfg.patchR, r2 = r * r
    for (let p = 0; p < centres.length; p += 2) {
      const cx = centres[p], cy = centres[p + 1]
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue
        this.fertile[(((cy + dy) % n + n) % n) * n + (((cx + dx) % n + n) % n)] = 1
      }
    }
  }
  isFertile(i: number) { return this.fertile[i] === 1 }

  /** Pay `c256` 256ths of a unit from cell i's store to detritus, with stochastic rounding. */
  private pay(i: number, c256: number, stream: number, salt: number) {
    if (c256 <= 0) return
    let u = c256 >> 8
    if ((this.h(stream, this.step, i, salt) & 255) < (c256 & 255)) u++
    const p = Math.min(u, this.store[i])
    this.store[i] -= p
    this.det[i] += p
  }

  // ---- the VM ------------------------------------------------------------------------------------------------------
  private runVM(i: number) {
    const { tape, regs, nb, alive, bonds, nut, cfg } = this
    const base = i * TAPE, rb = i * 4, rot = this.rot[i]
    let avail = this.store[i], pc = this.pc[i], mask = this.execMask[i]
    for (let cyc = 0; cyc < CYCLES; cyc++) {
      const b = tape[base + pc], op = b & 15, a = (b >> 4) & 3, c = (b >> 6) & 3
      const slot = pc
      pc = pc + 1 === TAPE ? 0 : pc + 1
      let eff = false
      const d = (a + rot) & 3, j = nb[i * 4 + d], bonded = (bonds[i] >> d) & 1
      switch (op) {
        case 0: break
        case 1: { const v = clamp8(nut[j] - nut[i]); eff = regs[rb + c] !== v; regs[rb + c] = v; break }
        case 2: {
          const v = !alive[j] ? 0 : bonded ? (this.virus[j] >= 0 ? 3 : 1) : 2
          eff = regs[rb + c] !== v; regs[rb + c] = v; break
        }
        case 3: { const v = Math.min(127, avail >> c); eff = regs[rb + a] !== v; regs[rb + a] = v; break }
        case 4: {
          const v = this.mailIn[rb + d]
          this.mailIn[rb + d] = 0
          eff = v !== 0 || regs[rb + c] !== 0
          regs[rb + c] = v; break
        }
        case 5: {
          const v = regs[rb + c]
          if (bonded && v !== 0) {
            this.mailNext[j * 4 + (d ^ 2)] = v
            this.spark[i] |= 1 << d
            this.opCost[i] += cfg.costMail
            eff = true
          }
          break
        }
        case 6: { const v = wrap8(regs[rb + a] + regs[rb + c]); eff = v !== regs[rb + a]; regs[rb + a] = v; break }
        case 7: { const v = wrap8(regs[rb + a] - regs[rb + c]); eff = v !== regs[rb + a]; regs[rb + a] = v; break }
        case 8: if (regs[rb + a] > regs[rb + c]) { pc = pc + 1 === TAPE ? 0 : pc + 1; eff = true } break
        case 9: {
          const v = regs[rb + c]
          if (bonded && v > 0 && avail > 1) {
            const amt = Math.min(v, avail - 1)
            avail -= amt
            this.pumpOut[i * 4 + d] += amt
            this.spark[i] |= 1 << d
            this.opCost[i] += cfg.costPump
            eff = true
          }
          break
        }
        case 10: this.vote[i] = d; this.opCost[i] += cfg.costVote; eff = true; break
        case 11:
          if (this.growDir[i] < 0 && !alive[j] && avail >= cfg.growCost + 1 && (!cfg.spacing || this.roomFor(j, this.root[i]))) {
            this.growDir[i] = d
            this.growPc[i] = ((regs[rb + c] % TAPE) + TAPE) % TAPE
            this.growSlot[i] = slot
            avail -= cfg.growCost
            this.opCost[i] += cfg.costGrow
          }
          break // marked executed only when the growth happens
        case 12:
          if (bonded) { this.sever[i] |= 1 << d; this.opCost[i] += cfg.costSever; eff = true }
          break
        case 13: {
          const v = wrap8(tape[base + pc])
          pc = pc + 1 === TAPE ? 0 : pc + 1
          eff = regs[rb + a] !== v; regs[rb + a] = v; break
        }
        case 14: pc = (slot + TAPE - (1 + a + 4 * c)) % TAPE; eff = true; break
        case 15: { const v = regs[rb + c]; eff = regs[rb + a] !== v; regs[rb + a] = v; break }
      }
      if (eff) mask |= 1 << slot
    }
    this.pc[i] = pc
    this.execMask[i] = mask
  }

  /** No cell of another body (root other than `r`; -2 = any cell at all) beside site t, from the start-of-step bodies. */
  private roomFor(t: number, r: number): boolean {
    for (let d = 0; d < 4; d++) {
      const u = this.nb[t * 4 + d]
      if (this.alive[u] && (r === -2 || this.root[u] !== r)) return false
    }
    return true
  }

  /** Does virus v (24-bit m0 | m1 << 8 | m2 << 16) match cell i? */
  matches(i: number, v: number): boolean {
    const m0 = motif(v & 255), m1 = motif((v >> 8) & 255)
    if (this.cfg.virus === 'coat') {
      const c = this.coat[i]
      return motif(c & 255) === m0 && motif(c >> 8) === m1
    }
    if (this.cfg.virus === 'off') return false
    const mask = this.execMask[i], base = i * TAPE
    for (let k = 0; k < TAPE; k++) {
      const k1 = k + 1 === TAPE ? 0 : k + 1
      if (!((mask >> k) & 1) || !((mask >> k1) & 1)) continue
      if (motif(this.tape[base + k]) === m0 && motif(this.tape[base + k1]) === m1) return true
    }
    return false
  }

  private mutateVirus(v: number, salt: number): number {
    const r = this.cfg.vMut
    for (let k = 0; k < 3; k++) {
      const h = this.h(S.V_MUT, this.step, salt, k)
      if ((h & 255) < r) v ^= 1 << (k * 8 + ((h >>> 8) & 7))
    }
    return v & 0xffffff
  }

  private moveCell(from: number, to: number) {
    this.alive[to] = 1; this.alive[from] = 0
    this.store[to] = this.store[from]; this.store[from] = 0
    this.tape.copyWithin(to * TAPE, from * TAPE, from * TAPE + TAPE)
    for (let k = 0; k < 4; k++) {
      this.regs[to * 4 + k] = this.regs[from * 4 + k]
      this.mailIn[to * 4 + k] = this.mailIn[from * 4 + k]; this.mailIn[from * 4 + k] = 0
      this.mailNext[to * 4 + k] = this.mailNext[from * 4 + k]; this.mailNext[from * 4 + k] = 0
    }
    this.pc[to] = this.pc[from]
    this.bonds[to] = this.bonds[from]; this.bonds[from] = 0
    this.rot[to] = this.rot[from]
    this.execMask[to] = this.execMask[from]
    this.foot[to] = this.foot[from]
    this.virus[to] = this.virus[from]; this.virus[from] = -1
    this.coat[to] = this.coat[from]
    this.age[to] = this.age[from]
    this.spark[to] = this.spark[from]; this.spark[from] = 0
    this.growDir[to] = -1; this.growDir[from] = -1
  }

  // ---- one step ----------------------------------------------------------------------------------------------------
  tick() {
    const { nn, cfg, alive, nb, store, root, size } = this
    const s = this.step
    const rev = this.reverse
    const at = (k: number) => (rev ? nn - 1 - k : k)
    this.computeBodies()
    this.spark.fill(0)
    this.pumpOut.fill(0)
    this.growDir.fill(-1)
    this.vote.fill(-1)
    this.sever.fill(0)
    this.opCost.fill(0)

    // 1. uptake from own site
    for (let i = 0; i < nn; i++) {
      if (!alive[i]) continue
      const t = Math.min(this.nut[i], cfg.bite)
      this.nut[i] -= t; store[i] += t
    }
    // 2. every cell runs its tape against the snapshot
    for (let k = 0; k < nn; k++) { const i = at(k); if (alive[i]) this.runVM(i) }
    // 3. pumps
    for (let i = 0; i < nn; i++) {
      if (!alive[i]) continue
      for (let d = 0; d < 4; d++) {
        const a = this.pumpOut[i * 4 + d]
        if (a) { store[i] -= a; store[nb[i * 4 + d]] += a }
      }
    }
    // 4. severs (both sides)
    for (let i = 0; i < nn; i++) {
      const sv = this.sever[i]
      if (!sv) continue
      for (let d = 0; d < 4; d++) if (sv & (1 << d) && this.bonds[i] & (1 << d)) {
        this.bonds[i] &= ~(1 << d); this.bonds[nb[i * 4 + d]] &= ~(1 << (d ^ 2)); this.severs++
      }
    }
    // 5. body steps: a body moves when net votes for one direction reach voteShare/256 of its cells and every target
    //    is empty or its own; bodies contesting a site all stay.
    this.votes.fill(0)
    this.moveDir.fill(-1)
    for (let i = 0; i < nn; i++) if (alive[i] && this.vote[i] >= 0) this.votes[root[i] * 4 + this.vote[i]]++
    let anyMove = false
    for (let i = 0; i < nn; i++) {
      if (!alive[i] || root[i] !== i) continue
      let best = -1, bestNet = 0
      for (let d = 0; d < 4; d++) {
        const net = this.votes[i * 4 + d] - this.votes[i * 4 + (d ^ 2)]
        if (net > bestNet) { bestNet = net; best = d }
      }
      if (best >= 0 && size[i] >= cfg.moveMin && bestNet * 256 >= cfg.voteShare * size[i]) { this.moveDir[i] = best; anyMove = true }
    }
    if (anyMove) {
      const fail = this.failA // body root -> failed this step (stamped by s+1)
      for (let i = 0; i < nn; i++) {
        if (!alive[i]) continue
        const r = root[i], d = this.moveDir[r]
        if (d < 0) continue
        const t = nb[i * 4 + d]
        if (alive[t] && root[t] !== r) fail[r] = s + 1
      }
      for (let k = 0; k < nn; k++) {
        const i = at(k)
        if (!alive[i]) continue
        const r = root[i], d = this.moveDir[r]
        if (d < 0 || fail[r] === s + 1) continue
        const t = nb[i * 4 + d]
        if (alive[t]) continue
        if (this.stampA[t] !== s) { this.stampA[t] = s; this.ownerA[t] = r }
        else if (this.ownerA[t] !== r) { fail[r] = s + 1; fail[this.ownerA[t]] = s + 1 }
      }
      // collect movers, then move them all (each body is disjoint, targets are empty or the body's own sites)
      const movers: number[] = []
      for (let i = 0; i < nn; i++) {
        if (!alive[i]) continue
        const r = root[i], d = this.moveDir[r]
        if (d >= 0 && fail[r] !== s + 1) movers.push(i)
      }
      if (movers.length) {
        const dirOf = (i: number) => this.moveDir[root[i]]
        // pay the step first (at the old site), anisotropic: cheaper when bonded along the axis
        for (const i of movers) {
          const d = dirOf(i)
          const along = (this.bonds[i] >> d) & 1 || (this.bonds[i] >> (d ^ 2)) & 1
          this.pay(i, along ? cfg.moveAligned : cfg.moveCross, S.MOVE, 0)
        }
        // move in an order that never overwrites a mover: cells whose target is not a mover first
        const dst = new Int32Array(movers.length)
        for (let k = 0; k < movers.length; k++) dst[k] = nb[movers[k] * 4 + dirOf(movers[k])]
        const order = movers.map((_, k) => k)
        const moved = new Uint8Array(movers.length)
        let left = movers.length
        // repeated sweeps: a mover can go when its target is empty (bodies are chains on a torus; a body that wraps the
        // whole ring would never free a target, so stop when a sweep moves nothing)
        while (left > 0) {
          let progress = 0
          for (const k of order) {
            if (moved[k]) continue
            if (alive[dst[k]]) continue
            const r = root[movers[k]]
            this.moveCell(movers[k], dst[k])
            root[dst[k]] = r; root[movers[k]] = -1
            moved[k] = 1; left--; progress++
          }
          if (!progress) break
        }
        this.moves += movers.length
      }
    }
    // 6. grow: lowest key wins a contested site; a moved cell's grow was cancelled by moveCell
    for (let k = 0; k < nn; k++) {
      const i = at(k)
      if (!alive[i] || this.growDir[i] < 0) continue
      const t = nb[i * 4 + this.growDir[i]]
      if (alive[t]) { this.growDir[i] = -1; continue }
      const key = this.h(S.GROWKEY, s, i, 0)
      if (this.stampB[t] !== s || key < this.keyB[t] || (key === this.keyB[t] && i < this.ownerB[t])) {
        this.stampB[t] = s; this.keyB[t] = key; this.ownerB[t] = i
      }
    }
    const launches: number[] = [], parents: number[] = []
    for (let i = 0; i < nn; i++) {
      if (!alive[i] || this.growDir[i] < 0) continue
      const d = this.growDir[i], t = nb[i * 4 + d]
      if (this.ownerB[t] !== i || this.stampB[t] !== s || alive[t]) continue
      if (store[i] < cfg.growCost + 1) continue
      this.execMask[i] |= 1 << this.growSlot[i]
      if (this.virus[i] >= 0 && this.h(S.V_HIJACK, s, i, 0) % cfg.hijackDen === 0) {
        store[i] -= cfg.growCost; this.det[i] += cfg.growCost
        launches.push(i)
        this.hijacks++
        continue
      }
      parents.push(i)
    }
    // buds of full bodies are thrown out along d: farthest site within reach that is empty and no growth claimed;
    // lowest key wins a contested landing, a loser lands on its own claimed site
    const land = new Int32Array(parents.length)
    const BUD = s + 0x20000000
    for (let k = 0; k < parents.length; k++) {
      const i = parents[k], d = this.growDir[i], t = nb[i * 4 + d]
      land[k] = t
      if (size[root[i]] < cfg.bodyCap) continue
      let far = t
      for (let q = 1; q < cfg.budReach; q++) {
        const u = nb[far * 4 + d]
        if (alive[u] || this.stampB[u] === s) break
        far = u
      }
      if (cfg.spacing) while (far !== t && !this.roomFor(far, -2)) far = nb[far * 4 + (d ^ 2)]
      land[k] = far
      if (far === t) continue
      const key = this.h(S.GROWKEY, s, i, 1)
      if (this.stampA[far] !== BUD || key < this.keyA[far] || (key === this.keyA[far] && i < this.ownerA[far])) {
        this.stampA[far] = BUD; this.keyA[far] = key; this.ownerA[far] = i
      }
    }
    for (let k = 0; k < parents.length; k++) {
      const i = parents[k], d = this.growDir[i], t = nb[i * 4 + d]
      let at2 = land[k]
      if (at2 !== t && this.ownerA[at2] !== i) at2 = t
      this.birth(i, at2, d, size[root[i]] >= cfg.bodyCap)
    }
    // 6b. hijacked growth becomes spores: lowest key wins a landing site; an occupied spore site keeps its spore
    if (launches.length) {
      const R = cfg.sporeR, span = 2 * R + 1, n = this.n
      const land = launches.map((i) => {
        const h = this.h(S.V_SPORE, s, i, 0)
        const dx = (h % span) - R, dy = ((h >>> 8) % span) - R
        const x = i % n, y = (i / n) | 0
        return (((y + dy) % n + n) % n) * n + (((x + dx) % n + n) % n)
      })
      for (let k = 0; k < launches.length; k++) {
        const t = land[k], key = this.h(S.V_SPORE, s, launches[k], 1)
        if (this.spore[t] >= 0) continue
        if (this.stampA[t] !== s + 0x40000000 || key < this.keyA[t]) { this.stampA[t] = s + 0x40000000; this.keyA[t] = key; this.ownerA[t] = launches[k] }
      }
      for (let k = 0; k < launches.length; k++) {
        const t = land[k], i = launches[k]
        if (this.spore[t] >= 0 || this.stampA[t] !== s + 0x40000000 || this.ownerA[t] !== i) continue
        this.spore[t] = this.mutateVirus(this.virus[i], i)
        this.sporeTtl[t] = cfg.sporeTtl
      }
    }
    // 7. upkeep, op costs, infected leak
    for (let i = 0; i < nn; i++) {
      if (!alive[i]) continue
      const b = this.bonds[i], free = 4 - ((b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1) + ((b >> 3) & 1))
      this.pay(i, cfg.upBase + cfg.faceCost * free + this.opCost[i], S.UPKEEP, 0)
      if (this.virus[i] >= 0) this.pay(i, cfg.leak, S.V_LEAK, 0)
      this.age[i]++
    }
    // 8. infection (viruses on only)
    if (cfg.virus !== 'off') this.infect()
    // 9. deaths: starved or old
    for (let i = 0; i < nn; i++) {
      if (!alive[i]) continue
      if (store[i] > 0 && this.h(S.AGE, s, i, 0) % cfg.ageDen !== 0) continue
      this.det[i] += store[i]; store[i] = 0
      alive[i] = 0; this.virus[i] = -1
      const b = this.bonds[i]
      for (let d = 0; d < 4; d++) if (b & (1 << d)) this.bonds[nb[i * 4 + d]] &= ~(1 << (d ^ 2))
      this.bonds[i] = 0
      for (let d = 0; d < 4; d++) { this.mailIn[i * 4 + d] = 0; this.mailNext[i * 4 + d] = 0 }
      this.deaths++
    }
    // 10. fields
    this.updatePatches()
    this.fields()
    // 11. mail: new mail replaces old in that slot
    for (let k = 0; k < nn * 4; k++) if (this.mailNext[k]) { this.mailIn[k] = this.mailNext[k]; this.mailNext[k] = 0 }
    this.step++
    this.computeBodies()
  }

  /** Daughter of i on site t; bonded to i across d unless it is a bud of a full body (then a fresh random frame). */
  private birth(i: number, t: number, d: number, bud: boolean) {
    const { cfg, store } = this
    const s = this.step
    store[i] -= cfg.growCost
    this.alive[t] = 1
    store[t] = cfg.growCost
    const pb = i * TAPE, db = t * TAPE
    for (let k = 0; k < TAPE; k++) this.tape[db + k] = this.tape[pb + k]
    // point mutations
    for (let k = 0; k < TAPE; k++) {
      const h = this.h(S.MUT, s, i, k)
      if ((h & 0xffff) < cfg.mutByte) this.tape[db + k] ^= 1 << ((h >>> 16) & 7)
    }
    const hm = this.h(S.MUT, s, i, 100)
    if ((hm & 255) < cfg.dupRate) { // copy a 4-byte block over another place (reuse a working subroutine)
      const src = (hm >>> 8) % TAPE, dst = (hm >>> 16) % TAPE
      const blk = [0, 1, 2, 3].map((q) => this.tape[db + ((src + q) % TAPE)])
      for (let q = 0; q < 4; q++) this.tape[db + ((dst + q) % TAPE)] = blk[q]
    }
    const hr = this.h(S.MUT, s, i, 101)
    if ((hr & 255) < cfg.rotRate) { // rotate a 4-byte block by one byte
      const at = (hr >>> 8) % TAPE
      const blk = [0, 1, 2, 3].map((q) => this.tape[db + ((at + q) % TAPE)])
      for (let q = 0; q < 4; q++) this.tape[db + ((at + q) % TAPE)] = blk[(q + 1) & 3]
    }
    let coat = this.coat[i]
    for (let k = 0; k < 2; k++) {
      const h = this.h(S.MUT, s, i, 200 + k)
      if ((h & 0xffff) < cfg.mutByte) coat ^= 1 << (k * 8 + ((h >>> 16) & 7))
    }
    this.coat[t] = coat
    this.regs.fill(0, t * 4, t * 4 + 4)
    this.pc[t] = this.growPc[i]
    this.rot[t] = this.rot[i]
    this.execMask[t] = 0
    this.foot[t] = this.foot[i] | this.execMask[i]
    this.virus[t] = -1
    this.age[t] = 0
    this.bonds[t] = 0
    for (let q = 0; q < 4; q++) { this.mailIn[t * 4 + q] = 0; this.mailNext[t * 4 + q] = 0 }
    if (!bud) {
      this.bonds[i] |= 1 << d; this.bonds[t] |= 1 << (d ^ 2)
      this.root[t] = this.root[i]
    } else {
      this.rot[t] = this.h(S.MUT, s, i, 300) & 3
      this.root[t] = t
    }
    this.births++
  }

  private infect() {
    const { nn, cfg, alive, nb } = this
    const s = this.step
    const v0 = this.virus0
    v0.set(this.virus)
    // capture: a random cell's executed pair (or coat) becomes a virus in that cell
    if (s >= cfg.virusOnset && (s - cfg.virusOnset) % cfg.captureEvery === 0) {
      const count = s === cfg.virusOnset ? cfg.captureBurst : 1
      for (let q = 0; q < count; q++) this.capture(q)
    }
    // contact: pull from infected neighbours in the snapshot, fixed direction order
    for (let i = 0; i < nn; i++) {
      if (!alive[i] || v0[i] >= 0) continue
      for (let d = 0; d < 4; d++) {
        const j = nb[i * 4 + d]
        if (!alive[j] || v0[j] < 0) continue
        const p = (this.bonds[i] >> d) & 1 ? cfg.pBond : cfg.pContact
        if ((this.h(S.V_CONTACT, s, i, d) & 255) >= p) continue
        if (this.matches(i, v0[j])) { this.virus[i] = v0[j]; this.infections++; break }
      }
    }
    // spores: each tries its own site or one neighbour; lowest key wins a target; spores age out
    for (let t = 0; t < nn; t++) {
      if (this.spore[t] < 0) continue
      const h = this.h(S.V_SPORE_HIT, s, t, 0)
      const q = h % 5, c = q === 4 ? t : nb[t * 4 + q]
      if (alive[c] && this.virus[c] < 0 && this.matches(c, this.spore[t])) {
        const key = h >>> 3
        if (this.stampB[c] !== s + 0x40000000 || key < this.keyB[c] || (key === this.keyB[c] && t < this.ownerB[c])) {
          this.stampB[c] = s + 0x40000000; this.keyB[c] = key; this.ownerB[c] = t
        }
      }
    }
    for (let t = 0; t < nn; t++) {
      if (this.spore[t] < 0) continue
      const h = this.h(S.V_SPORE_HIT, s, t, 0)
      const q = h % 5, c = q === 4 ? t : nb[t * 4 + q]
      if (alive[c] && this.stampB[c] === s + 0x40000000 && this.ownerB[c] === t && this.virus[c] < 0) {
        this.virus[c] = this.spore[t]; this.spore[t] = -1; this.infections++; continue
      }
      if (--this.sporeTtl[t] <= 0) this.spore[t] = -1
    }
  }

  private capture(q: number) {
    const { nn, alive } = this
    const s = this.step
    const h = this.h(S.V_CAPTURE, s, q, 0)
    const start = h % nn
    for (let k = 0; k < nn; k++) {
      const i = (start + k) % nn
      if (!alive[i] || this.virus[i] >= 0) continue
      let m0 = -1, m1 = -1
      if (this.cfg.virus === 'coat') { m0 = this.coat[i] & 255; m1 = this.coat[i] >> 8 }
      else {
        const mask = this.execMask[i], pairs: number[] = []
        for (let p = 0; p < TAPE; p++) if ((mask >> p) & 1 && (mask >> ((p + 1) % TAPE)) & 1) pairs.push(p)
        if (!pairs.length) continue
        const p = pairs[this.h(S.V_CAPTURE, s, q, 1) % pairs.length]
        m0 = this.tape[i * TAPE + p]; m1 = this.tape[i * TAPE + ((p + 1) % TAPE)]
      }
      const tag = this.h(S.V_CAPTURE, s, q, 2) & 255
      this.virus[i] = m0 | (m1 << 8) | (tag << 16)
      this.captures++
      return
    }
  }

  private fields() {
    const { nn, cfg, nut, det } = this
    const s = this.step
    // detritus -> nutrient (stochastic rounding keyed per site)
    for (let i = 0; i < nn; i++) {
      const d = det[i]
      if (!d) continue
      const r = this.fertile[i] ? cfg.rotFast : cfg.rotSlow
      const x = d * r + (this.h(S.FIELD, s, i, 0) & 255)
      const c = Math.min(d, x >> 8)
      det[i] -= c; nut[i] += c
    }
    // spreading, from a snapshot: each site sends v >> shift to each neighbour
    this.spread(nut, cfg.diffShift, this.tmpN, 1)
    this.spread(det, cfg.detDiffShift, this.tmpD, 2)
  }
  /**
   * Spreading from a snapshot with stochastic rounding, exactly conserving: a site holding v sends
   * T = (4v + r) >> shift units in all (r uniform below 2^shift, so T <= v for shift >= 2 and E[T] = 4v / 2^shift),
   * T >> 2 to every neighbour and the T & 3 left over to consecutive neighbours from a random start.
   */
  private spread(f: Int32Array, shift: number, tmp: Int32Array, stream: number) {
    if (shift < 2) return
    const { nn, nb } = this
    const s = this.step, m = (1 << shift) - 1
    tmp.set(f)
    for (let i = 0; i < nn; i++) {
      const v = tmp[i]
      if (!v) continue
      const h = this.h(S.FIELD, s, i, stream)
      const T = (4 * v + (h & m)) >> shift
      if (!T) continue
      f[i] -= T
      const each = T >> 2
      let rem = T & 3
      const d0 = (h >>> 16) & 3
      for (let q = 0; q < 4; q++) {
        const d = (d0 + q) & 3
        f[nb[i * 4 + d]] += each + (rem > 0 ? 1 : 0)
        if (rem > 0) rem--
      }
    }
  }

  // ---- reading the world --------------------------------------------------------------------------------------------
  /** Executed-bytecode signature of cell i: a hash of the motifs at the slots it has executed (0 if none). */
  signature(i: number): number {
    const mask = this.execMask[i] | this.foot[i]
    if (!mask) return 0
    let h = 0x811c9dc5
    for (let k = 0; k < TAPE; k++) if ((mask >> k) & 1) h = mix(h ^ ((k << 8) | motif(this.tape[i * TAPE + k])))
    return h || 1
  }

  /** A FNV-ish hash of the whole dynamic state (for determinism tests). */
  stateHash(): number {
    let h = 0x811c9dc5 ^ this.step
    const eat = (a: ArrayLike<number>) => { for (let k = 0; k < a.length; k++) h = Math.imul(h ^ (a[k] & 0xffffffff), 16777619) >>> 0 }
    eat(this.nut); eat(this.det); eat(this.alive); eat(this.store); eat(this.tape); eat(this.regs); eat(this.pc)
    eat(this.mailIn); eat(this.bonds); eat(this.rot); eat(this.execMask); eat(this.foot); eat(this.virus); eat(this.coat); eat(this.spore)
    return h >>> 0
  }

  census(): Census {
    const { nn, alive, root } = this
    let cells = 0, bodies = 0, multi = 0, multiCells = 0, infected = 0, spores = 0, nut = 0, det = 0, store = 0
    const sigs = new Set<number>()
    for (let i = 0; i < nn; i++) {
      nut += this.nut[i]; det += this.det[i]; store += this.store[i]
      if (this.spore[i] >= 0) spores++
      if (!alive[i]) continue
      cells++
      if (this.virus[i] >= 0) infected++
      sigs.add(this.signature(i))
      if (root[i] === i) { bodies++; if (this.size[i] > 1) { multi++; multiCells += this.size[i] } }
    }
    const c: Census = {
      step: this.step, cells, bodies, multi, meanBody: multi ? multiCells / multi : 0, infected, spores, signatures: sigs.size,
      births: this.births, deaths: this.deaths, hijacks: this.hijacks, infections: this.infections, moves: this.moves,
      severs: this.severs, nut, det, store, residual: nut + det + store - this.total0,
    }
    this.births = this.deaths = this.hijacks = this.infections = this.moves = this.severs = 0
    return c
  }

  /** Bodies of at least `min` cells as relative cell coordinates (unwrapped along bonds). */
  bodyCells(min = 2): { root: number; cells: number[][] }[] {
    const { nn, alive, root, size, nb } = this
    const out: { root: number; cells: number[][] }[] = []
    const seen = this.seenA
    const stamp = ++this.seenStamp
    for (let r = 0; r < nn; r++) {
      if (!alive[r] || root[r] !== r || size[r] < min) continue
      const cells: number[][] = [[0, 0]]
      const queue = [r]
      const pos = new Map<number, number[]>([[r, [0, 0]]])
      seen[r] = stamp
      while (queue.length) {
        const i = queue.pop()!
        const [x, y] = pos.get(i)!
        for (let d = 0; d < 4; d++) {
          if (!(this.bonds[i] & (1 << d))) continue
          const j = nb[i * 4 + d]
          if (seen[j] === stamp) continue
          seen[j] = stamp
          const p = [x + (d === 1 ? 1 : d === 3 ? -1 : 0), y + (d === 2 ? 1 : d === 0 ? -1 : 0)]
          pos.set(j, p); cells.push(p); queue.push(j)
        }
      }
      out.push({ root: r, cells })
    }
    return out
  }
}

/** Canonical key of a set of cells under the 8 rotations/reflections, plus the canonical cells themselves. */
export function canonicalShape(cells: number[][]): { key: string; cells: number[][] } {
  let best: { key: string; cells: number[][] } | null = null
  for (let t = 0; t < 8; t++) {
    const m = cells.map(([x, y]) => {
      let a = x, b = y
      if (t & 4) a = -a
      if (t & 1) [a, b] = [b, -a]
      if (t & 2) { a = -a; b = -b }
      return [a, b]
    })
    let mx = Infinity, my = Infinity
    for (const [a, b] of m) { if (a < mx) mx = a; if (b < my) my = b }
    const norm = m.map(([a, b]) => [a - mx, b - my]).sort((p, q) => p[1] - q[1] || p[0] - q[0])
    const key = norm.map(([a, b]) => `${a}.${b}`).join(' ')
    if (!best || key < best.key) best = { key, cells: norm }
  }
  return best!
}

export interface ShapeCount { key: string; cells: number[][]; count: number; size: number; infected: number; sig: number }

/** The most common body shapes (at least `min` cells), most frequent first. */
export function topShapes(w: VmWorld, k = 5, min = 3): ShapeCount[] {
  const m = new Map<string, ShapeCount>()
  for (const b of w.bodyCells(min)) {
    const c = canonicalShape(b.cells)
    let e = m.get(c.key)
    if (!e) { e = { key: c.key, cells: c.cells, count: 0, size: c.cells.length, infected: 0, sig: w.signature(b.root) }; m.set(c.key, e) }
    e.count++
    if (w.virus[b.root] >= 0) e.infected++
  }
  return [...m.values()].sort((a, b) => b.count - a.count || b.size - a.size || (a.key < b.key ? -1 : 1)).slice(0, k)
}

/** Most common virus motifs (m0 m1) among infected cells. */
export function virusMotifs(w: VmWorld, k = 4): { pair: string; count: number }[] {
  const m = new Map<string, number>()
  for (let i = 0; i < w.nn; i++) {
    const v = w.virus[i]
    if (!w.alive[i] || v < 0) continue
    const key = w.cfg.virus === 'coat' ? `coat ${(v & 0xffff).toString(16)}` : `${motifName(motif(v & 255))} ${motifName(motif((v >> 8) & 255))}`
    m.set(key, (m.get(key) ?? 0) + 1)
  }
  return [...m.entries()].map(([pair, count]) => ({ pair, count })).sort((a, b) => b.count - a.count).slice(0, k)
}
