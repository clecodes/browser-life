import { describe, expect, it } from 'vitest';
import { DEFAULTS, FIBER_DIALS, FoldWorld } from '../src/fold/model.ts';
import type { Params } from '../src/fold/model.ts';
import { A, B, DEAD, G, G_HAIR, G_STRUT, G_WALL, P, W } from '../src/fold/types.ts';

const GENES = [200, 200, 64, 0, 0, 128, 128, 128];

/** A small dish with every built rule on: a founder wall round a drop of A and B, growth, death, mutation, patchy light, diffusion. */
function live(seed: number, over: Partial<Params> = {}): FoldWorld {
  const w = new FoldWorld(seed, {
    W: 96, H: 96, needA: 1, kWall: 0.005, kGrain: 0.01, kdGrain: 0.002, kdWall: 0.001, mut: 0.05,
    kLight: 0.01, lightPatches: 2, patchR: 30, ...over,
  });
  w.addLoop(48, 48, 16, GENES);
  w.addGrains(48, 48, 12, 200, A);
  w.addGrains(48, 48, 12, 60, B);
  w.scatterFood(3000);
  w.scatterWaste(1000);
  return w;
}

/** The loop through W bead `first`, as bead indices. */
function ring(w: FoldWorld, first: number): number[] {
  const s = w.snapshot(), out: number[] = [];
  let i = first;
  do { out.push(i); i = s.next[i]; } while (i !== first && out.length <= s.n);
  return out;
}

function inside(w: FoldWorld, loop: number[], px: number, py: number): boolean {
  const { x, y } = w.snapshot();
  let c = false;
  for (let a = 0, b = loop.length - 1; a < loop.length; b = a++) {
    const ia = loop[a], ib = loop[b];
    if ((y[ia] > py) !== (y[ib] > py) && px < ((x[ib] - x[ia]) * (py - y[ia])) / (y[ib] - y[ia]) + x[ia]) c = !c;
  }
  return c;
}

/** Pairs of non-adjacent bonds of the loop that cross (a crossed loop makes the inside test meaningless). */
function crossings(w: FoldWorld, loop: number[]): number {
  const { x, y } = w.snapshot(), L = loop.length;
  const o = (p: number, q: number, r: number) => Math.sign((x[q] - x[p]) * (y[r] - y[p]) - (y[q] - y[p]) * (x[r] - x[p]));
  let n = 0;
  for (let u = 0; u < L; u++) for (let v = u + 2; v < L; v++) {
    if (u === 0 && v === L - 1) continue;
    const a = loop[u], b = loop[u + 1], c = loop[v], d = loop[(v + 1) % L];
    if (o(a, b, c) * o(a, b, d) <= 0 && o(c, d, a) * o(c, d, b) <= 0) n++;
  }
  return n;
}

/** Every closed loop of W beads, each as bead indices in `next` order. */
function loops(w: FoldWorld): number[][] {
  const s = w.snapshot(), seen = new Uint8Array(s.n), out: number[][] = [];
  for (let i = 0; i < s.n; i++) if (s.mat[i] === W && !seen[i]) {
    const l: number[] = [];
    let k = i;
    do { seen[k] = 1; l.push(k); k = s.next[k]; } while (k !== i && l.length <= s.n);
    out.push(l);
  }
  return out;
}

/** How many loops enclose (px, py). */
function enclosing(w: FoldWorld, ls: number[][], px: number, py: number): number {
  let n = 0;
  for (const l of ls) if (inside(w, l, px, py)) n++;
  return n;
}

/** Pairs of wall bonds anywhere in the dish that touch without sharing a bead. */
function wallCrossings(w: FoldWorld): number {
  const { x, y, mat, next, n: hi } = w.snapshot(), a: number[] = [];
  for (let i = 0; i < hi; i++) if (mat[i] === W) a.push(i);
  const o = (p: number, q: number, r: number) => Math.sign((x[q] - x[p]) * (y[r] - y[p]) - (y[q] - y[p]) * (x[r] - x[p]));
  let n = 0;
  for (let u = 0; u < a.length; u++) for (let v = u + 1; v < a.length; v++) {
    const p0 = a[u], p1 = next[p0], q0 = a[v], q1 = next[q0];
    if (p0 === q1 || p1 === q0 || p1 === q1) continue;
    if (Math.max(x[p0], x[p1]) < Math.min(x[q0], x[q1]) || Math.max(x[q0], x[q1]) < Math.min(x[p0], x[p1])) continue;
    if (Math.max(y[p0], y[p1]) < Math.min(y[q0], y[q1]) || Math.max(y[q0], y[q1]) < Math.min(y[p0], y[p1])) continue;
    if (o(p0, p1, q0) * o(p0, p1, q1) <= 0 && o(q0, q1, p0) * o(q0, q1, p1) <= 0) n++;
  }
  return n;
}

/** Every rule on: fibers, pinch and rupture at their starting dials (starts and tips sped up so a short run sees
 *  them), growth, decay, mutation, patchy light, diffusion. A founder body with hair and strut bytes, and a tiny
 *  over-stuffed loop beside it that bursts. */
function allOn(seed: number, over: Partial<Params> = {}): FoldWorld {
  const w = new FoldWorld(seed, {
    ...FIBER_DIALS, kHair: 0.002, kStrut: 0.002, kTip: 0.03,
    W: 96, H: 96, needA: 1, kWall: 0.003, kGrain: 0.006, kdGrain: 0.002, kdWall: 0.001, mut: 0.05,
    kLight: 0.01, lightPatches: 2, patchR: 30, ...over,
  });
  w.addLoop(40, 48, 14, [200, 150, 64, 160, 160, 128, 128, 128]);
  w.addGrains(40, 48, 11, 150, A);
  w.addGrains(40, 48, 11, 40, B);
  w.addLoop(78, 48, 4, [0, 0, 0, 0, 0, 128, 128, 128]);
  w.addGrains(78, 48, 3.5, 80, A);
  w.scatterFood(4000);
  w.scatterWaste(1000);
  return w;
}

/** The scenes whose digests were recorded on the S2 kernel before fibers, pinch, rupture and the neutral twin were
 *  added (2026-12-15): with the new dials off they must not move, so earlier runs stay reproducible. */
function pinScene(over: Partial<Params> = {}): FoldWorld {
  const w = new FoldWorld(21, {
    W: 96, H: 96, needA: 1, kWall: 0.005, kGrain: 0.01, kdGrain: 0.002, kdWall: 0.001, mut: 0.05,
    kLight: 0.01, lightPatches: 2, patchR: 30, c0Max: 0.2, ...over,
  });
  w.addLoop(48, 48, 16, [200, 200, 64, 0, 0, 128, 160, 128]);
  w.addGrains(48, 48, 12, 200, A); w.addGrains(48, 48, 12, 60, B);
  w.scatterFood(3000); w.scatterWaste(1000);
  for (let t = 0; t < 300; t++) w.tick();
  return w;
}
function pinFine(): FoldWorld {
  const w = new FoldWorld(4, FoldWorld.rescale({ ...DEFAULTS, W: 64, H: 64, needA: 0, kWall: 0.01, kGrain: 0 }, 0.5));
  w.addLoop(32, 32, 10, [255, 0, 0, 0, 0, 100, 128, 128]);
  w.scatterFood(2000);
  for (let t = 0; t < 300; t++) w.tick();
  return w;
}
/** Every fiber rule on, recorded before hair thrust, self-shading and the mutation mask were added (2026-12-15). */
function pinFibers(over: Partial<Params> = {}): FoldWorld {
  const w = allOn(11, over);
  for (let t = 0; t < 300; t++) w.tick();
  return w;
}
const OFF: Partial<Params> = { thrust: 0, kShade: 0, shadeN0: 4, shadeFloor: 0.1, mutMask: 255 };

describe('fold kernel', () => {
  it('keeps the S2 kernel bit for bit with the new rules off (digests pinned before they were added)', () => {
    expect(pinScene().digest()).toBe('e9aaa00f');
    expect(pinFine().digest()).toBe('c21008e2');
  }, 60_000);

  it('keeps the fiber kernel bit for bit with thrust, shade and the mutation mask off, by default or set explicitly', () => {
    const fib = pinFibers();
    expect(fib.events.hairs).toBeGreaterThan(0);
    expect(fib.digest()).toBe('b197a193');
    expect(pinFibers(OFF).digest()).toBe('b197a193');
    expect(pinScene(OFF).digest()).toBe('e9aaa00f');
    // wear at sharp bends, off explicitly, and on with a free turn no bead can exceed (turn2 <= 4): the same one draw
    // per W bead against the same kdWall
    expect(pinScene({ kdBend: 0, bendFree: 0.5 }).digest()).toBe('e9aaa00f');
    expect(pinFibers({ kdBend: 0, bendFree: 0.5 }).digest()).toBe('b197a193');
    expect(pinScene({ kdBend: 0.5, bendFree: 4 }).digest()).toBe('e9aaa00f');
    expect(pinFibers({ kdBend: 0.5, bendFree: 4 }).digest()).toBe('b197a193');
  }, 60_000);

  it('is deterministic: same seed same digest, other seed differs', () => {
    const a = live(5), b = live(5), c = live(6);
    for (let t = 0; t < 400; t++) { a.tick(); b.tick(); c.tick(); }
    expect(a.digest()).toBe(b.digest());
    expect(a.digest()).not.toBe(c.digest());
    expect(a.events.inserts).toBeGreaterThan(0);
    expect(a.events.grainsMade).toBeGreaterThan(0);
    expect(a.events.grainDeaths).toBeGreaterThan(0);
    expect(a.events.wallDeaths).toBeGreaterThan(0);
    expect(a.events.lightUnits).toBeGreaterThan(0);
  }, 120_000);

  it('keeps matter exact at every tick with growth, decay, light and diffusion on', () => {
    const w = live(7, { lightPatches: 0 });
    const m0 = w.matter();
    let bad = -1;
    for (let t = 0; t < 1500; t++) { w.tick(); if (w.matter() !== m0 && bad < 0) bad = t; }
    expect(bad).toBe(-1);
    expect(w.events.inserts).toBeGreaterThan(0);
    expect(w.events.grainsMade).toBeGreaterThan(0);
    expect(w.events.grainDeaths).toBeGreaterThan(0);
    expect(w.events.wallDeaths).toBeGreaterThan(0);
    expect(w.events.lightUnits).toBeGreaterThan(0);
  }, 120_000);

  it.each([
    ['at l0 = 2', 1, GENES, 1500],
    // half the bead spacing (contact skips the next bonds out too) with the floppiest wall
    ['at l0 = 1, kb byte 0', 0.5, [200, 200, 64, 0, 0, 0, 128, 128], 800],
  ] as const)('never lets a grain out of a growing wall %s', (_, factor, genes, steps) => {
    const w = new FoldWorld(3, FoldWorld.rescale({ ...DEFAULTS, W: 96, H: 96, needA: 1, kWall: 0.004, kGrain: 0.01 }, factor));
    const first = w.addLoop(48, 48, 16.5, genes);
    w.addGrains(48, 48, 14.8, 300, A);
    w.scatterFood(4000);
    const beads0 = w.nWall;
    const check = () => {
      const s = w.snapshot(), loop = ring(w, first);
      let out = 0, grains = 0;
      for (let i = 0; i < s.n; i++) if (s.mat[i] === A || s.mat[i] === B) { grains++; if (!inside(w, loop, s.x[i], s.y[i])) out++; }
      expect(loop.length).toBe(w.nWall);
      expect(grains).toBe(w.nGrain);
      expect(crossings(w, loop)).toBe(0);
      expect(out).toBe(0);
    };
    check();
    for (let t = 1; t <= steps; t++) { w.tick(); if (t % 100 === 0) check(); }
    expect(w.nWall).toBeGreaterThan(beads0 + 10);
    expect(w.events.grainsMade).toBeGreaterThan(0);
  }, 120_000);

  it('rescales the dials for half the bead spacing (kb, kbP x 8; ks, kHinge x 2; wall eps, wCore, c0Max, l0 x 1/2; maxChain x 2)', () => {
    const base = { ...DEFAULTS, ...FIBER_DIALS, c0Max: 0.3 }, r = FoldWorld.rescale(base, 0.5);
    expect(r.kbMin).toBeCloseTo(base.kbMin * 8, 12);
    expect(r.kbMax).toBeCloseTo(base.kbMax * 8, 12);
    expect(r.kbP).toBeCloseTo(base.kbP * 8, 12);
    expect(r.ks).toBeCloseTo(base.ks * 2, 12);
    expect(r.kHinge).toBeCloseTo(base.kHinge * 2, 12);
    expect(r.l0).toBeCloseTo(base.l0 * 0.5, 12);
    expect(r.wCore).toBeCloseTo(base.wCore * 0.5, 12);
    // the preferred radius l0 / c0 stays put
    expect(r.c0Max).toBeCloseTo(base.c0Max * 0.5, 12);
    expect(r.maxChain).toBe(base.maxChain * 2);
    for (const m of [A, B, P]) {
      expect(r.eps[W * 4 + m]).toBeCloseTo(base.eps[W * 4 + m] * 0.5, 12);
      expect(r.eps[m * 4 + W]).toBeCloseTo(base.eps[m * 4 + W] * 0.5, 12);
    }
    // everything else is untouched, and DEFAULTS itself is not changed
    expect(r.eps[A * 4 + A]).toBe(base.eps[A * 4 + A]);
    expect(r.eps[P * 4 + P]).toBe(base.eps[P * 4 + P]);
    expect(DEFAULTS.eps[W * 4 + A]).toBe(0.5);
    for (const k of ['rp', 'rw', 'sigma', 'pOut', 'kRep', 'kWall', 'kGrain', 'kHair', 'kStrut', 'kTip', 'kdFiber', 'sBurst', 'minArea',
      'thrust', 'kShade', 'shadeN0', 'shadeFloor', 'mutMask'] as const) expect(r[k]).toBe(base[k]);
  });

  it('grows a wall only with company (needA = 2 and no grains: never; needA = 0: yes)', () => {
    const grow = (needA: number) => {
      const w = new FoldWorld(9, { W: 64, H: 64, needA, kWall: 0.05, kGrain: 0 });
      w.addLoop(32, 32, 10, [255, 0, 0, 0, 0, 128, 128, 128]);
      w.scatterFood(2000);
      const n0 = w.nWall;
      for (let t = 0; t < 300; t++) w.tick();
      return w.nWall - n0;
    };
    expect(grow(2)).toBe(0);
    expect(grow(0)).toBeGreaterThan(0);
  }, 60_000);

  it('hands out consistent snapshot arrays', () => {
    const w = live(11);
    for (let t = 0; t < 300; t++) w.tick();
    const s = w.snapshot();
    expect(s.x).toBe(w.x); // a view, not a copy
    expect(s.genes.length).toBeGreaterThanOrEqual(s.n * G);
    let walls = 0, grains = 0, dead = 0;
    for (let i = 0; i < s.n; i++) {
      const m = s.mat[i];
      if (m === W) {
        walls++;
        expect(s.prev[s.next[i]]).toBe(i);
        expect(s.next[s.prev[i]]).toBe(i);
        expect(s.mat[s.next[i]]).toBe(W);
      } else if (m === A || m === B) {
        grains++;
        expect(s.next[i]).toBe(-1); expect(s.prev[i]).toBe(-1);
      } else {
        expect(m).toBe(DEAD);
        dead++;
      }
      expect(s.side[i]).toBe(-1); expect(s.sideDir[i]).toBe(0);
    }
    expect(walls).toBe(w.nWall);
    expect(grains).toBe(w.nGrain);
    expect(dead).toBeGreaterThan(0);
  }, 60_000);

  it('keeps matter exact at every tick, and grains and P beads on their side of every wall, with every rule on (2,000 ticks)', () => {
    const w = allOn(31), m0 = w.matter(), fails: string[] = [];
    let badMatter = -1, breaks = 0, prevMat = new Int8Array(0), prevCnt = new Int32Array(0), prevRoot = new Uint8Array(0);
    for (let t = 1; t <= 2000; t++) {
      w.tick();
      if (w.matter() !== m0 && badMatter < 0) badMatter = t;
      // how many loops enclose each grain and P bead; nothing but a root (through its own W bead's bonds) may change
      // that count, except when a loop ruptures or dissolves. A slot alive at two checks in a row is one particle
      // (a freed slot is reused from the next step on).
      const s = w.snapshot(), ls = loops(w), loopOf = new Map<number, number[]>(), n = s.n, cnt = new Int32Array(n).fill(-1), root = new Uint8Array(n);
      for (const l of ls) for (const i of l) loopOf.set(i, l);
      for (let i = 0; i < n; i++) {
        const m = s.mat[i];
        if (m === A || m === B || m === P) cnt[i] = enclosing(w, ls, s.x[i], s.y[i]);
        if (m === P && s.side[i] >= 0) root[i] = 1;
      }
      const b = w.events.bursts + w.events.loopsDissolved;
      if (b === breaks) for (let i = 0; i < n; i++) {
        if (cnt[i] < 0) continue;
        const same = i < prevMat.length && prevMat[i] === s.mat[i];
        if (same) { if (!root[i] && !prevRoot[i] && cnt[i] !== prevCnt[i]) fails.push(`t${t} slot ${i} mat ${s.mat[i]}: ${prevCnt[i]} -> ${cnt[i]} loops`); }
        else if (s.mat[i] === P && s.prev[i] >= 0) { if (cnt[i] !== cnt[s.prev[i]]) fails.push(`t${t} new P ${i} not on its parent's side`); }
        else if (root[i]) {
          const inOwn = inside(w, loopOf.get(s.side[i])!, s.x[i], s.y[i]);
          if (inOwn !== s.sideDir[i] < 0) fails.push(`t${t} new root ${i} (sideDir ${s.sideDir[i]}) on the wrong face`);
        }
      }
      breaks = b; prevMat = s.mat.slice(0, n); prevCnt = cnt; prevRoot = root;
      if (t % 50 === 0) expect(wallCrossings(w)).toBe(0);
    }
    expect(badMatter).toBe(-1);
    expect(fails.slice(0, 10)).toEqual([]);
    const e = w.events;
    for (const k of ['inserts', 'grainsMade', 'grainDeaths', 'wallDeaths', 'lightUnits', 'hairs', 'struts', 'tips', 'fiberDeaths', 'pinches', 'bursts'] as const) expect(e[k], k).toBeGreaterThan(0);
  }, 120_000);

  it('is deterministic with every rule on', () => {
    const a = allOn(8), b = allOn(8), c = allOn(9);
    for (let t = 0; t < 1000; t++) { a.tick(); b.tick(); c.tick(); }
    expect(a.digest()).toBe(b.digest());
    expect(a.digest()).not.toBe(c.digest());
    expect(a.nFiber).toBeGreaterThan(0);
    expect(a.events.bursts).toBeGreaterThan(0);
    expect(a.events.pinches).toBeGreaterThan(0);
  }, 120_000);

  /** Rooted chains of the loop through `first` and where their tips are: [beads, tip inside the loop]. */
  function chains(w: FoldWorld, first: number): [number, boolean][] {
    const s = w.snapshot(), loop = ring(w, first), out: [number, boolean][] = [];
    for (const i of loop) {
      const r = s.side[i];
      if (r < 0) continue;
      let k = r, n = 1;
      while (s.next[k] >= 0) { k = s.next[k]; n++; }
      out.push([n, inside(w, loop, s.x[k], s.y[k])]);
    }
    return out;
  }

  it.each([
    ['hairs grow outside', G_HAIR, 200, false],
    ['struts grow inside', G_STRUT, 120, true],
  ] as const)('%s', (_, byte, grains, wantInside) => {
    const genes = [0, 0, 0, 0, 0, 128, 128, 128];
    genes[byte] = 255;
    const w = new FoldWorld(3, { ...FIBER_DIALS, W: 80, H: 80, needA: 1, kWall: 0, kGrain: 0, kdFiber: 0, pinch: false, kHair: 0.002, kStrut: 0.002, kTip: 0.02 });
    const first = w.addLoop(40, 40, 14, genes);
    w.addGrains(40, 40, 12, grains, A);
    w.scatterFood(6000);
    const m0 = w.matter();
    for (let t = 0; t < 1500; t++) w.tick();
    expect(w.matter()).toBe(m0);
    const long = chains(w, first).filter(([n]) => n >= 4);
    expect(long.length).toBeGreaterThanOrEqual(5);
    for (const [, tipIn] of long) expect(tipIn).toBe(wantInside);
    // and none of the other kind
    expect(wantInside ? w.events.hairs : w.events.struts).toBe(0);
  }, 60_000);

  it('stops grains and P beads at the wall by the crossing check alone (no bond push, strong noise)', () => {
    const w = new FoldWorld(6, { ...FIBER_DIALS, W: 64, H: 64, kp: 0, partNoise: 0.45, needA: 0, kWall: 0, kGrain: 0, kdFiber: 0, pinch: false, kHair: 0.01, kStrut: 0, kTip: 0.05 });
    const first = w.addLoop(32, 32, 12, [0, 0, 0, 255, 0, 128, 128, 128]);
    w.addGrains(32, 32, 10, 120, A);
    w.scatterFood(4000);
    let bad = 0;
    for (let t = 1; t <= 1000; t++) {
      w.tick();
      if (t % 10) continue;
      const s = w.snapshot(), loop = ring(w, first);
      for (let i = 0; i < s.n; i++) {
        if (s.mat[i] === A && !inside(w, loop, s.x[i], s.y[i])) bad++;
        if (s.mat[i] === P && s.side[i] < 0 && inside(w, loop, s.x[i], s.y[i])) bad++;
      }
    }
    expect(bad).toBe(0);
    expect(w.nFiber).toBeGreaterThan(20);
    expect(w.events.rejectedMoves).toBeGreaterThan(0);
  }, 60_000);

  it('never makes a P bead when the hair and strut bytes are 0', () => {
    const w = allOn(12, { mut: 0 });
    const s = w.snapshot();
    for (let i = 0; i < s.n; i++) if (s.mat[i] === W) { s.genes[i * G + G_HAIR] = 0; s.genes[i * G + G_STRUT] = 0; }
    let most = 0;
    for (let t = 0; t < 500; t++) { w.tick(); most = Math.max(most, w.nFiber); }
    expect(most).toBe(0);
    expect(w.events.hairs + w.events.struts + w.events.tips).toBe(0);
    expect(w.events.inserts).toBeGreaterThan(0);
  }, 60_000);

  /** A dumbbell: two round lobes of radius R joined by a neck whose walls are 2 h apart, traced counter-clockwise
   *  (interior on the left) and resampled to about l0 spacing. Returns its first bead. */
  function dumbbell(w: FoldWorld, cx: number, cy: number, d: number, R: number, h: number, genes: number[]): number {
    const pts: [number, number][] = [], a = Math.asin(h / R), k = Math.sqrt(R * R - h * h), xl = cx - d + k, xr = cx + d - k;
    const arc = (ox: number, t0: number, t1: number) => { for (let s = 0; s < 400; s++) { const t = t0 + ((t1 - t0) * s) / 400; pts.push([ox + R * Math.cos(t), cy + R * Math.sin(t)]); } };
    const line = (x0: number, x1: number, yy: number) => { for (let s = 0; s < 100; s++) pts.push([x0 + ((x1 - x0) * s) / 100, yy]); };
    arc(cx + d, Math.PI + a, 3 * Math.PI - a);
    line(xr, xl, cy + h);
    arc(cx - d, a, 2 * Math.PI - a);
    line(xl, xr, cy - h);
    const cum = [0];
    for (let i = 1; i <= pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i % pts.length]; cum.push(cum[i - 1] + Math.hypot(x1 - x0, y1 - y0)); }
    const total = cum[pts.length], beads = Math.round(total / w.p.l0);
    const first = w.addLoop(cx, cy, 2, genes, beads), s = w.snapshot();
    let i = first, seg = 0;
    for (let b = 0; b < beads; b++, i = s.next[i]) {
      const at = (total * b) / beads;
      while (cum[seg + 1] < at) seg++;
      const [x0, y0] = pts[seg], [x1, y1] = pts[(seg + 1) % pts.length], f = (at - cum[seg]) / (cum[seg + 1] - cum[seg]);
      s.x[i] = x0 + f * (x1 - x0); s.y[i] = y0 + f * (y1 - y0);
    }
    return first;
  }

  it('pinches a dumbbell into two loops, each keeping its own grains', () => {
    const w = new FoldWorld(4, { ...DEFAULTS, W: 96, H: 64, pinch: true, needA: 1, kWall: 0.002, kGrain: 0 });
    dumbbell(w, 48, 32, 12, 9, 0.45, [255, 0, 0, 0, 0, 128, 128, 128]);
    w.addGrains(36, 32, 6.5, 60, A);
    w.addGrains(60, 32, 6.5, 60, B);
    w.scatterFood(3000);
    const m0 = w.matter();
    expect(loops(w).length).toBe(1);
    for (let t = 0; t < 300; t++) w.tick();
    expect(w.events.pinches).toBeGreaterThanOrEqual(1);
    expect(w.events.inserts).toBeGreaterThan(0);
    expect(w.matter()).toBe(m0);
    const ls = loops(w), s = w.snapshot();
    expect(ls.length).toBe(2);
    expect(wallCrossings(w)).toBe(0);
    const left = ls.find((l) => inside(w, l, 36, 32))!, right = ls.find((l) => inside(w, l, 60, 32))!;
    expect(left).toBeDefined(); expect(right).toBeDefined(); expect(left).not.toBe(right);
    for (const l of ls) expect(l.length).toBeGreaterThanOrEqual(8);
    for (let i = 0; i < s.n; i++) {
      if (s.mat[i] !== A && s.mat[i] !== B) continue;
      expect(inside(w, s.mat[i] === A ? left : right, s.x[i], s.y[i])).toBe(true);
      expect(inside(w, s.mat[i] === A ? right : left, s.x[i], s.y[i])).toBe(false);
    }
  }, 60_000);

  it('ruptures an over-stuffed tiny loop: its beads become waste, matter unchanged', () => {
    const burst = (sBurst: number) => {
      const w = new FoldWorld(5, { W: 48, H: 48, sBurst, burstRun: 8, kWall: 0, kGrain: 0 });
      w.addLoop(24, 24, 4, [0, 0, 0, 0, 0, 128, 128, 128]);
      w.addGrains(24, 24, 3.5, 80, A);
      const m0 = w.matter(), beads = w.nWall;
      for (let t = 0; t < 200; t++) w.tick();
      let waste = 0;
      for (const v of w.waste) waste += v;
      expect(w.matter()).toBe(m0);
      return { w, beads, waste };
    };
    const on = burst(0.25);
    expect(on.w.events.bursts).toBe(1);
    expect(on.w.nWall).toBe(0);
    expect(on.waste).toBe(on.beads);
    expect(on.w.events.burstBeads).toBe(on.beads);
    expect(on.w.nGrain).toBe(80);
    const off = burst(0);
    expect(off.w.nWall).toBe(off.beads);
    expect(off.waste).toBe(0);
  }, 60_000);

  it('reads the neutral twin\'s bytes instead of the bead\'s, and still carries and mutates the bead\'s', () => {
    const grow = (neutralGenes: number[] | null, bytes: number[], mut: number) => {
      const w = new FoldWorld(9, { W: 64, H: 64, needA: 0, kWall: 0.05, kGrain: 0, mut, neutralGenes });
      w.addLoop(32, 32, 10, bytes);
      w.scatterFood(2000);
      const n0 = w.nWall;
      for (let t = 0; t < 300; t++) w.tick();
      return { w, grew: w.nWall - n0 };
    };
    const none = [0, 0, 0, 0, 0, 128, 128, 128], all = [255, 0, 0, 0, 0, 128, 128, 128];
    expect(grow(null, none, 0.3).grew).toBe(0);
    const twin = grow(all, none, 0.3);
    expect(twin.grew).toBeGreaterThan(20);
    const s = twin.w.snapshot();
    let moved = 0;
    for (let i = 0; i < s.n; i++) if (s.mat[i] === W && s.genes[i * G + G_WALL] > 0) moved++;
    expect(moved).toBeGreaterThan(0);
    // the same bytes read from either place draw the same numbers in the same order
    expect(grow(all, all, 0).w.digest()).toBe(grow(null, all, 0).w.digest());
  }, 60_000);

  it('hands out consistent fiber links (side and sideDir both ways, chains through next / prev)', () => {
    const w = allOn(11);
    for (let t = 0; t < 800; t++) w.tick();
    const s = w.snapshot();
    let walls = 0, grains = 0, fibers = 0, roots = 0, rootless = 0;
    for (let i = 0; i < s.n; i++) {
      const m = s.mat[i], sd = s.side[i];
      if (m === W) {
        walls++;
        expect(s.sideDir[i]).toBe(0);
        expect(s.prev[s.next[i]]).toBe(i);
        if (sd >= 0) { expect(s.mat[sd]).toBe(P); expect(s.side[sd]).toBe(i); }
      } else if (m === P) {
        fibers++;
        if (s.next[i] >= 0) { expect(s.mat[s.next[i]]).toBe(P); expect(s.prev[s.next[i]]).toBe(i); }
        if (s.prev[i] >= 0) { expect(s.mat[s.prev[i]]).toBe(P); expect(s.next[s.prev[i]]).toBe(i); }
        if (sd >= 0) {
          roots++;
          expect(s.mat[sd]).toBe(W); expect(s.side[sd]).toBe(i); expect(s.prev[i]).toBe(-1);
          expect(Math.abs(s.sideDir[i])).toBe(1);
        } else {
          expect(s.sideDir[i]).toBe(0);
          if (s.prev[i] < 0) rootless++;
        }
      } else {
        if (m === A || m === B) grains++; else expect(m).toBe(DEAD);
        expect(sd).toBe(-1); expect(s.sideDir[i]).toBe(0);
      }
    }
    expect([walls, grains, fibers]).toEqual([w.nWall, w.nGrain, w.nFiber]);
    expect(roots).toBeGreaterThan(0);
    expect(rootless).toBeGreaterThan(0);
  }, 60_000);

  it('rejects out-of-range thrust, shade and mask dials', () => {
    expect(() => new FoldWorld(1, { thrust: -0.1 })).toThrow();
    expect(() => new FoldWorld(1, { kShade: 1, shadeFloor: 1.5 })).toThrow();
    expect(() => new FoldWorld(1, { kShade: 1, shadeN0: 0 })).toThrow();
    expect(() => new FoldWorld(1, { mutMask: 256 })).toThrow();
    expect(() => new FoldWorld(1, { mutMask: 1.5 })).toThrow();
    expect(() => new FoldWorld(1, { kdBend: -0.1 })).toThrow();
    expect(() => new FoldWorld(1, { kdBend: Infinity })).toThrow();
    expect(() => new FoldWorld(1, { kdBend: NaN })).toThrow();
    expect(() => new FoldWorld(1, { bendFree: -0.1 })).toThrow();
  });

  it('pushes a body away from its one hair under thrust, and not without it', () => {
    const run = (thrust: number, strut = false) => {
      const w = new FoldWorld(3, { W: 64, H: 64, needA: 0, kWall: 0, kGrain: 0, kHair: strut ? 0 : 1, kStrut: strut ? 1 : 0, kTip: 0, thrust });
      const first = w.addLoop(32, 32, 6, [0, 0, 0, 0, 0, 128, 128, 128]), s = w.snapshot();
      // one hair (or strut), on the bead at (38, 32), pointing +x (-x): the only bead with the byte and the only food
      s.genes[first * G + (strut ? G_STRUT : G_HAIR)] = 255;
      w.food[w.cellOf(s.x[first], s.y[first])] = 1;
      const centroid = () => { let cx = 0, cy = 0; for (let i = 0; i < s.n; i++) if (s.mat[i] === W) { cx += s.x[i]; cy += s.y[i]; } return [cx / w.nWall, cy / w.nWall]; };
      const m0 = w.matter(), [x0, y0] = centroid();
      let bad = 0;
      for (let t = 0; t < 400; t++) { w.tick(); if (w.matter() !== m0) bad++; }
      const [x1, y1] = centroid();
      expect(bad).toBe(0);
      expect(strut ? w.events.struts : w.events.hairs).toBe(1);
      expect(w.nFiber).toBe(1);
      return { dx: x1 - x0, dy: y1 - y0, digest: w.digest() };
    };
    const on = run(0.05), off = run(0);
    // seed 3: on moves about -0.64 in x, off about 0.05
    expect(on.dx).toBeLessThan(-0.4);
    expect(Math.abs(on.dy)).toBeLessThan(0.25);
    expect(Math.abs(off.dx)).toBeLessThan(0.2);
    expect(Math.abs(off.dy)).toBeLessThan(0.2);
    expect(run(0.05).digest).toBe(on.digest);
    // a strut does not push
    expect(run(0.05, true).digest).toBe(run(0, true).digest);
  }, 60_000);

  it('keeps matter exact with self-shading under drifting light patches', () => {
    const shaded = allOn(11, { kShade: 1 }), plain = allOn(11);
    const m0 = shaded.matter();
    let bad = 0;
    for (let t = 0; t < 200; t++) { shaded.tick(); plain.tick(); if (shaded.matter() !== m0) bad++; }
    expect(bad).toBe(0);
    expect(shaded.events.lightUnits).toBeGreaterThan(0);
    expect(shaded.digest()).not.toBe(plain.digest());
  }, 60_000);

  it('shades light where particles crowd: less food per waste unit in crowded cells, matter exact', () => {
    const run = (kShade: number) => {
      const w = new FoldWorld(8, { W: 64, H: 64, kWall: 0, kGrain: 0, kLight: 0.002, dFood: 0, dWaste: 0, kShade });
      w.addGrains(32, 32, 5, 150, A);
      w.waste.fill(20);
      const m0 = w.matter();
      let bad = 0;
      for (let t = 0; t < 300; t++) { w.tick(); if (w.matter() !== m0) bad++; }
      expect(bad).toBe(0);
      // without diffusion a cell's food is what light made there out of its own 20 waste units
      let crowd = 0, nCrowd = 0, empty = 0, nEmpty = 0;
      for (let gy = 0; gy < w.gh; gy++) for (let gx = 0; gx < w.gw; gx++) {
        const d = Math.hypot((gx + 0.5) * w.p.cell - 32, (gy + 0.5) * w.p.cell - 32), c = gy * w.gw + gx;
        if (d < 3) { crowd += w.food[c]; nCrowd += 20; } else if (d > 16) { empty += w.food[c]; nEmpty += 20; }
      }
      return { crowd: crowd / nCrowd, empty: empty / nEmpty };
    };
    const shaded = run(1), plain = run(0);
    expect(shaded.crowd).toBeLessThan(0.6 * shaded.empty);
    expect(Math.abs(plain.crowd - plain.empty)).toBeLessThan(0.15);
    expect(shaded.empty).toBeGreaterThan(0.3);
  }, 60_000);

  it('never shifts a byte masked out of mutMask, and a masked run takes the same draws', () => {
    const grow = (mutMask: number) => {
      const w = new FoldWorld(9, { W: 64, H: 64, needA: 0, kWall: 0.05, kGrain: 0, mut: 0.5, mutMask });
      w.addLoop(32, 32, 10, [255, 77, 100, 0, 0, 128, 128, 128]);
      w.scatterFood(2000);
      const n0 = w.nWall;
      for (let t = 0; t < 300; t++) w.tick();
      expect(w.nWall).toBeGreaterThan(n0 + 20);
      return w;
    };
    const w = grow(0xff & ~3), s = w.snapshot();
    let varied = 0;
    for (let i = 0; i < s.n; i++) if (s.mat[i] === W) {
      expect(s.genes[i * G]).toBe(255); expect(s.genes[i * G + 1]).toBe(77);
      if (s.genes[i * G + 2] !== 100 || s.genes[i * G + 7] !== 128) varied++;
    }
    expect(varied).toBeGreaterThan(0);
    // byte 7 is read by nothing: masking it changes only byte 7, bead for bead
    const a = grow(255), b = grow(127), sa = a.snapshot(), sb = b.snapshot();
    let moved = 0;
    for (let i = 0; i < sa.n; i++) if (sa.mat[i] === W) { if (sa.genes[i * G + 7] !== 128) moved++; sa.genes[i * G + 7] = 128; }
    for (let i = 0; i < sb.n; i++) if (sb.mat[i] === W) expect(sb.genes[i * G + 7]).toBe(128);
    expect(moved).toBeGreaterThan(0);
    expect(a.digest()).toBe(b.digest());
  }, 60_000);

  it('wears walls at sharp bends only: a square loses beads at its corners, a round loop none, matter exact', () => {
    /** turn2 of every live W bead: |u2 - u1|^2 of its two unit bond vectors. */
    const turns = (w: FoldWorld) => {
      const s = w.snapshot(), t = new Map<number, number>();
      for (let i = 0; i < s.n; i++) if (s.mat[i] === W) {
        const q = s.prev[i], j = s.next[i];
        const ax = s.x[i] - s.x[q], ay = s.y[i] - s.y[q], bx = s.x[j] - s.x[i], by = s.y[j] - s.y[i];
        const l1 = Math.hypot(ax, ay), l2 = Math.hypot(bx, by);
        t.set(i, (bx / l2 - ax / l1) ** 2 + (by / l2 - ay / l1) ** 2);
      }
      return t;
    };
    const run = (kdBend: number) => {
      const w = new FoldWorld(5, { W: 128, H: 128, needA: 0, kWall: 0, kGrain: 0, pOut: 0, kdWall: 0, kdBend, bendFree: 0.5 });
      // two soft squares, 10 bonds a side at rest spacing (corners turn 90 degrees, turn2 2; sides straight), and a
      // round loop of 63 beads (turn2 about 0.01 at rest, up to about 0.1 with bead noise)
      const s = w.snapshot();
      for (const cy of [34, 94]) {
        let i = w.addLoop(36, cy, 10, [0, 0, 0, 0, 0, 0, 128, 128], 40);
        for (let k = 0; k < 40; k++, i = s.next[i]) {
          const f = (k % 10) * 2 - 10, [px, py] = [[10, f], [-f, 10], [-10, -f], [f, -10]][Math.floor(k / 10)];
          s.x[i] = 36 + px; s.y[i] = cy + py;
        }
      }
      const round = w.addLoop(92, 64, 20, [0, 0, 0, 0, 0, 0, 128, 128]), roundBeads = new Set(ring(w, round));
      const m0 = w.matter();
      let bad = 0, sharp = 0, dead = 0, roundDead = 0, roundMax = 0;
      for (let t = 0; t < 400; t++) {
        const before = turns(w);
        for (const b of roundBeads) roundMax = Math.max(roundMax, before.get(b) ?? 0);
        w.tick();
        if (w.matter() !== m0) bad++;
        for (const [b, tb] of before) if (s.mat[b] !== W) { dead++; if (tb > 0.5) sharp++; if (roundBeads.has(b)) roundDead++; }
      }
      return { w, bad, sharp, dead, roundDead, roundMax };
    };
    const on = run(0.05);
    expect(on.bad).toBe(0);
    expect(on.w.events.loopsDissolved).toBe(0);
    // seed 5: the 8 corners die, all of them, and the rounded corners left behind (turn2 under 0.5) last
    expect(on.dead).toBeGreaterThanOrEqual(6);
    expect(on.w.events.bendDeaths).toBe(on.dead);
    expect(on.w.events.wallDeaths).toBe(on.dead);
    // every death was a bead turning more than bendFree just before its step (8 corners among 143 beads)
    expect(on.sharp).toBe(on.dead);
    expect(on.roundMax).toBeLessThan(0.5);
    expect(on.roundDead).toBe(0);
    expect(run(0.05).w.digest()).toBe(on.w.digest());
    // off: nothing dies, no wear counter
    const off = run(0);
    expect(off.dead).toBe(0);
    expect(off.w.events.bendDeaths).toBeUndefined();
  }, 60_000);
});
