// Headless WebGPU verification for the Soft Roam 3D renderer (apps/lab/src/softroam3d/render.ts).
// Compiles all WGSL modules, verifies zero compilation errors via getCompilationInfo(), creates all
// pipelines, renders the real Phase A integer physics kernel (`foundRoam3d(defaultRoam3dConfig())`
// stepped 200 steps) into an offscreen RGBA8 texture (both full and peeled/sliced), verifies
// `renderer.setSource()` source switching, asserts frames are non-blank, and measures render FPS.
//
//   deno run -A --no-lock tests/deno/softroam3d_render.ts

import {
  defaultRoam3dConfig,
  foundRoam3d,
  packRenderCells,
  R3_RENDER_STRIDE,
} from "../../packages/softroam3d-ref/src/index.ts";
import { Roam3dGpu } from "../../packages/softroam3d-gpu/src/index.ts";
import { Roam3dCamera } from "../../apps/lab/src/softroam3d/camera.ts";
import { createDemoProvider } from "../../apps/lab/src/softroam3d/demo.ts";
import { createRoam3dRenderer } from "../../apps/lab/src/softroam3d/render.ts";
import { createRoam3dBufferSource } from "../../apps/lab/src/softroam3d/source.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`softroam3d_render: ${msg}`);
}

const adapter = await navigator.gpu?.requestAdapter();
assert(adapter, "no WebGPU adapter available");
const device = await adapter.requestDevice();

device.pushErrorScope("validation");

const world = foundRoam3d(defaultRoam3dConfig());
for (let i = 0; i < 200; i++) world.stepOnce();
const census = world.census();
assert(census.residual === 0, `expected residual 0, got ${census.residual}`);
assert(census.cells > 160, `expected real world growth, got ${census.cells} cells`);

const packedCells = new Int32Array(world.dims.cap * R3_RENDER_STRIDE);
packRenderCells(world.cells, world.dims.cap, packedCells);

const source = createRoam3dBufferSource(device, world.dims);
source.uploadCells(packedCells);
source.uploadFloor(world.fields.floorFood);
source.uploadWater(world.fields.waterFood);

const format: GPUTextureFormat = "rgba8unorm";
const renderer = createRoam3dRenderer(device, null, format, source);

const shaderErrors = await renderer.checkShaders();
assert(shaderErrors.length === 0, `WGSL compilation errors:\n  ${shaderErrors.join("\n  ")}`);
console.log("WGSL modules compiled with 0 errors.");

const W = 256;
const H = 256;
const outTex = device.createTexture({
  label: "softroam3d-test-target",
  size: [W, H],
  format,
  usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
});

const bytesPerRow = W * 4; // 1024, multiple of 256
const readBuf = device.createBuffer({
  label: "softroam3d-test-readback",
  size: bytesPerRow * H,
  usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
});

async function renderAndRead(dims = world.dims, opts: { peel?: number; slice?: number } = {}): Promise<Uint8Array> {
  const cam = new Roam3dCamera("oblique", dims);
  renderer.render(cam, { target: outTex, still: true, ...opts });
  const enc = device.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: outTex }, { buffer: readBuf, bytesPerRow }, [W, H]);
  device.queue.submit([enc.finish()]);
  await readBuf.mapAsync(GPUMapMode.READ);
  const copy = new Uint8Array(readBuf.getMappedRange()).slice();
  readBuf.unmap();
  return copy;
}

const fullPixels = await renderAndRead();
let nonZeroAlpha = 0;
let brightPixels = 0;
let minLuma = 255;
let maxLuma = 0;
const uniqueColors = new Set<number>();

for (let i = 0; i < fullPixels.length; i += 4) {
  const r = fullPixels[i]!;
  const g = fullPixels[i + 1]!;
  const b = fullPixels[i + 2]!;
  const a = fullPixels[i + 3]!;
  if (a > 0) nonZeroAlpha++;
  const luma = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  if (luma < minLuma) minLuma = luma;
  if (luma > maxLuma) maxLuma = luma;
  if (luma >= 90) brightPixels++;
  uniqueColors.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
}

assert(nonZeroAlpha === W * H, `expected opaque output, got ${nonZeroAlpha}/${W * H}`);
assert(maxLuma - minLuma >= 60, `frame looks flat/blank (luma range ${minLuma}..${maxLuma})`);
assert(brightPixels >= 50, `expected visible lit cells/floor/edges, got only ${brightPixels} bright pixels`);
assert(uniqueColors.size >= 40, `expected varied scene colours, got only ${uniqueColors.size} quantized colours`);
console.log(
  `Full real-kernel frame ${W}x${H} (step ${census.step}, ${census.cells} cells, ${census.bodies} bodies): luma ${minLuma}..${maxLuma}, brightPx=${brightPixels}, quantizedColors=${uniqueColors.size}`,
);

const slicedPixels = await renderAndRead(world.dims, { peel: 0.45, slice: 0.65 });
let diffPixels = 0;
for (let i = 0; i < fullPixels.length; i += 4) {
  if (
    Math.abs(fullPixels[i]! - slicedPixels[i]!) +
    Math.abs(fullPixels[i + 1]! - slicedPixels[i + 1]!) +
    Math.abs(fullPixels[i + 2]! - slicedPixels[i + 2]!) > 12
  ) {
    diffPixels++;
  }
}
assert(diffPixels >= 200, `peel/slice had negligible visual effect (${diffPixels} differing pixels)`);
console.log(`Peel/slice frame differs in ${diffPixels} pixels.`);

// Verify live source switching (`setSource`) from real kernel source to demo source and back.
const demo = createDemoProvider();
demo.start(1);
demo.step(10);
const demoPacked = demo.pack();
const demoSource = createRoam3dBufferSource(device, demo.dims);
demoSource.uploadCells(demoPacked.cells);
demoSource.uploadFloor(demoPacked.floorFood);
demoSource.uploadWater(demoPacked.waterFood);

renderer.setSource(demoSource);
const demoPixels = await renderAndRead(demo.dims);
let sourceDiff = 0;
for (let i = 0; i < fullPixels.length; i += 4) {
  if (
    Math.abs(fullPixels[i]! - demoPixels[i]!) +
    Math.abs(fullPixels[i + 1]! - demoPixels[i + 1]!) +
    Math.abs(fullPixels[i + 2]! - demoPixels[i + 2]!) > 12
  ) {
    sourceDiff++;
  }
}
assert(sourceDiff >= 200, `setSource() did not change rendered frame (${sourceDiff} differing pixels)`);
renderer.setSource(source);
console.log(`setSource() switch verified (${sourceDiff} differing pixels).`);

// Render one frame straight from `Roam3dGpu.renderSource()` after stepping 50 steps and assert it
// matches the frame rendered from CPU-uploaded buffers at the exact same step pixel for pixel.
const parityCfg = defaultRoam3dConfig();
const cpu50 = foundRoam3d(parityCfg);
const gpu50 = await Roam3dGpu.create(device, parityCfg);
gpu50.upload(cpu50);
gpu50.step(50);
cpu50.advance(50);

const gpuDigest50 = await gpu50.digest();
const cpuDigest50 = cpu50.digest();
assert(gpuDigest50 === cpuDigest50, `GPU/CPU state digest mismatch at step 50: gpu=${gpuDigest50}, cpu=${cpuDigest50}`);

renderer.setSource(gpu50.renderSource());
const gpu50Pixels = await renderAndRead(gpu50.dims);

const cpu50Packed = new Int32Array(cpu50.dims.cap * R3_RENDER_STRIDE);
packRenderCells(cpu50.cells, cpu50.dims.cap, cpu50Packed);
const cpu50Source = createRoam3dBufferSource(device, cpu50.dims);
cpu50Source.uploadCells(cpu50Packed);
cpu50Source.uploadFloor(cpu50.fields.floorFood);
cpu50Source.uploadWater(cpu50.fields.waterFood);

renderer.setSource(cpu50Source);
const cpu50Pixels = await renderAndRead(cpu50.dims);

let parityDiffPixels = 0;
let parityMaxChannelDiff = 0;
for (let i = 0; i < gpu50Pixels.length; i += 4) {
  const dr = Math.abs(gpu50Pixels[i]! - cpu50Pixels[i]!);
  const dg = Math.abs(gpu50Pixels[i + 1]! - cpu50Pixels[i + 1]!);
  const db = Math.abs(gpu50Pixels[i + 2]! - cpu50Pixels[i + 2]!);
  const da = Math.abs(gpu50Pixels[i + 3]! - cpu50Pixels[i + 3]!);
  const m = Math.max(dr, dg, db, da);
  if (m > 0) parityDiffPixels++;
  if (m > parityMaxChannelDiff) parityMaxChannelDiff = m;
}
assert(
  parityDiffPixels === 0,
  `GPU renderSource() vs CPU-uploaded frame differed at step 50 (${parityDiffPixels} pixels, max channel diff ${parityMaxChannelDiff})`,
);
console.log(
  `GPU renderSource() vs CPU-uploaded parity at step 50: exact pixel-for-pixel match (${W}x${H}, digest ${gpuDigest50}).`,
);
renderer.setSource(source);
cpu50Source.destroy();
gpu50.destroy();

// 60-frame render benchmark at 768x576 (typical lab canvas resolution) on the real kernel buffers.
const BW = 768;
const BH = 576;
const benchTex = device.createTexture({
  label: "softroam3d-bench-target",
  size: [BW, BH],
  format,
  usage: GPUTextureUsage.RENDER_ATTACHMENT,
});
const benchCam = new Roam3dCamera("oblique", world.dims);
renderer.render(benchCam, { target: benchTex });
await device.queue.onSubmittedWorkDone();

const N = 60;
const t0 = performance.now();
for (let f = 0; f < N; f++) {
  benchCam.orbit(0.02, 0);
  renderer.render(benchCam, { target: benchTex });
}
await device.queue.onSubmittedWorkDone();
const elapsedMs = performance.now() - t0;
const msPerFrame = elapsedMs / N;
const fps = 1000 / msPerFrame;
console.log(
  `Benchmark ${BW}x${BH} (real kernel: ${census.cells} live cells, cap ${world.dims.cap}): ${msPerFrame.toFixed(2)} ms/frame (${fps.toFixed(1)} FPS)`,
);

const validationErr = await device.popErrorScope();
assert(validationErr === null, `WebGPU validation error: ${validationErr?.message}`);

benchTex.destroy();
outTex.destroy();
readBuf.destroy();
renderer.destroy();
demoSource.destroy();
source.destroy();
device.destroy();
console.log("PASS softroam3d_render");
