// Visual renderer for Allosteric Reef:
//   - drawWorld(ctx, world, opts): HiDPI Canvas 2D renderer for the interactive /allosteric/ lab page.
//   - renderFrameRgba(world, scale, opts): Pure-TS RGBA rasterizer (zero DOM) for headless PNG contact sheets.

import {
  ANCHOR_THRESH,
  ARC_DEG_MAX,
  ARC_DEG_MIN,
  MAX_PORTS,
  PARTICLE_RADIUS,
  PORT_DEFS,
  TYPE_ARC,
  TYPE_JOINT,
  WORLD_H,
  WORLD_W,
  mix32,
  wrapDx,
  type AllostericWorld,
} from "./kernel.ts";

export type FieldOverlay = "flow" | "nutrient" | "shear";
export type ColorMode = "tiers" | "geometry" | "clade";

export interface ViewOptions {
  overlay: FieldOverlay;
  colorMode: ColorMode;
  showVectors: boolean;
  showPorts: boolean;
}

export const DEFAULT_VIEW: ViewOptions = {
  overlay: "flow",
  colorMode: "tiers",
  showVectors: true,
  showPorts: false,
};

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c * 0.5;
  return [clamp255((r + m) * 255), clamp255((g + m) * 255), clamp255((b + m) * 255)];
}

function fieldColor(
  world: AllostericWorld,
  cell: number,
  overlay: FieldOverlay,
): [number, number, number] {
  const spd = world.flow.speed[cell];
  const sh = world.flow.shear[cell];
  const nut = world.gridA[cell];

  if (overlay === "nutrient") {
    const refMax = Math.max(12, world.cfg.initNutrient * 2.2);
    const t = Math.min(1, nut / refMax);
    const wake = spd < 0.72 ? 12 : 0;
    return [
      clamp255(8 + t * 24 + wake * 0.4),
      clamp255(16 + t * 124 + wake * 0.5),
      clamp255(24 + t * 94 + wake),
    ];
  }

  if (overlay === "shear") {
    const t = Math.min(1, sh / 1.8);
    return [
      clamp255(10 + t * 175),
      clamp255(16 + (1 - Math.abs(t - 0.5) * 2) * 54),
      clamp255(28 + (1 - t) * 48),
    ];
  }

  const jet = Math.max(0, Math.min(1, (spd - 0.95) / 0.85));
  const wake = Math.max(0, Math.min(1, (0.88 - spd) / 0.65));
  const nutGlow = Math.min(1, nut / Math.max(16, world.cfg.initNutrient * 2)) * 12;
  return [
    clamp255(9 + wake * 18 + jet * 18 + nutGlow * 0.3),
    clamp255(16 + wake * 14 + jet * 84 + nutGlow * 0.8),
    clamp255(26 + wake * 34 + jet * 102 + nutGlow * 0.6),
  ];
}

function particleRgb(world: AllostericWorld, i: number, mode: ColorMode): [number, number, number] {
  const base = i * MAX_PORTS;
  const coreBound = world.bondTarget[base] >= 0 && world.bondTarget[base + 1] >= 0;

  if (mode === "geometry") {
    const t = Math.max(0, Math.min(1, (world.gArcDeg[i] - ARC_DEG_MIN) / (ARC_DEG_MAX - ARC_DEG_MIN)));
    // 42 deg (tight squares) = royal blue 225 -> 60 deg (hexagons) = emerald 145 -> 72 deg (wide arches) = coral 18.
    const hue = 225 - t * 207;
    const light = world.anchored[i] ? 0.68 : coreBound ? 0.58 : 0.40;
    return hslToRgb(hue, 0.82, light);
  }

  if (mode === "clade") {
    const cid = world.cladeId[i];
    if (cid <= 1) return coreBound ? [150, 174, 198] : [96, 114, 134];
    const hue = (mix32(cid, 0x9e3779b1, 13, 7) % 360);
    const light = world.anchored[i] ? 0.68 : coreBound ? 0.58 : 0.42;
    return hslToRgb(hue, 0.78, light);
  }

  const t = world.type[i];
  if (t === TYPE_ARC) {
    return coreBound ? [92, 225, 230] : [118, 152, 186];
  }
  if (t === TYPE_JOINT) {
    return coreBound ? [184, 140, 255] : [132, 126, 172];
  }
  if (world.anchored[i]) return [255, 124, 68];
  if (coreBound) return [247, 186, 58];
  return [154, 122, 74];
}

const TIER_COLORS: Record<1 | 2 | 3 | 4, string> = {
  1: "#9ef4ff",
  2: "#f7ba3a",
  3: "#ff5c8a",
  4: "#8dff8a",
};

const TIER_RGB: Record<1 | 2 | 3 | 4, [number, number, number]> = {
  1: [158, 244, 255],
  2: [247, 186, 58],
  3: [255, 92, 138],
  4: [141, 255, 138],
};

/** Crisp Canvas 2D renderer for the interactive browser page. */
export function drawWorld(
  ctx: CanvasRenderingContext2D,
  world: AllostericWorld,
  fieldCanvas: HTMLCanvasElement,
  fieldImg: ImageData,
  opts: ViewOptions = DEFAULT_VIEW,
): void {
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const sx = cw / WORLD_W;
  const sy = ch / WORLD_H;

  // 1. Background field.
  const data = fieldImg.data;
  for (let i = 0; i < WORLD_W * WORLD_H; i++) {
    const [r, g, b] = fieldColor(world, i, opts.overlay);
    const o = i * 4;
    data[o] = r;
    data[o + 1] = g;
    data[o + 2] = b;
    data[o + 3] = 255;
  }
  const fctx = fieldCanvas.getContext("2d");
  if (fctx) {
    fctx.putImageData(fieldImg, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fieldCanvas, 0, 0, cw, ch);
  }

  // 2. Flow dashes.
  if (opts.showVectors) {
    ctx.save();
    ctx.lineWidth = Math.max(1, sx * 0.14);
    for (let gy = 3; gy < WORLD_H; gy += 6) {
      for (let gx = 3; gx < WORLD_W; gx += 6) {
        const cell = gy * WORLD_W + gx;
        const spd = world.flow.speed[cell];
        if (spd < 0.08) continue;
        const fx = world.flow.fluxX[cell];
        const fy = world.flow.fluxY[cell];
        const mag = Math.hypot(fx, fy) || 1;
        const len = Math.min(3.4, 0.8 + spd * 1.45);
        const dx = (fx / mag) * len;
        const dy = (fy / mag) * len;
        const x0 = (gx + 0.5 - dx * 0.4) * sx;
        const y0 = (gy + 0.5 - dy * 0.4) * sy;
        const x1 = (gx + 0.5 + dx * 0.6) * sx;
        const y1 = (gy + 0.5 + dy * 0.6) * sy;
        const alpha = Math.min(0.42, 0.09 + spd * 0.18);
        ctx.strokeStyle = spd > 1.25 ? `rgba(120, 232, 255, ${alpha})` : `rgba(155, 198, 224, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 3. Optional substrate pebbles.
  if (world.cfg.pebbles > 0) {
    ctx.save();
    ctx.fillStyle = "#293545";
    ctx.strokeStyle = "#52667d";
    ctx.lineWidth = 1.5;
    for (let k = 0; k < world.cfg.pebbles; k++) {
      ctx.beginPath();
      ctx.arc(world.pebbleX[k] * sx, world.pebbleY[k] * sy, world.pebbleR[k] * sx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Sleek anchor halos underneath bonds.
  ctx.save();
  for (let i = 0; i < world.n; i++) {
    if (!world.alive[i]) continue;
    if (!world.anchored[i] && world.cement[i] < 4) continue;
    const cx = world.x[i] * sx;
    const cy = world.y[i] * sy;
    if (world.anchored[i]) {
      ctx.fillStyle = "rgba(255, 130, 62, 0.24)";
      ctx.strokeStyle = "rgba(255, 174, 82, 0.58)";
      ctx.lineWidth = Math.max(1, sx * 0.16);
      ctx.beginPath();
      ctx.arc(cx, cy, PARTICLE_RADIUS * 1.62 * sx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const frac = world.cement[i] / ANCHOR_THRESH;
      ctx.strokeStyle = `rgba(247, 186, 58, ${0.14 + frac * 0.25})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, PARTICLE_RADIUS * (1.1 + frac * 0.4) * sx, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 5. Bonds by tier (in geometry/clade modes, Tier-1 bonds take the monomer's lineage color).
  ctx.save();
  ctx.lineCap = "round";
  for (const tier of [4, 3, 2, 1] as const) {
    ctx.lineWidth = tier === 2 ? Math.max(2, sx * 0.34) : tier === 1 ? Math.max(1.6, sx * 0.26) : Math.max(1.6, sx * 0.24);
    ctx.setLineDash(tier === 3 ? [sx * 0.45, sx * 0.3] : tier === 4 ? [sx * 0.2, sx * 0.35] : []);
    if (opts.colorMode === "tiers" || tier > 1) {
      ctx.strokeStyle = TIER_COLORS[tier];
      ctx.beginPath();
      for (let i = 0; i < world.n; i++) {
        if (!world.alive[i]) continue;
        const base = i * MAX_PORTS;
        const defs = PORT_DEFS[world.type[i]];
        for (let p = 0; p < defs.length; p++) {
          if (world.bondTier[base + p] !== tier) continue;
          const j = world.bondTarget[base + p];
          if (j <= i) continue;
          const dx = wrapDx(world.x[j] - world.x[i]);
          if (Math.abs(world.x[j] - world.x[i]) > WORLD_W * 0.5) continue;
          ctx.moveTo(world.x[i] * sx, world.y[i] * sy);
          ctx.lineTo((world.x[i] + dx) * sx, world.y[j] * sy);
        }
      }
      ctx.stroke();
    } else {
      for (let i = 0; i < world.n; i++) {
        if (!world.alive[i]) continue;
        const base = i * MAX_PORTS;
        const defs = PORT_DEFS[world.type[i]];
        for (let p = 0; p < defs.length; p++) {
          if (world.bondTier[base + p] !== 1) continue;
          const j = world.bondTarget[base + p];
          if (j <= i) continue;
          const dx = wrapDx(world.x[j] - world.x[i]);
          if (Math.abs(world.x[j] - world.x[i]) > WORLD_W * 0.5) continue;
          const [r, g, b] = particleRgb(world, i, opts.colorMode);
          ctx.strokeStyle = `rgb(${r},${g},${b})`;
          ctx.beginPath();
          ctx.moveTo(world.x[i] * sx, world.y[i] * sy);
          ctx.lineTo((world.x[i] + dx) * sx, world.y[j] * sy);
          ctx.stroke();
        }
      }
    }
  }
  ctx.setLineDash([]);
  ctx.restore();

  // 6. Particles.
  const rad = PARTICLE_RADIUS * 0.72 * sx;
  ctx.save();
  for (let i = 0; i < world.n; i++) {
    if (!world.alive[i]) continue;
    const [r, g, b] = particleRgb(world, i, opts.colorMode);
    const cx = world.x[i] * sx;
    const cy = world.y[i] * sy;
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    if (opts.showPorts) {
      const defs = PORT_DEFS[world.type[i]];
      const mask = world.portUnlocked[i];
      const base = i * MAX_PORTS;
      for (let p = 0; p < defs.length; p++) {
        if ((mask & (1 << p)) === 0 || world.bondTarget[base + p] >= 0) continue;
        const a = world.theta[i] + world.portAngle(i, p);
        const px = cx + Math.cos(a) * rad * 1.05;
        const py = cy + Math.sin(a) * rad * 1.05;
        ctx.fillStyle = defs[p].tier === 4 ? "#8dff8a" : defs[p].tier === 3 ? "#ff5c8a" : defs[p].tier === 2 ? "#ffd166" : "#ffffff";
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }
  }
  ctx.restore();

  // 7. Shear erosion & chamber-catalysis flashes.
  if (world.flashes.length > 0) {
    ctx.save();
    for (const f of world.flashes) {
      const t = f.ttl / 20;
      const col =
        f.tier === 6
          ? "141, 255, 138"
          : f.tier === 5
          ? "110, 255, 198"
          : f.tier === 4
            ? "255, 196, 86"
            : f.tier === 3
              ? "255, 92, 138"
              : "255, 232, 160";
      ctx.strokeStyle = `rgba(${col}, ${t * 0.85})`;
      ctx.lineWidth = Math.max(1.1, sx * 0.2);
      ctx.beginPath();
      ctx.arc(f.x * sx, f.y * sy, (0.5 + (1 - t) * (f.tier === 5 ? 1.4 : 1.9)) * sx, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Pure-TS RGBA rasterizer (no DOM/Canvas) for headless PNG contact sheets. */
export function renderFrameRgba(
  world: AllostericWorld,
  scale = 4,
  opts: ViewOptions = DEFAULT_VIEW,
): { width: number; height: number; rgba: Uint8Array } {
  const width = WORLD_W * scale;
  const height = WORLD_H * scale;
  const rgba = new Uint8Array(width * height * 4);

  for (let gy = 0; gy < WORLD_H; gy++) {
    for (let gx = 0; gx < WORLD_W; gx++) {
      const [r, g, b] = fieldColor(world, gy * WORLD_W + gx, opts.overlay);
      for (let oy = 0; oy < scale; oy++) {
        const rowOff = ((gy * scale + oy) * width + gx * scale) * 4;
        for (let ox = 0; ox < scale; ox++) {
          const o = rowOff + ox * 4;
          rgba[o] = r;
          rgba[o + 1] = g;
          rgba[o + 2] = b;
          rgba[o + 3] = 255;
        }
      }
    }
  }

  const blendPx = (px: number, py: number, r: number, g: number, b: number, a: number): void => {
    if (px < 0 || px >= width || py < 0 || py >= height) return;
    const o = (py * width + px) * 4;
    const inv = 1 - a;
    rgba[o] = clamp255(rgba[o] * inv + r * a);
    rgba[o + 1] = clamp255(rgba[o + 1] * inv + g * a);
    rgba[o + 2] = clamp255(rgba[o + 2] * inv + b * a);
  };

  const drawSegment = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    g: number,
    b: number,
    a: number,
    thick = 1,
  ): void => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 1.5));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = Math.round(x0 + dx * t);
      const py = Math.round(y0 + dy * t);
      for (let oy = -thick; oy <= thick; oy++) {
        for (let ox = -thick; ox <= thick; ox++) {
          if (ox * ox + oy * oy <= thick * thick) {
            blendPx(px + ox, py + oy, r, g, b, a);
          }
        }
      }
    }
  };

  const drawDisc = (
    cx: number,
    cy: number,
    rad: number,
    r: number,
    g: number,
    b: number,
    a: number,
    ringOnly = false,
  ): void => {
    const r0 = Math.ceil(rad);
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    for (let oy = -r0; oy <= r0; oy++) {
      for (let ox = -r0; ox <= r0; ox++) {
        const d = Math.hypot(ox, oy);
        if (ringOnly) {
          if (Math.abs(d - rad) <= 0.75) blendPx(ix + ox, iy + oy, r, g, b, a);
        } else if (d <= rad) {
          blendPx(ix + ox, iy + oy, r, g, b, a);
        }
      }
    }
  };

  if (opts.showVectors) {
    for (let gy = 3; gy < WORLD_H; gy += 6) {
      for (let gx = 3; gx < WORLD_W; gx += 6) {
        const cell = gy * WORLD_W + gx;
        const spd = world.flow.speed[cell];
        if (spd < 0.08) continue;
        const fx = world.flow.fluxX[cell];
        const fy = world.flow.fluxY[cell];
        const mag = Math.hypot(fx, fy) || 1;
        const len = Math.min(3.2, 0.8 + spd * 1.4) * scale;
        const cx = (gx + 0.5) * scale;
        const cy = (gy + 0.5) * scale;
        const ux = (fx / mag) * len;
        const uy = (fy / mag) * len;
        drawSegment(cx - ux * 0.4, cy - uy * 0.4, cx + ux * 0.6, cy + uy * 0.6, 150, 215, 240, 0.25, 0);
      }
    }
  }

  for (let i = 0; i < world.n; i++) {
    if (!world.alive[i] || !world.anchored[i]) continue;
    drawDisc(world.x[i] * scale, world.y[i] * scale, PARTICLE_RADIUS * 1.55 * scale, 255, 136, 68, 0.28, false);
    drawDisc(world.x[i] * scale, world.y[i] * scale, PARTICLE_RADIUS * 1.55 * scale, 255, 174, 82, 0.62, true);
  }

  for (const tier of [4, 3, 2, 1] as const) {
    for (let i = 0; i < world.n; i++) {
      if (!world.alive[i]) continue;
      const base = i * MAX_PORTS;
      const defs = PORT_DEFS[world.type[i]];
      for (let p = 0; p < defs.length; p++) {
        if (world.bondTier[base + p] !== tier) continue;
        const j = world.bondTarget[base + p];
        if (j <= i) continue;
        if (Math.abs(world.x[j] - world.x[i]) > WORLD_W * 0.5) continue;
        const [r, g, b] =
          opts.colorMode !== "tiers" && tier === 1 ? particleRgb(world, i, opts.colorMode) : TIER_RGB[tier];
        drawSegment(
          world.x[i] * scale,
          world.y[i] * scale,
          world.x[j] * scale,
          world.y[j] * scale,
          r,
          g,
          b,
          0.95,
          tier === 2 ? 2 : 1,
        );
      }
    }
  }

  const rad = Math.max(1.2, PARTICLE_RADIUS * 0.72 * scale);
  for (let i = 0; i < world.n; i++) {
    if (!world.alive[i]) continue;
    const [r, g, b] = particleRgb(world, i, opts.colorMode);
    drawDisc(world.x[i] * scale, world.y[i] * scale, rad, r, g, b, 1.0, false);
  }

  return { width, height, rgba };
}
