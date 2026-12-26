/**
 * Cells inside cells: what the page and the tools show of a world with `jobs` (see the kernel's header). The picture draws every free cell as a disc
 * coloured by how its job points are split, and the cells inside it as smaller discs of their own colour. The family record keeps, for every cell with a
 * living descendant, who its mother was, its jobs, and when it went into or came out of another cell. Nothing here is read by the world.
 */

import { JOB_FEED, JOB_LIGHT, JOB_RECOVER, JOB_SWIM, SOFT_U, SW_DIGEST, SW_GULP, SW_LEAK, SW_SHARE, type SoftRoamWorld } from './kernel.ts';

export const JOB_NAMES = ['feed', 'light', 'recover', 'swim'] as const;
/** Feed orange, light green, recover magenta, swim blue; an even split comes out grey. */
export const JOB_COLOURS: readonly (readonly [number, number, number])[] = [[255, 150, 40], [70, 230, 90], [240, 70, 210], [70, 150, 255]];

/** The colour of a job split: the jobs' colours mixed by the square of their points, so a leaning shows early; greyed as the split nears even. */
export function jobColour(jobs: ArrayLike<number>, at = 0): [number, number, number] {
  let sum = 0, sq = 0;
  for (let k = 0; k < 4; k++) { sum += jobs[at + k]; sq += jobs[at + k] ** 2; }
  if (sum === 0) return [120, 120, 120];
  const out: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) out[i] += (JOB_COLOURS[k][i] * jobs[at + k] ** 2) / sq;
  const lean = Math.min(1, Math.max(0, (sq / (sum * sum) - 0.25) / 0.25)) ** 0.5;
  for (let i = 0; i < 3; i++) out[i] = 165 + (out[i] - 165) * lean;
  return out;
}

/** The slots inside each host, by host slot. */
export function guestsOf(world: SoftRoamWorld): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c] || world.inHost[c] < 0) continue;
    const h = world.inHost[c];
    const list = out.get(h);
    if (list) list.push(c); else out.set(h, [c]);
  }
  for (const list of out.values()) list.sort((a, b) => world.cid[a] - world.cid[b]);
  return out;
}

const radiusOf = (world: SoftRoamWorld, c: number): number => 0.4 + 0.18 * Math.min(1, world.store[c] / (2 * world.cfg.birthStore));
/** Where guest i of n is drawn in a host of radius r: offset and radius, in tiles. */
export function guestSpot(i: number, n: number, r: number): [number, number, number] {
  if (n === 1) return [0, 0, r * 0.45];
  const a = (2 * Math.PI * i) / n + 0.6;
  const small = r * Math.min(0.42, 1.25 / (n + 0.8));
  return [Math.cos(a) * (r - small - 0.06), Math.sin(a) * (r - small - 0.06), small];
}

/** Paint a square of `tiles` tiles from (x0, y0), wrapping round the torus. `alpha` runs between the last two steps; `mark` is a serial to ring. */
export function paintCells(world: SoftRoamWorld, scale: number, alpha: number, out: Uint8ClampedArray | Uint8Array, x0 = 0, y0 = 0, tiles = world.size, mark = 0): void {
  const s = world.size;
  const side = tiles * scale;
  if (out.length !== side * side * 4) throw new Error('paintCells: wrong buffer size');
  for (let py = 0; py < side; py++) {
    const ty = ((Math.floor(y0 + py / scale) % s) + s) % s;
    for (let px = 0; px < side; px++) {
      const tx = ((Math.floor(x0 + px / scale) % s) + s) % s;
      const f = Math.min(1, Math.log1p(world.food[ty * s + tx]) / 5.5);
      const l = world.light(tx, ty) / 256;
      const p = (py * side + px) * 4;
      out[p] = 10 + 14 * l + 16 * f; out[p + 1] = 15 + 17 * l + 38 * f; out[p + 2] = 22 + 6 * l + 58 * f; out[p + 3] = 255;
    }
  }
  const disc = (cx: number, cy: number, r: number, col: readonly number[], a: number): void => {
    const lo = (v: number) => Math.max(0, Math.floor((v - r) * scale) - 1);
    const hi = (v: number) => Math.min(side - 1, Math.ceil((v + r) * scale) + 1);
    for (let py = lo(cy); py <= hi(cy); py++) for (let px = lo(cx); px <= hi(cx); px++) {
      const d = Math.hypot((px + 0.5) / scale - cx, (py + 0.5) / scale - cy);
      const cover = Math.min(1, Math.max(0, (r - d) * scale + 0.5)) * a;
      if (cover <= 0) continue;
      const p = (py * side + px) * 4;
      for (let i = 0; i < 3; i++) out[p + i] += (col[i] - out[p + i]) * cover;
    }
  };
  const inside = guestsOf(world);
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c] || world.inHost[c] >= 0) continue;
    const born = world.bornStep[c] >= world.step;
    const at = (prev: number, now: number, o: number): number => {
      const v = (born ? now : prev + alpha * world.dlt(prev, now)) / SOFT_U - o;
      return ((v % s) + s) % s;
    };
    const wx = at(world.prevX[c], world.x[c], x0);
    const wy = at(world.prevY[c], world.y[c], y0);
    const r = radiusOf(world, c);
    const guests = inside.get(c) ?? [];
    const col = jobColour(world.jobs, c * 4);
    for (const cx of wx > s - 1 ? [wx, wx - s] : [wx]) for (const cy of wy > s - 1 ? [wy, wy - s] : [wy]) {
      if (cx - 1 > tiles || cy - 1 > tiles) continue;
      if (world.cid[c] === mark) disc(cx, cy, r + 0.16, [255, 255, 255], 1);
      disc(cx, cy, r, [col[0] * 0.95, col[1] * 0.95, col[2] * 0.95], 1);
      // A cell with others inside is drawn hollow: a bright wall round a dark middle, so the inner cells read.
      const wall = Math.max(0.07, 1 / scale);
      disc(cx, cy, r - wall, guests.length > 0 ? [col[0] * 0.28, col[1] * 0.28, col[2] * 0.28] : [col[0] * 0.62, col[1] * 0.62, col[2] * 0.62], 1);
      guests.forEach((g, i) => {
        const [dx, dy, gr] = guestSpot(i, guests.length, r);
        if (world.cid[g] === mark) disc(cx + dx, cy + dy, gr + 0.07, [255, 255, 255], 1);
        disc(cx + dx, cy + dy, gr, jobColour(world.jobs, g * 4), 1);
      });
    }
  }
}

/** The live cell drawn at (x, y) tiles: the inner cell under the point if there is one, else the free cell; -1 when nothing is within reach. */
export function cellAt(world: SoftRoamWorld, x: number, y: number): number {
  let best = -1, bestD = 1.2;
  const s = world.size;
  const gap = (a: number, b: number): number => { const d = (((a - b) % s) + s) % s; return d > s / 2 ? d - s : d; };
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c] || world.inHost[c] >= 0) continue;
    const d = Math.hypot(gap(x, world.x[c] / SOFT_U), gap(y, world.y[c] / SOFT_U));
    if (d < bestD) { bestD = d; best = c; }
  }
  if (best < 0) return -1;
  const dx = gap(x, world.x[best] / SOFT_U), dy = gap(y, world.y[best] / SOFT_U);
  const guests = guestsOf(world).get(best) ?? [];
  for (let i = 0; i < guests.length; i++) {
    const [gx, gy, gr] = guestSpot(i, guests.length, radiusOf(world, best));
    if (Math.hypot(dx - gx, dy - gy) <= gr) return guests[i];
  }
  return best;
}

export interface CellRecord {
  cid: number;
  mother: number;
  born: number;
  jobs: number[];
  /** Digest, gulp, leak, share as they were at birth. */
  swallow: number[];
  /** The host it was born in (0: born free). */
  bornIn: number;
  /** Every time it went in (host serial) or came out (0). */
  moves: { step: number; host: number }[];
}

/** Who came from whom, kept only for cells that still have a living descendant. Call `observe` after every step. */
export class CellFamilies {
  private readonly rec = new Map<number, CellRecord>();
  private readonly kids = new Map<number, number>();
  private readonly living = new Set<number>();

  constructor(world: SoftRoamWorld) {
    for (let c = 0; c < world.cap; c++) if (world.alive[c]) this.add(world, c);
  }

  get size(): number { return this.rec.size; }

  private add(world: SoftRoamWorld, c: number): void {
    const cid = world.cid[c];
    const mother = world.parCid[c];
    this.rec.set(cid, { cid, mother, born: world.bornStep[c], jobs: [...world.jobs.subarray(c * 4, c * 4 + 4)], swallow: [...world.swallow.subarray(c * 4, c * 4 + 4)], bornIn: world.bornIn[c] ? world.cid[world.inHost[c]] : 0, moves: [] });
    this.living.add(cid);
    if (mother > 0) this.kids.set(mother, (this.kids.get(mother) ?? 0) + 1);
  }

  observe(world: SoftRoamWorld): void {
    const ev = world.events;
    for (const c of ev.births) this.add(world, c);
    // Within a step: swallowed first, then set free by a death (a cell can do both).
    for (const e of ev.swallowed) this.rec.get(e.c)?.moves.push({ step: world.step, host: e.h });
    for (const e of ev.freed) this.rec.get(e.c)?.moves.push({ step: world.step, host: 0 });
    for (const cid of ev.gone) { this.living.delete(cid); this.prune(cid); }
  }

  private prune(cid: number): void {
    while (cid > 0 && !this.living.has(cid) && (this.kids.get(cid) ?? 0) === 0) {
      const r = this.rec.get(cid);
      if (!r) return;
      this.rec.delete(cid);
      this.kids.delete(cid);
      cid = r.mother;
      if (cid > 0) this.kids.set(cid, (this.kids.get(cid) ?? 1) - 1);
    }
  }

  /** The cell, its mother, her mother, and so on back to a founder. */
  descent(cid: number): CellRecord[] {
    const out: CellRecord[] = [];
    for (let r = this.rec.get(cid); r; r = this.rec.get(r.mother)) out.push(r);
    return out;
  }
}

export interface CellPick {
  cid: number;
  step: number;
  inside: number;
  guests: number;
  store: number;
  jobs: number[];
  gulp: number; digest: number; leak: number; share: number;
  generations: number;
  /** Newest first: the generations where something changed (jobs by a point, or in or out of a host), at most 40, and the founder. */
  descent: { cid: number; step: number; jobs: number[]; colour: number[]; words: string }[];
  /** A close-up, `closeSide` pixels square. */
  close: Uint8ClampedArray;
  closeSide: number;
}

/** Tiles across the close-up. */
export const CLOSE_TILES = 10;

const splitWords = (j: readonly number[]): string => JOB_NAMES.map((n, k) => `${n} ${j[k]}`).join(', ');

/** Everything the page shows about one cell, or null when no live cell has that serial. */
export function describeCell(world: SoftRoamWorld, families: CellFamilies, cid: number, closeTiles = CLOSE_TILES, closeScale = 32): CellPick | null {
  let c = -1;
  for (let i = 0; i < world.cap && c < 0; i++) if (world.alive[i] && world.cid[i] === cid) c = i;
  if (c < 0) return null;
  const line = families.descent(cid);
  const steps: CellPick['descent'] = [];
  for (let i = 0; i < line.length; i++) {
    const r = line[i];
    const m = line[i + 1];
    const words: string[] = [];
    if (!m) words.push(r.born === 0 ? 'a founder, living free' : 'the oldest on record');
    else if (r.bornIn > 0 && !(m.bornIn > 0) && m.moves.length === 0) words.push(`born inside cell ${r.bornIn}`);
    for (const v of r.moves) words.push(v.host > 0 ? `swallowed by cell ${v.host} at step ${v.step}` : `set free at step ${v.step}`);
    if (m && m.jobs.some((v, k) => v !== r.jobs[k])) words.push('a job point moved');
    if (i === 0 || words.length > 0) steps.push({ cid: r.cid, step: r.born, jobs: r.jobs, colour: jobColour(r.jobs), words: `${words.join('; ') || (r.bornIn > 0 ? `born inside cell ${r.bornIn}` : 'born free')} (${splitWords(r.jobs)})` });
  }
  const descent = steps.length > 41 ? [...steps.slice(0, 40), steps[steps.length - 1]] : steps;
  const side = closeTiles * closeScale;
  const close = new Uint8ClampedArray(side * side * 4);
  paintCells(world, closeScale, 1, close, world.x[c] / SOFT_U - closeTiles / 2, world.y[c] / SOFT_U - closeTiles / 2, closeTiles, cid);
  const w = world.swallow;
  return { cid, step: world.step, inside: world.inHost[c] < 0 ? 0 : world.cid[world.inHost[c]], guests: world.guestN[c], store: world.store[c], jobs: [...world.jobs.subarray(c * 4, c * 4 + 4)], gulp: w[c * 4 + SW_GULP], digest: w[c * 4 + SW_DIGEST], leak: w[c * 4 + SW_LEAK], share: w[c * 4 + SW_SHARE], generations: line.length - 1, descent, close, closeSide: side };
}

export interface CellsSummary { outer: number; inner: number; hosts: number; outerJobs: number[]; innerJobs: number[]; digest: number; gulp: number; leak: number; share: number; swallowed: number; bornInside: number }

/** The page's numbers for this start: who is inside, and the mean splits. */
export function cellsSummary(world: SoftRoamWorld): CellsSummary {
  const o: CellsSummary = { outer: 0, inner: 0, hosts: 0, outerJobs: [0, 0, 0, 0], innerJobs: [0, 0, 0, 0], digest: 0, gulp: 0, leak: 0, share: 0, swallowed: world.swallowedN, bornInside: world.innerBirths };
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c]) continue;
    const inn = world.inHost[c] >= 0;
    if (inn) o.inner++; else { o.outer++; if (world.guestN[c] > 0) o.hosts++; }
    for (const k of [JOB_FEED, JOB_LIGHT, JOB_RECOVER, JOB_SWIM]) (inn ? o.innerJobs : o.outerJobs)[k] += world.jobs[c * 4 + k];
    if (!inn) { o.digest += world.swallow[c * 4 + SW_DIGEST]; o.gulp += world.swallow[c * 4 + SW_GULP]; o.share += world.swallow[c * 4 + SW_SHARE]; } else o.leak += world.swallow[c * 4 + SW_LEAK];
  }
  for (let k = 0; k < 4; k++) { o.outerJobs[k] /= Math.max(1, o.outer); o.innerJobs[k] /= Math.max(1, o.inner); }
  o.digest /= Math.max(1, o.outer); o.gulp /= Math.max(1, o.outer); o.share /= Math.max(1, o.outer); o.leak /= Math.max(1, o.inner);
  return o;
}
