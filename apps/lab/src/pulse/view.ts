// Bioluminescent soft-body renderer for Pulse, shared identically between /pulse/ and headless tools/pulse.ts.
// Renders drifting nutrient blooms, carrion clouds, fading velocity wake trails, soft metaball/capsule bodies
// tinted by membrane hardness (emerald -> gold -> crimson), and live cyan/white bioelectric u pulses.

import { GRID, HALF_WORLD, PulseWorld, SCALE, WORLD, wrapDelta } from "./kernel.ts";

export const VIEW_PX = 512; // 4 pixels per world tile (128 * 4 = 512)
const PX_PER_TILE = VIEW_PX / GRID; // 4

// Precomputed 256-entry RGB color ramp for membrane hardness h in [0, 255]:
// 0..75: emerald soft grazers (#1ed87c -> #6be45e)
// 75..150: warm gold/amber omnivores (#eab834 -> #f47e28)
// 150..255: vivid crimson/coral hard-jawed hunters (#ee3844 -> #ff2266)
const HARD_RGB = new Uint8Array(256 * 3);
for (let h = 0; h < 256; h++) {
  let r: number;
  let g: number;
  let b: number;
  if (h < 80) {
    const t = h / 80;
    r = 30 + t * 140;
    g = 216 - t * 12;
    b = 128 - t * 68;
  } else if (h < 155) {
    const t = (h - 80) / 75;
    r = 170 + t * 76;
    g = 204 - t * 92;
    b = 60 - t * 24;
  } else {
    const t = (h - 155) / 100;
    r = 246 + t * 9;
    g = 112 - t * 76;
    b = 36 + t * 56;
  }
  HARD_RGB[h * 3] = Math.round(r);
  HARD_RGB[h * 3 + 1] = Math.round(g);
  HARD_RGB[h * 3 + 2] = Math.round(b);
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

export class PulseRenderer {
  readonly width = VIEW_PX;
  readonly height = VIEW_PX;
  /** Persistent fading velocity wake buffer (RGB * 256 fixed point in Uint16Array for crisp smooth trails). */
  private readonly wakeR = new Uint16Array(VIEW_PX * VIEW_PX);
  private readonly wakeG = new Uint16Array(VIEW_PX * VIEW_PX);
  private readonly wakeB = new Uint16Array(VIEW_PX * VIEW_PX);

  clearWakes(): void {
    this.wakeR.fill(0);
    this.wakeG.fill(0);
    this.wakeB.fill(0);
  }

  /** Decay and deposit velocity wake trails (call once per step or per rendered frame). */
  updateWakes(w: PulseWorld, decayNum = 228): void {
    const len = VIEW_PX * VIEW_PX;
    const wr = this.wakeR;
    const wg = this.wakeG;
    const wb = this.wakeB;
    for (let i = 0; i < len; i++) {
      wr[i] = (wr[i] * decayNum) >> 8;
      wg[i] = (wg[i] * decayNum) >> 8;
      wb[i] = (wb[i] * decayNum) >> 8;
    }

    const N = w.maxCells;
    for (let i = 0; i < N; i++) {
      if (!w.alive[i]) continue;
      const spd = Math.hypot(w.vx[i], w.vy[i]);
      if (spd < 14) continue;
      // Stronger luminous wake for faster gliding cells
      const intensity = Math.min(1, (spd - 14) / 95);
      const px = Math.floor((w.x[i] * VIEW_PX) / WORLD) & (VIEW_PX - 1);
      const py = Math.floor((w.y[i] * VIEW_PX) / WORLD) & (VIEW_PX - 1);
      const hi = w.h[i];
      const cr = HARD_RGB[hi * 3];
      const cg = HARD_RGB[hi * 3 + 1];
      const cb = HARD_RGB[hi * 3 + 2];
      // Blend cell tint with cool bioluminescent cyan wake
      const addR = Math.round((cr * 0.45 + 24 * 0.55) * intensity * 160);
      const addG = Math.round((cg * 0.45 + 200 * 0.55) * intensity * 160);
      const addB = Math.round((cb * 0.45 + 245 * 0.55) * intensity * 160);

      for (let oy = -1; oy <= 1; oy++) {
        const y = (py + oy + VIEW_PX) & (VIEW_PX - 1);
        const row = y * VIEW_PX;
        for (let ox = -1; ox <= 1; ox++) {
          const x = (px + ox + VIEW_PX) & (VIEW_PX - 1);
          const wt = ox === 0 && oy === 0 ? 2 : 1;
          const idx = row + x;
          wr[idx] = Math.min(65535, wr[idx] + ((addR * wt) >> 1));
          wg[idx] = Math.min(65535, wg[idx] + ((addG * wt) >> 1));
          wb[idx] = Math.min(65535, wb[idx] + ((addB * wt) >> 1));
        }
      }
    }
  }

  /** Paint the full 512x512 bioluminescent frame into an RGBA buffer (512 * 512 * 4 bytes). */
  paint(w: PulseWorld, rgba: Uint8ClampedArray): void {
    const W = VIEW_PX;
    const food = w.food;
    const carrion = w.carrion;
    const wr = this.wakeR;
    const wg = this.wakeG;
    const wb = this.wakeB;

    // 1. Background ocean + bilinearly smoothed nutrient blooms + carrion mist + wake trails
    for (let ty = 0; ty < GRID; ty++) {
      const ty1 = (ty + 1) & (GRID - 1);
      const row0 = ty << 7;
      const row1 = ty1 << 7;
      for (let tx = 0; tx < GRID; tx++) {
        const tx1 = (tx + 1) & (GRID - 1);
        const f00 = food[row0 | tx];
        const f10 = food[row0 | tx1];
        const f01 = food[row1 | tx];
        const f11 = food[row1 | tx1];
        const c00 = carrion[row0 | tx];
        const c10 = carrion[row0 | tx1];
        const c01 = carrion[row1 | tx];
        const c11 = carrion[row1 | tx1];

        const baseX = tx * PX_PER_TILE;
        const baseY = ty * PX_PER_TILE;

        for (let sy = 0; sy < PX_PER_TILE; sy++) {
          const fy = sy * 0.25;
          const py = baseY + sy;
          const pRow = py * W;
          for (let sx = 0; sx < PX_PER_TILE; sx++) {
            const fx = sx * 0.25;
            const fv =
              (f00 * (1 - fx) + f10 * fx) * (1 - fy) +
              (f01 * (1 - fx) + f11 * fx) * fy;
            const cv =
              (c00 * (1 - fx) + c10 * fx) * (1 - fy) +
              (c01 * (1 - fx) + c11 * fx) * fy;

            const fn = fv <= 0 ? 0 : Math.min(1, fv / 95);
            const cn = cv <= 0 ? 0 : Math.min(1, cv / 120);

            const pidx = pRow + baseX + sx;
            const o = pidx * 4;

            // Abyssal midnight + luminous teal-sapphire bloom + subtle amber carrion + additive wake
            const r = 5 + fn * 14 + cn * 44 + (wr[pidx] >> 8);
            const g = 10 + fn * 48 + cn * 20 + (wg[pidx] >> 8);
            const b = 17 + fn * 82 + cn * 8 + (wb[pidx] >> 8);

            rgba[o] = clampByte(r);
            rgba[o + 1] = clampByte(g);
            rgba[o + 2] = clampByte(b);
            rgba[o + 3] = 255;
          }
        }
      }
    }

    // 1b. Split-assay flume guides (top = anisotropic Purcell drag, bottom = isotropic twin)
    if (w.cfg.splitAssay) {
      const midY = W >> 1;
      for (let x = 0; x < W; x++) {
        if ((x & 7) < 5) {
          const o = (midY * W + x) * 4;
          rgba[o] = 95;
          rgba[o + 1] = 155;
          rgba[o + 2] = 185;
        }
      }
      const startX = Math.round(28 * PX_PER_TILE);
      for (let y = 0; y < W; y += 3) {
        const o = (y * W + startX) * 4;
        rgba[o] = 55;
        rgba[o + 1] = 85;
        rgba[o + 2] = 105;
      }
    }

    // 2. Soft capsules along active bonds + live cyan/white bioelectric u nerve pulses!
    const B = w.maxBonds;
    for (let e = 0; e < B; e++) {
      if (!w.bondActive[e]) continue;
      const a = w.bondA[e];
      const b = w.bondB[e];
      const dx = wrapDelta(w.x[b] - w.x[a]);
      const dy = wrapDelta(w.y[b] - w.y[a]);
      // Skip drawing across torus seam if extreme, or wrap each sample cleanly
      const ax = (w.x[a] * W) / WORLD;
      const ay = (w.y[a] * W) / WORLD;
      const sdx = (dx * W) / WORLD;
      const sdy = (dy * W) / WORLD;
      const segLen = Math.hypot(sdx, sdy);
      if (segLen < 0.2 || segLen > 40) continue;

      const isBrace = w.bondIsBrace[e] !== 0;
      const ha = w.h[a];
      const hb = w.h[b];
      const hMid = (ha + hb) >> 1;
      const cr = HARD_RGB[hMid * 3];
      const cg = HARD_RGB[hMid * 3 + 1];
      const cb = HARD_RGB[hMid * 3 + 2];

      const uAvg = (w.u[a] + w.u[b]) * 0.5;
      const pulse = uAvg > 10 ? Math.min(1, (uAvg - 10) / 100) : 0;
      const rad = isBrace ? 1.5 : 2.3;
      const steps = Math.max(4, Math.ceil(segLen * 1.4));

      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = ax + sdx * t;
        const cy = ay + sdy * t;
        // Interpolate u along bond so bioelectric wave visibly travels from a -> b!
        const uLoc = w.u[a] * (1 - t) + w.u[b] * t;
        const locPulse = uLoc > 10 ? Math.min(1, (uLoc - 10) / 100) : 0;

        const ix0 = Math.floor(cx - rad);
        const ix1 = Math.ceil(cx + rad);
        const iy0 = Math.floor(cy - rad);
        const iy1 = Math.ceil(cy + rad);

        for (let iy = iy0; iy <= iy1; iy++) {
          const py = ((iy % W) + W) & (W - 1);
          const row = py * W;
          const ddy = iy - cy;
          for (let ix = ix0; ix <= ix1; ix++) {
            const ddx = ix - cx;
            const d2 = ddx * ddx + ddy * ddy;
            const r2 = rad * rad;
            if (d2 >= r2) continue;
            const px = ((ix % W) + W) & (W - 1);
            const alpha = (1 - d2 / r2) * (isBrace ? 0.55 : 0.78);
            const o = (row + px) * 4;

            // Body capsule tint
            let rr = cr * 0.78;
            let gg = cg * 0.78;
            let bb = cb * 0.78;

            // Bright electric cyan -> incandescent white bioelectric nerve filament down the centerline!
            const core = Math.max(0, 1 - d2 / (r2 * 0.48));
            const glow = Math.max(pulse * 0.4, locPulse) * core;
            if (glow > 0.02) {
              rr = rr + (235 - rr) * glow * 0.88;
              gg = gg + (252 - gg) * glow * 0.96;
              bb = bb + (255 - bb) * glow;
            }

            rgba[o] = clampByte(rgba[o] * (1 - alpha) + rr * alpha);
            rgba[o + 1] = clampByte(rgba[o + 1] * (1 - alpha) + gg * alpha);
            rgba[o + 2] = clampByte(rgba[o + 2] * (1 - alpha) + bb * alpha);
          }
        }
      }
    }

    // 3. Soft metaball cells with bioelectric u core flash & hardness armor rim
    const N = w.maxCells;
    for (let i = 0; i < N; i++) {
      if (!w.alive[i]) continue;
      const cx = (w.x[i] * W) / WORLD;
      const cy = (w.y[i] * W) / WORLD;
      const hi = w.h[i];
      const ui = w.u[i];
      const isSpeck = w.deg[i] === 0;
      const rad = isSpeck ? 2.5 : 3.2 + (hi / 255) * 0.9;
      const r2 = rad * rad;

      const cr = HARD_RGB[hi * 3];
      const cg = HARD_RGB[hi * 3 + 1];
      const cb = HARD_RGB[hi * 3 + 2];

      const pulse = ui > 12 ? Math.min(1, (ui - 12) / 98) : 0;
      const trough = ui < -20 ? Math.min(1, (-ui - 20) / 100) : 0;
      const isHard = hi >= 145;

      const ix0 = Math.floor(cx - rad - 0.5);
      const ix1 = Math.ceil(cx + rad + 0.5);
      const iy0 = Math.floor(cy - rad - 0.5);
      const iy1 = Math.ceil(cy + rad + 0.5);

      for (let iy = iy0; iy <= iy1; iy++) {
        const py = ((iy % W) + W) & (W - 1);
        const row = py * W;
        const ddy = iy - cy;
        for (let ix = ix0; ix <= ix1; ix++) {
          const ddx = ix - cx;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 >= r2) continue;
          const px = ((ix % W) + W) & (W - 1);
          const norm = d2 / r2; // 0 at center, 1 at edge
          const falloff = 1 - norm;
          const alpha = Math.min(1, falloff * 1.45);
          const o = (row + px) * 4;

          let rr = cr * (0.72 + 0.35 * falloff);
          let gg = cg * (0.72 + 0.35 * falloff);
          let bb = cb * (0.72 + 0.35 * falloff);

          // Refractory trough cool deep tint
          if (trough > 0) {
            rr *= 1 - trough * 0.25;
            gg *= 1 - trough * 0.2;
            bb = Math.min(255, bb + trough * 45);
          }

          // Hard armored outer ring highlight on crimson hunters
          if (isHard && norm > 0.45 && norm < 0.88) {
            rr = Math.min(255, rr + 55);
            gg = Math.min(255, gg + 22);
            bb = Math.min(255, bb + 32);
          }

          // Electric cyan -> bright white bioelectric flash in cell core!
          if (pulse > 0.02) {
            const core = Math.pow(falloff, 1.3) * pulse;
            const whiteHot = Math.max(0, pulse - 0.55) * 2.2 * falloff;
            rr = rr + (52 - rr) * core * 0.8 + 210 * whiteHot;
            gg = gg + (248 - gg) * core * 0.92 + 120 * whiteHot;
            bb = bb + (255 - bb) * core + 100 * whiteHot;
          }

          rgba[o] = clampByte(rgba[o] * (1 - alpha) + rr * alpha);
          rgba[o + 1] = clampByte(rgba[o + 1] * (1 - alpha) + gg * alpha);
          rgba[o + 2] = clampByte(rgba[o + 2] * (1 - alpha) + bb * alpha);
        }
      }
    }
  }

  /**
   * Paint one horizontal row of the space-time strip (512 px wide) by taking a thin band
   * around tile y = 64 (or y = 18 in splitAssay so the top anisotropic lane is tracked!).
   * Diagonal lines = real translational swimming; vertical lines = stationary blobs.
   */
  paintStripRow(w: PulseWorld, rgbaRow: Uint8ClampedArray): void {
    const W = VIEW_PX;
    const centerTileY = w.cfg.splitAssay ? 18 : GRID >> 1;
    const bandTiles = 3;

    // Background food slice
    for (let px = 0; px < W; px++) {
      const tx = px >> 2;
      const fv = w.food[(centerTileY << 7) | tx];
      const fn = fv <= 0 ? 0 : Math.min(1, fv / 95);
      const o = px * 4;
      rgbaRow[o] = clampByte(6 + fn * 14);
      rgbaRow[o + 1] = clampByte(11 + fn * 44);
      rgbaRow[o + 2] = clampByte(19 + fn * 74);
      rgbaRow[o + 3] = 255;
    }

    // Stamp any cell within ±bandTiles of centerTileY
    const centerY = centerTileY * SCALE;
    const halfBand = bandTiles * SCALE;
    const N = w.maxCells;
    for (let i = 0; i < N; i++) {
      if (!w.alive[i]) continue;
      const dy = Math.abs(wrapDelta(w.y[i] - centerY));
      if (dy > halfBand) continue;
      const px = Math.floor((w.x[i] * W) / WORLD) & (W - 1);
      const hi = w.h[i];
      const pulse = w.u[i] > 20 ? Math.min(1, (w.u[i] - 20) / 95) : 0;
      const r = clampByte(HARD_RGB[hi * 3] + pulse * 140);
      const g = clampByte(HARD_RGB[hi * 3 + 1] + pulse * 170);
      const b = clampByte(HARD_RGB[hi * 3 + 2] + pulse * 190);
      for (let ox = -1; ox <= 1; ox++) {
        const x = (px + ox + W) & (W - 1);
        const o = x * 4;
        rgbaRow[o] = Math.max(rgbaRow[o], r);
        rgbaRow[o + 1] = Math.max(rgbaRow[o + 1], g);
        rgbaRow[o + 2] = Math.max(rgbaRow[o + 2], b);
      }
    }
  }
}

/** Convert 512x512 RGBA buffer to tight RGB Uint8Array for PNG encoding. */
export function rgbaToRgb(rgba: Uint8ClampedArray, out?: Uint8Array): Uint8Array {
  const pixels = rgba.length >> 2;
  const rgb = out ?? new Uint8Array(pixels * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    rgb[j] = rgba[i];
    rgb[j + 1] = rgba[i + 1];
    rgb[j + 2] = rgba[i + 2];
  }
  return rgb;
}

export { HALF_WORLD };
