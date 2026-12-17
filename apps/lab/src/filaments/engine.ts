// A bead is one unit of matter. Index 0 means no link. The bath is well mixed.
// Signed fixed point, 1024 distance units per bond. See docs/embroidery.md.
export const UNIT = 1024;
export const LIMIT = 256 * UNIT;
const SIDE = 256;
const CELL = 2 * UNIT;
export const WALL = 1,
  THREAD = 2,
  HAIR = 3,
  PULP = 4;

export interface Mechanics {
  bend: number; // 0..100
  affinity: number; // 0..100
  pressure: number; // Outside pressure, 0..100
}

export function hash(seed: number, step: number, id: number, channel: number) {
  let a = seed ^ Math.imul(step, 0x9e3779b1) ^ Math.imul(id, 0x85ebca6b) ^ Math.imul(channel, 0xc2b2ae35);
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d);
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b);
  return (a ^ (a >>> 16)) >>> 0;
}

const clamp = (x: number, cap: number) => Math.min(cap, Math.max(-cap, x));
export const length = (x: number, y: number) => Math.floor(Math.sqrt(x * x + y * y));

export class Bath {
  readonly stock: number;
  readonly seed: number;
  tick = 0;
  high = 0;
  count = 0;
  private free: number[] = [];
  readonly kind: Uint8Array;
  readonly x: Int32Array;
  readonly y: Int32Array;
  readonly vx: Int32Array;
  readonly vy: Int32Array;
  readonly next: Uint16Array;
  readonly prev: Uint16Array;
  readonly anchor: Uint16Array;
  readonly born: Uint32Array;
  readonly root: Uint16Array;
  readonly pigment: Uint8Array;
  readonly crowd: Uint16Array;
  readonly unlike: Uint16Array;
  private fx: Float64Array;
  private fy: Float64Array;
  private heads = new Uint16Array(SIDE * SIDE);
  private chain: Uint16Array;

  constructor(seed: number, stock: number) {
    if (!Number.isInteger(stock) || stock < 1 || stock > 65535) throw new RangeError("Invalid stock");
    this.stock = stock;
    this.seed = seed >>> 0;
    const n = stock + 1;
    this.kind = new Uint8Array(n);
    this.x = new Int32Array(n);
    this.y = new Int32Array(n);
    this.vx = new Int32Array(n);
    this.vy = new Int32Array(n);
    this.next = new Uint16Array(n);
    this.prev = new Uint16Array(n);
    this.anchor = new Uint16Array(n);
    this.born = new Uint32Array(n);
    this.root = new Uint16Array(n);
    this.pigment = new Uint8Array(n);
    this.crowd = new Uint16Array(n);
    this.unlike = new Uint16Array(n);
    this.fx = new Float64Array(n);
    this.fy = new Float64Array(n);
    this.chain = new Uint16Array(n);
  }

  get reserve() {
    return this.stock - this.count;
  }

  add(kind: number, pigment: number, x: number, y: number) {
    if (!kind) throw Error("A bead needs a material");
    if (!this.reserve) return 0;
    const i = this.free.pop() ?? ++this.high;
    this.kind[i] = kind;
    this.pigment[i] = pigment;
    this.born[i] = this.tick;
    this.root[i] = i;
    this.x[i] = clamp(x, LIMIT - CELL - 1);
    this.y[i] = clamp(y, LIMIT - CELL - 1);
    this.vx[i] = this.vy[i] = this.crowd[i] = this.unlike[i] = 0;
    this.count++;
    return i;
  }

  link(a: number, b: number) {
    if (!this.kind[a] || !this.kind[b] || a === b || this.next[a] || this.prev[b]) throw Error("Invalid link");
    this.next[a] = b;
    this.prev[b] = a;
  }

  split(a: number) {
    const b = this.next[a];
    if (!b) return 0;
    const i = this.add(this.kind[a], this.pigment[a], (this.x[a] + this.x[b]) >> 1, (this.y[a] + this.y[b]) >> 1);
    if (i) {
      this.next[a] = this.prev[b] = i;
      this.prev[i] = a;
      this.next[i] = b;
    }
    return i;
  }

  cut(a: number) {
    const b = this.next[a];
    if (!b || this.kind[a] !== THREAD) throw Error("Only open threads can fray");
    this.next[a] = this.prev[b] = 0;
  }

  // Only free grains and open ends can dissolve. Anchors always point to permanent wall beads.
  release(i: number) {
    const a = this.prev[i],
      b = this.next[i];
    if (!this.kind[i] || this.kind[i] === WALL || (a && b)) throw Error("Cannot dissolve this bead");
    if (a) this.next[a] = 0;
    if (b) this.prev[b] = 0;
    this.kind[i] = this.anchor[i] = this.prev[i] = this.next[i] = 0;
    this.free.push(i);
    this.count--;
  }

  distance(i: number, j: number) {
    return length(this.x[j] - this.x[i], this.y[j] - this.y[i]);
  }

  private pair(i: number, j: number, dx: number, dy: number, force: number, d: number) {
    const u = Math.trunc((dx * force) / d),
      v = Math.trunc((dy * force) / d);
    this.fx[i] += u;
    this.fy[i] += v;
    this.fx[j] -= u;
    this.fy[j] -= v;
  }

  private spring(i: number, j: number) {
    const dx = this.x[j] - this.x[i],
      dy = this.y[j] - this.y[i];
    const d = length(dx, dy);
    if (d) this.pair(i, j, dx, dy, Math.trunc(((d - UNIT) * 46) / 100), d);
  }

  // Each pair is visited once, before inserting i into the spatial index.
  private contacts(i: number, affinity: number) {
    const { x, y, kind, heads, chain, crowd, unlike, pigment } = this;
    const cell = ((x[i] + LIMIT) >> 11) + SIDE * ((y[i] + LIMIT) >> 11);
    for (let row = cell - SIDE; row <= cell + SIDE; row += SIDE) {
      for (let c = row - 1; c <= row + 1; c++) {
        for (let j = heads[c]; j; j = chain[j]) {
          if (this.prev[i] === j || this.next[i] === j) continue;
          let dx = x[j] - x[i];
          const dy = y[j] - y[i];
          if (dx * dx + dy * dy >= CELL * CELL) continue;
          if (!dx && !dy) dx = 1;
          const d = length(dx, dy);
          const pulp = kind[i] === PULP && kind[j] === PULP;
          const wall = kind[i] === WALL || kind[j] === WALL;
          const gap = wall ? 1450 : pulp ? 1090 : 1210;
          if (d < 1470) {
            crowd[i]++;
            crowd[j]++;
            if (pulp && pigment[i] !== pigment[j]) {
              unlike[i]++;
              unlike[j]++;
            }
          }
          let force = d < gap ? Math.trunc(((d - gap) * (wall ? 42 : 22)) / 100) : 0;
          if (pulp && d >= gap) {
            const k = pigment[i] === pigment[j] ? 5 : -3;
            force = Math.trunc((k * affinity * (CELL - d)) / 16000);
          }
          if (force) this.pair(i, j, dx, dy, force, d);
        }
      }
    }
    chain[i] = heads[cell];
    heads[cell] = i;
  }

  advance(p: Mechanics) {
    const { kind, x, y, fx, fy, vx, vy, prev, next, anchor, high } = this;
    this.heads.fill(0);
    fx.fill(0, 0, high + 1);
    fy.fill(0, 0, high + 1);
    this.crowd.fill(0, 0, high + 1);
    this.unlike.fill(0, 0, high + 1);
    for (let i = 1; i <= high; i++) {
      if (!kind[i]) continue;
      this.contacts(i, p.affinity);
      const a = prev[i],
        b = next[i];
      if (b) this.spring(i, b);
      if (anchor[i]) this.spring(i, anchor[i]);
      if (a && b) {
        // Bending energy at i. Distribute the reaction to both neighbors.
        const u = Math.trunc(((x[a] + x[b] - 2 * x[i]) * p.bend) / 1100);
        const v = Math.trunc(((y[a] + y[b] - 2 * y[i]) * p.bend) / 1100);
        fx[i] += 2 * u;
        fx[a] -= u;
        fx[b] -= u;
        fy[i] += 2 * v;
        fy[a] -= v;
        fy[b] -= v;
        if (kind[i] === WALL) {
          fx[i] -= Math.trunc(((y[b] - y[a]) * p.pressure) / 4500);
          fy[i] += Math.trunc(((x[b] - x[a]) * p.pressure) / 4500);
        }
      }
    }
    for (let i = 1; i <= high; i++) {
      if (!kind[i]) continue;
      const noise = hash(this.seed, this.tick, i, 1);
      const shake = kind[i] === PULP ? 3 : 1;
      vx[i] = clamp(Math.trunc((vx[i] * 71 + fx[i] * 55) / 100) + ((noise & 15) - ((noise >> 4) & 15)) * shake, 120);
      vy[i] = clamp(
        Math.trunc((vy[i] * 71 + fy[i] * 55) / 100) + (((noise >> 8) & 15) - ((noise >> 12) & 15)) * shake,
        120,
      );
      x[i] = clamp(x[i] + vx[i], LIMIT - CELL - 1);
      y[i] = clamp(y[i] + vy[i], LIMIT - CELL - 1);
    }
    this.tick++;
  }
}
