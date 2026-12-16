// Soft Roam 3D: GPU and CPU steps per second on tank, cube128, cube256, cube512, or custom geometry,
// with optional GPU warmup and hardware timestamp profiling (`--profile stage|pass`).
//
//   deno run -A --no-lock tests/deno/softroam3d_bench.ts \
//     [--world tank|cube128|cube256|cube512] [--size N] [--height N] [--cap N] [--field-tiles 2|4|8] \
//     [--warm 6000] [--warm-on gpu|cpu] [--steps 600] [--per-submit 16] [--skip-cpu] [--profile stage|pass]
import {
  foundRoam3d, foundRoam3dWorld, isRoam3dWorldId, roam3dDims, roam3dWorldPreset, Roam3dWorld,
  type Roam3dConfig, type Roam3dWorldId,
} from '@bl/softroam3d-ref';
import { requestRoam3dDevice, Roam3dGpu, roam3dGpuNeeds } from '@bl/softroam3d-gpu';

let worldId: Roam3dWorldId = 'tank';
let sizeOverride: number | undefined;
let heightOverride: number | undefined;
let capOverride: number | undefined;
let fieldTilesOverride: 2 | 4 | 8 | undefined;
let warm = 6000;
let warmOn: 'gpu' | 'cpu' | undefined;
let steps = 600;
let perSubmit = 16;
let skipCpu = false;
let profileMode: 'stage' | 'pass' | null = null;

function parseWhole(flag: string, val: string | undefined, min: number): number {
  const n = Number(val);
  if (val === undefined || val.trim() === '' || !Number.isSafeInteger(n) || n < min) {
    console.error(`softroam3d_bench: ${flag} takes a whole number >= ${min}, not ${String(val)}`);
    Deno.exit(2);
  }
  return n;
}

for (let i = 0; i < Deno.args.length; i++) {
  const a = Deno.args[i];
  if (a === '--skip-cpu') { skipCpu = true; continue; }
  const v = Deno.args[++i];
  switch (a) {
    case '--world':
      if (!v || !isRoam3dWorldId(v)) {
        console.error(`softroam3d_bench: --world takes tank|cube128|cube256|cube512, not ${String(v)}`);
        Deno.exit(2);
      }
      worldId = v;
      break;
    case '--size': sizeOverride = parseWhole(a, v, 16); break;
    case '--height': heightOverride = parseWhole(a, v, 8); break;
    case '--cap': capOverride = parseWhole(a, v, 256); break;
    case '--field-tiles': {
      const ft = parseWhole(a, v, 2);
      if (ft !== 2 && ft !== 4 && ft !== 8) {
        console.error(`softroam3d_bench: --field-tiles takes 2|4|8, not ${String(v)}`);
        Deno.exit(2);
      }
      fieldTilesOverride = ft;
      break;
    }
    case '--warm': warm = parseWhole(a, v, 0); break;
    case '--warm-on':
      if (v !== 'gpu' && v !== 'cpu') {
        console.error(`softroam3d_bench: --warm-on takes gpu|cpu, not ${String(v)}`);
        Deno.exit(2);
      }
      warmOn = v;
      break;
    case '--steps': steps = parseWhole(a, v, 1); break;
    case '--per-submit': perSubmit = parseWhole(a, v, 1); break;
    case '--profile':
      if (v !== 'stage' && v !== 'pass') {
        console.error(`softroam3d_bench: --profile takes stage|pass, not ${String(v)}`);
        Deno.exit(2);
      }
      profileMode = v;
      break;
    default:
      console.error(`softroam3d_bench: unknown argument ${a} (flags: --world, --size, --height, --cap, --field-tiles, --warm, --warm-on, --steps, --per-submit, --skip-cpu, --profile)`);
      Deno.exit(2);
  }
}

const preset = roam3dWorldPreset(worldId);
const presetDims = roam3dDims(preset.config());
const cfg: Roam3dConfig = {
  ...preset.config(),
  ...(sizeOverride !== undefined ? { size: sizeOverride } : {}),
  ...(heightOverride !== undefined ? { height: heightOverride } : {}),
  ...(capOverride !== undefined ? { cap: capOverride } : {}),
  ...(fieldTilesOverride !== undefined ? { fieldTiles: fieldTilesOverride } : {}),
};
let dims: ReturnType<typeof roam3dDims>;
let needs: ReturnType<typeof roam3dGpuNeeds>;
try {
  dims = roam3dDims(cfg);
  needs = roam3dGpuNeeds(dims);
} catch (err) {
  console.error(`softroam3d_bench: ${err instanceof Error ? err.message : String(err)}`);
  Deno.exit(2);
}
const customGeom = dims.size !== presetDims.size || dims.height !== presetDims.height || dims.cap !== presetDims.cap || dims.fieldTiles !== presetDims.fieldTiles;
const effectiveWarmOn: 'gpu' | 'cpu' = warmOn ?? (skipCpu || !preset.allowCpu ? 'gpu' : 'cpu');

const { adapter, device } = await requestRoam3dDevice(navigator.gpu, dims, { timestampQuery: profileMode !== null });
device.addEventListener('uncapturederror', (e) => { console.error('WebGPU:', (e as GPUUncapturedErrorEvent).error.message); Deno.exit(1); });
const info = (adapter as GPUAdapter & { info?: GPUAdapterInfo }).info;
console.log(`adapter: ${info ? `${info.vendor} ${info.architecture} ${info.description}`.trim() : 'unknown'}`);
console.log(`world: ${worldId} (${dims.size}x${dims.size}x${dims.height}, cap ${dims.cap}, fieldTiles ${dims.fieldTiles}, field ${dims.fx}x${dims.fy}x${dims.fz}); VRAM ${(needs.totalBytes / (1024 * 1024)).toFixed(2)} MiB (max binding ${(needs.maxStorageBufferBindingSize / (1024 * 1024)).toFixed(2)} MiB)`);

const gpu = await Roam3dGpu.create(device, cfg);
const founded = customGeom ? foundRoam3d(cfg) : foundRoam3dWorld(worldId);
// A geometry override founds from the generic formula, not the preset's founder list: say so, so runs compare like with like.
console.log(`founders: ${founded.census().cells} cells at step 0 (${customGeom ? 'generic formula, geometry overridden' : `${worldId} preset`})`);

let warmSnap: ReturnType<Roam3dWorld['snapshot']> | null = null;
const tWarm = performance.now();
if (effectiveWarmOn === 'cpu') {
  founded.advance(warm);
  warmSnap = founded.snapshot();
  const c0 = founded.census();
  console.log(`warm: CPU advanced ${warm} steps in ${((performance.now() - tWarm) / 1000).toFixed(2)} s: ${c0.cells} live cells, ${c0.bodies} bodies, largest ${c0.largest}`);
  gpu.upload(founded);
  await device.queue.onSubmittedWorkDone();
  // Warm pipelines briefly, then reload the exact warmed state.
  gpu.step(4);
  await device.queue.onSubmittedWorkDone();
  gpu.upload(founded);
  await device.queue.onSubmittedWorkDone();
} else {
  gpu.upload(founded);
  if (warm > 0) gpu.step(warm, Math.max(perSubmit, 16));
  await device.queue.onSubmittedWorkDone();
  const c0 = await gpu.census();
  console.log(`warm: GPU advanced ${warm} steps in ${((performance.now() - tWarm) / 1000).toFixed(2)} s: ${c0.cells} live cells, ${c0.bodies} bodies, largest ${c0.largestBody}, residual ${c0.residual}`);
  if (!skipCpu) {
    const rb = await gpu.readback();
    const w = new Roam3dWorld(cfg);
    w.restore({
      size: dims.size,
      height: dims.height,
      cap: dims.cap,
      ...(dims.fieldTiles !== 2 ? { fieldTiles: dims.fieldTiles } : {}),
      paramsKey: w.paramsKey,
      step: rb.step,
      nextCid: rb.nextCid,
      reservoir: rb.reservoir,
      cells: rb.cells,
      fields: rb.fields,
    });
    warmSnap = w.snapshot();
  }
}

const g0 = performance.now();
gpu.step(steps, perSubmit);
await device.queue.onSubmittedWorkDone();
const gSec = (performance.now() - g0) / 1000;

let cd: string | null = null;
let cSec = 0;
if (!skipCpu && warmSnap) {
  const cw = new Roam3dWorld(cfg);
  cw.restore(warmSnap);
  const k0 = performance.now();
  cw.advance(steps);
  cSec = (performance.now() - k0) / 1000;
  cd = cw.digest();
}

const gc = await gpu.census();
let total = 0;
const counts = [...gpu.dispatchCounts()].sort((a, b) => b[1] - a[1]);
for (const [, n] of counts) total += n;
let fullTotal = 0;
for (const n of gpu.dispatchCounts(true).values()) fullTotal += n;
const submits = Math.ceil(steps / perSubmit);
const pack = gpu.packDispatches();
const firstTimedHasLabel = effectiveWarmOn === 'cpu' || warm === 0;
const timedStepDispatches = firstTimedHasLabel ? fullTotal + (steps - 1) * total : steps * total;

console.log(`dispatches per step: ${total} steady-state (${fullTotal} on first step w/ labelBodies); top: ${counts.slice(0, 12).map(([p, n]) => `${p} ${n}`).join(', ')}`);
console.log(
  firstTimedHasLabel
    ? `dispatches timed: 1 first step (${fullTotal}) + ${steps - 1} steady x ${total} = ${timedStepDispatches}, plus ${pack} render pack a submit x ${submits} submits = ${submits * pack}; ${timedStepDispatches + submits * pack} in all`
    : `dispatches timed: ${steps} steps x ${total} = ${timedStepDispatches}, plus ${pack} render pack a submit x ${submits} submits = ${submits * pack}; ${timedStepDispatches + submits * pack} in all`,
);
console.log(`GPU: ${steps} steps in ${gSec.toFixed(3)} s = ${(steps / gSec).toFixed(1)} steps/s (${((gSec * 1000) / steps).toFixed(3)} ms/step, ${perSubmit} steps a submit, render pack included, no readback)`);
if (!skipCpu && cd !== null) {
  const gd = await gpu.digest();
  console.log(`CPU: ${steps} steps in ${cSec.toFixed(3)} s = ${(steps / cSec).toFixed(1)} steps/s (${((cSec * 1000) / steps).toFixed(3)} ms/step)`);
  console.log(`end: ${gc.cells} live cells, ${gc.bodies} bodies, largest ${gc.largestBody}; digests ${gd === cd ? 'equal' : 'DIFFER'} (gpu ${gd}, cpu ${cd}); GPU residual ${gc.residual}`);
  if (gd !== cd) { gpu.destroy(); Deno.exit(1); }
} else {
  console.log(`end: ${gc.cells} live cells, ${gc.bodies} bodies, largest ${gc.largestBody}, offFloor ${(gc.offFloorShare * 100).toFixed(1)}%; GPU residual ${gc.residual}`);
}

if (gc.residual !== 0) {
  console.error(`FAIL: GPU conservation residual is ${gc.residual}`);
  gpu.destroy();
  Deno.exit(1);
}

if (profileMode) {
  if (!gpu.canProfile) {
    console.log('profile: device does not expose timestamp-query feature; skipping GPU timestamp breakdown');
  } else {
    const profSteps = Math.min(steps, profileMode === 'pass' ? 8 : 32);
    const prof = await gpu.profileSteps(profSteps, profileMode);
    console.log(`profile (${prof.granularity}, ${prof.steps} steps, total ${prof.totalMs.toFixed(3)} ms = ${prof.msPerStep.toFixed(3)} ms/step):`);
    for (const e of prof.entries) {
      console.log(`  ${e.name.padEnd(20)} ${e.msPerStep.toFixed(4).padStart(8)} ms/step  (${(e.share * 100).toFixed(1).padStart(5)}%)  [x${(e.count / prof.steps).toFixed(1)}/step]`);
    }
  }
}

gpu.destroy();
