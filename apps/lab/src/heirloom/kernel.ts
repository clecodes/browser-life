/**
 * Heirloom: born into the mother's old shell.
 *
 * Seen from above. An animal is one closed outline: 32 whole-number distances from its centre, one every 11.25 degrees.
 * The outline is its shell. There are no genes. An animal eats silt until its flesh fills the shell, then climbs out,
 * makes a new shell of the same proportions as the outline it got out with, and leaves a newborn in the old one. The
 * newborn's outline is the old shell, dents and all. Stones roll through when the tank rocks, and each knock dents the
 * piece of shell it touches first. Nothing else changes a shape: no copy error is drawn anywhere.
 *
 * Two shape rules had to be written, and both are in this file:
 *  - the exit test (`exitTest`): the animal leaves across the widest straight line through its centre, to one side of it
 *    chosen by a coin. A piece behind that line catches if it sticks out sideways past the end of the line on its side.
 *    A piece that catches is torn back to that width. More than 8 torn pieces of 32 and the animal dies in its shell.
 *  - the crush test (`contact`, `dentDepth`): a shell is its 32 end points. A stone touches first the piece that reaches
 *    furthest toward it, among the pieces whose end points lie within one stone radius of its path; if none does, it
 *    rolls between them and touches nothing. The dent is the blow divided by how high that piece stands above the
 *    straight line between its two neighbours' end points. A dent as deep as the piece is long kills, and the whole
 *    shell then lies as rubble.
 *
 * Counted exactly: flesh (in animals, plus silt) and clay (in shells and rubble, plus loose clay). All state is whole
 * numbers, every one below 2^53 so ordinary numbers hold them exactly, and every random draw is a hash of
 * (seed, step, place, channel). One seed is one history on any machine.
 */

export const PIECES = 32;
/** A founder's radius, in the fine units every length here is in. A cell of the 256 by 256 tank is an eighth of it. */
export const R0 = 1 << 20;
export const CELL = R0 >> 3;
export const SIDE = 256 * CELL;
/** Clay in a new shell (a little less after rounding down). */
export const SHELL_CLAY = PIECES * R0;
/** Flesh a round founder's shell holds is 2^14. */
const CAP_DIV = 2 ** 31;
/** Sines of the 32 directions, times 4096, written out so no machine computes them differently. */
const S = 4096;
const QUARTER = [0, 799, 1567, 2276, 2896, 3406, 3784, 4017, 4096];
export const SIN: number[] = Array.from({ length: PIECES }, (_, i) => (i <= 8 ? QUARTER[i] : i <= 16 ? QUARTER[16 - i] : i <= 24 ? -QUARTER[i - 16] : -QUARTER[32 - i]));
export const COS: number[] = SIN.map((_, i) => SIN[(i + 8) & 31]);
/** Pieces of 32 that may tear at an exit before it kills. */
export const TEAR_LIMIT = 8;
/** Stones: radius, distance rolled a step, and the heaviest is 2^TAIL times the lightest. Half are the lightest, a
 *  quarter twice that, and so on. */
export const STONE_R = R0 >> 2;
export const STONE_SPEED = R0 >> 1;
export const TAIL = 6;
/** How high a round founder's piece stands above the line between its neighbours, in 1/8192 of a fine unit. */
export const FOUNDER_ARCH = R0 * (2 * S - 2 * QUARTER[7]);
/** No piece of a hand-made shell may be longer than this (2^25, all the clay of a shell), which keeps every product
 *  below 2^53. Shells the world makes itself never pass it. */
const LONGEST = SHELL_CLAY;
/** A flat place or a notch does not arch at all. It is treated as an arch an eighth of a founder's, so the division
 *  has something to divide by. */
export const ARCH_FLOOR = FOUNDER_ARCH / 8;
/** Rubble loses this much from every piece each step. */
const CRUMBLE = R0 >> 5;
/** Shells keep this far apart, and a full animal with nowhere to go looks again every RETRY steps. */
const GAP = R0 >> 3;
const RETRY = 8;

export interface HeirloomConfig {
  seed: number;
  founders: number;
  /** All the flesh there is: in animals, and the rest as silt. */
  flesh: number;
  /** All the clay there is: in shells and rubble, and the rest loose. */
  clay: number;
  /** An animal's bite each step is the silt divided by this. */
  eat: number;
  /** Steps a newborn or a leaver stays soft, not eating. */
  soft: number;
  /** Steps between rocks of the tank. 0 for no stones. */
  stoneEvery: number;
  /** Stones in one rock. They all roll the same way. */
  stones: number;
  /** The dent the lightest stone makes in a round founder, in 1/1024 of its radius. At most 512. */
  blow: number;
  /** The knock-out: a newborn's shell is pressed into the proportions of a randomly chosen living animal that shares no
   *  ancestor with its mother in four mothers back. The shell keeps its place and its clay, to the unit. Two things
   *  follow from the new shape and are not otherwise changed: the flesh it holds (flesh the newborn cannot hold stays
   *  with the mother), and its longest piece, so the mother climbs out a little further, and the pressed shell can
   *  stand nearer a neighbour than shells otherwise do. */
  control: boolean;
}

/** The blow and the time between rocks are the one setting the liveness screen picked (experiments/heirloom/screen.ts). */
export const defaultHeirloomConfig = (): HeirloomConfig => ({
  seed: 1, founders: 100, flesh: 160 * 16384, clay: 256 * SHELL_CLAY, eat: 16384, soft: 8, stoneEvery: 240, stones: 10, blow: 160, control: false,
});

export interface Animal {
  id: number;
  /** Mother, grandmother and two more, 0 where there is none. Bookkeeping for readouts; only the control reads it. */
  anc: number[];
  gen: number;
  /** Carried from mother to newborn, for planted lines. No rule reads it. */
  mark: number;
  x: number;
  y: number;
  /** Where it climbed out from, for drawing. */
  fx: number;
  fy: number;
  r: number[];
  flesh: number;
  soft: number;
  /** The stones still rolling that have touched this shell, so one stone knocks a shell once. */
  hitBy: number[];
  /** Worked out from r: the longest piece and the flesh the shell holds. */
  big: number;
  cap: number;
  dead?: boolean;
}
export interface Rubble { x: number; y: number; r: number[]; big: number }
/** A stone rolls along a straight line: `line` is the line's sideways place and `front` how far along it has got, both
 *  times 4096. `weight` is 0 for the lightest. */
export interface Stone { id: number; d: number; line: number; front: number; weight: number }

/** Channels of the hash. The control's donor draw uses 16 to 23, one for each try. */
const CH = { x: 1, y: 2, flesh: 3, dir: 4, px: 5, py: 6, weight: 7, exit: 8, spare: 10, donor: 16 };

const fmix = (h: number): number => {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return h ^ (h >>> 16);
};
/** Every random draw. Two chains take the four numbers in opposite orders, so two (seed, step) pairs that collide in
 *  one chain do not give the same draws for every place and channel. */
export function hash(seed: number, step: number, place: number, channel: number): number {
  const a = fmix((fmix((fmix((fmix(seed ^ 0x9e3779b9) + step) | 0) + place) | 0) + channel) | 0);
  const b = fmix((fmix((fmix((fmix(channel ^ 0x7f4a7c15) + place) | 0) + step) | 0) + seed) | 0);
  return (a ^ Math.imul(b, 0x9e3779b1)) >>> 0;
}

export const clayOf = (r: number[]): number => { let s = 0; for (let i = 0; i < PIECES; i++) s += r[i]; return s; };
export const bigOf = (r: number[]): number => { let m = 0; for (let i = 0; i < PIECES; i++) if (r[i] > m) m = r[i]; return m; };
/** Flesh a shell holds: its area. */
export function capacity(r: number[]): number {
  let s = 0;
  for (let i = 0; i < PIECES; i++) s += r[i] * r[(i + 1) & 31];
  return Math.floor(s / CAP_DIV);
}
/** How high piece j stands above the straight line between its neighbours' end points, in 1/8192 of a fine unit. That
 *  line crosses piece j at 2ab cos(11.25 degrees) / (a + b) from the centre, where a and b are the neighbours. */
export function arch(r: number[], j: number): number {
  const a = r[(j + 31) & 31], b = r[(j + 1) & 31];
  return 2 * S * r[j] - (a + b ? 2 * QUARTER[7] * Math.floor((2 * a * b) / (a + b)) : 0);
}

/** A round shell, and a shell of the same proportions as `t` made of a new shell's clay. Each piece is rounded down, by
 *  less than a millionth of a founder's radius. A shell that already has that clay comes back unchanged. */
export const roundShell = (): number[] => new Array<number>(PIECES).fill(R0);
export function regrow(t: number[], clay = SHELL_CLAY): number[] {
  const sum = clayOf(t);
  return t.map((v) => Math.floor((v * clay) / sum));
}

/**
 * The exit test. `coin` picks where the search starts, which settles ties: the two sides of the widest line always tie.
 * Returns the direction left in, the outline after tearing and how many pieces tore.
 */
export function exitTest(r: number[], coin: number): { k: number; torn: number[]; n: number } {
  let k = 0, widest = -1;
  for (let s = 0; s < PIECES; s++) {
    const c = (s + coin) & 31, w = r[(c + 8) & 31] + r[(c + 24) & 31];
    if (w > widest) { widest = w; k = c; }
  }
  const torn = r.slice();
  let n = 0;
  for (let m = 1; m <= 7; m++) {
    for (const side of [1, -1]) {
      // m pieces behind the end of the line on this side; it reaches r * cos(m * 11.25 degrees) sideways.
      const j = (k + side * (8 + m) + 64) & 31, limit = r[(k + side * 8 + 64) & 31];
      if (r[j] * COS[m] > limit * S) { torn[j] = Math.floor((limit * S) / COS[m]); n++; }
    }
  }
  return { k, torn, n };
}

/** The piece a stone rolling in direction d touches first, or -1. `q` is the stone's path, sideways from the shell's
 *  centre, times 4096. `contactAlong` is then how far along the path that piece is, from the centre, times 4096. */
export let contactAlong = 0;
export function contact(r: number[], d: number, q: number): number {
  let best = -1;
  contactAlong = Infinity;
  for (let j = 0; j < PIECES; j++) {
    const a = (j - d) & 31;
    if (Math.abs(r[j] * SIN[a] - q) > STONE_R * S) continue;
    const along = r[j] * COS[a];
    if (along < contactAlong) { contactAlong = along; best = j; }
  }
  return best;
}

/** How deep a stone of this weight dents piece j. As deep as the piece is long, or deeper, kills. */
export function dentDepth(r: number[], j: number, blow: number, weight: number): number {
  return Math.floor((blow * 2 ** weight * (R0 / 1024) * FOUNDER_ARCH) / Math.max(arch(r, j), ARCH_FLOOR));
}

/** Births between two animals through their nearest shared ancestor, looking four mothers back: 1 for mother and
 *  daughter, 2 for sisters or grandmother and granddaughter, up to 8. 0 when none is found. */
export function birthsApart(a: Animal, b: Animal): number {
  let best = 0;
  for (let i = 0; i <= 4; i++) {
    const p = i ? a.anc[i - 1] : a.id;
    if (!p) continue;
    for (let j = 0; j <= 4; j++) if (p === (j ? b.anc[j - 1] : b.id) && (!best || i + j < best)) best = i + j;
  }
  return best;
}

export interface Snapshot {
  cfg: HeirloomConfig; step: number; nextId: number; nextStone: number; silt: number; loose: number;
  animals: Animal[]; rubble: Rubble[]; stones: Stone[]; counts: number[];
}

export class HeirloomWorld {
  cfg: HeirloomConfig;
  step = 0;
  nextId = 1;
  nextStone = 1;
  silt = 0;
  loose = 0;
  animals: Animal[] = [];
  rubble: Rubble[] = [];
  stones: Stone[] = [];
  /** Running totals: births, crushed by a stone, died stuck in the shell, knocks, pieces torn at exits the animal lived
   *  through, how many such exits tore, and (control only) newborn shells pressed into another's shape. */
  births = 0; crushed = 0; stuck = 0; hits = 0; tornPieces = 0; tornExits = 0; remoulds = 0;

  constructor(cfg: Partial<HeirloomConfig> = {}, empty = false) {
    this.cfg = { ...defaultHeirloomConfig(), ...cfg };
    const c = this.cfg;
    for (const v of [c.seed, c.founders, c.flesh, c.clay, c.eat, c.soft, c.stoneEvery, c.stones, c.blow]) if (!Number.isInteger(v) || v < 0) throw new Error('settings are whole numbers, 0 or more');
    if (c.blow > 512 || c.eat < 1 || c.flesh > 2 ** 40 || c.clay > 2 ** 40) throw new Error('setting out of range');
    this.silt = c.flesh;
    this.loose = c.clay;
    if (empty) return;
    for (let n = 0; this.animals.length < c.founders; n++) {
      if (n > c.founders * 400) throw new Error('no room for the founders');
      const x = R0 + GAP + (hash(c.seed, 0, n, CH.x) % (SIDE - 2 * (R0 + GAP)));
      const y = R0 + GAP + (hash(c.seed, 0, n, CH.y) % (SIDE - 2 * (R0 + GAP)));
      if (!this.free(x, y, R0, this.near(x, y, 0, R0, null))) continue;
      const r = roundShell(), cap = capacity(r), flesh = (cap >> 1) + (hash(c.seed, 0, n, CH.flesh) % (cap >> 1));
      if (flesh > this.silt || SHELL_CLAY > this.loose) throw new Error('not enough flesh or clay for the founders');
      this.silt -= flesh;
      this.loose -= SHELL_CLAY;
      this.animals.push({ id: this.nextId++, anc: [0, 0, 0, 0], gen: 0, mark: 0, x, y, fx: x, fy: y, r, flesh, soft: 0, hitBy: [], big: R0, cap });
    }
  }

  /** Every shell and heap of rubble that could be in the way of a shell with longest piece `big`, set down within
   *  `reach` of (x, y). `skip` is the animal asking. */
  private near(x: number, y: number, reach: number, big: number, skip: Animal | null): { x: number; y: number; big: number }[] {
    const out: { x: number; y: number; big: number }[] = [];
    for (const o of this.animals) {
      if (o === skip || o.dead) continue;
      const dx = x - o.x, dy = y - o.y, lim = reach + big + o.big + GAP;
      if (dx * dx + dy * dy < lim * lim) out.push(o);
    }
    for (const o of this.rubble) {
      const dx = x - o.x, dy = y - o.y, lim = reach + big + o.big + GAP;
      if (dx * dx + dy * dy < lim * lim) out.push(o);
    }
    return out;
  }

  /** Is there room for a shell whose longest piece is `big` at (x, y), given what is near? */
  private free(x: number, y: number, big: number, near: { x: number; y: number; big: number }[]): boolean {
    if (x - big < 0 || y - big < 0 || x + big > SIDE || y + big > SIDE) return false;
    for (const o of near) {
      const dx = x - o.x, dy = y - o.y, lim = big + o.big + GAP;
      if (dx * dx + dy * dy < lim * lim) return false;
    }
    return true;
  }

  /** After a shell changes: work out its size again, and flesh it can no longer hold goes back to the silt. */
  private fit(a: Animal): void {
    a.big = bigOf(a.r);
    a.cap = capacity(a.r);
    if (a.flesh > a.cap) { this.silt += a.flesh - a.cap; a.flesh = a.cap; }
  }

  /** Give an animal a hand-made shell of these proportions, for the assays. The clay is settled with the loose clay. */
  setShell(a: Animal, shape: number[]): void {
    if (!this.animals.includes(a)) throw new Error('not an animal of this world');
    if (shape.length !== PIECES || shape.some((v) => !Number.isInteger(v) || v < 1 || v > LONGEST)) throw new Error('a shell is 32 whole numbers, each 1 or more');
    const r = regrow(shape), need = clayOf(r) - clayOf(a.r);
    if (r.some((v) => v < 1)) throw new Error('a piece too short to keep');
    if (need > this.loose) throw new Error('not enough loose clay');
    this.loose -= need;
    a.r = r;
    this.fit(a);
  }

  /** Knock a dent by hand, for the assays: `depth` off piece j, the chips to the loose clay. */
  chip(a: Animal, j: number, depth: number): void {
    if (!this.animals.includes(a) || !Number.isInteger(j) || j < 0 || j >= PIECES) throw new Error('no such animal or piece');
    if (!Number.isInteger(depth) || depth < 0 || depth >= a.r[j]) throw new Error('a dent is a whole number shorter than the piece');
    a.r[j] -= depth;
    this.loose += depth;
    this.fit(a);
  }

  private kill(a: Animal): void {
    this.silt += a.flesh;
    a.flesh = 0;
    a.dead = true;
    this.rubble.push({ x: a.x, y: a.y, r: a.r, big: a.big });
  }

  private knock(a: Animal, j: number, weight: number): void {
    this.hits++;
    const depth = dentDepth(a.r, j, this.cfg.blow, weight);
    if (depth >= a.r[j]) { this.crushed++; this.kill(a); return; }
    a.r[j] -= depth;
    this.loose += depth;
    this.fit(a);
  }

  private rollStones(): void {
    const c = this.cfg, t = this.step;
    if (c.stoneEvery > 0 && t > 0 && t % c.stoneEvery === 0) {
      const d = hash(c.seed, t, 0, CH.dir) & 31;
      for (let i = 0; i < c.stones; i++) {
        const px = hash(c.seed, t, i, CH.px) >>> 7, py = hash(c.seed, t, i, CH.py) >>> 7, w = hash(c.seed, t, i, CH.weight);
        const weight = w === 0 ? TAIL : Math.min(TAIL, 31 - Math.clz32(w & -w));
        this.stones.push({ id: this.nextStone++, d, line: -px * SIN[d] + py * COS[d], front: SIDE * (Math.min(0, COS[d]) + Math.min(0, SIN[d])) - STONE_SPEED * S, weight });
      }
    }
    if (!this.stones.length) return;
    let died = false;
    for (const s of this.stones) {
      const was = s.front;
      s.front += STONE_SPEED * S;
      for (const a of this.animals) {
        if (a.dead || a.hitBy.includes(s.id)) continue;
        const q = s.line - (-a.x * SIN[s.d] + a.y * COS[s.d]);
        if (Math.abs(q) > (a.big + STONE_R) * S) continue;
        // Not reached yet, or already passed: no piece is further from the centre than the longest.
        const mid = a.x * COS[s.d] + a.y * SIN[s.d];
        if (mid - a.big * S > s.front || mid + a.big * S < was) continue;
        const j = contact(a.r, s.d, q);
        if (j < 0) continue;
        const at = mid + contactAlong;
        if (at <= was || at > s.front) continue;
        a.hitBy.push(s.id);
        this.knock(a, j, s.weight);
        died ||= !!a.dead;
      }
    }
    const rolling = this.stones.length;
    this.stones = this.stones.filter((s) => s.front <= SIDE * (Math.max(0, COS[s.d]) + Math.max(0, SIN[s.d])));
    if (died) this.animals = this.animals.filter((a) => !a.dead);
    // A stone that has left the tank is forgotten by the shells it touched.
    if (this.stones.length < rolling) for (const a of this.animals) if (a.hitBy.length) a.hitBy = a.hitBy.filter((id) => this.stones.some((s) => s.id === id));
  }

  private tryLeave(a: Animal): void {
    const c = this.cfg, t = this.step;
    const out = exitTest(a.r, hash(c.seed, t, a.id, CH.exit));
    if (out.n > TEAR_LIMIT) { this.stuck++; this.kill(a); return; }
    const shell = regrow(out.torn), need = clayOf(shell), big = bigOf(shell);
    if (need > this.loose) return;
    // The shell the newborn will have: the old one as it is. In the control it is first pressed into the proportions
    // of an animal unrelated to the mother, drawn up to eight times until one is; its clay stays what it was, to the unit.
    let old = a.r, pressed = false;
    if (c.control) {
      for (let k = 0; k < 8 && !pressed; k++) {
        const donor = this.animals[hash(c.seed, t, a.id, CH.donor + k) % this.animals.length];
        if (donor === a || donor.dead || birthsApart(donor, a)) continue;
        const clay = clayOf(a.r), first = hash(c.seed, t, a.id, CH.spare) & 31;
        old = regrow(donor.r, clay);
        for (let left = clay - clayOf(old), i = 0; left > 0; left--, i++) old[(first + i) & 31]++;
        pressed = true;
      }
    }
    const oldBig = pressed ? bigOf(old) : a.big, oldCap = pressed ? capacity(old) : a.cap;
    // She climbs out on the side she left by, or as near to it as there is room.
    const reach = Math.max(a.big, oldBig) + big + GAP, near = this.near(a.x, a.y, reach, big, a);
    let x = 0, y = 0, found = false;
    for (let s = 0; s < PIECES && !found; s++) {
      const dir = (out.k + (s & 1 ? (s + 1) >> 1 : -(s >> 1)) + 32) & 31;
      x = a.x + Math.trunc((reach * COS[dir]) / S);
      y = a.y + Math.trunc((reach * SIN[dir]) / S);
      found = this.free(x, y, big, near);
    }
    if (!found) return;
    let flesh = a.flesh;
    if (out.n) {
      // Torn flesh, by the share of the outline's area that tore, goes back to the silt.
      const keep = a.cap ? Math.floor((flesh * capacity(out.torn)) / a.cap) : 0;
      this.silt += flesh - keep;
      flesh = keep;
      this.tornPieces += out.n;
      this.tornExits++;
    }
    // The newborn is made of half her flesh, or as much of that as its shell holds.
    const spare = Math.min(flesh >> 1, oldCap);
    const baby: Animal = {
      id: this.nextId++, anc: [a.id, a.anc[0], a.anc[1], a.anc[2]], gen: a.gen + 1, mark: a.mark, x: a.x, y: a.y, fx: a.x, fy: a.y,
      r: old, flesh: spare, soft: c.soft, hitBy: a.hitBy, big: oldBig, cap: oldCap,
    };
    if (pressed) this.remoulds++;
    a.hitBy = [];
    this.loose -= need;
    a.r = shell;
    a.fx = a.x; a.fy = a.y; a.x = x; a.y = y;
    a.flesh = flesh - spare;
    a.soft = c.soft;
    this.fit(a);
    this.animals.push(baby);
    this.births++;
  }

  stepOnce(): void {
    const c = this.cfg, t = this.step;
    this.rollStones();
    const n = this.animals.length;
    let died = false;
    for (let i = 0; i < n; i++) {
      const a = this.animals[(t + i) % n];
      if (a.soft > 0) { a.soft--; continue; }
      if (a.flesh < a.cap) {
        const bite = Math.min(a.cap - a.flesh, Math.floor(this.silt / c.eat));
        a.flesh += bite;
        this.silt -= bite;
      } else if ((t + a.id) % RETRY === 0) { this.tryLeave(a); died ||= !!a.dead; }
    }
    if (died) this.animals = this.animals.filter((a) => !a.dead);
    if (this.rubble.length) {
      for (const o of this.rubble) {
        for (let i = 0; i < PIECES; i++) { const lost = Math.min(o.r[i], CRUMBLE); o.r[i] -= lost; this.loose += lost; }
        o.big = bigOf(o.r);
      }
      this.rubble = this.rubble.filter((o) => o.big > 0);
    }
    this.step++;
  }

  census(): { animals: number; flesh: number; silt: number; shellClay: number; loose: number; residual: number } {
    let flesh = 0, shellClay = 0;
    for (const a of this.animals) { flesh += a.flesh; shellClay += clayOf(a.r); }
    for (const o of this.rubble) shellClay += clayOf(o.r);
    const residual = Math.abs(flesh + this.silt - this.cfg.flesh) + Math.abs(shellClay + this.loose - this.cfg.clay);
    return { animals: this.animals.length, flesh, silt: this.silt, shellClay, loose: this.loose, residual };
  }

  private counts(): number[] { return [this.births, this.crushed, this.stuck, this.hits, this.tornPieces, this.tornExits, this.remoulds]; }

  snapshot(): Snapshot {
    return JSON.parse(JSON.stringify({
      cfg: this.cfg, step: this.step, nextId: this.nextId, nextStone: this.nextStone, silt: this.silt, loose: this.loose,
      animals: this.animals, rubble: this.rubble, stones: this.stones, counts: this.counts(),
    })) as Snapshot;
  }

  static restore(shot: Snapshot): HeirloomWorld {
    const s = JSON.parse(JSON.stringify(shot)) as Snapshot;
    const w = new HeirloomWorld(s.cfg, true);
    w.step = s.step; w.nextId = s.nextId; w.nextStone = s.nextStone; w.silt = s.silt; w.loose = s.loose;
    w.animals = s.animals; w.rubble = s.rubble; w.stones = s.stones;
    [w.births, w.crushed, w.stuck, w.hits, w.tornPieces, w.tornExits, w.remoulds] = s.counts;
    return w;
  }

  /** Sixteen hex digits over every number in the state, in a fixed order. */
  digest(): string {
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    const put = (v: number) => {
      const lo = v >>> 0, hi = Math.floor(v / 4294967296) >>> 0;
      h1 = Math.imul(h1 ^ lo, 0x01000193); h1 = Math.imul(h1 ^ hi, 0x01000193);
      h2 = Math.imul(h2 ^ hi, 0x85ebca6b) ^ (h2 >>> 13); h2 = Math.imul(h2 ^ lo, 0xc2b2ae35) ^ (h2 >>> 16);
    };
    const c = this.cfg;
    for (const v of [c.seed, c.founders, c.flesh, c.clay, c.eat, c.soft, c.stoneEvery, c.stones, c.blow, c.control ? 1 : 0]) put(v);
    for (const v of [this.step, this.nextId, this.nextStone, this.silt, this.loose, ...this.counts()]) put(v);
    put(this.animals.length);
    for (const a of this.animals) { for (const v of [a.id, ...a.anc, a.gen, a.mark, a.x, a.y, a.fx, a.fy, a.flesh, a.soft, a.big, a.cap, a.hitBy.length, ...a.hitBy]) put(v); for (const v of a.r) put(v); }
    put(this.rubble.length);
    for (const o of this.rubble) { put(o.x); put(o.y); put(o.big); for (const v of o.r) put(v); }
    put(this.stones.length);
    for (const s of this.stones) for (const v of [s.id, s.d, s.line, s.front, s.weight]) put(v);
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }
}
