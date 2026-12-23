/**
 * Strictly monochrome/unpainted (`--paint grey`) contact-sheet + body-inset + 600-frame MP4 renderer
 * for Soft Roam 2D hill-climb evaluation and blind grey-frame inspections.
 *
 * Every pixel produced here satisfies `R === G === B` and `A === 255`:
 * - Zero family, plan, or cell-kind colour
 * - Zero shell bone rims, red mouth cores, feeding threads, or seasonal sky tint
 * - Only monochrome cell discs, mother/brace bond skeletons, and faint ground food haze.
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { SOFT_U, SoftRoamWorld } from '../../../apps/lab/src/softroam/kernel.ts';
import { paintSoftRoam, SoftPaintMemory } from '../../../apps/lab/src/softroam/view.ts';
import { writePng } from '../../bodies/png.ts';
import { buildClimbConfig2d, CLIMB_FOUNDER_GENES, foundUniform2d, makeFounderGenotype2d, type ClimbSetting2d } from './lib.ts';

export interface GreyFrameSnapshot2d {
  step: number;
  side: number;
  rgba: Uint8Array;
  /** Top 4 largest multi-cell bodies extracted as zoomed monochrome inset tiles (`insetSide x insetSide`). */
  insets: Uint8Array[];
  insetSide: number;
}

/** Assert strictly achromatic `R === G === B` and `A === 255` across an entire RGBA buffer. */
export function assertStrictlyMonochrome(rgba: Uint8Array | Uint8ClampedArray): void {
  for (let p = 0; p < rgba.length; p += 4) {
    if (rgba[p] !== rgba[p + 1] || rgba[p] !== rgba[p + 2] || rgba[p + 3] !== 255) {
      throw new Error(`paintGrey pixel ${p >> 2} is not strictly monochrome: [${rgba[p]}, ${rgba[p + 1]}, ${rgba[p + 2]}, ${rgba[p + 3]}]`);
    }
  }
}

function drawGreyLine(
  rgba: Uint8Array,
  side: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radiusPx: number,
  tone: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  const reach = radiusPx + 1.2;
  const ix0 = Math.max(0, Math.floor(Math.min(x0, x1) - reach));
  const ix1 = Math.min(side - 1, Math.ceil(Math.max(x0, x1) + reach));
  const iy0 = Math.max(0, Math.floor(Math.min(y0, y1) - reach));
  const iy1 = Math.min(side - 1, Math.ceil(Math.max(y0, y1) + reach));
  for (let y = iy0; y <= iy1; y++) {
    const py = y + 0.5 - y0;
    for (let x = ix0; x <= ix1; x++) {
      const px = x + 0.5 - x0;
      let t = len2 > 0 ? (px * dx + py * dy) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > reach) continue;
      const a = d <= radiusPx ? 1 : Math.max(0, 1 - (d - radiusPx) / 1.2);
      const p = (y * side + x) * 4;
      const v = Math.min(255, Math.round(rgba[p] * (1 - a) + tone * a));
      rgba[p] = v;
      rgba[p + 1] = v;
      rgba[p + 2] = v;
      rgba[p + 3] = 255;
    }
  }
}

function drawGreyDisc(
  rgba: Uint8Array,
  side: number,
  cx: number,
  cy: number,
  radPx: number,
  fillTone: number,
): void {
  const ix0 = Math.max(0, Math.floor(cx - radPx - 1));
  const ix1 = Math.min(side - 1, Math.ceil(cx + radPx + 1));
  const iy0 = Math.max(0, Math.floor(cy - radPx - 1));
  const iy1 = Math.min(side - 1, Math.ceil(cy + radPx + 1));
  const rimIn = Math.max(0, radPx - Math.max(1.2, 0.18 * radPx));
  for (let y = iy0; y <= iy1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = ix0; x <= ix1; x++) {
      const dx = x + 0.5 - cx;
      const d = Math.hypot(dx, dy);
      if (d > radPx) continue;
      let v: number;
      if (d > rimIn) {
        const t = (d - rimIn) / Math.max(1e-6, radPx - rimIn);
        v = Math.round(fillTone * (1 - 0.72 * t) + 24 * (0.72 * t));
      } else {
        const dome = 1 - 0.18 * (d / Math.max(1e-6, radPx)) ** 2;
        v = Math.min(255, Math.round(fillTone * dome));
      }
      const p = (y * side + x) * 4;
      rgba[p] = v;
      rgba[p + 1] = v;
      rgba[p + 2] = v;
      rgba[p + 3] = 255;
    }
  }
}

/** Render a zoomed monochrome inset tile (`insetSide x insetSide`) of one live body (showing cells + mother/brace bonds). */
export function renderGreyBodyInset2d(world: SoftRoamWorld, bodyLabel: number, insetSide = 128): Uint8Array {
  const rgba = new Uint8Array(insetSide * insetSide * 4);
  for (let p = 0; p < rgba.length; p += 4) {
    rgba[p] = 16;
    rgba[p + 1] = 16;
    rgba[p + 2] = 16;
    rgba[p + 3] = 255;
  }
  // Thin neutral border.
  for (let i = 0; i < insetSide; i++) {
    for (const p of [i * 4, ((insetSide - 1) * insetSide + i) * 4, (i * insetSide) * 4, (i * insetSide + insetSide - 1) * 4]) {
      rgba[p] = 48;
      rgba[p + 1] = 48;
      rgba[p + 2] = 48;
    }
  }

  const slots: number[] = [];
  for (let c = 0; c < world.cap; c++) {
    if (world.alive[c] && world.body[c] === bodyLabel) slots.push(c);
  }
  if (slots.length === 0) return rgba;

  slots.sort((a, b) => world.cid[a] - world.cid[b]);
  const k = slots.length;
  const idxOf = new Map<number, number>();
  slots.forEach((s, idx) => idxOf.set(s, idx));

  // BFS unwrap along mother + brace bonds so extended bodies spanning > half the torus never tear across a seam.
  const adj: number[][] = Array.from({ length: k }, () => []);
  for (let i = 0; i < k; i++) {
    const s = slots[i];
    const m = world.mother[s];
    const im = idxOf.get(m);
    if (im !== undefined) {
      adj[i].push(im);
      adj[im].push(i);
    }
    for (let b = 0; b < 4; b++) {
      const p = world.braceTo[s * 4 + b];
      const ip = idxOf.get(p);
      if (ip !== undefined && ip > i) {
        adj[i].push(ip);
        adj[ip].push(i);
      }
    }
  }
  const ux = new Float64Array(k);
  const uy = new Float64Array(k);
  const seen = new Uint8Array(k);
  const q: number[] = [0];
  seen[0] = 1;
  ux[0] = world.x[slots[0]];
  uy[0] = world.y[slots[0]];
  while (q.length > 0) {
    const u = q.shift()!;
    const su = slots[u];
    for (const v of adj[u]) {
      if (seen[v]) continue;
      seen[v] = 1;
      const sv = slots[v];
      ux[v] = ux[u] + world.dlt(world.x[su], world.x[sv]);
      uy[v] = uy[u] + world.dlt(world.y[su], world.y[sv]);
      q.push(v);
    }
  }
  for (let i = 0; i < k; i++) {
    if (!seen[i]) {
      ux[i] = ux[0] + world.dlt(world.x[slots[0]], world.x[slots[i]]);
      uy[i] = uy[0] + world.dlt(world.y[slots[0]], world.y[slots[i]]);
    }
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < k; i++) {
    if (ux[i] < minX) minX = ux[i];
    if (ux[i] > maxX) maxX = ux[i];
    if (uy[i] < minY) minY = uy[i];
    if (uy[i] > maxY) maxY = uy[i];
  }
  const midX = 0.5 * (minX + maxX);
  const midY = 0.5 * (minY + maxY);
  const spanTiles = Math.max(4.5, Math.max(maxX - minX, maxY - minY) / SOFT_U + 2.4);
  const pxPerTile = (insetSide - 16) / spanTiles;
  const toX = (u: number) => 0.5 * insetSide + ((u - midX) / SOFT_U) * pxPerTile;
  const toY = (u: number) => 0.5 * insetSide + ((u - midY) / SOFT_U) * pxPerTile;

  // Braces first, then mother links, then cell discs, then subtle inner joint lines.
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    for (let k = 0; k < 4; k++) {
      const p = world.braceTo[s * 4 + k];
      const ip = idxOf.get(p);
      if (ip !== undefined && ip > i) {
        drawGreyLine(rgba, insetSide, toX(ux[i]), toY(uy[i]), toX(ux[ip]), toY(uy[ip]), Math.max(0.8, 0.08 * pxPerTile), 96);
      }
    }
  }
  for (let i = 0; i < slots.length; i++) {
    const m = world.mother[slots[i]];
    const im = idxOf.get(m);
    if (im !== undefined) {
      drawGreyLine(rgba, insetSide, toX(ux[i]), toY(uy[i]), toX(ux[im]), toY(uy[im]), Math.max(1.1, 0.13 * pxPerTile), 148);
    }
  }
  const full = 2 * world.cfg.birthStore;
  const cellRadPx = Math.max(2.2, 0.46 * pxPerTile);
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const tone = Math.round(146 + 84 * Math.min(1, world.store[s] / full));
    drawGreyDisc(rgba, insetSide, toX(ux[i]), toY(uy[i]), cellRadPx, tone);
  }
  for (let i = 0; i < slots.length; i++) {
    const m = world.mother[slots[i]];
    const im = idxOf.get(m);
    if (im !== undefined) {
      drawGreyLine(rgba, insetSide, toX(ux[i]), toY(uy[i]), toX(ux[im]), toY(uy[im]), Math.max(0.7, 0.06 * pxPerTile), 186);
    }
  }
  return rgba;
}

/** Capture one strictly monochrome `--paint grey` snapshot + top-4 body insets at the world's current step. */
export function captureGreySnapshot2d(
  world: SoftRoamWorld,
  scale = 4,
  memory?: SoftPaintMemory,
  insetCount = 4,
): GreyFrameSnapshot2d {
  const side = world.size * scale;
  const rgba = new Uint8Array(side * side * 4);
  paintSoftRoam(world, 'grey', scale, 1, rgba, memory);

  // Pick up to `insetCount` largest live bodies (preferring multi-cell bodies, tie-broken by lowest root cid).
  const byBody = new Map<number, { size: number; minCid: number }>();
  for (let c = 0; c < world.cap; c++) {
    if (!world.alive[c]) continue;
    const b = world.body[c];
    const cur = byBody.get(b);
    if (!cur) byBody.set(b, { size: 1, minCid: world.cid[c] });
    else {
      cur.size++;
      if (world.cid[c] < cur.minCid) cur.minCid = world.cid[c];
    }
  }
  const topBodies = [...byBody.entries()]
    .sort((a, b) => b[1].size - a[1].size || a[1].minCid - b[1].minCid)
    .slice(0, insetCount)
    .map(([lbl]) => lbl);

  const gapPx = 4;
  const insetSide = Math.max(24, Math.floor((side - (insetCount - 1) * gapPx) / Math.max(1, insetCount)));
  const insets: Uint8Array[] = [];
  for (let i = 0; i < insetCount; i++) {
    if (i < topBodies.length) insets.push(renderGreyBodyInset2d(world, topBodies[i], insetSide));
    else {
      const blank = new Uint8Array(insetSide * insetSide * 4);
      for (let p = 0; p < blank.length; p += 4) {
        blank[p] = 16;
        blank[p + 1] = 16;
        blank[p + 2] = 16;
        blank[p + 3] = 255;
      }
      insets.push(blank);
    }
  }

  return { step: world.step, side, rgba, insets, insetSide };
}

/**
 * Compose a horizontal `--paint grey` contact sheet across `snapshots` (e.g. step 500, mid-run, end-of-run),
 * with each column showing the full unpainted arena on top and the 4 zoomed unpainted body insets underneath.
 * Contains ZERO text labels, metrics, or colour bars so blind grey-frame readers see pure geometry only.
 */
export function writeGreyContactSheet2d(outPath: string, snapshots: readonly GreyFrameSnapshot2d[]): void {
  if (snapshots.length === 0) throw new Error('writeGreyContactSheet2d: empty snapshots');
  mkdirSync(dirname(outPath), { recursive: true });
  const pad = 6;
  const side = snapshots[0].side;
  const insetSide = snapshots[0].insetSide;
  const nIn0 = snapshots[0].insets.length;
  const insetGap = 4;
  const insetRowWidth = nIn0 > 0 ? nIn0 * insetSide + (nIn0 - 1) * insetGap : 0;
  const colWidth = Math.max(side, insetRowWidth);
  const cols = snapshots.length;
  const width = cols * colWidth + (cols + 1) * pad;
  const height = pad + side + pad + insetSide + pad;
  const out = new Uint8Array(width * height * 4);
  for (let p = 0; p < out.length; p += 4) {
    out[p] = 8;
    out[p + 1] = 8;
    out[p + 2] = 8;
    out[p + 3] = 255;
  }

  const blit = (src: Uint8Array, sw: number, sh: number, dx: number, dy: number): void => {
    for (let y = 0; y < sh; y++) {
      const dstOff = ((dy + y) * width + dx) * 4;
      const srcOff = y * sw * 4;
      out.set(src.subarray(srcOff, srcOff + sw * 4), dstOff);
    }
  };

  for (let c = 0; c < cols; c++) {
    const snap = snapshots[c];
    const x0 = pad + c * (colWidth + pad);
    const arenaX = x0 + Math.floor((colWidth - snap.side) / 2);
    blit(snap.rgba, snap.side, snap.side, arenaX, pad);
    const nIn = snap.insets.length;
    const rowW = nIn > 0 ? nIn * snap.insetSide + (nIn - 1) * insetGap : 0;
    const insetStartX = x0 + Math.floor((colWidth - rowW) / 2);
    for (let k = 0; k < nIn; k++) {
      const ix = insetStartX + k * (snap.insetSide + insetGap);
      blit(snap.insets[k], snap.insetSide, snap.insetSide, ix, pad + side + pad);
    }
  }

  assertStrictlyMonochrome(out);
  writePng(outPath, width, height, out);
}

function findFfmpegBinary(): string {
  for (const cand of ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', 'ffmpeg']) {
    if (cand === 'ffmpeg' || existsSync(cand)) return cand;
  }
  return 'ffmpeg';
}

/**
 * Render a 600-frame strictly monochrome (`--paint grey`) H.264 MP4 clip of the end state `[endStep - frames * everyStep, endStep]`
 * by advancing `world` (or replaying from step 0 if not supplied) and piping raw RGBA frames straight to `ffmpeg`.
 */
export async function renderGreyMp4Clip2d(opts: {
  outMp4Path: string;
  outFinalPngPath?: string;
  setting: ClimbSetting2d;
  seed: number;
  endStep: number;
  frames?: number;
  everyStep?: number;
  scale?: number;
  fromWorld?: SoftRoamWorld;
}): Promise<void> {
  const frames = opts.frames ?? 600;
  const everyStep = opts.everyStep ?? 2;
  const scale = opts.scale ?? 4;
  mkdirSync(dirname(opts.outMp4Path), { recursive: true });

  let world: SoftRoamWorld;
  const startClipStep = Math.max(0, opts.endStep - frames * everyStep);
  if (opts.fromWorld && opts.fromWorld.step <= startClipStep) {
    world = opts.fromWorld.clone();
  } else {
    const cfg = buildClimbConfig2d(opts.setting, opts.seed);
    const founderGenes = opts.setting.founderGenes ?? CLIMB_FOUNDER_GENES;
    world = foundUniform2d(cfg, {
      founders: opts.setting.founders,
      genotype: makeFounderGenotype2d(cfg, founderGenes),
    });
  }
  if (world.step < startClipStep) {
    world.advance(startClipStep - world.step);
  }

  const side = world.size * scale;
  const mem = new SoftPaintMemory();
  mem.observe(world);
  const frameBuf = new Uint8Array(side * side * 4);

  const ffmpeg = findFfmpegBinary();
  const proc = spawn(
    ffmpeg,
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${side}x${side}`,
      '-r',
      '30',
      '-i',
      'pipe:0',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      opts.outMp4Path,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] },
  );

  let stderrText = '';
  proc.stderr?.on('data', (chunk: Uint8Array) => {
    stderrText += Buffer.from(chunk).toString('utf8');
  });

  const writeChunk = (buf: Uint8Array): Promise<void> =>
    new Promise((resolve, reject) => {
      const stream = proc.stdin;
      if (!stream) {
        reject(new Error('ffmpeg stdin closed'));
        return;
      }
      const ok = stream.write(Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength), (err) => {
        if (err) reject(err);
      });
      if (ok) resolve();
      else stream.once('drain', resolve);
    });

  for (let f = 0; f < frames; f++) {
    for (let s = 0; s < everyStep; s++) {
      world.stepOnce();
      mem.observe(world);
    }
    paintSoftRoam(world, 'grey', scale, 1, frameBuf, mem);
    await writeChunk(frameBuf);
  }
  if (opts.outFinalPngPath) {
    mkdirSync(dirname(opts.outFinalPngPath), { recursive: true });
    writePng(opts.outFinalPngPath, side, side, frameBuf);
  }

  await new Promise<void>((resolve, reject) => {
    proc.stdin?.end();
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderrText}`));
    });
    proc.on('error', reject);
  });
}
