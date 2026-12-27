/**
 * Dance: flights learned by watching. Every flyer is the same body and has no genes.
 *
 * A dark meadow with a grid of perches, one flyer a perch. A dance is a round of beats, each a heading (one of 16) and
 * a push (0 to 3). A flyer is tied to its perch by a spring and slowed by drag, so the round it repeats traces a
 * closed figure. Every so often one perch, picked by a hash, empties, and a newcomer takes it.
 *
 * A newcomer first sits and watches. It sees only glimpses: the places of glowing flyers in view, rounded to a coarse
 * grid, one a beat, and not the ones hidden behind a nearer flyer. Its eye has 64 motion cells (16 directions by 4
 * speeds). Each watched flyer's pull is how much it drives cells the others in view leave quiet. The newcomer follows
 * the flyer with the strongest pull: beat by beat it picks the heading and push that bring it nearest the last glimpse.
 * What it did over its last round of following is its dance for life. Nothing else is passed on.
 *
 * The control changes one thing: the teacher is a hash-picked flyer among those the eye saw moving.
 *
 * Glow is counted in whole units. A flyer sheds one a step onto the spot it is over (a quarter of a square across); a
 * shed unit lies there for a fixed number of steps and then returns to the dark, which newcomers draw from. Flyers,
 * trail and dark always add up. A flyer that has shed all its glow flies on dark: it leaves no trail and is not seen.
 *
 * Whole numbers only. Every random draw is a hash of (seed, step, perch, channel).
 */

export interface DanceConfig {
  seed: number;
  /** Perches across and down, the squares between them, and the width of the square meadow (it wraps round). */
  cols: number;
  rows: number;
  spacing: number;
  field: number;
  /** Beats in a dance, and steps in a beat. A glimpse is taken once a beat. */
  beats: number;
  beatSteps: number;
  /** Beats between one perch emptying and the next. */
  turnover: number;
  /** How far the eye sees, the grid its glimpses are rounded to, and how wide a flyer hides what is behind it (squares). */
  view: number;
  grid: number;
  hide: number;
  /** Beats a newcomer sits and watches, then beats it follows its teacher. */
  watch: number;
  follow: number;
  /** A motion cell is driven by where a flyer is now against where it was this many glimpses ago. */
  eyeLag: number;
  /** Speed added each step for one unit of push, in 256ths of a square. */
  push: number;
  /** The spring takes 1/spring of the distance from the perch off the speed each step; drag takes 1/drag of the speed. */
  spring: number;
  drag: number;
  /** Glow a newcomer draws from the dark, steps a shed unit lies on the meadow, and spots across one square. */
  birthGlow: number;
  trail: number;
  fine: number;
  /** The knock-out: the teacher is a hash-picked flyer among those seen moving, not the one with the strongest pull. */
  control: boolean;
}

export const defaultDanceConfig = (): DanceConfig => ({
  seed: 1, cols: 8, rows: 8, spacing: 32, field: 256, beats: 48, beatSteps: 4, turnover: 16, view: 60, grid: 4, hide: 2,
  watch: 48, follow: 96, eyeLag: 2, push: 20, spring: 64, drag: 8, birthGlow: 16_000, trail: 384, fine: 4, control: false,
});

/** 256 times the cosine of sixteenths of a turn. Written out so no machine's cosine is trusted. */
export const COS16 = [256, 237, 181, 98, 0, -98, -181, -237, -256, -237, -181, -98, 0, 98, 181, 237];
export const SIN16 = COS16.map((_, k) => COS16[(k + 12) & 15]!);
export const UNIT = 256;
export const DIRS = 16;
export const CELLS = 64;

export const beatOf = (head: number, push: number): number => (head & 15) | (push << 4);
/** The plain circle everyone starts with: one sixteenth of a turn a beat at push 2. */
export const founderDance = (beats = 48): number[] => Array.from({ length: beats }, (_, k) => beatOf(k, 2));

export const WATCH = 0;
export const FOLLOW = 1;
export const DANCE = 2;

/** What a watching newcomer has taken in. Rows are perches. */
export interface Eye {
  /** Beats watched so far. */
  k: number;
  /** Motion cells driven by each flyer: perch * 64 + direction * 4 + speed. */
  hist: number[];
  /** Glimpses seen of each flyer, and their summed places, measured from the watcher's perch in squares. */
  n: number[];
  sx: number[];
  sy: number[];
  /** The last eyeLag glimpses of each flyer (slot * perches + perch); ok is 0 for a hidden one. */
  ok: number[];
  gx: number[];
  gy: number[];
}

export interface Flyer {
  id: number;
  /** Place and speed, measured from the perch, in 256ths of a square. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The heading and push of the beat being flown. */
  head: number;
  push: number;
  glow: number;
  /** Beats since it took the perch. */
  age: number;
  mode: number;
  dance: number[];
  eye: Eye | null;
  /** While following and after: the teacher's perch and id. -1 for the first flyers. */
  teacher: number;
  teacherId: number;
  /** While following: beats followed, where the teacher's figure is centred (from the watcher's perch, squares) and the
   *  place being flown to (from its own perch, 256ths). */
  followed: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  /** Bookkeeping the world never reads: which first flyer the teaching line goes back to, and how many hand-overs. */
  root: number;
  gen: number;
}

export interface DanceSnapshot {
  cfg: DanceConfig;
  step: number;
  nextId: number;
  dark: number;
  total: number;
  births: number;
  learned: number;
  restarts: number;
  flyers: Flyer[];
  ring: number[];
}

const mix = (h: number, k: number): number => {
  h = Math.imul(h ^ k, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  return h ^ (h >>> 13);
};
/** A whole number from 0 to 2^32 - 1 that depends only on these four. */
export function hash(seed: number, step: number, place: number, channel: number): number {
  let h = mix(mix(mix(mix(0x2545f491, seed), step), place), channel);
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const CH_EMPTY = 0;
const CH_TIE = 1;
const CH_CONTROL = 2;

/** One step of flight for anything with a place, a speed, a heading and a push. Division rounds toward zero, so left and
 *  right are treated alike. */
export function fly(f: { x: number; y: number; vx: number; vy: number }, head: number, push: number, c: DanceConfig): void {
  f.vx += Math.trunc((push * c.push * COS16[head]!) / UNIT) - Math.trunc(f.x / c.spring) - Math.trunc(f.vx / c.drag);
  f.vy += Math.trunc((push * c.push * SIN16[head]!) / UNIT) - Math.trunc(f.y / c.spring) - Math.trunc(f.vy / c.drag);
  f.x += f.vx;
  f.y += f.vy;
}

/** The figure a dance settles into, flown alone: one place a step over its last round, from the perch, in 256ths. */
export function tracePath(c: DanceConfig, dance: number[], rounds = 6): { x: number[]; y: number[] } {
  const f = { x: 0, y: 0, vx: 0, vy: 0 };
  const x: number[] = [], y: number[] = [];
  for (let r = 0; r < rounds; r++) {
    for (let b = 0; b < c.beats; b++) {
      const act = dance[b]!;
      for (let s = 0; s < c.beatSteps; s++) {
        fly(f, act & 15, act >> 4, c);
        if (r === rounds - 1) { x.push(f.x); y.push(f.y); }
      }
    }
  }
  return { x, y };
}

/** The direction cell (of 16) a move falls in, by the largest dot product, and its speed cell (of 4) by length in grid
 *  cells: about 1, 2, 3, and 4 or more. */
export function motionCell(mx: number, my: number): number {
  let best = 0, top = -Infinity;
  for (let k = 0; k < DIRS; k++) {
    const d = mx * COS16[k]! + my * SIN16[k]!;
    if (d > top) { top = d; best = k; }
  }
  const m2 = mx * mx + my * my;
  return best * 4 + (m2 <= 2 ? 0 : m2 <= 6 ? 1 : m2 <= 12 ? 2 : 3);
}

export function validateDanceConfig(c: DanceConfig): void {
  const whole = (v: number, lo: number, hi: number, name: string) => {
    if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`dance: ${name} must be a whole number from ${lo} to ${hi}`);
  };
  whole(c.seed, 0, 2 ** 31 - 1, 'seed');
  whole(c.cols, 1, 64, 'cols'); whole(c.rows, 1, 64, 'rows'); whole(c.spacing, 4, 256, 'spacing'); whole(c.field, 16, 1024, 'field');
  whole(c.beats, 1, 256, 'beats'); whole(c.beatSteps, 1, 64, 'beatSteps'); whole(c.turnover, 1, 1_000_000, 'turnover');
  whole(c.view, 1, 512, 'view'); whole(c.grid, 1, 64, 'grid'); whole(c.hide, 0, 64, 'hide');
  whole(c.watch, 1, 100_000, 'watch'); whole(c.follow, 1, 100_000, 'follow'); whole(c.eyeLag, 1, 16, 'eyeLag');
  whole(c.push, 0, 64, 'push'); whole(c.spring, 1, 1024, 'spring'); whole(c.drag, 1, 1024, 'drag'); // a flyer then stays within 3 * 64 * 1024 of its perch, far inside exact whole numbers
  whole(c.birthGlow, 0, 1_000_000, 'birthGlow'); whole(c.trail, 1, 100_000, 'trail'); whole(c.fine, 1, 8, 'fine');
  if (typeof c.control !== 'boolean') throw new Error('dance: control must be true or false');
  if (c.cols * c.spacing > c.field || c.rows * c.spacing > c.field) throw new Error('dance: the perches do not fit the meadow');
  if (c.field % c.grid || c.spacing % c.grid || (c.spacing / 2) % c.grid) throw new Error('dance: the meadow, the spacing and half the spacing must be whole grid cells');
  if (c.follow < c.beats) throw new Error('dance: a newcomer must follow for at least one round');
  if (c.view * 2 >= c.field) throw new Error('dance: the eye must see less than half way round the meadow');
}

export class DanceWorld {
  readonly cfg: DanceConfig;
  readonly n: number;
  step = 0;
  flyers: Flyer[] = [];
  /** Glow units lying on each spot, the dark's store, and all the glow there is. */
  readonly field: Uint32Array;
  dark = 0;
  total = 0;
  births = 0;
  learned = 0;
  restarts = 0;
  /** Called after the step in which a newcomer chose its teacher (with everyone it saw moving), and after the step in
   *  which its dance was settled. Not part of the world. */
  onChose: ((pupil: number, teacher: number, seenMoving: number[]) => void) | null = null;
  onLearned: ((pupil: number, teacher: number) => void) | null = null;
  private events: (() => void)[] = [];
  /** The spot each shed unit lies on, one slot a step and flyer, -1 for none. Slots are reused after `trail` steps. */
  private ring: Int32Array;
  private nextId = 0;
  /** Taken at the start of the beat being decided. The glimpses: each flyer's place rounded to the grid, in squares,
   *  and whether it glows. What decides whether a glimpse is had at all: each flyer's place to the whole square. And
   *  each flyer's teaching line as it stood, for the bookkeeping. */
  private gx: Int32Array;
  private gy: Int32Array;
  private lit: Uint8Array;
  private qx: Int32Array;
  private qy: Int32Array;
  private rootAt: Int32Array;
  private genAt: Int32Array;

  constructor(over: Partial<DanceConfig> = {}) {
    this.cfg = { ...defaultDanceConfig(), ...over };
    validateDanceConfig(this.cfg);
    const c = this.cfg;
    this.n = c.cols * c.rows;
    this.field = new Uint32Array((c.field * c.fine) ** 2);
    this.ring = new Int32Array(c.trail * this.n).fill(-1);
    this.gx = new Int32Array(this.n); this.gy = new Int32Array(this.n); this.lit = new Uint8Array(this.n);
    this.qx = new Int32Array(this.n); this.qy = new Int32Array(this.n); this.rootAt = new Int32Array(this.n); this.genAt = new Int32Array(this.n);
    this.total = this.n * (c.birthGlow + c.trail);
    this.dark = this.total;
    for (let i = 0; i < this.n; i++) {
      const f = this.newcomer();
      f.mode = DANCE; f.dance = founderDance(c.beats); f.root = i; f.gen = 0; f.eye = null;
      this.flyers.push(f);
    }
  }

  /** The square a perch stands on. */
  perchX(i: number): number { return (this.cfg.spacing >> 1) + (i % this.cfg.cols) * this.cfg.spacing; }
  perchY(i: number): number { return (this.cfg.spacing >> 1) + Math.floor(i / this.cfg.cols) * this.cfg.spacing; }
  /** A flyer's place on the meadow in 256ths of a square, wrapped. */
  placeX(i: number): number { const w = this.cfg.field * UNIT; return (((this.perchX(i) * UNIT + this.flyers[i]!.x) % w) + w) % w; }
  placeY(i: number): number { const w = this.cfg.field * UNIT; return (((this.perchY(i) * UNIT + this.flyers[i]!.y) % w) + w) % w; }
  /** The short way round from 0 to d on a meadow that wraps. */
  private wrap(d: number): number { const w = this.cfg.field; d = ((d % w) + w) % w; return d >= w / 2 ? d - w : d; }

  private newcomer(): Flyer {
    const glow = Math.min(this.cfg.birthGlow, this.dark);
    this.dark -= glow;
    return {
      id: this.nextId++, x: 0, y: 0, vx: 0, vy: 0, head: 0, push: 0, glow, age: 0, mode: WATCH, dance: new Array<number>(this.cfg.beats).fill(0),
      eye: this.freshEye(), teacher: -1, teacherId: -1, followed: 0, cx: 0, cy: 0, tx: 0, ty: 0, root: -1, gen: 0,
    };
  }

  private freshEye(): Eye {
    const z = (m: number) => new Array<number>(m).fill(0);
    return { k: 0, hist: z(this.n * CELLS), n: z(this.n), sx: z(this.n), sy: z(this.n), ok: z(this.n * this.cfg.eyeLag), gx: z(this.n * this.cfg.eyeLag), gy: z(this.n * this.cfg.eyeLag) };
  }

  /** Empty a perch and seat a newcomer. The old flyer's glow goes back to the dark; what it shed stays where it lies. */
  retire(p: number): void {
    this.dark += this.flyers[p]!.glow;
    this.flyers[p] = this.newcomer();
    this.births++;
    for (const f of this.flyers) {
      if (f.mode === WATCH && f.eye) {
        // The flyer that was being watched is gone: forget what was seen of it.
        const e = f.eye;
        e.hist.fill(0, p * CELLS, (p + 1) * CELLS);
        e.n[p] = 0; e.sx[p] = 0; e.sy[p] = 0;
        for (let s = 0; s < this.cfg.eyeLag; s++) e.ok[s * this.n + p] = 0;
      } else if (f.mode === FOLLOW && f.teacher === p) {
        // Its teacher left: it sits down and looks again.
        f.mode = WATCH; f.eye = this.freshEye(); f.teacher = -1; f.teacherId = -1; f.followed = 0; f.root = -1; f.gen = 0;
        this.restarts++;
      }
    }
  }

  /** Whether the flyer on perch w gets a glimpse of the one on perch f this beat. This is the meadow's doing, from
   *  where the two really are (to the whole square): f must glow, be in range, and not be behind a nearer glowing
   *  flyer. What the watcher then gets is only f's rounded place. */
  private sees(w: number, f: number): boolean {
    if (!this.lit[f]) return false;
    const c = this.cfg;
    const wx = this.qx[w]!, wy = this.qy[w]!;
    const ax = this.wrap(this.qx[f]! - wx), ay = this.wrap(this.qy[f]! - wy);
    const aa = ax * ax + ay * ay;
    if (aa > c.view * c.view) return false;
    for (let h = 0; h < this.n; h++) {
      if (h === w || h === f || !this.lit[h]) continue;
      const bx = this.wrap(this.qx[h]! - wx), by = this.wrap(this.qy[h]! - wy);
      if (bx * bx + by * by >= aa || ax * bx + ay * by <= 0) continue; // not nearer, or not on f's side
      const cross = ax * by - ay * bx;
      if (cross * cross <= c.hide * c.hide * aa) return false;
    }
    return true;
  }

  /** One beat of sitting and watching; at the end, the choice of a teacher. */
  private watchBeat(w: number): void {
    const c = this.cfg, f = this.flyers[w]!, e = f.eye!, n = this.n;
    const slot = (e.k % c.eyeLag) * n;
    for (let p = 0; p < n; p++) {
      if (p === w) continue;
      if (!this.sees(w, p)) { e.ok[slot + p] = 0; continue; }
      const x = this.wrap(this.gx[p]! - this.perchX(w)), y = this.wrap(this.gy[p]! - this.perchY(w));
      // The slot about to be overwritten holds the glimpse from eyeLag beats ago.
      if (e.ok[slot + p]) {
        const mx = this.wrap(x - e.gx[slot + p]!) / c.grid, my = this.wrap(y - e.gy[slot + p]!) / c.grid;
        if (mx !== 0 || my !== 0) e.hist[p * CELLS + motionCell(mx, my)]!++;
      }
      e.ok[slot + p] = 1; e.gx[slot + p] = x; e.gy[slot + p] = y;
      e.n[p]!++; e.sx[p]! += x; e.sy[p]! += y;
    }
    e.k++;
    if (e.k < c.watch) return;
    // Who was seen moving, and how hard each pulls.
    const seen: number[] = [], pull: number[] = [];
    const all = new Array<number>(CELLS).fill(0);
    for (let p = 0; p < n; p++) for (let q = 0; q < CELLS; q++) all[q]! += e.hist[p * CELLS + q]!;
    for (let p = 0; p < n; p++) {
      let drive = 0, s = 0;
      for (let q = 0; q < CELLS; q++) {
        const h = e.hist[p * CELLS + q]!;
        if (!h) continue;
        drive += h;
        s += h * Math.floor(4096 / (1 + all[q]! - h));
      }
      if (drive) { seen.push(p); pull.push(s); }
    }
    if (!seen.length) { f.eye = this.freshEye(); return; } // nobody moved in view: watch another round
    let t: number;
    if (c.control) t = seen[hash(c.seed, this.step, w, CH_CONTROL) % seen.length]!;
    else {
      const top = Math.max(...pull);
      const best = seen.filter((_, k) => pull[k] === top);
      t = best[best.length > 1 ? hash(c.seed, this.step, w, CH_TIE) % best.length : 0]!;
    }
    const half = 2 * e.n[t]!;
    f.cx = Math.floor((2 * e.sx[t]! + e.n[t]!) / half); f.cy = Math.floor((2 * e.sy[t]! + e.n[t]!) / half);
    f.mode = FOLLOW; f.eye = null; f.followed = 0; f.tx = f.x; f.ty = f.y;
    f.teacher = t; f.teacherId = this.flyers[t]!.id; f.root = -1; f.gen = 0;
    if (this.onChose) { const fn = this.onChose; this.events.push(() => fn(w, t, seen)); }
  }

  /** One beat of following: fly to where the teacher was last glimpsed, as nearly as one beat allows. */
  private followBeat(w: number): number {
    const c = this.cfg, f = this.flyers[w]!, t = f.teacher;
    if (this.sees(w, t)) {
      f.tx = (this.wrap(this.gx[t]! - this.perchX(w)) - f.cx) * UNIT;
      f.ty = (this.wrap(this.gy[t]! - this.perchY(w)) - f.cy) * UNIT;
    } // a missed glimpse: keep flying to the last one
    let best = beatOf(f.head, 0), least = Infinity;
    const trial = { x: 0, y: 0, vx: 0, vy: 0 };
    for (let push = 0; push < 4; push++) {
      // Ties go to the lighter push, then to the smaller turn.
      for (let k = 0; k < (push ? DIRS : 1); k++) {
        const head = (f.head + (k & 1 ? (k + 1) >> 1 : -(k >> 1)) + DIRS) & 15;
        trial.x = f.x; trial.y = f.y; trial.vx = f.vx; trial.vy = f.vy;
        for (let s = 0; s < c.beatSteps; s++) fly(trial, head, push, c);
        const d = (trial.x - f.tx) ** 2 + (trial.y - f.ty) ** 2;
        if (d < least) { least = d; best = beatOf(head, push); }
      }
    }
    f.dance[f.age % c.beats] = best;
    f.followed++;
    if (f.followed >= c.follow) {
      // Its line is its teacher's as that stood when this beat began; -1 if the teacher had none yet.
      f.mode = DANCE; f.root = this.rootAt[t]!; f.gen = this.genAt[t]! + 1;
      this.learned++;
      if (this.onLearned) { const fn = this.onLearned; this.events.push(() => fn(w, t)); }
    }
    return best;
  }

  private beat(): void {
    const c = this.cfg, b = this.step / c.beatSteps;
    if (b > 0 && b % c.turnover === 0) this.retire(hash(c.seed, this.step, 0, CH_EMPTY) % this.n);
    const g = c.grid * UNIT;
    for (let i = 0; i < this.n; i++) {
      this.gx[i] = (Math.floor((this.placeX(i) + g / 2) / g) * c.grid) % c.field;
      this.gy[i] = (Math.floor((this.placeY(i) + g / 2) / g) * c.grid) % c.field;
      this.qx[i] = Math.floor(this.placeX(i) / UNIT); this.qy[i] = Math.floor(this.placeY(i) / UNIT);
      this.lit[i] = this.flyers[i]!.glow > 0 ? 1 : 0;
      this.rootAt[i] = this.flyers[i]!.root; this.genAt[i] = this.flyers[i]!.gen;
    }
    // Every choice below reads only what was taken above and the chooser's own state, so the order does not matter.
    for (let i = 0; i < this.n; i++) {
      const f = this.flyers[i]!;
      let act = 0;
      if (f.mode === DANCE) act = f.dance[f.age % c.beats]!;
      else if (f.mode === FOLLOW) act = this.followBeat(i);
      else { act = beatOf(f.head, 0); this.watchBeat(i); }
      f.head = act & 15; f.push = act >> 4; f.age++;
    }
  }

  stepOnce(): void {
    const c = this.cfg, n = this.n;
    if (this.step >= 2 ** 31 - 1) throw new Error('dance: too many steps for the hash');
    if (this.step % c.beatSteps === 0) this.beat();
    const slot = (this.step % c.trail) * n;
    for (let i = 0; i < n; i++) {
      const cell = this.ring[slot + i]!;
      if (cell >= 0) { this.field[cell]!--; this.dark++; }
    }
    for (let i = 0; i < n; i++) {
      const f = this.flyers[i]!;
      fly(f, f.head, f.push, c);
      if (f.glow > 0) {
        const cell = Math.floor((this.placeY(i) * c.fine) / UNIT) * c.field * c.fine + Math.floor((this.placeX(i) * c.fine) / UNIT);
        f.glow--; this.field[cell]!++; this.ring[slot + i] = cell;
      } else this.ring[slot + i] = -1;
    }
    this.step++;
    if (this.events.length) { const due = this.events; this.events = []; for (const fn of due) fn(); }
  }

  /** The spot where the flyer on perch i shed a unit `age` steps ago (0 is the last step), or -1. For drawing. */
  shed(age: number, i: number): number {
    const c = this.cfg;
    if (age < 0 || age >= c.trail || age >= this.step) return -1;
    return this.ring[((this.step - 1 - age) % c.trail) * this.n + i]!;
  }

  census(): { step: number; flyers: number; trail: number; dark: number; total: number; residual: number; lit: number; learners: number; births: number; learned: number; restarts: number } {
    let flyers = 0, trail = 0, lit = 0, learners = 0;
    for (const f of this.flyers) { flyers += f.glow; if (f.glow > 0) lit++; if (f.mode !== DANCE) learners++; }
    for (let k = 0; k < this.field.length; k++) trail += this.field[k]!;
    return { step: this.step, flyers, trail, dark: this.dark, total: this.total, residual: this.total - flyers - trail - this.dark, lit, learners, births: this.births, learned: this.learned, restarts: this.restarts };
  }

  snapshot(): DanceSnapshot {
    return {
      cfg: { ...this.cfg }, step: this.step, nextId: this.nextId, dark: this.dark, total: this.total, births: this.births, learned: this.learned, restarts: this.restarts,
      flyers: this.flyers.map((f) => ({ ...f, dance: [...f.dance], eye: f.eye && { k: f.eye.k, hist: [...f.eye.hist], n: [...f.eye.n], sx: [...f.eye.sx], sy: [...f.eye.sy], ok: [...f.eye.ok], gx: [...f.eye.gx], gy: [...f.eye.gy] } })),
      ring: Array.from(this.ring),
    };
  }

  static restore(s: DanceSnapshot): DanceWorld {
    const w = new DanceWorld(s.cfg);
    if (s.flyers.length !== w.n || s.ring.length !== w.ring.length) throw new Error('dance: the snapshot does not fit its settings');
    if (s.total !== w.total) throw new Error('dance: the snapshot holds the wrong amount of glow for its settings');
    for (let k = 0; k < s.ring.length; k++) {
      const cell = s.ring[k]!;
      // A slot is in use only if it was written in the last `trail` steps.
      const used = Math.floor(k / w.n) < s.step || s.step >= w.cfg.trail;
      if (!Number.isInteger(cell) || cell < -1 || cell >= w.field.length || (cell >= 0 && !used)) throw new Error('dance: the snapshot has a shed unit where none can lie');
    }
    w.step = s.step; w.nextId = s.nextId; w.dark = s.dark; w.births = s.births; w.learned = s.learned; w.restarts = s.restarts;
    w.flyers = structuredClone(s.flyers);
    w.ring = Int32Array.from(s.ring);
    for (const cell of w.ring) if (cell >= 0) w.field[cell]!++;
    if (w.census().residual !== 0) throw new Error('dance: the snapshot does not add up');
    return w;
  }

  /** A hash of the whole state. */
  digest(): string {
    const text = JSON.stringify(this.snapshot());
    let a = 0x811c9dc5, b = 0x01000193;
    for (let k = 0; k < text.length; k++) {
      a = Math.imul(a ^ text.charCodeAt(k), 0x01000193);
      b = Math.imul(b + text.charCodeAt(k), 0x9e3779b1) ^ (a >>> 7);
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
}
