/**
 * Dedicated simulation worker for /vascular/.
 * Automatically runs WebGPU (TissueGpuSim) when available and requested, with exact CPU fallback (TissueSim).
 */

import {
  applyTissueAblation,
  defaultTissueConfig,
  TissueSim,
  type TissueAblation,
  type TissueConfig,
  type TissueSeedPreset,
} from './kernel.ts';
import { TissueGpuSim } from './gpu.ts';
import { observeTissue, renderTissue, type TissueSnapshot, type TissueStats, type TissueView } from './observe.ts';

export interface TissueRunSettings {
  size: number;
  seed: number;
  preset: TissueSeedPreset;
  ablation: TissueAblation;
  flowDrive: number;
  flowPeriod: number;
  advectDroplet: number;
  shearThresh: number;
  kErode: number;
  kMortarJunc: number;
  mutGeneRate: number;
}

export type TissueToWorker =
  | { type: 'reset'; gen: number; settings: TissueRunSettings; view: TissueView; forceCpu: boolean }
  | { type: 'step'; gen: number; steps: number; view: TissueView; computeStats: boolean }
  | { type: 'view'; gen: number; view: TissueView };

export type TissueFromWorker =
  | {
      type: 'frame';
      gen: number;
      step: number;
      width: number;
      height: number;
      backend: 'webgpu' | 'cpu';
      residual: string;
      stats: TissueStats | null;
      rgba: Uint8ClampedArray;
    }
  | { type: 'error'; gen: number; message: string };

let device: GPUDevice | null = null;
let gpuTried = false;
let refSim: TissueSim | null = null;
let gpuSim: TissueGpuSim | null = null;
let initMatter = 0n;
let lastSnap: TissueSnapshot | null = null;
let lastStep = 0;
let activeBackend: 'webgpu' | 'cpu' = 'cpu';

async function ensureGpu(forceCpu: boolean): Promise<GPUDevice | null> {
  if (forceCpu) return null;
  if (device) return device;
  if (gpuTried) return null;
  gpuTried = true;
  if (!('gpu' in navigator)) return null;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    device = await adapter.requestDevice();
    return device;
  } catch {
    return null;
  }
}

function makeConfig(s: TissueRunSettings): TissueConfig {
  const base = defaultTissueConfig({
    width: s.size,
    height: s.size,
    seed: s.seed,
    flowDrive: s.flowDrive,
    flowPeriod: s.flowPeriod,
    advectDroplet: s.advectDroplet,
    shearThresh: s.shearThresh,
    kErode: s.kErode,
    kMortar: s.kMortarJunc > 0 ? Math.min(0.004, s.kMortarJunc * 0.12) : 0,
    kMortarJunc: s.kMortarJunc,
    mutGeneRate: s.mutGeneRate,
  });
  return applyTissueAblation(base, s.ablation);
}

function snapFromRef(sim: TissueSim): TissueSnapshot {
  return {
    width: sim.p.width,
    height: sim.p.height,
    A: sim.A,
    F: sim.F,
    W: sim.W,
    G: sim.G,
    pressure: sim.pressure,
    fluxE: sim.fluxE,
    fluxS: sim.fluxS,
    shear: sim.shear,
  };
}

function residualOf(snap: TissueSnapshot): bigint {
  let sum = 0n;
  for (let i = 0; i < snap.A.length; i++) sum += BigInt(snap.A[i] + snap.F[i]);
  for (let i = 0; i < snap.W.length; i++) sum += BigInt(snap.W[i]);
  return sum - initMatter;
}

function postFrame(gen: number, snap: TissueSnapshot, step: number, view: TissueView, computeStats: boolean): void {
  const rgba = new Uint8ClampedArray(snap.width * snap.height * 4);
  renderTissue(snap, view, rgba, 4);
  const res = residualOf(snap);
  const stats = computeStats ? observeTissue(snap) : null;
  const msg: TissueFromWorker = {
    type: 'frame',
    gen,
    step,
    width: snap.width,
    height: snap.height,
    backend: activeBackend,
    residual: res.toString(),
    stats,
    rgba,
  };
  self.postMessage(msg, [rgba.buffer]);
}

let queue: Promise<void> = Promise.resolve();

self.onmessage = (ev: MessageEvent<TissueToWorker>) => {
  const msg = ev.data;
  queue = queue.then(async () => {
    try {
      if (msg.type === 'reset') {
        if (gpuSim) {
          gpuSim.destroy();
          gpuSim = null;
        }
        const cfg = makeConfig(msg.settings);
        const sim = new TissueSim(cfg, msg.settings.preset);
        refSim = sim;
        initMatter = sim.initTotalMatter;

        const dev = await ensureGpu(msg.forceCpu);
        if (dev) {
          try {
            gpuSim = new TissueGpuSim(dev, cfg);
            gpuSim.uploadFromRef(sim);
            activeBackend = 'webgpu';
          } catch {
            gpuSim = null;
            activeBackend = 'cpu';
          }
        } else {
          activeBackend = 'cpu';
        }

        lastSnap = snapFromRef(sim);
        lastStep = 0;
        postFrame(msg.gen, lastSnap, lastStep, msg.view, true);
      } else if (msg.type === 'step') {
        if (!refSim) return;
        if (gpuSim) {
          gpuSim.stepBatch(msg.steps);
          const rb = await gpuSim.readback();
          lastSnap = rb;
          lastStep = rb.step;
        } else {
          for (let k = 0; k < msg.steps; k++) refSim.step();
          lastSnap = snapFromRef(refSim);
          lastStep = refSim.stepCount;
        }
        postFrame(msg.gen, lastSnap, lastStep, msg.view, msg.computeStats);
      } else if (msg.type === 'view') {
        if (!lastSnap) return;
        postFrame(msg.gen, lastSnap, lastStep, msg.view, false);
      }
    } catch (err) {
      const out: TissueFromWorker = {
        type: 'error',
        gen: msg.gen,
        message: err instanceof Error ? err.message : String(err),
      };
      self.postMessage(out);
    }
  });
};
