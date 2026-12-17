/**
 * Phase B2 Golden Test: Bit-for-Bit CPU (`DropletKernelRef`) vs Native WebGPU (`DropletGpuSim`).
 *
 * Usage:
 *   deno run -A tests/deno/droplets_gpu_golden.ts
 */

import {
  DropletKernelRef,
  defaultDropletKernelConfig,
  defaultOrganelleConfig,
  defaultReefConfig,
  makeOrganelleChiMatrix,
  observeDigest,
  observeTotalMatter,
  type DropletKernelConfig,
} from '../../apps/lab/src/oligomer/droplets-kernel.ts';
import { DropletGpuSim } from '../../apps/lab/src/oligomer/droplets-gpu.ts';

async function getDevice(): Promise<GPUDevice> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter available');
  const device = await adapter.requestDevice();
  device.addEventListener?.('uncapturederror', (e) => {
    console.error('WebGPU uncaptured error:', (e as GPUUncapturedErrorEvent).error.message);
  });
  return device;
}

interface GoldenCase {
  name: string;
  cfg: DropletKernelConfig;
  steps: number;
  pinnedDigest?: number;
  seedFn: (ref: DropletKernelRef) => void;
}

const cases: GoldenCase[] = [
  {
    name: 'multi-motif droplets (no phage, no mut)',
    cfg: defaultDropletKernelConfig({ width: 32, height: 32, seed: 1, kInfect: 0, mutMotif: 0, mutPhage: 0 }),
    steps: 300,
    pinnedDigest: 0xf50eda7d,
    seedFn: (r) => {
      r.seedDroplet(10, 16, 3, 0, 0.85);
      r.seedDroplet(22, 16, 3, 1, 0.85);
    },
  },
  {
    name: 'specialist PHAGE + high mutMotif + mutPhage',
    cfg: defaultDropletKernelConfig({
      width: 32,
      height: 32,
      seed: 7,
      kInfect: 0.34,
      kDecayP: 0.02,
      diffP: 0.22,
      mutMotif: 0.001,
      mutPhage: 0.002,
      neutralPhage: false,
    }),
    steps: 300,
    pinnedDigest: 0x12458855,
    seedFn: (r) => {
      r.seedDroplet(9, 10, 3, 0, 0.85);
      r.seedDroplet(23, 10, 3, 2, 0.85);
      r.seedDroplet(16, 22, 3, 4, 0.85);
      r.seedPhage(9, 10, 0, 30);
    },
  },
  {
    name: 'NEUTRAL_PHAGE + high mutMotif + mutPhage',
    cfg: defaultDropletKernelConfig({
      width: 32,
      height: 32,
      seed: 13,
      kInfect: 0.34,
      kDecayP: 0.02,
      diffP: 0.22,
      mutMotif: 0.001,
      mutPhage: 0.002,
      neutralPhage: true,
    }),
    steps: 300,
    pinnedDigest: 0xa4a45bb1,
    seedFn: (r) => {
      r.seedDroplet(9, 16, 3, 1, 0.85);
      r.seedDroplet(23, 16, 3, 3, 0.85);
      r.seedPhage(9, 16, 0, 30);
    },
  },
  {
    name: 'dark world dissolution (kLight=0)',
    cfg: defaultDropletKernelConfig({ width: 24, height: 24, seed: 5, kLight: 0, kInfect: 0.34, mutMotif: 0, mutPhage: 0 }),
    steps: 200,
    pinnedDigest: 0xdc5cbed7,
    seedFn: (r) => {
      r.seedDroplet(12, 12, 3, 0, 0.85);
      r.seedPhage(12, 12, 0, 25);
    },
  },
  {
    name: 'large-arena 128x128 PHAGE + mutMotif parity',
    cfg: defaultDropletKernelConfig({
      width: 128,
      height: 128,
      seed: 19,
      kInfect: 0.34,
      kDecayP: 0.02,
      diffP: 0.22,
      mutMotif: 0.0001,
      mutPhage: 0.0002,
      neutralPhage: false,
    }),
    steps: 40,
    pinnedDigest: 0xe07ee103,
    seedFn: (r) => {
      for (let m = 0; m < 6; m++) {
        r.seedDroplet(20 + m * 16, 64, 3, m, 0.85);
      }
      r.seedPhage(20, 64, 0, 40);
    },
  },
  {
    name: 'organelle-wrap-assembly',
    cfg: defaultDropletKernelConfig({
      width: 48,
      height: 48,
      seed: 101,
      kInfect: 0,
      mutMotif: 0,
      mutPhage: 0,
      organelle: defaultOrganelleConfig(),
    }),
    steps: 500,
    pinnedDigest: 0x6c7ed313,
    seedFn: (r) => {
      r.seedDroplet(24, 24, 3, 0, 0.85);
      r.seedDroplet(29, 24, 2, 3, 0.75);
    },
  },
  {
    name: 'organelle-phage-shield',
    cfg: defaultDropletKernelConfig({
      width: 48,
      height: 48,
      seed: 102,
      kInfect: 0.34,
      kDecayP: 0.02,
      diffP: 0.22,
      mutMotif: 0.0002,
      mutPhage: 0.0005,
      organelle: defaultOrganelleConfig({ phageGateK: 128 }),
    }),
    steps: 500,
    pinnedDigest: 0xcd8c0ce1,
    seedFn: (r) => {
      r.seedDroplet(14, 24, 3, 0, 0.85);
      r.seedDroplet(19, 24, 2, 3, 0.75);
      r.seedDroplet(34, 24, 3, 0, 0.85);
      r.seedPhage(14, 18, 0, 30);
      r.seedPhage(34, 18, 0, 30);
    },
  },
  {
    name: 'organelle-flat-chi-control',
    cfg: defaultDropletKernelConfig({
      width: 48,
      height: 48,
      seed: 103,
      kInfect: 0,
      mutMotif: 0,
      mutPhage: 0,
      organelle: defaultOrganelleConfig({
        bulkB: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3],
        kappa: [0.06, 0.06, 0.06, 0.06, 0.06, 0.06],
        chiMatrix: makeOrganelleChiMatrix(1.5, 1.5, 1.5, 3),
      }),
    }),
    steps: 500,
    pinnedDigest: 0xd2123d55,
    seedFn: (r) => {
      r.seedDroplet(24, 24, 3, 0, 0.85);
      r.seedDroplet(29, 24, 2, 3, 0.75);
    },
  },
  {
    name: 'organelle-bounds-extreme',
    cfg: defaultDropletKernelConfig({
      width: 24,
      height: 24,
      seed: 104,
      mobility: 0.125,
      diffW: 0.25,
      noiseAmp: 100,
      kLight: 0.5,
      kInfect: 9.5,
      diffP: 1.0,
      kDecayP: 0.05,
      mutMotif: 0.005,
      mutPhage: 0.005,
      organelle: defaultOrganelleConfig({
        coreCount: 3,
        bulkB: [4.0, 3.8, 3.5, 4.0, 3.2, 2.8],
        kappa: [2.0, 1.9, 1.8, 2.0, 1.5, 1.2],
        chiMatrix: makeOrganelleChiMatrix(4.0, 4.0, 3.9, 3),
        kPack: 4.0,
        kSyn: [10.0, 9.5, 9.0, 10.0, 8.5, 8.0],
        kDeg: [0.5, 0.4, 0.3, 0.5, 0.2, 0.1],
        kCross: 10.0,
        phageGateK: 32768,
      }),
    }),
    steps: 200,
    pinnedDigest: 0x71e3633d,
    seedFn: (r) => {
      // Single-tile 262144 concentration directly exercises Pass 3's 2^32 product boundary
      r.seedDroplet(4, 4, 0, 2, 256);
      r.seedDroplet(8, 12, 3, 0, 1.5);
      r.seedDroplet(12, 12, 3, 3, 1.5);
      r.seedDroplet(16, 12, 2, 1, 1.2);
      r.seedPhage(12, 12, 0, 120);
      r.seedPhage(12, 12, 3, 120);
    },
  },
  {
    name: 'reef-builder-growth',
    cfg: defaultDropletKernelConfig({
      width: 48,
      height: 48,
      seed: 201,
      kInfect: 0,
      mutMotif: 0,
      mutPhage: 0,
      reef: defaultReefConfig(),
    }),
    steps: 400,
    pinnedDigest: 0x2c454ced,
    seedFn: (r) => {
      r.seedDroplet(16, 24, 3, 0, 0.85);
      r.seedDroplet(32, 24, 3, 4, 0.85);
      r.seedReef(32, 24, 4, 0.5);
    },
  },
  {
    name: 'reef-3guild-phage',
    cfg: defaultDropletKernelConfig({
      width: 48,
      height: 48,
      seed: 202,
      kInfect: 0.34,
      kDecayP: 0.02,
      diffP: 0.22,
      mutMotif: 0.0002,
      mutPhage: 0.0005,
      reef: defaultReefConfig(),
    }),
    steps: 400,
    pinnedDigest: 0x6dbea557,
    seedFn: (r) => {
      r.seedDroplet(12, 16, 3, 0, 0.85);
      r.seedDroplet(24, 24, 3, 2, 0.85);
      r.seedDroplet(36, 32, 3, 4, 0.85);
      r.seedReef(24, 24, 5, 0.4);
      r.seedPhage(12, 16, 0, 35);
      r.seedPhage(24, 24, 2, 35);
    },
  },
  {
    name: 'reef-organelle-composed',
    cfg: defaultDropletKernelConfig({
      width: 32,
      height: 32,
      seed: 203,
      kInfect: 0.34,
      mutMotif: 0.0003,
      mutPhage: 0.0005,
      organelle: defaultOrganelleConfig({ phageGateK: 128 }),
      reef: defaultReefConfig({
        kSynOverride: undefined,
        reefPhageGateK: 64,
        reefInfectGateK: 192,
      }),
    }),
    steps: 300,
    pinnedDigest: 0x4d517f6d,
    seedFn: (r) => {
      r.seedDroplet(14, 16, 3, 0, 0.85);
      r.seedDroplet(19, 16, 2, 3, 0.75);
      r.seedReef(16, 16, 4, 0.45);
      r.seedPhage(14, 12, 0, 30);
    },
  },
  {
    name: 'reef-bounds-extreme',
    cfg: defaultDropletKernelConfig({
      width: 24,
      height: 24,
      seed: 204,
      kInfect: 9.5,
      diffP: 1.0,
      kDecayP: 0.05,
      mutMotif: 0.005,
      mutPhage: 0.005,
      neutralPhage: true,
      reef: defaultReefConfig({
        kCalcify: [1.0, 0.8, 0.5, 0, 0, 0],
        kBore: [0, 0, 0, 2.0, 4.0, 3.5],
        kWeather: 0.1,
        rCap: 4096,
        reefPhageGateK: 32768,
        reefInfectGateK: 32768,
        reefLightShade: 1.0,
        kSynOverride: [10.0, 8.0, 6.0, 4.0, 2.0, 1.0],
        kDegOverride: [0.5, 0.4, 0.3, 0.2, 0.1, 0.05],
      }),
    }),
    steps: 200,
    pinnedDigest: 0xff0fba21,
    seedFn: (r) => {
      r.seedDroplet(8, 12, 3, 0, 1.4);
      r.seedDroplet(16, 12, 3, 4, 1.4);
      r.seedReef(12, 12, 4, 1.2);
      r.seedPhage(12, 12, 0, 120);
    },
  },
];

const device = await getDevice();
let failed = 0;

for (const tc of cases) {
  const ref = new DropletKernelRef(tc.cfg);
  tc.seedFn(ref);

  const gpu = new DropletGpuSim(device, tc.cfg);
  gpu.uploadFromRef(ref);

  const includeReef = tc.cfg.reef !== undefined;
  let stepConservationOk = true;
  for (let t = 0; t < tc.steps; t++) {
    ref.step();
    if (observeTotalMatter(ref.A, ref.F, ref.W, ref.P, ref.R) !== ref.initTotalMatter) {
      stepConservationOk = false;
    }
  }
  gpu.step(tc.steps);
  const snap = await gpu.readback();
  gpu.destroy();

  const cpuDigest = includeReef
    ? observeDigest(ref.A, ref.F, ref.W, ref.P, ref.R)
    : observeDigest(ref.A, ref.F, ref.W, ref.P);
  const gpuDigest = includeReef
    ? observeDigest(snap.A, snap.F, snap.W, snap.P, snap.R)
    : observeDigest(snap.A, snap.F, snap.W, snap.P);
  const cpuMatter = observeTotalMatter(ref.A, ref.F, ref.W, ref.P, ref.R);
  const gpuMatter = observeTotalMatter(snap.A, snap.F, snap.W, snap.P, snap.R);

  let firstDiff = '';
  const checkArr = (label: string, a: Uint32Array, b: Uint32Array) => {
    if (firstDiff) return;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        firstDiff = `${label}[${i}] cpu=${a[i]} gpu=${b[i]}`;
        return;
      }
    }
  };
  checkArr('A', ref.A, snap.A);
  checkArr('F', ref.F, snap.F);
  checkArr('W', ref.W, snap.W);
  checkArr('P', ref.P, snap.P);
  if (snap.R) checkArr('R', ref.R, snap.R);

  const pinOk = tc.pinnedDigest === undefined || cpuDigest === tc.pinnedDigest;
  const ok =
    snap.step === ref.stepCount &&
    cpuDigest === gpuDigest &&
    pinOk &&
    stepConservationOk &&
    cpuMatter === ref.initTotalMatter &&
    gpuMatter === ref.initTotalMatter &&
    firstDiff === '';

  const pinNote = !pinOk
    ? ` | pinned=${tc.pinnedDigest!.toString(16).padStart(8, '0')} got=${cpuDigest.toString(16).padStart(8, '0')}`
    : '';
  console.log(
    `${ok ? 'PASS' : 'FAIL'} | ${tc.name} | steps=${tc.steps} | digest=${cpuDigest.toString(16).padStart(8, '0')} | res=${gpuMatter - ref.initTotalMatter}${firstDiff ? ' | ' + firstDiff : ''}${pinNote}`,
  );
  if (!ok) failed++;
}

device.destroy();
Deno.exit(failed > 0 ? 1 : 0);
