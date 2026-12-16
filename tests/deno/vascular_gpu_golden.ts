/**
 * Bit-exact CPU vs WebGPU parity & conservation verification for Vascularized Coacervate Tissue
 * (including cohesive propagule budding and heritable 32-bit architecture genomes G).
 *
 * Run:
 *   deno run -A tests/deno/vascular_gpu_golden.ts
 */

import {
  applyTissueAblation,
  defaultTissueConfig,
  TissueSim,
  type TissueAblation,
  type TissueSeedPreset,
} from '../../apps/lab/src/vascular/kernel.ts';
import { TissueGpuSim } from '../../apps/lab/src/vascular/gpu.ts';

interface Case {
  name: string;
  size: number;
  steps: number;
  seed: number;
  preset: TissueSeedPreset;
  ablation: TissueAblation;
  flowPeriod?: number;
}

const CASES: Case[] = [
  { name: 'full-lineages', size: 48, steps: 200, seed: 1, preset: 'lineages', ablation: 'full' },
  { name: 'full-tidal', size: 48, steps: 200, seed: 2, preset: 'colony', ablation: 'full', flowPeriod: 60 },
  { name: 'no-budding', size: 48, steps: 200, seed: 3, preset: 'band', ablation: 'no-budding' },
  { name: 'neutral-genes', size: 48, steps: 200, seed: 4, preset: 'lineages', ablation: 'neutral-genes' },
  { name: 'no-flow', size: 48, steps: 200, seed: 5, preset: 'scattered', ablation: 'no-flow' },
  { name: 'no-mortar', size: 48, steps: 200, seed: 6, preset: 'twin-reefs', ablation: 'no-mortar' },
  { name: 'no-erosion', size: 48, steps: 200, seed: 7, preset: 'band', ablation: 'no-erosion' },
  { name: 'single-shell', size: 48, steps: 200, seed: 8, preset: 'colony', ablation: 'single-shell' },
];

const adapter = await navigator.gpu.requestAdapter();
if (!adapter) {
  console.error('No WebGPU adapter available');
  Deno.exit(1);
}
const device = await adapter.requestDevice();

let failed = 0;

for (const c of CASES) {
  const base = defaultTissueConfig({
    width: c.size,
    height: c.size,
    seed: c.seed,
    ...(c.flowPeriod !== undefined ? { flowPeriod: c.flowPeriod } : {}),
  });
  const cfg = applyTissueAblation(base, c.ablation);
  const cpu = new TissueSim(cfg, c.preset);
  const gpu = new TissueGpuSim(device, cfg);
  gpu.uploadFromRef(cpu);

  const initMatter = cpu.initTotalMatter;
  for (let s = 0; s < c.steps; s++) {
    cpu.step();
    if (cpu.matterResidual() !== 0n) {
      throw new Error(`${c.name}: CPU conservation broken at step ${s + 1}: res=${cpu.matterResidual()}`);
    }
  }

  const t0 = performance.now();
  gpu.stepBatch(c.steps);
  const snap = await gpu.readback();
  const dt = performance.now() - t0;

  let gpuMatter = 0n;
  for (let i = 0; i < snap.A.length; i++) gpuMatter += BigInt(snap.A[i] + snap.F[i]);
  for (let i = 0; i < snap.W.length; i++) gpuMatter += BigInt(snap.W[i]);
  const gpuRes = gpuMatter - initMatter;

  let mismatch = '';
  if (snap.step !== cpu.stepCount) mismatch = `step ${snap.step} != ${cpu.stepCount}`;
  for (let i = 0; !mismatch && i < cpu.A.length; i++) {
    if (snap.A[i] !== cpu.A[i]) mismatch = `A[${i}] gpu=${snap.A[i]} cpu=${cpu.A[i]}`;
    else if (snap.F[i] !== cpu.F[i]) mismatch = `F[${i}] gpu=${snap.F[i]} cpu=${cpu.F[i]}`;
    else if (snap.G[i] !== cpu.G[i]) mismatch = `G[${i}] gpu=0x${snap.G[i].toString(16)} cpu=0x${cpu.G[i].toString(16)}`;
    else if (snap.pressure[i] !== cpu.pressure[i]) mismatch = `p[${i}] gpu=${snap.pressure[i]} cpu=${cpu.pressure[i]}`;
    else if (snap.fluxE[i] !== cpu.fluxE[i]) mismatch = `fluxE[${i}] gpu=${snap.fluxE[i]} cpu=${cpu.fluxE[i]}`;
    else if (snap.fluxS[i] !== cpu.fluxS[i]) mismatch = `fluxS[${i}] gpu=${snap.fluxS[i]} cpu=${cpu.fluxS[i]}`;
    else if (snap.shear[i] !== cpu.shear[i]) mismatch = `shear[${i}] gpu=${snap.shear[i]} cpu=${cpu.shear[i]}`;
  }
  for (let i = 0; !mismatch && i < cpu.W.length; i++) {
    if (snap.W[i] !== cpu.W[i]) mismatch = `W[${i}] gpu=${snap.W[i]} cpu=${cpu.W[i]}`;
  }
  if (!mismatch && gpuRes !== 0n) mismatch = `gpuRes=${gpuRes}`;

  gpu.destroy();

  if (mismatch) {
    failed++;
    console.error(`FAIL ${c.name}: ${mismatch}`);
  } else {
    console.log(
      `PASS ${c.name.padEnd(14)} digest=0x${cpu.digest().toString(16).padStart(8, '0')} res=0 (${dt.toFixed(1)} ms)`,
    );
  }
}

// Speed benchmark on 256x256 for 1,000 steps
{
  const cfg = defaultTissueConfig({ width: 256, height: 256, seed: 1 });
  const ref = new TissueSim(cfg, 'lineages');
  const gpu = new TissueGpuSim(device, cfg);
  gpu.uploadFromRef(ref);
  const t0 = performance.now();
  gpu.stepBatch(1000);
  await gpu.readback();
  const dt = (performance.now() - t0) / 1000;
  gpu.destroy();
  console.log(`BENCH 256x256 x 1000 steps: ${(1000 / dt).toFixed(0)} steps/s (${(dt * 1000).toFixed(1)} ms)`);
}

device.destroy();
if (failed > 0) Deno.exit(1);
