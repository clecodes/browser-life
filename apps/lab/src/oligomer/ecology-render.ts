/**
 * Pure read-only pixel renderers and tile inspector for Stage 2 (Reef solid phase R + 3 guilds)
 * and Stage 3 (Uncapped 8-cassette modular genomes G + phage transduction cargo PT + reef R).
 */

import {
  CASSETTE_NAMES,
  CASSETTE_SLOTS,
  type CassetteKernelRef,
  cassetteDistinctTypes,
  cassetteLength,
  unpackCassetteGenome,
} from './cassette-kernel.ts';
import type { CassetteGpuSnapshot } from './cassette-gpu.ts';
import type { DropletGpuSnapshot } from './droplets-gpu.ts';
import { type DropletKernelRef, KERNEL_MOTIFS, type ReefConfig } from './droplets-kernel.ts';
import {
  DROPLET_CORE,
  DROPLET_EDGE,
  DROPLET_FULL,
  PHAGE_HOST_DIM,
  dominantMotif,
  dropletPatternColour,
  dropletSub,
} from './droplet-render.ts';
import { BG, BRIGHT_FLOOR, WALL_COLOUR_NAMES, WALL_NAMES, WALL_PALETTE, rampInto } from './render.ts';

const M = KERNEL_MOTIFS;

export const REEF_COLOUR: readonly [number, number, number] = [216, 198, 152];
export const GUILD_COLOURS: readonly (readonly [number, number, number])[] = [
  [56, 189, 248],  // Builders (cyan)
  [250, 204, 21],  // Crevice-Dwellers (gold)
  [244, 114, 182], // Reef-Borers (magenta-pink)
];
export const GUILD_NAMES = ['Builder (calcifies R)', 'Crevice-Dweller (no tax)', 'Reef-Borer (mines R -> F)'] as const;

export const CASSETTE_PALETTE: readonly (readonly [number, number, number])[] = [
  [56, 189, 248],  // SYN
  [216, 198, 152], // CALC
  [244, 114, 182], // BORE
  [167, 139, 250], // SHIELD
  [251, 146, 60],  // SWITCH
  [74, 222, 128],  // REPAIR
  [250, 204, 21],  // HARVEST
  [45, 212, 191],  // COMPETENCE
];

export type EcologyChannel = 'food' | 'waste' | 'reef';

export interface EcologySource {
  readonly stage: 2 | 3;
  readonly width: number;
  readonly height: number;
  readonly nTiles: number;
  readonly A: Uint32Array;
  readonly F: Uint32Array;
  readonly W: Uint32Array;
  readonly P: Uint32Array;
  readonly R: Uint32Array;
  readonly G?: Uint32Array;
  readonly PT?: Uint32Array;
  readonly guildMeta?: Pick<ReefConfig, 'kCalcify' | 'kBore'>;
}

export function ecologySourceOfStage2Ref(
  ref: DropletKernelRef,
  guildMeta: Pick<ReefConfig, 'kCalcify' | 'kBore'>,
): EcologySource {
  return {
    stage: 2,
    width: ref.cfg.width,
    height: ref.cfg.height,
    nTiles: ref.nTiles,
    guildMeta,
    get A() { return ref.A; },
    get F() { return ref.F; },
    get W() { return ref.W; },
    get P() { return ref.P; },
    get R() { return ref.R; },
  };
}

export function ecologySourceOfStage3Ref(ref: CassetteKernelRef): EcologySource {
  return {
    stage: 3,
    width: ref.cfg.width,
    height: ref.cfg.height,
    nTiles: ref.nTiles,
    get A() { return ref.A; },
    get F() { return ref.F; },
    get W() { return ref.W; },
    get P() { return ref.P; },
    get R() { return ref.R; },
    get G() { return ref.G; },
    get PT() { return ref.PT; },
  };
}

export class Stage2SnapshotHolder implements EcologySource {
  readonly stage = 2 as const;
  readonly width: number;
  readonly height: number;
  readonly nTiles: number;
  readonly guildMeta: Pick<ReefConfig, 'kCalcify' | 'kBore'>;
  current: DropletGpuSnapshot;
  private readonly emptyR: Uint32Array;
  constructor(width: number, height: number, snap: DropletGpuSnapshot, guildMeta: Pick<ReefConfig, 'kCalcify' | 'kBore'>) {
    this.width = width;
    this.height = height;
    this.nTiles = width * height;
    this.current = snap;
    this.guildMeta = guildMeta;
    this.emptyR = new Uint32Array(this.nTiles);
  }
  get A(): Uint32Array { return this.current.A; }
  get F(): Uint32Array { return this.current.F; }
  get W(): Uint32Array { return this.current.W; }
  get P(): Uint32Array { return this.current.P; }
  get R(): Uint32Array { return this.current.R ?? this.emptyR; }
}

export class Stage3SnapshotHolder implements EcologySource {
  readonly stage = 3 as const;
  readonly width: number;
  readonly height: number;
  readonly nTiles: number;
  current: CassetteGpuSnapshot;
  constructor(width: number, height: number, snap: CassetteGpuSnapshot) {
    this.width = width;
    this.height = height;
    this.nTiles = width * height;
    this.current = snap;
  }
  get A(): Uint32Array { return this.current.A; }
  get F(): Uint32Array { return this.current.F; }
  get W(): Uint32Array { return this.current.W; }
  get P(): Uint32Array { return this.current.P; }
  get R(): Uint32Array { return this.current.R; }
  get G(): Uint32Array { return this.current.G; }
  get PT(): Uint32Array { return this.current.PT; }
}

function paintBlock(out: Uint8ClampedArray, bufW: number, tx: number, ty: number, sub: number, r: number, g: number, b: number): void {
  for (let sy = 0; sy < sub; sy++) {
    let o = ((ty * sub + sy) * bufW + tx * sub) * 4;
    for (let sx = 0; sx < sub; sx++) {
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
      o += 4;
    }
  }
}

function paintDot(
  out: Uint8ClampedArray,
  bufW: number,
  tx: number,
  ty: number,
  sub: number,
  rr: number,
  rg: number,
  rb: number,
  cr: number,
  cg: number,
  cb: number,
): void {
  for (let sy = 0; sy < sub; sy++) {
    let o = ((ty * sub + sy) * bufW + tx * sub) * 4;
    for (let sx = 0; sx < sub; sx++) {
      const core = sub >= 4 ? sx >= 1 && sx < sub - 1 && sy >= 1 && sy < sub - 1 : ((sx + sy) & 1) === 0;
      out[o] = core ? cr : rr; out[o + 1] = core ? cg : rg; out[o + 2] = core ? cb : rb; out[o + 3] = 255;
      o += 4;
    }
  }
}

function reefBg(rVal: number, outRgb: [number, number, number]): void {
  if (rVal < 16) {
    outRgb[0] = BG[0]; outRgb[1] = BG[1]; outRgb[2] = BG[2];
    return;
  }
  const k = Math.min(1, rVal / 320);
  const f = 0.25 + 0.75 * k;
  outRgb[0] = Math.round(BG[0] + (REEF_COLOUR[0] - BG[0]) * f);
  outRgb[1] = Math.round(BG[1] + (REEF_COLOUR[1] - BG[1]) * f);
  outRgb[2] = Math.round(BG[2] + (REEF_COLOUR[2] - BG[2]) * f);
}

/** Genome length L (1..10+) to perceptual colour: indigo -> teal -> emerald -> gold. */
export function genomeLengthColour(len: number, outRgb: [number, number, number]): void {
  const t = Math.max(0, Math.min(1, (len - 1) / 7));
  const stops: readonly (readonly [number, number, number])[] = [
    [99, 102, 241],  // L=1 indigo
    [45, 212, 191],  // L~3.3 teal
    [74, 222, 128],  // L~5.6 emerald
    [250, 204, 21],  // L>=8 gold
  ];
  const scaled = t * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = stops[idx], b = stops[idx + 1];
  outRgb[0] = Math.round(a[0] + (b[0] - a[0]) * frac);
  outRgb[1] = Math.round(a[1] + (b[1] - a[1]) * frac);
  outRgb[2] = Math.round(a[2] + (b[2] - a[2]) * frac);
}

export function motifGuildIndex(m: number, guildMeta?: Pick<ReefConfig, 'kCalcify' | 'kBore'>): 0 | 1 | 2 {
  if (!guildMeta) return m < 2 ? 0 : m < 4 ? 1 : 2;
  if (guildMeta.kCalcify[m] > 0) return 0;
  if (guildMeta.kBore[m] > 0) return 2;
  return 1;
}

const tmpBg: [number, number, number] = [0, 0, 0];
const tmpFg: [number, number, number] = [0, 0, 0];
const ramp3 = [0, 0, 0];

/** Ecosystem view: droplets (pattern/antigen colour) over warm mineral reef R. */
export function renderEcologyEcosystem(src: EcologySource, out: Uint8ClampedArray): void {
  const W = src.W, R = src.R, w = src.width, sub = dropletSub(Math.max(w, src.height)), bufW = w * sub;
  for (let i = 0; i < src.nTiles; i++) {
    const tx = i % w, ty = (i - tx) / w;
    const rv = R[i];
    reefBg(rv, tmpBg);
    const m = dominantMotif(W, i), wd = W[i * M + m];
    if (wd < DROPLET_EDGE) {
      paintBlock(out, bufW, tx, ty, sub, tmpBg[0], tmpBg[1], tmpBg[2]);
      continue;
    }
    const dc = dropletPatternColour(m, wd);
    if (rv >= 32) {
      paintDot(out, bufW, tx, ty, sub, tmpBg[0], tmpBg[1], tmpBg[2], dc[0], dc[1], dc[2]);
    } else {
      paintBlock(out, bufW, tx, ty, sub, dc[0], dc[1], dc[2]);
    }
  }
}

/** Stage-specific lens: Stage 2 shows 3 guilds over reef R; Stage 3 shows genome length L over reef R. */
export function renderEcologyLens(src: EcologySource, out: Uint8ClampedArray): void {
  const W = src.W, R = src.R, G = src.G, w = src.width, sub = dropletSub(Math.max(w, src.height)), bufW = w * sub;
  for (let i = 0; i < src.nTiles; i++) {
    const tx = i % w, ty = (i - tx) / w;
    const rv = R[i];
    reefBg(rv, tmpBg);
    const m = dominantMotif(W, i), wd = W[i * M + m];
    if (wd < DROPLET_EDGE) {
      paintBlock(out, bufW, tx, ty, sub, tmpBg[0], tmpBg[1], tmpBg[2]);
      continue;
    }
    const cov = wd >= DROPLET_CORE ? 1 : (wd - DROPLET_EDGE) / (DROPLET_CORE - DROPLET_EDGE);
    const k = Math.min(1, Math.max(0, (wd - DROPLET_CORE) / (DROPLET_FULL - DROPLET_CORE)));
    const bright = BRIGHT_FLOOR + (1 - BRIGHT_FLOOR) * k;

    if (src.stage === 2) {
      const gc = GUILD_COLOURS[motifGuildIndex(m, src.guildMeta)];
      tmpFg[0] = Math.round(tmpBg[0] + (gc[0] * bright - tmpBg[0]) * cov);
      tmpFg[1] = Math.round(tmpBg[1] + (gc[1] * bright - tmpBg[1]) * cov);
      tmpFg[2] = Math.round(tmpBg[2] + (gc[2] * bright - tmpBg[2]) * cov);
    } else {
      const gWord = G ? G[i * CASSETTE_SLOTS + m] : 0;
      const len = gWord > 0 ? cassetteLength(gWord) : 1;
      genomeLengthColour(len, tmpFg);
      tmpFg[0] = Math.round(tmpBg[0] + (tmpFg[0] * bright - tmpBg[0]) * cov);
      tmpFg[1] = Math.round(tmpBg[1] + (tmpFg[1] * bright - tmpBg[1]) * cov);
      tmpFg[2] = Math.round(tmpBg[2] + (tmpFg[2] * bright - tmpBg[2]) * cov);
    }
    if (rv >= 32) {
      paintDot(out, bufW, tx, ty, sub, tmpBg[0], tmpBg[1], tmpBg[2], tmpFg[0], tmpFg[1], tmpFg[2]);
    } else {
      paintBlock(out, bufW, tx, ty, sub, tmpFg[0], tmpFg[1], tmpFg[2]);
    }
  }
}

/** Phage + cargo view: dim droplets + subtle reef, bright phage dots (extra white highlight when PT cargo > 0). */
export function renderEcologyPhage(src: EcologySource, out: Uint8ClampedArray, pScale: number): number {
  const W = src.W, P = src.P, R = src.R, PT = src.PT, w = src.width, sub = dropletSub(Math.max(w, src.height)), bufW = w * sub;
  let max = 0;
  for (let i = 0; i < src.nTiles; i++) {
    const tx = i % w, ty = (i - tx) / w;
    const m = dominantMotif(W, i), wd = W[i * M + m];
    let rr = BG[0], rg = BG[1], rb = BG[2];
    if (R[i] >= 32) {
      const rf = Math.min(1, R[i] / 512) * 0.25;
      rr = Math.round(BG[0] + (REEF_COLOUR[0] - BG[0]) * rf);
      rg = Math.round(BG[1] + (REEF_COLOUR[1] - BG[1]) * rf);
      rb = Math.round(BG[2] + (REEF_COLOUR[2] - BG[2]) * rf);
    }
    if (wd >= DROPLET_EDGE) {
      const dc = dropletPatternColour(m, wd);
      rr = Math.round(rr + (dc[0] - rr) * PHAGE_HOST_DIM);
      rg = Math.round(rg + (dc[1] - rg) * PHAGE_HOST_DIM);
      rb = Math.round(rb + (dc[2] - rb) * PHAGE_HOST_DIM);
    }
    let pm = 0, pd = P[i * M];
    for (let k = 1; k < M; k++) if (P[i * M + k] > pd) { pd = P[i * M + k]; pm = k; }
    if (pd > max) max = pd;
    if (pd >= 1 && pd * 8 >= pScale) {
      const br = BRIGHT_FLOOR + (1 - BRIGHT_FLOOR) * Math.min(1, pd / pScale);
      const hasCargo = PT !== undefined && PT[i * CASSETTE_SLOTS + pm] > 0;
      const pc = WALL_PALETTE[pm];
      const cr = hasCargo ? Math.min(255, Math.round(pc[0] * br + 55)) : Math.round(pc[0] * br);
      const cg = hasCargo ? Math.min(255, Math.round(pc[1] * br + 55)) : Math.round(pc[1] * br);
      const cb = hasCargo ? Math.min(255, Math.round(pc[2] * br + 55)) : Math.round(pc[2] * br);
      paintDot(out, bufW, tx, ty, sub, rr, rg, rb, cr, cg, cb);
    } else {
      paintBlock(out, bufW, tx, ty, sub, rr, rg, rb);
    }
  }
  return max;
}

/** Chemistry / Reef heatmap view: F, A, or R on the colour ramp with droplet core dots. */
export function renderEcologyChem(src: EcologySource, out: Uint8ClampedArray, ch: EcologyChannel, scale: number): number {
  const W = src.W, V = ch === 'food' ? src.F : ch === 'waste' ? src.A : src.R;
  const w = src.width, sub = dropletSub(Math.max(w, src.height)), bufW = w * sub;
  let max = 0;
  for (let i = 0; i < src.nTiles; i++) {
    const tx = i % w, ty = (i - tx) / w, v = V[i];
    if (v > max) max = v;
    rampInto(scale > 0 ? v / scale : 0, ramp3);
    const m = dominantMotif(W, i), wd = W[i * M + m];
    if (wd >= DROPLET_CORE) {
      const dc = dropletPatternColour(m, wd);
      paintDot(out, bufW, tx, ty, sub, ramp3[0], ramp3[1], ramp3[2], dc[0], dc[1], dc[2]);
    } else {
      paintBlock(out, bufW, tx, ty, sub, ramp3[0], ramp3[1], ramp3[2]);
    }
  }
  return max;
}

export function ecologyHeading(src: { width: number }, tile: number): string {
  return `square (${tile % src.width}, ${Math.floor(tile / src.width)})`;
}

export function ecologyTileMatter(src: EcologySource, tile: number): number {
  let tot = src.A[tile] + src.F[tile] + src.R[tile];
  for (let m = 0; m < M; m++) tot += src.W[tile * M + m] + src.P[tile * M + m];
  return tot;
}

function formatCassetteGenome(g: number): string {
  if (g === 0) return 'none (empty)';
  const copies = unpackCassetteGenome(g);
  const parts: string[] = [];
  for (let c = 0; c < CASSETTE_NAMES.length; c++) {
    if (copies[c] > 0) parts.push(`${CASSETTE_NAMES[c]}×${copies[c]}`);
  }
  return `L=${cassetteLength(g)} (${cassetteDistinctTypes(g)} types): ${parts.join(' ')} [0x${(g >>> 0).toString(16).padStart(8, '0')}]`;
}

export function ecologyInspectRows(src: EcologySource, tile: number): readonly [string, string][] {
  const W = src.W, P = src.P, R = src.R;
  const m = dominantMotif(W, tile), wd = W[tile * M + m];
  let wTot = 0;
  let pTot = 0;
  let pm = 0, pd = 0;
  for (let k = 0; k < M; k++) {
    wTot += W[tile * M + k];
    const pk = P[tile * M + k];
    pTot += pk;
    if (pk > pd) { pd = pk; pm = k; }
  }
  const rows: [string, string][] = [
    ['Square', `${ecologyHeading(src, tile)} (Stage ${src.stage} read-only tile view)`],
    ['Loose pieces (A)', String(src.A[tile])],
    ['Food (F)', String(src.F[tile])],
    ['Reef solid (R)', `${R[tile]} (${R[tile] >= 128 ? 'dense reef tile' : R[tile] >= 64 ? 'sheltering rim' : R[tile] > 0 ? 'trace mineral' : 'none'})`],
    ['Wall matter (W)', `total ${wTot}; main ${WALL_NAMES[m]} (${WALL_COLOUR_NAMES[m]}, ${wd})`],
    ['Phage (P)', pTot > 0 ? `total ${pTot}; main ${WALL_NAMES[pm]} (${pd})` : '0'],
  ];

  if (src.stage === 2) {
    const guild = wd >= DROPLET_EDGE ? GUILD_NAMES[motifGuildIndex(m, src.guildMeta)] : 'none (open water)';
    rows.push(['Dominant guild', guild]);
  } else if (src.G && src.PT) {
    const gWord = wd > 0 ? src.G[tile * CASSETTE_SLOTS + m] : 0;
    rows.push(['Main cassette genome', formatCassetteGenome(gWord)]);
    const cargo = pd > 0 ? src.PT[tile * CASSETTE_SLOTS + pm] : 0;
    rows.push(['Phage cargo (PT)', cargo > 0 && cargo <= CASSETTE_NAMES.length ? `${CASSETTE_NAMES[cargo - 1]} (cassette #${cargo - 1})` : 'empty']);
  }

  rows.push(['All matter on this square', `${ecologyTileMatter(src, tile)} (A+F+R+W+P)`]);
  return rows;
}

export function ecologyTileSpeech(src: EcologySource, tile: number): string {
  const x = tile % src.width, y = Math.floor(tile / src.width);
  const m = dominantMotif(src.W, tile), wd = src.W[tile * M + m], rv = src.R[tile];
  if (wd >= DROPLET_CORE) {
    if (src.stage === 3 && src.G) {
      const g = src.G[tile * CASSETTE_SLOTS + m];
      return `Tile (${x}, ${y}): droplet core, antigen ${WALL_NAMES[m]}, genome length ${cassetteLength(g)}, reef ${rv}`;
    }
    return `Tile (${x}, ${y}): ${GUILD_NAMES[motifGuildIndex(m, src.guildMeta)]}, reef ${rv}`;
  }
  return rv >= 64 ? `Tile (${x}, ${y}): mineral reef (${rv})` : `Tile (${x}, ${y}): open water`;
}
