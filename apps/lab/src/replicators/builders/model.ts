/**
 * Builders: a kinematic self-reproducing machine after von Neumann, on a 128 x 128 torus of cells.
 *
 * Every cell holds at most one part. Parts are conserved and come in three classes: cores, body blanks and tape
 * blanks. A body blank is stamped with a kind (grip, brace, strut) when it is placed; a tape blank is stamped with a
 * symbol (grip, brace, strut, gap, or END). Neighbouring parts can be bonded (four bond bits per cell).
 *
 * The rules know parts, bonds and heads. A head is a small register set that lives in a core cell. A live head reads
 * the straight tape that runs east of its core, one cell per action:
 *   - pass 1 (build): it fetches a loose core into a build site five rows up or down, then for each tape symbol
 *     fetches one loose body blank from within its reach, stamps it with the symbol and places it in the next free
 *     body slot around the new core, bonded to what is already there (a gap places nothing);
 *   - pass 2 (copy): it walks the tape again and for each cell fetches one loose tape blank, writes the symbol it
 *     reads (in `evolve` and `neutral`, 1 time in SUB_DEN a different one) and bonds it to the end of the new tape.
 *     Writing the END cap switches on the new core's head.
 * Every action can fail (no part in reach, the target cell blocked, the half-built copy damaged), so half-made
 * copies are left in the world as wrecks. Bonds wear at random, slowly near a core with a head and fast elsewhere;
 * a tape that loses its bond to its core kills its head. Loose parts drift. Nothing in the dynamics names a machine
 * or reads the observer; `census`, `render` and the births counter infer machines from cores with live heads.
 *
 * Physics of the kinds (in `evolve` and `nomut`): each bonded grip in the 5 x 5 around a core widens its fetch reach
 * by one cell; a bonded brace cuts the wear of every bond touching it or its neighbours to a quarter (next to the
 * core, that includes the bond that holds the tape); a strut does nothing; a gap saves a part and a fetch.
 * In `neutral` the same tapes are built and copied, but no kind has an effect: reach is the founder's for every
 * head, braces do not slow wear, and a gap places a strut, so every tape costs the same parts and actions.
 * Tapes keep their length in every condition (the copy slip is a substitution), so tape length is not a trait.
 */
import { Genealogy } from '../lineage.ts';
import { Rng, fnv } from '../rng.ts';
import type { AssayResult, Condition, LineageView, Sim, SimDef } from '../types.ts';

const GW = 128, GH = 128, N = GW * GH, PX = 3; // N = 2^14: probes take a cell from the low 14 bits of one draw

// Part kinds. GRIP, BRACE and STRUT are both body kinds and tape symbols; END is a tape symbol only.
const EMPTY = 0, CORE = 1, GRIP = 2, BRACE = 3, STRUT = 4, TAPE = 5, END = 6;
const GAP = 7; // tape symbol: build nothing in this slot
const BODY = 8; // fetch class: any body blank
const SYMBOLS = [GRIP, BRACE, STRUT, GAP];
// Head states (registers live in the core cell).
const OFF = 0, DORMANT = 1, SITE = 2, PCORE = 3, PBODY = 4, PCOPY = 5;
// Bond bits by direction: N, E, S, W.
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], BIT = [1, 2, 4, 8];
const BE = 2, BW = 8;

// Matter (fixed totals).
const TOTAL_CORE = 600, TOTAL_BODY = 2400, TOTAL_TAPE = 2400;
const FOUNDERS = 30;
/** The founder tape: working but plainly not tuned (struts cost time and parts, the brace is not next to the core). */
export const FOUNDER_TAPE = [STRUT, GRIP, STRUT, STRUT, BRACE, STRUT, GRIP, STRUT, STRUT, STRUT, STRUT, END];
const LMAX = 40; // longest tape the observer will walk (tapes keep their founder length; see the copy pass)
// Reach: Chebyshev radius of the square a head searches for loose parts.
const R0 = 2, RMAX = 8;
const RN = R0 + FOUNDER_TAPE.filter((s) => s === GRIP).length;
// Wear: WS random (cell, direction) probes per step; a probed bond breaks with WEAR_NUM/WEAR_DEN near a head
// (WEAR_BRACED next to a brace) and WEAR_FREE/WEAR_DEN elsewhere.
const WS = N >> 4, WEAR_NUM = 4, WEAR_BRACED = 1, WEAR_FREE = 100, WEAR_DEN = 100;
// Drift of loose parts (a core with a head in it, live or waiting, stays put).
const DS = N >> 4; // probes per step; a probed loose part hops to a random empty cell up to three cells away
const SITE_DY = 5, SITE_DX = 6, STALL_MAX = 30;
// Copy error per copied symbol (never on END): the wrong one of the four symbols is written.
const SUB_DEN = 40;

/** Body slots around a core, in build order (the tape row east of the core is never a slot). */
const SLOTS: [number, number][] = [[0, -1], [0, 1], [-1, 0], [-1, -1], [-1, 1], [1, -1], [1, 1], [-2, 0], [-2, -1], [-2, 1], [0, -2], [0, 2],
  [-1, -2], [-1, 2], [1, -2], [1, 2], [-2, -2], [-2, 2], [2, -1], [2, 1], [2, -2], [2, 2]];
const NSLOT = SLOTS.length;
/** For each slot: [direction, earlier slot index or -1 for the core] of the neighbours a placed part bonds to. */
const SLOT_NB: [number, number][][] = SLOTS.map(([sx, sy], i) => {
  const r: [number, number][] = [];
  for (let d = 0; d < 4; d++) {
    const nx = sx + DX[d], ny = sy + DY[d];
    if (nx === 0 && ny === 0) r.push([d, -1]);
    else { const j = SLOTS.findIndex(([a, b]) => a === nx && b === ny); if (j >= 0 && j < i) r.push([d, j]); }
  }
  return r;
});

const NB = new Int32Array(N * 4);
for (let c = 0; c < N; c++) for (let d = 0; d < 4; d++) NB[c * 4 + d] = ((((c / GW) | 0) + DY[d] + GH) % GH) * GW + (c % GW + DX[d] + GW) % GW;
/** The cell (dx, dy) away from `c` on the torus (GW = GH = 128, so wrapping is a bit mask). */
function at(c: number, dx: number, dy: number): number {
  return ((((c >> 7) + dy) & 127) << 7) | (((c & 127) + dx) & 127);
}
const bits = (b: number) => (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1) + ((b >> 3) & 1);

interface Physics { effects: boolean; mutate: boolean }
/** The only place the three conditions differ. */
export const PHYSICS: Record<Condition, Physics> = {
  evolve: { effects: true, mutate: true },
  nomut: { effects: true, mutate: false },
  neutral: { effects: false, mutate: true },
};

export interface Founder { tape: number[]; org: number }

export class World implements Sim {
  readonly w = GW * PX;
  readonly h = GH * PX;
  t = 0;
  private rng: Rng;
  readonly ph: Physics;
  // Parts.
  readonly kind = new Uint8Array(N);
  readonly sym = new Uint8Array(N);
  readonly bond = new Uint8Array(N);
  /** Hidden origin tag (assay only): stamped from the building head's core onto what it places. No rule reads it. */
  readonly org = new Uint8Array(N);
  // Head registers, meaningful in core cells.
  readonly hs = new Uint8Array(N);
  private par = new Int32Array(N).fill(-1);
  private child = new Int32Array(N);
  private cur = new Uint8Array(N);
  private out = new Uint8Array(N);
  private slot = new Uint8Array(N);
  private mask = new Uint32Array(N);
  private stall = new Uint16Array(N);
  /** The cell the head's arm is holding (the growing end of a tape it is writing), or -1. */
  private arm = new Int32Array(N).fill(-1);
  /** How many arms hold each cell. */
  private hold = new Uint8Array(N);
  /** Live heads, for iteration speed only (order is rotated by the Rng each step). */
  private list = new Int32Array(N);
  private pos = new Int32Array(N).fill(-1);
  private nlist = 0;
  // Observer (write-only from the dynamics' point of view).
  private born = new Int32Array(N).fill(-1);
  births = 0;
  /** Observer: families of tapes, by tape contents. Written at each birth, read only by the family view. */
  readonly tree = new Genealogy();
  readonly lineage: LineageView = { tree: this.tree, render: (out) => this.renderFamily(out), counts: () => this.familyCounts(), traitBins: () => this.gripBins(), traitMean: () => this.census().grips };

  constructor(seed: number, ph: Physics, founders?: Founder[]) {
    this.rng = new Rng(seed);
    this.ph = ph;
    const fs = founders ?? Array.from({ length: FOUNDERS }, () => ({ tape: FOUNDER_TAPE, org: 1 }));
    let cores = 0, body = 0, tape = 0;
    for (const f of fs) {
      const L = f.tape.length;
      for (let tries = 0; tries < 10000; tries++) {
        const c = this.rng.int(N);
        let free = true;
        for (let dy = -3; dy <= 3 && free; dy++) for (let dx = -3; dx <= L + 2; dx++) if (this.kind[at(c, dx, dy)]) { free = false; break; }
        if (!free) continue;
        this.kind[c] = CORE; this.org[c] = f.org; cores++;
        // The body a head would build from this tape (setup only: placed whole, as a seed, not by the rules).
        let i = 0;
        for (let k = 0; k < L - 1 && i < NSLOT; k++) {
          let s = f.tape[k];
          if (s === GAP) { if (ph.effects) continue; s = STRUT; }
          const p = at(c, SLOTS[i][0], SLOTS[i][1]);
          this.kind[p] = s; this.org[p] = f.org; body++;
          for (const [d] of SLOT_NB[i]) { this.bond[p] |= BIT[d]; this.bond[NB[p * 4 + d]] |= BIT[(d + 2) & 3]; }
          i++;
        }
        for (let k = 1; k <= L; k++) {
          const p = at(c, k, 0);
          this.kind[p] = TAPE; this.sym[p] = f.tape[k - 1]; this.org[p] = f.org; tape++;
          this.bond[p] |= BW; this.bond[NB[p * 4 + 3]] |= BE;
        }
        this.hs[c] = SITE;
        this.push(c);
        this.tree.node(fnv(f.tape), null, 0);
        break;
      }
    }
    const scatter = (n: number, k: number) => {
      for (let i = 0; i < n; i++) { let p = this.rng.int(N); while (this.kind[p]) p = this.rng.int(N); this.kind[p] = k; if (k !== CORE && k !== TAPE) this.kind[p] = GRIP + this.rng.int(3); }
    };
    scatter(TOTAL_CORE - cores, CORE); scatter(TOTAL_BODY - body, BODY); scatter(TOTAL_TAPE - tape, TAPE);
  }

  private push(c: number) { this.pos[c] = this.nlist; this.list[this.nlist++] = c; }
  private drop(c: number) {
    const i = this.pos[c]; if (i < 0) return;
    const last = this.list[--this.nlist]; this.list[i] = last; this.pos[last] = i; this.pos[c] = -1;
  }

  step(): void {
    this.t++;
    const rng = this.rng;
    // Heads, in an order rotated by the Rng (a snapshot: offspring switched on this step start next step).
    const n = this.nlist;
    if (n > 0) {
      const snap = this.list.slice(0, n), r = rng.int(n);
      for (let i = 0; i < n; i++) { const c = snap[(i + r) % n]; if (this.hs[c] >= SITE) this.headStep(c); }
    }
    // Wear: random bond probes.
    const { kind, bond, sym } = this;
    for (let i = 0; i < WS; i++) {
      const r = rng.u32(), c = r & (N - 1), d = (r >>> 14) & 3;
      if (!(bond[c] & BIT[d])) continue;
      const m = NB[c * 4 + d];
      // Tape is strong along its length: a tape-tape bond only frays at an end of a chain that is neither capped by
      // END nor held by an arm.
      if (kind[c] === TAPE && kind[m] === TAPE) {
        const endC = sym[c] !== END && !this.hold[c] && bits(bond[c]) === 1, endM = sym[m] !== END && !this.hold[m] && bits(bond[m]) === 1;
        if (!endC && !endM) continue;
      }
      // A head keeps the bonds within two cells of its core in repair; elsewhere bonds fail fast.
      const num = !this.held(c) ? WEAR_FREE : this.ph.effects && (this.braced(c) || this.braced(m)) ? WEAR_BRACED : WEAR_NUM;
      if (rng.chance(num, WEAR_DEN)) { bond[c] &= ~BIT[d]; bond[m] &= ~BIT[(d + 2) & 3]; }
    }
    // Loose parts drift.
    for (let i = 0; i < DS; i++) {
      const r = rng.u32(), c = r & (N - 1), k = kind[c];
      if (!k || bond[c] || (k === CORE && this.hs[c] !== OFF)) continue;
      const j = (r >>> 14) % 49, m = at(c, (j % 7) - 3, ((j / 7) | 0) - 3);
      if (!kind[m]) this.move(c, m);
    }
    // Observer: a birth is a head switched on this step on a newly built core with a complete tape.
    for (let i = 0; i < this.nlist; i++) if (this.born[this.list[i]] === this.t) this.births++;
  }

  /** Is there a core with a head in it (live, or waiting to be switched on) within two cells of `c`? */
  private held(c: number): boolean {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const p = at(c, dx, dy); if (this.kind[p] === CORE && this.hs[p] !== OFF) return true; }
    return false;
  }

  private braced(c: number): boolean {
    const { kind, bond } = this;
    if (kind[c] === BRACE && bond[c]) return true;
    for (let d = 0; d < 4; d++) { const m = NB[c * 4 + d]; if (kind[m] === BRACE && bond[m]) return true; }
    return false;
  }

  private headStep(c: number) {
    const e = NB[c * 4 + 1];
    if (this.kind[e] !== TAPE || !(this.bond[c] & BE)) { this.off(c); return; }
    this.act(c);
  }

  /** One action of the head in core `c`. */
  private act(c: number) {
    const { kind, sym, bond, org, hs, rng } = this;
    switch (hs[c]) {
      case SITE: {
        // Aim the arm at a random cell five rows up or down (up to SITE_DX columns aside); try again next action if
        // it is occupied.
        const s = at(c, rng.int(2 * SITE_DX + 1) - SITE_DX, rng.int(2) ? SITE_DY : -SITE_DY);
        if (kind[s] === EMPTY) { this.child[c] = s; hs[c] = PCORE; this.stall[c] = 0; }
        return;
      }
      case PCORE: {
        const s = this.child[c];
        if (kind[s] !== EMPTY) { this.blocked(c, s); return; }
        const f = this.fetch(c, CORE); if (f < 0) return;
        this.move(f, s); hs[s] = DORMANT; this.par[s] = c; org[s] = org[c];
        this.cur[c] = 1; this.slot[c] = 0; this.mask[c] = 0; this.out[c] = 1; this.stall[c] = 0; hs[c] = PBODY;
        return;
      }
      case PBODY: {
        if (!this.childOk(c)) { this.abort(c); return; }
        const tc = at(c, this.cur[c], 0);
        if (kind[tc] !== TAPE || !(bond[tc] & BW)) { this.off(c); return; }
        let s = sym[tc];
        if (s === END) { hs[c] = PCOPY; this.cur[c] = 1; this.out[c] = 1; return; }
        if (s === GAP) {
          // A gap builds nothing (one read, no part). In `neutral` it builds a strut, so that every symbol costs the
          // same part and the same action.
          if (this.ph.effects) { this.cur[c]++; return; }
          s = STRUT;
        }
        const ch = this.child[c];
        // The next slot: a loose part lying there is pushed aside; a slot held by anything bonded is skipped.
        let i = this.slot[c];
        while (i < NSLOT) {
          const q = at(ch, SLOTS[i][0], SLOTS[i][1]);
          if (kind[q] === EMPTY) break;
          if (this.movable(q)) { this.shove(q); return; }
          i++;
        }
        this.slot[c] = i;
        if (i >= NSLOT) { this.cur[c]++; return; }
        const f = this.fetch(c, BODY); if (f < 0) return;
        const p = at(ch, SLOTS[i][0], SLOTS[i][1]);
        this.move(f, p); kind[p] = s; org[p] = org[c];
        for (const [d, j] of SLOT_NB[i]) {
          const q = NB[p * 4 + d];
          const ok = j < 0 ? q === ch : ((this.mask[c] >>> j) & 1) === 1 && kind[q] >= GRIP && kind[q] <= STRUT && bond[q] !== 0;
          if (ok) { bond[p] |= BIT[d]; bond[q] |= BIT[(d + 2) & 3]; }
        }
        this.mask[c] |= 1 << i; this.slot[c] = i + 1; this.cur[c]++; this.stall[c] = 0;
        return;
      }
      case PCOPY: {
        if (!this.childOk(c)) { this.abort(c); return; }
        const tc = at(c, this.cur[c], 0);
        if (kind[tc] !== TAPE || !(bond[tc] & BW)) { this.off(c); return; }
        let s = sym[tc];
        const ch = this.child[c], o = this.out[c];
        const prev = o === 1 ? ch : at(ch, o - 1, 0);
        if (o > 1 && (kind[prev] !== TAPE || !(bond[prev] & BW))) { this.abort(c); return; }
        const dest = at(ch, o, 0);
        if (kind[dest] !== EMPTY) { this.blocked(c, dest); return; }
        const f = this.fetch(c, TAPE); if (f < 0) return;
        // The copy slip: now and then the wrong symbol is written.
        if (this.ph.mutate && s !== END && rng.chance(1, SUB_DEN)) s = SYMBOLS[(SYMBOLS.indexOf(s) + 1 + rng.int(3)) & 3];
        this.move(f, dest); kind[dest] = TAPE; sym[dest] = s; org[dest] = org[c];
        bond[dest] |= BW; bond[prev] |= BE;
        this.out[c] = o + 1; this.stall[c] = 0;
        this.setArm(c, s === END ? -1 : dest);
        if (s === END) {
          // The END cap is on: the new core's head switches on.
          hs[ch] = SITE; this.par[ch] = -1; this.stall[ch] = 0; this.born[ch] = this.t;
          this.push(ch);
          this.tree.node(fnv(this.tapeOf(ch)), fnv(this.tapeOf(c)), this.t); // observer only: who was copied from whom
          hs[c] = SITE;
          return;
        }
        this.cur[c]++;
        return;
      }
    }
  }

  private childOk(c: number): boolean {
    const s = this.child[c];
    return this.kind[s] === CORE && this.hs[s] === DORMANT && this.par[s] === c;
  }
  private release(c: number) { if (this.childOk(c)) { this.hs[this.child[c]] = OFF; this.par[this.child[c]] = -1; } }
  private abort(c: number) { this.release(c); this.setArm(c, -1); this.hs[c] = SITE; this.stall[c] = 0; }
  private off(c: number) { this.release(c); this.setArm(c, -1); this.hs[c] = OFF; this.drop(c); }
  private setArm(c: number, cell: number) {
    if (this.arm[c] >= 0) this.hold[this.arm[c]]--;
    this.arm[c] = cell;
    if (cell >= 0) this.hold[cell]++;
  }

  /** The target cell is occupied: push a loose part aside, or wait; give up on this copy after STALL_MAX waits. */
  private blocked(c: number, s: number) {
    if (this.movable(s) && this.shove(s)) return;
    if (++this.stall[c] > STALL_MAX) this.abort(c);
  }
  private movable(s: number): boolean { return this.bond[s] === 0 && (this.kind[s] !== CORE || this.hs[s] === OFF); }
  /** Push the loose part in `s` into a random empty neighbouring cell, if there is one. */
  private shove(s: number): boolean {
    const d0 = this.rng.int(4);
    for (let k = 0; k < 4; k++) { const m = NB[s * 4 + ((d0 + k) & 3)]; if (!this.kind[m]) { this.move(s, m); return true; } }
    return false;
  }

  private reach(c: number): number {
    if (!this.ph.effects) return RN;
    let g = 0;
    for (let i = 0; i < NSLOT; i++) { const p = at(c, SLOTS[i][0], SLOTS[i][1]); if (this.kind[p] === GRIP && this.bond[p]) g++; }
    return Math.min(RMAX, R0 + g);
  }

  /** The first loose part of a class in the head's reach, scanning from a random cell; -1 if none. */
  private fetch(c: number, cls: number): number {
    const R = this.reach(c), side = 2 * R + 1, n = side * side, start = this.rng.int(n);
    const { kind, bond, hs } = this;
    for (let i = 0; i < n; i++) {
      let k = start + i; if (k >= n) k -= n;
      const p = at(c, (k % side) - R, ((k / side) | 0) - R);
      const kd = kind[p];
      if (kd === EMPTY || bond[p] !== 0) continue;
      if (cls === CORE) { if (kd === CORE && hs[p] === OFF) return p; }
      else if (cls === TAPE) { if (kd === TAPE) return p; }
      else if (kd >= GRIP && kd <= STRUT) return p;
    }
    return -1;
  }

  /** Move a loose part (no bonds) from `a` to the empty cell `b`. */
  private move(a: number, b: number) {
    this.kind[b] = this.kind[a]; this.sym[b] = this.sym[a]; this.org[b] = this.org[a]; this.bond[b] = 0;
    this.kind[a] = 0; this.sym[a] = 0; this.org[a] = 0;
    this.hs[a] = OFF; this.hs[b] = OFF; this.par[a] = -1; this.par[b] = -1;
  }

  // ---------------------------------------------------------------- observer (reads state, changes nothing)

  /** Tape symbols of a live head, up to and including END (an intact tape always ends in END). */
  tapeOf(c: number): number[] {
    const r: number[] = [];
    for (let k = 1; k <= LMAX; k++) {
      const p = at(c, k, 0);
      if (this.kind[p] !== TAPE || !(this.bond[p] & BW)) break;
      r.push(this.sym[p]);
      if (this.sym[p] === END) break;
    }
    return r;
  }
  liveCores(): number[] { const r: number[] = []; for (let i = 0; i < this.nlist; i++) r.push(this.list[i]); return r.sort((a, b) => a - b); }

  /** The observer's machines: cores with a live head and an intact tape (ending in END). A head whose tape broke
   *  this step is dead and will be switched off at its next action; it is not counted. */
  machines(): number[] { return this.liveCores().filter((c) => this.tapeOf(c).at(-1) === END); }

  census(): Record<string, number> {
    const cores = this.machines();
    let body = 0, g = 0, b = 0, guard = 0, reach = 0;
    const fam = new Set<number>();
    for (const c of cores) {
      const tp = this.tapeOf(c);
      fam.add(fnv(tp));
      for (let i = 0; i < tp.length; i++) { if (tp[i] === GRIP) g++; else if (tp[i] === BRACE) b++; if (tp[i] !== GAP && tp[i] !== END) body++; }
      if (tp.slice(0, 3).includes(BRACE)) guard++;
      reach += this.reach(c);
    }
    let loose = 0, parts = 0;
    for (let p = 0; p < N; p++) if (this.kind[p]) { parts++; if (!this.bond[p]) loose++; }
    const n = Math.max(1, cores.length);
    return {
      replicators: cores.length, births: this.births,
      bodyParts: body / n, grips: g / n, braces: b / n, guard: guard / n,
      reach: reach / n, families: fam.size, loose: loose / parts,
    };
  }

  conserved(): number {
    let c = 0, b = 0, t = 0;
    for (let p = 0; p < N; p++) { const k = this.kind[p]; if (k === CORE) c++; else if (k === TAPE) t++; else if (k) b++; }
    return c * 1e8 + b * 1e4 + t;
  }

  digest(): number {
    let h = fnv(this.kind); h = fnv(this.sym, h); h = fnv(this.bond, h); h = fnv(this.org, h); h = fnv(this.hs, h);
    h = fnv(this.child, h); h = fnv(this.cur, h); h = fnv(this.out, h); h = fnv(this.stall, h); h = fnv(this.arm, h);
    return fnv([this.t, this.births, ...this.rng.state()], h);
  }

  /** Material in machines: every part bonded (directly or through others) to a core with a live head. */
  liveMark(): Uint8Array {
    const mark = new Uint8Array(N), stack: number[] = [];
    for (let i = 0; i < this.nlist; i++) { mark[this.list[i]] = 1; stack.push(this.list[i]); }
    while (stack.length) {
      const c = stack.pop()!;
      for (let d = 0; d < 4; d++) if (this.bond[c] & BIT[d]) { const m = NB[c * 4 + d]; if (!mark[m]) { mark[m] = 1; stack.push(m); } }
    }
    return mark;
  }

  // ---------------------------------------------------------------- extra views (observer only)

  private familyOf(c: number): number { return this.tree.node(fnv(this.tapeOf(c)), null, this.t); }

  /** Machines per family of tape. */
  private familyCounts(): Map<number, number> {
    const m = new Map<number, number>();
    for (const c of this.machines()) { const f = this.familyOf(c); m.set(f, (m.get(f) ?? 0) + 1); }
    return m;
  }

  /** Machines by grips on the tape (0, 1, ... 8 or more). */
  private gripBins(): number[] {
    const b = new Array<number>(GRIP_RAMP.length).fill(0);
    for (const c of this.machines()) b[Math.min(GRIP_RAMP.length - 1, this.tapeOf(c).filter((x) => x === GRIP).length)]++;
    return b;
  }

  /** Flood the bonded parts of each live machine with `colour(core)`; returns [mark, tint]. Copies under
   *  construction get mark 2 and their builder's colour. */
  private flood(colour: (core: number) => number): [Uint8Array, Int32Array] {
    const mark = new Uint8Array(N), tint = new Int32Array(N);
    const paint = (src: number, m: number, col: number) => {
      const stack = [src]; mark[src] = m; tint[src] = col;
      while (stack.length) {
        const c = stack.pop()!;
        for (let d = 0; d < 4; d++) if (this.bond[c] & BIT[d]) { const q = NB[c * 4 + d]; if (!mark[q]) { mark[q] = m; tint[q] = col; stack.push(q); } }
      }
    };
    for (let i = 0; i < this.nlist; i++) paint(this.list[i], 1, colour(this.list[i]));
    for (let c = 0; c < N; c++) if (this.kind[c] === CORE && this.hs[c] === DORMANT && !mark[c]) paint(c, 2, this.par[c] >= 0 ? tint[this.par[c]] : 0x555555);
    return [mark, tint];
  }

  private blit(out: Uint8ClampedArray, mark: Uint8Array, tint: Int32Array, flash: boolean): void {
    const W = this.w;
    for (let c = 0; c < N; c++) {
      const cx = (c & 127) * PX, cy = (c >> 7) * PX, k = this.kind[c];
      let r = BG >> 16, g = (BG >> 8) & 255, b = BG & 255;
      if (k) {
        if (mark[c]) {
          const f = mark[c] === 1 ? 1 : 0.45, col = tint[c];
          r = (col >> 16) * f; g = ((col >> 8) & 255) * f; b = (col & 255) * f;
          if (k === CORE && mark[c] === 1) {
            // The core is drawn pale; a newly switched-on machine's core flashes white for a few hundred steps.
            const age = this.t - this.born[c], w = flash && this.born[c] >= 0 && age < 400 ? 1 : 0.5;
            r += (255 - r) * w; g += (255 - g) * w; b += (255 - b) * w;
          }
        } else if (this.bond[c]) { r = 0x2a; g = 0x2a; b = 0x30; } // wreck
        else { r = 0x18; g = 0x1a; b = 0x20; } // loose
      }
      const rows = k === TAPE && (this.bond[c] || mark[c]) ? 2 : PX;
      for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
        const i = ((cy + y) * W + cx + x) * 4, on = y < rows;
        out[i] = on ? r : BG >> 16; out[i + 1] = on ? g : (BG >> 8) & 255; out[i + 2] = on ? b : BG & 255; out[i + 3] = 255;
      }
    }
  }

  /** Every machine in the colour of its tape's family; wrecks and loose parts dark. */
  renderFamily(out: Uint8ClampedArray): void {
    const [mark, tint] = this.flood((c) => this.tree.rgb[this.familyOf(c)]);
    this.blit(out, mark, tint, true);
  }

  /** Every machine in the colour of its hidden origin tag (race view): 1 = end-of-run stock, 2 = founder stock. */
  renderOrigin(out: Uint8ClampedArray): void {
    const [mark, tint] = this.flood((c) => ORIGIN_COL[this.org[c]] ?? 0x888888);
    this.blit(out, mark, tint, false);
  }

  /** The assay's measure: of the parts in live machines, the fraction carrying origin 1. */
  originShare(): number {
    const mark = this.liveMark();
    let a = 0, b = 0;
    for (let p = 0; p < N; p++) if (mark[p]) { if (this.org[p] === 1) a++; else if (this.org[p] === 2) b++; }
    return a + b ? a / (a + b) : 0.5;
  }

  render(out: Uint8ClampedArray): void {
    // Machines: everything bonded to a core with a live head (full colour; core and body tinted by the number of
    // grips on the machine's tape, the trait under selection); copies under construction (bonded to a core waiting to
    // be switched on) at 70%; other bonded parts are wrecks (35%); loose parts are dim grey. Tapes show their symbols.
    const mark = new Uint8Array(N), tint = new Int32Array(N);
    const paint = (src: number, m: number, col: number) => {
      const stack = [src]; mark[src] = m; tint[src] = col;
      while (stack.length) {
        const c = stack.pop()!;
        for (let d = 0; d < 4; d++) if (this.bond[c] & BIT[d]) { const q = NB[c * 4 + d]; if (!mark[q]) { mark[q] = m; tint[q] = col; stack.push(q); } }
      }
    };
    for (let i = 0; i < this.nlist; i++) {
      const c = this.list[i], g = this.tapeOf(c).filter((x) => x === GRIP).length;
      paint(c, 1, GRIP_RAMP[Math.min(g, GRIP_RAMP.length - 1)]);
    }
    for (let c = 0; c < N; c++) if (this.kind[c] === CORE && this.hs[c] === DORMANT && !mark[c]) paint(c, 2, 0);
    const W = this.w;
    for (let c = 0; c < N; c++) {
      const cx = (c & 127) * PX, cy = (c >> 7) * PX, k = this.kind[c];
      let col = BG, f = 1;
      if (k) {
        if (!this.bond[c] && !mark[c]) col = k === CORE ? 0x5a5a5a : k === TAPE ? 0x1f3433 : 0x2e2e34;
        else {
          f = mark[c] === 1 ? 1 : mark[c] === 2 ? 0.7 : 0.35;
          col = k === TAPE ? KIND_COL[this.sym[c]] : mark[c] === 1 ? tint[c] : k === CORE ? 0xffffff : KIND_COL[k];
        }
      }
      // A tape cell is drawn two pixels tall, so tapes read as strips and bodies as blocks.
      const rows = k === TAPE && (this.bond[c] || mark[c]) ? 2 : PX;
      for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
        const i = ((cy + y) * W + cx + x) * 4, rgb = y < rows ? col : BG, g = y < rows ? f : 1;
        out[i] = ((rgb >> 16) & 255) * g; out[i + 1] = ((rgb >> 8) & 255) * g; out[i + 2] = (rgb & 255) * g; out[i + 3] = 255;
      }
    }
  }
}

const BG = 0x0a0c10;
/** Race colours: end-of-run stock orange, founder stock blue. */
export const ORIGIN_COL: Record<number, number> = { 1: 0xf59e0b, 2: 0x38bdf8 };
const KIND_COL: Record<number, number> = { 0: 0x404040, [GRIP]: 0xf59e0b, [BRACE]: 0x38bdf8, [STRUT]: 0x8a8580, [END]: 0xf5f5f5, [GAP]: 0x3a2f4a };
/** Machine tint by grips on the tape: 0, 1, 2 (the founder), 3, ... 8 or more. */
const GRIP_RAMP = [0x3b4a6b, 0x7b8aa8, 0xd8dce4, 0xfde68a, 0xfacc15, 0xfb923c, 0xef4444, 0xdb2777, 0xa21caf];
const MOVIE = 40000;
// Contest size and length: founder-against-founder contests of this shape gave shares with SD about 0.11 each, so
// pooling ASSAY_REPS of them puts the noise floor near 0.04.
const ASSAY_FOUNDERS = 40, ASSAY_STEPS = 6000, ASSAY_REPS = 8;

/** One contest world of the assay: `stock` (origin 1) and the founder tape (origin 2), interleaved. */
function contestWorld(stock: number[][], seed: number, rep: number, physics: Physics): World {
  const pick = new Rng(seed * 7919 + rep * 104729 + 11);
  const fs: Founder[] = [];
  for (let i = 0; i < ASSAY_FOUNDERS; i++) fs.push(i % 2 === rep % 2 ? { tape: stock[pick.int(stock.length)], org: 1 } : { tape: FOUNDER_TAPE, org: 2 }); // halves take turns to be placed first
  return new World(seed * 1009 + rep * 31 + 5, physics, fs);
}

/** The assay's first contest world, to watch: painted by origin, with the assay's share in the census. */
function race(source: Sim, seed: number): Sim | null {
  const src = source as World;
  const stock = src.machines().map((c) => src.tapeOf(c));
  if (!stock.length) return null;
  const w = contestWorld(stock, seed, 0, { ...src.ph, mutate: false });
  return {
    w: w.w, h: w.h, get t() { return w.t; },
    step: () => w.step(), render: (out) => w.renderOrigin(out), conserved: () => w.conserved(), digest: () => w.digest(),
    census: () => ({ replicators: w.machines().length, births: w.births, evolvedShare: w.originShare() }),
  };
}

/** Head-to-head: the end-of-run tapes against the founder tape, interleaved, variation off, the source condition's
 *  physics. Share = origin-1 parts among the parts of live machines at the end, pooled over ASSAY_REPS worlds. */
export function assay(seed: number, condition: Condition, steps = MOVIE, contest = ASSAY_STEPS): AssayResult {
  const src = new World(seed, PHYSICS[condition]);
  for (let i = 0; i < steps; i++) src.step();
  const stock = src.machines().map((c) => src.tapeOf(c));
  if (!stock.length) return { share: 0, note: 'end-of-run stock extinct' };
  const physics: Physics = { ...PHYSICS[condition], mutate: false };
  let a = 0, b = 0, ext = 0;
  for (let rep = 0; rep < ASSAY_REPS; rep++) {
    const w = contestWorld(stock, seed, rep, physics);
    for (let i = 0; i < contest; i++) w.step();
    const mark = w.liveMark();
    let ra = 0, rb = 0;
    for (let p = 0; p < N; p++) if (mark[p]) { if (w.org[p] === 1) ra++; else if (w.org[p] === 2) rb++; }
    if (ra + rb === 0) ext++;
    a += ra; b += rb;
  }
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const share = a + b ? a / (a + b) : 0.5;
  return { share, note: `${stock.length} end-of-run machines, mean body parts on tape ${mean(stock.map((s) => s.filter((x) => x !== GAP && x !== END).length)).toFixed(1)}; ${ASSAY_REPS} contests of ${contest} steps, ${a}:${b} parts${ext ? `, ${ext} contest(s) went extinct` : ''}` };
}

const def: SimDef = {
  key: 'builders',
  title: 'Builders',
  summary: 'Machines are cores with a tape of parts running east. A head reads the tape to fetch loose parts one at a time and build a new body nearby, then copies the tape cell by cell from loose tape blanks; writing the end cap switches the new head on. A wrong symbol written now and then is the only variation; grips widen the reach for loose parts, a brace next to the core slows the wear that kills, struts only cost a part, gaps build nothing.',
  legend: [
    { colour: '#d8dce4', label: 'a machine: core and body blocks tinted by grips on its tape, pale grey = 2 (the founder), slate = fewer' },
    { colour: '#facc15', label: 'machine tint for 3 to 4 grips' },
    { colour: '#ef4444', label: 'machine tint for 5 to 6 grips (magenta and violet: 7, 8 or more)' },
    { colour: '#f59e0b', label: 'grip on a tape (tapes are thin strips running east of the core): widens the reach for loose parts' },
    { colour: '#38bdf8', label: 'brace on a tape (or a wreck): slows wear of the bonds around it (next to the core it guards the tape)' },
    { colour: '#8a8580', label: 'strut on a tape (or a wreck): does nothing but costs a part' },
    { colour: '#3a2f4a', label: 'gap on a tape: builds nothing' },
    { colour: '#f5f5f5', label: 'END cap of a tape (white tip)' },
    { colour: '#2e2e34', label: 'loose parts (dim); copies under construction and wrecks in kind colours at 70% and 35%' },
  ],
  traits: ['bodyParts', 'grips', 'braces', 'guard'],
  headline: { label: 'GRIPS PER TAPE', bins: GRIP_RAMP },
  movieSteps: MOVIE,
  stepsPerFrame: 20,
  create: (seed, condition) => new World(seed, PHYSICS[condition]),
  assay: (seed, condition) => assay(seed, condition),
  race,
  raceSteps: ASSAY_STEPS,
};
export default def;
