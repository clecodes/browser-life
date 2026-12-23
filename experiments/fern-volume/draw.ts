// A small software picture of a volume: the lit surface where living matter passes a threshold, seen from above at an angle, beside a cut through the middle.
export interface Pic { w: number; h: number; rgb: Uint8Array }

export function drawVolume(m: Float32Array, W: number, H: number, D: number, yaw = 0.6, pitch = 0.6, level = 64, px = 480, tall = false): Pic {
  // Square root, then one light blur, so the surface is smooth rather than stepped.
  const f = new Float32Array(m.length), cap = Math.sqrt(level) * 3;
  const at = (a: Float32Array, x: number, y: number, z: number) => x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D ? 0 : a[(z * H + y) * W + x]!;
  const q = m.map((v) => Math.min(cap, Math.sqrt(v)));
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    f[(z * H + y) * W + x] = 0.4 * at(q, x, y, z) + 0.1 * (at(q, x - 1, y, z) + at(q, x + 1, y, z) + at(q, x, y - 1, z) + at(q, x, y + 1, z) + at(q, x, y, z - 1) + at(q, x, y, z + 1));
  const s = (x: number, y: number, z: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), a = x - x0, b = y - y0, c = z - z0;
    const l = (zz: number) => (at(f, x0, y0, zz) * (1 - a) + at(f, x0 + 1, y0, zz) * a) * (1 - b) + (at(f, x0, y0 + 1, zz) * (1 - a) + at(f, x0 + 1, y0 + 1, zz) * a) * b;
    return l(z0) * (1 - c) + l(z0 + 1) * c;
  };
  const iso = Math.sqrt(level) * 0.8, rgb = new Uint8Array(px * 2 * px * 3);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const dir = [cy * cp, sy * cp, sp], right = [-sy, cy, 0], down = [-cy * sp, -sy * sp, cp];
  const span = tall ? 1.15 * Math.max(D, W) : 1.25 * Math.max(W, H), far = 0.9 * Math.hypot(W, H, D);
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const u = (i / px - 0.5) * span, v = (j / px - 0.5) * span;
    let col = [0.05, 0.07, 0.09];
    const p = [0, 1, 2].map((k) => [W, H, D][k]! / 2 + right[k]! * u + down[k]! * v - dir[k]! * far);
    for (let t = 0; t < 2 * far; t += 0.7) {
      const x = p[0]! + dir[0]! * t, y = p[1]! + dir[1]! * t, z = p[2]! + dir[2]! * t;
      if (x < -1 || y < -1 || z < -1 || x > W || y > H || z > D || s(x, y, z) < iso) continue;
      const g = [s(x - 1, y, z) - s(x + 1, y, z), s(x, y - 1, z) - s(x, y + 1, z), s(x, y, z - 1) - s(x, y, z + 1)], L = Math.hypot(...g) || 1;
      const lit = Math.max(0, (g[0]! * -0.3 + g[1]! * 0.35 + g[2]! * -0.88) / L), depth = Math.max(0.25, 1 - 0.55 * (t - far * 0.45) / far);
      const k = (0.22 + 0.78 * lit) * depth, deep = z / D;
      col = [k * (0.75 - 0.35 * deep), k * (0.92 - 0.15 * deep), k * (0.35 + 0.35 * deep)];
      break;
    }
    const o = (j * px * 2 + i) * 3;
    for (let k = 0; k < 3; k++) rgb[o + k] = 255 * Math.min(1, Math.sqrt(col[k]!));
    // The cut: level through the middle, or for a standing form (tall) upright through the middle, keeping its proportions.
    const cx = tall ? Math.floor((i / px - 0.5) * D + W / 2) : Math.floor(i / px * W);
    const at0 = tall ? (Math.floor(j / px * D) * H + (H >> 1)) * W + cx : ((D >> 1) * H + Math.floor(j / px * H)) * W + cx;
    const a = cx < 0 || cx >= W ? 0 : Math.min(1, m[at0]! / 1024) ** 0.5, r = (j * px * 2 + px + i) * 3;
    rgb[r] = 20 + 200 * a; rgb[r + 1] = 24 + 220 * a; rgb[r + 2] = 30 + 60 * a;
  }
  return { w: px * 2, h: px, rgb };
}

/** Stands a rising-food box up: its y side (y = 0 at the top) becomes the picture height. Draw it as W by D by H. */
export function stand(m: Float32Array, W: number, H: number, D: number): Float32Array {
  const out = new Float32Array(m.length);
  for (let z = 0; z < D; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[(y * D + z) * W + x] = m[(z * H + y) * W + x]!;
  return out;
}

export async function writePng(path: string, p: Pic): Promise<void> {
  const c = new Deno.Command("/opt/homebrew/bin/ffmpeg", { args: ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${p.w}x${p.h}`, "-i", "-", path], stdin: "piped" }).spawn();
  const w = c.stdin.getWriter();
  await w.write(p.rgb);
  await w.close();
  if (!(await c.status).success) throw new Error(`ffmpeg could not write ${path}`);
}
