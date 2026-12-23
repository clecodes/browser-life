/**
 * Strictly unpainted monochrome (`--grey`) 3D renderer for the Soft Roam 3D Rung-4 hill-climb.
 *
 * Every pixel emitted by `drawGreySnapshot3d` satisfies `R === G === B` (pure achromatic greyscale):
 * - Top panel (left): top-down `(x, z)` projection of the tank.
 * - Side panel (right): water-column `(x, y)` side projection (surface at top, floor at bottom).
 * - Bottom inset gallery: the top 4 multi-cell bodies (`>= 3` cells, ranked by body size & abundance)
 *   drawn magnified in 3 orthogonal projections (`XY` front, `XZ` top, `YZ` side) with all mother
 *   and brace bonds, zero kind dots, zero family colours, and zero family strip.
 */

import { writeFileSync } from 'node:fs';
import { R3_D, roam3dDims, wrapDelta, type Roam3dConfig, type Roam3dSnapshot } from '@bl/softroam3d-ref';
import { encodePng } from '../../tools/lib/png.ts';

export interface GreyImage {
  w: number;
  h: number;
  rgb: Uint8Array;
}

function makeCanvas(w: number, h: number, bg = 10): {
  rgb: Uint8Array;
  put: (x: number, y: number, lum: number) => void;
  disc: (cx: number, cy: number, r: number, lum: number, rimLum?: number) => void;
  line: (x0: number, y0: number, x1: number, y1: number, lum: number) => void;
  rectBorder: (x0: number, y0: number, rw: number, rh: number, lum: number) => void;
} {
  const rgb = new Uint8Array(w * h * 3);
  rgb.fill(bg);
  const put = (x: number, y: number, lum: number): void => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const v = lum < 0 ? 0 : lum > 255 ? 255 : Math.round(lum);
    const o = (y * w + x) * 3;
    rgb[o] = v;
    rgb[o + 1] = v;
    rgb[o + 2] = v;
  };
  const disc = (cx: number, cy: number, r: number, lum: number, rimLum?: number): void => {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const q = dx * dx + dy * dy;
        if (q > r * r + (r === 0 ? 0 : r * 0.5)) continue;
        const isRim = rimLum !== undefined && r >= 2 && q > (r - 1) * (r - 1) + (r - 1);
        put(cx + dx, cy + dy, isRim ? rimLum : lum);
      }
    }
  };
  const line = (x0: number, y0: number, x1: number, y1: number, lum: number): void => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    if (steps === 0) {
      put(x0, y0, lum);
      return;
    }
    for (let k = 0; k <= steps; k++) {
      put(Math.round(x0 + ((x1 - x0) * k) / steps), Math.round(y0 + ((y1 - y0) * k) / steps), lum);
    }
  };
  const rectBorder = (x0: number, y0: number, rw: number, rh: number, lum: number): void => {
    for (let x = x0; x < x0 + rw; x++) {
      put(x, y0, lum);
      put(x, y0 + rh - 1, lum);
    }
    for (let y = y0; y < y0 + rh; y++) {
      put(x0, y, lum);
      put(x0 + rw - 1, y, lum);
    }
  };
  return { rgb, put, disc, line, rectBorder };
}

export function drawGreySnapshot3d(snap: Roam3dSnapshot, cfg: Roam3dConfig, scale?: number): GreyImage {
  const d = roam3dDims(cfg);
  const sc = scale ?? Math.max(2, Math.min(5, Math.floor(512 / d.size)));
  const pw = d.size * sc;
  const ph = d.height * sc;
  const gap = 10;
  const insetBox = Math.max(84, Math.floor((pw * 2 + gap - 3 * gap) / 4));
  const insetH = Math.floor(insetBox / 3) + 12;
  const W = Math.max(pw * 2 + gap, 4 * insetBox + 3 * gap);
  const H = Math.max(pw, ph) + gap + insetH + 6;
  const { rgb, put, disc, line, rectBorder } = makeCanvas(W, H, 8);

  // 1. Faint monochrome water/floor food background (`lum` in 10..40)
  const foodTop = new Float64Array(d.fx * d.fz);
  const foodSide = new Float64Array(d.fx * d.fy);
  const wf = snap.fields.waterFood;
  for (let vy = 0; vy < d.fy; vy++) {
    for (let vz = 0; vz < d.fz; vz++) {
      for (let vx = 0; vx < d.fx; vx++) {
        const v = wf[(vy * d.fz + vz) * d.fx + vx];
        foodTop[vz * d.fx + vx] += v;
        foodSide[vy * d.fx + vx] += v;
      }
    }
  }
  const ff = snap.fields.floorFood;
  const T = d.fieldTiles;
  for (let tz = 0; tz < d.size; tz++) {
    for (let tx = 0; tx < d.size; tx++) {
      foodTop[Math.floor(tz / T) * d.fx + Math.floor(tx / T)] += ff[tz * d.size + tx];
    }
  }
  const logMax = (arr: Float64Array): number => {
    let m = 1;
    for (let i = 0; i < arr.length; i++) if (arr[i] > m) m = arr[i];
    return Math.log1p(m);
  };
  const lt = logMax(foodTop), ls = logMax(foodSide);
  for (let py = 0; py < pw; py++) {
    const vz = Math.min(d.fz - 1, Math.floor(py / sc / T));
    for (let px = 0; px < pw; px++) {
      const vx = Math.min(d.fx - 1, Math.floor(px / sc / T));
      const v = Math.log1p(foodTop[vz * d.fx + vx]) / lt;
      put(px, py, 10 + 28 * v);
    }
  }
  for (let py = 0; py < ph; py++) {
    const vy = Math.min(d.fy - 1, Math.floor((ph - 1 - py) / sc / (d.height / d.fy)));
    for (let px = 0; px < pw; px++) {
      const vx = Math.min(d.fx - 1, Math.floor(px / sc / T));
      const v = Math.log1p(foodSide[vy * d.fx + vx]) / ls;
      put(pw + gap + px, py, 10 + 28 * v);
    }
  }
  rectBorder(0, 0, pw, pw, 48);
  rectBorder(pw + gap, 0, pw, ph, 48);

  // 2. Gather live cells and connected bodies
  const c = snap.cells;
  const live: number[] = [];
  const bodies = new Map<number, number[]>();
  for (let s = 0; s < snap.cap; s++) {
    if (!c.alive[s]) continue;
    live.push(s);
    let b = bodies.get(c.root[s]);
    if (!b) bodies.set(c.root[s], (b = []));
    b.push(s);
  }

  const pxOf = (s: number): number => Math.floor((((c.x[s] % d.spanXZ) + d.spanXZ) % d.spanXZ) / 1024 * sc);
  const pzOf = (s: number): number => Math.floor((((c.z[s] % d.spanXZ) + d.spanXZ) % d.spanXZ) / 1024 * sc);
  const pyOf = (s: number): number => ph - 1 - Math.floor(Math.min(d.spanY - 1, Math.max(0, c.y[s])) / 1024 * sc);
  const half = pw >> 1;
  const brs = [c.brace0, c.brace1, c.brace2, c.brace3];

  // Draw top view (0) and side water-column view (1) strictly in greyscale (depth-cued brightness only).
  for (const view of [0, 1] as const) {
    const ox = view === 0 ? 0 : pw + gap;
    const ordered = [...live].sort((a, b) => (view === 0 ? c.y[a] - c.y[b] : c.z[a] - c.z[b]));
    const X = (s: number): number => ox + pxOf(s);
    const Y = (s: number): number => (view === 0 ? pzOf(s) : pyOf(s));

    // Mother + brace bonds
    for (const s of ordered) {
      const r = c.root[s];
      const links = [c.mother[s], brs[0][s], brs[1][s], brs[2][s], brs[3][s]];
      for (let k = 0; k < links.length; k++) {
        const p = links[k];
        if (p < 0 || !c.alive[p] || c.root[p] !== r) continue;
        if (k > 0 && c.cid[s] > c.cid[p]) continue;
        if (Math.abs(pxOf(s) - pxOf(p)) > half) continue;
        if (view === 0 && Math.abs(pzOf(s) - pzOf(p)) > half) continue;
        line(X(s), Y(s), X(p), Y(p), k === 0 ? 142 : 112);
      }
    }

    // Cells (pure depth luminance, zero kind/family marks)
    for (const s of ordered) {
      const bSize = bodies.get(c.root[s])!.length;
      const depthFrac = view === 0 ? c.y[s] / Math.max(1, d.spanY) : c.z[s] / Math.max(1, d.spanXZ);
      const rad = bSize === 1 ? Math.max(0, Math.floor(sc / 2) - 1) : Math.max(1, Math.floor(sc / 2));
      const lum = bSize === 1 ? 115 + 45 * depthFrac : 165 + 75 * depthFrac;
      disc(X(s), Y(s), rad, lum);
    }
  }

  // 3. Bottom inset gallery: top 4 multi-cell bodies in 3 orthogonal projections (XY, XZ, YZ)
  const multiBodies = [...bodies.values()]
    .filter((slots) => slots.length >= 3)
    .sort((a, b) => b.length - a.length || c.cid[a[0]] - c.cid[b[0]])
    .slice(0, 4);

  const yTop = Math.max(pw, ph) + gap;
  const subSize = Math.floor((insetBox - 8) / 3);
  for (let bi = 0; bi < 4; bi++) {
    const bx0 = bi * (insetBox + gap);
    rectBorder(bx0, yTop, insetBox, subSize + 8, 52);
    if (bi >= multiBodies.length) continue;
    const slots = multiBodies[bi];
    const n = slots.length;
    const ux = new Float64Array(n), uy = new Float64Array(n), uz = new Float64Array(n);
    const idxMap = new Map<number, number>();
    for (let i = 0; i < n; i++) idxMap.set(slots[i], i);
    // BFS along mother + brace bonds so bodies spanning > spanXZ / 2 unwrap without folding in gallery views.
    const adj: number[][] = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) {
      const s = slots[i];
      const links = [c.mother[s], brs[0][s], brs[1][s], brs[2][s], brs[3][s]];
      for (const p of links) {
        if (p >= 0 && idxMap.has(p)) {
          const j = idxMap.get(p)!;
          adj[i].push(j);
          adj[j].push(i);
        }
      }
    }
    const vis = new Uint8Array(n);
    for (let st = 0; st < n; st++) {
      if (vis[st]) continue;
      vis[st] = 1;
      const sStart = slots[st];
      ux[st] = st === 0 ? 0 : wrapDelta(c.x[sStart], c.x[slots[0]], d.spanXZ) / R3_D;
      uy[st] = (c.y[sStart] - c.y[slots[0]]) / R3_D;
      uz[st] = st === 0 ? 0 : wrapDelta(c.z[sStart], c.z[slots[0]], d.spanXZ) / R3_D;
      const q = [st];
      while (q.length > 0) {
        const u = q.pop()!;
        const su = slots[u];
        for (const v of adj[u]) {
          if (vis[v]) continue;
          vis[v] = 1;
          const sv = slots[v];
          ux[v] = ux[u] + wrapDelta(c.x[sv], c.x[su], d.spanXZ) / R3_D;
          uy[v] = (c.y[sv] - c.y[slots[0]]) / R3_D;
          uz[v] = uz[u] + wrapDelta(c.z[sv], c.z[su], d.spanXZ) / R3_D;
          q.push(v);
        }
      }
    }
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < n; i++) {
      cx += ux[i]; cy += uy[i]; cz += uz[i];
    }
    cx /= n; cy /= n; cz /= n;
    let maxAbs = 1.8;
    for (let i = 0; i < n; i++) {
      ux[i] -= cx; uy[i] -= cy; uz[i] -= cz;
      maxAbs = Math.max(maxAbs, Math.abs(ux[i]) + 0.8, Math.abs(uy[i]) + 0.8, Math.abs(uz[i]) + 0.8);
    }
    const pixPerD = (subSize * 0.44) / maxAbs;
    const cellR = Math.max(1, Math.min(4, Math.round(0.42 * pixPerD)));

    const projs: [(i: number) => number, (i: number) => number, (i: number) => number][] = [
      [(i) => ux[i], (i) => -uy[i], (i) => uz[i]], // XY front
      [(i) => ux[i], (i) => uz[i], (i) => uy[i]],  // XZ top
      [(i) => uz[i], (i) => -uy[i], (i) => ux[i]], // YZ side
    ];
    for (let pi = 0; pi < 3; pi++) {
      const [fx, fy, fz] = projs[pi];
      const cxp = bx0 + 3 + pi * (subSize + 1) + (subSize >> 1);
      const cyp = yTop + 4 + (subSize >> 1);
      rectBorder(bx0 + 3 + pi * (subSize + 1), yTop + 4, subSize, subSize, 32);
      const ord = [...Array(n).keys()].sort((a, b) => fz(a) - fz(b));
      const SX = (i: number): number => Math.round(cxp + fx(i) * pixPerD);
      const SY = (i: number): number => Math.round(cyp + fy(i) * pixPerD);
      for (const i of ord) {
        const s = slots[i];
        const links = [c.mother[s], brs[0][s], brs[1][s], brs[2][s], brs[3][s]];
        for (let k = 0; k < links.length; k++) {
          const p = links[k];
          if (p < 0 || !idxMap.has(p)) continue;
          const j = idxMap.get(p)!;
          if (k > 0 && i > j) continue;
          line(SX(i), SY(i), SX(j), SY(j), k === 0 ? 150 : 116);
        }
      }
      for (const i of ord) {
        const depthNorm = 0.5 + 0.5 * (fz(i) / maxAbs);
        disc(SX(i), SY(i), cellR, 170 + 70 * depthNorm, 240);
      }
    }
  }

  return { w: W, h: H, rgb };
}

/** Combine multiple equal-sized GreyImages horizontally into a contact strip. */
export function stitchGreyStrip(images: readonly GreyImage[], gap = 8): GreyImage {
  if (images.length === 0) throw new Error('stitchGreyStrip: empty image list');
  const h = Math.max(...images.map((im) => im.h));
  const w = images.reduce((acc, im) => acc + im.w, 0) + gap * (images.length - 1);
  const rgb = new Uint8Array(w * h * 3);
  rgb.fill(6);
  let xOff = 0;
  for (const im of images) {
    for (let y = 0; y < im.h; y++) {
      const srcOff = y * im.w * 3;
      const dstOff = (y * w + xOff) * 3;
      rgb.set(im.rgb.subarray(srcOff, srcOff + im.w * 3), dstOff);
    }
    xOff += im.w + gap;
  }
  return { w, h, rgb };
}

export async function writeGreyPng(path: string, img: GreyImage): Promise<void> {
  const bytes = await encodePng(img.w, img.h, img.rgb);
  writeFileSync(path, bytes);
}
