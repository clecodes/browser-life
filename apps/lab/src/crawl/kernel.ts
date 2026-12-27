/**
 * Crawl: soft bodies on a seabed that start out unable to move.
 *
 * Seen from the side. A body is a few points joined by springs. A spring can squeeze (shorten), and what squeezes it is
 * the body's wiring: inherited wires that carry "always on", "this point touches the ground" or "that spring is
 * squeezed" to a spring. The founder has no wires, so it lies still. There is no clock, no gait, no named part, and
 * nothing in here knows how far a body has gone.
 *
 * Travel can only come from the ground. Springs push their two ends equally and oppositely, and water drag is the same
 * on every point, so without contact the centre of a body cannot be moved by its own springs.
 *
 * Matter is counted in whole units: on the ground, in a body's points, in its store, in the reservoir. The four always
 * add up to the starting total. Positions and speeds are ordinary floating-point numbers, using only + - * / and sqrt,
 * so one seed is one history on any machine.
 */

export interface CrawlConfig {
  seed: number;
  /** Length of the seabed, in units of a founder spring; it wraps round. Ground food lies in four bins a unit. */
  width: number;
  /** All the matter there is. */
  matter: number;
  founders: number;
  /** Units the reservoir drops each step, per unit it holds. */
  rain: number;
  /** Steps a unit of food lies on the ground, on average, before it rots back into the reservoir. */
  rot: number;
  /** Units a point is made of, and steps a point lives on one unit. */
  pointCost: number;
  upkeep: number;
  /** Units charged for one unit of squeezing work, and for holding one spring fully squeezed for one step. */
  workCost: number;
  holdCost: number;
  /** Chance per step that a body dies of nothing in particular. */
  hazard: number;
  /** Chance that a newborn's genome gets a copy error; a second and third follow with the same chance. */
  mut: number;
  gravity: number;
  friction: number;
  drag: number;
  stiff: number;
  damp: number;
  /** The most a spring can shorten, as a share of its length. */
  squeeze: number;
  maxPoints: number;
}

export const defaultCrawlConfig = (): CrawlConfig => ({
  seed: 1, width: 400, matter: 40_000, founders: 80, rain: 0.001, rot: 10_000, pointCost: 20, upkeep: 2000, workCost: 2, holdCost: 0.0005,
  hazard: 0.00002, mut: 0.4, gravity: 0.001, friction: 0.8, drag: 0.01, stiff: 0.1, damp: 0.1, squeeze: 0.6, maxPoints: 16,
});

/** What a wire carries: always on, a point's touch of the ground, or how far another spring is squeezed. */
export const ON = 0;
export const TOUCH = 1;
export const SPRING = 2;

export interface Wire { kind: number; from: number; to: number; w: number }
export interface Genome {
  /** Resting place of each point. */
  points: [number, number][];
  /** The two points a spring joins, and how many steps it takes to follow its wires. */
  springs: [number, number, number][];
  wires: Wire[];
}

const H = Math.sqrt(3) / 2;
/** Three points on the ground and two above, joined by seven springs, no wires. */
export const founderGenome = (): Genome => ({
  points: [[-1, 0], [0, 0], [1, 0], [-0.5, H], [0.5, H]],
  springs: [[0, 1, 15], [1, 2, 15], [3, 4, 15], [0, 3, 15], [1, 3, 15], [1, 4, 15], [2, 4, 15]],
  wires: [],
});

export const cloneGenome = (g: Genome): Genome => ({ points: g.points.map((p) => [p[0], p[1]]), springs: g.springs.map((s) => [s[0], s[1], s[2]]), wires: g.wires.map((w) => ({ ...w })) });

export type Rng = () => number;
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dropPoint(g: Genome, p: number): void {
  const at = new Map<number, number>();
  const springs: Genome['springs'] = [];
  g.springs.forEach((s, i) => {
    if (s[0] === p || s[1] === p) return;
    at.set(i, springs.length);
    springs.push([s[0] - (s[0] > p ? 1 : 0), s[1] - (s[1] > p ? 1 : 0), s[2]]);
  });
  g.wires = g.wires.filter((w) => at.has(w.to) && (w.kind !== SPRING || at.has(w.from)) && (w.kind !== TOUCH || w.from !== p))
    .map((w) => ({ kind: w.kind, from: w.kind === SPRING ? at.get(w.from)! : w.kind === TOUCH && w.from > p ? w.from - 1 : w.from, to: at.get(w.to)!, w: w.w }));
  g.points.splice(p, 1);
  g.springs = springs;
}

/**
 * More springs than this on one point and the step gets too coarse for them: they pump energy in from nowhere, and
 * friction turns that into free travel. The limit keeps (stiff + 2 damp) * 2 * MAX_SPRINGS below 4,
 * which is what springs near their resting length need. It is not a proof for springs pressed nearly flat, so experiments
 * also cut the wires of whatever travels and see that it stops (experiments/crawl/look.ts).
 */
export const MAX_SPRINGS = 6;

function whole(g: Genome): boolean {
  const seen = new Set([0]);
  for (const p of seen) for (const s of g.springs) { if (s[0] === p) seen.add(s[1]); if (s[1] === p) seen.add(s[0]); }
  return seen.size === g.points.length;
}

/** One copy error. Returns false when the drawn one was not possible here (then nothing changed). */
export function copyError(g: Genome, r: Rng, maxPoints: number): boolean {
  const pick = (n: number) => Math.floor(r() * n);
  const op = r();
  if (op < 0.3) {
    const kind = pick(3);
    g.wires.push({ kind, from: kind === ON ? 0 : pick(kind === TOUCH ? g.points.length : g.springs.length), to: pick(g.springs.length), w: 4 * r() - 2 });
  } else if (op < 0.5) {
    if (!g.wires.length) return false;
    g.wires[pick(g.wires.length)].w += 2 * r() - 1;
  } else if (op < 0.6) {
    if (!g.wires.length) return false;
    g.wires.splice(pick(g.wires.length), 1);
  } else if (op < 0.7) {
    const s = g.springs[pick(g.springs.length)];
    s[2] = Math.min(400, Math.max(5, s[2] * (0.5 + 1.5 * r())));
  } else if (op < 0.85) {
    const p = g.points[pick(g.points.length)];
    p[0] += 0.6 * r() - 0.3; p[1] += 0.6 * r() - 0.3;
  } else if (op < 0.95) {
    // A new point beside one spring, joined to both its ends.
    if (g.points.length >= maxPoints) return false;
    const [a, b] = g.springs[pick(g.springs.length)];
    if ([a, b].some((p) => g.springs.filter((s) => s[0] === p || s[1] === p).length >= MAX_SPRINGS)) return false;
    const [ax, ay] = g.points[a], [bx, by] = g.points[b];
    const side = r() < 0.5 ? H : -H;
    g.points.push([(ax + bx) / 2 - side * (by - ay), (ay + by) / 2 + side * (bx - ax)]);
    const n = g.points.length - 1;
    g.springs.push([a, n, 15], [b, n, 15]);
  } else {
    if (g.points.length <= 3) return false;
    const was = cloneGenome(g);
    dropPoint(g, pick(g.points.length));
    // Points left hanging by one spring or none go too.
    for (let again = true; again;) {
      again = false;
      for (let p = 0; p < g.points.length; p++) if (g.springs.filter((s) => s[0] === p || s[1] === p).length < 2) { dropPoint(g, p); again = true; break; }
    }
    if (g.points.length < 3 || !whole(g)) { g.points = was.points; g.springs = was.springs; g.wires = was.wires; return false; }
  }
  return true;
}

export class Body {
  readonly n: number;
  readonly m: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  readonly touch: Uint8Array;
  readonly a: Uint8Array;
  readonly b: Uint8Array;
  readonly rest: Float64Array;
  readonly tau: Float64Array;
  /** How far each spring is squeezed, 0 to 1. */
  readonly act: Float64Array;
  private readonly drive: Float64Array;
  store = 0;
  owe = 0;
  effort = 0;
  born = 0;
  readonly id: number;
  readonly mother: number;
  readonly generation: number;
  readonly x0: number;
  readonly genome: Genome;

  /** Lays the body down at rest with its middle at `at` and its lowest point on the ground. */
  constructor(genome: Genome, at: number, id = 0, mother = 0, generation = 0) {
    this.genome = genome;
    this.id = id; this.mother = mother; this.generation = generation;
    const n = this.n = genome.points.length;
    const m = this.m = genome.springs.length;
    let mid = 0, low = Infinity;
    for (const p of genome.points) { mid += p[0] / n; low = Math.min(low, p[1]); }
    this.x = Float64Array.from(genome.points, (p) => at + p[0] - mid);
    this.y = Float64Array.from(genome.points, (p) => p[1] - low);
    this.vx = new Float64Array(n); this.vy = new Float64Array(n); this.touch = new Uint8Array(n);
    this.a = Uint8Array.from(genome.springs, (s) => s[0]);
    this.b = Uint8Array.from(genome.springs, (s) => s[1]);
    this.tau = Float64Array.from(genome.springs, (s) => s[2]);
    this.rest = Float64Array.from(genome.springs, (s) => {
      const dx = genome.points[s[0]][0] - genome.points[s[1]][0], dy = genome.points[s[0]][1] - genome.points[s[1]][1];
      return Math.max(0.2, Math.sqrt(dx * dx + dy * dy));
    });
    this.act = new Float64Array(m); this.drive = new Float64Array(m);
    this.x0 = this.middle();
  }

  middle(): number {
    let s = 0;
    for (let i = 0; i < this.n; i++) s += this.x[i];
    return s / this.n;
  }

  /** One step of wiring and motion. Adds the cost of squeezing to `effort`. */
  move(c: CrawlConfig, ground = true): void {
    const { n, m, x, y, vx, vy, act, drive, touch, rest, tau, a, b } = this;
    if (this.genome.wires.length) {
      drive.fill(0);
      for (const w of this.genome.wires) drive[w.to] += w.w * (w.kind === ON ? 1 : w.kind === TOUCH ? touch[w.from] : act[w.from]);
    }
    for (let i = 0; i < n; i++) { vx[i] *= 1 - c.drag; vy[i] = vy[i] * (1 - c.drag) - (ground ? c.gravity : 0); }
    let work = 0;
    // Forces are all read from the old places and speeds, then applied, so the order of springs does not matter.
    const dvx = scratchX, dvy = scratchY;
    for (let i = 0; i < n; i++) { dvx[i] = 0; dvy[i] = 0; }
    for (let s = 0; s < m; s++) {
      const want = Math.min(1, Math.max(0, drive[s]));
      const step = (want - act[s]) / tau[s];
      act[s] += step;
      const i = a[s], j = b[s];
      const dx = x[j] - x[i], dy = y[j] - y[i];
      const len = Math.sqrt(dx * dx + dy * dy) || 1e-9;
      const ux = dx / len, uy = dy / len;
      const pull = c.stiff * (len - rest[s] * (1 - c.squeeze * act[s]));
      const f = pull + c.damp * ((vx[j] - vx[i]) * ux + (vy[j] - vy[i]) * uy);
      dvx[i] += f * ux; dvy[i] += f * uy;
      dvx[j] -= f * ux; dvy[j] -= f * uy;
      // Squeezing a stretched spring and letting out a pressed one both put energy in, and both are paid for.
      const shorter = c.squeeze * rest[s] * step;
      work += Math.max(0, (pull - c.stiff * shorter / 2) * shorter) * c.workCost;
      work += act[s] * c.holdCost;
    }
    this.effort += work;
    for (let i = 0; i < n; i++) {
      vx[i] += dvx[i]; vy[i] += dvy[i];
      touch[i] = 0;
      const y1 = y[i] + vy[i];
      if (ground && y1 <= 0) {
        // The ground stops the point, and grips it with at most `friction` times the push it took to stop it.
        const push = -y1;
        vy[i] = -y[i];
        const grip = c.friction * push;
        vx[i] = vx[i] > grip ? vx[i] - grip : vx[i] < -grip ? vx[i] + grip : 0;
        touch[i] = 1;
      }
      x[i] += vx[i]; y[i] += vy[i];
    }
  }
}
const scratchX = new Float64Array(64);
const scratchY = new Float64Array(64);

const BINS = 4;

export class CrawlWorld {
  readonly cfg: CrawlConfig;
  readonly food: Int32Array;
  readonly bins: number;
  bodies: Body[] = [];
  reservoir: number;
  step = 0;
  births = 0;
  deaths = 0;
  private nextId = 1;
  private readonly r: Rng;
  private due = 0;

  constructor(cfg: Partial<CrawlConfig> = {}, founders: Genome[] = [founderGenome()]) {
    const c = this.cfg = { ...defaultCrawlConfig(), ...cfg };
    if (c.maxPoints > 64 || c.maxPoints < 3) throw new Error('maxPoints must be 3 to 64');
    for (const k of ['width', 'matter', 'founders', 'pointCost', 'upkeep'] as const) if (!Number.isSafeInteger(c[k]) || c[k] < 1) throw new Error(`${k} must be a whole number above 0`);
    if (!(c.rot >= 1)) throw new Error('rot must be at least 1');
    for (const k of ['rain', 'workCost', 'holdCost', 'hazard', 'mut', 'gravity', 'friction', 'drag', 'stiff', 'damp', 'squeeze'] as const) if (!(c[k] >= 0 && Number.isFinite(c[k]))) throw new Error(`${k} must be a number from 0 up`);
    if (!(c.squeeze < 1 && c.drag < 1 && c.mut <= 1)) throw new Error('squeeze and drag must be below 1, mut at most 1');
    if (c.matter > 2 ** 31 - 1) throw new Error('matter must fit one bin of ground');
    if (!((c.stiff + 2 * c.damp) * 2 * MAX_SPRINGS < 4)) throw new Error('springs too stiff for the step');
    this.bins = c.width * BINS;
    this.food = new Int32Array(this.bins);
    this.reservoir = c.matter;
    this.r = rng(Math.imul(c.seed, 0x9e3779b1) ^ 0x51ed270b);
    for (let k = 0; k < c.founders; k++) {
      const g = founders[k % founders.length];
      const body = new Body(cloneGenome(g), (k + this.r()) * c.width / c.founders, this.nextId++);
      body.store = body.n * c.pointCost;
      this.reservoir -= body.store + body.n * c.pointCost;
      this.bodies.push(body);
    }
    if (this.reservoir < 0) throw new Error('not enough matter for the founders');
  }

  binOf(x: number): number {
    const w = this.cfg.width;
    return Math.min(this.bins - 1, Math.floor((x - Math.floor(x / w) * w) * BINS));
  }

  stepOnce(): void {
    const c = this.cfg, r = this.r;
    this.due += this.reservoir * c.rain;
    for (; this.due >= 1 && this.reservoir > 0; this.due--) { this.food[Math.floor(r() * this.bins)]++; this.reservoir--; }
    // One stretch of ground a step gives back its share of rotten food.
    const at = this.step % this.bins;
    const rotten = Math.min(this.food[at], Math.floor(this.food[at] * this.bins / c.rot + r()));
    this.food[at] -= rotten; this.reservoir += rotten;
    const k = this.bodies.length;
    // The order in which bodies take their turn at shared food is shuffled every step.
    const turn = this.bodies.slice();
    for (let i = k - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const b = turn[i]; turn[i] = turn[j]; turn[j] = b; }
    let gone = false;
    const young: Body[] = [];
    for (const body of turn) {
      body.move(c);
      for (let i = 0; i < body.n; i++) {
        if (!body.touch[i]) continue;
        const at = this.binOf(body.x[i]);
        if (this.food[at] > 0) { this.food[at]--; body.store++; }
      }
      body.owe += body.n;
      let bill = 0;
      while (body.owe >= c.upkeep) { body.owe -= c.upkeep; bill++; }
      if (body.effort >= 1) { const e = Math.floor(body.effort); body.effort -= e; bill += e; }
      const paid = Math.min(bill, body.store);
      body.store -= paid; this.reservoir += paid;
      if (paid < bill || r() < c.hazard) { this.die(body); gone = true; continue; }
      if (body.store >= 2 * body.n * c.pointCost) { const child = this.birth(body); if (child) young.push(child); }
    }
    if (gone) this.bodies = this.bodies.filter((b) => b.born >= 0);
    for (const b of young) this.bodies.push(b);
    this.step++;
  }

  /** What a dead body held falls to the ground where it lay. */
  private die(body: Body): void {
    for (let i = 0; i < body.n; i++) this.food[this.binOf(body.x[i])] += this.cfg.pointCost + Math.floor(body.store / body.n) + (i < body.store % body.n ? 1 : 0);
    body.store = 0;
    body.born = -1;
    this.deaths++;
  }

  /** A daughter is laid down exactly where her mother is, so being born carries a family no further than she settles (about a tenth of a unit). */
  private birth(body: Body): Body | null {
    const c = this.cfg;
    const g = cloneGenome(body.genome);
    for (let k = 0; k < 3 && this.r() < c.mut; k++) copyError(g, this.r, c.maxPoints);
    const cost = g.points.length * c.pointCost;
    const left = body.store - cost;
    if (left < 2) return null;
    const child = new Body(g, body.middle(), this.nextId++, body.id, body.generation + 1);
    child.store = Math.floor(left / 2);
    body.store = left - child.store;
    child.born = this.step;
    this.births++;
    return child;
  }

  census(): { step: number; bodies: number; points: number; ground: number; held: number; reservoir: number; residual: number } {
    let ground = 0, held = 0, points = 0;
    for (const f of this.food) ground += f;
    for (const b of this.bodies) { points += b.n; held += b.store + b.n * this.cfg.pointCost; }
    return { step: this.step, bodies: this.bodies.length, points, ground, held, reservoir: this.reservoir, residual: this.cfg.matter - ground - held - this.reservoir };
  }
}
