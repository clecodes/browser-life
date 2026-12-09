/**
 * Stage 3 Golden Test: Bit-for-Bit CPU (`CassetteKernelRef`) vs Native WebGPU (`CassetteGpuSim`).
 *
 * Usage:
 *   deno run -A tests/deno/cassette_gpu_golden.ts
 */

import {
  CassetteKernelRef,
  STARTER_SYN_GENOME,
  defaultCassetteKernelConfig,
  observeCassetteDigest,
  observeCassetteTotalMatter,
  packCassetteGenome,
  type CassetteKernelConfig,
} from '../../apps/lab/src/oligomer/cassette-kernel.ts';
import { CassetteGpuSim } from '../../apps/lab/src/oligomer/cassette-gpu.ts';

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
  cfg: CassetteKernelConfig;
  steps: number;
  pinnedDigest?: number;
  seedFn: (ref: CassetteKernelRef) => void;
}

const cases: GoldenCase[] = [
  {
    name: 'cassette-inherit-fission',
    cfg: defaultCassetteKernelConfig({
      width: 48,
      height: 48,
      seed: 301,
      kInfect: 0,
      mutMotif: 0,
      mutPhage: 0,
      mutGene: 0.0005,
      pTransduce: 0,
    }),
    steps: 400,
    pinnedDigest: 0x413f65c3,
    seedFn: (r) => {
      r.seedDroplet(16, 24, 3, 0, 0.85, packCassetteGenome([2, 1, 0, 0, 0, 1, 0, 0]));
      r.seedDroplet(32, 24, 3, 2, 0.85, packCassetteGenome([1, 0, 2, 0, 0, 0, 1, 0]));
      r.seedReef(32, 24, 4, 0.5);
    },
  },
  {
    name: 'cassette-phage-transduce',
    cfg: defaultCassetteKernelConfig({
      width: 48,
      height: 48,
      seed: 302,
      kInfect: 0.38,
      mutMotif: 0.0002,
      mutPhage: 0.0005,
      mutGene: 0.0008,
      pPackage: 0.6,
      pTransduce: 0.005,
      compMult: 3,
    }),
    steps: 400,
    pinnedDigest: 0x5514d5dc,
    seedFn: (r) => {
      r.seedDroplet(14, 24, 3, 0, 0.85, packCassetteGenome([2, 1, 0, 2, 0, 0, 0, 1]));
      r.seedDroplet(34, 24, 3, 0, 0.85, packCassetteGenome([1, 0, 1, 0, 0, 0, 0, 2]));
      r.seedReef(24, 24, 4, 0.45);
      r.seedPhage(14, 24, 0, 35, 4);
    },
  },
  {
    name: 'cassette-inducible-switch',
    cfg: defaultCassetteKernelConfig({
      width: 32,
      height: 32,
      seed: 303,
      kInfect: 0.38,
      mutMotif: 0,
      mutPhage: 0.0005,
      mutGene: 0.0004,
      pPackage: 0.4,
      pTransduce: 0.002,
      switchEnabled: true,
      senseThresh: 10,
      pInduceSwitch: 0.08,
    }),
    steps: 300,
    pinnedDigest: 0x76361f5f,
    seedFn: (r) => {
      r.seedDroplet(16, 16, 3, 0, 0.85, packCassetteGenome([2, 0, 0, 1, 2, 0, 0, 0]));
      r.seedPhage(16, 12, 0, 45);
    },
  },
  {
    name: 'cassette-bounds-extreme',
    cfg: defaultCassetteKernelConfig({
      width: 24,
      height: 24,
      seed: 304,
      mobility: 0.125,
      diffW: 0.25,
      noiseAmp: 100,
      kLight: 0.5,
      kSynBase: 4.0,
      kSynBonus: 2.0,
      kDegBase: 0.5,
      kGeneCost: 0.05,
      kCalcifyUnit: 0.3,
      kBoreUnit: 1.3,
      kWeather: 0.1,
      rCap: 4096,
      reefPhageGateK: 32768,
      reefInfectGateK: 32768,
      shieldGateK: 32768,
      kShieldSynTax: 1.0,
      kSenseCost: 0.05,
      pInduceSwitch: 0.25,
      kRepairBonus: 0.15,
      kRepairSynTax: 1.0,
      kHarvestBonus: 2.0,
      kInfect: 9.5,
      diffP: 1.0,
      kDecayP: 0.05,
      mutMotif: 0.005,
      mutPhage: 0.005,
      mutGene: 0.01,
      pPackage: 1.0,
      pTransduce: 0.05,
      compMult: 4,
      maxGenomeLen: 24,
      neutralPhage: true,
    }),
    steps: 200,
    pinnedDigest: 0x45d5b7f0,
    seedFn: (r) => {
      // Single-tile 262144 concentration directly exercises Pass 3's 2^32 product boundary
      r.seedDroplet(4, 4, 0, 1, 256, STARTER_SYN_GENOME);
      r.seedDroplet(10, 12, 3, 0, 1.4, packCassetteGenome([3, 3, 0, 3, 3, 0, 0, 3]));
      r.seedDroplet(16, 12, 3, 3, 1.4, packCassetteGenome([2, 0, 3, 1, 1, 3, 3, 2]));
      r.seedReef(12, 12, 4, 1.2);
      r.seedPhage(12, 12, 0, 120, 4);
    },
  },
];

const device = await getDevice();
let failed = 0;

for (const tc of cases) {
  const ref = new CassetteKernelRef(tc.cfg);
  tc.seedFn(ref);

  const gpu = new CassetteGpuSim(device, tc.cfg);
  gpu.uploadFromRef(ref);

  let stepConservationOk = true;
  for (let t = 0; t < tc.steps; t++) {
    ref.step();
    if (observeCassetteTotalMatter(ref.A, ref.F, ref.W, ref.P, ref.R) !== ref.initTotalMatter) {
      stepConservationOk = false;
    }
  }
  gpu.step(tc.steps);
  const snap = await gpu.readback();
  gpu.destroy();

  const cpuDigest = observeCassetteDigest(ref.A, ref.F, ref.W, ref.P, ref.R, ref.G, ref.PT);
  const gpuDigest = observeCassetteDigest(snap.A, snap.F, snap.W, snap.P, snap.R, snap.G, snap.PT);
  const cpuMatter = observeCassetteTotalMatter(ref.A, ref.F, ref.W, ref.P, ref.R);
  const gpuMatter = observeCassetteTotalMatter(snap.A, snap.F, snap.W, snap.P, snap.R);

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
  checkArr('R', ref.R, snap.R);
  checkArr('G', ref.G, snap.G);
  checkArr('PT', ref.PT, snap.PT);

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
