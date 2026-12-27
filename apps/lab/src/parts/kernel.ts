/**
 * Parts world (exploratory probe, 2026-12-16): bodies built from heritable parts, where the arrangement of the parts
 * decides what a body can eat. No cell kind is given a diet.
 *
 * A body is a set of bonded cells on a square torus, grown one cell at a time by running its program: a list of
 * instructions of any length that walks a cursor and lays down parts. A daughter gets a copy of the program, and a copy
 * error can change an instruction, add one, drop one or repeat a stretch, so a lineage can gain a part.
 *
 * There are two parts. A plain cell takes food. A motor pushes the body and takes none. Three ways of feeding come from
 * where the cells are, not from what they are called:
 *  - ground food is taken by a plain cell from its own tile, so a body has to be where the food lands;
 *  - drift food moves with a current and slides around whatever it meets. A packet is slowed on the step a cell stops
 *    it, and a plain cell beside a slowed packet takes a sip. A packet that cannot go on or slide off (a pocket that
 *    opens up-current) stays until it is eaten, so one cell gets a sip, a wall a few, a cup the whole packet;
 *  - a foreign cell with three or four of its sides against one body is gripped, and that body takes from its store.
 *    Only a notch one tile wide can grip, and only something one tile wide fits in it.
 *
 * Matter is closed: ground + drift + stores + the matter cells are made of + one reservoir is the same at every step.
 * All arithmetic is on integers and every random draw is a hash of (seed, step, place, channel).
 *
 * Unlike the jar and Roam, a body here is a record the program keeps (cells are only shed newest first, so a body
 * never falls in two). The probe asks what heritable parts do once bodies are given, not where bodies come from.
 */

export const OP_PLAIN = 0;
export const OP_MOTOR = 1;
export const OP_NOSE = 2;
export const OP_RIGHT = 3;
export const OP_LEFT = 4;
export const OP_PUSH = 5;
export const OP_POP = 6;
export const OP_NOP = 7;
export const OPS = 8;
/** One letter per instruction, for printing a program: P plain, M motor, N nose motor, > and < turns, ( ) branch, . idle. */
export const OP_LETTERS = 'PMN><().';

export const KIND_PLAIN = 1;
/** A motor that always pushes. */
export const KIND_MOTOR = 2;
/** A motor that pushes only when ground scent is stronger ahead of it than behind. */
export const KIND_NOSE = 3;

export const CH_GROUND = 0;
export const CH_DRIFT = 1;
export const CH_GRIP = 2;
export const CHANNEL_NAMES = ['ground', 'drift', 'grip'] as const;

const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];
const MAX_STACK = 8;

export interface PartsConfig {
  size: number;
  seed: number;
  /** Total matter in the world. */
  matter: number;
  /** Matter a cell is made of. */
  cell: number;
  /** Store a new body starts with. */
  birthStore: number;
  /** Store a body keeps back per cell before it builds or buds. */
  reserve: number;
  /** Most a plain cell takes from its own tile in a step. */
  bite: number;
  /** What a plain cell takes per step from a slowed drift packet on a tile beside it. */
  sip: number;
  /** What a body takes per step through each of its sides against a gripped cell. */
  drain: number;
  /** Upkeep per cell and per side open to the world, in 256ths of a unit per step. */
  leakCell: number;
  leakSide: number;
  /** What a motor pays each step it pushes, in 256ths. */
  motorCost: number;
  /** Chance in 256ths that one motor moves a body one tile wide by one tile; divided by the body's width across its path. */
  moveGain: number;
  /** A body dies of wear with chance 1/life per step. */
  life: number;
  /** Chance in 256ths that a daughter's program differs from her mother's. */
  mut: number;
  /** Longest program and largest body. */
  maxProgram: number;
  maxCells: number;
  /** How far from the mother a daughter may be put. */
  spore: number;
  /** Share of food that enters as drift, in 256ths; the rest falls as ground patches. */
  driftShare: number;
  /** Matter in one ground patch and its radius. */
  patchFood: number;
  patchRadius: number;
  /** Matter in one drift packet and packets in one band. */
  packet: number;
  band: number;
  /** A drift packet returns to the reservoir with chance 1/driftLife per step. */
  driftLife: number;
  /** Each step, this many tiles in 65,536 give their ground food back to the reservoir. */
  groundLoss: number;
  /** Most food events per step. */
  emitMax: number;
  /** No body buds (for the fixed-shape assay). */
  noBirth?: boolean;
  /** Control: a daughter's program is shuffled, keeping its instructions and losing their order. */
  scramble?: boolean;
  /** Control: nothing is gripped. */
  noGrip?: boolean;
  /**
   * Follow-up rule (absent by default, so the first run replays unchanged): drift on a tile a body moves onto is washed
   * back to the reservoir instead of being eaten or dropped, so nothing is fed by moving through food.
   */
  noSweep?: boolean;
  /** Follow-up rule (absent by default): a body sips drift only when it has not moved for this many steps. */
  still?: number;
  /**
   * Tape probe (absent by default, so every earlier run replays unchanged): a whole number mixed into the copy-error
   * draws only, which are whether a daughter's program differs and what the error is. No other draw reads it.
   */
  copySalt?: number;
}

/** The whole state of a world, as plain copies. `PartsWorld.restore` reads it back exactly. */
export interface PartsSnapshot {
  step: number;
  reservoir: number;
  nextId: number;
  births: number;
  deaths: number;
  ground: Int32Array;
  drift: Int32Array;
  scent: Int32Array;
  slowed: Uint8Array;
  /** Living bodies in the order the world steps them. */
  bodies: Body[];
}

const copyBody = (b: Body): Body => ({
  ...b, cells: b.cells.slice(), kinds: b.kinds.slice(), program: b.program.slice(), stack: b.stack.slice(),
  intake: [b.intake[0], b.intake[1], b.intake[2]], undo: b.undo.map((u) => ({ ...u, stack: u.stack.slice() })),
});

export function defaultPartsConfig(seed = 1): PartsConfig {
  return {
    size: 64, seed, matter: 64 * 64 * 6, cell: 24, birthStore: 30, reserve: 3, bite: 3, sip: 2, drain: 3,
    leakCell: 14, leakSide: 4, motorCost: 10, moveGain: 128, life: 3000, mut: 26, maxProgram: 48, maxCells: 32,
    spore: 5, driftShare: 128, patchFood: 96, patchRadius: 2, packet: 10, band: 6, driftLife: 160, groundLoss: 24, emitMax: 6,
  };
}

export interface Body {
  id: number;
  parent: number;
  /** The founder this body descends from. */
  line: number;
  born: number;
  /** Tiles, in the order built. */
  cells: number[];
  kinds: number[];
  /** Cursor state before each cell was built, so a shed cell can be grown again: pc, tile, facing, stack. */
  undo: { pc: number; at: number; dir: number; stack: number[] }[];
  program: Uint8Array;
  pc: number;
  at: number;
  dir: number;
  stack: number[];
  wait: number;
  store: number;
  /** Lifetime intake by channel. */
  intake: [number, number, number];
  /** Shape when the program first ran out, and the mother's, for the heredity readout. */
  adultShape: string | null;
  motherShape: string | null;
  /** True when this body's program is an exact copy of its mother's. */
  exact: boolean;
  buds: number;
  /** The step this body last moved (its birth step until it does). Read only by the `still` rule. */
  moved: number;
}

/** A 32-bit hash of four whole numbers. */
export function hash4(a: number, b: number, c: number, d: number): number {
  let h = (a | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (b | 0), 0x85ebca6b); h ^= h >>> 15;
  h = Math.imul(h ^ (c | 0), 0xc2b2ae35); h ^= h >>> 13;
  h = Math.imul(h ^ (d | 0), 0x27d4eb2f); h ^= h >>> 16;
  h = Math.imul(h, 0x165667b1); h ^= h >>> 15;
  return h >>> 0;
}

export const programText = (p: ArrayLike<number>): string => Array.from(p, (op) => OP_LETTERS[op % OPS]).join('');
export const programFrom = (text: string): Uint8Array => Uint8Array.from(text, (ch) => {
  const op = OP_LETTERS.indexOf(ch);
  if (op < 0) throw new Error(`parts: unknown instruction "${ch}"`);
  return op;
});

/**
 * A daughter's copy of a program with one error: an instruction changed, added, dropped, or a stretch of up to four
 * repeated in place. `r` supplies the random draws.
 */
export function mutateProgram(p: Uint8Array, maxLen: number, r: (k: number) => number): Uint8Array {
  const kind = r(0) % 4;
  const n = p.length;
  if (kind === 0 && n > 0) {
    const out = p.slice();
    out[r(1) % n] = r(2) % OPS;
    return out;
  }
  if (kind === 2 && n > 1) {
    const i = r(1) % n;
    return Uint8Array.from([...p.slice(0, i), ...p.slice(i + 1)]);
  }
  if (kind === 3 && n > 0) {
    const i = r(1) % n;
    const len = Math.min(1 + (r(2) % 4), n - i, maxLen - n);
    if (len > 0) return Uint8Array.from([...p.slice(0, i + len), ...p.slice(i, i + len), ...p.slice(i + len)]);
  }
  if (n >= maxLen) return p.slice();
  const i = r(1) % (n + 1);
  return Uint8Array.from([...p.slice(0, i), r(2) % OPS, ...p.slice(i)]);
}

export interface PartsCensus {
  step: number;
  bodies: number;
  cells: number;
  ground: number;
  drift: number;
  stores: number;
  reservoir: number;
  /** Total matter minus the configured total: 0 when the books balance. */
  residual: number;
  births: number;
  deaths: number;
}

export class PartsWorld {
  readonly cfg: PartsConfig;
  readonly n: number;
  step = 0;
  readonly ground: Int32Array;
  drift: Int32Array;
  private driftNext: Int32Array;
  /** 1 where the packet on a tile was stopped by a cell this step. */
  readonly slowed: Uint8Array;
  private readonly slowedBefore: Uint8Array;
  scent: Int32Array;
  private scentNext: Int32Array;
  /** Body id on each tile, 0 when empty. */
  readonly owner: Int32Array;
  readonly kind: Uint8Array;
  reservoir: number;
  bodies: Body[] = [];
  private byId = new Map<number, Body>();
  private nextId = 1;
  births = 0;
  deaths = 0;
  /** Called when a body dies or is still alive at a readout, for lifetime tallies. */
  onDeath: ((b: Body, step: number) => void) | null = null;
  /** Called when a body's program first runs out. */
  onAdult: ((b: Body, step: number) => void) | null = null;

  constructor(cfg: PartsConfig) {
    if (cfg.size < 8 || cfg.size > 1024) throw new Error('parts: size must be 8 to 1024');
    if (cfg.cell < 1 || cfg.birthStore < 1 || cfg.matter < 1) throw new Error('parts: cell, birthStore and matter must be positive');
    if (cfg.copySalt !== undefined && !(Number.isInteger(cfg.copySalt) && cfg.copySalt >= 0 && cfg.copySalt <= 0xffffffff)) throw new Error('parts: copySalt must be a whole number from 0 to 4,294,967,295');
    this.cfg = cfg;
    this.n = cfg.size * cfg.size;
    this.ground = new Int32Array(this.n);
    this.drift = new Int32Array(this.n);
    this.driftNext = new Int32Array(this.n);
    this.slowed = new Uint8Array(this.n);
    this.slowedBefore = new Uint8Array(this.n);
    this.scent = new Int32Array(this.n);
    this.scentNext = new Int32Array(this.n);
    this.owner = new Int32Array(this.n);
    this.kind = new Uint8Array(this.n);
    this.reservoir = cfg.matter;
  }

  private rnd(place: number, channel: number): number { return hash4(this.cfg.seed, this.step, place, channel); }
  /** The copy-error draws. Without `copySalt` this is `rnd`; with it, the same draw from a seed mixed with the salt. */
  private rndCopy(place: number, channel: number): number {
    const salt = this.cfg.copySalt;
    return salt === undefined ? this.rnd(place, channel) : hash4(hash4(this.cfg.seed, salt, 0x7a9e, 0xc0de), this.step, place, channel);
  }

  /**
   * A copy of everything that decides the world's future. The tile arrays of owners and kinds are rebuilt from the bodies.
   * Take it between steps, not from inside `onDeath` or `onAdult`: partway through a step the list can still hold a body
   * that has just died, and `restore` refuses such a snapshot. The two hooks are not part of it, so set them again on the
   * world that `restore` returns.
   */
  snapshot(): PartsSnapshot {
    return {
      step: this.step, reservoir: this.reservoir, nextId: this.nextId, births: this.births, deaths: this.deaths,
      ground: this.ground.slice(), drift: this.drift.slice(), scent: this.scent.slice(), slowed: this.slowed.slice(),
      bodies: this.bodies.map(copyBody),
    };
  }

  /** A world with settings `cfg` in the state `s`. With the settings the snapshot was taken under, it runs on as the original would. */
  static restore(cfg: PartsConfig, s: PartsSnapshot): PartsWorld {
    const w = new PartsWorld(cfg);
    if (s.ground.length !== w.n || s.drift.length !== w.n || s.scent.length !== w.n || s.slowed.length !== w.n) throw new Error('parts: snapshot is for another size');
    w.step = s.step; w.reservoir = s.reservoir; w.nextId = s.nextId; w.births = s.births; w.deaths = s.deaths;
    w.ground.set(s.ground); w.drift.set(s.drift); w.scent.set(s.scent); w.slowed.set(s.slowed);
    for (const from of s.bodies) {
      const b = copyBody(from);
      if (b.cells.length === 0 || b.cells.length !== b.kinds.length || b.cells.length !== b.undo.length || w.byId.has(b.id) || b.id >= s.nextId) throw new Error('parts: snapshot holds a broken body');
      for (let i = 0; i < b.cells.length; i++) {
        const t = b.cells[i]!;
        if (!(t >= 0 && t < w.n) || w.owner[t] !== 0) throw new Error('parts: snapshot holds a broken body');
        w.owner[t] = b.id; w.kind[t] = b.kinds[i]!;
      }
      w.bodies.push(b);
      w.byId.set(b.id, b);
    }
    return w;
  }

  tile(x: number, y: number): number {
    const s = this.cfg.size;
    return (((y % s) + s) % s) * s + (((x % s) + s) % s);
  }
  private nb(t: number, d: number): number {
    const s = this.cfg.size;
    const x = t % s, y = (t - x) / s;
    return this.tile(x + DX[d]!, y + DY[d]!);
  }

  /**
   * Puts a one-cell body on a free tile, paid for from the reservoir. Returns null when the tile is taken or the
   * reservoir cannot pay.
   */
  found(x: number, y: number, program: Uint8Array, line = 0): Body | null {
    const t = this.tile(x, y);
    const cost = this.cfg.cell + this.cfg.birthStore;
    if (this.owner[t] !== 0 || this.reservoir < cost) return null;
    this.reservoir -= cost;
    this.reservoir += this.drift[t]!;
    this.drift[t] = 0;
    const b = this.makeBody(t, program, 0, line, null, true);
    b.line = line || b.id;
    return b;
  }

  private makeBody(t: number, program: Uint8Array, parent: number, line: number, motherShape: string | null, exact: boolean): Body {
    const b: Body = {
      id: this.nextId++, parent, line, born: this.step, cells: [t], kinds: [KIND_PLAIN], undo: [{ pc: 0, at: t, dir: 0, stack: [] }],
      program, pc: 0, at: t, dir: 0, stack: [], wait: 0, store: this.cfg.birthStore, intake: [0, 0, 0],
      adultShape: null, motherShape, exact, buds: 0, moved: this.step,
    };
    this.owner[t] = b.id;
    this.kind[t] = KIND_PLAIN;
    this.bodies.push(b);
    this.byId.set(b.id, b);
    return b;
  }

  /** A body's outline: its cells relative to its first, with their kinds, in a fixed order. Direction is kept. */
  shapeOf(b: Body): string {
    const s = this.cfg.size;
    const ox = b.cells[0]! % s, oy = (b.cells[0]! - ox) / s;
    const rel = (v: number) => { let d = v; if (d > s / 2) d -= s; if (d < -s / 2) d += s; return d; };
    return b.cells.map((t, i) => {
      const x = t % s, y = (t - x) / s;
      return `${rel(x - ox)},${rel(y - oy)}${'?pmn'[b.kinds[i]!]}`;
    }).sort().join(' ');
  }

  stepOnce(): void {
    this.emit();
    this.advect();
    this.smell();
    const snapshot = this.bodies.slice();
    for (const b of snapshot) {
      if (b.cells.length === 0) continue;
      this.feed(b);
      if (!this.upkeep(b)) continue;
      this.grow(b);
      this.move(b);
      if (this.rnd(b.id, 11) % this.cfg.life === 0) this.kill(b);
    }
    if (this.bodies.some((b) => b.cells.length === 0)) this.bodies = this.bodies.filter((b) => b.cells.length > 0);
    this.loseGround();
    this.step++;
  }

  /** Food enters from the reservoir: bands of drift packets, or patches on the ground. */
  private emit(): void {
    const c = this.cfg;
    for (let e = 0; e < c.emitMax; e++) {
      const r = this.rnd(e, 1);
      const at = this.rnd(e, 2) % this.n;
      if ((r & 255) < c.driftShare) {
        if (this.reservoir < c.packet * c.band) return;
        for (let k = 0; k < c.band; k++) {
          const t = this.tile(at % c.size, Math.floor(at / c.size) + k);
          if (this.owner[t] !== 0) continue;
          this.drift[t] = this.drift[t]! + c.packet;
          this.reservoir -= c.packet;
        }
      } else {
        if (this.reservoir < c.patchFood) return;
        const x0 = at % c.size, y0 = Math.floor(at / c.size);
        const tiles: number[] = [];
        for (let dy = -c.patchRadius; dy <= c.patchRadius; dy++) for (let dx = -c.patchRadius; dx <= c.patchRadius; dx++) {
          if (dx * dx + dy * dy <= c.patchRadius * c.patchRadius) tiles.push(this.tile(x0 + dx, y0 + dy));
        }
        const each = Math.floor(c.patchFood / tiles.length);
        let left = c.patchFood;
        for (const t of tiles) { this.ground[t] = this.ground[t]! + each; left -= each; }
        this.ground[tiles[0]!] = this.ground[tiles[0]!]! + left;
        this.reservoir -= c.patchFood;
      }
    }
  }

  /**
   * Drift moves one tile along +x. A packet that meets a cell stops for one step, then slides to +y, or to -y when that
   * is taken too, and stays where it is when all three are taken. Packets on one tile merge.
   */
  private advect(): void {
    const next = this.driftNext;
    next.fill(0);
    const was = this.slowedBefore;
    was.set(this.slowed);
    this.slowed.fill(0);
    const c = this.cfg;
    for (let t = 0; t < this.n; t++) {
      const d = this.drift[t]!;
      if (d === 0) continue;
      if (this.rnd(t, 3) % c.driftLife === 0) { this.reservoir += d; continue; }
      let to = this.nb(t, 0);
      if (this.owner[to] !== 0) {
        if (was[t] === 0) to = t;
        else {
          to = this.nb(t, 1);
          if (this.owner[to] !== 0) {
            to = this.nb(t, 3);
            if (this.owner[to] !== 0) to = t;
          }
        }
        this.slowed[to] = 1;
      }
      next[to] = next[to]! + d;
    }
    this.driftNext = this.drift;
    this.drift = next;
  }

  /** Ground scent: each tile takes the larger of its own food and 7/8 of its strongest neighbour. A signal, not matter. */
  private smell(): void {
    const s = this.scent, out = this.scentNext;
    for (let t = 0; t < this.n; t++) {
      let m = Math.max(s[this.nb(t, 0)]!, s[this.nb(t, 1)]!, s[this.nb(t, 2)]!, s[this.nb(t, 3)]!);
      m = (m * 7) >> 3;
      const own = this.ground[t]! << 6;
      out[t] = own > m ? own : m;
    }
    this.scentNext = s;
    this.scent = out;
  }

  private feed(b: Body): void {
    const c = this.cfg;
    const maySip = c.still === undefined || this.step - b.moved >= c.still;
    for (let i = 0; i < b.cells.length; i++) {
      if (b.kinds[i] !== KIND_PLAIN) continue;
      const t = b.cells[i]!;
      const g = Math.min(c.bite, this.ground[t]!);
      if (g > 0) { this.ground[t] = this.ground[t]! - g; b.store += g; b.intake[CH_GROUND] += g; }
      for (let d = 0; d < 4; d++) {
        const u = this.nb(t, d);
        const o = this.owner[u]!;
        if (o === 0) {
          const s = maySip && this.slowed[u] === 1 ? Math.min(c.sip, this.drift[u]!) : 0;
          if (s > 0) { this.drift[u] = this.drift[u]! - s; b.store += s; b.intake[CH_DRIFT] += s; }
        } else if (o !== b.id && !c.noGrip) {
          let held = 0;
          for (let e = 0; e < 4; e++) if (this.owner[this.nb(u, e)] === b.id) held++;
          if (held >= 3) {
            const prey = this.byId.get(o)!;
            const take = Math.min(c.drain, prey.store);
            if (take > 0) { prey.store -= take; b.store += take; b.intake[CH_GRIP] += take; }
          }
        }
      }
    }
  }

  /** A whole number with mean x/256. */
  private frac(x: number, place: number, channel: number): number {
    return (x >> 8) + ((this.rnd(place, channel) & 255) < (x & 255) ? 1 : 0);
  }

  /** Pays upkeep to the reservoir. A body that cannot pay sheds its newest cell. False when the body died. */
  private upkeep(b: Body): boolean {
    const c = this.cfg;
    let open = 0;
    for (const t of b.cells) for (let d = 0; d < 4; d++) if (this.owner[this.nb(t, d)] !== b.id) open++;
    const due = this.frac(b.cells.length * c.leakCell + open * c.leakSide, b.id, 4);
    if (b.store >= due) { b.store -= due; this.reservoir += due; return true; }
    this.reservoir += b.store;
    b.store = 0;
    this.shed(b);
    return b.cells.length > 0;
  }

  /** Removes the newest cell. Its matter stays on its tile as ground food, and the program goes back to before it. */
  private shed(b: Body): void {
    const t = b.cells.pop()!;
    b.kinds.pop();
    const u = b.undo.pop()!;
    this.owner[t] = 0;
    this.kind[t] = 0;
    this.ground[t] = this.ground[t]! + this.cfg.cell;
    if (b.cells.length === 0) { this.remove(b); return; }
    b.pc = u.pc; b.at = u.at; b.dir = u.dir; b.stack = u.stack.slice(); b.wait = 0;
  }

  private kill(b: Body): void {
    const first = b.cells[0]!;
    this.ground[first] = this.ground[first]! + b.store;
    b.store = 0;
    for (const t of b.cells) { this.owner[t] = 0; this.kind[t] = 0; this.ground[t] = this.ground[t]! + this.cfg.cell; }
    b.cells.length = 0;
    this.remove(b);
  }

  private remove(b: Body): void {
    this.deaths++;
    this.byId.delete(b.id);
    this.onDeath?.(b, this.step);
  }

  /** Runs the program until it builds one cell, has to wait, or runs out; then buds if it can. */
  private grow(b: Body): void {
    const c = this.cfg;
    const spare = b.store - c.reserve * b.cells.length;
    for (let guard = 0; guard < 64 && b.pc < b.program.length; guard++) {
      const op = b.program[b.pc]! % OPS;
      if (op === OP_RIGHT) { b.dir = (b.dir + 1) & 3; b.pc++; continue; }
      if (op === OP_LEFT) { b.dir = (b.dir + 3) & 3; b.pc++; continue; }
      if (op === OP_NOP) { b.pc++; continue; }
      if (op === OP_PUSH) { if (b.stack.length < MAX_STACK * 2) b.stack.push(b.at, b.dir); b.pc++; continue; }
      if (op === OP_POP) { if (b.stack.length >= 2) { b.dir = b.stack.pop()!; b.at = b.stack.pop()!; } b.pc++; continue; }
      const to = this.nb(b.at, b.dir);
      const o = this.owner[to]!;
      if (o === b.id) { b.at = to; b.pc++; continue; }
      if (b.cells.length >= c.maxCells) { b.pc++; continue; }
      if (o !== 0) { if (++b.wait > 40) { b.wait = 0; b.pc++; continue; } return; }
      if (spare < c.cell) return;
      b.undo.push({ pc: b.pc, at: b.at, dir: b.dir, stack: b.stack.slice() });
      const kind = op === OP_PLAIN ? KIND_PLAIN : op === OP_MOTOR ? KIND_MOTOR : KIND_NOSE;
      b.store -= c.cell;
      b.cells.push(to); b.kinds.push(kind);
      this.owner[to] = b.id; this.kind[to] = kind;
      this.takeDrift(b, to, kind);
      b.at = to; b.pc++; b.wait = 0;
      return;
    }
    if (b.pc < b.program.length) return;
    if (b.adultShape === null) { b.adultShape = this.shapeOf(b); this.onAdult?.(b, this.step); }
    if (c.noBirth || spare < c.cell + c.birthStore) return;
    for (let k = 0; k < 6; k++) {
      const r = this.rnd(b.id, 20 + k);
      const from = b.cells[r % b.cells.length]!;
      const s = c.size, span = 2 * c.spore + 1;
      const to = this.tile((from % s) + ((r >>> 8) % span) - c.spore, Math.floor(from / s) + ((r >>> 16) % span) - c.spore);
      if (this.owner[to] !== 0) continue;
      let program = b.program;
      if ((this.rndCopy(b.id, 30) & 255) < c.mut) program = mutateProgram(b.program, c.maxProgram, (j) => this.rndCopy(b.id, 31 + j));
      if (c.scramble) {
        program = program.slice();
        for (let i = program.length - 1; i > 0; i--) {
          const j = this.rnd(b.id, 40 + i) % (i + 1);
          const v = program[i]!; program[i] = program[j]!; program[j] = v;
        }
      }
      // Exact means the bytes match: a copy error can redraw the same letter, and a shuffle can change the order.
      const exact = program.length === b.program.length && program.every((op, i) => op === b.program[i]);
      b.store -= c.cell + c.birthStore;
      b.buds++;
      const child = this.makeBody(to, program, b.id, b.line, b.adultShape, exact);
      this.takeDrift(child, to, KIND_PLAIN);
      this.births++;
      return;
    }
  }

  /** A cell that comes onto a tile holding drift: a plain cell eats it, a motor drops it to the ground. */
  private takeDrift(b: Body, t: number, kind: number): void {
    const d = this.drift[t]!;
    if (d === 0) return;
    this.drift[t] = 0;
    if (kind === KIND_PLAIN) { b.store += d; b.intake[CH_DRIFT] += d; } else this.ground[t] = this.ground[t]! + d;
  }

  /** Motors push. The body moves one tile along the stronger push, more rarely the wider it is across its path. */
  private move(b: Body): void {
    const c = this.cfg;
    let px = 0, py = 0, firing = 0;
    for (let i = 0; i < b.cells.length; i++) {
      const k = b.kinds[i]!;
      if (k === KIND_PLAIN) continue;
      const t = b.cells[i]!;
      // A motor pulls the body the way the cursor faced when it was laid down (kept in its undo record).
      const d = b.undo[i]!.dir;
      if (k === KIND_NOSE && this.scent[this.nb(t, d)]! <= this.scent[this.nb(t, (d + 2) & 3)]!) continue;
      px += DX[d]!; py += DY[d]!; firing++;
    }
    if (firing === 0) return;
    const cost = Math.min(b.store, this.frac(firing * c.motorCost, b.id, 5));
    b.store -= cost; this.reservoir += cost;
    if (px === 0 && py === 0) return;
    const alongX = Math.abs(px) > Math.abs(py) || (Math.abs(px) === Math.abs(py) && (this.rnd(b.id, 6) & 1) === 0);
    const d = alongX ? (px > 0 ? 0 : 2) : (py > 0 ? 1 : 3);
    const push = alongX ? Math.abs(px) : Math.abs(py);
    let front = 0;
    for (const t of b.cells) {
      const o = this.owner[this.nb(t, d)]!;
      if (o === b.id) continue;
      if (o !== 0) return;
      front++;
    }
    if ((this.rnd(b.id, 7) & 255) >= Math.min(255, Math.floor((c.moveGain * push) / front))) return;
    for (const t of b.cells) { this.owner[t] = 0; this.kind[t] = 0; }
    for (let i = 0; i < b.cells.length; i++) {
      const to = this.nb(b.cells[i]!, d);
      b.cells[i] = to;
      this.owner[to] = b.id; this.kind[to] = b.kinds[i]!;
    }
    b.moved = this.step;
    if (c.noSweep) for (const t of b.cells) { this.reservoir += this.drift[t]!; this.drift[t] = 0; }
    else for (let i = 0; i < b.cells.length; i++) this.takeDrift(b, b.cells[i]!, b.kinds[i]!);
    b.at = this.nb(b.at, d);
    for (let i = 0; i < b.stack.length; i += 2) b.stack[i] = this.nb(b.stack[i]!, d);
    for (const u of b.undo) { u.at = this.nb(u.at, d); for (let i = 0; i < u.stack.length; i += 2) u.stack[i] = this.nb(u.stack[i]!, d); }
  }

  private loseGround(): void {
    const k = this.frac((this.n * this.cfg.groundLoss) >> 8, 0, 8);
    for (let i = 0; i < k; i++) {
      const t = this.rnd(i, 9) % this.n;
      if (this.owner[t] !== 0) continue;
      this.reservoir += this.ground[t]!;
      this.ground[t] = 0;
    }
  }

  census(): PartsCensus {
    let ground = 0, drift = 0, stores = 0, cells = 0;
    for (let t = 0; t < this.n; t++) { ground += this.ground[t]!; drift += this.drift[t]!; }
    for (const b of this.bodies) { stores += b.store; cells += b.cells.length; }
    const total = ground + drift + stores + cells * this.cfg.cell + this.reservoir;
    return { step: this.step, bodies: this.bodies.length, cells, ground, drift, stores, reservoir: this.reservoir, residual: total - this.cfg.matter, births: this.births, deaths: this.deaths };
  }

  /** A number that changes when anything in the world does. */
  digest(): number {
    let h = hash4(this.step, this.reservoir, this.bodies.length, 0);
    for (let t = 0; t < this.n; t++) {
      const v = this.ground[t]! + this.drift[t]! * 31 + this.owner[t]! * 131 + this.kind[t]! * 17;
      if (v !== 0) h = hash4(h, t, v, 1);
    }
    for (const b of this.bodies) h = hash4(h, b.id, b.store, b.pc + b.program.length * 64);
    return h;
  }
}
