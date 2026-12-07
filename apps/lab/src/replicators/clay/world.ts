/**
 * Crystal genes: the dynamics. A tank of G x G cells holds crystal ribbons and, per 8 x 8 region, counts of loose
 * tiles of K kinds in solution. A ribbon is a stack of layers, each a row of W slots. Every rule here is a local
 * physical event on one tile or one junction:
 *
 * - attach: a loose tile from the local solution arrives at an open spot on a growing end. The spot's template is
 *   the tile beneath it in the same slot. A matching tile sticks with a chance set by how many sideways bonds it
 *   makes; a wrong tile almost always falls off, but sticks with chance `mistake` (the only source of novelty).
 * - detach: the outermost tile of a slot at an end falls back into solution, more readily the fewer bonds hold it.
 * - snap: a junction between two complete layers breaks, more readily when its bonds are weak and the ribbon long.
 *   The two pieces keep their tiles where they are; nothing is copied.
 * - drift: a piece shifts one cell if the cells it would move into are free.
 * - diffusion: loose tiles spread between neighbouring regions.
 *
 * Nothing here reads the observer or names a replicator. `onSnap` is a write-only log for the observer.
 */
import { Rng, fnv } from '../rng.ts';

/** Tank side in cells; each cell is drawn 4 x 4 pixels. */
export const G = 96;
/** Tile kinds. */
export const K = 6;
/** Slots per layer (ribbon width; fixed in every condition). */
export const W = 4;
/** Solution regions are REG x REG cells. */
export const REG = 8;
export const RG = G / REG;
export const NREG = RG * RG;
/** Loose tiles per kind per region at the start. */
export const L0 = 8;
/** Arrival half-saturation: a spot sees a tile arrive with chance total / (total + H). */
const H = 24;
/** A slot may run at most R layers past the last complete layer. */
const R = 2;
/** Founder pattern and founder stock. */
export const FOUNDER = [0, 1, 2, 0];
export const FOUNDERS = 16;
export const FOUNDER_LAYERS = 6;

/** Chance (out of 16) that a correct tile sticks, by the sum of its sideways bonds (0..6). Lone tiles rarely stay,
 *  so a new layer nucleates slowly and then zips across. */
const STICK = [2, 5, 9, 12, 14, 15, 16];
/** Chance (out of 1024) that an outermost tile falls off per try, by its total bond (along + sideways, 0..8). */
const DETACH = [1024, 400, 150, 60, 24, 10, 4, 2, 1];
/** Along bond: same kind as the tile beneath 2, a mismatch 1. */
const ALONG_MATCH = 2, ALONG_MISS = 1;
/** Snap hazard per junction per step per unit of ribbon length, out of 2^24, by junction strength (0..20):
 *  round(240 * 2^((14 - s) * 0.75)), written out so no engine's pow() is involved. A perfect founder junction is 14. */
const SNAP = [347557, 206659, 122880, 73065, 43445, 25832, 15360, 9133, 5431, 3229, 1920, 1142, 679, 404, 240, 143, 85, 50, 30, 18, 11];
/** Drift: a piece of n tiles tries to move with chance MOVE / (MOVE + n). */
const MOVE = 24;

/** Sideways bond strength between neighbouring tiles of kinds a and b (the tile chemistry). */
export const SIDE_TABLE = Int8Array.from([
  1, 2, 2, 3, 1, 2,
  2, 1, 2, 1, 3, 2,
  2, 2, 1, 2, 2, 3,
  3, 1, 2, 1, 2, 2,
  1, 3, 2, 2, 1, 2,
  2, 2, 3, 2, 2, 1,
]);
const FLAT_TABLE = new Int8Array(K * K).fill(2);

/** What a condition changes, and nothing else. */
export interface Physics {
  /** Chance (out of 65536) that a wrongly arrived tile stays. 0 = exact copying. */
  mistake: number;
  /** Sideways bond table, K x K. */
  side: Int8Array;
  /** When true, loose tiles are kind-blind: any loose tile can fill any spot (arrival chance set by the local total,
   *  right kind with chance 1/K), so a pattern's kinds never meet the supply. */
  kindBlind: boolean;
}

export const EVOLVE: Physics = { mistake: 600, side: SIDE_TABLE, kindBlind: false };
export const NOMUT: Physics = { mistake: 0, side: SIDE_TABLE, kindBlind: false };
export const NEUTRAL: Physics = { mistake: 600, side: FLAT_TABLE, kindBlind: true };

/** A crystal piece: a run of layers, stored outermost-left first. Empty slots hold -1. */
export interface Piece {
  /** 0: layers stack along x (a layer spans y); 1: layers stack along y. */
  o: number;
  /** Along coordinate of layer 0 and cross coordinate of slot 0, in [0, G). */
  pa: number;
  pc: number;
  kinds: Int8Array[];
  /** Hidden origin tag per tile (assay only; no rule reads it). */
  tags: Uint8Array[];
  /** Per slot, the first and last filled layer (each slot is a contiguous run). */
  lo: Int16Array;
  hi: Int16Array;
}

export interface SnapLog { (leftCore: number, rightCore: number): void }

const coreA = (p: Piece) => { let a = p.lo[0]; for (let j = 1; j < W; j++) if (p.lo[j] > a) a = p.lo[j]; return a; };
const coreB = (p: Piece) => { let b = p.hi[0]; for (let j = 1; j < W; j++) if (p.hi[j] < b) b = p.hi[j]; return b; };
const mod = (v: number) => { const r = v % G; return r < 0 ? r + G : r; };

export class World {
  readonly phys: Physics;
  readonly rng: Rng;
  t = 0;
  /** Loose tiles: sol[region * K + kind]. */
  readonly sol = new Int32Array(NREG * K);
  /** Occupancy: piece slot + 1, or 0. */
  readonly occ = new Int32Array(G * G);
  /** Pieces by slot; null = free slot. */
  readonly pieces: (Piece | null)[] = [];
  private free: number[] = [];
  onSnap: SnapLog | null = null;

  constructor(seed: number, phys: Physics, empty = false) {
    this.phys = phys;
    this.rng = new Rng(seed);
    this.sol.fill(L0);
    if (empty) return;
    for (let n = 0; n < FOUNDERS; n++) {
      const layers: number[][] = [];
      for (let i = 0; i < FOUNDER_LAYERS; i++) layers.push(FOUNDER);
      this.placeRandom(layers, 0);
    }
  }

  /** Setup and assay only: lay down a ribbon of given layers at a random free place. Returns false if none found. */
  placeRandom(layers: readonly (readonly number[])[], tag: number): boolean {
    for (let tries = 0; tries < 400; tries++) {
      const o = this.rng.int(2), pa = this.rng.int(G), pc = this.rng.int(G);
      let ok = true;
      for (let i = 0; i < layers.length && ok; i++) for (let j = 0; j < W; j++) if (this.occ[this.cellAt(o, pa, pc, i, j)]) { ok = false; break; }
      if (!ok) continue;
      const p: Piece = { o, pa, pc, kinds: [], tags: [], lo: new Int16Array(W), hi: new Int16Array(W) };
      for (const l of layers) { p.kinds.push(Int8Array.from(l)); p.tags.push(new Uint8Array(W).fill(tag)); }
      p.hi.fill(layers.length - 1);
      const s = this.slotFor(p);
      for (let i = 0; i < layers.length; i++) for (let j = 0; j < W; j++) this.occ[this.cellAt(o, pa, pc, i, j)] = s + 1;
      return true;
    }
    return false;
  }

  private slotFor(p: Piece): number {
    if (this.free.length) { const s = this.free.pop()!; this.pieces[s] = p; return s; }
    this.pieces.push(p); return this.pieces.length - 1;
  }

  cellAt(o: number, pa: number, pc: number, i: number, j: number): number {
    const a = mod(pa + i), c = mod(pc + j);
    return o === 0 ? c * G + a : a * G + c;
  }
  cell(p: Piece, i: number, j: number): number { return this.cellAt(p.o, p.pa, p.pc, i, j); }
  static region(cell: number): number { const x = cell % G, y = (cell / G) | 0; return ((y / REG) | 0) * RG + ((x / REG) | 0); }

  /** First and last complete layer (core); a > b means no complete layer. */
  static core(p: Piece): [number, number] { return [coreA(p), coreB(p)]; }

  step(): void {
    const n = this.pieces.length;
    for (let s = 0; s < n; s++) {
      if (!this.pieces[s]) continue;
      for (let e = 0; e < 2; e++) { this.attach(s, e); this.attach(s, e); }
      for (let e = 0; e < 2 && this.pieces[s]; e++) this.detach(s, e);
      if (this.pieces[s]) this.snap(s);
      if (this.pieces[s]) this.drift(s);
    }
    this.diffuse();
    this.t++;
  }

  private side(p: Piece, i: number, j: number, k: number): number {
    const row = p.kinds[i];
    if (!row) return 0;
    let sb = 0;
    if (j > 0 && row[j - 1] >= 0) sb += this.phys.side[k * K + row[j - 1]];
    if (j < W - 1 && row[j + 1] >= 0) sb += this.phys.side[k * K + row[j + 1]];
    return sb;
  }

  /** One arrival try at a random slot of end e (0 = layer 0 side, 1 = far side). */
  private attach(s: number, e: number): void {
    const p = this.pieces[s]!, rng = this.rng;
    const j = rng.int(W);
    const from = e === 1 ? p.hi[j] : p.lo[j];
    const i = e === 1 ? from + 1 : from - 1;
    if (e === 1 ? i > coreB(p) + R : i < coreA(p) - R) return;
    const c = this.cell(p, i, j);
    if (this.occ[c]) return;
    const reg = World.region(c) * K;
    let tot = 0;
    for (let k = 0; k < K; k++) tot += this.sol[reg + k];
    const u = rng.int(tot + H);
    if (u >= tot) return;
    // The arriving tile: drawn from the local solution by abundance.
    let drawn = 0, acc = this.sol[reg];
    while (u >= acc) acc += this.sol[reg + ++drawn];
    const need = p.kinds[from][j];
    let k = drawn;
    if (this.phys.kindBlind) k = rng.int(K) === 0 ? need : (need + 1 + rng.int(K - 1)) % K;
    // Index i may be one past either end: count side bonds in the layer that would hold it.
    const sb = i >= 0 && i < p.kinds.length ? this.side(p, i, j, k) : 0;
    if (k !== need && !(this.phys.mistake > 0 && rng.int(65536) < this.phys.mistake)) return;
    if (rng.int(16) >= STICK[sb]) return;
    // It stays. Make room for a new layer if needed.
    let ii = i;
    if (i < 0) { p.kinds.unshift(new Int8Array(W).fill(-1)); p.tags.unshift(new Uint8Array(W)); p.pa = mod(p.pa - 1); for (let q = 0; q < W; q++) { p.lo[q]++; p.hi[q]++; } ii = 0; }
    else if (i >= p.kinds.length) { p.kinds.push(new Int8Array(W).fill(-1)); p.tags.push(new Uint8Array(W)); }
    const fromNow = e === 1 ? ii - 1 : ii + 1;
    p.kinds[ii][j] = k;
    p.tags[ii][j] = p.tags[fromNow][j];
    if (e === 1) p.hi[j] = ii; else p.lo[j] = ii;
    this.occ[c] = s + 1;
    this.sol[reg + drawn]--;
  }

  /** One fall-off try at the outermost tile of a random slot at end e. */
  private detach(s: number, e: number): void {
    const p = this.pieces[s]!, rng = this.rng;
    const j = rng.int(W);
    const i = e === 1 ? p.hi[j] : p.lo[j];
    const k = p.kinds[i][j];
    const inner = e === 1 ? i - 1 : i + 1;
    let bond = this.side(p, i, j, k);
    if (inner >= 0 && inner < p.kinds.length && p.kinds[inner][j] >= 0) bond += p.kinds[inner][j] === k ? ALONG_MATCH : ALONG_MISS;
    if (rng.int(1024) >= DETACH[bond]) return;
    const c = this.cell(p, i, j);
    p.kinds[i][j] = -1;
    this.occ[c] = 0;
    this.sol[World.region(c) * K + k]++;
    if (e === 1) p.hi[j]--; else p.lo[j]++;
    if (coreA(p) > coreB(p)) { this.dissolve(s); return; }
    this.trim(p);
  }

  /** A crystal with no complete layer left falls apart: every tile goes back into solution. */
  private dissolve(s: number): void {
    const p = this.pieces[s]!;
    for (let i = 0; i < p.kinds.length; i++) for (let j = 0; j < W; j++) {
      const k = p.kinds[i][j];
      if (k < 0) continue;
      const c = this.cell(p, i, j);
      this.occ[c] = 0;
      this.sol[World.region(c) * K + k]++;
    }
    this.pieces[s] = null;
    this.free.push(s);
  }

  /** Drop empty layers at either end. */
  private trim(p: Piece): void {
    let lo = 1e9, hi = -1;
    for (let j = 0; j < W; j++) { if (p.lo[j] < lo) lo = p.lo[j]; if (p.hi[j] > hi) hi = p.hi[j]; }
    if (hi < p.kinds.length - 1) { p.kinds.length = hi + 1; p.tags.length = hi + 1; }
    if (lo > 0) {
      p.kinds.splice(0, lo); p.tags.splice(0, lo); p.pa = mod(p.pa + lo);
      for (let q = 0; q < W; q++) { p.lo[q] -= lo; p.hi[q] -= lo; }
    }
  }

  private layerSide(p: Piece, i: number): number {
    const row = p.kinds[i]; let sb = 0;
    for (let j = 0; j + 1 < W; j++) sb += this.phys.side[row[j] * K + row[j + 1]];
    return sb;
  }

  /** One break try at a random junction between complete layers; the hazard grows with ribbon length (shear). */
  private snap(s: number): void {
    const p = this.pieces[s]!, rng = this.rng;
    const a = coreA(p), b = coreB(p);
    const len = b - a + 1;
    if (len < 2) return;
    const i = a + rng.int(len - 1);
    let str = 0;
    for (let j = 0; j < W; j++) str += p.kinds[i][j] === p.kinds[i + 1][j] ? ALONG_MATCH : ALONG_MISS;
    str += (this.layerSide(p, i) + this.layerSide(p, i + 1)) >> 1;
    if (str > 20) str = 20;
    const hazard = SNAP[str] * len * (len - 1);
    if ((rng.u32() >>> 8) >= hazard) return;
    // Break between layer i and i + 1: layers i + 1 onward become their own piece, in place.
    const q: Piece = { o: p.o, pa: mod(p.pa + i + 1), pc: p.pc, kinds: p.kinds.splice(i + 1), tags: p.tags.splice(i + 1), lo: new Int16Array(W), hi: new Int16Array(W) };
    for (let j = 0; j < W; j++) { q.lo[j] = p.lo[j] > i ? p.lo[j] - i - 1 : 0; q.hi[j] = p.hi[j] - i - 1; p.hi[j] = i; }
    const t = this.slotFor(q);
    for (let ii = 0; ii < q.kinds.length; ii++) for (let j = 0; j < W; j++) if (q.kinds[ii][j] >= 0) this.occ[this.cell(q, ii, j)] = t + 1;
    if (this.onSnap) this.onSnap(i - a + 1, b - i);
  }

  private drift(s: number): void {
    const p = this.pieces[s]!, rng = this.rng;
    let n = 0;
    for (let j = 0; j < W; j++) n += p.hi[j] - p.lo[j] + 1;
    if (rng.int(MOVE + n) >= MOVE) return;
    const d = rng.int(4);
    const dx = d === 0 ? 1 : d === 1 ? -1 : 0, dy = d === 2 ? 1 : d === 3 ? -1 : 0;
    const da = p.o === 0 ? dx : dy, dc = p.o === 0 ? dy : dx;
    for (let j = 0; j < W; j++) {
      // Only the leading tile of each slot (in the direction of travel) can meet another piece.
      if (da !== 0) {
        const i = da > 0 ? p.hi[j] : p.lo[j];
        const o = this.occ[this.cellAt(p.o, p.pa + da, p.pc, i, j)];
        if (o && o !== s + 1) return;
      } else {
        for (let i = p.lo[j]; i <= p.hi[j]; i++) {
          const o = this.occ[this.cellAt(p.o, p.pa, p.pc + dc, i, j)];
          if (o && o !== s + 1) return;
        }
      }
    }
    for (let i = 0; i < p.kinds.length; i++) for (let j = 0; j < W; j++) if (p.kinds[i][j] >= 0) this.occ[this.cell(p, i, j)] = 0;
    p.pa = mod(p.pa + da); p.pc = mod(p.pc + dc);
    for (let i = 0; i < p.kinds.length; i++) for (let j = 0; j < W; j++) if (p.kinds[i][j] >= 0) this.occ[this.cell(p, i, j)] = s + 1;
  }

  /** Loose tiles spread: each neighbouring pair of regions moves an eighth of the difference, per kind. */
  private diffuse(): void {
    const sol = this.sol;
    for (let r = 0; r < NREG; r++) {
      const x = r % RG, y = (r / RG) | 0;
      for (let q = 0; q < 2; q++) for (let k = 0; k < K; k++) {
        const nb = q === 0 ? y * RG + ((x + 1) % RG) : ((y + 1) % RG) * RG + x;
        const d = sol[r * K + k] - sol[nb * K + k];
        const m = d >= 0 ? d >> 3 : -((-d) >> 3);
        sol[r * K + k] -= m; sol[nb * K + k] += m;
      }
    }
  }

  looseTotal(): number { let n = 0; for (let i = 0; i < this.sol.length; i++) n += this.sol[i]; return n; }

  crystalTotal(): number {
    let n = 0;
    for (const p of this.pieces) if (p) for (let j = 0; j < W; j++) n += p.hi[j] - p.lo[j] + 1;
    return n;
  }

  digest(): number {
    let h = fnv(this.rng.state());
    h = fnv([this.t], h);
    h = fnv(this.sol, h);
    for (let s = 0; s < this.pieces.length; s++) {
      const p = this.pieces[s];
      if (!p) { h = fnv([0xffffffff], h); continue; }
      h = fnv([s, p.o, p.pa, p.pc, p.kinds.length], h);
      for (let i = 0; i < p.kinds.length; i++) { h = fnv(p.kinds[i], h); h = fnv(p.tags[i], h); }
    }
    return h;
  }
}
