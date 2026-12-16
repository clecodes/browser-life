// Fold world: stills from a Snapshot, headless. Pure (no canvas, no DOM): Snapshot -> RGBA bytes, so the same code
// runs in the lab, in Deno (tools/fold/stills.ts) and in Node tests. Everything drawn is a particle or a bond; no
// texture or noise is invented, so two paints of one snapshot are byte-identical.
//
// Geometry: image x grows with world x, image y grows with world y (y down, as the kernel stores it). A view is a
// centre and `span`, the world width shown across the image; the visible world height is span * height / width.
//
// Modes:
//   plain  the instrument: wall bonds as crisp anti-aliased ink lines, A and B grains as discs of radius sigma / 2 in
//          two colours, fiber bonds as thinner amber lines, on paper.
//   micro  a light-microscope look built only from the particles: a soft-edged disc per grain and gaussian-convolved
//          bonds into one density buffer per material, composed by Beer-Lambert absorption through a stain per
//          material (rose A, teal B, dark walls, amber fibers). Locally averaged grain density adds a pulp tint behind
//          the granules, and where grains crowd they mix toward a blurred copy (a stand-in for depth of field), so
//          crowded pulp reads darker and softer; walls and fibers stay sharp. Faint vignette. `background: "dark"`
//          gives a dark-field variant (the same densities scatter light on black).
//   genes  wall and fiber bonds coloured by one gene byte (`gene`, default G_C0) on a perceptual ramp over a dark
//          outline; grains pale. A bond takes the colour of the bead it leaves (i for i -> next[i]; the root P
//          bead for its link to the wall).

import { A, B, DEAD, G, G_C0, P, W, type Snapshot } from './types.ts';

export interface View { cx: number; cy: number; span: number }
export type PaintMode = 'micro' | 'plain' | 'genes';
/** "paper" (#f3f1ec), "dark" (near-black, dark field in micro), or an RGB triple 0..255. */
export type Background = 'paper' | 'dark' | readonly [number, number, number];
export interface PaintOptions {
  width: number; height: number;
  /** Defaults to the whole dish. */
  view?: View;
  mode?: PaintMode;
  background?: Background;
  /** Gene byte index coloured in "genes" mode (0 .. G-1). Default G_C0. */
  gene?: number;
}

/** Grain diameter scale of the pair force (SPEC). Grains are drawn with radius SIGMA / 2. */
export const SIGMA = 1.6;
const PAPER = [0xf3 / 255, 0xf1 / 255, 0xec / 255] as const;
const DARK = [0.035, 0.04, 0.045] as const;

/** World to pixel: px = x * scale + ox, py = y * scale + oy (pixel centres at integer + 0.5). */
export function viewTransform(view: View, width: number, height: number): { scale: number; ox: number; oy: number } {
  const scale = width / view.span;
  return { scale, ox: width / 2 - view.cx * scale, oy: height / 2 - view.cy * scale };
}

/** The whole dish, centred, fitted inside an image of aspect width / height. */
export function dishView(s: Snapshot, aspect = 1): View {
  return { cx: s.W / 2, cy: s.H / 2, span: Math.max(s.W, s.H * aspect) };
}

/** A view framing every live W bead with a margin of `pad` times the framed extent (the whole dish if no W lives). */
export function fitView(s: Snapshot, pad = 0.08, aspect = 1): View {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < s.n; i++) {
    if (s.mat[i] !== W) continue;
    const x = s.x[i], y = s.y[i];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x0 > x1) return dishView(s, aspect);
  const ext = Math.max(x1 - x0, (y1 - y0) * aspect, 8 * s.l0, 4 * SIGMA);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, span: ext * (1 + 2 * pad) };
}

function bgColour(bg: Background | undefined, fallback: readonly number[]): readonly number[] {
  if (bg === undefined) return fallback;
  if (bg === 'paper') return PAPER;
  if (bg === 'dark') return DARK;
  return [bg[0] / 255, bg[1] / 255, bg[2] / 255];
}

const live = (s: Snapshot, j: number): boolean => j >= 0 && j < s.n && s.mat[j] !== DEAD;

/** Calls f(i, j) for every bond whose first bead has material `m`: i -> next[i] within the material, and for P also
 *  the root link to its wall bead. */
function eachBond(s: Snapshot, m: number, f: (i: number, j: number) => void): void {
  for (let i = 0; i < s.n; i++) {
    if (s.mat[i] !== m) continue;
    const j = s.next[i];
    if (live(s, j) && s.mat[j] === m) f(i, j);
    if (m === P && s.sideDir[i] !== 0 && live(s, s.side[i]) && s.mat[s.side[i]] === W) f(i, s.side[i]);
  }
}

// ---- plain and genes: anti-aliased coverage, painted "over" ----

function clampBox(c0: number, c1: number, lim: number): [number, number] {
  return [Math.max(0, Math.floor(c0)), Math.min(lim - 1, Math.ceil(c1))];
}

function inkSegment(rgb: Float32Array, w: number, h: number, ax: number, ay: number, bx: number, by: number,
  hw: number, col: readonly number[], alpha: number): void {
  const [x0, x1] = clampBox(Math.min(ax, bx) - hw - 1, Math.max(ax, bx) + hw + 1, w);
  const [y0, y1] = clampBox(Math.min(ay, by) - hw - 1, Math.max(ay, by) + hw + 1, h);
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  for (let py = y0; py <= y1; py++) {
    const qy = py + 0.5 - ay;
    for (let px = x0; px <= x1; px++) {
      const qx = px + 0.5 - ax;
      let t = len2 > 0 ? (qx * dx + qy * dy) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = qx - t * dx, ey = qy - t * dy;
      const cov = hw + 0.5 - Math.sqrt(ex * ex + ey * ey);
      if (cov <= 0) continue;
      const c = (cov > 1 ? 1 : cov) * alpha, o = (py * w + px) * 3;
      rgb[o] += (col[0] - rgb[o]) * c;
      rgb[o + 1] += (col[1] - rgb[o + 1]) * c;
      rgb[o + 2] += (col[2] - rgb[o + 2]) * c;
    }
  }
}

function inkDisc(rgb: Float32Array, w: number, h: number, cx: number, cy: number, r: number, col: readonly number[], alpha: number): void {
  const [x0, x1] = clampBox(cx - r - 1, cx + r + 1, w);
  const [y0, y1] = clampBox(cy - r - 1, cy + r + 1, h);
  for (let py = y0; py <= y1; py++) {
    const ey = py + 0.5 - cy;
    for (let px = x0; px <= x1; px++) {
      const ex = px + 0.5 - cx;
      const cov = r + 0.5 - Math.sqrt(ex * ex + ey * ey);
      if (cov <= 0) continue;
      const c = (cov > 1 ? 1 : cov) * alpha, o = (py * w + px) * 3;
      rgb[o] += (col[0] - rgb[o]) * c;
      rgb[o + 1] += (col[1] - rgb[o + 1]) * c;
      rgb[o + 2] += (col[2] - rgb[o + 2]) * c;
    }
  }
}

/** Background with the region outside the dish a shade darker (lighter on dark backgrounds). */
function fillBackground(s: Snapshot, w: number, h: number, t: ReturnType<typeof viewTransform>, bg: readonly number[]): Float32Array {
  const rgb = new Float32Array(w * h * 3);
  const lum = 0.3 * bg[0] + 0.59 * bg[1] + 0.11 * bg[2];
  const out = lum > 0.5 ? bg.map((c) => c * 0.9) : bg.map((c) => c + 0.03);
  for (let py = 0; py < h; py++) {
    const y = (py + 0.5 - t.oy) / t.scale, rowIn = y >= 0 && y <= s.H;
    for (let px = 0; px < w; px++) {
      const x = (px + 0.5 - t.ox) / t.scale, c = rowIn && x >= 0 && x <= s.W ? bg : out, o = (py * w + px) * 3;
      rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
    }
  }
  return rgb;
}

const hex = (v: number): readonly number[] => [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
const INK = hex(0x1f1d1a), INK_A = hex(0xd1495b), INK_B = hex(0x2e7fb8), INK_P = hex(0xe09a1c);
const PALE_A = hex(0xe9b9c1), PALE_B = hex(0xb4d3e3);

// Viridis, five stops: perceptually even, and no stop equals paper.
const RAMP = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]].map((c) => c.map((v) => v / 255));
/** Ramp colour for a byte 0..255. */
export function geneColour(g: number): readonly number[] {
  const t = (g / 255) * (RAMP.length - 1), k = Math.min(RAMP.length - 2, Math.floor(t)), f = t - k;
  const a = RAMP[k], b = RAMP[k + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

function paintInk(s: Snapshot, w: number, h: number, view: View, bg: readonly number[], genes: number | null): Float32Array {
  const t = viewTransform(view, w, h);
  const rgb = fillBackground(s, w, h, t, bg);
  const X = (i: number) => s.x[i] * t.scale + t.ox, Y = (i: number) => s.y[i] * t.scale + t.oy;
  const r = Math.max(0.6, 0.5 * SIGMA * t.scale);
  const m = r + 2;
  const grains = (mat: number, col: readonly number[], alpha: number) => {
    for (let i = 0; i < s.n; i++) {
      if (s.mat[i] !== mat) continue;
      const px = X(i), py = Y(i);
      if (px < -m || py < -m || px > w + m || py > h + m) continue;
      inkDisc(rgb, w, h, px, py, r, col, alpha);
    }
  };
  const fiberHw = Math.min(1.6, Math.max(0.5, 0.12 * t.scale));
  const wallHw = Math.min(genes === null ? 2.4 : 3.2, Math.max(genes === null ? 0.7 : 1.0, (genes === null ? 0.2 : 0.3) * t.scale));
  if (genes === null) {
    grains(A, INK_A, 0.9);
    grains(B, INK_B, 0.9);
    eachBond(s, P, (i, j) => inkSegment(rgb, w, h, X(i), Y(i), X(j), Y(j), fiberHw, INK_P, 1));
    eachBond(s, W, (i, j) => inkSegment(rgb, w, h, X(i), Y(i), X(j), Y(j), wallHw, INK, 1));
  } else {
    grains(A, PALE_A, 0.85);
    grains(B, PALE_B, 0.85);
    const col = (i: number) => geneColour(s.genes[i * G + genes]);
    eachBond(s, P, (i, j) => inkSegment(rgb, w, h, X(i), Y(i), X(j), Y(j), fiberHw + 0.6, INK, 1));
    eachBond(s, P, (i, j) => inkSegment(rgb, w, h, X(i), Y(i), X(j), Y(j), fiberHw, col(i), 1));
    eachBond(s, W, (i, j) => inkSegment(rgb, w, h, X(i), Y(i), X(j), Y(j), wallHw + 0.8, INK, 1));
    eachBond(s, W, (i, j) => inkSegment(rgb, w, h, X(i), Y(i), X(j), Y(j), wallHw, col(i), 1));
  }
  return rgb;
}

// ---- micro: densities, blur, absorption ----

/** erf, Abramowitz-Stegun 7.1.26 (|error| < 1.5e-7). */
function erf(x: number): number {
  const s = x < 0 ? -1 : 1, a = x < 0 ? -x : x, t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

/** Adds a peak-`amp` gaussian (std `sd` px) at (cx, cy). */
function splatDot(d: Float32Array, w: number, h: number, cx: number, cy: number, sd: number, amp: number): void {
  const R = 3 * sd, k = -0.5 / (sd * sd);
  const [x0, x1] = clampBox(cx - R, cx + R, w);
  const [y0, y1] = clampBox(cy - R, cy + R, h);
  for (let py = y0; py <= y1; py++) {
    const ey = py + 0.5 - cy, ky = ey * ey;
    for (let px = x0; px <= x1; px++) {
      const ex = px + 0.5 - cx;
      d[py * w + px] += amp * Math.exp(k * (ex * ex + ky));
    }
  }
}

/** Adds a soft-edged disc of radius `r` px and peak `amp` at (cx, cy): amp * 2^-((d/r)^4). */
function splatGrain(d: Float32Array, w: number, h: number, cx: number, cy: number, r: number, amp: number): void {
  const R = 2 * r, inv = 1 / (r * r);
  const [x0, x1] = clampBox(cx - R, cx + R, w);
  const [y0, y1] = clampBox(cy - R, cy + R, h);
  for (let py = y0; py <= y1; py++) {
    const ey = py + 0.5 - cy, ky = ey * ey;
    for (let px = x0; px <= x1; px++) {
      const ex = px + 0.5 - cx, q = (ex * ex + ky) * inv;
      d[py * w + px] += amp * Math.exp(-Math.LN2 * q * q);
    }
  }
}

/** Adds a uniform segment convolved with a peak-`amp` gaussian of std `sd` px: perpendicular gaussian times the erf
 *  difference along it, so consecutive bonds of a chain join without a dark knot at the bead. */
function splatSegment(d: Float32Array, w: number, h: number, ax: number, ay: number, bx: number, by: number, sd: number, amp: number): void {
  const R = 3 * sd;
  const [x0, x1] = clampBox(Math.min(ax, bx) - R, Math.max(ax, bx) + R, w);
  const [y0, y1] = clampBox(Math.min(ay, by) - R, Math.max(ay, by) + R, h);
  const dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
  if (L < 1e-6) { splatDot(d, w, h, ax, ay, sd, amp); return; }
  const ux = dx / L, uy = dy / L, k = -0.5 / (sd * sd), q = 1 / (sd * Math.SQRT2);
  for (let py = y0; py <= y1; py++) {
    const qy = py + 0.5 - ay;
    for (let px = x0; px <= x1; px++) {
      const qx = px + 0.5 - ax;
      const u = qx * ux + qy * uy, v = qx * uy - qy * ux;
      if (v > R || v < -R || u < -R || u > L + R) continue;
      d[py * w + px] += amp * Math.exp(k * v * v) * 0.5 * (erf(u * q) - erf((u - L) * q));
    }
  }
}

/** One box blur pass of half-width r along rows (stride 1) or columns (stride w), clamped at the edges. */
function boxPass(src: Float32Array, dst: Float32Array, w: number, h: number, r: number, horizontal: boolean): void {
  const len = horizontal ? w : h, lines = horizontal ? h : w, step = horizontal ? 1 : w, inv = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const base = horizontal ? l * w : l;
    let acc = src[base] * (r + 1);
    for (let k = 1; k <= r; k++) acc += src[base + Math.min(k, len - 1) * step];
    for (let k = 0; k < len; k++) {
      dst[base + k * step] = acc * inv;
      acc += src[base + Math.min(k + r + 1, len - 1) * step] - src[base + Math.max(k - r, 0) * step];
    }
  }
}

/** Gaussian blur of std `sd` px by three box passes each way; returns a new buffer. */
function blur(src: Float32Array, w: number, h: number, sd: number): Float32Array {
  // Box widths whose three-fold convolution has variance sd^2 (Kovesi).
  const n = 3, wIdeal = Math.sqrt((12 * sd * sd) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2, mIdeal = (12 * sd * sd - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4), mm = Math.round(mIdeal);
  const a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let i = 0; i < n; i++) {
    const r = ((i < mm ? wl : wu) - 1) / 2;
    if (r < 1) continue;
    boxPass(a, b, w, h, r, true);
    boxPass(b, a, w, h, r, false);
  }
  return a;
}

// Stains: transmission of each material at unit density (peak of one grain or of one bond), per channel.
const T_A = [0.86, 0.47, 0.58], T_B = [0.42, 0.74, 0.76], T_W = [0.2, 0.15, 0.22], T_P = [0.78, 0.52, 0.16];
const kOf = (T: readonly number[]) => T.map((v) => -Math.log(v));
const K_A = kOf(T_A), K_B = kOf(T_B), K_W = kOf(T_W), K_P = kOf(T_P);
/** Peak density of one grain, the share of pulp density tinting behind granules, the most a crowded pixel mixes
 *  toward the blurred copy. */
const GRAIN_PEAK = 0.8, PULP = 0.5, DOF = 0.55;
// Dark field: colour scattered by each material at saturation.
const S_A = [1.0, 0.55, 0.62], S_B = [0.45, 0.85, 0.88], S_W = [0.95, 0.95, 1.0], S_P = [1.0, 0.72, 0.3];

function paintMicro(s: Snapshot, w: number, h: number, view: View, bg: readonly number[]): Float32Array {
  const t = viewTransform(view, w, h);
  const X = (i: number) => s.x[i] * t.scale + t.ox, Y = (i: number) => s.y[i] * t.scale + t.oy;
  const N = w * h;
  const dA = new Float32Array(N), dB = new Float32Array(N), dW = new Float32Array(N), dP = new Float32Array(N);
  // Grains: a soft-edged disc of radius ~0.42 sigma (neighbours at contact stay apart). Once that disc is under a
  // pixel, a 0.7 px gaussian of the same integral instead (the disc integrates to 1.0645 * pi r^2 * peak); the switch
  // sits where the two peaks agree, so zooming out does not step the tint.
  const rg = 0.42 * SIGMA * t.scale, DISC_MASS = 1.0645, NARROW = 2 * 0.49;
  const disc = rg * rg * DISC_MASS >= NARROW;
  const gAmp = disc ? GRAIN_PEAK : (GRAIN_PEAK * rg * rg * DISC_MASS) / NARROW;
  const m = (disc ? 2 * rg : 2.1) + 1;
  for (let i = 0; i < s.n; i++) {
    const mi = s.mat[i];
    if (mi !== A && mi !== B) continue;
    const px = X(i), py = Y(i);
    if (px < -m || py < -m || px > w + m || py > h + m) continue;
    if (disc) splatGrain(mi === A ? dA : dB, w, h, px, py, rg, gAmp);
    else splatDot(mi === A ? dA : dB, w, h, px, py, 0.7, gAmp);
  }
  // Bonds: walls a thin line (sublinear in zoom so membranes stay lines, and never fainter than 0.6 when zoomed
  // out), fibers thinner still (mass kept below half a pixel).
  const w0 = 0.2 * t.scale, ws = Math.min(1.4, Math.max(0.6, w0)), wAmp = Math.min(1, Math.max(0.6, w0 / ws));
  const f0 = 0.1 * t.scale, fs = Math.min(1.0, Math.max(0.5, f0)), fAmp = Math.min(1, f0 / fs);
  eachBond(s, W, (i, j) => splatSegment(dW, w, h, X(i), Y(i), X(j), Y(j), ws, wAmp));
  eachBond(s, P, (i, j) => splatSegment(dP, w, h, X(i), Y(i), X(j), Y(j), fs, fAmp));
  // Thickness: grain density averaged over about one grain spacing is the pulp the light crosses; it tints behind
  // the granules (so it barely passes a wall) and, where it is high, the granules mix toward a slightly blurred copy (depth of field).
  const sNear = Math.min(4, Math.max(0.6, 0.3 * SIGMA * t.scale)), sFar = Math.min(24, Math.max(1.5, 1.2 * SIGMA * t.scale));
  const dAb = blur(dA, w, h, sNear), dBb = blur(dB, w, h, sNear);
  const cA = blur(dA, w, h, sFar), cB = blur(dB, w, h, sFar);
  // Mean density of close-packed grains (hexagonal, spacing ~1.4 sigma), independent of zoom.
  const packed = (GRAIN_PEAK * Math.PI * (0.42 * SIGMA) ** 2) / (0.866 * (1.4 * SIGMA) ** 2);
  const dark = 0.3 * bg[0] + 0.59 * bg[1] + 0.11 * bg[2] < 0.5;
  const out = fillBackground(s, w, h, t, bg);
  const halfDiag2 = (w * w + h * h) / 4;
  for (let py = 0; py < h; py++) {
    const ey = py + 0.5 - h / 2;
    for (let px = 0; px < w; px++) {
      const p = py * w + px, ex = px + 0.5 - w / 2;
      const f = DOF * (1 - Math.exp(-(cA[p] + cB[p]) / packed));
      const a = dA[p] + (dAb[p] - dA[p]) * f + PULP * cA[p], b = dB[p] + (dBb[p] - dB[p]) * f + PULP * cB[p];
      const wl = dW[p], fb = dP[p];
      const vig = 1 - 0.2 * ((ex * ex + ey * ey) / halfDiag2);
      const o = p * 3;
      for (let c = 0; c < 3; c++) {
        if (dark) {
          const lit = S_A[c] * (1 - Math.exp(-0.9 * a)) + S_B[c] * (1 - Math.exp(-0.9 * b))
            + S_W[c] * (1 - Math.exp(-1.6 * wl)) + S_P[c] * (1 - Math.exp(-1.2 * fb));
          out[o + c] = (out[o + c] + lit * 0.85) * vig;
        } else {
          out[o + c] *= Math.exp(-(K_A[c] * a + K_B[c] * b + K_W[c] * wl + K_P[c] * fb)) * vig;
        }
      }
    }
  }
  return out;
}

/** Paints `s` into RGBA bytes (width * height * 4, row-major, top row first, alpha 255). */
export function paint(s: Snapshot, opts: PaintOptions): Uint8ClampedArray {
  const { width: w, height: h } = opts;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) throw new Error(`paint: bad size ${w}x${h}`);
  const mode = opts.mode ?? 'micro';
  const view = opts.view ?? dishView(s, w / h);
  let rgb: Float32Array;
  if (mode === 'micro') rgb = paintMicro(s, w, h, view, bgColour(opts.background, PAPER));
  else if (mode === 'plain') rgb = paintInk(s, w, h, view, bgColour(opts.background, PAPER), null);
  else if (mode === 'genes') {
    const g = opts.gene ?? G_C0;
    if (!Number.isInteger(g) || g < 0 || g >= G) throw new Error(`paint: gene index ${g} outside 0..${G - 1}`);
    rgb = paintInk(s, w, h, view, bgColour(opts.background, PAPER), g);
  } else throw new Error(`paint: unknown mode ${String(mode)}`);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0, q = 0; p < w * h; p++, q += 3) {
    out[p * 4] = Math.round(rgb[q] * 255);
    out[p * 4 + 1] = Math.round(rgb[q + 1] * 255);
    out[p * 4 + 2] = Math.round(rgb[q + 2] * 255);
    out[p * 4 + 3] = 255;
  }
  return out;
}

/** Box-filters RGBA down by an integer `factor` (the size rounds down). */
export function shrink(rgba: Uint8ClampedArray, width: number, height: number, factor: number): { rgba: Uint8ClampedArray; width: number; height: number } {
  const f = Math.max(1, Math.floor(factor)), w = Math.max(1, Math.floor(width / f)), h = Math.max(1, Math.floor(height / f));
  if (f === 1) return { rgba, width, height };
  const out = new Uint8ClampedArray(w * h * 4), inv = 1 / (f * f);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    for (let c = 0; c < 4; c++) {
      let acc = 0;
      for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) acc += rgba[((y * f + dy) * width + x * f + dx) * 4 + c];
      out[(y * w + x) * 4 + c] = Math.round(acc * inv);
    }
  }
  return { rgba: out, width: w, height: h };
}

// ---- contact sheets ----

// 5x7 bitmap font: seven rows per glyph, bit 4 the leftmost column. Lower case draws as upper case.
const FONT: Record<string, number[]> = {
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14], '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [31, 2, 4, 2, 1, 17, 14], '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8], '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14],
  D: [28, 18, 17, 17, 17, 18, 28], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 17, 10, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  ' ': [0, 0, 0, 0, 0, 0, 0], '-': [0, 0, 0, 31, 0, 0, 0], '_': [0, 0, 0, 0, 0, 0, 31], '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8], ':': [0, 12, 12, 0, 12, 12, 0], '/': [0, 1, 2, 4, 8, 16, 0],
  '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8], '+': [0, 4, 4, 31, 4, 4, 0], '=': [0, 0, 31, 0, 31, 0, 0],
  '#': [10, 10, 31, 10, 31, 10, 10], '%': [24, 25, 2, 4, 8, 19, 3], '?': [14, 17, 1, 2, 4, 0, 4],
  '!': [4, 4, 4, 4, 4, 0, 4], '[': [14, 8, 8, 8, 8, 8, 14], ']': [14, 2, 2, 2, 2, 2, 14],
};

function drawText(rgba: Uint8ClampedArray, width: number, height: number, x: number, y: number, text: string, px: number, col: readonly number[]): void {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT['?'];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
      if (!((glyph[r] >> (4 - c)) & 1)) continue;
      for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < px; dx++) {
        const X = cx + c * px + dx, Y = y + r * px + dy;
        if (X < 0 || Y < 0 || X >= width || Y >= height) continue;
        const o = (Y * width + X) * 4;
        rgba[o] = col[0]; rgba[o + 1] = col[1]; rgba[o + 2] = col[2]; rgba[o + 3] = 255;
      }
    }
    cx += 6 * px;
  }
}

export interface Tile { rgba: Uint8ClampedArray; width: number; height: number; label?: string }

/** Lays tiles out `cols` to a row on paper, each in a cell as large as the largest tile, with its label (5x7 font,
 *  truncated to the cell) under it. */
export function contactSheet(tiles: Tile[], cols: number, gap = 8): { rgba: Uint8ClampedArray; width: number; height: number } {
  if (tiles.length === 0) throw new Error('contactSheet: no tiles');
  const nc = Math.max(1, Math.min(Math.floor(cols), tiles.length)), nr = Math.ceil(tiles.length / nc);
  const cw = Math.max(...tiles.map((t) => t.width)), ch = Math.max(...tiles.map((t) => t.height));
  const px = cw >= 256 ? 2 : 1, labelH = 7 * px + 2 * gap;
  const width = nc * cw + (nc + 1) * gap, height = nr * (ch + labelH) + gap;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    rgba[p * 4] = 0xf3; rgba[p * 4 + 1] = 0xf1; rgba[p * 4 + 2] = 0xec; rgba[p * 4 + 3] = 255;
  }
  tiles.forEach((t, k) => {
    const x0 = gap + (k % nc) * (cw + gap), y0 = gap + Math.floor(k / nc) * (ch + labelH);
    for (let y = 0; y < t.height; y++) rgba.set(t.rgba.subarray(y * t.width * 4, (y + 1) * t.width * 4), ((y0 + y) * width + x0) * 4);
    if (t.label) {
      const fit = Math.max(0, Math.floor(cw / (6 * px)));
      drawText(rgba, width, height, x0, y0 + t.height + Math.floor(gap / 2), t.label.slice(0, fit), px, [0x1f, 0x1d, 0x1a]);
    }
  });
  return { rgba, width, height };
}
