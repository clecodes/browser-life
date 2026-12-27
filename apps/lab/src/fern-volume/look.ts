/**
 * Turns the living matter of a volume into the lab's 3D picture textures. Density is how solid it looks; colour runs from bark
 * (mostly polymer) to fresh green; crevices are darkened by how much tissue lies within a few cells, so ribs and gaps read.
 */
import { CH } from "@bl/schema";
import type { Packed } from "../volume3d/pack.ts";

/** B + P stored as full density, and the density at which tissue has its surface (about 45 B + P): the texture holds the smooth field, the shader finds the edge. */
export const FULL = 576, SURFACE = 0.28;
const BARK = [58, 40, 14], LEAF = [92, 168, 26], NEAR = 4;

/** Running mean over 2 NEAR + 1 texels along one axis; texels outside the box count as empty. */
function blur(a: Float32Array, b: Float32Array, len: number, stride: number, starts: (f: (s: number) => void) => void): void {
  const k = 1 / (2 * NEAR + 1);
  starts((s) => {
    let sum = 0;
    for (let j = 0; j < Math.min(NEAR, len); j++) sum += a[s + j * stride]!;
    for (let j = 0; j < len; j++) {
      if (j + NEAR < len) sum += a[s + (j + NEAR) * stride]!;
      if (j - NEAR - 1 >= 0) sum -= a[s + (j - NEAR - 1) * stride]!;
      b[s + j * stride] = sum * k;
    }
  });
}

/** `upright` stands a rising-food box on its end: the picture is as high as the box is tall (y, 0 at the top) and as deep as its z. */
export function packFern(cells: Uint32Array, out: Packed, upright = false): Packed {
  const { W, H, D } = out.dims, n = W * H * D;
  let a = new Float32Array(n), b = new Float32Array(n), live = 0;
  for (let y = 0; y < H; y++) for (let v = 0; v < D; v++) for (let x = 0; x < W; x++) {
    const i = (upright ? y * D + (D - 1 - v) : (D - 1 - v) * H + y) * W + x, t = x + W * (v + D * y), o = 4 * t;
    const mass = cells[CH.B * n + i]!, p = cells[CH.P * n + i]!, m = mass + p;
    const d = Math.sqrt(Math.min(1, m / FULL));
    a[t] = d > SURFACE ? 1 : 0;
    const f = m > 0 ? Math.min(1, (1.6 * mass) / m) : 1;
    for (let c = 0; c < 3; c++) out.vox[o + c] = BARK[c]! + (LEAF[c]! - BARK[c]!) * f;
    out.vox[o + 3] = Math.round(255 * d);
    out.aux[o] = 0; out.aux[o + 2] = 0; out.aux[o + 3] = d > 0 ? 255 : 0;
    if (out.vox[o + 3]! > 0) out.live[live++] = t;
  }
  out.liveCount = live;
  blur(a, b, W, 1, (f) => { for (let s = 0; s < n; s += W) f(s); });
  [a, b] = [b, a];
  blur(a, b, D, W, (f) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f(y * W * D + x); });
  [a, b] = [b, a];
  blur(a, b, H, W * D, (f) => { for (let s = 0; s < W * D; s++) f(s); });
  for (let t = 0; t < n; t++) {
    const open = Math.min(1, Math.max(0.08, 1.3 - 2.3 * b[t]!));
    out.aux[4 * t + 1] = Math.round(255 * open);
    for (let c = 0; c < 3; c++) out.vox[4 * t + c] = out.vox[4 * t + c]! * (0.3 + 0.7 * open);
  }
  return out;
}

/** Gives the lab's ray march a crisp surface at SURFACE instead of a cloud. Any other shader passes through untouched. */
export function crispShader(label: string, code: string): string {
  if (label !== "volume3d-raymarch") return code;
  const from = "    let dens = v.a;\n";
  if (code.split(from).length !== 2) throw new Error("fern-volume: the ray march shader has changed");
  return code.replace(from, `    let dens = smoothstep(${SURFACE - 0.03}, ${SURFACE + 0.05}, v.a);\n`);
}

/** Applies crispShader to every shader the device is given from now on. */
export function crisp(device: GPUDevice): GPUDevice {
  const make = device.createShaderModule;
  device.createShaderModule = (d) => make.call(device, { ...d, code: crispShader(d.label ?? "", d.code) });
  return device;
}
