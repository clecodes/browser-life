// Soft Roam 3D: GPU and CPU steps per second on the default Phase A aquarium (128 x 128 x 32, cap 8192) at a realistic
// population, from one CPU-advanced state.
//
//   deno run -A --no-lock tests/deno/softroam3d_bench.ts [--warm 6000] [--steps 600] [--per-submit 16]
//
// The CPU founds and advances the world `--warm` steps (the default aquarium levels off near 3,500 to 3,850 live cells
// from about step 3,000), uploads it, then the GPU runs `--steps` steps with no readback (timed to
// queue.onSubmittedWorkDone) and the CPU runs the same steps from the same state. The two end digests must agree.
// The timed GPU run includes the render pack that ends every submit, so the dispatch line gives both numbers: the
// dispatches of one step, and the pack dispatches added once per submit.
// Flags take whole numbers: --warm >= 0, --steps >= 1, --per-submit >= 1 (anything else exits 2).
import { defaultRoam3dConfig, foundRoam3d, Roam3dWorld } from '@bl/softroam3d-ref';
import { Roam3dGpu } from '@bl/softroam3d-gpu';

const FLAGS: Record<string, [def: number, min: number]> = { warm: [6000, 0], steps: [600, 1], 'per-submit': [16, 1] };
const opt: Record<string, number> = {};
for (const [k, [d]] of Object.entries(FLAGS)) opt[k] = d;
for (let i = 0; i < Deno.args.length; i += 2) {
  const k = Deno.args[i].replace(/^--/, '');
  const v = Deno.args[i + 1];
  const n = Number(v);
  // Own keys only: `in` would take inherited names (--constructor 1) and run with the defaults.
  if (!Object.hasOwn(FLAGS, k) || !Deno.args[i].startsWith('--')) { console.error(`softroam3d_bench: unknown argument ${Deno.args[i]} (flags: --warm, --steps, --per-submit)`); Deno.exit(2); }
  if (v === undefined || v.trim() === '' || !Number.isSafeInteger(n) || n < FLAGS[k][1]) {
    console.error(`softroam3d_bench: --${k} takes a whole number >= ${FLAGS[k][1]}, not ${String(v)}`);
    Deno.exit(2);
  }
  opt[k] = n;
}
const WARM = opt.warm;
const STEPS = opt.steps;
const PER = opt['per-submit'];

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
const submits = Math.ceil(STEPS / PER);
const pack = gpu.packDispatches();
console.log(`dispatches per step: ${total} (${counts.map(([p, n]) => `${p} ${n}`).join(', ')})`);
console.log(`dispatches timed: ${STEPS} steps x ${total} = ${STEPS * total}, plus ${pack} render pack a submit x ${submits} submits = ${submits * pack}; ${STEPS * total + submits * pack} in all`);
console.log(`GPU: ${STEPS} steps in ${gSec.toFixed(2)} s = ${(STEPS / gSec).toFixed(1)} steps/s (${PER} steps a submit, render pack included, no readback)`);
console.log(`CPU: ${STEPS} steps in ${cSec.toFixed(2)} s = ${(STEPS / cSec).toFixed(1)} steps/s`);
console.log(`end: ${gc.cells} live cells; digests ${gd === cd ? 'equal' : 'DIFFER'} (gpu ${gd}, cpu ${cd}); GPU residual ${gc.residual}`);
gpu.destroy();
if (gd !== cd) Deno.exit(1);
