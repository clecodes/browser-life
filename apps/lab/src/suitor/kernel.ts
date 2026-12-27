/**
 * Suitor: taste and crest chase each other.
 *
 * Animals live on a torus. Each is made of the same number of flesh units, and each unit is one pixel of its outline.
 * A suitor grows part of its flesh into a crest, following an inherited program (grow, turn, branch, stop). The rest
 * is a round body. A chooser grows no crest. It walks to the nearest few suitors, slides three inherited picture
 * scraps over each outline, adds the three best matches, and pairs with the suitor that scored highest.
 *
 * A young animal wanders before it settles, and a suitor stands only where no other suitor stands close by.
 *
 * Every animal carries both a crest program and a taste, whichever it shows. A child gets each from its two parents,
 * cut once and joined, with rare copy errors.
 *
 * Declared: the animal, its body, the two roles, birth and death. Not declared: what any crest looks like, what any
 * chooser likes, which crest wins. The founders have no crest and like nothing.
 *
 * Flesh is conserved exactly: a child takes `flesh` units from the shared store, and a death returns them. A crest
 * pixel is a unit that sits outside the plain outline. Each one shortens a suitor's life by `toll` steps.
 *
 * Whole numbers only. Every random draw is a hash of (seed, step, animal, channel).
 */

export const FRAME = 24; // an outline is FRAME by FRAME pixels
export const SCRAP = 6; // a taste scrap is SCRAP by SCRAP
export const SCRAPS = 3;
export const CELLS = SCRAP * SCRAP;
export const MAX_PROGRAM = 32;
/** Instruction values: 0-3 grow 1-4 pixels, 4-6 turn left 1-3 eighths, 7-9 turn right 1-3 eighths, 10 branch, 11 stop. */
export const OPS = 12;
export const CHOOSER = 0;
export const SUITOR = 1;
export const ROAM = 0;
export const STAND = 1;
export const WALK = 2;
export const LOOK = 3;
export const RETURN = 4;
/** The body's centre in the frame, and how far above it the crown is, where the crest starts. */
export const AX = 12;
export const AY = 18;
const STEM = 4;
const DEPTH = 8;
/** The score of a suitor not looked at yet. No real score comes near it, whatever habituation takes off. */
export const NONE = -(2 ** 30);
const DX = [0, 1, 1, 1, 0, -1, -1, -1];
const DY = [-1, -1, 0, 1, 1, 1, 0, -1];

export interface SuitorConfig {
  seed: number;
  /** Side of the torus. */
  size: number;
  /** Founders. Total flesh is animals * flesh, so this is also the most that can be alive. */
  animals: number;
  /** Flesh units, and so outline pixels, in every animal. */
  flesh: number;
  /** Flesh the crest program cannot take. */
  core: number;
  /** Steps a plain animal lives. */
  life: number;
  /** Steps of life a suitor loses for each crest pixel. */
  toll: number;
  /** Steps a newborn, or a chooser between courtships, wanders: from half of this to one and a half times it. */
  roam: number;
  /** A young suitor wanders on until no standing suitor is nearer than this, so outlines stand clear of each other. */
  space: number;
  /** Steps a chooser stands beside a suitor before it has its score. */
  look: number;
  /** How near counts as beside. */
  reach: number;
  /** Suitors a chooser visits before it picks. */
  visits: number;
  /** Chance out of 65,536 of a copy error in a child's crest program, and in its taste. */
  crestErr: number;
  tasteErr: number;
  /** The control: the chooser visits, looks and scores as before, but pairs with a random one of those it looked at. */
  randomMate: boolean;
  /** The one allowed repair, off unless set: points taken off a look for each time the chooser has just seen it. */
  habituation: number;
  /** How many looks a chooser remembers, when habituation is on. */
  memory: number;
}

export function defaultSuitorConfig(): SuitorConfig {
  return {
    seed: 1, size: 256, animals: 160, flesh: 64, core: 16, life: 768, toll: 8, roam: 64, space: 14, look: 8, reach: 14, visits: 4,
    crestErr: 4096, tasteErr: 4096, randomMate: false, habituation: 0, memory: 8,
  };
}

export function validateConfig(c: SuitorConfig): void {
  const whole = (v: number, lo: number, hi: number, name: string) => {
    if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`${name} must be a whole number from ${lo} to ${hi}`);
  };
  whole(c.seed, 0, 0x7fffffff, 'seed');
  whole(c.size, 32, 4096, 'size');
  whole(c.animals, 2, 4096, 'animals');
  whole(c.flesh, 1, FRAME * FRAME, 'flesh');
  whole(c.core, 1, c.flesh, 'core');
  whole(c.life, 2, 1 << 20, 'life');
  whole(c.toll, 0, 1 << 16, 'toll');
  whole(c.roam, 2, 1 << 16, 'roam');
  whole(c.space, 0, c.size >> 3, 'space');
  whole(c.look, 1, 1 << 16, 'look');
  whole(c.reach, 0, c.size >> 2, 'reach');
  whole(c.visits, 1, 16, 'visits');
  whole(c.crestErr, 0, 65536, 'crestErr');
  whole(c.tasteErr, 0, 65536, 'tasteErr');
  whole(c.habituation, 0, 1 << 10, 'habituation');
  whole(c.memory, 1, 64, 'memory');
  if (typeof c.randomMate !== 'boolean') throw new Error('randomMate must be true or false');
  // The stem from the centre to the crown must lie inside the plain body, and the crest must be able to hold it.
  if (c.flesh - c.core < STEM || NEAREST.indexOf((AY - STEM) * FRAME + AX) >= c.flesh) throw new Error('flesh is too small for the stem');
}

/** One reproducible draw: 32 bits from (seed, step, animal, channel). */
export function draw(seed: number, step: number, id: number, channel: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(step + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) ^ Math.imul(id + 0x165667b1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39) ^ Math.imul(channel + 1, 0x9e3779b1);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
// Channels. A child's draws are keyed on its own new id, a chooser's on hers.
const CH_X = 1, CH_Y = 2, CH_AGE = 3, CH_HEADING = 4, CH_TIMER = 5, CH_PICK = 6, CH_SEX = 7, CH_TURN = 20, CH_NEAR = 21;
const CH_CREST_WHO = 8, CH_CREST_CUT = 9, CH_CREST_ERR = 10; // 10 to 13
const CH_TASTE_WHO = 14, CH_TASTE_CUT = 15, CH_TASTE_ERR = 16; // 16 to 19

/** Frame cells in order of distance from the body's centre. A body is the nearest cells that are free. */
const NEAREST: number[] = (() => {
  const d = (i: number) => ((i % FRAME) - AX) ** 2 + (Math.floor(i / FRAME) - AY) ** 2;
  return Array.from({ length: FRAME * FRAME }, (_, i) => i).sort((a, b) => d(a) - d(b) || a - b);
})();

const POP6 = Int8Array.from({ length: 64 }, (_, v) => { let n = 0; for (let b = v; b; b >>= 1) n += b & 1; return n; });
export function pixels(rows: ArrayLike<number>): number {
  let n = 0;
  for (let y = 0; y < FRAME; y++) { const r = rows[y]; n += POP6[r & 63] + POP6[(r >> 6) & 63] + POP6[(r >> 12) & 63] + POP6[(r >> 18) & 63]; }
  return n;
}

/**
 * Draw an outline from a crest program: one bit a pixel, one number a row. Always exactly `flesh` pixels, all joined.
 * The crest starts at the crown. A pixel the crest takes is a pixel the body does not get.
 */
export function grow(program: ArrayLike<number>, flesh: number, core: number): Int32Array {
  const on = new Uint8Array(FRAME * FRAME);
  let used = 0;
  let x = AX, y = AY, h = 0;
  for (let k = 0; k < STEM; k++) { y--; on[y * FRAME + x] = 1; used++; }
  const stack: number[] = [];
  run: for (let p = 0; p < program.length; p++) {
    const v = program[p];
    if (v < 4) {
      for (let n = v + 1; n > 0; n--) {
        const nx = x + DX[h], ny = y + DY[h];
        if (nx < 0 || ny < 0 || nx >= FRAME || ny >= FRAME) break; // the frame's edge stops it
        if (!on[ny * FRAME + nx]) {
          if (used >= flesh - core) break; // no flesh left for the crest
          on[ny * FRAME + nx] = 1; used++;
        }
        x = nx; y = ny;
      }
    } else if (v < 7) h = (h + 8 - (v - 3)) & 7;
    else if (v < 10) h = (h + (v - 6)) & 7;
    else if (v === 10) { if (stack.length < 3 * DEPTH) stack.push(x, y, h); }
    else {
      if (!stack.length) break run;
      h = stack.pop()!; y = stack.pop()!; x = stack.pop()!;
    }
  }
  for (let k = 0; used < flesh; k++) if (!on[NEAREST[k]]) { on[NEAREST[k]] = 1; used++; }
  const rows = new Int32Array(FRAME);
  for (let i = 0; i < on.length; i++) if (on[i]) rows[Math.floor(i / FRAME)] |= 1 << (i % FRAME);
  return rows;
}

/** Pixels of an outline that lie outside the plain one. */
export function crestOf(rows: ArrayLike<number>, plain: ArrayLike<number>): number {
  const out = new Int32Array(FRAME);
  for (let y = 0; y < FRAME; y++) out[y] = rows[y] & ~plain[y];
  return pixels(out);
}

/** A taste made ready for scoring: for each scrap row and each 6-pixel stretch of outline, what the stretch adds. */
export interface Liking { table: Int8Array; live: number[] }
export function liking(taste: ArrayLike<number>): Liking {
  const table = new Int8Array(SCRAPS * SCRAP * 64);
  const live: number[] = [];
  for (let k = 0; k < SCRAPS; k++) {
    let any = false;
    for (let i = 0; i < SCRAP; i++) for (let v = 0; v < 64; v++) {
      let m = 0;
      for (let j = 0; j < SCRAP; j++) if ((v >> j) & 1) m += taste[k * CELLS + i * SCRAP + j];
      table[(k * SCRAP + i) * 64 + v] = m;
    }
    for (let c = 0; c < CELLS; c++) if (taste[k * CELLS + c]) any = true;
    if (any) live.push(k);
  }
  return { table, live };
}

/** Slide each scrap over the outline, keeping it inside the frame, and add the best match of each. */
export function score(l: Liking, rows: ArrayLike<number>): number {
  const t = l.table;
  let total = 0;
  for (const k of l.live) {
    const b = k * SCRAP * 64;
    let best = NONE;
    for (let y = 0; y <= FRAME - SCRAP; y++) {
      const r0 = rows[y], r1 = rows[y + 1], r2 = rows[y + 2], r3 = rows[y + 3], r4 = rows[y + 4], r5 = rows[y + 5];
      for (let x = 0; x <= FRAME - SCRAP; x++) {
        const m = t[b + ((r0 >> x) & 63)] + t[b + 64 + ((r1 >> x) & 63)] + t[b + 128 + ((r2 >> x) & 63)]
          + t[b + 192 + ((r3 >> x) & 63)] + t[b + 256 + ((r4 >> x) & 63)] + t[b + 320 + ((r5 >> x) & 63)];
        if (m > best) best = m;
      }
    }
    total += best;
  }
  return total;
}

/** One copy error in a crest program: change, insert, delete or repeat a stretch. r1 to r3 are draws. */
export function crestError(program: number[], r1: number, r2: number, r3: number): number[] {
  const out = program.slice();
  const n = out.length, kind = r1 % 4;
  if (n === 0 || (kind === 1 && n < MAX_PROGRAM)) out.splice(r2 % (n + 1), 0, r3 % OPS);
  else if (kind <= 1) out[r2 % n] = r3 % OPS;
  else if (kind === 2) out.splice(r2 % n, 1);
  else {
    const from = r2 % n, len = 1 + (r3 % Math.min(4, n - from));
    out.splice(from + len, 0, ...out.slice(from, from + len));
    out.length = Math.min(out.length, MAX_PROGRAM);
  }
  return out;
}

/** One copy error in a taste. Every scrap still adds to zero: a plus and a minus come, go or move together. */
export function tasteError(taste: number[], r1: number, r2: number, r3: number): number[] {
  const out = taste.slice();
  const base = (r1 % SCRAPS) * CELLS;
  const where = (v: number) => { const at: number[] = []; for (let c = 0; c < CELLS; c++) if (out[base + c] === v) at.push(base + c); return at; };
  const zero = where(0), plus = where(1), minus = where(-1);
  let kind = (r1 >>> 8) % 3; // 0 add a pair, 1 drop a pair, 2 move a cell
  if (!plus.length) kind = 0;
  else if (kind === 0 && zero.length < 2) kind = 2;
  if (kind === 0) {
    const a = r2 % zero.length;
    out[zero[a]] = 1;
    zero.splice(a, 1);
    out[zero[r3 % zero.length]] = -1;
  } else if (kind === 1) {
    out[plus[r2 % plus.length]] = 0;
    out[minus[r3 % minus.length]] = 0;
  } else {
    const marked = plus.concat(minus), a = marked[r2 % marked.length];
    const others: number[] = [];
    for (let c = 0; c < CELLS; c++) if (out[base + c] !== out[a]) others.push(base + c);
    const b = others[r3 % others.length];
    const v = out[a]; out[a] = out[b]; out[b] = v;
  }
  return out;
}

export interface Animal {
  id: number;
  sex: number;
  x: number;
  y: number;
  heading: number;
  age: number;
  generation: number;
  mode: number;
  /** Steps left to roam, or to look. */
  timer: number;
  /** Crest program, carried by every animal and shown by suitors. */
  program: number[];
  /** Three scraps of -1, 0 and 1, carried by every animal and used by choosers. */
  taste: number[];
  /** A chooser's courtship: the suitors it is visiting, what it scored them, where it is in the list, and its pick. */
  targets: number[];
  scores: number[];
  at: number;
  pick: number;
  /** The looks a chooser has just seen, newest last. Empty unless habituation is on. */
  memory: number[];
  // Worked out from the above, and not part of the saved state:
  rows: Int32Array;
  crest: number;
  lifespan: number;
  liking: Liking | null;
  lookKey: number;
}

type Saved = Omit<Animal, 'rows' | 'crest' | 'lifespan' | 'liking' | 'lookKey'>;
export interface Snapshot {
  cfg: SuitorConfig;
  step: number; nextId: number; store: number;
  births: number; deaths: number; pairings: number; barren: number;
  picks: number;
  animals: Saved[];
}

export class SuitorWorld {
  readonly cfg: SuitorConfig;
  /** All the flesh there is: in animals plus in the store. */
  readonly total: number;
  readonly plain: Int32Array;
  step = 0;
  nextId = 0;
  store = 0;
  animals: Animal[] = [];
  births = 0;
  deaths = 0;
  /** Courtships that ended with the pair together, and those of them with no flesh in the store for a child. */
  pairings = 0;
  barren = 0;
  picks = 0;
  /**
   * For readouts only, and not part of the state: called at each pick (the chooser, which of its targets it looked at
   * and can still pick, and which it picked) and at each birth. Nothing in the world reads what they do.
   */
  onPick: ((chooser: Animal, seen: number[], picked: number) => void) | null = null;
  onBirth: ((child: Animal, mother: Animal, father: Animal) => void) | null = null;
  private byId = new Map<number, Animal>();

  constructor(settings: Partial<SuitorConfig> = {}, founders = true) {
    this.cfg = { ...defaultSuitorConfig(), ...settings };
    validateConfig(this.cfg);
    const c = this.cfg;
    this.total = c.animals * c.flesh;
    this.plain = grow([], c.flesh, c.core);
    if (!founders) return;
    // The founders are the same in every world but for where they stand and how old they are.
    for (let i = 0; i < c.animals; i++) {
      const id = this.nextId++;
      const sex = i & 1;
      this.add({
        id, sex, x: draw(c.seed, 0, id, CH_X) % c.size, y: draw(c.seed, 0, id, CH_Y) % c.size,
        heading: draw(c.seed, 0, id, CH_HEADING) & 7, age: draw(c.seed, 0, id, CH_AGE) % c.life, generation: 0,
        mode: ROAM, timer: 1 + (draw(c.seed, 0, id, CH_TIMER) % c.roam),
        program: [], taste: new Array<number>(SCRAPS * CELLS).fill(0), targets: [], scores: [], at: 0, pick: -1, memory: [],
      });
    }
  }

  /** Work out what an animal shows from what it carries. Call again after changing a program or taste by hand. */
  express(a: Animal): void {
    const c = this.cfg;
    // A chooser carries a crest program and does not grow it.
    a.rows = a.sex === SUITOR ? grow(a.program, c.flesh, c.core) : this.plain;
    a.crest = crestOf(a.rows, this.plain);
    a.lifespan = Math.max(1, c.life - c.toll * a.crest);
    a.liking = a.sex === CHOOSER ? liking(a.taste) : null;
    let k = 0x811c9dc5;
    for (let y = 0; y < FRAME; y++) k = Math.imul(k ^ a.rows[y], 0x01000193) ^ (k >>> 13);
    a.lookKey = k | 0;
  }

  private add(s: Saved): Animal {
    const a = s as Animal;
    this.express(a);
    this.animals.push(a);
    this.byId.set(a.id, a);
    return a;
  }

  get(id: number): Animal | undefined { return this.byId.get(id); }

  stepOnce(): void {
    const t = ++this.step;
    // Age and death. A death returns the animal's flesh to the store.
    let alive = 0;
    for (const a of this.animals) {
      if (++a.age >= a.lifespan) { this.store += this.cfg.flesh; this.deaths++; this.byId.delete(a.id); }
      else this.animals[alive++] = a;
    }
    this.animals.length = alive;
    // Each animal acts, oldest first. A child born this step first acts on the next.
    for (let i = 0; i < alive; i++) this.act(this.animals[i], t);
  }

  private act(a: Animal, t: number): void {
    const c = this.cfg;
    if (a.mode === ROAM) {
      a.x = (a.x + DX[a.heading] + c.size) % c.size;
      a.y = (a.y + DY[a.heading] + c.size) % c.size;
      if (--a.timer > 0) {
        // A wanderer veers by an eighth of a turn, or not, every eight steps.
        if ((a.timer & 7) === 0) a.heading = (a.heading + 7 + (draw(c.seed, t, a.id, CH_TURN) % 3)) & 7;
        return;
      }
      if (a.sex === CHOOSER) this.seek(a, t);
      else if (this.crowded(a)) a.timer = 8;
      else a.mode = STAND;
    } else if (a.mode === WALK || a.mode === RETURN) {
      const s = this.byId.get(a.mode === WALK ? a.targets[a.at] : a.pick);
      if (!s) { if (a.mode === WALK) this.next(a, t); else this.rest(a, t); return; } // it died on the way
      const dx = this.gap(s.x - a.x), dy = this.gap(s.y - a.y);
      if (dx * dx + dy * dy <= c.reach * c.reach) {
        if (a.mode === WALK) { a.mode = LOOK; a.timer = c.look; } else this.pair(a, s, t);
        return;
      }
      a.x = (a.x + Math.sign(dx) + c.size) % c.size;
      a.y = (a.y + Math.sign(dy) + c.size) % c.size;
    } else if (a.mode === LOOK) {
      if (--a.timer > 0) return;
      const s = this.byId.get(a.targets[a.at]);
      if (s) {
        let v = score(a.liking!, s.rows);
        if (c.habituation > 0) {
          for (const k of a.memory) if (k === s.lookKey) v -= c.habituation;
          a.memory.push(s.lookKey);
          if (a.memory.length > c.memory) a.memory.shift();
        }
        a.scores[a.at] = v;
      }
      this.next(a, t);
    }
  }

  /** The shorter way round the torus. */
  private gap(d: number): number {
    const n = this.cfg.size;
    d = ((d % n) + n) % n;
    return d > n >> 1 ? d - n : d;
  }

  /** Is a standing suitor nearer than `space`? */
  private crowded(a: Animal): boolean {
    const far = this.cfg.space * this.cfg.space;
    for (const s of this.animals) {
      if (s.sex !== SUITOR || s.mode !== STAND) continue;
      const dx = this.gap(s.x - a.x), dy = this.gap(s.y - a.y);
      if (dx * dx + dy * dy < far) return true;
    }
    return false;
  }

  /** How long a wander lasts. */
  private wander(id: number, t: number): number {
    return (this.cfg.roam >> 1) + (draw(this.cfg.seed, t, id, CH_TIMER) % this.cfg.roam);
  }

  /** A chooser lists the nearest standing suitors and sets off for the first. */
  private seek(a: Animal, t: number): void {
    const c = this.cfg;
    const near: { d: number; id: number; tie: number }[] = [];
    for (const s of this.animals) {
      if (s.sex !== SUITOR || s.mode !== STAND) continue;
      const dx = this.gap(s.x - a.x), dy = this.gap(s.y - a.y);
      near.push({ d: dx * dx + dy * dy, id: s.id, tie: 0 });
    }
    if (!near.length) { this.rest(a, t); return; }
    // Equally near suitors are ordered by a draw, not by age. The draw is only made when there is a tie.
    near.sort((p, q) => p.d - q.d || p.id - q.id);
    for (let i = 1; i < near.length; i++) if (near[i].d === near[i - 1].d) {
      near[i].tie ||= draw(c.seed, t, near[i].id ^ Math.imul(a.id + 1, 0x9e3779b1), CH_NEAR) + 1;
      near[i - 1].tie ||= draw(c.seed, t, near[i - 1].id ^ Math.imul(a.id + 1, 0x9e3779b1), CH_NEAR) + 1;
    }
    near.sort((p, q) => p.d - q.d || p.tie - q.tie || p.id - q.id);
    a.targets = near.slice(0, c.visits).map((n) => n.id);
    a.scores = a.targets.map(() => NONE);
    a.at = 0;
    a.pick = -1;
    a.mode = WALK;
  }

  /** On to the next suitor, or, after the last, the pick. */
  private next(a: Animal, t: number): void {
    if (++a.at < a.targets.length) { a.mode = WALK; return; }
    const seen: number[] = [];
    for (let j = 0; j < a.targets.length; j++) if (a.scores[j] !== NONE && this.byId.has(a.targets[j])) seen.push(j);
    if (!seen.length) { this.rest(a, t); return; }
    let pool = seen;
    if (!this.cfg.randomMate) {
      let top = NONE;
      for (const j of seen) if (a.scores[j] > top) top = a.scores[j];
      pool = seen.filter((j) => a.scores[j] === top);
    }
    // The same draw settles a tie and makes the control's choice.
    const j = pool[draw(this.cfg.seed, t, a.id, CH_PICK) % pool.length];
    this.picks++;
    this.onPick?.(a, seen, j);
    a.pick = a.targets[j];
    a.mode = RETURN;
  }

  private pair(mother: Animal, father: Animal, t: number): void {
    const c = this.cfg;
    this.pairings++;
    if (this.store >= c.flesh) {
      this.store -= c.flesh;
      const child = this.add(this.conceive(mother, father, t));
      this.births++;
      this.onBirth?.(child, mother, father);
    } else this.barren++;
    this.rest(mother, t);
  }

  private conceive(mother: Animal, father: Animal, t: number): Saved {
    const c = this.cfg;
    const id = this.nextId++;
    const d = (channel: number) => draw(c.seed, t, id, channel);
    // Each is cut once and joined: the start of one parent's and the rest of the other's.
    const [p, q] = d(CH_CREST_WHO) & 1 ? [mother, father] : [father, mother];
    const cut = d(CH_CREST_CUT) % (Math.max(p.program.length, q.program.length) + 1);
    let program = p.program.slice(0, cut).concat(q.program.slice(cut)).slice(0, MAX_PROGRAM);
    if (d(CH_CREST_ERR) % 65536 < c.crestErr) program = crestError(program, d(CH_CREST_ERR + 1), d(CH_CREST_ERR + 2), d(CH_CREST_ERR + 3));
    // A taste is cut between scraps, so every scrap stays whole.
    const [u, v] = d(CH_TASTE_WHO) & 1 ? [mother, father] : [father, mother];
    const tcut = (d(CH_TASTE_CUT) % (SCRAPS + 1)) * CELLS;
    let taste = u.taste.slice(0, tcut).concat(v.taste.slice(tcut));
    if (d(CH_TASTE_ERR) % 65536 < c.tasteErr) taste = tasteError(taste, d(CH_TASTE_ERR + 1), d(CH_TASTE_ERR + 2), d(CH_TASTE_ERR + 3));
    return {
      id, sex: d(CH_SEX) & 1, x: mother.x, y: mother.y, heading: d(CH_HEADING) & 7, age: 0,
      generation: Math.max(mother.generation, father.generation) + 1, mode: ROAM, timer: this.wander(id, t),
      program, taste, targets: [], scores: [], at: 0, pick: -1, memory: [],
    };
  }

  /** A chooser walks off in a fresh direction before it courts again. */
  private rest(a: Animal, t: number): void {
    a.mode = ROAM;
    a.timer = this.wander(a.id, t);
    a.heading = draw(this.cfg.seed, t, a.id, CH_HEADING) & 7;
    a.targets = [];
    a.scores = [];
    a.at = 0;
    a.pick = -1;
  }

  /**
   * Flesh is counted from the outlines as drawn, while births and deaths move `flesh` units by the settings. The two
   * agree only if every animal is drawn with exactly its flesh. `residual` is flesh made or lost in all, and `misdrawn`
   * is how many animals are not drawn with exactly their flesh, so that one too many cannot hide one too few. Both are 0.
   */
  census(): { animals: number; choosers: number; suitors: number; flesh: number; store: number; total: number; residual: number; misdrawn: number } {
    let flesh = 0, suitors = 0, misdrawn = 0;
    for (const a of this.animals) {
      const n = pixels(a.rows);
      flesh += n; suitors += a.sex;
      if (n !== this.cfg.flesh) misdrawn++;
    }
    return { animals: this.animals.length, choosers: this.animals.length - suitors, suitors, flesh, store: this.store, total: this.total, residual: flesh + this.store - this.total, misdrawn };
  }

  snapshot(): Snapshot {
    return {
      cfg: { ...this.cfg }, step: this.step, nextId: this.nextId, store: this.store,
      births: this.births, deaths: this.deaths, pairings: this.pairings, barren: this.barren,
      picks: this.picks,
      animals: this.animals.map((a) => ({
        id: a.id, sex: a.sex, x: a.x, y: a.y, heading: a.heading, age: a.age, generation: a.generation, mode: a.mode, timer: a.timer,
        program: a.program.slice(), taste: a.taste.slice(), targets: a.targets.slice(), scores: a.scores.slice(), at: a.at, pick: a.pick, memory: a.memory.slice(),
      })),
    };
  }

  static restore(s: Snapshot): SuitorWorld {
    const w = new SuitorWorld(s.cfg, false);
    w.step = s.step; w.nextId = s.nextId; w.store = s.store;
    w.births = s.births; w.deaths = s.deaths; w.pairings = s.pairings; w.barren = s.barren;
    w.picks = s.picks;
    for (const a of s.animals) w.add({ ...a, program: a.program.slice(), taste: a.taste.slice(), targets: a.targets.slice(), scores: a.scores.slice(), memory: a.memory.slice() });
    return w;
  }

  /** Sixteen hex digits over the whole saved state, settings included. */
  digest(): string {
    let h1 = 0x811c9dc5, h2 = 0x9747b28c;
    const put = (v: number) => {
      h1 = Math.imul(h1 ^ v, 0x01000193); h1 ^= h1 >>> 15;
      h2 = Math.imul(h2 ^ v, 0x5bd1e995); h2 ^= h2 >>> 13;
    };
    const list = (a: number[]) => { put(a.length); for (const v of a) put(v); };
    const s = this.snapshot(), c = s.cfg;
    list([c.seed, c.size, c.animals, c.flesh, c.core, c.life, c.toll, c.roam, c.space, c.look, c.reach, c.visits, c.crestErr, c.tasteErr, c.randomMate ? 1 : 0, c.habituation, c.memory]);
    list([s.step, s.nextId, s.store, s.births, s.deaths, s.pairings, s.barren, s.picks]);
    put(s.animals.length);
    for (const a of s.animals) {
      list([a.id, a.sex, a.x, a.y, a.heading, a.age, a.generation, a.mode, a.timer, a.at, a.pick]);
      list(a.program); list(a.taste); list(a.targets); list(a.scores); list(a.memory);
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }
}
