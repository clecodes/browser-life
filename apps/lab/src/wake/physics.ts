import {
  N,
  points,
  edges,
  patches,
  current,
  heat,
  key,
  other,
  shift,
  sun,
} from "./water.ts";

export const STOCK = 2400,
  THRESHOLD = 860,
  RANGE = 4,
  LIFE = 40,
  COOL = 255,
  HOPS = 18;
export interface Packet {
  face: number;
  d: number;
  left: number;
  power: number;
}
export type Policy = "flow" | "scatter" | "silent" | "steady";
export interface Water {
  // Optional study law. Absent in all predecessor experiments.
  waveLaw?: (s: Water, wave: Map<number, Pulse>) => void;
  seed: number;
  t: number;
  phase: number;
  policy: Policy;
  // Positive grain IDs. A grain is in one and only one of the three pools.
  free: Int32Array;
  next: Int32Array;
  cooling: { site: number; grain: number; until: number }[];
  grain: Int32Array;
  degree: Uint8Array;
  voltage: Uint16Array;
  bonded: Set<number>;
  packets: Packet[];
  trace: Uint8Array;
  active: Set<number>;
}
// Optional environmental boundary for the separate Haven experiment.
export interface Medium {
  readonly coolingOffset?: number;
  readonly individualCooling?: boolean;
  // Endowment optionally routes part of the stored voltage into the water.
  readonly noSplit?: boolean;
  harvest?(edge: number, amount: number): void;
  released?(edge: number, amount: number): void;
  land?(packet: Packet): void;
  settle?(changes: Change): void;
  flow(i: number, destination: number): number;
  wear(e: number, threshold: number): number;
  allowBare(e: number): boolean;
}
export interface Cut {
  bonds: Set<number>;
  mode: "silent" | "scatter";
}
export interface Flash {
  e: number;
  d: number;
  split: boolean;
  power: number;
}
export interface Change {
  emitted: number[];
  flashes: Flash[];
  broken: number[];
  joined: number[];
  lit: Set<number>;
}
function put(s: Water, i: number, g: number) {
  s.next[g] = s.free[i];
  s.free[i] = g;
}
function take(s: Water, i: number) {
  const g = s.free[i];
  s.free[i] = s.next[g];
  return g;
}
export function water(seed: number, policy: Policy = "flow", phase = 0): Water {
  const s: Water = {
    seed,
    policy,
    phase,
    t: 0,
    free: new Int32Array(N),
    next: new Int32Array(STOCK + 1),
    cooling: [],
    grain: new Int32Array(N),
    degree: new Uint8Array(N),
    voltage: new Uint16Array(edges.length),
    bonded: new Set(),
    packets: [],
    trace: new Uint8Array(patches.length),
    active: new Set(),
  };
  for (let g = 1; g <= STOCK; g++)
    put(s, g <= N ? g - 1 : key(seed, 0, g) % N, g);
  return s;
}
export function join(s: Water, e: number) {
  const { a, b } = edges[e];
  if (
    s.voltage[e] ||
    !(s.free[a] || s.degree[a]) ||
    !(s.free[b] || s.degree[b])
  )
    return false;
  if (!s.degree[a]++) s.grain[a] = take(s, a);
  if (!s.degree[b]++) s.grain[b] = take(s, b);
  s.voltage[e] = 1;
  s.bonded.add(e);
  return true;
}
export function unbind(s: Water, e: number) {
  if (!s.voltage[e]) return;
  const { a, b } = edges[e];
  s.voltage[e] = 0;
  s.bonded.delete(e);
  for (const i of [a, b])
    if (!--s.degree[i]) {
      s.cooling.push({ site: i, grain: s.grain[i], until: s.t + COOL });
      s.grain[i] = 0;
    }
}
// Synchronous transport. Newly arriving grains cannot move again this tick.
export function stir(s: Water, d: number, medium?: Medium) {
  const transfer = new Int32Array(N);
  for (let i = 0; i < N; i++) if (s.free[i]) transfer[i] = take(s, i);
  for (let i = 0; i < N; i++)
    if (transfer[i]) {
      const r = key(s.seed, s.t, i),
        near = points[i].near;
      const to = r >>> 28 < 3 ? shift(i, d) : near[r % near.length];
      put(s, medium ? medium.flow(i, to) : to, transfer[i]);
    }
  let n = 0;
  for (const c of s.cooling) {
    const near = points[c.site].near;
    c.site =
      near[
        key(
          s.seed,
          s.t,
          medium?.individualCooling
            ? 120000 + c.grain
            : c.site + (medium?.coolingOffset ?? 12000),
        ) % near.length
      ];
    if (c.until <= s.t) put(s, c.site, c.grain);
    else s.cooling[n++] = c;
  }
  s.cooling.length = n;
}
function drift(s: Water, medium?: Medium) {
  for (const f of s.active) if (!--s.trace[f]) s.active.delete(f);
  let n = 0;
  for (const p of s.packets) {
    p.face = patches[p.face].next[p.d];
    if (--p.left) s.packets[n++] = p;
    else {
      medium?.land?.(p);
      s.trace[p.face] = Math.max(s.trace[p.face], p.power);
      s.active.add(p.face);
    }
  }
  s.packets.length = n;
}
export interface Pulse {
  priority: number;
  d: number;
  split: boolean;
}
// Each microstep sees the previous one. No traversal of a component or
// knowledge of its size. The strongest local impulse wins ties in timing.
export function propagate(s: Water, wave: Map<number, Pulse>, hops = HOPS) {
  let front = wave;
  for (let i = 0; i < hops && front.size; i++) {
    const next = new Map<number, Pulse>();
    for (const [e, p] of front)
      for (const j of edges[e].near) {
        if (
          s.voltage[j] &&
          p.priority > (wave.get(j)?.priority ?? -1) &&
          p.priority > (next.get(j)?.priority ?? -1)
        )
          next.set(j, p);
      }
    for (const [j, p] of next) wave.set(j, p);
    front = next;
  }
}
function discharge(
  s: Water,
  log: Change,
  d: number,
  lamp: number,
  warm: number,
  cut?: Cut,
  medium?: Medium,
) {
  const wave = new Map<number, Pulse>();
  for (const e of s.bonded) {
    const { a, b, axis } = edges[e],
      support = s.degree[a] + s.degree[b] - 2;
    const r = key(s.seed, s.t, e + 2000);
    // Ends weather faster. Isolated pairs cannot harvest through neighbours.
    const wear =
      (support === 0 ? 970 : s.degree[a] === 1 || s.degree[b] === 1 ? 100 : 1) +
      (warm >> 9);
    if ((r & 65535) < (medium ? medium.wear(e, wear) : wear)) {
      log.broken.push(e);
      continue;
    }
    if (!support) continue;
    const income = 1 + support + (lamp >> 8) + ((r >>> 20) & 3);
    s.voltage[e] += income;
    medium?.harvest?.(e, income);
    if (s.voltage[e] < THRESHOLD) continue;
    // An axial contact follows the water. A lateral one launches along
    // its own axis in the downstream direction. Strong junctions can fork.
    const heading = axis === 3 ? d : (d - axis + 7) % 6 < 3 ? axis : axis + 3;
    wave.set(e, {
      priority: key(s.seed, s.t, 20000 + e),
      d: heading,
      split: !medium?.noSplit && support >= 4 && ((r >>> 16) & 15) < 6,
    });
  }
  for (const e of log.broken) {
    medium?.released?.(e, s.voltage[e]);
    unbind(s, e);
    wave.delete(e);
  }
  if (!wave.size) return;
  if (s.waveLaw) s.waveLaw(s, wave);
  else propagate(s, wave);
  for (const [e, p] of wave) {
    const mode = cut?.bonds.has(e) ? cut.mode : s.policy;
    const power = Math.min(LIFE, s.voltage[e] >> 3);
    log.flashes.push({ e, d: p.d, split: p.split, power });
    if (mode === "silent" || !power) continue;
    for (const f of edges[e].faces) {
      const d =
        mode === "scatter"
          ? key(s.seed, s.t, e * 6 + edges[e].faces.indexOf(f) + 33000) % 6
          : p.d;
      log.emitted.push(e);
      s.packets.push({ face: f, d, left: RANGE, power });
      if (p.split) {
        log.emitted.push(e);
        s.packets.push({ face: f, d: (d + 3) % 6, left: RANGE, power });
      }
    }
  }
  for (const e of wave.keys()) {
    medium?.released?.(e, s.voltage[e]);
    unbind(s, e);
  }
}

export function vacant(s: Water, i: number, e: number) {
  if (!s.degree[i]) return true;
  const axis = edges[e].axis;
  if (s.degree[i] >= 3) return false;
  let lateral = 0;
  for (const j of points[i].edges)
    if (s.voltage[j]) {
      if (edges[j].axis === 3) {
        if (axis === 3) return false;
      } else if (axis !== 3) {
        if (++lateral > 1 || linkAdjacent(other(e, i), other(j, i)))
          return false;
      }
    }
  return true;
}
function linkAdjacent(i: number, j: number) {
  return points[i].near.includes(j);
}
function bind(s: Water, log: Change, e: number) {
  const { a, b } = edges[e];
  if (vacant(s, a, e) && vacant(s, b, e) && join(s, e)) log.joined.push(e);
}
function assemble(s: Water, log: Change, lamp: number, medium?: Medium) {
  // Candidate ordering depends only on the tick and address.
  const hot = new Set<number>();
  for (const f of s.active)
    for (const e of patches[f].edges) if (!s.voltage[e]) hot.add(e);
  for (const e of [...hot].sort((a, b) => a - b)) {
    const { faces } = edges[e];
    let n = 0;
    for (const f of faces) if (s.trace[f]) n++;
    if (n !== faces.length) continue;
    if ((key(s.seed, s.t, e + 8000) & 65535) < 13800 + lamp * 5) {
      bind(s, log, e);
      if (s.voltage[e]) log.lit.add(e);
    }
  }
  // Agitation can nucleate a contact in bare water and extend exposed ends.
  const r = key(s.seed, s.t, 89000);
  if ((r & 31) < 2) {
    const e = (r >>> 5) % edges.length;
    if (!medium || medium.allowBare(e)) bind(s, log, e);
  }
  const growth: number[] = [];
  for (const e of s.bonded) {
    const { a, b } = edges[e];
    for (const i of [a, b])
      if (s.degree[i] === 1 && !edges[e].faces.some((f) => s.trace[f])) {
        const k = key(s.seed, s.t, i + 91000);
        const near = points[i].edges;
        if ((k & 1023) < 27) growth.push(near[(k >>> 10) % near.length]);
      }
  }
  for (const j of growth) if (!medium || medium.allowBare(j)) bind(s, log, j);
}
export function tick(s: Water, cut?: Cut, medium?: Medium): Change {
  const log: Change = {
    emitted: [],
    flashes: [],
    joined: [],
    broken: [],
    lit: new Set(),
  };
  const t = ++s.t + s.phase,
    steady = s.policy === "steady",
    d = current(t, steady),
    lamp = sun(t, steady);
  drift(s, medium);
  stir(s, d, medium);
  discharge(s, log, d, lamp, heat(t, steady), cut, medium);
  assemble(s, log, lamp, medium);
  medium?.settle?.(log);
  return log;
}
