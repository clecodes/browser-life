/**
 * The observer. The world declares no dune, so dunes are found here: a heap is a patch of touching squares that each
 * hold at least `minHigh` grains. Heaps are followed from one look to the next by overlap, which is a choice of the
 * observer, not a fact of the world: sand passes through a dune, and a dune is the heap the sand passes through.
 *
 * Nothing here changes the world.
 */
import { BARE, type BarchanWorld, CAP, gripFit, liftFit } from './kernel.ts';

export interface Heap {
  squares: number;
  grains: number;
  /** Middle, weighted by sand. */
  x: number;
  y: number;
  high: number;
  /** Extent along the wind and across it, in squares. */
  long: number;
  wide: number;
  /** How much farther downwind the lee edge reaches at the two sides than in the middle. Above 0 is a crescent. */
  horns: number;
  crusted: number;
  /** The commonest crust among its crusted grains (-1 if it has none) and that crust's share of them. */
  top: number;
  topShare: number;
  /** The commonest build ("lift,grip" of a crust with itself) and its share of the crusted grains. */
  build: string;
  buildShare: number;
  /** Crusted grains by crust. */
  counts: Map<number, number>;
  /** Given by the tracker. */
  id: number;
  parent: number;
  born: number;
  /** The count of looks when the tracker first saw it. */
  bornLook: number;
}

export interface Found { label: Int32Array; heaps: Heap[] }

/** "lift,grip": how a crust fits itself. This is what a desert of that crust alone would do. */
export const buildOf = (crust: number): string => `${liftFit(crust, crust)},${gripFit(crust, crust)}`;

export function findHeaps(w: BarchanWorld, minHigh = 3, minSquares = 12): Found {
  const W = w.cfg.width, H = w.cfg.height, h = w.h;
  const label = new Int32Array(w.cells).fill(-1);
  const heaps: Heap[] = [];
  const stack: number[] = [];
  const rx = new Int32Array(w.cells), ry = new Int32Array(w.cells);
  for (let s = 0; s < w.cells; s++) {
    if (h[s]! < minHigh || label[s] !== -1) continue;
    const id = heaps.length;
    const members: number[] = [];
    label[s] = id; rx[s] = 0; ry[s] = 0; stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      members.push(i);
      const x = i % W, y = (i - x) / W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const n = ((y + dy + H) % H) * W + ((x + dx + W) % W);
        if (h[n]! < minHigh || label[n] !== -1) continue;
        label[n] = id; rx[n] = rx[i]! + dx; ry[n] = ry[i]! + dy; stack.push(n);
      }
    }
    if (members.length < minSquares) { for (const i of members) label[i] = -2; continue; }
    let grains = 0, sx = 0, sy = 0, high = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const i of members) {
      const n = h[i]!;
      grains += n; sx += n * rx[i]!; sy += n * ry[i]!;
      if (n > high) high = n;
      x0 = Math.min(x0, rx[i]!); x1 = Math.max(x1, rx[i]!); y0 = Math.min(y0, ry[i]!); y1 = Math.max(y1, ry[i]!);
    }
    // The lee edge of each row across the wind.
    const lead = new Array<number>(y1 - y0 + 1).fill(-Infinity);
    for (const i of members) lead[ry[i]! - y0] = Math.max(lead[ry[i]! - y0]!, rx[i]!);
    const q = Math.max(1, Math.floor(lead.length / 4));
    const mean = (a: number[]) => a.reduce((p, v) => p + v, 0) / Math.max(1, a.length);
    const horns = lead.length < 4 ? 0 : mean([...lead.slice(0, q), ...lead.slice(-q)]) - mean(lead.slice(q, lead.length - q));
    const counts = new Map<number, number>();
    let crusted = 0;
    for (const i of members) for (let z = 0; z < h[i]!; z++) {
      const crust = w.g[i * CAP + z]!;
      if (crust >= BARE) continue;
      crusted++;
      counts.set(crust, (counts.get(crust) ?? 0) + 1);
    }
    let top = -1, topN = 0;
    const builds = new Map<string, number>();
    for (const [crust, n] of counts) {
      if (n > topN || (n === topN && crust < top)) { top = crust; topN = n; }
      builds.set(buildOf(crust), (builds.get(buildOf(crust)) ?? 0) + n);
    }
    let build = 'none', buildN = 0;
    for (const [b, n] of builds) if (n > buildN || (n === buildN && b < build)) { build = b; buildN = n; }
    const sx0 = s % W, sy0 = (s - sx0) / W;
    heaps[id] = {
      squares: members.length, grains, x: (((sx0 + sx / grains) % W) + W) % W, y: (((sy0 + sy / grains) % H) + H) % H, high,
      long: Math.min(W, x1 - x0 + 1), wide: Math.min(H, y1 - y0 + 1), horns, crusted, top, topShare: crusted ? topN / crusted : 0,
      build, buildShare: crusted ? buildN / crusted : 0, counts, id: -1, parent: -1, born: w.step, bornLook: 0,
    };
    // Heaps too small to count were given -2 and their ids are reused, so labels stay equal to the index in `heaps`.
  }
  return { label, heaps };
}

/**
 * How much of the variety of crusts lies between dunes and not inside them, from 0 to 1.
 * 0: every dune holds the same mix. 1: each dune is pure and dunes differ. null: there is only one crust in the dunes.
 * `by` groups crusts first (pass buildOf to ask the same of builds).
 * Only heaps with at least MIN_CRUSTED crusted grains are asked, so a stray crusted grain in a bare heap says nothing.
 * Right after crusts are planted by hand this is 1 by construction; it carries news only once the sand has turned over.
 */
export const MIN_CRUSTED = 20;
export function between(heaps: Heap[], by: (crust: number) => string | number = (c) => c): number | null {
  let all = 0;
  const pooled = new Map<string | number, number>();
  let inside = 0;
  for (const d of heaps) {
    if (d.crusted < MIN_CRUSTED) continue;
    const mine = new Map<string | number, number>();
    for (const [crust, n] of d.counts) mine.set(by(crust), (mine.get(by(crust)) ?? 0) + n);
    let same = 0;
    for (const [k, n] of mine) { same += (n / d.crusted) ** 2; pooled.set(k, (pooled.get(k) ?? 0) + n); }
    inside += d.crusted * (1 - same);
    all += d.crusted;
  }
  if (!all) return null;
  let same = 0;
  for (const n of pooled.values()) same += (n / all) ** 2;
  const total = 1 - same;
  return total < 1e-12 ? null : 1 - inside / all / total;
}

/** Looks a heap must last on its own before its calving or its meeting is counted. */
export const SETTLE = 3;

export interface Calf { born: number; parentTop: number; parentBuild: string; othersWithParentTop: number; othersWithParentBuild: number; commonest: number }

/** Follows heaps from look to look by overlap, and keeps count of what happens to them. */
export class Tracker {
  prev: Found | null = null;
  private nextId = 0;
  /**
   * Calvings: a heap that split off another and is still a heap of its own SETTLE looks later.
   * Meetings: a heap that had been a heap of its own for SETTLE looks and went into another that had too.
   * So a bridge of sand that flickers across the height that makes a heap is not counted as either.
   */
  calvings = 0;
  collisions = 0;
  looks = 0;
  private fresh = new Set<number>();
  /** Squares moved downwind, summed over heaps followed from the last look, and how many heaps that was. */
  moved = 0;
  followed = 0;
  /** Calves waiting to be old enough to be compared with what their parent was. */
  private young = new Map<number, Calf>();
  /** Calves that reached the age, and how many then had their parent's commonest crust, and its build; and how many
   *  would by luck, taking another dune at the time of birth in place of the parent. `telling` counts only calves whose
   *  parent was not of the desert's commonest crust. A calf is made of its parent's sand, so on its own this cannot tell
   *  sand carried from crust copied: the age (several times a small dune's turnover) and the knock-out arm do that. */
  grown = 0; alike = 0; alikeBuild = 0; luck = 0; luckBuild = 0;
  telling = 0; tellingAlike = 0; tellingLuck = 0;
  /** Squares moved per look, by build, for the last look. */
  speed = new Map<string, { moved: number; n: number }>();

  constructor(readonly minHigh = 3, readonly minSquares = 12, readonly ageSteps = 0) {}

  look(w: BarchanWorld): Found {
    const now = findHeaps(w, this.minHigh, this.minSquares);
    const W = w.cfg.width;
    this.looks++;
    const prev = this.prev;
    this.speed = new Map();
    if (prev) {
      const P = prev.heaps.length, Q = now.heaps.length;
      const over = new Map<number, number>();
      for (let i = 0; i < w.cells; i++) {
        const p = prev.label[i]!, q = now.label[i]!;
        if (p >= 0 && q >= 0) over.set(p * Q + q, (over.get(p * Q + q) ?? 0) + 1);
      }
      const kids: number[][] = Array.from({ length: P }, () => []);
      const folks: number[][] = Array.from({ length: Q }, () => []);
      const amount = (p: number, q: number) => over.get(p * Q + q) ?? 0;
      for (const [key, n] of over) {
        const q = key % Q, p = (key - q) / Q;
        if (n >= Math.max(3, 0.25 * Math.min(prev.heaps[p]!.squares, now.heaps[q]!.squares))) { kids[p]!.push(q); folks[q]!.push(p); }
      }
      const commonest = commonestTop(prev.heaps);
      for (let q = 0; q < Q; q++) {
        const d = now.heaps[q]!;
        const f = folks[q]!;
        d.bornLook = this.looks;
        if (!f.length) { d.id = this.nextId++; continue; }
        const p = f.reduce((a, b) => (amount(a, q) >= amount(b, q) ? a : b));
        const main = kids[p]!.reduce((a, b) => (amount(p, a) >= amount(p, b) ? a : b));
        const was = prev.heaps[p]!;
        const settled = (o: Heap) => this.looks - o.bornLook >= SETTLE;
        // Another heap whose larger part went into this one has met it.
        for (const o of f) if (o !== p && settled(was) && settled(prev.heaps[o]!) && kids[o]!.reduce((a, b) => (amount(o, a) >= amount(o, b) ? a : b)) === q) this.collisions++;
        if (main === q) {
          d.id = was.id; d.parent = was.parent; d.born = was.born; d.bornLook = was.bornLook;
          if (f.length === 1 && kids[p]!.length === 1) {
            let dx = d.x - was.x;
            if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W;
            this.moved += dx; this.followed++;
            const s = this.speed.get(d.build) ?? { moved: 0, n: 0 };
            s.moved += dx; s.n++;
            this.speed.set(d.build, s);
          }
        } else {
          // A calf: it came off heap p, which goes on as another heap.
          d.id = this.nextId++; d.parent = was.id; d.born = w.step;
          this.fresh.add(d.id);
          const others = prev.heaps.filter((o) => o !== was && o.crusted >= MIN_CRUSTED);
          if (was.crusted >= MIN_CRUSTED && others.length) {
            this.young.set(d.id, {
              born: w.step, parentTop: was.top, parentBuild: was.build, commonest,
              othersWithParentTop: others.filter((o) => o.top === was.top).length / others.length,
              othersWithParentBuild: others.filter((o) => o.build === was.build).length / others.length,
            });
          }
        }
      }
      // Calves old enough are compared once with what their parent was when they left it.
      for (const d of now.heaps) {
        const c = this.young.get(d.id);
        if (!c || w.step - c.born < this.ageSteps || d.crusted < MIN_CRUSTED) continue;
        this.young.delete(d.id);
        this.grown++;
        if (d.top === c.parentTop) this.alike++;
        if (d.build === c.parentBuild) this.alikeBuild++;
        this.luck += c.othersWithParentTop; this.luckBuild += c.othersWithParentBuild;
        if (c.parentTop !== c.commonest) { this.telling++; if (d.top === c.parentTop) this.tellingAlike++; this.tellingLuck += c.othersWithParentTop; }
      }
      const alive = new Set(now.heaps.map((d) => d.id));
      for (const id of this.young.keys()) if (!alive.has(id)) this.young.delete(id);
      for (const d of now.heaps) if (this.fresh.has(d.id) && this.looks - d.bornLook >= SETTLE) { this.fresh.delete(d.id); this.calvings++; }
      for (const id of this.fresh) if (!alive.has(id)) this.fresh.delete(id);
    } else for (const d of now.heaps) { d.id = this.nextId++; d.bornLook = this.looks; }
    this.prev = now;
    return now;
  }
}

/** The crust that is the commonest crust of the most heaps. */
export function commonestTop(heaps: Heap[]): number {
  const n = new Map<number, number>();
  for (const d of heaps) if (d.crusted >= MIN_CRUSTED) n.set(d.top, (n.get(d.top) ?? 0) + 1);
  let best = -1, most = 0;
  for (const [crust, k] of n) if (k > most || (k === most && crust < best)) { best = crust; most = k; }
  return best;
}

/** Heaps and their sand, by build. A heap counts for a build only if that build has at least half its crusted grains.
 *  A heap with fewer than half its grains crusted counts as bare. */
export function byBuild(heaps: Heap[]): Record<string, { heaps: number; grains: number; high: number; long: number; wide: number }> {
  const out: Record<string, { heaps: number; grains: number; high: number; long: number; wide: number }> = {};
  for (const d of heaps) {
    const k = d.crusted < MIN_CRUSTED || d.crusted * 2 < d.grains ? 'bare' : d.buildShare >= 0.5 ? d.build : 'mixed';
    const o = (out[k] ??= { heaps: 0, grains: 0, high: 0, long: 0, wide: 0 });
    o.heaps++; o.grains += d.grains; o.high += d.high; o.long += d.long; o.wide += d.wide;
  }
  for (const o of Object.values(out)) { o.high = +(o.high / o.heaps).toFixed(2); o.long = +(o.long / o.heaps).toFixed(2); o.wide = +(o.wide / o.heaps).toFixed(2); }
  return out;
}
