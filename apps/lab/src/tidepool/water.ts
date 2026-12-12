// One unit of distance is 256 integer steps. Two units make one water cell.
export const U = 256,
  D = 2 * U;
export const X = 13,
  Y = 7,
  Z = 6,
  N = X * Y * Z;
export const W = X * D,
  H = Y * D,
  L = Z * D;
export const DAY = 960,
  TIDE = 443;
export type Mode = "ocean" | "steady" | "clear" | "quiet" | "shifted";
export interface Point {
  x: number;
  y: number;
  z: number;
}
export const clip = (n: number, a: number, b: number) =>
  Math.min(b, Math.max(a, n));
export const cell = (p: Point) =>
  (p.x >> 9) + X * ((p.z >> 9) + Z * (p.y >> 9));
export function key(seed: number, t: number, i: number) {
  let n =
    Math.imul(seed, 0x9e3779b9) ^
    Math.imul(t, 0x27d4eb2d) ^
    Math.imul(i, 0x85ebca6b);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
// Fixed quarter wave, rounded to 1/1024. Angles are in integer degrees.
const sine = [
  0, 18, 36, 54, 71, 89, 107, 125, 143, 160, 178, 195, 213, 230, 248, 265, 282,
  299, 316, 333, 350, 367, 384, 400, 416, 433, 449, 465, 481, 496, 512, 527,
  543, 558, 573, 587, 602, 616, 630, 644, 658, 672, 685, 698, 711, 724, 737,
  749, 761, 773, 784, 796, 807, 818, 828, 839, 849, 859, 868, 878, 887, 896,
  904, 912, 920, 928, 935, 943, 949, 956, 962, 968, 974, 979, 984, 989, 994,
  998, 1002, 1005, 1008, 1011, 1014, 1016, 1018, 1020, 1022, 1023, 1023, 1024,
  1024,
];
export function sin(d: number) {
  const a = ((d % 360) + 360) % 360;
  return (a >= 180 ? -1 : 1) * sine[90 - Math.abs((a % 180) - 90)];
}
export const cos = (a: number) => sin(a + 90);
export function sky(t: number, mode: Mode) {
  const fixed = mode === "steady";
  const angle = fixed ? 45 : Math.floor(((t % DAY) * 360) / DAY);
  const season = fixed
    ? 0
    : sin(Math.floor(((t % (DAY * 7)) * 360) / (DAY * 7)));
  const sun = fixed
    ? 394
    : Math.max(0, ((sin(angle + 15) + 194) * (820 + (season >> 3))) >> 10);
  const tide = fixed ? 0 : sin(Math.floor(((t % TIDE) * 360) / TIDE));
  return { sun, tide, angle, season };
}
export function water() {
  return {
    light: new Int32Array(N),
    heat: new Int32Array(N).fill(296),
    next: new Int32Array(N),
    u: new Int32Array(N),
    v: new Int32Array(N),
    w: new Int32Array(N),
    shade: new Int32Array(N),
    drag: new Int32Array(N),
  };
}
export type Water = ReturnType<typeof water>;

// Cast down each column, then relax temperature from the previous buffer.
// A tide with opposite return flow at depth, a rotating roll and thermal lift.
// This is a driven cellular medium, not an incompressible fluid solver.
export function currents(f: Water, t: number, mode: Mode) {
  const { sun, tide, angle, season } = sky(t, mode);
  const { u, v, w, light, heat, next, shade, drag } = f;
  const dx = cos(angle),
    dz = sin(angle);
  const clear = mode === "clear";
  for (let z = 0; z < Z; z++)
    for (let x = 0; x < X; x++) {
      const east = 2 * x - X + 1,
        north = 2 * z - Z + 1;
      let ray =
        (sun * (868 + ((east * dx * 20 + north * dz * 30) >> 10))) >> 10;
      for (let y = Y - 1; y >= 0; y--) {
        const i = x + X * (z + Z * y),
          j = X * Z;
        const a = i - +(x > 0),
          b = i + +(x < X - 1),
          c = i - X * +(z > 0),
          d = i + X * +(z < Z - 1);
        const lo = y ? i - j : i,
          hi = y < Y - 1 ? i + j : i;
        light[i] = ray;
        ray = (ray * (clear ? 944 : Math.max(160, 944 - shade[i]))) >> 10;
        const target = 112 + 16 * y + ((ray * 3) >> 2) + (season >> 5);
        const diffusion =
          heat[a] +
          heat[b] +
          heat[c] +
          heat[d] +
          heat[lo] +
          heat[hi] -
          6 * heat[i];
        const excess = target - heat[i] + diffusion;
        next[i] = clip(
          heat[i] + Math.trunc((excess + Math.sign(excess) * 32) / 64),
          0,
          1400,
        );
        const upstream = tide * (y - 3) >= 0 ? a : b;
        const pass = clear
          ? 256
          : Math.max(36, 256 - drag[i] - (drag[upstream] >> 1));
        const spin = (dx >> 7) + 7;
        const flow = (tide * (y - 3) * 8) >> 10;
        u[i] = ((flow - Math.trunc((north * spin) / 4)) * pass) >> 8;
        w[i] = ((Math.trunc((east * spin) / 6) + (dz >> 7)) * pass) >> 8;
        // Fold wall-normal streamlines back into the tank at the glass.
        if (x === 0 || x === X - 1)
          u[i] = (x === 0 ? 1 : -1) * (2 + (Math.abs(u[i]) >> 2));
        if (z === 0 || z === Z - 1)
          w[i] = (z === 0 ? 1 : -1) * (2 + (Math.abs(w[i]) >> 2));
        const rise = (heat[i] - 200 - 16 * y) >> 5;
        // A rotating convection cell has an updraft opposite its downflow.
        const roll = (north * dx + east * dz) >> 9;
        v[i] =
          ((rise + roll - ((east * tide) >> 9) + ((heat[lo] - heat[hi]) >> 5)) *
            pass) >>
          8;
      }
    }
  f.heat = next;
  f.next = heat;
}

export function settle(p: Point, f: Water, r: number) {
  const i = cell(p);
  p.x = clip(p.x + f.u[i] + (r & 15) - ((r >>> 16) & 15), 0, W - 1);
  p.z = clip(p.z + f.w[i] + ((r >> 4) & 15) - ((r >>> 20) & 15), 0, L - 1);
  // Snow sinks and is resuspended by bottom currents.
  const kick = p.y < D ? (Math.abs(f.u[i]) + Math.abs(f.w[i])) >> 1 : 0;
  p.y = clip(
    p.y + f.v[i] + ((r >> 8) & 15) - ((r >>> 24) & 15) - 2 + kick,
    0,
    H - 1,
  );
}
