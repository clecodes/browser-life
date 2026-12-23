// Pictures of the 3D fern look, drawn by the page's own renderer. Needs WebGPU and ffmpeg.
//
//   deno run -A --no-lock experiments/softroam/fern3d-view.ts --out runs/fern3d/x.png --at 2000,4000,6000 [--film out.mp4 --turn 1] [fern3d.ts options]
//
// One row of stills at the steps asked for: the rich side (left picture) and the thin side (right picture), each looking at
// the middle of its half. --plan takes a name or a body's 64 hex digits from bodies.jsonl. --film draws a frame every --frame steps (default 20) of the whole tank, the camera turning slowly.
import { packRenderCells, R3_RENDER_STRIDE } from "@bl/softroam3d-ref";
import { Roam3dCamera } from "../../apps/lab/src/softroam3d/camera.ts";
import { Fern3dWorld, type Fern3dPlanId } from "../../apps/lab/src/softroam3d/fern3d.ts";
import { createRoam3dRenderer } from "../../apps/lab/src/softroam3d/render.ts";
import { createRoam3dBufferSource } from "../../apps/lab/src/softroam3d/source.ts";

// deno-lint-ignore no-explicit-any
declare const Deno: any;
const o: Record<string, string> = { seed: "1", plan: "frond", rich: "12", thin: "6", every: "10", mutate: "0", at: "3000", frame: "20", dist: "0.42" };
for (let i = 0; i < Deno.args.length; i += 2) o[Deno.args[i].slice(2)] = Deno.args[i + 1];
const s = { seed: +o.seed, plan: /^[0-9a-f]{64}$/.test(o.plan) ? o.plan.match(/.{4}/g)!.map((e) => parseInt(e, 16)) : (o.plan as Fern3dPlanId), rich: +o.rich, thin: +o.thin, every: +o.every, mutate: o.mutate === "1", ...(o.life ? { life: +o.life } : {}), ...(o.matter ? { matter: +o.matter } : {}) };
const w = new Fern3dWorld(s);
const film = !!o.film, W = film ? 960 : 640, H = film ? 540 : 480;
const device = await (await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }))!.requestDevice();
const source = createRoam3dBufferSource(device, w.dims), renderer = createRoam3dRenderer(device, null, "rgba8unorm", source);
const tex = device.createTexture({ size: [W, H], format: "rgba8unorm", usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
const row = Math.ceil((W * 4) / 256) * 256, buf = device.createBuffer({ size: row * H, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const cells = new Int32Array(w.dims.cap * R3_RENDER_STRIDE);
function upload(): void {
  packRenderCells(w.cells, w.dims.cap, cells);
  source.uploadCells(cells); source.uploadFloor(w.fields.floorFood); source.uploadWater(w.fields.waterFood);
}
async function draw(cam: Roam3dCamera): Promise<Uint8Array> {
  renderer.render(cam, { target: tex, still: true, haze: 0.15, skin: 0.5, time: 0 });
  const enc = device.createCommandEncoder();
  enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: row }, [W, H]);
  device.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const all = new Uint8Array(buf.getMappedRange()), out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) out.set(all.subarray(y * row, y * row + W * 4), y * W * 4);
  buf.unmap();
  return out;
}
async function ffmpeg(args: string[], frames: AsyncIterable<Uint8Array> | Iterable<Uint8Array>): Promise<void> {
  const p = new Deno.Command("ffmpeg", { args: ["-y", "-loglevel", "error", ...args], stdin: "piped" }).spawn(), k = p.stdin.getWriter();
  for await (const f of frames) await k.write(f);
  await k.close();
  if (!(await p.status).success) throw new Error("ffmpeg failed");
}
const at = o.at.split(",").map(Number);
if (film) {
  const end = at[at.length - 1], cam = new Roam3dCamera("oblique", w.dims), yaw = cam.yaw;
  cam.dist = +o.dist;
  await ffmpeg(["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", "30", "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "21", o.film], (async function* () {
    while (w.step < end) { w.advance(+o.frame); upload(); cam.yaw = yaw + (+(o.turn ?? "1") * Math.PI * 2 * w.step) / end; yield await draw(cam); }
  })());
} else {
  const sheet = new Uint8Array(W * 2 * H * at.length * 4);
  for (const [k, t] of at.entries()) {
    w.advance(t - w.step); upload();
    for (const side of [0, 1]) {
      const cam = new Roam3dCamera("oblique", w.dims);
      cam.dist = +o.dist; cam.targetFrac = [side ? 0.75 : 0.25, 0.5, 0.5];
      const px = await draw(cam);
      for (let y = 0; y < H; y++) sheet.set(px.subarray(y * W * 4, (y + 1) * W * 4), ((k * H + y) * W * 2 + side * W) * 4);
    }
  }
  await ffmpeg(["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W * 2}x${H * at.length}`, "-i", "-", "-frames:v", "1", o.out], [sheet]);
}
if (w.residual() !== 0) throw new Error("residual");
Deno.exit(0);
