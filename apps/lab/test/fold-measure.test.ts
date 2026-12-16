import { describe, expect, it } from 'vitest';
import {
  bDomains, beadOwner, census, excursions, fibers, findLoops, grainsOf, insideLoop, layering, loopShape, lumens,
  sorting, type Loop,
} from '../src/fold/measure.ts';
import { A, B, DEAD, G, P, W, type Snapshot } from '../src/fold/types.ts';

// Synthetic snapshots built by hand (Amendment 1): no kernel involved.

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng: () => number): number {
  const u = Math.max(rng(), 1e-12), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const L0 = 2;

class Builder {
  x: number[] = []; y: number[] = []; mat: number[] = []; next: number[] = []; prev: number[] = [];
  side: number[] = []; sideDir: number[] = []; genes: number[] = [];

  add(m: number, x: number, y: number, gene = 0): number {
    const i = this.x.length;
    this.x.push(x); this.y.push(y); this.mat.push(m); this.next.push(-1); this.prev.push(-1);
    this.side.push(-1); this.sideDir.push(0);
    for (let g = 0; g < G; g++) this.genes.push(gene === 0 ? 0 : (gene + g) & 255);
    return i;
  }

  /** Chain beads in order; closed joins the last to the first. */
  link(ids: number[], closed: boolean): void {
    for (let q = 0; q + 1 < ids.length; q++) { this.next[ids[q]] = ids[q + 1]; this.prev[ids[q + 1]] = ids[q]; }
    if (closed) { this.next[ids[ids.length - 1]] = ids[0]; this.prev[ids[0]] = ids[ids.length - 1]; }
  }

  ring(pts: [number, number][], gene = 0): number[] {
    const ids = pts.map(([x, y]) => this.add(W, x, y, gene));
    this.link(ids, true);
    return ids;
  }

  build(extraDead = 0): Snapshot {
    for (let d = 0; d < extraDead; d++) {
      const i = this.add(DEAD, 1e6, 1e6);
      this.next[i] = 0; this.prev[i] = 0; // garbage links on dead slots must be ignored
    }
    const n = this.x.length;
    const gw = 4, gh = 4;
    const food = new Int32Array(gw * gh).fill(3), waste = new Int32Array(gw * gh).fill(1);
    return {
      step: 0, W: 400, H: 400, l0: L0, n,
      x: Float64Array.from(this.x), y: Float64Array.from(this.y), mat: Int8Array.from(this.mat),
      next: Int32Array.from(this.next), prev: Int32Array.from(this.prev), side: Int32Array.from(this.side),
      sideDir: Int8Array.from(this.sideDir), genes: Uint8Array.from(this.genes),
      cell: 100, gw, gh, food, waste,
    };
  }
}

interface RingOpts {
  R: number; amp?: number; m?: number; cx?: number; cy?: number;
  /** Bead spacing pattern: 'equal' at about l0, or 'alternate' (every other bond half length). */
  spacing?: 'equal' | 'alternate';
  jitter?: number; rng?: () => number; reverse?: boolean; phase?: number;
  /** Radius as a function of angle; overrides R, amp, m. */
  rfn?: (th: number) => number;
}

/** Beads along r = R(1 + amp·cos(m(θ − phase))), counter-clockwise (y-up), placed by arc length. */
function ringPoints(o: RingOpts): [number, number][] {
  const { R, amp = 0, m = 0, cx = 200, cy = 200, spacing = 'equal', jitter = 0, phase = 0 } = o;
  const K = 20000;
  const tx = new Float64Array(K + 1), ty = new Float64Array(K + 1), cum = new Float64Array(K + 1);
  for (let k = 0; k <= K; k++) {
    const th = (2 * Math.PI * k) / K;
    const r = o.rfn ? o.rfn(th) : R * (1 + amp * Math.cos(m * (th - phase)));
    tx[k] = cx + r * Math.cos(th); ty[k] = cy + r * Math.sin(th);
    if (k > 0) cum[k] = cum[k - 1] + Math.hypot(tx[k] - tx[k - 1], ty[k] - ty[k - 1]);
  }
  const Ltot = cum[K];
  const at: number[] = [];
  if (spacing === 'equal') {
    const nb = Math.round(Ltot / L0);
    for (let j = 0; j < nb; j++) at.push((j * Ltot) / nb);
  } else {
    const np = Math.round(Ltot / (1.5 * L0));
    const u = Ltot / (1.5 * np);
    let t = 0;
    for (let j = 0; j < np; j++) { at.push(t); at.push(t + u); t += 1.5 * u; }
  }
  const pts: [number, number][] = [];
  let k = 0;
  for (const t of at) {
    while (k < K - 1 && cum[k + 1] < t) k++;
    const f = (t - cum[k]) / (cum[k + 1] - cum[k]);
    let x = tx[k] + f * (tx[k + 1] - tx[k]), y = ty[k] + f * (ty[k + 1] - ty[k]);
    if (jitter > 0 && o.rng) { x += jitter * gauss(o.rng); y += jitter * gauss(o.rng); }
    pts.push([x, y]);
  }
  if (o.reverse) pts.reverse();
  return pts;
}

function oneRing(o: RingOpts): { s: Snapshot; loop: Loop } {
  const b = new Builder();
  b.ring(ringPoints(o));
  const s = b.build();
  const loops = findLoops(s);
  expect(loops.length).toBe(1);
  return { s, loop: loops[0] };
}

/** Hexagonal lattice points of spacing `a` inside a disc. */
function hexDisc(cx: number, cy: number, radius: number, a: number): [number, number][] {
  const out: [number, number][] = [];
  const dy = (a * Math.sqrt(3)) / 2;
  for (let r = -Math.ceil(radius / dy); r <= Math.ceil(radius / dy); r++) {
    for (let c = -Math.ceil(radius / a) - 1; c <= Math.ceil(radius / a) + 1; c++) {
      const x = cx + c * a + (r & 1 ? a / 2 : 0), y = cy + r * dy;
      if (Math.hypot(x - cx, y - cy) <= radius) out.push([x, y]);
    }
  }
  return out;
}

describe('fold measures: loops', () => {
  it('finds closed W loops, keyed by the smallest bead index, ignoring dead slots and open chains', () => {
    const b = new Builder();
    b.add(DEAD, 0, 0); // slot 0 dead
    const open = [b.add(W, 10, 10), b.add(W, 12, 10), b.add(W, 14, 10), b.add(W, 16, 10)];
    b.link(open, false);
    const r1 = b.ring(ringPoints({ R: 20, cx: 60, cy: 60 }));
    const pChain = [b.add(P, 300, 300), b.add(P, 302, 300), b.add(P, 304, 300)];
    b.link(pChain, true); // a closed ring of P beads is not a body
    const r2 = b.ring(ringPoints({ R: 15, cx: 150, cy: 60, reverse: true }));
    // A W bead whose next points into a loop (a tail) does not make a loop and does not break the loop.
    const tail = b.add(W, 60, 100);
    b.next[tail] = r1[3];
    // A loop through a dead slot is open.
    const broken = [b.add(W, 300, 10), b.add(W, 302, 10), b.add(DEAD, 302, 12), b.add(W, 300, 12)];
    b.link(broken, true);
    b.add(A, 60, 60);
    const s = b.build(5);
    const loops = findLoops(s);
    expect(loops.map((l) => l.key)).toEqual([r1[0], r2[0]]);
    expect(loops[0].beads).toEqual(r1);
    expect(loops[0].signedArea).toBeGreaterThan(0);
    expect(loops[1].signedArea).toBeLessThan(0); // reversed ring: clockwise in a y-up frame
    expect(loops[0].cx).toBeCloseTo(60, 6);
    expect(loops[1].cy).toBeCloseTo(60, 6);
    const owner = beadOwner(s, loops);
    expect(owner[r1[5]]).toBe(r1[0]);
    expect(owner[r2[2]]).toBe(r2[0]);
    expect(owner[open[1]]).toBe(-1);
    expect(owner[tail]).toBe(-1);
    expect(owner[0]).toBe(-1);
  });
});

describe('fold measures: shape (Amendment 1 synthetic loops)', () => {
  it('circle: E ~ 0, no lambda, no deep bays', () => {
    const { s, loop } = oneRing({ R: 40 });
    const sh = loopShape(s, loop);
    expect(sh.eSmooth).toBeLessThan(0.05);
    expect(Math.abs(sh.eRaw)).toBeLessThan(0.05);
    expect(sh.lambda).toBeNull();
    expect(sh.mStar).toBeNull();
    expect(sh.deepBays).toBe(0);
    expect(sh.D).toBeCloseTo(80, 0);
  });

  it('jittered circles (bead jitter 0.15·l0) at several sizes and seeds: E_smooth < 0.05, no lambda, no bays', () => {
    const tilts: number[] = [];
    for (const R of [15, 40, 120]) {
      for (const seed of [1, 2, 3]) {
        const { s, loop } = oneRing({ R, jitter: 0.15 * L0, rng: mulberry32(seed * 101 + R) });
        const sh = loopShape(s, loop);
        tilts.push(sh.foldTilt);
        expect(sh.eSmooth).toBeLessThan(0.05);
        expect(sh.lambda).toBeNull();
        expect(sh.deepBays).toBe(0);
        // Known and recorded: H3 alone reads noise as folds (what survives the low-pass is all in modes >= 3).
        // H3 means something only where the tilt clears the floor, i.e. where mStar is not null.
        expect(sh.h3).toBeGreaterThan(0.9);
      }
    }
    // The jitter's tangent tilt sits well under the 0.2 rad floor.
    expect(Math.max(...tilts)).toBeLessThan(0.1);
  });

  /** Cassini oval with foci at ±c: a waisted peanut when b/c < √2, two drops at b/c = 1. */
  const cassini = (c: number, ratio: number) => (th: number) => {
    const b4 = (c * ratio) ** 4, c4 = c ** 4;
    return Math.sqrt(c * c * Math.cos(2 * th) + Math.sqrt(b4 - c4 * Math.sin(2 * th) ** 2));
  };

  it('peanut (two lobes with a concave waist): H3 < 0.2', () => {
    for (const shape of [{ R: 0, rfn: cassini(30, 1.1) }, { R: 40, amp: 0.2, m: 2 }]) {
      const { s, loop } = oneRing(shape);
      const sh = loopShape(s, loop);
      expect(sh.h3).toBeLessThan(0.2);
      expect(sh.lambda).toBeNull();
    }
    // The Cassini b/c = 1.1 peanut really has a waist: its smoothed outline is far from round.
    const { s, loop } = oneRing({ R: 0, rfn: cassini(30, 1.1) });
    expect(loopShape(s, loop).eSmooth).toBeGreaterThan(0.15);
  });

  it('deeper peanuts exceed H3 0.2 but stay under the S2 control line of 0.40 (recorded, not an Amendment 1 bar)', () => {
    for (const shape of [{ R: 0, rfn: cassini(30, 1.05) }, { R: 40, amp: 0.3, m: 2 }]) {
      const { s, loop } = oneRing(shape);
      const sh = loopShape(s, loop);
      expect(sh.h3).toBeGreaterThan(0.2);
      expect(sh.h3).toBeLessThan(0.4);
    }
  });

  for (const m of [5, 9]) {
    for (const R of [m === 5 ? 20 : 30, 80]) {
      it(`${m}-lobed ring R=${R}: lambda within 10% of perimeter/m, H3 > 0.8`, () => {
        const { s, loop } = oneRing({ R, amp: 0.25, m, phase: 0.3 });
        expect(loop.perimeter / m).toBeGreaterThanOrEqual(12);
        const sh = loopShape(s, loop);
        expect(sh.mStar).toBe(m);
        expect(sh.lambda).not.toBeNull();
        expect(Math.abs(sh.lambda! - loop.perimeter / m) / (loop.perimeter / m)).toBeLessThan(0.1);
        expect(sh.h3).toBeGreaterThan(0.8);
        expect(sh.foldTilt).toBeGreaterThan(0.2);
      });
    }
  }

  it('5-lobed ring with unequal bead spacing (every other bond half length): lambda within 10%', () => {
    const { s, loop } = oneRing({ R: 40, amp: 0.25, m: 5, spacing: 'alternate' });
    const sh = loopShape(s, loop);
    expect(Math.abs(sh.lambda! - loop.perimeter / 5) / (loop.perimeter / 5)).toBeLessThan(0.1);
    expect(sh.h3).toBeGreaterThan(0.8);
  });

  it('deep bays: 5 for a deep 5-lobed ring, 0 for a circle; jittered 5-lobed ring still 5', () => {
    expect(loopShape(...Object.values(oneRing({ R: 40, amp: 0.35, m: 5 })) as [Snapshot, Loop]).deepBays).toBe(5);
    expect(loopShape(...Object.values(oneRing({ R: 40 })) as [Snapshot, Loop]).deepBays).toBe(0);
    const j = oneRing({ R: 40, amp: 0.35, m: 5, jitter: 0.15 * L0, rng: mulberry32(9) });
    expect(loopShape(j.s, j.loop).deepBays).toBe(5);
  });

  it('a loop and its reverse give the same shape numbers', () => {
    const f = oneRing({ R: 40, amp: 0.25, m: 7, phase: 0.1 });
    const r = oneRing({ R: 40, amp: 0.25, m: 7, phase: 0.1, reverse: true });
    const a = loopShape(f.s, f.loop), b = loopShape(r.s, r.loop);
    expect(r.loop.signedArea).toBeCloseTo(-f.loop.signedArea, 6);
    // The resample starts at a different bead, so agreement is to resampling accuracy, not bit for bit.
    expect(b.eSmooth).toBeCloseTo(a.eSmooth, 3);
    expect(b.h3).toBeCloseTo(a.h3, 3);
    expect(b.lambda!).toBeCloseTo(a.lambda!, 6);
    expect(b.mStar).toBe(a.mStar);
    expect(b.deepBays).toBe(a.deepBays);
  });
});

/** Winding number by summed angles: an independent reference for point-in-loop. */
function winding(s: Snapshot, L: Loop, x: number, y: number): number {
  let sum = 0;
  const m = L.beads.length;
  for (let q = 0; q < m; q++) {
    const i = L.beads[q], j = L.beads[(q + 1) % m];
    sum += Math.atan2(
      (s.x[i] - x) * (s.y[j] - y) - (s.y[i] - y) * (s.x[j] - x),
      (s.x[i] - x) * (s.x[j] - x) + (s.y[i] - y) * (s.y[j] - y),
    );
  }
  return Math.round(sum / (2 * Math.PI));
}

describe('fold measures: grains', () => {
  it('grainsOf agrees with a brute-force point-in-polygon check', () => {
    const b = new Builder();
    const rng = mulberry32(7);
    b.ring(ringPoints({ R: 40, amp: 0.3, m: 5, cx: 100, cy: 100 }));
    b.ring(ringPoints({ R: 30, cx: 280, cy: 120, reverse: true }));
    b.ring(ringPoints({ R: 50, amp: 0.2, m: 3, cx: 200, cy: 290 }));
    for (let k = 0; k < 6000; k++) b.add(rng() < 0.5 ? A : B, rng() * 400, rng() * 400);
    for (let k = 0; k < 20; k++) b.add(P, rng() * 400, rng() * 400); // fibers are not grains
    const s = b.build(3);
    const loops = findLoops(s);
    expect(loops.length).toBe(3);
    for (const L of loops) {
      const brute: number[] = [];
      for (let i = 0; i < s.n; i++) if ((s.mat[i] === A || s.mat[i] === B) && winding(s, L, s.x[i], s.y[i]) !== 0) brute.push(i);
      expect(grainsOf(s, L)).toEqual(brute);
      expect(brute.every((i) => insideLoop(s, L, s.x[i], s.y[i]))).toBe(true);
      expect(brute.length).toBeGreaterThan(50);
    }
  });

  it('sorting: ~0 for shuffled labels, > 0.3 for two half-discs', () => {
    const pts = hexDisc(200, 200, 30, 1.7);
    const rng = mulberry32(3);
    const mixed = new Builder(), split = new Builder();
    for (const [x, y] of pts) { mixed.add(rng() < 0.5 ? A : B, x, y); split.add(x < 200 ? A : B, x, y); }
    const sm = mixed.build(), ss = split.build();
    const all = (s: Snapshot) => Array.from({ length: s.n }, (_, i) => i);
    const rm = sorting(sm, all(sm)), rs = sorting(ss, all(ss));
    expect(rm.pairs).toBeGreaterThan(1000);
    expect(Math.abs(rm.S!)).toBeLessThan(0.05);
    expect(rs.S!).toBeGreaterThan(0.3);
    expect(sorting(sm, [0]).S).toBeNull();
  });

  it('bDomains finds 3 planted clusters and ignores a small one and scattered B', () => {
    const b = new Builder();
    const centres: [number, number][] = [[150, 150], [230, 160], [190, 240]];
    const isB = (x: number, y: number) => centres.some(([cx, cy]) => Math.hypot(x - cx, y - cy) <= 6);
    const smallB = (x: number, y: number) => Math.hypot(x - 250, y - 250) <= 2.5;
    let k = 0;
    for (const [x, y] of hexDisc(200, 200, 80, 1.7)) {
      k++;
      b.add(isB(x, y) || smallB(x, y) || k % 97 === 0 ? B : A, x, y);
    }
    const s = b.build();
    const idx = Array.from({ length: s.n }, (_, i) => i);
    const r = bDomains(s, idx);
    expect(r.count).toBe(3);
    for (const d of r.domains) {
      expect(d.size).toBeGreaterThanOrEqual(40);
      expect(d.diameter).toBeGreaterThan(10);
      expect(d.diameter).toBeLessThan(14);
    }
    expect(r.medianDiameter).toBeCloseTo(r.domains[1].diameter, 6);
  });

  it('layering separates a B core from an A shell (and the reverse)', () => {
    for (const core of [B, A]) {
      const b = new Builder();
      b.ring(ringPoints({ R: 30 }));
      for (const [x, y] of hexDisc(200, 200, 27, 1.7)) {
        b.add(Math.hypot(x - 200, y - 200) < 12 ? core : core === B ? A : B, x, y);
      }
      const s = b.build();
      const L = findLoops(s)[0];
      const r = layering(s, L, grainsOf(s, L));
      expect(r.nA).toBeGreaterThan(0);
      expect(r.nB).toBeGreaterThan(0);
      if (core === B) expect(r.delta!).toBeGreaterThan(1.6);
      else expect(r.delta!).toBeLessThan(-1.6);
    }
  });
});

describe('fold measures: fibers', () => {
  it('counts planted hairs and struts, walking chains either way', () => {
    const b = new Builder();
    const ring = b.ring(ringPoints({ R: 30 }));
    /** A chain of `len` P beads from wall bead `w`, radially (outward for +1) or turning tangential after the root. */
    const plant = (w: number, dir: 1 | -1, len: number, mode: 'radial' | 'tangent' = 'radial', viaPrev = false) => {
      const wx = b.x[w], wy = b.y[w];
      const rx = (wx - 200) / 30, ry = (wy - 200) / 30;
      const ids: number[] = [];
      for (let q = 1; q <= len; q++) {
        const px = mode === 'radial' ? wx + dir * rx * L0 * q : wx + dir * rx * L0 - ry * L0 * (q - 1);
        const py = mode === 'radial' ? wy + dir * ry * L0 * q : wy + dir * ry * L0 + rx * L0 * (q - 1);
        ids.push(b.add(P, px, py));
      }
      if (viaPrev) { for (let q = 0; q + 1 < ids.length; q++) { b.prev[ids[q]] = ids[q + 1]; b.next[ids[q + 1]] = ids[q]; } }
      else b.link(ids, false);
      b.side[w] = ids[0]; b.side[ids[0]] = w; b.sideDir[ids[0]] = dir;
    };
    plant(ring[0], 1, 6);                   // hair: tip 12 outside
    plant(ring[10], 1, 9, 'radial', true);  // hair, chained through prev
    plant(ring[20], 1, 5);                  // hair: tip 10 outside
    plant(ring[30], 1, 3);                  // too short
    plant(ring[40], 1, 5, 'tangent');       // 5 beads but tip only ~2 outside: not a hair
    plant(ring[50], -1, 5);                 // strut
    plant(ring[60], -1, 4, 'radial', true); // strut
    plant(ring[70], -1, 2);                 // too short
    const s = b.build(2);
    const L = findLoops(s)[0];
    const f = fibers(s, L);
    expect(f.fibers.length).toBe(8);
    expect(f.hairs).toBe(3);
    expect(f.struts).toBe(2);
    expect(f.hairMaxBeads).toBe(9);
    expect(f.hairMedianBeads).toBe(6);
    expect(f.hairMaxLength).toBeCloseTo(16, 6);
    expect(f.hairLengthSpread).toBeCloseTo(9 / 6, 12);
    const strut = f.fibers.find((q) => q.wall === ring[50])!;
    expect(strut.tipOut).toBe(0);
    const hair = f.fibers.find((q) => q.wall === ring[0])!;
    expect(hair.tipOut).toBeGreaterThan(11);
  });
});

describe('fold measures: excursions, lumens, normalised sorting (Amendments 2 and 3)', () => {
  const RG = 42;        // grain disc radius
  const RW = RG + 1.5;  // wall resting on the outer grains
  const NF = 14;        // fingers or folds
  const LEN = 8;        // finger length, fold depth
  const WIDTH = 3;

  /** Disc of grains with a wall that is plain, carries NF outward fingers, or NF inward folds. */
  function discBody(kind: 'plain' | 'fingers' | 'infolds', len = LEN) {
    const b = new Builder();
    const cx = 200, cy = 200;
    const tip = kind === 'fingers' ? RW + len : kind === 'infolds' ? RW - len : RW;
    const halfAng = WIDTH / (2 * (RW + tip) / 2); // mean width WIDTH along the excursion
    const centre = (k: number) => (2 * Math.PI * (k + 0.5)) / NF;
    const offAxis = (th: number) => { // angular distance to the nearest excursion centre
      let best = Infinity;
      for (let k = 0; k < NF; k++) {
        const d = Math.abs(Math.atan2(Math.sin(th - centre(k)), Math.cos(th - centre(k))));
        if (d < best) best = d;
      }
      return best;
    };
    b.ring(ringPoints({ R: 0, cx, cy, rfn: (th) => (offAxis(th) < halfAng ? tip : RW) }));
    for (const [x, y] of hexDisc(cx, cy, RG, 1.7)) {
      const r = Math.hypot(x - cx, y - cy), th = Math.atan2(y - cy, x - cx);
      // An infold displaces the grains in its way (keep 1.5 clear of its walls).
      if (kind === 'infolds' && r > tip - 1.5 && offAxis(th) * r < WIDTH / 2 + 1.5) continue;
      b.add(A, x, y);
    }
    if (kind === 'fingers') { // one grain file up each finger
      for (let k = 0; k < NF; k++) {
        for (let r = RW; r <= RW + len - 1.5; r += 1.7) b.add(A, cx + r * Math.cos(centre(k)), cy + r * Math.sin(centre(k)));
      }
    }
    const s = b.build();
    const loop = findLoops(s)[0];
    return { s, loop, ex: excursions(s, loop, grainsOf(s, loop)) };
  }

  it('tells a plain disc, 14 thin fingers and 14 inward folds apart', () => {
    // Folds are 12 deep: an 8-deep fold from a wall at 43.5 reaches 35.5, and the grains it displaces shrink the
    // moment ellipse (a 42.1 -> 40.1), so its tip sits at rho 0.885, inside the 0.85 cut (asserted below).
    const plain = discBody('plain'), fing = discBody('fingers'), fold = discBody('infolds', 12);
    const shallow = discBody('infolds', LEN);

    expect(plain.ex.fingers).toBe(0);
    expect(plain.ex.infolds).toBe(0);
    expect(plain.ex.spacing).toBeNull();
    expect(plain.ex.rhoMax!).toBeLessThan(1.1);
    expect(plain.ex.rhoMin!).toBeGreaterThan(0.95);
    expect(plain.ex.a!).toBeCloseTo(RG, -0.5);

    expect(fing.ex.fingers).toBe(NF);
    expect(fing.ex.infolds).toBe(0);
    expect(fing.ex.outShare!).toBeGreaterThan(0.05);
    expect(fing.ex.inShare).toBe(0);
    expect(fing.ex.fingerLength!).toBeGreaterThan(LEN - 1.5);
    expect(fing.ex.fingerLength!).toBeLessThan(LEN + 1.5);
    expect(fing.ex.fingerWidth!).toBeGreaterThan(1.5);
    expect(fing.ex.fingerWidth!).toBeLessThan(5);
    expect(fing.ex.spacing!).toBeCloseTo(fing.loop.perimeter / NF, 9);

    expect(fold.ex.infolds).toBe(NF);
    expect(fold.ex.fingers).toBe(0);
    expect(fold.ex.inShare!).toBeGreaterThan(0.02);
    expect(fold.ex.outShare).toBe(0);
    expect(fold.ex.infoldDepth!).toBeGreaterThan(12 - 4);
    expect(fold.ex.infoldDepth!).toBeLessThan(12 + 1.5);
    expect(fold.ex.infoldWidth!).toBeLessThan(5);
    expect(fold.ex.spacing!).toBeCloseTo(fold.loop.perimeter / NF, 9);

    // With the absolute cut (Amendment 4) the 8-deep folds are counted too; the old relative cut missed them.
    expect(shallow.ex.infolds).toBe(NF);
    expect(excursions(shallow.s, shallow.loop, grainsOf(shallow.s, shallow.loop), { outside: 1.15, inside: 0.85 }).infolds).toBe(0);
    expect(shallow.ex.fingers).toBe(0);
    expect(shallow.ex.rhoMin!).toBeLessThan(0.9);
    expect(plain.ex.rhoMin! - shallow.ex.rhoMin!).toBeGreaterThan(0.1);
  });

  it('a 60 x 30 ellipse of grains with a wall hugging it: no fingers, no infolds', () => {
    const b = new Builder();
    const cx = 200, cy = 200, ga = 30, gb = 15, off = 1.5, tilt = 0.6;
    const ell = (A_: number, B_: number) => (th: number) => {
      const t = th - tilt;
      return (A_ * B_) / Math.hypot(B_ * Math.cos(t), A_ * Math.sin(t));
    };
    b.ring(ringPoints({ R: 0, cx, cy, rfn: ell(ga + off, gb + off) }));
    for (const [x, y] of hexDisc(cx, cy, ga, 1.7)) {
      const dx = x - cx, dy = y - cy;
      const u = dx * Math.cos(tilt) + dy * Math.sin(tilt), v = -dx * Math.sin(tilt) + dy * Math.cos(tilt);
      if ((u / ga) ** 2 + (v / gb) ** 2 <= 1) b.add(A, x, y);
    }
    const s = b.build();
    const L = findLoops(s)[0];
    const e = excursions(s, L, grainsOf(s, L));
    expect(e.fingers).toBe(0);
    expect(e.infolds).toBe(0);
    expect(e.a! / e.b!).toBeGreaterThan(1.8);
    expect(e.a! / e.b!).toBeLessThan(2.2);
    expect(Math.abs(Math.atan2(Math.sin(2 * (e.angle! - tilt)), Math.cos(2 * (e.angle! - tilt))))).toBeLessThan(0.05);
  });

  it('a small round body has no fingers (absolute cut); the relative cut reads it wholly out; under 20 grains null', () => {
    const b = new Builder();
    b.ring(ringPoints({ R: 8 }));
    for (const [x, y] of hexDisc(200, 200, 6.5, 1.7)) b.add(A, x, y);
    const s = b.build();
    const L = findLoops(s)[0];
    const gi = grainsOf(s, L);
    expect(excursions(s, L, gi).fingers).toBe(0);
    expect(excursions(s, L, gi).whole).toBeNull();
    const e = excursions(s, L, gi, { outside: 1.15, inside: 0.85 });
    expect(gi.length).toBeGreaterThanOrEqual(20);
    expect(e.whole).toBe('out');
    expect(e.fingers).toBe(0);
    expect(e.outShare).toBeCloseTo(1, 12);
    const few = excursions(s, L, gi.slice(0, 19));
    expect(few.fingers).toBeNull();
    expect(few.a).toBeNull();
    expect(JSON.parse(JSON.stringify(few))).toEqual(few);
  });

  it('runs that wrap round bead 0 and runs split by a single bead are one excursion', () => {
    // 14 fingers with phase so one finger straddles the loop's first bead; then poke one finger's bead back in.
    const b = new Builder();
    const half = 0.04;
    const ids = b.ring(ringPoints({ R: 0, rfn: (th) => {
      const d = Math.min(th, 2 * Math.PI - th);
      return d < half || Math.abs(th - Math.PI) < half ? 52 : 43.5;
    } }));
    for (const [x, y] of hexDisc(200, 200, 42, 1.7)) b.add(A, x, y);
    const s0 = b.build();
    const L0_ = findLoops(s0)[0];
    expect(excursions(s0, L0_, grainsOf(s0, L0_)).fingers).toBe(2);
    // Bead 0 sits at the finger tip (θ = 0); pull it back inside the ellipse: the gap is one bead, still one finger.
    b.x[ids[0]] = 243.5;
    const s1 = b.build();
    const L1 = findLoops(s1)[0];
    expect(excursions(s1, L1, grainsOf(s1, L1)).fingers).toBe(2);
  });

  it('lumens: a planted empty chamber of radius 6 is found, a filled body has none', () => {
    for (const chamber of [true, false]) {
      const b = new Builder();
      b.ring(ringPoints({ R: 30 }));
      for (const [x, y] of hexDisc(200, 200, 28.5, 1.7)) {
        if (chamber && Math.hypot(x - 210, y - 195) < 6) continue;
        b.add(Math.hypot(x - 200, y - 200) < 10 ? B : A, x, y);
      }
      const s = b.build();
      const L = findLoops(s)[0];
      const r = lumens(s, L, grainsOf(s, L));
      if (!chamber) { expect(r.count).toBe(0); expect(r.totalArea).toBe(0); continue; }
      expect(r.count).toBe(1);
      // Eroded by 2σ: a radius-6 void reads about π(6 − 3.2)² ≈ 25, not π·36.
      expect(r.largestArea).toBeGreaterThanOrEqual(20);
      expect(r.largestArea).toBeLessThan(60);
      expect(r.totalArea).toBe(r.largestArea);
      expect(Math.hypot(r.lumens[0].cx - 210, r.lumens[0].cy - 195)).toBeLessThan(1);
    }
  });

  it('Snorm: half-discs > 0.6, random labels ~0, a 10% clustered B core > 0.5 where raw S < 0.2', () => {
    const pts = hexDisc(200, 200, 30, 1.7);
    const rng = mulberry32(5);
    const mixed = new Builder(), split = new Builder(), core = new Builder();
    const rCore = 30 * Math.sqrt(0.1);
    for (const [x, y] of pts) {
      mixed.add(rng() < 0.5 ? A : B, x, y);
      split.add(x < 200 ? A : B, x, y);
      core.add(Math.hypot(x - 200, y - 200) < rCore ? B : A, x, y);
    }
    const all = (s: Snapshot) => Array.from({ length: s.n }, (_, i) => i);
    const sm = mixed.build(), ss = split.build(), sc = core.build();
    const rm = sorting(sm, all(sm)), rs = sorting(ss, all(ss)), rc = sorting(sc, all(sc));
    expect(rs.Snorm!).toBeGreaterThan(0.6);
    expect(Math.abs(rm.Snorm!)).toBeLessThan(0.1);
    expect(rc.S!).toBeLessThan(0.2);
    expect(rc.Snorm!).toBeGreaterThan(0.5);
    const onlyA = new Builder();
    for (const [x, y] of pts) onlyA.add(A, x, y);
    const so = onlyA.build();
    expect(sorting(so, all(so)).Snorm).toBeNull();
  });
});

describe('fold measures: census', () => {
  it('reports every body with all measures and the world totals, as plain JSON', () => {
    const b = new Builder();
    const r1 = b.ring(ringPoints({ R: 30, cx: 100, cy: 100 }), 10);
    const r2 = b.ring(ringPoints({ R: 40, amp: 0.25, m: 5, cx: 260, cy: 260 }), 50);
    for (const [x, y] of hexDisc(100, 100, 26, 1.7)) b.add(Math.hypot(x - 100, y - 100) < 10 ? B : A, x, y);
    b.add(A, 5, 5); // outside every body
    const root = b.add(P, b.x[r2[0]] + 2, b.y[r2[0]]);
    b.side[r2[0]] = root; b.side[root] = r2[0]; b.sideDir[root] = 1;
    const s = b.build(4);
    const c = census(s);
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
    expect(c.bodies.map((q) => q.key)).toEqual([r1[0], r2[0]]);
    const [b1, b2] = c.bodies;
    expect(b1.beads).toBe(r1.length);
    expect(b1.grains.A + b1.grains.B).toBe(hexDisc(100, 100, 26, 1.7).length);
    expect(b1.layering.delta!).toBeGreaterThan(1.6);
    expect(b1.sorting.S!).toBeGreaterThan(0.15); // a small B core: few B pairs, so the shuffled baseline is high
    expect(b1.genes).toEqual(Array.from({ length: G }, (_, g) => 10 + g));
    expect(b2.genes[0]).toBe(50);
    expect(b2.grains).toEqual({ A: 0, B: 0 });
    expect(b2.sorting.S).toBeNull();
    expect(b2.shape.mStar).toBe(5);
    expect(b2.fibers.hairs).toBe(0);
    expect(b2.fibers.hairLengthSpread).toBeNull();
    expect(b1.emptyRing).toBe(false);
    expect(b2.emptyRing).toBe(true);
    expect(b1.sorting.Snorm!).toBeGreaterThan(b1.sorting.S!);
    expect(b2.sorting.Snorm).toBeNull();
    expect(b2.excursions.fingers).toBeNull();
    expect(b2.excursions.rhoMax).toBeNull();
    expect(b1.excursions.fingers).toBe(0);
    expect(b1.excursions.infolds).toBe(0);
    // R 30 wall on a radius-26 disc: the 4-unit slack between wall and grains reads as lumen (a broken ring).
    expect(b1.lumens.count).toBeGreaterThanOrEqual(1);
    expect(b2.lumens.count).toBe(1); // an empty ring is one lumen
    const t = c.totals;
    expect(t.W).toBe(r1.length + r2.length);
    expect(t.P).toBe(1);
    expect(t.dead).toBe(4);
    expect(t.A + t.B).toBe(hexDisc(100, 100, 26, 1.7).length + 1);
    expect(t.food).toBe(48);
    expect(t.waste).toBe(16);
    expect(t.matter).toBe(t.W + t.A + t.B + t.P + 48 + 16);
  });
});
