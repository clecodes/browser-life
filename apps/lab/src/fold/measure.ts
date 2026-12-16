// Fold world: observers ("measures") over one Snapshot. Definitions: docs/fold-2026-12-15/BARS.md, "Measures" and
// "Amendment 1". Everything here is a pure function of the snapshot: one snapshot in, a plain JSON-able object out,
// no state kept between calls, so a census can be recomputed from saved snapshots at any time.
//
// Conventions.
// - A body is one closed loop of W beads found by walking `next`. Its key is its smallest bead index.
// - Orientation: the kernel keeps the interior on the left going `next`. In a y-up frame that is counter-clockwise and
//   the shoelace signed area is positive; in a y-down (screen) frame the same loop reads negative. Nothing below
//   depends on the sign: areas are taken as |signed area|, insideness is an even-odd ray test, and turning angles are
//   multiplied by the sign of the loop's own area so a loop and its reverse give identical numbers.
// - Shape measures (E, H3, λ, deep bays) use the loop resampled at equal arc length (512 points) and low-passed by an
//   ideal cut on the Fourier series of the complex coordinate x + iy: position modes |k| ≤ floor(P / minWave) are kept,
//   so only wavelengths ≥ minWave survive (P = raw perimeter, the arc-length parameter of the resample).
// - λ noise floor: the r.m.s. tangent-angle deviation carried by curvature modes 3..mMax (`foldTilt`, radians). A
//   mode-m curvature amplitude c_m tilts the tangent by c_m / k_m with k_m = 2πm / P_smooth, so the floor is
//   dimensionless and does not change with body size. Below `tiltFloor` (default 0.2 rad) λ and m* are null.
//   H3 is a ratio and reads near 1 on a jittered circle (all that survives the low-pass sits in modes ≥ 3), so read
//   H3 as a fold signal only where m* is not null.
// - Amendment 3: `excursions` (fingers out of / infolds into the grain mass's moment ellipse) replaces λ and λc as the
//   wavelength in every bar; `lumens` counts empty chambers; `sorting` adds the normalised `Snorm` of Amendment 2.

import { A, B, DEAD, G, P, W, type Snapshot } from './types.ts';

export interface Loop {
  /** Body key: the smallest bead index in the loop. */
  key: number;
  /** Bead indices in `next` order, starting at `key`. */
  beads: number[];
  /** Shoelace area of the bead polygon; positive = counter-clockwise in a y-up frame. */
  signedArea: number;
  perimeter: number;
  cx: number;
  cy: number;
}

export interface ShapeOptions {
  /** Shortest wavelength kept by the low-pass, in dish units (Amendment 1: 8). */
  minWave?: number;
  /** Resample points; a power of two (Amendment 1: 512). */
  samples?: number;
  /** A bay counts when the wall reaches at least this far inside its convex-hull chord (BARS: 3σ, σ = 1.6). */
  bayDepth?: number;
  /** r.m.s. tangent tilt (radians) in modes ≥ 3 below which λ is not reported. */
  tiltFloor?: number;
}

export interface LoopShape {
  /** Raw bead polygon. */
  perimeter: number;
  area: number;
  /** Smoothed (resampled, low-passed) curve. */
  perimeterSmooth: number;
  areaSmooth: number;
  /** Excess perimeter on the raw polygon and on the smoothed curve; bars use `eSmooth`. */
  eRaw: number;
  eSmooth: number;
  /** Curvature power (variance share) by mode m = 0..mMax of the smoothed curve. */
  power: number[];
  /** Highest curvature mode analysed: floor(perimeter / minWave), capped at samples/2 − 1. */
  mMax: number;
  /** Power in modes 3..mMax over power in modes 2..mMax (0 when there is none). */
  h3: number;
  /** r.m.s. tangent-angle deviation in modes 3..mMax, radians: the noise-floor statistic for λ. */
  foldTilt: number;
  /** Mode ≥ 3 with most curvature power, and perimeter / mStar; null under the noise floor. */
  mStar: number | null;
  lambda: number | null;
  /** Perimeter over the power-weighted mean mode (modes ≥ 3): steadier than `lambda` from one census to the next,
   *  and the wavelength the bars use (BARS Amendment 2). Null under the noise floor. */
  lambdaC: number | null;
  /** Body size 2·sqrt(area / π) from the raw area. */
  D: number;
  /** Convex-hull pockets of the smoothed curve at least `bayDepth` deep, and the deepest pocket. */
  deepBays: number;
  maxBayDepth: number;
}

export interface SortingResult {
  /** Observed same-kind share minus the shuffled expectation; null when there are no close pairs. */
  S: number | null;
  /** S / (2·pA·pB), the bar's normalised sorting (Amendment 2): S cannot exceed 2·pA·pB, so 1 = fully sorted at any
   *  mix. Null when S is null or either kind is absent. */
  Snorm: number | null;
  pairs: number;
  sameShare: number | null;
  expected: number | null;
}

export interface ExcursionOptions {
  /** A wall bead is out above this normalised radius and in below `inside` (Amendment 3: 1.15 and 0.85). */
  outside?: number;
  inside?: number;
  /** BARS Amendment 4: unless `outside`/`inside` are given, a bead is out when it lies more than `outAbs` dish units
   *  beyond the ellipse along its ray from the centre, and in when more than `inAbs` short of it (default 4 = 2.5σ,
   *  about one grain beyond where a wall resting on its grains sits). An absolute cut reads the same on a body of
   *  radius 10 and one of radius 40; the relative cut did not. */
  outAbs?: number;
  inAbs?: number;
  /** Runs separated by fewer than this many beads of another class are one run. */
  minGap?: number;
  /** Fewer grains than this: no reference outline, every field null. */
  minGrains?: number;
}

export interface ExcursionsResult {
  grains: number;
  /** Reference ellipse: centroid, semi-axes a ≥ b and the angle of a (radians, from +x). Null under `minGrains`. */
  ex: number | null;
  ey: number | null;
  a: number | null;
  b: number | null;
  angle: number | null;
  /** Runs of out beads and of in beads (circular, merged across gaps under `minGap`). */
  fingers: number | null;
  infolds: number | null;
  /** 'out' or 'in' when every wall bead is of that class (one run with no ends: counted as 0, flagged here). */
  whole: 'out' | 'in' | null;
  /** Share of wall length (each bead holds half of its two bonds) that is out, and in. */
  outShare: number | null;
  inShare: number | null;
  rhoMin: number | null;
  rhoMax: number | null;
  /** Raw wall perimeter / (fingers + infolds); null with no excursion. */
  spacing: number | null;
  /** Medians over runs: width = chord between a run's two end beads; length (fingers) or depth (infolds) = the run's
   *  largest |ρ − 1| × local ellipse radius, i.e. distance beyond (inside) the ellipse along the ray from its centre. */
  fingerWidth: number | null;
  fingerLength: number | null;
  infoldWidth: number | null;
  infoldDepth: number | null;
}

export interface Lumen {
  /** Area of the empty raster region (cell count × cell²) and the centroid of its cells. */
  area: number;
  cx: number;
  cy: number;
}

export interface LumensResult {
  count: number;
  totalArea: number;
  largestArea: number;
  lumens: Lumen[];
}

export interface BDomain {
  size: number;
  /** Equivalent-disc diameter from the radius of gyration: 2·√2·Rg (exact for a uniform disc). */
  diameter: number;
  cx: number;
  cy: number;
}

export interface BDomainsResult {
  count: number;
  domains: BDomain[];
  medianDiameter: number | null;
}

export interface LayeringResult {
  nA: number;
  nB: number;
  /** Mean distance to the nearest wall bond of the loop; null with no grains of that kind. */
  meanA: number | null;
  meanB: number | null;
  /** meanB − meanA (positive = B sits deeper than A); null if either is null. */
  delta: number | null;
}

export interface Fiber {
  /** Root P bead and the W bead it hangs on. */
  root: number;
  wall: number;
  /** +1 outer face (hair candidate), −1 inner face (strut candidate), 0 unknown. */
  sideDir: number;
  /** Chain length in beads, and its arc length in dish units. */
  beads: number;
  length: number;
  tip: number;
  /** Distance of the tip outside the loop (to the nearest wall bond); 0 when the tip is inside. */
  tipOut: number;
}

export interface FibersResult {
  fibers: Fiber[];
  hairs: number;
  struts: number;
  /** Over counted hairs only: length in beads and in dish units; null with no hairs. */
  hairMedianBeads: number | null;
  hairMaxBeads: number | null;
  hairMedianLength: number | null;
  hairMaxLength: number | null;
  /** Longest over median hair length, in beads (BARS S3 spread: ≥ 3); null with no hairs. */
  hairLengthSpread: number | null;
}

export interface Body {
  key: number;
  beads: number;
  signedArea: number;
  cx: number;
  cy: number;
  shape: LoopShape;
  grains: { A: number; B: number };
  sorting: SortingResult;
  bDomains: BDomainsResult;
  layering: LayeringResult;
  fibers: Omit<FibersResult, 'fibers'>;
  excursions: ExcursionsResult;
  lumens: LumensResult;
  /** Fewer than 10 grains inside (Amendment 1, S5 report). */
  emptyRing: boolean;
  /** Mean of each of the G gene bytes over the loop's W beads. */
  genes: number[];
}

export interface Census {
  step: number;
  totals: { W: number; A: number; B: number; P: number; dead: number; food: number; waste: number; matter: number };
  bodies: Body[];
}

export interface CensusOptions extends ShapeOptions {
  /** Grain length scale σ (SPEC: 1.6). */
  sigma?: number;
  /** Smallest B cluster that counts as a domain (BARS: 20). */
  minDomain?: number;
  excursions?: ExcursionOptions;
}

const SIGMA = 1.6;

// ---------------------------------------------------------------------------------------------------------------
// Loops

/** Every closed W loop. Dead slots, open chains, tails into a loop and non-W neighbours are not loops. */
export function findLoops(s: Snapshot): Loop[] {
  const n = s.n;
  const seen = new Uint8Array(n);
  const loops: Loop[] = [];
  const path: number[] = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || s.mat[i] !== W) continue;
    path.length = 0;
    let j = i;
    let closed = false;
    // Walk at most n steps; anything that does not come back to i cleanly is open.
    for (let guard = 0; guard <= n; guard++) {
      if (j < 0 || j >= n || s.mat[j] !== W || seen[j]) break;
      seen[j] = 1;
      path.push(j);
      const k = s.next[j];
      if (k === i) {
        closed = s.prev[i] === j;
        break;
      }
      if (k >= 0 && k < n && s.prev[k] !== j) break;
      j = k;
    }
    if (!closed || path.length < 3) continue;
    // Starting in ascending index order makes path[0] = i the smallest bead index of the loop.
    loops.push(loopOf(s, path.slice()));
  }
  return loops;
}

function loopOf(s: Snapshot, beads: number[]): Loop {
  const m = beads.length;
  let a2 = 0, per = 0, cxs = 0, cys = 0, mx = 0, my = 0;
  for (let q = 0; q < m; q++) {
    const i = beads[q], j = beads[(q + 1) % m];
    const xi = s.x[i], yi = s.y[i], xj = s.x[j], yj = s.y[j];
    const c = xi * yj - xj * yi;
    a2 += c;
    cxs += (xi + xj) * c;
    cys += (yi + yj) * c;
    per += Math.hypot(xj - xi, yj - yi);
    mx += xi;
    my += yi;
  }
  const area = a2 / 2;
  const useMean = Math.abs(area) < 1e-12;
  return {
    key: beads[0],
    beads,
    signedArea: area,
    perimeter: per,
    cx: useMean ? mx / m : cxs / (6 * area),
    cy: useMean ? my / m : cys / (6 * area),
  };
}

/** Each slot's body key (the key of the loop it belongs to), -1 for everything not in a closed W loop. */
export function beadOwner(s: Snapshot, loops: Loop[] = findLoops(s)): Int32Array {
  const owner = new Int32Array(s.n).fill(-1);
  for (const L of loops) for (const b of L.beads) owner[b] = L.key;
  return owner;
}

// ---------------------------------------------------------------------------------------------------------------
// Shape

function fft(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const p = i + half;
        const br = re[p] * wr - im[p] * wi;
        const bi = re[p] * wi + im[p] * wr;
        re[p] = re[i] - br; im[p] = im[i] - bi;
        re[i] += br; im[i] += bi;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

/** Resample the closed polygon (px, py)[0..m) at N points of equal arc length; returns its perimeter. */
function resampleClosed(px: Float64Array, py: Float64Array, m: number, ox: Float64Array, oy: Float64Array): number {
  const N = ox.length;
  let L = 0;
  for (let q = 0; q < m; q++) {
    const r = q + 1 === m ? 0 : q + 1;
    L += Math.hypot(px[r] - px[q], py[r] - py[q]);
  }
  let seg = 0, start = 0;
  let segLen = Math.hypot(px[1 % m] - px[0], py[1 % m] - py[0]);
  for (let j = 0; j < N; j++) {
    const t = (j * L) / N;
    while (start + segLen < t && seg < m - 1) {
      start += segLen;
      seg++;
      const r = seg + 1 === m ? 0 : seg + 1;
      segLen = Math.hypot(px[r] - px[seg], py[r] - py[seg]);
    }
    const r = seg + 1 === m ? 0 : seg + 1;
    const f = segLen > 0 ? Math.min(1, Math.max(0, (t - start) / segLen)) : 0;
    ox[j] = px[seg] + f * (px[r] - px[seg]);
    oy[j] = py[seg] + f * (py[r] - py[seg]);
  }
  return L;
}

function polyArea(xs: Float64Array, ys: Float64Array, m: number): number {
  let a2 = 0;
  for (let q = 0; q < m; q++) {
    const r = q + 1 === m ? 0 : q + 1;
    a2 += xs[q] * ys[r] - xs[r] * ys[q];
  }
  return a2 / 2;
}

/** Convex-hull pockets of a closed curve: count of pockets at least `depth` deep, and the deepest. */
function bays(xs: Float64Array, ys: Float64Array, depth: number): { count: number; max: number } {
  const N = xs.length;
  const order = Array.from({ length: N }, (_, i) => i);
  order.sort((a, b) => xs[a] - xs[b] || ys[a] - ys[b] || a - b);
  const cross = (o: number, a: number, b: number) =>
    (xs[a] - xs[o]) * (ys[b] - ys[o]) - (ys[a] - ys[o]) * (xs[b] - xs[o]);
  const hull: number[] = [];
  for (const p of order) {
    while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
    hull.push(p);
  }
  const lower = hull.length + 1;
  for (let q = N - 2; q >= 0; q--) {
    const p = order[q];
    while (hull.length >= lower && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
    hull.push(p);
  }
  hull.pop();
  if (hull.length < 3) return { count: 0, max: 0 };
  // For a simple curve the hull vertices appear in the same cyclic order along the curve, so consecutive hull
  // vertices in curve order bound one pocket each.
  hull.sort((a, b) => a - b);
  let count = 0, max = 0;
  for (let h = 0; h < hull.length; h++) {
    const i = hull[h], j = hull[(h + 1) % hull.length];
    const dx = xs[j] - xs[i], dy = ys[j] - ys[i];
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    let deepest = 0;
    for (let k = (i + 1) % N; k !== j; k = (k + 1) % N) {
      const d = Math.abs(dx * (ys[k] - ys[i]) - dy * (xs[k] - xs[i])) / len;
      if (d > deepest) deepest = d;
    }
    if (deepest >= depth) count++;
    if (deepest > max) max = deepest;
  }
  return { count, max };
}

/** Shape of one loop: excess perimeter, fold share H3, fold wavelength λ, body size D and deep bays. */
export function loopShape(s: Snapshot, loop: Loop, opts: ShapeOptions = {}): LoopShape {
  const minWave = opts.minWave ?? 8;
  const N = opts.samples ?? 512;
  const bayDepth = opts.bayDepth ?? 3 * SIGMA;
  const tiltFloor = opts.tiltFloor ?? 0.2;
  if (N < 8 || (N & (N - 1)) !== 0) throw new Error(`loopShape: samples must be a power of two, got ${N}`);
  const m = loop.beads.length;
  const px = new Float64Array(m), py = new Float64Array(m);
  for (let q = 0; q < m; q++) { px[q] = s.x[loop.beads[q]]; py[q] = s.y[loop.beads[q]]; }
  const area = Math.abs(polyArea(px, py, m));
  const re = new Float64Array(N), im = new Float64Array(N);
  const perimeter = resampleClosed(px, py, m, re, im);
  const D = 2 * Math.sqrt(area / Math.PI);
  const eRaw = area > 0 ? perimeter / (2 * Math.sqrt(Math.PI * area)) - 1 : 0;
  const mMax = Math.max(0, Math.min(Math.floor(perimeter / minWave), N / 2 - 1));
  const empty: LoopShape = {
    perimeter, area, perimeterSmooth: perimeter, areaSmooth: area, eRaw, eSmooth: eRaw, power: [], mMax, h3: 0,
    foldTilt: 0, mStar: null, lambda: null, lambdaC: null, D, deepBays: 0, maxBayDepth: 0,
  };
  if (m < 3 || area <= 0 || perimeter <= 0) return empty;

  // Low-pass: keep position modes |k| <= mMax (wavelength perimeter / k >= minWave).
  fft(re, im, false);
  for (let k = mMax + 1; k < N - mMax; k++) { re[k] = 0; im[k] = 0; }
  fft(re, im, true);
  const sx = new Float64Array(N), sy = new Float64Array(N);
  const perimeterSmooth = resampleClosed(re, im, N, sx, sy);
  const signedSmooth = polyArea(sx, sy, N);
  const areaSmooth = Math.abs(signedSmooth);
  const eSmooth = areaSmooth > 0 ? perimeterSmooth / (2 * Math.sqrt(Math.PI * areaSmooth)) - 1 : 0;

  // Curvature signal: turning angle per sample of the equal-arc smoothed curve, signed so a convex loop turns +.
  const orient = signedSmooth >= 0 ? 1 : -1;
  const ds = perimeterSmooth / N;
  for (let j = 0; j < N; j++) {
    const a = j === 0 ? N - 1 : j - 1, b = j + 1 === N ? 0 : j + 1;
    const ux = sx[j] - sx[a], uy = sy[j] - sy[a];
    const vx = sx[b] - sx[j], vy = sy[b] - sy[j];
    re[j] = (orient * Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) / ds;
    im[j] = 0;
  }
  fft(re, im, false);
  const power: number[] = new Array(mMax + 1);
  let p2 = 0, p3 = 0, tilt2 = 0, best = -1, mStarRaw = 0, mSum = 0;
  for (let k = 0; k <= mMax; k++) {
    const c = k === 0 ? re[0] / N : (2 * Math.hypot(re[k], im[k])) / N; // amplitude of mode k
    const pk = k === 0 ? c * c : (c * c) / 2;
    power[k] = pk;
    if (k >= 2) p2 += pk;
    if (k >= 3) {
      p3 += pk;
      const tiltAmp = c / ((2 * Math.PI * k) / perimeterSmooth);
      tilt2 += (tiltAmp * tiltAmp) / 2;
      if (pk > best) { best = pk; mStarRaw = k; }
      mSum += k * pk;
    }
  }
  const foldTilt = Math.sqrt(tilt2);
  const mMean = p3 > 0 ? mSum / p3 : 0;
  const h3 = p2 > 0 ? p3 / p2 : 0;
  const folded = mMax >= 3 && foldTilt >= tiltFloor;
  const b = bays(sx, sy, bayDepth);
  return {
    perimeter, area, perimeterSmooth, areaSmooth, eRaw, eSmooth, power, mMax, h3, foldTilt,
    mStar: folded ? mStarRaw : null,
    lambda: folded ? perimeter / mStarRaw : null,
    lambdaC: folded && mMean > 0 ? perimeter / mMean : null,
    D, deepBays: b.count, maxBayDepth: b.max,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Grains

/** Bucket grid over a set of points; cell edge `cell`. Built once and shared. */
export interface PointGrid {
  cell: number;
  x0: number;
  y0: number;
  cols: number;
  rows: number;
  /** start[c]..start[c+1] index into `items` for cell c. */
  start: Int32Array;
  items: Int32Array;
}

function buildGrid(s: Snapshot, idx: ArrayLike<number>, cell: number): PointGrid {
  const k = idx.length;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let q = 0; q < k; q++) {
    const i = idx[q];
    if (s.x[i] < x0) x0 = s.x[i];
    if (s.x[i] > x1) x1 = s.x[i];
    if (s.y[i] < y0) y0 = s.y[i];
    if (s.y[i] > y1) y1 = s.y[i];
  }
  if (k === 0) { x0 = y0 = 0; x1 = y1 = 0; }
  const cols = Math.floor((x1 - x0) / cell) + 1, rows = Math.floor((y1 - y0) / cell) + 1;
  const start = new Int32Array(cols * rows + 1);
  const cellOf = new Int32Array(k);
  for (let q = 0; q < k; q++) {
    const i = idx[q];
    const c = Math.floor((s.y[i] - y0) / cell) * cols + Math.floor((s.x[i] - x0) / cell);
    cellOf[q] = c;
    start[c + 1]++;
  }
  for (let c = 0; c < cols * rows; c++) start[c + 1] += start[c];
  const fill = start.slice(0, cols * rows);
  const items = new Int32Array(k);
  for (let q = 0; q < k; q++) items[fill[cellOf[q]]++] = idx[q];
  return { cell, x0, y0, cols, rows, start, items };
}

/** Grid over every live A and B grain of the snapshot; pass it to `grainsOf` to share it across loops. */
export function grainGrid(s: Snapshot, cell = 8): PointGrid {
  const idx: number[] = [];
  for (let i = 0; i < s.n; i++) if (s.mat[i] === A || s.mat[i] === B) idx.push(i);
  return buildGrid(s, idx, cell);
}

function insidePoly(px: Float64Array, py: Float64Array, m: number, x: number, y: number): boolean {
  let inside = false;
  for (let q = 0, r = m - 1; q < m; r = q++) {
    const yq = py[q], yr = py[r];
    if (yq > y !== yr > y && x < ((px[r] - px[q]) * (y - yq)) / (yr - yq) + px[q]) inside = !inside;
  }
  return inside;
}

function loopXY(s: Snapshot, loop: Loop): { px: Float64Array; py: Float64Array } {
  const m = loop.beads.length;
  const px = new Float64Array(m), py = new Float64Array(m);
  for (let q = 0; q < m; q++) { px[q] = s.x[loop.beads[q]]; py[q] = s.y[loop.beads[q]]; }
  return { px, py };
}

/** True if (x, y) is inside the loop's bead polygon (even-odd rule, either orientation). */
export function insideLoop(s: Snapshot, loop: Loop, x: number, y: number): boolean {
  const { px, py } = loopXY(s, loop);
  return insidePoly(px, py, px.length, x, y);
}

/** Indices (ascending) of A and B grains inside the loop's bead polygon. */
export function grainsOf(s: Snapshot, loop: Loop, grid: PointGrid = grainGrid(s)): number[] {
  const { px, py } = loopXY(s, loop);
  const m = px.length;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let q = 0; q < m; q++) {
    if (px[q] < x0) x0 = px[q];
    if (px[q] > x1) x1 = px[q];
    if (py[q] < y0) y0 = py[q];
    if (py[q] > y1) y1 = py[q];
  }
  const c0 = Math.max(0, Math.floor((x0 - grid.x0) / grid.cell));
  const c1 = Math.min(grid.cols - 1, Math.floor((x1 - grid.x0) / grid.cell));
  const r0 = Math.max(0, Math.floor((y0 - grid.y0) / grid.cell));
  const r1 = Math.min(grid.rows - 1, Math.floor((y1 - grid.y0) / grid.cell));
  const out: number[] = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const cell = r * grid.cols + c;
      for (let t = grid.start[cell]; t < grid.start[cell + 1]; t++) {
        const i = grid.items[t];
        const x = s.x[i], y = s.y[i];
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        if (insidePoly(px, py, m, x, y)) out.push(i);
      }
    }
  }
  out.sort((a, b) => a - b);
  return out;
}

/** Calls `visit(i, j)` once for each unordered pair of points in `idx` closer than `r`. */
function forPairs(s: Snapshot, idx: ArrayLike<number>, r: number, visit: (i: number, j: number) => void): void {
  const g = buildGrid(s, idx, r);
  const r2 = r * r;
  for (let row = 0; row < g.rows; row++) {
    for (let col = 0; col < g.cols; col++) {
      const a = row * g.cols + col;
      for (let ta = g.start[a]; ta < g.start[a + 1]; ta++) {
        const i = g.items[ta];
        // Own cell (later items only) plus four forward neighbours, so each pair is seen once.
        for (let nb = 0; nb < 5; nb++) {
          const dr = nb === 0 ? 0 : nb === 1 ? 0 : 1;
          const dc = nb === 0 ? 0 : nb === 1 ? 1 : nb - 3;
          const rr = row + dr, cc = col + dc;
          if (rr >= g.rows || cc < 0 || cc >= g.cols) continue;
          const b = rr * g.cols + cc;
          for (let tb = nb === 0 ? ta + 1 : g.start[b]; tb < g.start[b + 1]; tb++) {
            const j = g.items[tb];
            const dx = s.x[j] - s.x[i], dy = s.y[j] - s.y[i];
            if (dx * dx + dy * dy < r2) visit(i, j);
          }
        }
      }
    }
  }
}

/** Sorting S among the given grains: same-kind share of A/B pairs closer than 1.5σ minus the shuffled expectation. */
export function sorting(s: Snapshot, grainIdx: ArrayLike<number>, sigma = SIGMA): SortingResult {
  let nA = 0, nB = 0;
  const ab: number[] = [];
  for (let q = 0; q < grainIdx.length; q++) {
    const i = grainIdx[q];
    if (s.mat[i] === A) { nA++; ab.push(i); } else if (s.mat[i] === B) { nB++; ab.push(i); }
  }
  let pairs = 0, same = 0;
  forPairs(s, ab, 1.5 * sigma, (i, j) => {
    pairs++;
    if (s.mat[i] === s.mat[j]) same++;
  });
  const k = nA + nB;
  if (pairs === 0 || k < 2) return { S: null, Snorm: null, pairs, sameShare: null, expected: null };
  const expected = (nA * (nA - 1) + nB * (nB - 1)) / (k * (k - 1));
  const sameShare = same / pairs;
  const S = sameShare - expected;
  const Snorm = nA > 0 && nB > 0 ? S / (2 * (nA / k) * (nB / k)) : null;
  return { S, Snorm, pairs, sameShare, expected };
}

/** Connected clusters of B grains (link distance 1.5σ) with at least `minSize` members. */
export function bDomains(s: Snapshot, grainIdx: ArrayLike<number>, sigma = SIGMA, minSize = 20): BDomainsResult {
  const bs: number[] = [];
  for (let q = 0; q < grainIdx.length; q++) if (s.mat[grainIdx[q]] === B) bs.push(grainIdx[q]);
  bs.sort((a, b) => a - b);
  const k = bs.length;
  const local = new Map<number, number>();
  for (let q = 0; q < k; q++) local.set(bs[q], q);
  const parent = new Int32Array(k);
  for (let q = 0; q < k; q++) parent[q] = q;
  const find = (q: number): number => {
    while (parent[q] !== q) { parent[q] = parent[parent[q]]; q = parent[q]; }
    return q;
  };
  forPairs(s, bs, 1.5 * sigma, (i, j) => {
    const a = find(local.get(i)!), b = find(local.get(j)!);
    if (a !== b) { if (a < b) parent[b] = a; else parent[a] = b; }
  });
  const size = new Int32Array(k), sx = new Float64Array(k), sy = new Float64Array(k), sxx = new Float64Array(k);
  for (let q = 0; q < k; q++) {
    const r = find(q), i = bs[q];
    size[r]++;
    sx[r] += s.x[i];
    sy[r] += s.y[i];
    sxx[r] += s.x[i] * s.x[i] + s.y[i] * s.y[i];
  }
  const domains: BDomain[] = [];
  for (let r = 0; r < k; r++) {
    if (parent[r] !== r || size[r] < minSize) continue;
    const c = size[r], cx = sx[r] / c, cy = sy[r] / c;
    const rg2 = Math.max(0, sxx[r] / c - cx * cx - cy * cy);
    domains.push({ size: c, diameter: 2 * Math.SQRT2 * Math.sqrt(rg2), cx, cy });
  }
  domains.sort((a, b) => b.size - a.size);
  return { count: domains.length, domains, medianDiameter: median(domains.map((d) => d.diameter)) };
}

function median(v: number[]): number | null {
  if (v.length === 0) return null;
  const w = v.slice().sort((a, b) => a - b);
  const h = w.length >> 1;
  return w.length % 2 ? w[h] : (w[h - 1] + w[h]) / 2;
}

function segDist(px: Float64Array, py: Float64Array, m: number, x: number, y: number): number {
  let best = Infinity;
  for (let q = 0; q < m; q++) {
    const r = q + 1 === m ? 0 : q + 1;
    const ax = px[q], ay = py[q], dx = px[r] - ax, dy = py[r] - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + t * dx - x, ey = ay + t * dy - y;
    const d2 = ex * ex + ey * ey;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/** Mean distance from A grains and from B grains to the nearest wall bond of the loop. */
export function layering(s: Snapshot, loop: Loop, grainIdx: ArrayLike<number>): LayeringResult {
  const { px, py } = loopXY(s, loop);
  let nA = 0, nB = 0, dA = 0, dB = 0;
  for (let q = 0; q < grainIdx.length; q++) {
    const i = grainIdx[q];
    if (s.mat[i] !== A && s.mat[i] !== B) continue;
    const d = segDist(px, py, px.length, s.x[i], s.y[i]);
    if (s.mat[i] === A) { nA++; dA += d; } else { nB++; dB += d; }
  }
  const meanA = nA ? dA / nA : null, meanB = nB ? dB / nB : null;
  return { nA, nB, meanA, meanB, delta: meanA !== null && meanB !== null ? meanB - meanA : null };
}

// ---------------------------------------------------------------------------------------------------------------
// Fibers

/**
 * P chains rooted on this loop's beads through `side`. The chain is walked from its root away from where it came,
 * through `next` or `prev` (the kernel's direction is not assumed), stopping at a non-P bead, a dead end or a revisit.
 */
export function fibers(s: Snapshot, loop: Loop): FibersResult {
  const { px, py } = loopXY(s, loop);
  const m = px.length;
  const out: Fiber[] = [];
  const hairB: number[] = [], hairL: number[] = [];
  let hairs = 0, struts = 0;
  const minHairOut = 3 * s.l0;
  for (const w of loop.beads) {
    const root = s.side[w];
    if (root < 0 || root >= s.n || s.mat[root] !== P) continue;
    let beads = 1, length = 0, tip = root, from = -1;
    for (let guard = 0; guard < s.n; guard++) {
      const a = s.next[tip], b = s.prev[tip];
      const go = a >= 0 && a !== from && a !== root ? a : b >= 0 && b !== from && b !== root ? b : -1;
      if (go < 0 || go >= s.n || s.mat[go] !== P) break;
      length += Math.hypot(s.x[go] - s.x[tip], s.y[go] - s.y[tip]);
      from = tip;
      tip = go;
      beads++;
    }
    const tx = s.x[tip], ty = s.y[tip];
    const tipOut = insidePoly(px, py, m, tx, ty) ? 0 : segDist(px, py, m, tx, ty);
    const dir = s.sideDir[root];
    out.push({ root, wall: w, sideDir: dir, beads, length, tip, tipOut });
    if (dir > 0 && beads >= 4 && tipOut >= minHairOut) { hairs++; hairB.push(beads); hairL.push(length); }
    if (dir < 0 && beads >= 4) struts++;
  }
  const hairMedianBeads = median(hairB), hairMaxBeads = hairB.length ? Math.max(...hairB) : null;
  return {
    fibers: out, hairs, struts, hairMedianBeads, hairMaxBeads,
    hairMedianLength: median(hairL), hairMaxLength: hairL.length ? Math.max(...hairL) : null,
    hairLengthSpread: hairMaxBeads !== null && hairMedianBeads ? hairMaxBeads / hairMedianBeads : null,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Excursions and lumens (Amendment 3)

/**
 * Outward fingers and inward folds of the wall against the grain mass. The reference outline is the ellipse with the
 * grains' centroid and second moments: for a uniform ellipse the variance along a principal axis is (semi-axis)²/4,
 * so the semi-axes are a = 2·√λ1, b = 2·√λ2 (λ the covariance eigenvalues, population form). Its area π·a·b is then
 * the grains' own estimate of (grain count × area per grain); no wall length or loop area enters. The ellipse is the
 * mass of grain centres: a wall resting on the outer grains sits about one grain radius outside it (ρ ≈ 1 + σ/r), so
 * on a body of grain radius under ~10 the whole wall reads out (reported as `whole: 'out'`, fingers 0).
 */
export function excursions(
  s: Snapshot, loop: Loop, grainIdx: ArrayLike<number>, opts: ExcursionOptions = {},
): ExcursionsResult {
  const outside = opts.outside ?? 1.15, inside = opts.inside ?? 0.85;
  const absolute = opts.outside === undefined && opts.inside === undefined;
  const outAbs = opts.outAbs ?? 4, inAbs = opts.inAbs ?? 4;
  const minGap = opts.minGap ?? 2, minGrains = opts.minGrains ?? 20;
  const k = grainIdx.length;
  const none: ExcursionsResult = {
    grains: k, ex: null, ey: null, a: null, b: null, angle: null, fingers: null, infolds: null, whole: null,
    outShare: null, inShare: null, rhoMin: null, rhoMax: null, spacing: null,
    fingerWidth: null, fingerLength: null, infoldWidth: null, infoldDepth: null,
  };
  const m = loop.beads.length;
  if (k < minGrains || m < 3) return none;
  let mx = 0, my = 0;
  for (let q = 0; q < k; q++) { mx += s.x[grainIdx[q]]; my += s.y[grainIdx[q]]; }
  mx /= k; my /= k;
  let cxx = 0, cxy = 0, cyy = 0;
  for (let q = 0; q < k; q++) {
    const dx = s.x[grainIdx[q]] - mx, dy = s.y[grainIdx[q]] - my;
    cxx += dx * dx; cxy += dx * dy; cyy += dy * dy;
  }
  cxx /= k; cxy /= k; cyy /= k;
  const half = (cxx + cyy) / 2, root = Math.hypot((cxx - cyy) / 2, cxy);
  const l1 = half + root, l2 = half - root;
  if (!(l2 > 1e-9)) return none;
  const a = 2 * Math.sqrt(l1), b = 2 * Math.sqrt(l2);
  const angle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const ca = Math.cos(angle), sa = Math.sin(angle);

  const rho = new Float64Array(m), dist = new Float64Array(m), wgt = new Float64Array(m), cls = new Int8Array(m);
  let rhoMin = Infinity, rhoMax = -Infinity;
  for (let q = 0; q < m; q++) {
    const i = loop.beads[q], j = loop.beads[(q + 1) % m];
    const dx = s.x[i] - mx, dy = s.y[i] - my;
    const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
    rho[q] = Math.hypot(u / a, v / b);
    dist[q] = Math.hypot(dx, dy);
    // Distance beyond (+) or short of (−) the ellipse along the bead's ray from the centre.
    const beyond = rho[q] > 0 ? dist[q] * (1 - 1 / rho[q]) : -Infinity;
    cls[q] = absolute ? (beyond > outAbs ? 1 : beyond < -inAbs ? -1 : 0) : rho[q] > outside ? 1 : rho[q] < inside ? -1 : 0;
    const bond = Math.hypot(s.x[j] - s.x[i], s.y[j] - s.y[i]);
    wgt[q] += bond / 2;
    wgt[(q + 1) % m] += bond / 2;
    if (rho[q] < rhoMin) rhoMin = rho[q];
    if (rho[q] > rhoMax) rhoMax = rho[q];
  }
  let wOut = 0, wIn = 0, wAll = 0, nOut = 0, nIn = 0;
  for (let q = 0; q < m; q++) {
    wAll += wgt[q];
    if (cls[q] > 0) { wOut += wgt[q]; nOut++; } else if (cls[q] < 0) { wIn += wgt[q]; nIn++; }
  }
  /** Circular runs of class c: [first, last] bead positions, merged across gaps of fewer than minGap beads. */
  const runsOf = (c: number): [number, number][] => {
    const at: number[] = [];
    for (let q = 0; q < m; q++) if (cls[q] === c) at.push(q);
    if (at.length === 0 || at.length === m) return []; // a run with no ends is not an excursion: see `whole`
    const breaks: number[] = []; // positions in `at` that start a run (the bead after a gap of ≥ minGap)
    let widest = 0, widestGap = -1;
    for (let t = 0; t < at.length; t++) {
      const prev = at[(t - 1 + at.length) % at.length];
      const gap = (at[t] - prev - 1 + m) % m;
      if (gap >= minGap) breaks.push(t);
      if (gap > widestGap) { widestGap = gap; widest = t; }
    }
    if (breaks.length === 0) breaks.push(widest); // every gap is short: one run, starting after the widest gap
    return breaks.map((t, h) => {
      const end = (breaks[(h + 1) % breaks.length] - 1 + at.length) % at.length;
      return [at[t], at[end]] as [number, number];
    });
  };
  // Width, and the farthest excursion beyond (+1) or inside (−1) the ellipse along each bead's ray from the centre.
  const measure = (runs: [number, number][], sign: number) => {
    const width: number[] = [], reach: number[] = [];
    for (const [p, q] of runs) {
      width.push(Math.hypot(s.x[loop.beads[q]] - s.x[loop.beads[p]], s.y[loop.beads[q]] - s.y[loop.beads[p]]));
      let best = 0;
      for (let t = p; ; t = (t + 1) % m) {
        if (rho[t] > 0) best = Math.max(best, sign * (rho[t] - 1) * (dist[t] / rho[t]));
        if (t === q) break;
      }
      reach.push(best);
    }
    return { width: median(width), reach: median(reach) };
  };
  const outRuns = runsOf(1), inRuns = runsOf(-1);
  const fo = measure(outRuns, 1), fi = measure(inRuns, -1);
  const total = outRuns.length + inRuns.length;
  return {
    grains: k, ex: mx, ey: my, a, b, angle,
    fingers: outRuns.length, infolds: inRuns.length,
    whole: nOut === m ? 'out' : nIn === m ? 'in' : null,
    outShare: wAll > 0 ? wOut / wAll : 0, inShare: wAll > 0 ? wIn / wAll : 0,
    rhoMin, rhoMax,
    spacing: total > 0 ? loop.perimeter / total : null,
    fingerWidth: fo.width, fingerLength: fo.reach, infoldWidth: fi.width, infoldDepth: fi.reach,
  };
}

/**
 * Empty chambers inside the loop. A raster of cell `sigma / 2` over the loop's bounding box; a cell is inside by the
 * even-odd rule at its centre and empty when no grain of `grainIdx` lies within 2σ of that centre. Connected
 * (4-neighbour) inside-and-empty regions of at least `minArea` are lumens. The area is the eroded one: a void of
 * radius R reads as about π(R − 2σ)², and a wall standing more than 2σ off its grains reads as a ring-shaped lumen.
 */
export function lumens(s: Snapshot, loop: Loop, grainIdx: ArrayLike<number>, sigma = SIGMA, minArea = 20): LumensResult {
  const { px, py } = loopXY(s, loop);
  const m = px.length;
  const cell = sigma / 2, reach = 2 * sigma, reach2 = reach * reach;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let q = 0; q < m; q++) {
    if (px[q] < x0) x0 = px[q];
    if (px[q] > x1) x1 = px[q];
    if (py[q] < y0) y0 = py[q];
    if (py[q] > y1) y1 = py[q];
  }
  const cols = Math.floor((x1 - x0) / cell) + 1, rows = Math.floor((y1 - y0) / cell) + 1;
  const free = new Uint8Array(cols * rows); // 1 = inside and (so far) empty
  // Inside: scanline crossings at each row's centre height, filled even-odd.
  const xs: number[] = [];
  for (let r = 0; r < rows; r++) {
    const y = y0 + (r + 0.5) * cell;
    xs.length = 0;
    for (let q = 0, p = m - 1; q < m; p = q++) {
      if (py[q] > y !== py[p] > y) xs.push(((px[p] - px[q]) * (y - py[q])) / (py[p] - py[q]) + px[q]);
    }
    xs.sort((u, v) => u - v);
    for (let t = 0; t + 1 < xs.length; t += 2) {
      const c0 = Math.max(0, Math.ceil((xs[t] - x0) / cell - 0.5));
      const c1 = Math.min(cols - 1, Math.floor((xs[t + 1] - x0) / cell - 0.5));
      for (let c = c0; c <= c1; c++) free[r * cols + c] = 1;
    }
  }
  // Empty: clear every cell whose centre is within 2σ of a grain.
  for (let q = 0; q < grainIdx.length; q++) {
    const gx = s.x[grainIdx[q]], gy = s.y[grainIdx[q]];
    const c0 = Math.max(0, Math.ceil((gx - reach - x0) / cell - 0.5));
    const c1 = Math.min(cols - 1, Math.floor((gx + reach - x0) / cell - 0.5));
    const r0 = Math.max(0, Math.ceil((gy - reach - y0) / cell - 0.5));
    const r1 = Math.min(rows - 1, Math.floor((gy + reach - y0) / cell - 0.5));
    for (let r = r0; r <= r1; r++) {
      const dy = y0 + (r + 0.5) * cell - gy;
      for (let c = c0; c <= c1; c++) {
        const dx = x0 + (c + 0.5) * cell - gx;
        if (dx * dx + dy * dy < reach2) free[r * cols + c] = 0;
      }
    }
  }
  const out: Lumen[] = [];
  const stack: number[] = [];
  for (let start = 0; start < free.length; start++) {
    if (free[start] !== 1) continue;
    free[start] = 2;
    stack.push(start);
    let count = 0, sx = 0, sy = 0;
    while (stack.length) {
      const id = stack.pop()!;
      const r = Math.floor(id / cols), c = id - r * cols;
      count++;
      sx += c; sy += r;
      if (c > 0 && free[id - 1] === 1) { free[id - 1] = 2; stack.push(id - 1); }
      if (c + 1 < cols && free[id + 1] === 1) { free[id + 1] = 2; stack.push(id + 1); }
      if (r > 0 && free[id - cols] === 1) { free[id - cols] = 2; stack.push(id - cols); }
      if (r + 1 < rows && free[id + cols] === 1) { free[id + cols] = 2; stack.push(id + cols); }
    }
    const area = count * cell * cell;
    if (area >= minArea) out.push({ area, cx: x0 + (sx / count + 0.5) * cell, cy: y0 + (sy / count + 0.5) * cell });
  }
  out.sort((u, v) => v.area - u.area);
  let totalArea = 0;
  for (const l of out) totalArea += l.area;
  return { count: out.length, totalArea, largestArea: out.length ? out[0].area : 0, lumens: out };
}

// ---------------------------------------------------------------------------------------------------------------
// Census

/** One record per body (closed W loop) with every measure, plus world totals. */
export function census(s: Snapshot, opts: CensusOptions = {}): Census {
  const sigma = opts.sigma ?? SIGMA;
  const minDomain = opts.minDomain ?? 20;
  const totals = { W: 0, A: 0, B: 0, P: 0, dead: 0, food: 0, waste: 0, matter: 0 };
  for (let i = 0; i < s.n; i++) {
    const t = s.mat[i];
    if (t === W) totals.W++;
    else if (t === A) totals.A++;
    else if (t === B) totals.B++;
    else if (t === P) totals.P++;
    else if (t === DEAD) totals.dead++;
  }
  const cells = s.gw * s.gh;
  for (let c = 0; c < cells; c++) { totals.food += s.food[c]; totals.waste += s.waste[c]; }
  totals.matter = totals.W + totals.A + totals.B + totals.P + totals.food + totals.waste;

  const grid = grainGrid(s);
  const bodies: Body[] = [];
  for (const L of findLoops(s)) {
    const gi = grainsOf(s, L, grid);
    let nA = 0, nB = 0;
    for (const i of gi) if (s.mat[i] === A) nA++; else nB++;
    const genes: number[] = new Array(G).fill(0);
    for (const b of L.beads) for (let g = 0; g < G; g++) genes[g] += s.genes[b * G + g];
    for (let g = 0; g < G; g++) genes[g] /= L.beads.length;
    const f = fibers(s, L);
    const fib = {
      hairs: f.hairs, struts: f.struts, hairMedianBeads: f.hairMedianBeads, hairMaxBeads: f.hairMaxBeads,
      hairMedianLength: f.hairMedianLength, hairMaxLength: f.hairMaxLength, hairLengthSpread: f.hairLengthSpread,
    };
    bodies.push({
      key: L.key, beads: L.beads.length, signedArea: L.signedArea, cx: L.cx, cy: L.cy,
      shape: loopShape(s, L, opts),
      grains: { A: nA, B: nB },
      sorting: sorting(s, gi, sigma),
      bDomains: bDomains(s, gi, sigma, minDomain),
      layering: layering(s, L, gi),
      fibers: fib,
      excursions: excursions(s, L, gi, opts.excursions),
      lumens: lumens(s, L, gi, sigma),
      emptyRing: gi.length < 10,
      genes,
    });
  }
  return { step: s.step, totals, bodies };
}
