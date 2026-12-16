// Fold world: the live renderer for /fold/ (Canvas2D) and the frame layout the worker writes. paint.ts makes the
// stills; this draws every frame, so it trades paint.ts's per-pixel optics for pre-rendered sprites:
//
//   microscope  paper, then a low-resolution "pulp" layer (one soft, wide sprite per grain, drawn at a quarter of the
//               resolution and scaled up, so it comes out blurred) multiplied in, then one soft stained sprite per
//               grain multiplied in (overlaps darken, as stain does), then fibers in amber and walls as thin dark
//               lines with a faint halo, then a vignette. Stains are paint.ts micro's transmissions.
//   diagram     paint.ts plain: crisp discs, ink walls, amber fibers, on paper.
//
// In the microscope look the walls can be tinted by one of their bytes (`tint`): each bond takes the colour of its
// first bead's byte on a cividis ramp (perceptually even, and clear of the grains' pink and blue-green), stretched over
// the 2nd to 98th percentile of that byte among all the dish's wall beads (`tintRange`, for the page's legend).
//
// Geometry and view are paint.ts's: a view is a centre and `span`, the world width across the canvas, y down. So a
// still painted with the live view frames what is on screen. Nothing here touches the DOM at load time (the worker
// imports the frame layout from this file).

import type { View } from './paint.ts';
import { A, B, G, P, W } from './types.ts';

/** Byte length of a frame buffer for n slots. */
export function frameBytes(n: number): number { return n * (4 + 4 + 4 * 3) + n * 2 + n * G; }

/** Typed views onto a frame buffer: slots 0..n-1 of x, y (Float32), next, prev, side (Int32), mat, sideDir (Int8) and
 *  genes (n * G bytes), in that order. */
export function frameViews(buffer: ArrayBuffer, n: number) {
  let o = 0;
  const f32 = (k: number) => { const v = new Float32Array(buffer, o, k); o += 4 * k; return v; };
  const i32 = (k: number) => { const v = new Int32Array(buffer, o, k); o += 4 * k; return v; };
  const x = f32(n), y = f32(n), next = i32(n), prev = i32(n), side = i32(n);
  const mat = new Int8Array(buffer, o, n); o += n;
  const sideDir = new Int8Array(buffer, o, n); o += n;
  const genes = new Uint8Array(buffer, o, n * G);
  return { x, y, next, prev, side, mat, sideDir, genes };
}

export type FrameViews = ReturnType<typeof frameViews>;
export type Look = 'microscope' | 'diagram';

/** What the renderer needs to know about the dish. */
export interface Dish { W: number; H: number; cell: number; gw: number; gh: number; l0: number }

/** One frame to draw: the slot arrays plus the lit cells of the food grid (null when the light is uniform). */
export interface LiveFrame { n: number; v: FrameViews; lit: Uint8Array | null }

/** Grain length scale (SPEC σ). */
const SIGMA = 1.6;
const PAPER = '#f3f1ec', PAPER_OUT = '#dbd9d4';
// paint.ts micro stains (transmission at unit density) and plain inks
const T_A = [0.86, 0.47, 0.58], T_B = [0.42, 0.74, 0.76];
const INK = '#1f1d1a', INK_A = [0xd1, 0x49, 0x5b], INK_B = [0x2e, 0x7f, 0xb8], INK_P = '#e09a1c';
const PULP_DOWN = 4, PULP_PEAK = 0.08;
/** Cividis, 0 to 0.85 of the published ramp (the last stretch is too pale to read on paper), in even steps. */
export const TINT_STOPS: readonly (readonly [number, number, number])[] = [
  [0x00, 0x22, 0x4e], [0x12, 0x35, 0x70], [0x3b, 0x49, 0x6c], [0x57, 0x5d, 0x6d], [0x70, 0x71, 0x73],
  [0x8a, 0x87, 0x79], [0xa6, 0x9d, 0x75], [0xc4, 0xb5, 0x6c], [0xe4, 0xcf, 0x5b],
];
/** The ramp as a CSS gradient, for a legend. */
export const tintGradient = (dir = 'to right'): string => `linear-gradient(${dir}, ${TINT_STOPS.map((c) => `rgb(${c.join(' ')})`).join(', ')})`;
const TINT_BINS = 24;
function tintColour(q: number): string {
  const f = Math.max(0, Math.min(1, q)) * (TINT_STOPS.length - 1), k = Math.min(TINT_STOPS.length - 2, Math.floor(f)), u = f - k;
  const a = TINT_STOPS[k], b = TINT_STOPS[k + 1];
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)} ${Math.round(a[1] + (b[1] - a[1]) * u)} ${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}
const TINT_COLOURS = Array.from({ length: TINT_BINS }, (_, b) => tintColour(b / (TINT_BINS - 1)));

type Sprite = { c: HTMLCanvasElement | OffscreenCanvas; half: number };

function canvasOf(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

/** A sprite of radius r px: colour rgb (0..1 or 0..255 with `bytes`) with alpha peak * profile(d / r). */
function makeSprite(r: number, rgb: readonly number[], peak: number, profile: (q: number) => number, reach: number): Sprite {
  const half = Math.ceil(r * reach) + 1, size = 2 * half;
  const c = canvasOf(size, size), ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const img = ctx.createImageData(size, size), d = img.data;
  const R = Math.round(rgb[0] * 255), Gc = Math.round(rgb[1] * 255), Bc = Math.round(rgb[2] * 255);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const ex = px + 0.5 - half, ey = py + 0.5 - half, q = Math.sqrt(ex * ex + ey * ey) / r;
    const a = peak * profile(q), o = (py * size + px) * 4;
    d[o] = R; d[o + 1] = Gc; d[o + 2] = Bc; d[o + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
  }
  ctx.putImageData(img, 0, 0);
  return { c, half };
}

const soft = (q: number) => Math.pow(2, -(q * q * q * q)); // paint.ts micro grain: 2^-((d/r)^4)
const gauss = (q: number) => Math.exp(-0.5 * q * q);
const disc = (r: number) => (q: number) => Math.max(0, Math.min(1, r + 0.5 - q * r)); // anti-aliased edge at radius r px

export class LiveRenderer {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  look: Look = 'microscope';
  /** Byte index to tint the walls by in the microscope look, or null for plain walls. */
  tint: number | null = null;
  /** The byte values the tint ramp spans in the last draw (null when no tint was drawn). */
  tintRange: [number, number] | null = null;
  view: View = { cx: 96, cy: 96, span: 192 };
  dish: Dish = { W: 192, H: 192, cell: 4, gw: 48, gh: 48, l0: 2 };
  /** Device pixels per CSS pixel the backing store was sized with. */
  dpr = 1;
  private sprites = new Map<string, Sprite>();
  private pulp: HTMLCanvasElement | OffscreenCanvas | null = null;
  private vignette: { key: string; c: HTMLCanvasElement | OffscreenCanvas } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  /** Size the backing store to the element's CSS size times the device pixel ratio. True if it changed. */
  resize(): boolean {
    const dpr = Math.min(3, window.devicePixelRatio || 1), r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (w === this.canvas.width && h === this.canvas.height && dpr === this.dpr) return false;
    this.canvas.width = w; this.canvas.height = h; this.dpr = dpr;
    return true;
  }

  /** Device pixels per world unit, and the offsets: px = x * scale + ox. */
  transform(): { scale: number; ox: number; oy: number } {
    const w = this.canvas.width, h = this.canvas.height, scale = w / this.view.span;
    return { scale, ox: w / 2 - this.view.cx * scale, oy: h / 2 - this.view.cy * scale };
  }

  /** The world point under a CSS-pixel offset inside the canvas. */
  toWorld(cssX: number, cssY: number): [number, number] {
    const t = this.transform();
    return [(cssX * this.dpr - t.ox) / t.scale, (cssY * this.dpr - t.oy) / t.scale];
  }

  /** Zoom by `factor` (> 1 zooms in) keeping the world point under (cssX, cssY) still. */
  zoomAt(factor: number, cssX: number, cssY: number): void {
    const [wx, wy] = this.toWorld(cssX, cssY);
    const span = Math.min(4 * Math.max(this.dish.W, this.dish.H), Math.max(6, this.view.span / factor));
    const k = span / this.view.span;
    this.view = { cx: wx + (this.view.cx - wx) * k, cy: wy + (this.view.cy - wy) * k, span };
  }

  panBy(cssDx: number, cssDy: number): void {
    const s = this.view.span / (this.canvas.width / this.dpr);
    this.view = { ...this.view, cx: this.view.cx - cssDx * s, cy: this.view.cy - cssDy * s };
  }

  dishView(): View {
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    return { cx: this.dish.W / 2, cy: this.dish.H / 2, span: Math.max(this.dish.W, this.dish.H * aspect) };
  }

  /** A view framing every live wall and fiber bead with a margin (the whole dish if there are none). */
  bodiesView(f: LiveFrame, pad = 0.12): View {
    const { x, y, mat } = f.v;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < f.n; i++) {
      const m = mat[i];
      if (m !== W && m !== P) continue;
      if (x[i] < x0) x0 = x[i]; if (x[i] > x1) x1 = x[i];
      if (y[i] < y0) y0 = y[i]; if (y[i] > y1) y1 = y[i];
    }
    if (x0 > x1) return this.dishView();
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const ext = Math.max(x1 - x0, (y1 - y0) * aspect, 16 * this.dish.l0);
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, span: ext * (1 + 2 * pad) };
  }

  private sprite(key: string, make: () => Sprite): Sprite {
    let s = this.sprites.get(key);
    if (!s) {
      if (this.sprites.size > 64) this.sprites.clear();
      s = make(); this.sprites.set(key, s);
    }
    return s;
  }

  draw(f: LiveFrame | null): void {
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height, t = this.transform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = PAPER_OUT; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = PAPER; ctx.fillRect(t.ox, t.oy, this.dish.W * t.scale, this.dish.H * t.scale);
    this.tintRange = null;
    if (!f) return;
    if (f.lit) this.drawLight(f.lit, t);
    if (this.look === 'microscope') this.drawMicro(f, t); else this.drawDiagram(f, t);
  }

  /** Lit cells of patchy light: a pale warm wash, multiplied in. */
  private drawLight(lit: Uint8Array, t: { scale: number; ox: number; oy: number }): void {
    const ctx = this.ctx, { cell, gw } = this.dish, cs = cell * t.scale;
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(251, 246, 230)';
    ctx.beginPath();
    for (let c = 0; c < lit.length; c++) if (lit[c]) ctx.rect(Math.floor((c % gw) * cs + t.ox), Math.floor(Math.floor(c / gw) * cs + t.oy), Math.ceil(cs) + 1, Math.ceil(cs) + 1);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Draws `sprite` at every grain of material m inside the canvas (with margin), scaled by `k` (for the pulp layer). */
  private grains(ctx: CanvasRenderingContext2D, f: LiveFrame, m: number, sp: Sprite, t: { scale: number; ox: number; oy: number }, k: number, w: number, h: number): void {
    const { x, y, mat } = f.v, half = sp.half, img = sp.c as CanvasImageSource, sc = t.scale * k, ox = t.ox * k, oy = t.oy * k;
    for (let i = 0; i < f.n; i++) {
      if (mat[i] !== m) continue;
      const px = x[i] * sc + ox, py = y[i] * sc + oy;
      if (px < -half || py < -half || px > w + half || py > h + half) continue;
      ctx.drawImage(img, (px - half) | 0, (py - half) | 0);
    }
  }

  /** Every bond of material m (i -> next[i] within the material; for fibers also the root link) into the current path. */
  private bonds(ctx: CanvasRenderingContext2D, f: LiveFrame, m: number, t: { scale: number; ox: number; oy: number }): void {
    const { x, y, mat, next, side, sideDir } = f.v, n = f.n;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (mat[i] !== m) continue;
      const j = next[i];
      if (j >= 0 && j < n && mat[j] === m) { ctx.moveTo(x[i] * t.scale + t.ox, y[i] * t.scale + t.oy); ctx.lineTo(x[j] * t.scale + t.ox, y[j] * t.scale + t.oy); }
      if (m === P && sideDir[i] !== 0) {
        const s = side[i];
        if (s >= 0 && s < n && mat[s] === W) { ctx.moveTo(x[i] * t.scale + t.ox, y[i] * t.scale + t.oy); ctx.lineTo(x[s] * t.scale + t.ox, y[s] * t.scale + t.oy); }
      }
    }
  }

  private hasMat(f: LiveFrame, m: number): boolean {
    const mat = f.v.mat;
    for (let i = 0; i < f.n; i++) if (mat[i] === m) return true;
    return false;
  }

  private drawMicro(f: LiveFrame, t: { scale: number; ox: number; oy: number }): void {
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height, dpr = this.dpr;
    // pulp: wide faint gaussians at a quarter of the resolution, scaled up (the upscale is the blur)
    const pw = Math.ceil(w / PULP_DOWN), ph = Math.ceil(h / PULP_DOWN);
    if (!this.pulp || this.pulp.width !== pw || this.pulp.height !== ph) this.pulp = canvasOf(pw, ph);
    const pctx = this.pulp.getContext('2d') as CanvasRenderingContext2D;
    pctx.globalCompositeOperation = 'source-over'; pctx.fillStyle = '#fff'; pctx.fillRect(0, 0, pw, ph);
    pctx.globalCompositeOperation = 'multiply';
    const rPulp = Math.max(0.8, (1.0 * SIGMA * t.scale) / PULP_DOWN), kp = Math.round(rPulp * 4) / 4;
    // the sprite's width follows the zoom, so how many overlap at a point (and so the tint of packed pulp) does not
    const pulpPeak = PULP_PEAK;
    const pulpA = this.sprite(`pa${kp}:${pulpPeak.toFixed(3)}`, () => makeSprite(kp, T_A, pulpPeak, gauss, 2.5));
    const pulpB = this.sprite(`pb${kp}:${pulpPeak.toFixed(3)}`, () => makeSprite(kp, T_B, pulpPeak, gauss, 2.5));
    this.grains(pctx, f, A, pulpA, t, 1 / PULP_DOWN, pw, ph);
    this.grains(pctx, f, B, pulpB, t, 1 / PULP_DOWN, pw, ph);
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.pulp as CanvasImageSource, 0, 0, pw * PULP_DOWN, ph * PULP_DOWN);
    // granules: soft-edged stained discs (paint.ts micro: radius 0.42 sigma, peak density 0.8); below about a pixel
    // a smaller, fainter dot of the same mass
    const rg = 0.42 * SIGMA * t.scale, rd = Math.max(0.9, rg), kr = Math.round(rd * 4) / 4;
    const peak = Math.min(0.85, 0.8 * (rg / rd) ** 2 + 0.05);
    const spA = this.sprite(`ga${kr}:${peak.toFixed(3)}`, () => makeSprite(kr, T_A, peak, soft, 1.6));
    const spB = this.sprite(`gb${kr}:${peak.toFixed(3)}`, () => makeSprite(kr, T_B, peak, soft, 1.6));
    this.grains(ctx, f, A, spA, t, 1, w, h);
    this.grains(ctx, f, B, spB, t, 1, w, h);
    // fibers: thin amber
    if (this.hasMat(f, P)) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      this.bonds(ctx, f, P, t);
      ctx.strokeStyle = 'rgba(214, 142, 40, 0.9)'; ctx.lineWidth = Math.min(1.6 * dpr, Math.max(0.7 * dpr, 0.12 * t.scale)); ctx.stroke();
    }
    // walls: a faint wide halo, then a thin dark membrane
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    this.bonds(ctx, f, W, t);
    const lw = Math.min(2.2 * dpr, Math.max(0.9 * dpr, 0.2 * t.scale));
    ctx.strokeStyle = 'rgba(70, 52, 72, 0.14)'; ctx.lineWidth = 3.2 * lw; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    if (this.tint === null) { ctx.strokeStyle = 'rgba(38, 30, 40, 0.88)'; ctx.lineWidth = lw; ctx.stroke(); }
    else this.tintedWalls(ctx, f, t, this.tint, lw);
    // vignette
    const key = `${w}x${h}`;
    if (!this.vignette || this.vignette.key !== key) {
      const c = canvasOf(w, h), v = c.getContext('2d') as CanvasRenderingContext2D;
      const g = v.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#fbfaf8'); g.addColorStop(1, '#d6d2cc');
      v.fillStyle = g; v.fillRect(0, 0, w, h);
      this.vignette = { key, c };
    }
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.vignette.c as CanvasImageSource, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Walls tinted by byte `g`: a dark casing, then one path per colour bin (a stroke style per bond is too slow). */
  private tintedWalls(ctx: CanvasRenderingContext2D, f: LiveFrame, t: { scale: number; ox: number; oy: number }, g: number, lw: number): void {
    const { x, y, mat, next, genes } = f.v, n = f.n, hist = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < n; i++) if (mat[i] === W) { hist[genes[i * G + g]]++; total++; }
    if (!total) return;
    const at = (q: number) => { const want = q * (total - 1); let c = 0; for (let v = 0; v < 256; v++) { c += hist[v]; if (c > want) return v; } return 255; };
    let lo = at(0.02), hi = at(0.98);
    if (hi - lo < 16) { const mid = (lo + hi) / 2; lo = Math.max(0, mid - 8); hi = Math.min(255, lo + 16); lo = hi - 16; }
    this.tintRange = [lo, hi];
    ctx.strokeStyle = 'rgba(28, 24, 30, 0.9)'; ctx.lineWidth = 2.2 * lw; ctx.stroke();
    const paths = Array.from({ length: TINT_BINS }, () => new Path2D());
    for (let i = 0; i < n; i++) {
      if (mat[i] !== W) continue;
      const j = next[i];
      if (j < 0 || j >= n || mat[j] !== W) continue;
      const b = Math.max(0, Math.min(TINT_BINS - 1, Math.round(((genes[i * G + g] - lo) / (hi - lo)) * (TINT_BINS - 1))));
      paths[b].moveTo(x[i] * t.scale + t.ox, y[i] * t.scale + t.oy); paths[b].lineTo(x[j] * t.scale + t.ox, y[j] * t.scale + t.oy);
    }
    ctx.lineWidth = 1.3 * lw;
    for (let b = 0; b < TINT_BINS; b++) { ctx.strokeStyle = TINT_COLOURS[b]; ctx.stroke(paths[b]); }
  }

  private drawDiagram(f: LiveFrame, t: { scale: number; ox: number; oy: number }): void {
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height, dpr = this.dpr;
    ctx.globalCompositeOperation = 'source-over';
    const r = Math.max(0.6 * dpr, 0.5 * SIGMA * t.scale), kr = Math.round(r * 4) / 4;
    const spA = this.sprite(`da${kr}`, () => makeSprite(kr, INK_A.map((v) => v / 255), 0.9, disc(kr), 1.05));
    const spB = this.sprite(`db${kr}`, () => makeSprite(kr, INK_B.map((v) => v / 255), 0.9, disc(kr), 1.05));
    this.grains(ctx, f, A, spA, t, 1, w, h);
    this.grains(ctx, f, B, spB, t, 1, w, h);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (this.hasMat(f, P)) {
      this.bonds(ctx, f, P, t);
      ctx.strokeStyle = INK_P; ctx.lineWidth = Math.min(1.6 * dpr, Math.max(0.6 * dpr, 0.12 * t.scale)); ctx.stroke();
    }
    this.bonds(ctx, f, W, t);
    ctx.strokeStyle = INK; ctx.lineWidth = Math.min(2.4 * dpr, Math.max(0.8 * dpr, 0.2 * t.scale)); ctx.stroke();
    // the dish edge
    ctx.strokeStyle = 'rgba(31, 29, 26, 0.35)'; ctx.lineWidth = dpr;
    ctx.strokeRect(t.ox, t.oy, this.dish.W * t.scale, this.dish.H * t.scale);
  }
}

/** Wheel, drag and pinch on `canvas` move the renderer's view; `changed` is called after each move. */
export function attachViewControls(r: LiveRenderer, changed: () => void): void {
  const c = r.canvas, pts = new Map<number, { x: number; y: number }>();
  const local = (e: { clientX: number; clientY: number }) => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e), dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    r.zoomAt(Math.exp(-dy * 0.0015), p.x, p.y); changed();
  }, { passive: false });
  c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); });
  c.addEventListener('pointermove', (e) => {
    const prev = pts.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    if (pts.size === 1) r.panBy(p.x - prev.x, p.y - prev.y);
    else if (pts.size === 2) {
      const other = [...pts.entries()].find(([id]) => id !== e.pointerId)![1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(p.x - other.x, p.y - other.y);
      const mx0 = (prev.x + other.x) / 2, my0 = (prev.y + other.y) / 2, mx1 = (p.x + other.x) / 2, my1 = (p.y + other.y) / 2;
      r.panBy(mx1 - mx0, my1 - my0);
      if (d0 > 0 && d1 > 0) r.zoomAt(d1 / d0, mx1, my1);
    }
    pts.set(e.pointerId, p); changed();
  });
  const up = (e: PointerEvent) => { pts.delete(e.pointerId); };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
}
