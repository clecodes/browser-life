/**
 * Strands: template-directed copying of letter chains under a warm/cold tide (the RNA-world idea).
 *
 * Parts: letters of four kinds, A U G C (0 1 2 3). A pairs with U (weak), G pairs with C (strong): the complement of
 * x is x ^ 1, and "strong" is x >= 2. Letters are loose (counts per site of a 32 x 32 pool) or bonded into chains. A
 * chain is nothing but letters joined end to end by bonds, of any length from 2 up, sitting at one site. Nothing
 * executes: a chain is only its letters and bonds.
 *
 * Per step, for every chain (in storage order):
 * - dock (cold phase only): every open position may take one loose letter from the chain's site. It tries for the
 *   complement of its own letter; the draw succeeds with chance count / DOCK_DEN, count being the site's loose letters
 *   of that kind. Copying error 1: with chance ERR_NUM / ERR_DEN it tries for one of the other three kinds instead,
 *   chosen uniformly.
 * - melt: every contiguous run of docked letters may come off as a whole. Its hold H is the sum of its pair strengths
 *   (A-U 1, G-C 5, mismatch 1); it melts with chance 2^-(H - HOLD_COLD) in the cold and 2^-(H - HOLD_WARM) in the
 *   warm (certain when the exponent is 0 or less). The run comes apart at its missing bonds; a single letter goes
 *   loose, and a bonded piece of two or more letters stays in the world as a chain, its letters in order. Copying
 *   error 2: a piece that did not run from one end of its template to the other survives only with chance
 *   FRAG_NUM / FRAG_DEN, otherwise it falls apart into loose letters. With errors on (evolve) that chance is 1, and
 *   the evolve path keeps every bonded piece without asking whether it was complete.
 * - bond: two neighbouring docked letters that are still docked bond with chance 1 / JOIN_DEN (both phases). Melting
 *   comes before bonding, so a run that holds less than the cold threshold comes off before it can bond: a copy only
 *   starts where enough neighbouring letters hold together, which is what sets the shortest workable chain.
 * - wear: with chance (bonds / WEAR_DEN) one bond of the chain breaks, leaving two chains (a single letter goes loose; docked
 *   letters stay with the position they sit on, and the docked bond across the break breaks too).
 * - drift to a neighbouring site with chance 1 / MOVE_DEN (anything docked comes along).
 * Then loose letters diffuse between sites. Letters are conserved exactly.
 *
 * So a copy is one docking per letter and one bond per neighbour pair, each of which can fail or be undone; what
 * comes off is the complement, and the complement's copy restores the original. A short chain needs strong letters
 * to keep its copy docked through the cold; a chain whose copy holds too strongly cannot melt off in the warm.
 *
 * Conditions (only the two copying errors differ): evolve, both errors on; nomut, both off (an incomplete piece falls
 * back to loose letters, a wrong letter never docks); neutral, the same error events happen at the same chances but
 * each only flips a hidden mark (bit 1 of `hid`) on a letter: a wrong-letter event docks the right letter with its
 * mark flipped, and a surviving-fragment event dissolves the piece and flips the mark of the template letter where it
 * started. Marks are inherited through copying and read by no rule.
 *
 * Each letter in a chain also carries a hidden lineage tag (bit 0 of `hid`), copied from the template letter it
 * docked on, used only by the assay. The observer (census, `births`, the record of recently copied templates) reads
 * state only; no rule reads it.
 */
import { Rng, fnv } from '../rng.ts';
import type { AssayResult, Condition, Sim, SimDef } from '../types.ts';
import { Closeup } from './closeup.ts';

export const GRID = 32;
const SITES = GRID * GRID;
const CELL = 12;
export const PERIOD = 36;
export const COLD = 24;
export const NONE = 255;

const FOUNDER_LEN = 9;
const FOUNDERS = 256;
const LOOSE_PER_KIND = 6;

// Chances are drawn as bit fields of one 32-bit draw, so every denominator below is a power of two.
/** Docking: a draw succeeds with chance (loose letters of the kind) / DOCK_DEN. */
const DOCK_DEN = 8;
/** Two neighbouring docked letters bond with chance 1 / JOIN_DEN per step. */
const JOIN_DEN = 4;
/** Each bond breaks with chance 1 / WEAR_DEN per step. */
const WEAR_DEN = 2048;
const HOLD_COLD = 21;
const HOLD_WARM = 40;
/** Copying error 1: chance ERR_NUM / ERR_DEN per docking attempt. */
const ERR_NUM = 1;
const ERR_DEN = 128;
/** Copying error 2: chance FRAG_NUM / FRAG_DEN that a piece released from part of its template survives as a chain.
 *  It is 1. In evolve every bonded piece therefore stays and the code does not ask whether it was complete; in
 *  neutral every such event flips a hidden mark instead; nomut has no such events. */
const FRAG_NUM = 1;
const FRAG_DEN = 1;
const MOVE_DEN = 16;
const WEAK_PAIR = 1;
const STRONG_PAIR = 5;
const MISMATCH = 1;
/** Observer: a replicator is a chain of at least this many letters. */
export const REP_MIN = 4;
/** Observer: tides over which the traits of copied templates are averaged. */
const WINDOW = 4;

const MOVIE_STEPS = 14400;
const ASSAY_STEPS = 1440;
const ASSAY_WORLDS = 8;
const ASSAY_STOCK = 128;

type Errors = 'on' | 'off' | 'mark';

export interface Chain {
  seq: Uint8Array;
  /** Hidden per letter: bit 0 lineage tag (assay), bit 1 neutral mark. No rule reads either. */
  hid: Uint8Array;
  /** Docked letter at each position, NONE if open. */
  dock: Uint8Array;
  dhid: Uint8Array;
  /** join[i]: the docked letters at i and i + 1 are bonded. */
  join: Uint8Array;
  site: number;
  dead: boolean;
}

function chainOf(seq: Uint8Array, hid: Uint8Array, site: number): Chain {
  const L = seq.length;
  return { seq, hid, dock: new Uint8Array(L).fill(NONE), dhid: new Uint8Array(L), join: new Uint8Array(L - 1), site, dead: false };
}

const HOLD = new Int32Array(16);
for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) HOLD[a * 4 + b] = b !== (a ^ 1) ? MISMATCH : b >= 2 ? STRONG_PAIR : WEAK_PAIR;

/** The founder for a seed: FOUNDER_LEN (odd) letters, strong and weak alternating with strong at both ends, each letter
 *  random within its class. */
export function founderSeq(seed: number): Uint8Array {
  const r = new Rng(Math.imul(seed, 0x2545f491) ^ 0x51ed27);
  const seq = new Uint8Array(FOUNDER_LEN);
  for (let i = 0; i < FOUNDER_LEN; i++) seq[i] = (i & 1 ? 0 : 2) + r.int(2);
  return seq;
}

// Bar colour by share of strong letters: < 0.3, < 0.45, < 0.6 (founders 5/9), < 0.7, < 0.8, < 0.9, >= 0.9.
const STRONG_RGB = [[70, 70, 220], [60, 140, 230], [50, 190, 190], [150, 215, 80], [245, 210, 60], [250, 135, 45], [235, 55, 70]];
const STRONG_HEX = ['#4646dc', '#3c8ce6', '#32bebe', '#96d750', '#f5d23c', '#fa872d', '#eb3746'];
function strongBin(f: number): number { return f < 0.3 ? 0 : f < 0.45 ? 1 : f < 0.6 ? 2 : f < 0.7 ? 3 : f < 0.8 ? 4 : f < 0.9 ? 5 : 6; }

export class StrandWorld implements Sim {
  readonly w = GRID * CELL;
  readonly h = GRID * CELL;
  t = 0;
  /** Observer counter: melts that released a whole, fully bonded complement of a replicator. No rule reads it. */
  births = 0;
  /** Observer: births, letters, strong letters and marked letters of the templates of births, per tide, for the
   *  current tide and the WINDOW - 1 before (fixed slots, so the census does not depend on how often it is read). */
  private win = new Float64Array(WINDOW * 4);
  /** Observer: the template sequences of those births, per tide slot (for the assay's stock). No rule reads them. */
  private copied: Uint8Array[][] = Array.from({ length: WINDOW }, () => []);
  /** Observer hook (write-only, like `births`): called with the template and the new chain at every birth. */
  onBirth: ((template: Chain, copy: Chain) => void) | null = null;
  readonly rng: Rng;
  readonly errors: Errors;
  loose = new Int32Array(SITES * 4);
  private spare = new Int32Array(SITES * 4);
  chains: Chain[] = [];
  private total = 0;

  constructor(seed: number, errors: Errors, stock: { seq: Uint8Array; tag: number }[], placeSeed: number) {
    this.errors = errors;
    this.rng = new Rng(seed ^ 0x6a09e667);
    const place = new Rng(placeSeed);
    for (const s of stock) this.chains.push(chainOf(s.seq.slice(), new Uint8Array(s.seq.length).fill(s.tag), place.int(SITES)));
    for (let i = 0; i < SITES * 4; i++) this.loose[i] = LOOSE_PER_KIND;
    this.total = this.conserved();
  }

  private chanceExp(e: number): boolean {
    if (e <= 0) return true;
    if (e >= 30) return false;
    return this.rng.int(1 << e) === 0;
  }

  step(): void {
    const rng = this.rng, cold = this.t % PERIOD < COLD, errors = this.errors, loose = this.loose;
    const threshold = cold ? HOLD_COLD : HOLD_WARM;
    const n0 = this.chains.length;
    for (let ci = 0; ci < n0; ci++) {
      const c = this.chains[ci];
      const L = c.seq.length, base = c.site * 4, seq = c.seq, dock = c.dock;
      // Dock.
      if (cold) for (let i = 0; i < L; i++) {
        if (dock[i] !== NONE) continue;
        // One draw: bits 0-6 the error roll, 9-11 the docking roll (a wrong kind, when the error fires, is a second draw).
        const r = rng.u32();
        let want = seq[i] ^ 1, flip = 0;
        if (errors !== 'off' && (r & (ERR_DEN - 1)) < ERR_NUM) { if (errors === 'on') want ^= 1 + rng.int(3); else flip = 2; }
        if (((r >>> 9) & (DOCK_DEN - 1)) < loose[base + want]) { loose[base + want]--; dock[i] = want; c.dhid[i] = c.hid[i] ^ flip; }
      }
      // Melt, run by run.
      for (let i = 0; i < L;) {
        if (dock[i] === NONE) { i++; continue; }
        let j = i, H = 0;
        while (j < L && dock[j] !== NONE) { H += HOLD[seq[j] * 4 + dock[j]]; j++; }
        if (this.chanceExp(H - threshold)) this.melt(c, i, j);
        i = j;
      }
      // Join.
      for (let i = 0; i < L - 1; i++) if (!c.join[i] && dock[i] !== NONE && dock[i + 1] !== NONE && (rng.u32() & (JOIN_DEN - 1)) === 0) c.join[i] = 1;
      // One draw: bits 0-10 wear, 11-23 which bond, 24-27 drift, 28-29 direction.
      const r = rng.u32();
      // Wear: one bond breaks.
      if ((r & (WEAR_DEN - 1)) < L - 1) { this.wear(c, ((r >>> 11) & 0x1fff) % (L - 1)); continue; }
      // Drift.
      if (((r >>> 24) & (MOVE_DEN - 1)) === 0) {
        const d = (r >>> 28) & 3, x = c.site % GRID, y = (c.site - x) / GRID;
        c.site = d === 0 ? y * GRID + (x + 1) % GRID : d === 1 ? y * GRID + (x + GRID - 1) % GRID : d === 2 ? ((y + 1) % GRID) * GRID + x : ((y + GRID - 1) % GRID) * GRID + x;
      }
    }
    let m = 0;
    for (let i = 0; i < this.chains.length; i++) if (!this.chains[i].dead) this.chains[m++] = this.chains[i];
    this.chains.length = m;
    this.diffuse();
    this.t++;
    if (this.t % PERIOD === 0) {
      const slot = Math.floor(this.t / PERIOD) % WINDOW;
      this.win.fill(0, slot * 4, slot * 4 + 4); this.copied[slot] = [];
    }
  }

  /** The docked run [a, b) of chain c comes off and splits at its missing bonds. */
  private melt(c: Chain, a: number, b: number) {
    const L = c.seq.length;
    for (let ps = a; ps < b;) {
      let pe = ps;
      while (pe < b - 1 && c.join[pe]) pe++;
      if (pe > ps) {
        // A bonded piece stays in the world as a chain (physics, every condition) ...
        let keep = true;
        if (this.errors !== 'on' && !(ps === 0 && pe === L - 1)) {
          // ... except in the controls, where a piece that did not run end to end along its template is copying
          // error 2: nomut dissolves it; neutral dissolves it and, with the error's chance, flips a hidden mark.
          keep = false;
          if (this.errors === 'mark' && (FRAG_NUM === FRAG_DEN || this.rng.int(FRAG_DEN) < FRAG_NUM)) c.hid[ps] ^= 2;
        }
        if (keep) {
          const piece = chainOf(c.dock.slice(ps, pe + 1), c.dhid.slice(ps, pe + 1), c.site);
          this.chains.push(piece);
          this.observeRelease(c, ps, pe, piece);
        } else for (let k = ps; k <= pe; k++) this.loose[c.site * 4 + c.dock[k]]++;
      } else this.loose[c.site * 4 + c.dock[ps]]++;
      ps = pe + 1;
    }
    for (let k = a; k < b; k++) { c.dock[k] = NONE; if (k < L - 1) c.join[k] = 0; }
    if (a > 0) c.join[a - 1] = 0;
  }

  /** Observer only (no rule reads what it records): a released piece [ps, pe] that ran end to end along a template of
   *  at least REP_MIN letters is a birth; its template goes into the window of recently copied templates. */
  private observeRelease(c: Chain, ps: number, pe: number, piece: Chain) {
    const L = c.seq.length;
    if (ps !== 0 || pe !== L - 1 || L < REP_MIN) return;
    this.births++;
    const slot = Math.floor(this.t / PERIOD) % WINDOW, o = slot * 4;
    this.win[o]++; this.win[o + 1] += L;
    for (let k = 0; k < L; k++) { if (c.seq[k] >= 2) this.win[o + 2]++; if (c.hid[k] & 2) this.win[o + 3]++; }
    this.copied[slot].push(c.seq.slice());
    if (this.onBirth) this.onBirth(c, piece);
  }

  /** Bond k (between letters k and k + 1) of chain c breaks. */
  private wear(c: Chain, k: number) {
    c.dead = true;
    const L = c.seq.length;
    c.join[k] = 0;
    for (const [from, to] of [[0, k + 1], [k + 1, L]]) {
      if (to - from >= 2) {
        const p = chainOf(c.seq.slice(from, to), c.hid.slice(from, to), c.site);
        p.dock.set(c.dock.subarray(from, to)); p.dhid.set(c.dhid.subarray(from, to)); p.join.set(c.join.subarray(from, to - 1));
        this.chains.push(p);
      } else {
        this.loose[c.site * 4 + c.seq[from]]++;
        if (c.dock[from] !== NONE) this.loose[c.site * 4 + c.dock[from]]++;
      }
    }
  }

  /** Each site sends an eighth of each kind to each neighbour; the remainder c mod 8 sends one letter to a random
   *  neighbour with chance (c mod 8) / 8. One 32-bit draw per site, five bits per kind. */
  private diffuse() {
    const rng = this.rng, src = this.loose, dst = this.spare;
    dst.set(src);
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      const i = y * GRID + x, r = rng.u32();
      const nb0 = y * GRID + (x + 1) % GRID, nb1 = y * GRID + (x + GRID - 1) % GRID, nb2 = ((y + 1) % GRID) * GRID + x, nb3 = ((y + GRID - 1) % GRID) * GRID + x;
      for (let k = 0; k < 4; k++) {
        const c = src[i * 4 + k];
        if (c === 0) continue;
        const q = c >> 3;
        if (q) { dst[i * 4 + k] -= 4 * q; dst[nb0 * 4 + k] += q; dst[nb1 * 4 + k] += q; dst[nb2 * 4 + k] += q; dst[nb3 * 4 + k] += q; }
        const bits = (r >>> (k * 5)) & 31;
        if ((bits & 7) < (c & 7)) { const d = bits >> 3; dst[i * 4 + k]--; dst[(d === 0 ? nb0 : d === 1 ? nb1 : d === 2 ? nb2 : nb3) * 4 + k]++; }
      }
    }
    this.spare = src; this.loose = dst;
  }

  conserved(): number {
    let n = 0;
    for (let i = 0; i < this.loose.length; i++) n += this.loose[i];
    for (const c of this.chains) { n += c.seq.length; for (let i = 0; i < c.dock.length; i++) if (c.dock[i] !== NONE) n++; }
    return n;
  }

  census(): Record<string, number> {
    let reps = 0, letters = 0, strong = 0, short = 0;
    const fam = new Map<string, number>();
    for (const c of this.chains) {
      if (c.seq.length < REP_MIN) { short++; continue; }
      reps++; letters += c.seq.length;
      let a = '', b = '';
      for (let i = 0; i < c.seq.length; i++) {
        if (c.seq[i] >= 2) strong++;
        a += 'AUGC'[c.seq[i]]; b += 'AUGC'[c.seq[i] ^ 1];
      }
      const key = a < b ? a : b; fam.set(key, (fam.get(key) ?? 0) + 1);
    }
    let sumSq = 0;
    for (const v of fam.values()) sumSq += v * v;
    let looseAll = 0, looseStrong = 0;
    for (let i = 0; i < SITES; i++) for (let k = 0; k < 4; k++) { const v = this.loose[i * 4 + k]; looseAll += v; if (k >= 2) looseStrong += v; }
    let nb = 0, bl = 0, bs = 0, bm = 0;
    for (let k = 0; k < WINDOW; k++) { nb += this.win[k * 4]; bl += this.win[k * 4 + 1]; bs += this.win[k * 4 + 2]; bm += this.win[k * 4 + 3]; }
    return {
      replicators: reps,
      births: this.births,
      copyLen: nb ? bl / nb : 0,
      copyStrong: bl ? bs / bl : 0,
      copyMarked: bl ? bm / bl : 0,
      meanLen: reps ? letters / reps : 0,
      strong: letters ? strong / letters : 0,
      diversity: reps ? (reps * reps) / sumSq : 0,
      short,
      looseStrong: looseAll ? looseStrong / looseAll : 0,
      loose: looseAll / this.total,
    };
  }

  render(out: Uint8ClampedArray): void {
    const cold = this.t % PERIOD < COLD;
    const W = this.w;
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      const site = y * GRID + x;
      let v = 0; for (let k = 0; k < 4; k++) v += this.loose[site * 4 + k];
      const g = Math.min(20, v >> 1);
      const r = cold ? 4 + (g >> 2) : 14 + (g >> 1), gg = cold ? 6 + (g >> 2) : 8 + (g >> 2), b = cold ? 14 + g : 6;
      for (let py = 0; py < CELL; py++) for (let px = 0; px < CELL; px++) {
        const o = ((y * CELL + py) * W + x * CELL + px) * 4;
        out[o] = r; out[o + 1] = gg; out[o + 2] = b; out[o + 3] = 255;
      }
    }
    // Up to four chains per site, three rows each: a two-row bar (length = letters, colour = share of strong letters,
    // dim if shorter than a replicator, white end pixel if longer than 10), then a row grey under each docked letter.
    // Replicator-length chains are drawn first; shorter ones fill any rows left, at a quarter brightness.
    const rowsUsed = new Uint8Array(SITES);
    for (const pass of [0, 1]) for (const c of this.chains) {
      const L = c.seq.length, dim = L < REP_MIN ? 2 : 0;
      if ((dim ? 1 : 0) !== pass || rowsUsed[c.site] >= 4) continue;
      const row = rowsUsed[c.site]++;
      const sx = (c.site % GRID) * CELL + 1, sy = Math.floor(c.site / GRID) * CELL + row * 3;
      let ns = 0; for (const x of c.seq) if (x >= 2) ns++;
      const [cr, cg, cb] = STRONG_RGB[strongBin(ns / L)];
      const shown = Math.min(L, CELL - 1);
      for (let k = 0; k < shown; k++) {
        const white = L > CELL - 2 && k === shown - 1;
        for (let dy = 0; dy < 2; dy++) {
          const o = ((sy + dy) * W + sx + k) * 4;
          out[o] = white ? 255 : cr >> dim; out[o + 1] = white ? 255 : cg >> dim; out[o + 2] = white ? 255 : cb >> dim;
        }
        if (c.dock[k] !== NONE) { const o = ((sy + 2) * W + sx + k) * 4; out[o] = out[o + 1] = out[o + 2] = 170; }
      }
    }
  }

  /** Observer: every template that released a full copy in the current tide and the WINDOW - 1 before, in order (one
   *  entry per birth). */
  recentlyCopied(): Uint8Array[] { return this.copied.flat(); }

  digest(): number {
    let h = fnv(this.loose);
    h = fnv([this.t, this.births, this.chains.length, ...this.rng.state(), ...this.win], h);
    for (const c of this.chains) { h = fnv([c.site, c.seq.length], h); h = fnv(c.seq, h); h = fnv(c.hid, h); h = fnv(c.dock, h); h = fnv(c.dhid, h); h = fnv(c.join, h); }
    return h;
  }
}

function errorsFor(condition: Condition): Errors {
  return condition === 'evolve' ? 'on' : condition === 'nomut' ? 'off' : 'mark';
}

export function createStrands(seed: number, condition: Condition): StrandWorld {
  const f = founderSeq(seed);
  return new StrandWorld(seed, errorsFor(condition), Array.from({ length: FOUNDERS }, () => ({ seq: f, tag: 0 })), Math.imul(seed, 0x9e3779b1) ^ 0x1234);
}

/** One assay world: 128 founder-side chains (tag 0) and stock-side chains (tag 1) drawn until they hold at least as
 *  many letters, so the halves are half and half by letters. Returns the share of replicator letters carrying tag 1
 *  at the start and at the end. */
function assayWorld(seed: number, world: number, a: Uint8Array[], b: Uint8Array[], pick: Rng, steps: number): [number, number] {
  const stock: { seq: Uint8Array; tag: number }[] = [];
  let lettersB = 0, lettersA = 0;
  for (let i = 0; i < ASSAY_STOCK; i++) { const q = b[pick.int(b.length)]; stock.push({ seq: q, tag: 0 }); lettersB += q.length; }
  while (lettersA < lettersB) { const q = a[pick.int(a.length)]; stock.push({ seq: q, tag: 1 }); lettersA += q.length; }
  const w = new StrandWorld(seed * 31 + world + 1000, 'off', stock, pick.u32());
  const share = () => {
    let mine = 0, all = 0;
    for (const c of w.chains) if (c.seq.length >= REP_MIN) for (const x of c.hid) { all++; mine += x & 1; }
    return all ? mine / all : 0.5;
  };
  const start = share();
  for (let i = 0; i < steps; i++) w.step();
  return [start, share()];
}

function summarise(shares: number[]): { mean: number; sd: number; text: string } {
  const mean = shares.reduce((s, x) => s + x, 0) / shares.length;
  const sd = Math.sqrt(shares.reduce((s, x) => s + (x - mean) ** 2, 0) / (shares.length - 1));
  return { mean, sd, text: shares.map((x) => x.toFixed(2)).join(' ') };
}

/** Head-to-head: what was being copied at the end of the run (tag 1) against founder chains (tag 0), equal letters on
 *  each side, in ASSAY_WORLDS fresh worlds with both copying errors off (nomut physics). Share = tagged letters among
 *  letters in replicator-length chains. */
export function assayStrands(seed: number, condition: Condition, steps = MOVIE_STEPS, assaySteps = ASSAY_STEPS): AssayResult {
  const run = createStrands(seed, condition);
  for (let i = 0; i < steps; i++) run.step();
  // The stock is what the observer finds replicating at the end: the templates of births in the current tide and the
  // WINDOW - 1 before, one entry per birth (inert fragments, which never copy, are left out).
  const end = run.recentlyCopied();
  if (end.length === 0) return { share: 0, note: 'no births in the last tides of the run' };
  const pick = new Rng(Math.imul(seed, 0x27d4eb2f) ^ 0xa55a);
  const shares: number[] = [], starts: number[] = [];
  for (let k = 0; k < ASSAY_WORLDS; k++) { const [s0, s1] = assayWorld(seed, k, end, [founderSeq(seed)], pick, assaySteps); starts.push(s0); shares.push(s1); }
  const s = summarise(shares), s0 = summarise(starts);
  let len = 0; for (const q of end) len += q.length;
  return { share: s.mean, note: `${ASSAY_WORLDS} worlds, nomut physics (same rates, no copying errors), halves equal by letters, ${assaySteps} steps; share at start ${s0.mean.toFixed(3)}; per world at end ${s.text}; sd ${s.sd.toFixed(3)}; stock: ${end.length} templates copied in the current tide and the ${WINDOW - 1} before, mean length ${(len / end.length).toFixed(1)}` };
}

/** The null: founder chains tagged 1 against founder chains tagged 0, same procedure. */
export function founderNull(seed: number, assaySteps = ASSAY_STEPS): { mean: number; sd: number; text: string } {
  const pick = new Rng(Math.imul(seed, 0x27d4eb2f) ^ 0xa55a);
  const f = [founderSeq(seed)], shares: number[] = [];
  for (let k = 0; k < ASSAY_WORLDS; k++) shares.push(assayWorld(seed, k, f, f, pick, assaySteps)[1]);
  return summarise(shares);
}

const def: SimDef = {
  key: 'strands',
  title: 'Strands',
  summary: 'Letters A, U, G and C drift through a pool and bond into chains of any length. In the cold, loose letters pair with a chain one by one and bond to their neighbours; in the warm the paired run melts off and stays as a new chain, the complement, or as pieces if it did not finish. Strong G-C pairs start a copy more easily but hold on harder, short chains copy fast but need strong letters to keep their copy docked, bonds wear out one at a time, and every copy draws on a finite supply of each letter.',
  legend: [
    { colour: '#04060e', label: 'cold tide (blue tint, brighter where loose letters are plentiful)' },
    { colour: '#0e0806', label: 'warm tide (brown tint)' },
    { colour: STRONG_HEX[0], label: 'a chain: bar length = its letters (white end if longer than 10); colour = share of strong letters (G, C) below 0.3' },
    { colour: STRONG_HEX[1], label: 'strong share 0.3 to 0.45' },
    { colour: STRONG_HEX[2], label: 'strong share 0.45 to 0.6 (founders: 5 of 9 letters)' },
    { colour: STRONG_HEX[3], label: 'strong share 0.6 to 0.7' },
    { colour: STRONG_HEX[4], label: 'strong share 0.7 to 0.8' },
    { colour: STRONG_HEX[5], label: 'strong share 0.8 to 0.9' },
    { colour: STRONG_HEX[6], label: 'strong share 0.9 or more' },
    { colour: '#aaaaaa', label: 'grey under a letter: a loose letter docked there, a copy being built (quarter-bright bars: chains of 2 or 3 letters, too short to count as replicators, drawn only where a site has room)' },
  ],
  traits: ['copyLen', 'copyStrong', 'copyMarked'],
  movieSteps: MOVIE_STEPS,
  stepsPerFrame: 4,
  closeup: (sim, twin) => new Closeup(sim as StrandWorld, twin as StrandWorld | undefined),
  create: createStrands,
  assay: assayStrands,
};

export default def;
