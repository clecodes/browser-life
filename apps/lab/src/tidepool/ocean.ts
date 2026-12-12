import { D, H, L, U, W, X, Y, Z, key, sky, type Point } from "./water.ts";
import type { Tank } from "./matter.ts";

export interface Camera {
  yaw: number;
  pitch: number;
  zoom: number;
}
export const home = (): Camera => ({ yaw: -0.12, pitch: 0.34, zoom: 0.93 });
export const middle = { x: W / 2, y: H / 2, z: L / 2 };
export type Pixel = { x: number; y: number; d: number; scale: number };
export function lens(w: number, h: number, cam: Camera, target: Point) {
  const cy = Math.cos(cam.yaw),
    sy = Math.sin(cam.yaw),
    cp = Math.cos(cam.pitch),
    sp = Math.sin(cam.pitch);
  const mag = cam.zoom * Math.min(w / 30, h / 19);
  return (p: Point): Pixel => {
    const x = (p.x - target.x) / U,
      y = (p.y - target.y) / U,
      z = (p.z - target.z) / U;
    const r = z * cy + x * sy,
      d = r * cp + y * sp,
      scale = (mag * 64) / (64 - d);
    return {
      x: w / 2 + (x * cy - z * sy) * scale,
      y: h / 2 - (y * cp - r * sp) * scale,
      scale,
      d,
    };
  };
}
export type Lens = ReturnType<typeof lens>;
export type Brush = CanvasRenderingContext2D;
export function line(
  c: Brush,
  a: Pixel,
  b: Pixel,
  color: string,
  width: number,
) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.stroke();
}
export function dot(
  c: Brush,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient,
) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}
function face(c: Brush, project: Lens, y: number) {
  c.beginPath();
  for (const p of [
    { x: 0, y, z: 0 },
    { x: W, y, z: 0 },
    { x: W, y, z: L },
    { x: 0, y, z: L },
  ]) {
    const t = project(p);
    c.lineTo(t.x, t.y);
  }
  c.closePath();
}
export function sea(
  c: Brush,
  project: Lens,
  s: Tank,
  w: number,
  h: number,
  cam: Camera,
) {
  const t = s.tick,
    { sun, angle } = sky(t, s.mode),
    light = sun / 1100;
  const px = w * (0.5 - 0.32 * Math.cos((angle * Math.PI) / 180 + cam.yaw));
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#19466a");
  bg.addColorStop(0.44, "#0b2948");
  bg.addColorStop(1, "#030f21");
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  const day = c.createRadialGradient(px, 0, 0, px, 0, h * 1.22);
  day.addColorStop(0, "#a2ffde");
  day.addColorStop(0.25, "#19a6ad");
  day.addColorStop(0.68, "#095377");
  day.addColorStop(1, "#06344b");
  c.fillStyle = day;
  c.globalAlpha = light;
  c.fillRect(0, 0, w, h);
  // Backlit water. Decorative refraction follows the same sun as the field.
  const shafts = c.createLinearGradient(0, 0, 0, h * 0.86);
  shafts.addColorStop(0, "#b9fff9");
  shafts.addColorStop(1, "#c0fff000");
  c.fillStyle = shafts;
  for (let k = 0; k < 42; k++) {
    const n = key(1, 92, k),
      x = ((n & 1023) / 900 - 0.08) * w + Math.sin(k + t * 0.009) * 14;
    const u = x + (x - px) * 0.53,
      span = 1 + (((n >> 10) & 63) * w) / 1300;
    c.globalAlpha =
      (0.014 + light * 0.048) * (1 + 0.4 * Math.cos(k + t * 0.015));
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + span, 0);
    c.lineTo(u + span * 2, h);
    c.lineTo(u, h);
    c.fill();
  }
  c.globalAlpha = 1;
  // Floor, settled texture and the projected footprints of real grains.
  c.save();
  face(c, project, 0);
  c.fillStyle = "rgba(18,97,112,.32)";
  c.fill();
  c.clip();
  for (let i = 0; i < 1450; i++) {
    const n = key(137, i, 139);
    const p = project({ x: n % W, y: 0, z: (n >>> 14) % L });
    c.globalAlpha = 0.08 + ((n >> 12) & 7) / 60;
    c.fillStyle = i % 3 ? "#c0e6bb" : "#001624";
    const r = p.scale * (0.018 + 0.014 * (n & 3));
    c.fillRect(p.x, p.y, 1.7 * r, r);
  }
  for (const g of s.grains) {
    const b = project({ x: g.x, y: 0, z: g.z });
    c.globalAlpha = 0.23 * (1 - g.y / H);
    c.fillStyle = "#001323";
    c.beginPath();
    c.ellipse(b.x, b.y, 0.5 * b.scale, 0.12 * b.scale, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  for (const x of [0, W])
    for (const z of [0, L]) {
      line(c, project({ x, y: H, z }), project({ x, y: 0, z }), "#b1fdeb33", 1);
    }
  for (const y of [0, H]) {
    face(c, project, y);
    c.lineWidth = 1;
    c.strokeStyle = "#b1fdeb50";
    c.stroke();
  }
  c.save();
  face(c, project, H);
  c.clip();
  c.fillStyle = "#c0fff4";
  c.globalAlpha = 0.07 + light * 0.12;
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 450; k++) {
    const n = key(935, k, 131),
      x = n % W,
      z = (n >>> 14) % L;
    const a = project({ x: x + 46 * Math.sin(t * 0.028 + k), y: H, z });
    const b = project({
      x: x + (n & 511),
      y: H,
      z: z + 25 * Math.sin(k + t * 0.04),
    });
    c.globalAlpha = (0.12 + 0.16 * Math.sin(k + t * 0.03) ** 2) * (0.3 + light);
    line(c, a, b, "#d2fff6", 1 + (n % 3));
  }
  c.restore();
}

export function overlay(c: Brush, project: Lens, s: Tank, heat: boolean) {
  const f = s.field;
  c.save();
  for (let y = 0; y < Y; y++)
    for (let z = 0; z < Z; z += 2)
      for (let x = 0; x < X; x++) {
        const i = x + X * (z + Z * y);
        const p = { x: (x + 0.5) * D, y: (y + 0.5) * D, z: (z + 0.5) * D };
        const a = project(p);
        if (heat) {
          const tint = Math.max(0, 225 - f.heat[i] * 0.31);
          const g = c.createRadialGradient(
            a.x,
            a.y,
            0,
            a.x,
            a.y,
            a.scale * 1.9,
          );
          g.addColorStop(0, "hsla(" + tint + ",95%,60%,.5)");
          g.addColorStop(1, "hsla(" + tint + ",95%,48%,0)");
          dot(c, a.x, a.y, a.scale * 1.9, g);
        } else {
          const b = project({
            x: p.x + f.u[i] * 13,
            y: p.y + f.v[i] * 13,
            z: p.z + f.w[i] * 13,
          });
          const dx = (b.x - a.x) * 0.22,
            dy = (b.y - a.y) * 0.22;
          const ink = "#a8fff1ac";
          line(c, a, b, ink, 1.3);
          for (const k of [-0.53, 0.53])
            line(
              c,
              b,
              { ...a, x: b.x - dx + k * dy, y: b.y - dy - k * dx },
              ink,
              1.3,
            );
        }
      }
  c.restore();
}

// Look for a view where both rings are face-on enough to see their holes
// and their members separate in projection. This never changes the world.
export function framing(
  pieces: Point[],
  origin: Point,
  bridge?: [Point, Point],
): Camera {
  let best = -Infinity,
    view = home();
  for (let i = 0; i < 24; i++)
    for (let j = -4; j <= 4; j++) {
      const cam = { yaw: (i * Math.PI) / 12, pitch: j * 0.27, zoom: 1 };
      const pixels = pieces.map(lens(30, 19, cam, origin));
      let cost = 0,
        span = 1;
      for (const [idx, p] of pixels.entries()) {
        span = Math.max(span, Math.abs(p.x - 15) / 1.65, Math.abs(p.y - 9.5));
        for (let k = 0; k < idx; k++) {
          const q = pixels[k];
          cost += Math.max(0, 1.05 - Math.hypot(p.x - q.x, p.y - q.y)) ** 2;
        }
      }
      if (bridge) {
        const [a, b] = bridge.map(lens(30, 19, cam, origin));
        cost += 3 * Math.max(0, 1.45 - Math.hypot(a.x - b.x, a.y - b.y)) ** 2;
      }
      const score = -cost - 0.02 * span - 0.015 * Math.abs(j);
      if (score > best) {
        best = score;
        view = { ...cam, zoom: Math.min(3.5, 6 / (span + 0.4)) };
      }
    }
  return view;
}
