/**
 * Headless runner & PNG contact-sheet generator for Vascularized Coacervate Tissue (3 + 1 + 4).
 *
 * Usage:
 *   deno run -A tools/vascular.ts --gpu --out runs/vascular/evo1 --steps 10000 --size 256 --preset lineages
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import {
  applyTissueAblation,
  defaultTissueConfig,
  TissueSim,
  type TissueAblation,
  type TissueSeedPreset,
} from '../apps/lab/src/vascular/kernel.ts';
import { TissueGpuSim } from '../apps/lab/src/vascular/gpu.ts';
import { observeTissue, renderTissue, type TissueSnapshot, type TissueView } from '../apps/lab/src/vascular/observe.ts';

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePngRgb(width: number, height: number, rgb: Uint8Array): Uint8Array {
  const raw = new Uint8Array(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0;
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const idat = deflateSync(raw);
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = pngChunk('IHDR', ihdr);
  const c2 = pngChunk('IDAT', idat);
  const c3 = pngChunk('IEND', new Uint8Array(0));
  const out = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let off = 0;
  for (const part of [sig, c1, c2, c3]) {
    out.set(part, off);
    off += part.length;
  }
  return out;
}

function arg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback;
}

const useGpu = process.argv.includes('--gpu');
const outDir = arg('--out', 'runs/vascular/evo');
const steps = Number(arg('--steps', '8000'));
const size = Number(arg('--size', '256'));
const seed = Number(arg('--seed', '1'));
const preset = arg('--preset', 'lineages') as TissueSeedPreset;
const flowPeriod = Number(arg('--period', '0'));
const ablations: TissueAblation[] = ['full', 'neutral-genes', 'no-budding', 'no-mortar', 'no-flow'];
const snapsAt = [0, Math.floor(steps * 0.2), Math.floor(steps * 0.5), steps];

mkdirSync(outDir, { recursive: true });

let device: GPUDevice | null = null;
if (useGpu) {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter');
  device = await adapter.requestDevice();
}

const pad = 4;
const cols = snapsAt.length;
const rows = ablations.length;
const sheetW = cols * size + (cols + 1) * pad;
const sheetH = rows * size + (rows + 1) * pad;
const compSheet = new Uint8Array(sheetW * sheetH * 3).fill(28);
const geneSheet = new Uint8Array(sheetW * sheetH * 3).fill(28);
const vesselSheet = new Uint8Array(sheetW * sheetH * 3).fill(28);
const tileBuf = new Uint8Array(size * size * 3);

function blit(sheet: Uint8Array, tile: Uint8Array, col: number, row: number): void {
  const x0 = pad + col * (size + pad);
  const y0 = pad + row * (size + pad);
  for (let y = 0; y < size; y++) {
    const srcOff = y * size * 3;
    const dstOff = ((y0 + y) * sheetW + x0) * 3;
    sheet.set(tile.subarray(srcOff, srcOff + size * 3), dstOff);
  }
}

function totalMatterOf(snap: TissueSnapshot): bigint {
  let sum = 0n;
  for (let i = 0; i < snap.A.length; i++) sum += BigInt(snap.A[i] + snap.F[i]);
  for (let i = 0; i < snap.W.length; i++) sum += BigInt(snap.W[i]);
  return sum;
}

console.log(`Running tissue evo probe (${useGpu ? 'WebGPU' : 'CPU'}): size=${size}, steps=${steps}, preset=${preset}, seed=${seed}`);
console.log(
  'ablation'.padEnd(14),
  'step'.padStart(5),
  'res'.padStart(4),
  'C%'.padStart(5),
  'H%'.padStart(5),
  'M%'.padStart(5),
  'cores'.padStart(5),
  'nest%'.padStart(5),
  'reefs'.padStart(5),
  'props'.padStart(5),
  'contr'.padStart(5),
  'gM'.padStart(5),
  'gS'.padStart(5),
  'gX'.padStart(5),
  'gB'.padStart(5),
  'gStd'.padStart(5),
);

for (let r = 0; r < ablations.length; r++) {
  const abl = ablations[r];
  const cfg = applyTissueAblation(defaultTissueConfig({ width: size, height: size, seed, flowPeriod }), abl);
  const ref = new TissueSim(cfg, preset);
  const initMatter = ref.initTotalMatter;
  const gpu = device ? new TissueGpuSim(device, cfg) : null;
  if (gpu) gpu.uploadFromRef(ref);

  const t0 = performance.now();
  let curStep = 0;

  const capture = (snap: TissueSnapshot, stepNum: number, col: number) => {
    const res = totalMatterOf(snap) - initMatter;
    if (res !== 0n) throw new Error(`Conservation violated at ${abl} step ${stepNum}: res=${res}`);
    const renderInto = (sheet: Uint8Array, view: TissueView) => {
      renderTissue(snap, view, tileBuf, 3);
      blit(sheet, tileBuf, col, r);
    };
    renderInto(compSheet, 'composite');
    renderInto(geneSheet, 'genes');
    renderInto(vesselSheet, 'vessels');

    if (col === 1 || col === cols - 1) {
      const st = observeTissue(snap);
      console.log(
        abl.padEnd(14),
        String(stepNum).padStart(5),
        String(res).padStart(4),
        st.corePct.toFixed(1).padStart(5),
        st.shellPct.toFixed(1).padStart(5),
        st.mortarPct.toFixed(1).padStart(5),
        String(st.coreDroplets).padStart(5),
        (st.nestedFraction * 100).toFixed(0).padStart(5),
        String(st.anchoredReefs).padStart(5),
        String(st.freePropagules).padStart(5),
        st.channelContrast.toFixed(2).padStart(5),
        st.meanMortarGene.toFixed(0).padStart(5),
        st.meanShellGene.toFixed(0).padStart(5),
        st.meanMosaicGene.toFixed(0).padStart(5),
        st.meanBudGene.toFixed(0).padStart(5),
        st.geneSpread.toFixed(1).padStart(5),
      );
    }
  };

  for (let col = 0; col < snapsAt.length; col++) {
    const targetStep = snapsAt[col];
    const delta = targetStep - curStep;
    if (delta > 0) {
      if (gpu) {
        gpu.stepBatch(delta);
      } else {
        for (let s = 0; s < delta; s++) ref.step();
      }
      curStep = targetStep;
    }
    const snap: TissueSnapshot = gpu
      ? await gpu.readback()
      : {
          width: size,
          height: size,
          A: ref.A,
          F: ref.F,
          W: ref.W,
          G: ref.G,
          pressure: ref.pressure,
          fluxE: ref.fluxE,
          fluxS: ref.fluxS,
          shear: ref.shear,
        };
    capture(snap, curStep, col);
  }

  const dt = (performance.now() - t0) / 1000;
  console.log(`  [${abl}] ${(steps / dt).toFixed(0)} steps/s`);
  if (gpu) gpu.destroy();
}

if (device) device.destroy();

writeFileSync(`${outDir}/composite.png`, encodePngRgb(sheetW, sheetH, compSheet));
writeFileSync(`${outDir}/genes.png`, encodePngRgb(sheetW, sheetH, geneSheet));
writeFileSync(`${outDir}/vessels.png`, encodePngRgb(sheetW, sheetH, vesselSheet));
console.log(`Wrote ${outDir}/{composite,genes,vessels}.png`);
