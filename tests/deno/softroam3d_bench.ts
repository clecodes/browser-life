// Soft Roam 3D: GPU and CPU steps per second on the default Phase A aquarium (128 x 128 x 32, cap 8192) at a realistic
// population, from one CPU-advanced state.
//
//   deno run -A --no-lock tests/deno/softroam3d_bench.ts [--warm 6000] [--steps 600] [--per-submit 16]
//
// The CPU founds and advances the world `--warm` steps (the default aquarium levels off near 3,500 to 3,850 live cells
// from about step 3,000), uploads it, then the GPU runs `--steps` steps with no readback (timed to
// queue.onSubmittedWorkDone) and the CPU runs the same steps from the same state. The two end digests must agree.
import { defaultRoam3dConfig, foundRoam3d, Roam3dWorld } from '@bl/softroam3d-ref';
import { Roam3dGpu } from '@bl/softroam3d-gpu';

const arg = (k: string, d: number): number => {
  const i = Deno.args.indexOf(`--${k}`);
  return i >= 0 ? Number(Deno.args[i + 1]) : d;
};
const WARM = arg('warm', 6000);
const STEPS = arg('steps', 600);
const PER = arg('per-submit', 16);

const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) throw new Error('no WebGPU adapter');
const device = await adapter.requestDevice();
device.addEventListener('uncapturederror', (e) => { console.error('WebGPU:', (e as GPUUncapturedErrorEvent).error.message); Deno.exit(1); });
const info = (adapter as GPUAdapter & { info?: GPUAdapterInfo }).info;
console.log(`adapter: ${info ? `${info.vendor} ${info.architecture} ${info.description}`.trim() : 'unknown'}`);

const cfg = defaultRoam3dConfig();
const t0 = performance.now();
const cpu = foundRoam3d(cfg);
cpu.advance(WARM);
const snap = cpu.snapshot();
const c0 = cpu.census();
console.log(`warm: CPU advanced ${WARM} steps in ${((performance.now() - t0) / 1000).toFixed(1)} s: ${c0.cells} live cells, ${c0.bodies} bodies`);

const gpu = await Roam3dGpu.create(device, cfg);
gpu.upload(cpu);
await device.queue.onSubmittedWorkDone();
// Warm the pipelines (a few steps), then reload the same state.
gpu.step(4);
await device.queue.onSubmittedWorkDone();
gpu.upload(cpu);
await device.queue.onSubmittedWorkDone();

const g0 = performance.now();
gpu.step(STEPS, PER);
await device.queue.onSubmittedWorkDone();
const gSec = (performance.now() - g0) / 1000;

const cw = new Roam3dWorld(cfg);
cw.restore(snap);
const k0 = performance.now();
cw.advance(STEPS);
const cSec = (performance.now() - k0) / 1000;

const gd = await gpu.digest();
const cd = cw.digest();
const gc = await gpu.census();
let total = 0;
const counts = [...gpu.dispatchCounts()].sort((a, b) => b[1] - a[1]);
for (const [, n] of counts) total += n;
console.log(`dispatches per step: ${total} (${counts.map(([p, n]) => `${p} ${n}`).join(', ')})`);
console.log(`GPU: ${STEPS} steps in ${gSec.toFixed(2)} s = ${(STEPS / gSec).toFixed(1)} steps/s (${PER} steps a submit, no readback)`);
console.log(`CPU: ${STEPS} steps in ${cSec.toFixed(2)} s = ${(STEPS / cSec).toFixed(1)} steps/s`);
console.log(`end: ${gc.cells} live cells; digests ${gd === cd ? 'equal' : 'DIFFER'} (gpu ${gd}, cpu ${cd}); GPU residual ${gc.residual}`);
gpu.destroy();
if (gd !== cd) Deno.exit(1);
