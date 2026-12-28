/**
 * Grapple: soft bodies in a real physics engine (Rapier), fighting over food.
 *
 * Rapier owns weight, contact, friction, elasticity and tearing. This file owns what an engine does not have: food,
 * muscles, being born, starving, and a ledger. Matter is counted in whole units here, outside the engine, and always
 * adds up; motion is the engine's floating point, so momentum is only approximately kept.
 *
 * Every push a body makes is a pair of equal and opposite pulls along the line between two points, so no body can push
 * on nothing. The work is paid for in matter, which goes back to the sky and falls again as food.
 *
 * A body is a declared thing with a declared birth. A mouth that grips holds one point of another body and prises it
 * apart from the next one, with a strength written here; the engine decides whether the tissue tears and what parts. A piece torn off without the mouth is food for anyone.
 */
import R from '../vendor/rapier/rapier.mjs';
import { type Plan, type Square, clonePlan, copyPlan, Dice, founder, grow } from './plan.ts';

export const ready = (): Promise<void> => R.init();

export interface Config {
  seed: number; width: number; gravity: number; friction: number;
  /** Everything there is, in whole units. */
  matter: number;
  founders: number;
  /** Units in one triangle of tissue; a square is two. */
  tissue: number;
  /** Units a new body starts with, on top of its tissue. */
  dowry: number;
  /** Units in a piece of food as it falls, pieces in a heap, and the most steps a heap waits. */
  crumb: number; heap: number; rainEvery: number;
  /** Steps before uneaten food has rotted back into the sky. */
  rot: number;
  /** Share of heaps that fall on a few spots, how many spots, and how many steps before a spot moves somewhere else. */
  patchy: number; spots: number; stay: number;
  /** Units a mouth takes from food in a step. */
  bite: number;
  /** Units a square costs a step, how many squares' worth the mouth costs on top, and the age at which that has doubled. */
  upkeep: number; mouth: number; age: number;
  /** Strongest pull of a muscle and of a grip, and how hard a jaw with one square behind it prises: it grows with the root of the body's squares. */
  muscle: number; grip: number; jaw: number;
  /** Units a unit of work costs, and units a held unit of pull costs a step. */
  work: number; hold: number;
  /** Pull at which tissue tears. */
  tear: number;
  /** Stiffness of tissue, in cycles a second. */
  stiff: number;
  mutate: number;
  /** Controls: no muscle or grip works; no grip works. */
  cut: boolean; noGrip: boolean;
}

export const DEFAULTS: Config = {
  seed: 1, width: 90, gravity: 9.81, friction: 1, matter: 130_000, founders: 40,
  tissue: 100, dowry: 900, crumb: 300, heap: 2, rainEvery: 5, rot: 600, patchy: 0.8, spots: 4, stay: 1500, bite: 10, upkeep: 0.08, mouth: 4, age: 4000,
  muscle: 200, grip: 150, jaw: 220, work: 0.04, hold: 0.0002, tear: 50, stiff: 6, mutate: 0.6, cut: false, noGrip: false,
};

/** Side of a square of tissue, in the engine's metres, and the mass of one of its corners. */
export const SIDE = 0.5;
const CORNER = 0.2;
const DT = 1 / 60;
/** How near a mouth must be to eat, and how near two squares must be to touch. */
const REACH = 0.62;
const TOUCH = 0.68;

export interface Crumb { body: R.RigidBody; units: number; since: number }
interface Grip { mouthAt: number; victim: Body; at: number; /** The jaw's other point. */ other: number }
/** A pull made this step, kept until the engine has moved things, so its work can be charged on what really happened. */
interface Pull { payer: Body; a: Body; p: number; b: Body; q: number; fx: number; fy: number; f: number }

type Tri = [number, number, number];

export class Body {
  id = 0; mother = 0; family = 0; generation = 0; born = 0;
  /** Mass of each corner. Only the shape test changes it, to give two layouts the same weight. */
  corner = CORNER;
  stock = 0; debt = 0; lost = 0; stole = 0; bornAt = 0;
  soft!: R.SoftBody;
  at: Float32Array = new Float32Array();
  /** Per triangle of the grown body: its three corner points now, or null once it has been torn away. */
  tris: (Tri | null)[] = [];
  /** Which grown corner each point of the soft body is (a tear copies a point). */
  label: number[] = [];
  /** Per square: middle, and whether it is on the ground or touching another body. */
  mid: Float32Array; ground: Uint8Array; touch: Uint8Array;
  /** Per square, left and right: the signal, the pull this step and the edge's length. */
  signal: Float32Array; /** How tired each muscle is: a slow memory of its own pulling, 0 to 1. It pulls less as it tires. */ tired: Float32Array; pull: Float32Array; length: Float32Array;
  gripSignal = 0;
  grip: Grip | null = null;
  readonly squares: Square[];
  /** Per square, its corners in the order back left, back right, front right, front left, as grown corners. */
  corners: number[][] = [];
  /** `squares` lays the body out some other way than its plan would, for tests of what shape does. */
  constructor(readonly plan: Plan, squares?: Square[]) {
    this.squares = squares ?? grow(plan);
    const n = this.squares.length;
    this.mid = new Float32Array(2 * n); this.ground = new Uint8Array(n); this.touch = new Uint8Array(n);
    this.signal = new Float32Array(2 * n); this.tired = new Float32Array(2 * n); this.pull = new Float32Array(2 * n); this.length = new Float32Array(2 * n).fill(SIDE);
  }
  middle(): number { let x = 0; const n = this.at.length / 2; for (let i = 0; i < n; i++) x += this.at[2 * i]; return x / n; }
  whole(square: number): boolean { return !!this.tris[2 * square] && !!this.tris[2 * square + 1]; }
  any(square: number): boolean { return !!this.tris[2 * square] || !!this.tris[2 * square + 1]; }
  triangles(): number { let n = 0; for (const t of this.tris) if (t) n++; return n; }
  /** The soft body's point at a grown corner, seen from one square: after a tear neighbours can hold different copies. */
  point(square: number, corner: number): number {
    const want = this.corners[square][corner];
    for (let k = 0; k < 2; k++) { const t = this.tris[2 * square + k]; if (t) for (const p of t) if (this.label[p] === want) return p; }
    return -1;
  }
  /** Both ends of a square's side, from one triangle that still has the whole side; null once it is torn away. */
  side(square: number, from: number, to: number): [number, number] | null {
    const u = this.corners[square][from], v = this.corners[square][to];
    for (let k = 0; k < 2; k++) {
      const t = this.tris[2 * square + k]; if (!t) continue;
      const p = t.find((i) => this.label[i] === u), q = t.find((i) => this.label[i] === v);
      if (p !== undefined && q !== undefined) return [p, q];
    }
    return null;
  }
  /** Where the mouth is, from where the body is now. */
  findMouth(): void {
    let x = 0, y = 0, n = 0;
    for (let k = 0; k < 2; k++) { const t = this.tris[k]; if (t) for (const p of t) { x += this.at[2 * p]; y += this.at[2 * p + 1]; n++; } }
    if (n) { this.mid[0] = x / n; this.mid[1] = y / n; }
  }
}

/** The points, triangles, edges and outside of a grown body, as Rapier wants them. */
function mesh(squares: readonly Square[]) {
  const id = new Map<string, number>(); const pos: number[] = [], cells: number[] = [], corners: number[][] = [];
  const edges = new Set<string>(); const rim = new Map<string, [number, number]>();
  const p = (x: number, y: number) => { const k = `${x},${y}`; let i = id.get(k); if (i === undefined) { i = id.size; id.set(k, i); pos.push(x * SIDE, y * SIDE); } return i; };
  const tri = (a: number, b: number, c: number) => {
    cells.push(a, b, c);
    for (const [u, v] of [[a, b], [b, c], [c, a]] as [number, number][]) {
      edges.add(u < v ? `${u},${v}` : `${v},${u}`);
      if (!rim.delete(`${v},${u}`)) rim.set(`${u},${v}`, [u, v]);
    }
  };
  for (const { x, y, heading } of squares) {
    const c = [p(x, y), p(x + 1, y), p(x + 1, y + 1), p(x, y + 1)];
    if ((x + y) & 1) { tri(c[0], c[1], c[2]); tri(c[0], c[2], c[3]); } else { tri(c[0], c[1], c[3]); tri(c[1], c[2], c[3]); }
    // Heading right, the left side is the top: back left is corner 3. Turning the heading turns the corners with it.
    corners.push([3, 0, 1, 2].map((k) => c[(k + heading) % 4]));
  }
  return { pos, cells, edges: [...edges].flatMap((e) => e.split(',').map(Number)), rim: [...rim.values()].flat(), corners };
}

const triKey = (a: number, b: number, c: number) => [a, b, c].sort((p, q) => p - q).join(',');

export class GrappleWorld {
  readonly cfg: Config;
  readonly engine: R.World;
  /** Chance in copying, and, separately, in the weather and who eats first: changing one leaves the other alone. */
  readonly dice: Dice; readonly weather: Dice;
  /** Where most food is falling now. */
  spots: number[] = [];
  bodies: Body[] = [];
  crumbs: Crumb[] = [];
  step = 0; sky: number; births = 0; deaths = 0; tears = 0; torn = 0; blown = 0;
  private nextId = 1; private lastRain = 0;
  private readonly queue = new R.EventQueue(true);
  private readonly bySoft = new Map<number, Body>();
  private pulls: Pull[] = [];

  constructor(cfg: Partial<Config> = {}, plans?: Plan[]) {
    this.cfg = { ...DEFAULTS, ...cfg };
    const c = this.cfg;
    for (const k of ['matter', 'tissue', 'dowry', 'crumb', 'heap', 'bite', 'rainEvery', 'founders', 'spots'] as const) if (!Number.isSafeInteger(c[k]) || c[k] < 0) throw new Error(`${k} must be a whole number`);
    for (const [k, v] of Object.entries(c)) {
      if (!Object.hasOwn(DEFAULTS, k)) throw new Error(`${k} is not a setting`);
      if (typeof v !== typeof DEFAULTS[k as keyof Config]) throw new Error(`${k} is not the right kind of value`);
      if (typeof v === 'number' && !(Number.isFinite(v) && (v >= 0 || k === 'seed'))) throw new Error(`${k} must be zero or more`);
    }
    for (const k of ['width', 'age', 'stay'] as const) if (c[k] < 1) throw new Error(`${k} must be at least 1`);
    this.dice = new Dice(c.seed); this.weather = new Dice(c.seed ^ 0x5bd1e995);
    this.sky = c.matter;
    this.engine = new R.World({ x: 0, y: -c.gravity });
    this.engine.timestep = DT;
    const wall = (x: number, y: number, hx: number, hy: number) => this.engine.createCollider(R.ColliderDesc.cuboid(hx, hy).setTranslation(x, y).setFriction(c.friction).setFrictionCombineRule(R.CoefficientCombineRule.Min));
    wall(c.width / 2, -2, c.width / 2 + 5, 2);
    wall(-1, 40, 1, 45); wall(c.width + 1, 40, 1, 45);
    this.spots = Array.from({ length: c.spots }, () => this.weather.next() * c.width);
    const n = plans?.length ?? c.founders;
    for (let i = 0; i < n; i++) this.lay(new Body(plans ? clonePlan(plans[i]) : founder()), ((i + 0.5) / n) * c.width, c.dowry, false);
  }

  free(): void { this.queue.free(); this.engine.free(); }

  /** Put a new body down at x, above whatever is already there. False if the sky or the mother cannot pay. */
  lay(b: Body, x: number, stock: number, flip: boolean, mother?: Body): boolean {
    const c = this.cfg, m = mesh(b.squares);
    const cost = 2 * b.squares.length * c.tissue + stock;
    if (mother ? mother.stock < cost : this.sky < cost) return false;
    if (flip) {
      // Facing the other way: mirror the points, and turn every triangle and outside edge round so it still faces out.
      for (let i = 0; i < m.pos.length; i += 2) m.pos[i] = -m.pos[i];
      for (let i = 0; i < m.cells.length; i += 3) [m.cells[i + 1], m.cells[i + 2]] = [m.cells[i + 2], m.cells[i + 1]];
      for (let i = 0; i < m.rim.length; i += 2) [m.rim[i], m.rim[i + 1]] = [m.rim[i + 1], m.rim[i]];
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity;
    for (let i = 0; i < m.pos.length; i += 2) { x0 = Math.min(x0, m.pos[i]); x1 = Math.max(x1, m.pos[i]); y0 = Math.min(y0, m.pos[i + 1]); }
    const half = (x1 - x0) / 2;
    const cx = Math.max(half + 0.3, Math.min(c.width - half - 0.3, x));
    let top = 0;
    for (const o of this.bodies) for (let i = 0; i < o.at.length; i += 2) if (Math.abs(o.at[i] - cx) < half + SIDE) top = Math.max(top, o.at[i + 1]);
    for (const f of this.crumbs) { const t = f.body.translation(); if (Math.abs(t.x - cx) < half + SIDE) top = Math.max(top, t.y + 0.3); }
    const dx = cx - (x0 + x1) / 2, dy = top + 0.25 - y0;
    for (let i = 0; i < m.pos.length; i += 2) { m.pos[i] += dx; m.pos[i + 1] += dy; }

    const mat = R.SoftBodyMaterial.uniform(c.stiff, 0.6);
    mat.tearForce = c.tear; mat.minPiece = 1; mat.tearSmoothing = 0.05;
    const skin = R.ColliderDesc.ball(0.1).setFriction(1).setFrictionCombineRule(R.CoefficientCombineRule.Min);
    b.soft = this.engine.createSoftBody(new R.SoftBodyDesc(m.pos).setEdges(m.edges).setCells(m.cells).setSurface(m.rim)
      .setParticleMass(b.corner).setMaterial(mat).setLinearDamping(0.2).setSurfaceCollider(skin));
    b.corners = m.corners; // A flipped body is a true mirror image: its muscles are mirrored with it.
    b.label = Array.from({ length: m.pos.length / 2 }, (_, i) => i);
    b.tris = Array.from({ length: m.cells.length / 3 }, (_, i) => [m.cells[3 * i], m.cells[3 * i + 1], m.cells[3 * i + 2]]);
    b.at = Float32Array.from(m.pos);
    b.stock = stock;
    b.id = this.nextId++; b.born = this.step; b.bornAt = cx;
    b.mother = mother?.id ?? 0; b.family = mother?.family ?? b.id; b.generation = mother ? mother.generation + 1 : 0;
    if (mother) {
      mother.stock -= cost;
      // Being put down on top of others is a lift, and lifting is work.
      mother.debt += c.work * c.gravity * b.corner * (m.pos.length / 2) * top;
    } else this.sky -= cost;
    this.bodies.push(b); this.bySoft.set(b.soft.handle, b);
    this.births++;
    return true;
  }

  drop(x: number, y: number, units: number, vx = 0, vy = 0): void {
    if (units <= 0) return;
    const size = 0.09 + 0.09 * Math.sqrt(units / 150);
    const body = this.engine.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(Math.max(size, Math.min(this.cfg.width - size, x)), Math.max(size, y)).setLinvel(vx, vy).setAngularDamping(4).setLinearDamping(0.3));
    this.engine.createCollider(R.ColliderDesc.ball(size).setDensity(0.6).setFriction(1).setFrictionCombineRule(R.CoefficientCombineRule.Min), body);
    this.crumbs.push({ body, units, since: this.step });
  }

  private rain(): void {
    const c = this.cfg, want = c.crumb * c.heap;
    // The spots take turns, so they never all move at once.
    if (c.spots && this.step % Math.round(c.stay / c.spots) === 0) this.spots[(this.step / Math.round(c.stay / c.spots)) % c.spots] = this.weather.next() * c.width;
    if (this.step - this.lastRain < c.rainEvery || this.sky < want) return;
    this.lastRain = this.step;
    const x = this.weather.next() < c.patchy ? this.spots[this.weather.int(c.spots)] + (this.weather.next() - 0.5) * 6 : this.weather.next() * c.width;
    for (let i = 0; i < c.heap; i++) this.drop(x + (this.weather.next() - 0.5) * 0.8, 5 + i * 0.5, c.crumb);
    this.sky -= want;
  }

  /** Middles, ground and touches, from where everything is now. */
  private feel(): void {
    const cells = new Map<number, [Body, number][]>();
    for (const b of this.bodies) {
      for (let s = 0; s < b.squares.length; s++) {
        b.ground[s] = 0; b.touch[s] = 0;
        if (!b.any(s)) continue;
        let x = 0, y = 0, n = 0, low = Infinity;
        for (let k = 0; k < 2; k++) { const t = b.tris[2 * s + k]; if (t) for (const p of t) { x += b.at[2 * p]; y += b.at[2 * p + 1]; low = Math.min(low, b.at[2 * p + 1]); n++; } }
        b.mid[2 * s] = x / n; b.mid[2 * s + 1] = y / n;
        if (low < 0.14) b.ground[s] = 1;
        const key = Math.floor(x / n) * 4096 + Math.floor(y / n);
        const list = cells.get(key); if (list) list.push([b, s]); else cells.set(key, [[b, s]]);
      }
    }
    for (const b of this.bodies) for (let s = 0; s < b.squares.length; s++) {
      if (!b.any(s)) continue;
      const x = b.mid[2 * s], y = b.mid[2 * s + 1], gx = Math.floor(x), gy = Math.floor(y);
      look: for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [o, t] of cells.get((gx + i) * 4096 + gy + j) ?? []) {
        if (o === b) continue;
        const dx = o.mid[2 * t] - x, dy = o.mid[2 * t + 1] - y;
        if (dx * dx + dy * dy < TOUCH * TOUCH) { b.touch[s] = 1; break look; }
      }
    }
  }

  /** A pull of `f` (a push if negative) between two points. Equal and opposite, along the line that joins them. */
  private pair(payer: Body, a: Body, p: number, b: Body, q: number, f: number): void {
    const dx = b.at[2 * q] - a.at[2 * p], dy = b.at[2 * q + 1] - a.at[2 * p + 1];
    const d = Math.hypot(dx, dy);
    if (d < 1e-4 || !f) return;
    const fx = (f * dx) / d, fy = (f * dy) / d;
    a.soft.addParticleForce(p, { x: fx, y: fy }, true);
    b.soft.addParticleForce(q, { x: -fx, y: -fy }, true);
    this.pulls.push({ payer, a, p, b, q, fx, fy, f: Math.abs(f) });
  }

  /** Charge every pull for the work it did: force times how far its two points really moved, wherever a tear put them. */
  private bill(moved: Map<number, { h: number; i: number }[]>): void {
    const c = this.cfg, now = new Map<number, Float32Array>();
    const where = (b: Body, p: number): [number, number] => {
      const m = moved.get(b.soft.handle)?.[p] ?? { h: b.soft.handle, i: p };
      let at = now.get(m.h); if (!at) now.set(m.h, at = this.engine.softBodies.get(m.h)!.particlePositions());
      return [at[2 * m.i], at[2 * m.i + 1]];
    };
    for (const { payer, a, p, b, q, fx, fy, f } of this.pulls) {
      const [ax, ay] = where(a, p), [bx, by] = where(b, q);
      const work = fx * (ax - a.at[2 * p]) + fy * (ay - a.at[2 * p + 1]) - fx * (bx - b.at[2 * q]) - fy * (by - b.at[2 * q + 1]);
      if (Number.isFinite(work)) payer.debt += c.work * Math.abs(work) + c.hold * f;
    }
    this.pulls = [];
  }

  /** What one square senses, about -1 to 1. */
  hear(b: Body, s: number, from: number, before: Float32Array = b.signal): number {
    const p = b.squares[s].parent, up = p >= 0 && b.any(p);
    switch (from) {
      case 0: return 1;
      case 1: return b.ground[s];
      case 2: return b.touch[s];
      case 3: return Math.max(-1, Math.min(1, (b.length[2 * s] / SIDE - 1) * 4));
      case 4: return Math.max(-1, Math.min(1, (b.length[2 * s + 1] / SIDE - 1) * 4));
      case 5: return up ? before[2 * p] : 0;
      case 6: return up ? before[2 * p + 1] : 0;
      case 7: return up && (b.ground[p] || b.touch[p]) ? 1 : 0;
      case 8: return b.tired[2 * s];
      default: return b.tired[2 * s + 1];
    }
  }

  private act(b: Body): void {
    const c = this.cfg, n = b.squares.length;
    const before = b.signal.slice();
    const hear = (s: number, from: number): number => this.hear(b, s, from, before);
    for (let s = 0; s < n; s++) {
      if (!b.any(s)) continue;
      const sum = [0, 0, 0];
      for (const w of b.plan.kinds[b.squares[s].kind].wires) sum[w.to] += w.w * hear(s, w.from);
      for (let side = 0; side < 2; side++) {
        const i = 2 * s + side;
        const ends = b.side(s, side === 0 ? 0 : 1, side === 0 ? 3 : 2);
        const len = ends ? Math.hypot(b.at[2 * ends[1]] - b.at[2 * ends[0]], b.at[2 * ends[1] + 1] - b.at[2 * ends[0] + 1]) : SIDE;
        b.length[i] = len;
        b.signal[i] += (sum[side] / (1 + Math.abs(sum[side])) - b.signal[i]) * 0.1;
        b.tired[i] += (Math.abs(b.signal[i]) - b.tired[i]) * 0.02;
        // A muscle gives out as its edge gets short (pulling) or long (pushing), so it cannot fold tissue inside out.
        const room = b.signal[i] > 0 ? (len / SIDE - 0.5) * 2 : (1.6 - len / SIDE) * 1.6;
        const f = ends && !c.cut ? c.muscle * (1 - 0.7 * b.tired[i]) * b.signal[i] * Math.max(0, Math.min(1, room)) : 0;
        b.pull[i] = f;
        if (ends) this.pair(b, b, ends[0], b, ends[1], f);
      }
      if (s === 0) b.gripSignal += (sum[2] - b.gripSignal) * 0.1;
    }
    this.hold(b);
  }

  /** The mouth takes hold of the nearest point of another body it touches, and pulls it in. */
  private hold(b: Body): void {
    const c = this.cfg;
    if (b.grip && (b.gripSignal < 0.5 || this.gap(b, b.grip) > 0.8 || c.cut || c.noGrip)) b.grip = null;
    if (!b.grip && b.gripSignal > 0.5 && b.touch[0] && !c.cut && !c.noGrip) {
      let near = REACH, found: [Body, number] | null = null;
      const x = b.mid[0], y = b.mid[1];
      for (const o of this.bodies) if (o !== b && Math.abs(o.middle() - x) < 10) for (let i = 0; i < o.at.length; i += 2) {
        const d = Math.hypot(o.at[i] - x, o.at[i + 1] - y);
        if (d < near) { near = d; found = [o, i / 2]; }
      }
      if (found) {
        const [victim, at] = found;
        let mouthAt = -1, best = Infinity;
        for (let k = 0; k < 4; k++) { const p = b.point(0, k); if (p < 0) continue; const d = Math.hypot(b.at[2 * p] - victim.at[2 * at], b.at[2 * p + 1] - victim.at[2 * at + 1]); if (d < best) { best = d; mouthAt = p; } }
        // The jaw's other point is the nearest one that shares a triangle with the first.
        let other = -1, close = Infinity;
        for (const t of victim.tris) if (t && t.includes(at)) for (const p of t) {
          const d = Math.hypot(victim.at[2 * p] - x, victim.at[2 * p + 1] - y);
          if (p !== at && d < close) { close = d; other = p; }
        }
        if (mouthAt >= 0 && other >= 0) b.grip = { mouthAt, victim, at, other };
      }
    }
    const h = b.grip;
    // Never pulls the two points through each other: the grip slackens to nothing as they meet.
    if (h) {
      this.pair(b, b, h.mouthAt, h.victim, h.at, c.grip * Math.min(1, Math.max(0, this.gap(b, h) - 0.1) * 4));
      this.pair(b, h.victim, h.at, h.victim, h.other, -c.jaw * Math.sqrt(b.triangles() / 2) * Math.max(0, Math.min(1, (2 - this.span(h) / SIDE) * 2)));
    }
  }
  private span(g: Grip): number { const a = g.victim.at; return Math.hypot(a[2 * g.at] - a[2 * g.other], a[2 * g.at + 1] - a[2 * g.other + 1]); }
  private gap(b: Body, g: Grip): number { return Math.hypot(b.at[2 * g.mouthAt] - g.victim.at[2 * g.at], b.at[2 * g.mouthAt + 1] - g.victim.at[2 * g.at + 1]); }

  /** After the engine tears something, find which squares each body still has. The rest becomes food where it lies. */
  private mend(): void {
    const labels = new Map<number, number[]>(); const owner = new Map<number, Body>();
    /** For each torn body, by its handle before the step: where each of its points went. */
    const moved = new Map<number, { h: number; i: number }[]>();
    this.queue.drainSoftBodyTearEvents((e) => {
      this.tears++;
      const h = e.softBody(); const b = owner.get(h) ?? this.bySoft.get(h);
      if (!b) return;
      const old = (labels.get(h) ?? b.label).slice();
      const split = e.splitParticles();
      // Documented as (original, copy) but 0.21.0 gives (copy, original): the copy is the point not known yet.
      for (let i = 0; i < split.length; i += 2) {
        const [p, q] = [split[i], split[i + 1]];
        if (old[p] === undefined) old[p] = old[q]; else old[q] ??= old[p];
      }
      const from = b.soft.handle;
      if (!moved.has(from)) moved.set(from, b.label.map((_, i) => ({ h: from, i })));
      for (const m of moved.get(from)!) if (m.h === h) { const to = e.particleDestination(m.i); if (to) { m.h = to.softBody; m.i = to.particle; } }
      labels.set(h, []); owner.set(h, b);
      for (let p = 0; p < old.length; p++) {
        const to = e.particleDestination(p);
        if (!to) continue;
        owner.set(to.softBody, b);
        let list = labels.get(to.softBody); if (!list) labels.set(to.softBody, list = []);
        list[to.particle] = old[p];
      }
    });
    if (owner.size) this.engine.mapNewSoftBodies();
    this.bill(moved);
    if (!owner.size) return;
    // Who was holding whom when it tore, noted before any of the wounds is dealt with.
    const holders = new Map([...owner.values()].map((v) => [v, this.bodies.filter((o) => o.grip?.victim === v)]));
    const parts = new Map<Body, number[]>();
    for (const [h, b] of owner) { const l = parts.get(b); if (l) l.push(h); else parts.set(b, [h]); }
    for (const [b, handles] of parts) {
      const mouth = new Set([0, 1].filter((k) => b.tris[k]).map((k) => { const t = b.tris[k]!; return triKey(b.label[t[0]], b.label[t[1]], b.label[t[2]]); }));
      const which = new Map<string, number>();
      b.tris.forEach((t, i) => { if (t) which.set(triKey(b.label[t[0]], b.label[t[1]], b.label[t[2]]), i); });
      const pieces = handles.flatMap((h) => {
        const soft = this.engine.softBodies.get(h); if (!soft) return [];
        const cells = soft.cells(), lab = labels.get(h)!, tris: [number, Tri][] = [];
        for (let i = 0; i < cells.length; i += 3) {
          const t: Tri = [cells[i], cells[i + 1], cells[i + 2]];
          const k = which.get(triKey(lab[t[0]], lab[t[1]], lab[t[2]]));
          if (k !== undefined) tris.push([k, t]);
        }
        return [{ soft, lab, tris, mouths: tris.filter(([k]) => k < 2).length }];
      });
      if (!mouth.size) throw new Error('a body without a mouth was still alive');
      const keep = pieces.filter((p) => p.mouths).sort((p, q) => q.mouths - p.mouths || q.tris.length - p.tris.length)[0];
      const had = b.triangles();
      for (const p of pieces) if (p !== keep) {
        const at = p.soft.particlePositions(), v = p.soft.particleVelocities();
        const mean = (a: Float32Array, t: Tri, k: number) => (a[2 * t[0] + k] + a[2 * t[1] + k] + a[2 * t[2] + k]) / 3;
        for (const [, t] of p.tris) this.drop(mean(at, t, 0), mean(at, t, 1), this.cfg.tissue, mean(v, t, 0), mean(v, t, 1));
        this.bySoft.delete(p.soft.handle); this.engine.removeSoftBody(p.soft);
      }
      const accounted = pieces.reduce((n, p) => n + p.tris.length, 0);
      // Tearing moves tissue and never destroys it, so a triangle nobody has means this bookkeeping is wrong.
      if (accounted !== had) throw new Error(`a tear at step ${this.step} left ${accounted} triangles of ${had}`);
      this.bySoft.delete(b.soft.handle);
      if (!keep) { b.tris = b.tris.map(() => null); b.lost += had; this.drop(b.mid[0], b.mid[1] + 0.3, b.stock); b.stock = 0; this.forget(b); continue; }
      b.soft = keep.soft; b.label = keep.lab; this.bySoft.set(b.soft.handle, b);
      b.tris = b.tris.map(() => null);
      for (const [k, t] of keep.tris) b.tris[k] = t;
      b.at = b.soft.particlePositions();
      const gone = had - b.triangles();
      b.lost += gone; this.torn += gone;
      for (const o of holders.get(b)!) { if (gone) o.stole += gone; o.grip = null; }
      b.grip = null;
    }
  }

  private forget(b: Body): void {
    const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1);
    for (const o of this.bodies) if (o.grip?.victim === b) o.grip = null;
    this.deaths++;
  }

  private die(b: Body): void {
    this.bySoft.delete(b.soft.handle); this.engine.removeSoftBody(b.soft); this.forget(b);
    for (let s = 0; s < b.squares.length; s++) {
      const units = ((b.tris[2 * s] ? 1 : 0) + (b.tris[2 * s + 1] ? 1 : 0)) * this.cfg.tissue + (s === 0 ? b.stock : 0);
      if (units) this.drop(b.mid[2 * s], b.mid[2 * s + 1], units);
    }
  }

  private eat(): void {
    const c = this.cfg, n = this.bodies.length;
    if (!n) return;
    // Whoever's mouth is on it eats. Who goes first is drawn each step.
    const first = this.weather.int(n);
    const spots = this.crumbs.map((f) => f.body.translation());
    for (let i = 0; i < n; i++) {
      const b = this.bodies[(i + first) % n];
      for (let k = 0; k < this.crumbs.length; k++) {
        const f = this.crumbs[k];
        if (!f.units || Math.abs(spots[k].x - b.mid[0]) > REACH || Math.hypot(spots[k].x - b.mid[0], spots[k].y - b.mid[1]) > REACH) continue;
        const take = Math.min(c.bite, f.units); f.units -= take; b.stock += take;
        break;
      }
    }
    for (const f of this.crumbs) if (this.step - f.since > c.rot) { this.sky += f.units; f.units = 0; }
    this.crumbs = this.crumbs.filter((f) => { if (f.units) return true; this.engine.removeRigidBody(f.body); return false; });
  }

  stepOnce(): void {
    const c = this.cfg;
    this.rain();
    this.feel();
    for (const b of this.bodies) b.soft.resetForces(false);
    for (const b of this.bodies) this.act(b);
    this.engine.step(this.queue);
    this.mend();
    for (const b of this.bodies) { b.at = b.soft.particlePositions(); b.findMouth(); }
    this.eat();
    for (const b of [...this.bodies]) {
      if (b.at.some((v) => !Number.isFinite(v)) || b.at.some((v, i) => (i & 1 ? v < -1 || v > 80 : v < -1 || v > c.width + 1))) {
        // Thrown out of the tank. What it owed for this last step is let go.
        this.blown++; b.mid.fill(0); for (let s = 0; s < b.squares.length; s++) { b.mid[2 * s] = b.bornAt; b.mid[2 * s + 1] = 3; }
        this.die(b); continue;
      }
      b.debt += (b.triangles() / 2 + c.mouth) * c.upkeep * (1 + (this.step - b.born) / c.age);
      const due = Math.min(b.stock, Math.floor(b.debt));
      // Costs are floating point and matter is not: stop rather than let a cost that is not a number into the ledger.
      if (!(due >= 0)) throw new Error(`body ${b.id} owes ${b.debt} at step ${this.step}`);
      b.debt -= due; b.stock -= due; this.sky += due;
      if (b.debt >= 1) { this.die(b); continue; }
      this.breed(b);
    }
    this.step++;
  }

  /** A mother pays for her daughter's whole body and dowry out of her stock, and keeps a dowry's worth herself. */
  private breed(b: Body): void {
    const c = this.cfg;
    if (b.stock < 2 * c.dowry + 2 * c.tissue * b.squares.length || this.step - b.born < 200) return;
    const d = new Body(copyPlan(b.plan, c.mutate, this.dice));
    this.lay(d, b.middle(), c.dowry, this.dice.next() < 0.5, b);
  }

  /** Everything there is, minus what there should be. Always zero. */
  residual(): number {
    let n = this.sky - this.cfg.matter;
    for (const b of this.bodies) n += b.stock + b.triangles() * this.cfg.tissue;
    for (const f of this.crumbs) n += f.units;
    return n;
  }

  /**
   * A fingerprint of every body and of where every crumb is, to compare two runs. It leaves out how fast crumbs move and
   * which two points a jaw holds: a difference there shows a step later, once it has moved something.
   */
  digest(): string {
    let h = 2166136261;
    const add = (a: Float32Array) => { for (const v of new Uint32Array(a.slice().buffer)) h = Math.imul(h ^ v, 16777619) >>> 0; };
    for (const b of this.bodies) { add(b.at); add(b.soft.particleVelocities()); add(b.signal); add(b.tired); add(Float32Array.of(b.id, b.stock, b.debt, b.gripSignal, b.grip ? b.grip.victim.id : 0)); for (const ch of JSON.stringify(b.plan)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; }
    for (const f of this.crumbs) { const t = f.body.translation(); add(Float32Array.of(t.x, t.y, f.units)); }
    add(Float32Array.of(this.sky, this.births, this.deaths, this.dice.state(), this.weather.state()));
    return h.toString(16).padStart(8, '0');
  }
}
