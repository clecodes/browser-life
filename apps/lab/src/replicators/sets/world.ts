/**
 * The `sets` lattice: W x H wells, each holding integer counts of every molecule kind (chem.ts). One step:
 *
 * 1. Catalysed reactions in each well. For every catalyst kind present, every join edge c: a + b -> ab fires
 *    k * n_c * n_a * n_b / 2^RATE_SHIFT times (stochastic rounding: the fraction fires with that chance), capped by
 *    what is there; every cut edge c: x -> a + b fires k * n_c * n_x / 2^CUT_SHIFT times. Units are moved, never made.
 * 2. Food chemistry: monomers pair into dimers and dimers split again, uncatalysed, blind to everything else.
 * 3. Decay: each polymer of length >= 3 falls apart into its monomers, each bond with chance 1/DECAY_DEN per step.
 *    This is the entropy drain that keeps food cycling (energy is implicitly supplied to every join, as by
 *    activated monomers, so energy is open while matter is closed).
 * 4. Novelty (`novelty` on, the evolve condition): a few uncatalysed joins and cuts of randomly picked molecules in
 *    random wells. This is the only way a kind can appear that the catalysts present do not make.
 * 5. Diffusion: food (monomers and dimers) moves fast between neighbouring wells (torus) every step; longer polymers
 *    move slowly, every DIFF_EVERY steps.
 *
 * Marks (optional, `marks` = number of mark values). Every non-food molecule carries a mark that no rate reads. A
 * product of a join keeps the mark of the polymer it was built on (its first non-food piece); a product made from
 * food alone takes a mark drawn from the catalyst kind's molecules in that well (it descends from the set that
 * made it); pieces of a cut keep the mark of the molecule that was cut; molecules that move take their marks along. Marks are kept with
 * their own Rng, so the counts n, and therefore every rate, are bit for bit the same with marks on or off. They
 * serve two uses: the assay's hidden origin tag (2 marks), and the `neutral` condition, where instead of chemical
 * novelty a few molecules per step get a new mark (`markNovelty`), giving variation that is inherited and changes
 * no rate.
 */
import { Rng, fnv } from '../rng.ts';
import { BITS, type Chemistry, FOOD_KINDS, LEN, NK, ONES, joinOf, kindId } from './chem.ts';

export interface WorldOpts {
  W: number; H: number;
  novelty: boolean;      // chemical novelty (uncatalysed joins and cuts)
  marks: number;         // 0 = no marks, else number of mark values
  markNovelty: boolean;  // neutral: novelty events re-mark a molecule instead of making a new kind
}

/** Rate constants. One object so the survey helper can sweep them; the model never changes them at run time. */
export const P = {
  RATE_SHIFT: 17,        // catalysed join: k * n_c * n_a * n_b / 2^RATE_SHIFT events per step
  CUT_SHIFT: 14,         // catalysed cut: k * n_c * n_x / 2^CUT_SHIFT
  DIMER_SHIFT: 13,       // food chemistry: m + m' -> dimer at n_m * n_m' / 2^DIMER_SHIFT
  DIMER_SPLIT_DEN: 16,   // and each dimer splits with chance 1/16 per step
  DECAY_DEN: 256,        // each bond of a polymer (length >= 3) breaks with chance 1/DECAY_DEN per step
  FOOD_D_DEN: 2,         // fraction 1/FOOD_D_DEN of each food kind leaves a well per step
  POLY_D_DEN: 12,        // fraction 1/POLY_D_DEN of each polymer kind leaves a well per diffusion pass
  DIFF_EVERY: 4,         // polymers diffuse every DIFF_EVERY steps (so 1/48 per step on average)
  NOVEL_DEN: 32768,      // novelty: one uncatalysed join and one uncatalysed cut per NOVEL_DEN wells per step
};
export const FOOD_PER_WELL = 640;                // monomer units per well
const NCAT = NK - FOOD_KINDS;

export class World {
  readonly W: number; readonly H: number; readonly N: number;
  n: Int32Array; private nx: Int32Array;
  /** Mark counts per well, kind and mark value (non-food kinds only), or null. */
  mk: Int32Array | null; private mkx: Int32Array | null;
  readonly M: number;
  readonly rng: Rng; private mrng: Rng;
  t = 0;
  readonly opts: WorldOpts; readonly chem: Chemistry;
  private nb: Int32Array;
  private tmp: Int32Array;

  constructor(seed: number, chem: Chemistry, opts: WorldOpts) {
    this.opts = opts; this.chem = chem;
    this.W = opts.W; this.H = opts.H; this.N = opts.W * opts.H;
    this.n = new Int32Array(this.N * NK); this.nx = new Int32Array(this.N * NK);
    this.M = opts.marks;
    this.mk = this.M ? new Int32Array(this.N * NK * this.M) : null;
    this.mkx = this.M ? new Int32Array(this.N * NK * this.M) : null;
    this.tmp = new Int32Array(Math.max(1, this.M));
    this.rng = new Rng(seed); this.mrng = new Rng(seed ^ 0x7a6b);
    this.nb = new Int32Array(this.N * 4);
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const w = y * this.W + x;
      this.nb[w * 4] = y * this.W + ((x + 1) % this.W); this.nb[w * 4 + 1] = y * this.W + ((x + this.W - 1) % this.W);
      this.nb[w * 4 + 2] = ((y + 1) % this.H) * this.W + x; this.nb[w * 4 + 3] = ((y + this.H - 1) % this.H) * this.W + x;
    }
  }

  /** Fill every well with food only. */
  fillFood(): void {
    for (let w = 0; w < this.N; w++) { this.n[w * NK] = FOOD_PER_WELL >> 1; this.n[w * NK + 1] = FOOD_PER_WELL - (FOOD_PER_WELL >> 1); }
  }

  /** Put `count` molecules of kind k (mark `mark`) into well w, paid for out of that well's free monomers so units
   *  stay as they were. Setup only; throws if the monomers are not there. */
  plant(w: number, k: number, count: number, mark = 0): void {
    const b = w * NK, zeros = (LEN[k] - ONES[k]) * count, ones = ONES[k] * count;
    if (this.n[b] < zeros || this.n[b + 1] < ones) throw new Error(`plant: well ${w} lacks monomers for ${count} of kind ${k}`);
    this.n[b] -= zeros; this.n[b + 1] -= ones; this.n[b + k] += count;
    if (this.mk && k >= FOOD_KINDS) this.mk[(b + k) * this.M + mark] += count;
  }

  private sround(num: number, shift: number): number {
    const q = Math.floor(num / (1 << shift)), r = num - q * (1 << shift);
    return r > 0 && (this.rng.u32() >>> (32 - shift)) < r ? q + 1 : q;
  }
  private sfrac(count: number, num: number, den: number): number {
    const x = count * num, q = Math.floor(x / den), r = x - q * den;
    return r > 0 && this.rng.int(den) < r ? q + 1 : q;
  }

  // ---- marks (mark Rng only; nothing below changes n) ----
  /** Remove m molecules of slot i (non-food) from its marks, drawn without replacement; their marks go to `into`
   *  (added) when given. `total` is the slot's count before removal. */
  private markTake(mk: Int32Array, i: number, m: number, total: number, into: Int32Array | null): void {
    const M = this.M, o = i * M;
    for (let j = 0; j < m; j++) {
      let r = this.mrng.int(total - j), v = 0;
      while (r >= mk[o + v]) { r -= mk[o + v]; v++; }
      mk[o + v]--; if (into) into[v]++;
    }
  }
  /** Marks for m new products made by catalyst slot ci: each drawn from the catalyst's marks (with replacement). */
  private markDraw(ci: number, m: number): void {
    const mk = this.mk!, M = this.M, o = ci * M, nc = this.n[ci], t = this.tmp;
    t.fill(0);
    for (let j = 0; j < m; j++) {
      let r = this.mrng.int(nc), v = 0;
      while (r >= mk[o + v]) { r -= mk[o + v]; v++; }
      t[v]++;
    }
  }
  private markAdd(i: number, from: Int32Array): void {
    const mk = this.mk!, o = i * this.M; for (let v = 0; v < this.M; v++) mk[o + v] += from[v];
  }

  step(): void {
    const { n, chem } = this, mk = this.mk;
    const J = chem.join, JS = chem.joinStart, C = chem.cut, CS = chem.cutStart;
    for (let w = 0; w < this.N; w++) {
      const b = w * NK;
      // 1. catalysed reactions (only kinds of length >= 3 catalyse); start at a random catalyst so no kind always
      //    goes first.
      const off = this.rng.int(NCAT);
      for (let jj = 0; jj < NCAT; jj++) {
        let c = FOOD_KINDS + off + jj; if (c >= NK) c -= NCAT;
        if (n[b + c] === 0) continue;
        for (let r = JS[c]; r < JS[c + 1]; r++) {
          const nc = n[b + c]; if (nc === 0) break;
          const a = J[r * 4], bb = J[r * 4 + 1], p = J[r * 4 + 2], k = J[r * 4 + 3];
          const na = n[b + a], nb = n[b + bb];
          if (na === 0 || nb === 0) continue;
          const pairs = a === bb ? na * (na - 1) : na * nb; if (pairs === 0) continue;
          let ev = this.sround(k * nc * pairs, P.RATE_SHIFT);
          if (ev === 0) continue;
          const cap = a === bb ? na >> 1 : Math.min(na, nb); if (ev > cap) ev = cap;
          if (mk) {
            // the product descends from the polymer it was built on (the first non-food piece), or, when both
            // pieces are food, from the catalyst that made it
            this.tmp.fill(0);
            if (a >= FOOD_KINDS) {
              this.markTake(mk, b + a, ev, na, this.tmp);
              if (bb >= FOOD_KINDS) this.markTake(mk, b + bb, ev, a === bb ? na - ev : nb, null);
            } else if (bb >= FOOD_KINDS) this.markTake(mk, b + bb, ev, nb, this.tmp);
            else this.markDraw(b + c, ev);
            this.markAdd(b + p, this.tmp);
          }
          n[b + a] -= ev; n[b + bb] -= ev; n[b + p] += ev;
        }
        for (let r = CS[c]; r < CS[c + 1]; r++) {
          const nc = n[b + c]; if (nc === 0) break;
          const x = C[r * 4], a = C[r * 4 + 1], bb = C[r * 4 + 2], k = C[r * 4 + 3];
          const nxx = n[b + x]; if (nxx === 0) continue;
          let ev = this.sround(k * nc * nxx, P.CUT_SHIFT);
          if (ev === 0) continue;
          if (ev > nxx) ev = nxx;
          if (mk) { // the pieces keep the mark of the molecule that was cut
            this.tmp.fill(0); this.markTake(mk, b + x, ev, nxx, this.tmp);
            if (a >= FOOD_KINDS) this.markAdd(b + a, this.tmp);
            if (bb >= FOOD_KINDS) this.markAdd(b + bb, this.tmp);
          }
          n[b + x] -= ev; n[b + a] += ev; n[b + bb] += ev;
        }
      }
      // 2. food chemistry: monomers pair into dimers and dimers split, uncatalysed and blind to kind.
      for (let d = 2; d < FOOD_KINDS; d++) {
        const a = BITS[d] >> 1, c = BITS[d] & 1, na = n[b + a], nc = n[b + c];
        let ev = this.sround(a === c ? na * (na - 1) : na * nc, P.DIMER_SHIFT);
        const cap = a === c ? na >> 1 : Math.min(na, nc); if (ev > cap) ev = cap;
        const sp = this.sfrac(n[b + d], 1, P.DIMER_SPLIT_DEN);
        n[b + a] -= ev; n[b + c] -= ev; n[b + d] += ev - sp; n[b + a] += sp; n[b + c] += sp;
      }
      // 3. decay of every longer polymer into monomers.
      for (let k = FOOD_KINDS; k < NK; k++) {
        const m = n[b + k]; if (m === 0) continue;
        const ev = this.sfrac(m, LEN[k] - 1, P.DECAY_DEN); if (ev === 0) continue;
        if (mk) this.markTake(mk, b + k, ev, m, null);
        n[b + k] -= ev; n[b] += ev * (LEN[k] - ONES[k]); n[b + 1] += ev * ONES[k];
      }
    }
    // 4. novelty: rare uncatalysed joins and cuts of randomly chosen molecules (evolve), or re-marking (neutral).
    if (this.opts.novelty) {
      const joins = this.sfrac(this.N, 1, P.NOVEL_DEN);
      for (let i = 0; i < joins; i++) this.novelJoin(this.rng.int(this.N));
      const cuts = this.sfrac(this.N, 1, P.NOVEL_DEN);
      for (let i = 0; i < cuts; i++) this.novelCut(this.rng.int(this.N));
    }
    if (this.opts.markNovelty && mk) {
      const x = 2 * this.N, ev = Math.floor(x / P.NOVEL_DEN) + (this.mrng.int(P.NOVEL_DEN) < x % P.NOVEL_DEN ? 1 : 0);
      for (let i = 0; i < ev; i++) this.remark(this.mrng.int(this.N));
    }
    this.diffuse(this.t % P.DIFF_EVERY === P.DIFF_EVERY - 1);
    this.t++;
  }

  private pickMolecule(b: number, from: number): number {
    let tot = 0; for (let k = from; k < NK; k++) tot += this.n[b + k];
    if (tot === 0) return -1;
    let r = this.rng.int(tot);
    for (let k = from; k < NK; k++) { r -= this.n[b + k]; if (r < 0) return k; }
    return -1;
  }
  private novelJoin(w: number): void {
    const b = w * NK, a = this.pickMolecule(b, 0), c = this.pickMolecule(b, 0);
    if (a < 0 || c < 0) return;
    const p = joinOf(a, c); if (p < 0) return;
    if (a === c && this.n[b + a] < 2) return;
    if (this.mk) { // the product keeps the first piece's mark (or mark 0 if both pieces are food)
      this.tmp.fill(0);
      if (a >= FOOD_KINDS) this.markTake(this.mk, b + a, 1, this.n[b + a], this.tmp); else this.tmp[0] = 1;
      if (c >= FOOD_KINDS) this.markTake(this.mk, b + c, 1, this.n[b + c] - (a === c ? 1 : 0), null);
      if (p >= FOOD_KINDS) this.markAdd(b + p, this.tmp);
    }
    this.n[b + a]--; this.n[b + c]--; this.n[b + p]++;
  }
  private novelCut(w: number): void {
    const b = w * NK, x = this.pickMolecule(b, FOOD_KINDS); if (x < 0) return;
    const at = 1 + this.rng.int(LEN[x] - 1), lb = LEN[x] - at;
    const a = kindId(at, BITS[x] >> lb), c = kindId(lb, BITS[x] & ((1 << lb) - 1));
    if (this.mk) {
      this.tmp.fill(0); this.markTake(this.mk, b + x, 1, this.n[b + x], this.tmp);
      if (a >= FOOD_KINDS) this.markAdd(b + a, this.tmp);
      if (c >= FOOD_KINDS) this.markAdd(b + c, this.tmp);
    }
    this.n[b + x]--; this.n[b + a]++; this.n[b + c]++;
  }
  /** Neutral novelty: one non-food molecule in well w gets a different mark. Mark Rng only. */
  private remark(w: number): void {
    const b = w * NK, mk = this.mk!, M = this.M;
    let tot = 0; for (let k = FOOD_KINDS; k < NK; k++) tot += this.n[b + k];
    if (tot === 0) return;
    let r = this.mrng.int(tot), k = FOOD_KINDS;
    for (; k < NK; k++) { r -= this.n[b + k]; if (r < 0) break; }
    this.tmp.fill(0); this.markTake(mk, b + k, 1, this.n[b + k], this.tmp);
    let v = 0; while (this.tmp[v] === 0) v++;
    mk[(b + k) * M + (v + 1 + this.mrng.int(M - 1)) % M]++;
  }

  /** Molecules that leave pick neighbours; counts leaving are taken from the state at the start of the pass and
   *  written to a second buffer, so the order of wells does not matter. Food moves every step, polymers only on
   *  passes with `polymers` set. */
  private diffuse(polymers: boolean): void {
    const { n, nx, nb } = this, mk = this.mk, mkx = this.mkx, M = this.M;
    nx.set(n); if (polymers && mk && mkx) mkx.set(mk);
    const top = polymers ? NK : FOOD_KINDS;
    for (let w = 0; w < this.N; w++) {
      const b = w * NK;
      for (let k = 0; k < top; k++) {
        const m = n[b + k]; if (m === 0) continue;
        const out = this.sfrac(m, 1, k < FOOD_KINDS ? P.FOOD_D_DEN : P.POLY_D_DEN);
        if (out === 0) continue;
        nx[b + k] -= out;
        // split `out` evenly over the four neighbours; the remainder (0..3) goes to distinct random neighbours
        const q = out >> 2, rest = out & 3, rot = rest ? this.rng.u32() & 3 : 0;
        let left = m;
        for (let d = 0; d < 4; d++) {
          const s = q + (((d - rot) & 3) < rest ? 1 : 0); if (s === 0) continue;
          const to = nb[w * 4 + d] * NK + k;
          nx[to] += s;
          if (mk && mkx && k >= FOOD_KINDS) {
            // draw from the snapshot (it is scratch after this pass), move in the new buffer
            this.tmp.fill(0); this.markTake(mk, b + k, s, left, this.tmp);
            const o = to * M, f = (b + k) * M;
            for (let v = 0; v < M; v++) { mkx[o + v] += this.tmp[v]; mkx[f + v] -= this.tmp[v]; }
          }
          left -= s;
        }
      }
    }
    this.n = nx; this.nx = n;
    if (polymers && mk && mkx) { this.mk = mkx; this.mkx = mk; }
  }

  units(): number { let s = 0; for (let w = 0; w < this.N; w++) for (let k = 0; k < NK; k++) s += this.n[w * NK + k] * LEN[k]; return s; }
  digest(): number {
    const r = this.rng.state(); let h = fnv(this.n, fnv(r, fnv([this.t])));
    if (this.mk) h = fnv(this.mk, fnv(this.mrng.state(), h));
    return h;
  }
}
