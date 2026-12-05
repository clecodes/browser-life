// Headless WebGPU checks of the Soft Roam 3D glow look (apps/lab/src/softroam3d/render.ts, look: 'glow'):
// 1. touching bodies keep separate outlines unless they share an identity channel (1 in 8), and one body's cells fuse;
// 2. drawn positions ease toward the kernel's: a frame right after a move sits near the old place, a later one at the new;
// 3. the glow look's frame time on a populated aquarium.
//
//   deno run -A --no-lock tests/deno/softroam3d_glow.ts

import { defaultRoam3dConfig, foundRoam3d, packRenderCells, R3_NONE, R3_RENDER_STRIDE, roam3dDims } from "../../packages/softroam3d-ref/src/index.ts";
import { projectWorldPoint, Roam3dCamera } from "../../apps/lab/src/softroam3d/camera.ts";
import { createRoam3dRenderer, glowChannel, type Roam3dRenderOpts } from "../../apps/lab/src/softroam3d/render.ts";
import { createRoam3dBufferSource } from "../../apps/lab/src/softroam3d/source.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`softroam3d_glow: ${msg}`);
}

const adapter = await navigator.gpu?.requestAdapter();
assert(adapter, "no WebGPU adapter available");
const device = await adapter.requestDevice();
device.pushErrorScope("validation");

const W = 256, H = 256;
const format: GPUTextureFormat = "rgba8unorm";
const dims = roam3dDims({ size: 32, height: 16, cap: 256 });
const source = createRoam3dBufferSource(device, dims);
source.uploadFloor(new Uint32Array(dims.floorCount));
source.uploadWater(new Uint32Array(dims.coarseCount));
const renderer = createRoam3dRenderer(device, null, format, source);
const errs = await renderer.checkShaders();
assert(errs.length === 0, `WGSL errors:\n  ${errs.join("\n  ")}`);

const outTex = device.createTexture({ size: [W, H], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
const readBuf = device.createBuffer({ size: W * 4 * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const cam = new Roam3dCamera("top", dims);
cam.zoom(0.1); // close in: one cell diameter is tens of pixels
const vp = cam.matrices(W / H).viewProj;
const toPx = (ux: number, uy: number, uz: number): [number, number] => {
  const p = projectWorldPoint(vp, ux / dims.spanXZ, uy / dims.spanXZ, uz / dims.spanXZ);
  return [Math.round(((p[0] + 1) / 2) * W), Math.round(((1 - p[1]) / 2) * H)];
};

async function draw(cells: [number, number, number, number, number][], opts: Roam3dRenderOpts = {}): Promise<Uint8Array> {
  const buf = new Int32Array(dims.cap * R3_RENDER_STRIDE);
  cells.forEach(([x, y, z, root, cid], i) => {
    const o = i * R3_RENDER_STRIDE;
    buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = 1; buf[o + 4] = 150; buf[o + 5] = R3_NONE; buf[o + 6] = root; buf[o + 7] = cid;
  });
  source.uploadCells(buf);
  renderer.render(cam, { target: outTex, haze: 0, glass: false, look: "glow", ...opts });
  const enc = device.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: outTex }, { buffer: readBuf, bytesPerRow: W * 4 }, [W, H]);
  device.queue.submit([enc.finish()]);
  await readBuf.mapAsync(GPUMapMode.READ);
  const px = new Uint8Array(readBuf.getMappedRange()).slice();
  readBuf.unmap();
  return px;
}
const luma = (px: Uint8Array, x: number, y: number) => {
  const i = (y * W + x) * 4;
  return 0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!;
};

// ---- 1. Separation: two cells one diameter apart, at mid height.
const cx = dims.spanXZ >> 1, cy = dims.spanY >> 1, cz = dims.spanXZ >> 1;
const [ax, ay] = toPx(cx - 512, cy, cz);
const [bx, by] = toPx(cx + 512, cy, cz);
const [mx, my] = toPx(cx, cy, cz);
assert(bx - ax >= 20, `camera too far: one diameter is ${bx - ax} px`);
const bg = await draw([], { still: true });
// On the line between the two centres, over its middle third: membrane lines with a gap between them (two bodies) make
// a wide spread from brightest to darkest; one body's fused interior is smooth there. Returns [spread, mean].
const midSpread = async (rootA: number, rootB: number): Promise<[number, number]> => {
  const px = await draw([[cx - 512, cy, cz, rootA, 1], [cx + 512, cy, cz, rootB, 2]], { still: true });
  let hi = 0, lo = 255, sum = 0, n = 0;
  for (let x = mx - Math.floor((bx - ax) / 6); x <= mx + Math.floor((bx - ax) / 6); x++) {
    const l = luma(px, x, my); hi = Math.max(hi, l); lo = Math.min(lo, l); sum += l; n++;
  }
  return [hi - lo, sum / n];
};
const [fusedSpread, fusedMean] = await midSpread(0, 0);
const bgMid = luma(bg, mx, my);
assert(fusedMean > bgMid + 25 && fusedSpread < 20, `one body's two cells should fuse into a smooth lit interior (mean ${fusedMean.toFixed(1)}, spread ${fusedSpread.toFixed(1)}, background ${bgMid.toFixed(1)})`);
let apart = 0, sameChan = 0, sameChanFused = 0, pairs = 0;
for (let r = 1; r <= 96; r++) {
  const [spread] = await midSpread(0, r);
  const same = glowChannel(0) === glowChannel(r);
  pairs++;
  if (same) { sameChan++; if (spread < 20) sameChanFused++; }
  else if (spread > 40) apart++;
}
assert(apart === pairs - sameChan, `bodies in different channels must keep separate outlines: ${apart} of ${pairs - sameChan}`);
assert(sameChanFused === sameChan, `bodies sharing a channel are expected to fuse: ${sameChanFused} of ${sameChan}`);
console.log(`Separation: one body fuses (spread ${fusedSpread.toFixed(0)} between cells); ${apart}/${pairs - sameChan} different-channel pairs drew membranes between them; ${sameChanFused}/${sameChan} same-channel pairs fused (1 in 8 expected).`);

// ---- 2. Easing: snap at A, move one diameter in x, look right away, then later.
const centroidX = (px: Uint8Array): number => {
  let s = 0, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (luma(px, x, y) > luma(bg, x, y) + 40) { s += x; n++; }
  return n ? s / n : NaN;
};
const at = (x: number): [number, number, number, number, number][] => [[x, cy, cz, 5, 7]];
// Frames are given a fixed 1/60 s, so the check does not hang on how long a readback takes.
const c0 = centroidX(await draw(at(cx - 1024), { still: true }));
const c1 = centroidX(await draw(at(cx + 1024), { frameDt: 1 / 60 })); // one frame later: barely moved
for (let f = 0; f < 46; f++) await draw(at(cx + 1024), { frameDt: 1 / 60 });
const c2 = centroidX(await draw(at(cx + 1024), { frameDt: 1 / 60 })); // 48 frames: 0.8 s
const cEnd = centroidX(await draw(at(cx + 1024), { still: true }));
const span = cEnd - c0;
assert(span > 20, `the move should cross tens of pixels (${span.toFixed(1)})`);
assert((c1 - c0) / span < 0.5, `right after a move the drawn cell should still be near the old place (${((c1 - c0) / span).toFixed(2)} of the way)`);
assert(Math.abs(c2 - cEnd) < 1.5, `after 0.8 s of frames the drawn cell should have arrived (${(c2 - cEnd).toFixed(2)} px off)`);
console.log(`Easing: ${((c1 - c0) / span * 100).toFixed(0)}% of the way right after a two-diameter move, ${(Math.abs(c2 - cEnd)).toFixed(2)} px off after 0.8 s.`);

// A reused slot (another cid) and an explicit snap() jump at once instead of gliding.
await draw(at(cx - 1024), { still: true });
const reused: [number, number, number, number, number][] = [[cx + 1024, cy, cz, 5, 8]];
const cReused = centroidX(await draw(reused, { frameDt: 1 / 60 }));
assert(Math.abs(cReused - cEnd) < 1.5, `a slot reused by another cell should jump, not glide (${(cReused - cEnd).toFixed(2)} px off)`);
await draw(at(cx - 1024), { still: true });
renderer.snap!();
const cSnap = centroidX(await draw(at(cx + 1024), { frameDt: 1 / 60 }));
assert(Math.abs(cSnap - cEnd) < 1.5, `after snap() the drawn cell should jump (${(cSnap - cEnd).toFixed(2)} px off)`);
console.log('Snap: a reused slot and snap() both jump in one frame.');

// ---- 3. Frame time of the glow look on a populated default aquarium.
const steps = Number(Deno.env.get("GLOW_BENCH_STEPS") ?? 1500);
const world = foundRoam3d(defaultRoam3dConfig());
world.advance(steps);
const big = createRoam3dBufferSource(device, world.dims);
const packed = new Int32Array(world.dims.cap * R3_RENDER_STRIDE);
packRenderCells(world.cells, world.dims.cap, packed);
big.uploadCells(packed);
big.uploadFloor(world.fields.floorFood);
big.uploadWater(world.fields.waterFood);
renderer.setSource(big);
const BW = 1280, BH = 900;
const bench = device.createTexture({ size: [BW, BH], format, usage: GPUTextureUsage.RENDER_ATTACHMENT });
const bcam = new Roam3dCamera("oblique", world.dims);
for (const look of ["spheres", "glow"] as const) {
  renderer.render(bcam, { target: bench, look });
  await device.queue.onSubmittedWorkDone();
  const t0 = performance.now();
  for (let f = 0; f < 60; f++) { bcam.orbit(0.01, 0); renderer.render(bcam, { target: bench, look }); }
  await device.queue.onSubmittedWorkDone();
  const ms = (performance.now() - t0) / 60;
  console.log(`Frame time ${BW}x${BH}, ${world.census().cells} cells (step ${steps}), ${look}: ${ms.toFixed(2)} ms`);
}

const v = await device.popErrorScope();
assert(v === null, `WebGPU validation error: ${v?.message}`);
console.log("PASS softroam3d_glow");
