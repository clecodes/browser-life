// Tissue world kernel (rung 1, "cells"): a conservative Kawasaki unit-swap lattice with pair energies, food
// light/synthesis/decay and dissolved transport. Integer arithmetic only, counter-based PRNG, matter exactly
// conserved. Mortar (rung 2a, pass 3) is built; flow and erosion (rung 3) are not: their flags must be false.
// Amendment 2026-12-09 adds optional growth/turnover knobs (extrudeMax, kStarve16, starveF, permLoss, wallWater), all off by default.
// Contract: docs/tissue-2026-12-08/SPEC.md.

export const WIDTH = 128;
export const HEIGHT = 128;
export const N = WIDTH * HEIGHT;
export const CAP = 8;
export const RULE_VERSION = 1;
export const LABEL_EVERY = 25;
export const LOCK_AGE = 8;
export const DRAG_NO_FLOW = 512;
export const Q_EMPTY = 128 * 256;
const HEAD = 127 * 256;
const MATTER_LIMIT = 1 << 23;

export const SP_W = 0;
export const SP_C1 = 1;
export const SP_C2 = 2;
export const SP_H = 3;
export const SP_M = 4;

export function mix(counter: number): number {
  counter = Math.imul(counter ^ (counter >>> 16), 0x7feb352d);
  counter = Math.imul(counter ^ (counter >>> 15), 0x846ca68b);
  return (counter ^ (counter >>> 16)) >>> 0;
}

export function clockOf(seed: number, step: number): number {
  return mix((seed ^ Math.imul(step, 0x6c8e9cf5)) | 0);
}

export function rnd(clock: number, id: number, salt: number): number {
  return mix((clock ^ Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) | 0);
}

/** floor(x * p16 / 65536 + r16 / 65536), exact for x < 2^30, p16 and r16 in 0..65535. */
export function stoch(x: number, p16: number, r16: number): number {
  return (x >>> 16) * p16 + ((((x & 0xffff) * p16) + r16) >>> 16);
}

export interface TissueFlags {
  mortar: boolean;
  flow: boolean;
  erosion: boolean;
}

export interface TissueConfig {
  seed: number;
  flags: TissueFlags;
  /** 5x5 symmetric pair energies over (W, C1, C2, H, M). */
  chi: number[][];
  decay16: number;
  mobM16: number;
  A0: number;
  kLight16: number;
  kSyn16: number;
  kSynH16: number;
  kDecay16: number;
  diffBase: number;
  kPrecip16: number;
  mCap: number;
  shelterMax: number;
  eroThr: number;
  kEro: number;
  dM: number;
  dH: number;
  dC: number;
  flowEvery: number;
  sweeps: number;
  /** Amendment 2026-12-09: longest vacancy displacement chain (in hops) a synthesis at a full site may use. 0 = off. */
  extrudeMax: number;
  /** Amendment 2026-12-09 route 1 (nutrient-limited turnover). Extra decay per unit where F < starveF: kStarve16 * (starveF - F) / starveF. 0 = off. */
  kStarve16: number;
  starveF: number;
  /** Route 1b: droplet material blocks dissolved transport: face open = CAP - max(M) - ((permLoss * (Xa + Xb)) >> 4), X = C1 + C2 + H. 0 = off. */
  permLoss: number;
  /** Amendment 2026-12-09: 1 = the walls at x = 0 and x = 127 border a virtual pure-water neighbour (W = 8) instead of nothing. */
  wallWater: number;
  /** Amendment route 2: finite-range repulsion of total core density, kRep 0 = off; repR = box radius of the density. */
  kRep: number;
  repR: number;
  /** Pass 3 (sitting 2b): optional hold time of a locking gap before it precipitates; absent = LOCK_AGE (8). Absent from defaultConfig(). */
  lockAge?: number;
}

export function defaultChi(): number[][] {
  const c = Array.from({ length: 5 }, () => new Array<number>(5).fill(0));
  const set = (a: number, b: number, v: number) => {
    c[a][b] = v;
    c[b][a] = v;
  };
  set(SP_W, SP_C1, 8);
  set(SP_W, SP_C2, 8);
  set(SP_W, SP_H, 2);
  set(SP_W, SP_M, 3);
  set(SP_C1, SP_C2, 2);
  set(SP_C1, SP_H, 2);
  set(SP_C2, SP_H, 2);
  set(SP_C1, SP_M, 6);
  set(SP_C2, SP_M, 6);
  set(SP_H, SP_M, 1);
  return c;
}

export const RUNG1: TissueFlags = { mortar: false, flow: false, erosion: false };
export const RUNG2: TissueFlags = { mortar: true, flow: false, erosion: false };
export const RUNG3: TissueFlags = { mortar: true, flow: true, erosion: true };
export const NO_MORTAR: TissueFlags = { mortar: false, flow: true, erosion: true };
export const NO_FLOW: TissueFlags = { mortar: true, flow: false, erosion: true };
export const NO_EROSION: TissueFlags = { mortar: true, flow: true, erosion: false };

export function defaultConfig(seed: number, flags: TissueFlags = RUNG1): TissueConfig {
  return {
    seed,
    flags: { ...flags },
    chi: defaultChi(),
    decay16: 64700,
    mobM16: 400,
    A0: 6,
    kLight16: 300,
    kSyn16: 400,
    kSynH16: 300,
    kDecay16: 60,
    diffBase: 8,
    kPrecip16: 900,
    mCap: 20,
    shelterMax: 1024,
    eroThr: 1024,
    kEro: 2,
    dM: 32,
    dH: 8,
    dC: 6,
    flowEvery: 8,
    sweeps: 16,
    extrudeMax: 0,
    kStarve16: 0,
    starveF: 4,
    permLoss: 0,
    wallWater: 0,
    kRep: 0,
    repR: 4,
  };
}

/** The dial names a calibration round may move at rung 1 (spec section 7). */
export const RUNG1_DIALS = ["decay16", "A0", "kLight16", "kSyn16", "kSynH16", "kDecay16", "diffBase"] as const;

export function validateConfig(cfg: TissueConfig): void {
  const fail = (m: string): never => {
    throw new Error(`tissue config: ${m}`);
  };
  const c = cfg.chi;
  if (c.length !== 5) fail("chi must be 5x5");
  for (let a = 0; a < 5; a++) {
    if (c[a].length !== 5) fail("chi must be 5x5");
    if (c[a][a] !== 0) fail("chi diagonal must be 0");
    for (let b = 0; b < 5; b++) {
      if (!Number.isInteger(c[a][b]) || c[a][b] < 0 || c[a][b] > 15) fail("chi entries are integers 0..15");
      if (c[a][b] !== c[b][a]) fail("chi must be symmetric");
    }
  }
  for (const core of [SP_C1, SP_C2]) {
    if (!(c[core][SP_W] > c[core][SP_H] + c[SP_H][SP_W])) fail("cores must be wrapped by shell: chi.CW > chi.CH + chi.HW");
  }
  const young = c[SP_H][SP_W] - c[SP_M][SP_H];
  if (!(young > 0)) fail("mortar must partially wet shell: chi.HW - chi.MH > 0");
  if (!(young < c[SP_M][SP_W])) fail("mortar must not spread: chi.HW - chi.MH < chi.MW");
  if (!(c[SP_C1][SP_C2] < c[SP_C1][SP_H] + c[SP_C2][SP_H])) fail("cores must touch: strict chi.C1C2 < chi.C1H + chi.C2H");
  const intIn = (name: string, v: number, lo: number, hi: number) => {
    if (!Number.isInteger(v) || v < lo || v > hi) fail(`${name} must be an integer in ${lo}..${hi} (got ${v})`);
  };
  intIn("decay16", cfg.decay16, 1, 65535);
  intIn("mobM16", cfg.mobM16, 0, 65535);
  intIn("A0", cfg.A0, 0, 64);
  intIn("kLight16", cfg.kLight16, 0, 8191);
  intIn("kSyn16", cfg.kSyn16, 0, 2047);
  intIn("kSynH16", cfg.kSynH16, 0, 2047);
  intIn("kDecay16", cfg.kDecay16, 0, 65535);
  intIn("diffBase", cfg.diffBase, 1, 32);
  intIn("kPrecip16", cfg.kPrecip16, 0, 2047);
  intIn("mCap", cfg.mCap, 1, 72);
  intIn("kEro", cfg.kEro, 0, 255);
  intIn("extrudeMax", cfg.extrudeMax, 0, 8);
  intIn("kStarve16", cfg.kStarve16, 0, 65535 - 2047);
  intIn("starveF", cfg.starveF, 1, 64);
  intIn("permLoss", cfg.permLoss, 0, 8);
  intIn("wallWater", cfg.wallWater, 0, 1);
  intIn("kRep", cfg.kRep, 0, 15);
  intIn("repR", cfg.repR, 1, 6);
  intIn("shelterMax", cfg.shelterMax, 1, 65535);
  if (cfg.lockAge !== undefined) intIn("lockAge", cfg.lockAge, 1, 255);
  if (cfg.flags.flow || cfg.flags.erosion) fail("flow and erosion are not built (rung 2 mortar only)");
}

export interface Snapshot {
  step: number;
  W: Uint8Array;
  C1: Uint8Array;
  C2: Uint8Array;
  H: Uint8Array;
  M: Uint8Array;
  A: Uint32Array;
  F: Uint32Array;
  fluxX: Int32Array;
  fluxY: Int32Array;
}

const GRID = 6;

export class TissueWorld {
  readonly cfg: TissueConfig;
  step_ = 0;
  readonly W = new Uint8Array(N);
  readonly C1 = new Uint8Array(N);
  readonly C2 = new Uint8Array(N);
  readonly H = new Uint8Array(N);
  readonly M = new Uint8Array(N);
  A = new Uint32Array(N);
  F = new Uint32Array(N);
  private A2 = new Uint32Array(N);
  private F2 = new Uint32Array(N);
  readonly p = new Int32Array(N);
  readonly fluxX = new Int32Array(N);
  readonly fluxY = new Int32Array(N);
  readonly cid = new Uint16Array(N);
  readonly age = new Uint8Array(N);
  /** species planes in index order W, C1, C2, H, M */
  private readonly ph: Uint8Array[];
  private readonly accept = new Uint16Array(8192);
  /** dChi[(s*5+t)*5 + m] = chi[t][m] - chi[s][m] */
  private readonly dChi = new Int32Array(25 * 5);
  private readonly chiFlat = new Int32Array(25);
  T0 = 0;
  private ghost: boolean;

  constructor(cfg: TissueConfig, layout: "grid" | "blank" = "grid") {
    validateConfig(cfg);
    this.cfg = cfg;
    this.ghost = cfg.wallWater === 1;
    this.ph = [this.W, this.C1, this.C2, this.H, this.M];
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) this.chiFlat[a * 5 + b] = cfg.chi[a][b];
    for (let s = 0; s < 5; s++) for (let t = 0; t < 5; t++) for (let m = 0; m < 5; m++) this.dChi[(s * 5 + t) * 5 + m] = cfg.chi[t][m] - cfg.chi[s][m];
    this.accept[0] = 65535;
    for (let k = 1; k < this.accept.length; k++) this.accept[k] = (this.accept[k - 1] * cfg.decay16) >>> 16;
    this.W.fill(CAP);
    this.A.fill(cfg.A0);
    for (let i = 0; i < N; i++) this.fluxX[i] = 256;
    for (let i = 0; i < N; i++) this.p[i] = HEAD - (i % WIDTH) * 256;
    if (layout === "grid") this.seedDroplets();
    this.rebase();
  }

  /** Recompute T0 from the current state (after hand-painting a blank world). */
  rebase(): void {
    this.T0 = this.matterTotal();
    if (this.T0 >= MATTER_LIMIT) throw new Error("tissue: T0 must stay below 2^23");
  }

  /** Hand-paint one site (blank worlds, static tests): remaining units are water. */
  paint(x: number, y: number, c1: number, c2: number, h: number, m = 0): void {
    const i = y * WIDTH + x;
    if (c1 + c2 + h + m > CAP) throw new Error("paint: over capacity");
    this.C1[i] = c1;
    this.C2[i] = c2;
    this.H[i] = h;
    this.M[i] = m;
    this.W[i] = CAP - c1 - c2 - h - m;
  }

  private seedDroplets(): void {
    const clock = clockOf(this.cfg.seed, 0);
    for (let gx = 0; gx < GRID; gx++) {
      for (let gy = 0; gy < GRID; gy++) {
        const r = rnd(clock, gx * GRID + gy, 16);
        const cx = gx * 21 + 11 + ((r & 0xff) % 11) - 5;
        const cy = gy * 21 + 11 + (((r >>> 8) & 0xff) % 11) - 5;
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            const d2 = dx * dx + dy * dy;
            if (d2 > 16) continue;
            const i = (cy + dy) * WIDTH + (cx + dx);
            this.W[i] = 0;
            if (d2 <= 2) {
              if (dx < 0 || (dx === 0 && dy <= 0)) this.C1[i] = CAP;
              else this.C2[i] = CAP;
            } else this.H[i] = CAP;
          }
        }
      }
    }
  }

  get stepCount(): number {
    return this.step_;
  }

  matterTotal(): number {
    let t = 0;
    for (let i = 0; i < N; i++) t += this.C1[i] + this.C2[i] + this.H[i] + this.M[i] + this.A[i] + this.F[i];
    return t;
  }

  residual(): number {
    return this.matterTotal() - this.T0;
  }

  siteInvariantOk(): boolean {
    for (let i = 0; i < N; i++) if (this.W[i] + this.C1[i] + this.C2[i] + this.H[i] + this.M[i] !== CAP) return false;
    return true;
  }

  totals(): { C1: number; C2: number; H: number; M: number; A: number; F: number } {
    const t = { C1: 0, C2: 0, H: 0, M: 0, A: 0, F: 0 };
    for (let i = 0; i < N; i++) {
      t.C1 += this.C1[i];
      t.C2 += this.C2[i];
      t.H += this.H[i];
      t.M += this.M[i];
      t.A += this.A[i];
      t.F += this.F[i];
    }
    return t;
  }

  /** Total energy of the current phase configuration (sum over edges of n_i^T chi n_j); for tests. */
  totalEnergy(): number {
    let e = 0;
    const chi = this.chiFlat;
    const pair = (i: number, j: number) => {
      let s = 0;
      for (let a = 0; a < 5; a++) {
        const na = this.ph[a][i];
        if (!na) continue;
        for (let b = 0; b < 5; b++) s += na * chi[a * 5 + b] * this.ph[b][j];
      }
      return s;
    };
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const i = y * WIDTH + x;
        if (x < WIDTH - 1) e += pair(i, i + 1);
        e += pair(i, ((y + 1) % HEIGHT) * WIDTH + x);
        if (this.ghost && (x === 0 || x === WIDTH - 1)) {
          for (let a = 1; a < 5; a++) e += this.ph[a][i] * chi[a * 5 + SP_W] * CAP;
        }
      }
    }
    return e;
  }

  /** Delta energy of the swap (unit s of i for unit t of j) by the incremental formula; for tests. */
  deltaEnergy(i: number, j: number, s: number, t: number): number {
    return this.dE(i, j, s, t);
  }

  private pot(k: number, o: number): number {
    const d = this.dChi;
    return d[o] * this.W[k] + d[o + 1] * this.C1[k] + d[o + 2] * this.C2[k] + d[o + 3] * this.H[k] + d[o + 4] * this.M[k];
  }

  private nbrSum(i: number, ex: number, o: number): number {
    const x = i & (WIDTH - 1);
    const y = i >> 7;
    let s = 0;
    if (x > 0) {
      if (i - 1 !== ex) s += this.pot(i - 1, o);
    } else if (this.ghost) s += this.dChi[o] * CAP;
    if (x < WIDTH - 1) {
      if (i + 1 !== ex) s += this.pot(i + 1, o);
    } else if (this.ghost) s += this.dChi[o] * CAP;
    const up = ((y + HEIGHT - 1) & (HEIGHT - 1)) * WIDTH + x;
    const dn = ((y + 1) & (HEIGHT - 1)) * WIDTH + x;
    if (up !== ex) s += this.pot(up, o);
    if (dn !== ex) s += this.pot(dn, o);
    return s;
  }

  private dE(i: number, j: number, s: number, t: number): number {
    const o = (s * 5 + t) * 5;
    const d = this.dChi;
    let e = this.nbrSum(i, j, o) - this.nbrSum(j, i, o);
    for (let m = 0; m < 5; m++) {
      const dl = (m === t ? 1 : 0) - (m === s ? 1 : 0);
      e += d[o + m] * (this.ph[m][j] - this.ph[m][i] - dl);
    }
    return e;
  }

  private kawasaki(cls: number, clock: number): void {
    const ph = this.ph;
    const accept = this.accept;
    const mob = this.cfg.mobM16;
    const horizontal = cls < 2;
    const parity = cls & 1;
    for (let y = 0; y < HEIGHT; y++) {
      if (horizontal) {
        for (let x = parity; x < WIDTH - 1; x += 2) this.attempt(y * WIDTH + x, y * WIDTH + x + 1, 0, clock, ph, accept, mob);
      } else {
        if ((y & 1) !== parity) continue;
        const yn = (y + 1) & (HEIGHT - 1);
        for (let x = 0; x < WIDTH; x++) this.attempt(y * WIDTH + x, yn * WIDTH + x, 1, clock, ph, accept, mob);
      }
    }
  }

  private attempt(i: number, j: number, dir: number, clock: number, ph: Uint8Array[], accept: Uint16Array, mob: number): void {
    const r = rnd(clock, 2 * i + dir, 1);
    const s = ((r & 0xffff) * 5) >>> 16;
    const t = ((r >>> 16) * 5) >>> 16;
    if (s === t) return;
    if (ph[s][i] < 1 || ph[t][j] < 1) return;
    if (s === SP_M || t === SP_M) {
      if ((rnd(clock, 2 * i + dir, 3) & 0xffff) >= mob) return;
    }
    let de = this.dE(i, j, s, t);
    if (this.cfg.kRep !== 0) {
      const dc = (t === SP_C1 || t === SP_C2 ? 1 : 0) - (s === SP_C1 || s === SP_C2 ? 1 : 0);
      if (dc !== 0) de = Math.min(8191, de + ((dc * (this.dn[i] - this.dn[j]) * this.cfg.kRep) >> 4));
    }
    if (de > 0 && (rnd(clock, 2 * i + dir, 2) & 0xffff) >= accept[de]) return;
    ph[s][i]--;
    ph[t][i]++;
    ph[t][j]--;
    ph[s][j]++;
  }

  private light(clock: number): void {
    const k = this.cfg.kLight16;
    if (k === 0) return;
    const A = this.A;
    const F = this.F;
    for (let i = 0; i < N; i++) {
      const a = A[i];
      const w = this.W[i];
      if (a === 0 || w === 0) continue;
      const q = Math.min(a, stoch(a, k * w, rnd(clock, i, 4) & 0xffff));
      A[i] = a - q;
      F[i] += q;
    }
  }

  /**
   * Amendment 2026-12-09, extrusion with a bounded displacement chain. Site i is full (W = 0) and a synthesis wants a unit
   * of room. Breadth-first search (neighbour order rotated by a counter-based roll, so no direction is favoured) for the
   * nearest site with W >= 1 within `extrudeMax` hops; then, from the far end back, each site on the path hands one unit
   * of a non-solvent species to the next site on the path: sender Z--, W++; receiver W--, Z++. Every site keeps CAP units
   * and every species total is unchanged, so matter is exactly conserved; at the end i holds one W. The species handed on
   * is the one the receiver holds most of that the sender also holds (so a shell site pushes shell outward), else the
   * sender's most abundant unit.
   */
  private makeRoom(i: number, clock: number): boolean {
    const L = this.cfg.extrudeMax;
    if (L === 0) return false;
    const ph = this.ph;
    const prev = this.bfsPrev;
    const queue = this.bfsQueue;
    const stamp = ++this.bfsStamp;
    const seen = this.bfsSeen;
    const depth = this.bfsDepth;
    const rot = rnd(clock, i, 18) & 3;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    seen[i] = stamp;
    depth[i] = 0;
    let found = -1;
    while (head < tail && found < 0) {
      const k = queue[head++];
      if (depth[k] >= L) continue;
      const x = k & (WIDTH - 1);
      const y = k >> 7;
      for (let n = 0; n < 4; n++) {
        const d = (n + rot) & 3;
        let j: number;
        if (d === 0) {
          if (x === 0) continue;
          j = k - 1;
        } else if (d === 1) {
          if (x === WIDTH - 1) continue;
          j = k + 1;
        } else if (d === 2) j = ((y + HEIGHT - 1) & (HEIGHT - 1)) * WIDTH + x;
        else j = ((y + 1) & (HEIGHT - 1)) * WIDTH + x;
        if (seen[j] === stamp) continue;
        seen[j] = stamp;
        depth[j] = depth[k] + 1;
        prev[j] = k;
        if (this.W[j] >= 1) {
          found = j;
          break;
        }
        queue[tail++] = j;
      }
    }
    if (found < 0) return false;
    let r = found;
    while (r !== i) {
      const sd = prev[r];
      let best = -1;
      let bestScore = -1;
      for (let z = 1; z < 5; z++) {
        if (ph[z][sd] < 1) continue;
        const score = ph[z][r] * 16 + ph[z][sd];
        if (score > bestScore) {
          bestScore = score;
          best = z;
        }
      }
      ph[best][sd]--;
      this.W[sd]++;
      this.W[r]--;
      ph[best][r]++;
      r = sd;
    }
    return true;
  }

  private bfsPrev = new Int32Array(N);
  private bfsQueue = new Int32Array(N);
  private bfsSeen = new Uint32Array(N);
  private bfsDepth = new Uint8Array(N);
  private bfsStamp = 0;

  private synthesis(clock: number): void {
    const { kSyn16, kSynH16 } = this.cfg;
    const { W, C1, C2, H, F } = this;
    const ext = this.cfg.extrudeMax > 0;
    for (let y = 0; y < HEIGHT; y++) {
      const yu = ((y + HEIGHT - 1) & (HEIGHT - 1)) * WIDTH;
      const yd = ((y + 1) & (HEIGHT - 1)) * WIDTH;
      const y0 = y * WIDTH;
      for (let x = 0; x < WIDTH; x++) {
        const i = y0 + x;
        if (F[i] < 1 || (W[i] < 1 && !ext)) continue;
        if (C1[i] + C2[i] + H[i] === 0) continue;
        const xl = x > 0 ? x - 1 : -1;
        const xr = x < WIDTH - 1 ? x + 1 : -1;
        let c1n = 0;
        let c2n = 0;
        for (const row of [yu, y0, yd]) {
          if (xl >= 0) {
            c1n += C1[row + xl];
            c2n += C2[row + xl];
          }
          c1n += C1[row + x];
          c2n += C2[row + x];
          if (xr >= 0) {
            c1n += C1[row + xr];
            c2n += C2[row + xr];
          }
        }
        if (C1[i] > 0 && F[i] >= 1) {
          const p = Math.min(65535, kSyn16 * C1[i] * Math.min(4, c2n));
          if ((rnd(clock, i, 5) & 0xffff) < p && (W[i] >= 1 || this.makeRoom(i, clock))) {
            F[i]--;
            C1[i]++;
            W[i]--;
          }
        }
        if (C2[i] > 0 && F[i] >= 1) {
          const p = Math.min(65535, kSyn16 * C2[i] * Math.min(4, c1n));
          if ((rnd(clock, i, 6) & 0xffff) < p && (W[i] >= 1 || this.makeRoom(i, clock))) {
            F[i]--;
            C2[i]++;
            W[i]--;
          }
        }
        if (H[i] > 0 && F[i] >= 1) {
          const p = Math.min(65535, kSynH16 * H[i] * Math.min(4, c1n + c2n));
          if ((rnd(clock, i, 7) & 0xffff) < p && (W[i] >= 1 || this.makeRoom(i, clock))) {
            F[i]--;
            H[i]++;
            W[i]--;
          }
        }
      }
    }
  }

  private decay(clock: number): void {
    const k = this.cfg.kDecay16;
    const { kStarve16, starveF } = this.cfg;
    if (k === 0 && kStarve16 === 0) return;
    const { W, C1, C2, H, A, F } = this;
    for (let i = 0; i < N; i++) {
      let p = k;
      if (kStarve16 !== 0 && F[i] < starveF) p = Math.min(65535, k + Math.floor((kStarve16 * (starveF - F[i])) / starveF));
      if (p === 0) continue;
      let n = C1[i];
      if (n) {
        const q = Math.min(n, stoch(n, p, rnd(clock, i, 8) & 0xffff));
        C1[i] = n - q;
        A[i] += q;
        W[i] += q;
      }
      n = C2[i];
      if (n) {
        const q = Math.min(n, stoch(n, p, rnd(clock, i, 9) & 0xffff));
        C2[i] = n - q;
        A[i] += q;
        W[i] += q;
      }
      n = H[i];
      if (n) {
        const q = Math.min(n, stoch(n, p, rnd(clock, i, 10) & 0xffff));
        H[i] = n - q;
        A[i] += q;
        W[i] += q;
      }
    }
  }

  private shares(stock: number, rates: number, roll: number, out: Uint32Array, i: number, east: number, south: number, west: number, north: number): void {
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

  private faceRate(open: number, flux: number): number {
    const base = (this.cfg.diffBase * open) >> 3;
    const adv = (Math.min(64 - this.cfg.diffBase, Math.max(0, flux >> 3)) * open) >> 3;
    return base + adv;
  }

  private transport(clock: number): void {
    const { A, F, A2, F2, M, C1, C2, H, fluxX, fluxY } = this;
    const pl = this.cfg.permLoss;
    A2.fill(0);
    F2.fill(0);
    for (let y = 0; y < HEIGHT; y++) {
      const y0 = y * WIDTH;
      const yu = ((y + HEIGHT - 1) & (HEIGHT - 1)) * WIDTH;
      const yd = ((y + 1) & (HEIGHT - 1)) * WIDTH;
      for (let x = 0; x < WIDTH; x++) {
        const i = y0 + x;
        const a = A[i];
        const f = F[i];
        if (a === 0 && f === 0) continue;
        const xe = x === WIDTH - 1 ? 0 : x + 1;
        const xw = x === 0 ? WIDTH - 1 : x - 1;
        const ie = y0 + xe;
        const iw = y0 + xw;
        const is = yd + x;
        const inn = yu + x;
        const seamE = x === WIDTH - 1;
        const seamW = x === 0;
        const mi = M[i];
        let oe = seamE ? CAP : CAP - Math.max(mi, M[ie]);
        let ow = seamW ? CAP : CAP - Math.max(mi, M[iw]);
        let os = CAP - Math.max(mi, M[is]);
        let on = CAP - Math.max(mi, M[inn]);
        if (pl !== 0) {
          const xi = C1[i] + C2[i] + H[i];
          if (!seamE) oe = Math.max(0, oe - ((pl * (xi + C1[ie] + C2[ie] + H[ie])) >> 4));
          if (!seamW) ow = Math.max(0, ow - ((pl * (xi + C1[iw] + C2[iw] + H[iw])) >> 4));
          os = Math.max(0, os - ((pl * (xi + C1[is] + C2[is] + H[is])) >> 4));
          on = Math.max(0, on - ((pl * (xi + C1[inn] + C2[inn] + H[inn])) >> 4));
        }
        const fe = seamE ? Math.max(0, fluxX[y0 + 126]) : fluxX[i];
        const fw = seamW ? 0 : -fluxX[iw];
        const rates = (this.faceRate(oe, fe) | (this.faceRate(os, fluxY[i]) << 8) | (this.faceRate(ow, fw) << 16) | (this.faceRate(on, -fluxY[inn]) << 24)) >>> 0;
        if (a) this.shares(a, rates, (rnd(clock, i, 13) >>> 9) & 255, A2, i, ie, is, iw, inn);
        if (f) this.shares(f, rates, (rnd(clock, i, 14) >>> 9) & 255, F2, i, ie, is, iw, inn);
      }
    }
    this.A = A2;
    this.F = F2;
    this.A2 = A;
    this.F2 = F;
  }

  /** Relabel the 4-connected components of the kernel mask H + C1 + C2 >= 4 (y periodic, x not) into cid; 0 outside the mask. */
  private relabel(): void {
    const { H, C1, C2, cid } = this;
    const queue = this.bfsQueue;
    cid.fill(0);
    let next = 0;
    for (let s = 0; s < N; s++) {
      if (cid[s] !== 0 || H[s] + C1[s] + C2[s] < 4) continue;
      next++;
      let head = 0;
      let tail = 0;
      queue[tail++] = s;
      cid[s] = next;
      while (head < tail) {
        const k = queue[head++];
        const x = k & (WIDTH - 1);
        const y = k >> 7;
        const nb = [x > 0 ? k - 1 : -1, x < WIDTH - 1 ? k + 1 : -1, ((y + HEIGHT - 1) & (HEIGHT - 1)) * WIDTH + x, ((y + 1) & (HEIGHT - 1)) * WIDTH + x];
        for (const j of nb) {
          if (j < 0 || cid[j] !== 0 || H[j] + C1[j] + C2[j] < 4) continue;
          cid[j] = next;
          queue[tail++] = j;
        }
      }
    }
  }

  /** Nearest flank (H >= 4) of g within two sites along one axis step (dx, dy), or -1. Sites strictly between hold H <= 3 by construction. */
  private flank(x: number, y: number, dx: number, dy: number): number {
    for (let d = 1; d <= 2; d++) {
      const nx = x + dx * d;
      if (nx < 0 || nx >= WIDTH) return -1;
      const j = ((y + dy * d + HEIGHT) & (HEIGHT - 1)) * WIDTH + nx;
      if (this.H[j] >= 4) return j;
    }
    return -1;
  }

  /** A locking-gap site (spec 2.5): H <= 3, W >= 1, and nearest H >= 4 flanks along x or y within 2 sites lie in two different non-zero cid components. */
  private isLocking(i: number): boolean {
    if (this.H[i] > 3 || this.W[i] < 1) return false;
    const x = i & (WIDTH - 1);
    const y = i >> 7;
    for (let axis = 0; axis < 2; axis++) {
      const a = this.flank(x, y, axis === 0 ? -1 : 0, axis === 0 ? 0 : -1);
      if (a < 0) continue;
      const b = this.flank(x, y, axis === 0 ? 1 : 0, axis === 0 ? 0 : 1);
      if (b < 0) continue;
      const ca = this.cid[a];
      const cb = this.cid[b];
      if (ca !== 0 && cb !== 0 && ca !== cb) return true;
    }
    return false;
  }

  /** Mortar stage (step 5 of 1.6, precipitation only): relabel every LABEL_EVERY steps, update age, then A -> M in aged locking gaps. */
  private mortarStage(clock: number): void {
    const { kPrecip16, mCap, shelterMax } = this.cfg;
    const { W, A, M, age, cid: _c } = this;
    const lockAge = this.cfg.lockAge ?? LOCK_AGE;
    if (this.step_ % LABEL_EVERY === 0) this.relabel();
    for (let i = 0; i < N; i++) age[i] = this.isLocking(i) ? Math.min(255, age[i] + 1) : 0;
    if (kPrecip16 === 0 || DRAG_NO_FLOW >= shelterMax) return;
    for (let i = 0; i < N; i++) {
      if (age[i] < lockAge || A[i] < 1 || W[i] < 1) continue;
      const x = i & (WIDTH - 1);
      const y = i >> 7;
      let m3 = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const row = ((y + dy + HEIGHT) & (HEIGHT - 1)) * WIDTH;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx >= 0 && nx < WIDTH) m3 += M[row + nx];
        }
      }
      const capF = Math.max(0, mCap - m3);
      if (capF === 0) continue;
      const p = Math.min(65535, Math.floor((kPrecip16 * Math.min(A[i], 8) * capF) / mCap));
      for (const salt of [11, 17]) {
        if (A[i] < 1 || W[i] < 1) break;
        if ((rnd(clock, i, salt) & 0xffff) < p) {
          A[i]--;
          M[i]++;
          W[i]--;
        }
      }
    }
  }

  private dn = new Int32Array(N);
  private dnTmp = new Int32Array(N);

  /** Box sum (radius repR, x clipped at the walls, y periodic) of C1 + C2, refreshed once per step; used only by the kRep energy term. */
  private refreshDensity(): void {
    const R = this.cfg.repR;
    const { C1, C2, dn, dnTmp } = this;
    for (let y = 0; y < HEIGHT; y++) {
      const y0 = y * WIDTH;
      let acc = 0;
      for (let x = 0; x < Math.min(R, WIDTH); x++) acc += C1[y0 + x] + C2[y0 + x];
      for (let x = 0; x < WIDTH; x++) {
        if (x + R < WIDTH) acc += C1[y0 + x + R] + C2[y0 + x + R];
        if (x - R - 1 >= 0) acc -= C1[y0 + x - R - 1] + C2[y0 + x - R - 1];
        dnTmp[y0 + x] = acc;
      }
    }
    for (let x = 0; x < WIDTH; x++) {
      let acc = 0;
      for (let d = -R; d <= R; d++) acc += dnTmp[((d + HEIGHT) & (HEIGHT - 1)) * WIDTH + x];
      dn[x] = acc;
      for (let y = 1; y < HEIGHT; y++) {
        acc += dnTmp[((y + R) & (HEIGHT - 1)) * WIDTH + x] - dnTmp[((y - R - 1 + HEIGHT) & (HEIGHT - 1)) * WIDTH + x];
        dn[y * WIDTH + x] = acc;
      }
    }
  }

  step(): void {
    const clock = clockOf(this.cfg.seed, this.step_);
    if (this.cfg.kRep !== 0) this.refreshDensity();
    for (let k = 0; k < 4; k++) this.kawasaki(k, clock);
    this.light(clock);
    this.synthesis(clock);
    this.decay(clock);
    if (this.cfg.flags.mortar) this.mortarStage(clock);
    this.transport(clock);
    this.step_++;
  }

  snapshot(): Snapshot {
    return {
      step: this.step_,
      W: this.W.slice(),
      C1: this.C1.slice(),
      C2: this.C2.slice(),
      H: this.H.slice(),
      M: this.M.slice(),
      A: this.A.slice(),
      F: this.F.slice(),
      fluxX: this.fluxX.slice(),
      fluxY: this.fluxY.slice(),
    };
  }

  /** FNV-1a over every hashed array (phases, dissolved, auxiliary) and the step counter. */
  stateHash(): string {
    let h = 0x811c9dc5;
    const feed = (v: number) => {
      h = Math.imul(h ^ (v & 0xff), 0x01000193);
      h = Math.imul(h ^ ((v >>> 8) & 0xff), 0x01000193);
      h = Math.imul(h ^ ((v >>> 16) & 0xff), 0x01000193);
      h = Math.imul(h ^ (v >>> 24), 0x01000193);
    };
    feed(this.step_);
    for (const a of [this.W, this.C1, this.C2, this.H, this.M, this.age]) for (let i = 0; i < N; i++) feed(a[i]);
    for (const a of [this.A, this.F]) for (let i = 0; i < N; i++) feed(a[i]);
    for (let i = 0; i < N; i++) feed(this.cid[i]);
    return (h >>> 0).toString(16).padStart(8, "0");
  }
}
