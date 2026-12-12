import { faces, links, sites } from "./lattice.ts";
import { key } from "../tidepool/water.ts";
import { LIFE, light, type Bed } from "./kernel.ts";

export type Layer = "all" | "trace" | "solid";
export interface Camera {
  yaw: number;
  pitch: number;
  zoom: number;
}
export const resetLens = (): Camera => ({ yaw: 0.26, pitch: 0.43, zoom: 1 });
const points = sites.map(({ q, r, h }) => ({
  x: q + r * 0.5,
  y: (h - 2.5) * 1.15,
  z: r * 0.8660254,
}));
const glass = faces.map((f) => {
  const avg = (k: "x" | "y" | "z") =>
    f.corners.reduce((n, i) => n + points[i][k], 0) / f.corners.length;
  return { x: avg("x"), y: avg("y"), z: avg("z") };
});
type V = (typeof points)[number];
type P = { x: number; y: number; depth: number; r: number };
type C = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const hues = [184, 14, 145, 277, 200, 44];
export function tint(batch: number) {
  return hues[batch % hues.length];
}
function dot(
  c: C,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient,
) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}
function line(c: C, a: P, b: P, width: number, color: string | CanvasGradient) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.stroke();
}
function pearl(h: number) {
  const stamp = document.createElement("canvas");
  stamp.width = stamp.height = 150;
  const c = stamp.getContext("2d")!;
  const g = c.createRadialGradient(55, 42, 1, 75, 74, 65);
  const colour = (tone: number, value: number) =>
    "hsl(" + tone + " 78% " + value + "%)";
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.27, colour(h - 7, 86));
  g.addColorStop(0.55, colour(h, 59));
  g.addColorStop(0.76, colour(h + 12, 30));
  g.addColorStop(0.89, colour(h - 13, 50));
  g.addColorStop(0.96, colour(h - 16, 83));
  g.addColorStop(1, colour(h + 18, 24));
  dot(c, 75, 75, 65, g);
  dot(c, 77, 78, 36, "#0a243f42");
  dot(c, 75, 77, 31, colour(h, 57));
  const core = c.createRadialGradient(65, 64, 2, 74, 77, 31);
  core.addColorStop(0, "#fffde9");
  core.addColorStop(0.65, colour(h - 18, 77));
  core.addColorStop(1, colour(h + 16, 32));
  dot(c, 75, 77, 28, core);
  c.lineWidth = 4;
  c.strokeStyle = "#e2fff992";
  c.beginPath();
  c.arc(75, 75, 51, 3.15, 4.48);
  c.stroke();
  dot(c, 48, 38, 9, "#fffff9d9");
  dot(c, 35, 56, 4, "#ffffffa8");
  dot(c, 107, 106, 5, "#ccfff4b0");
  return stamp;
}
function halo() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 112;
  const g = tile.getContext("2d")!;
  const light = g.createRadialGradient(56, 56, 1, 56, 56, 56);
  light.addColorStop(0, "#fffaac");
  light.addColorStop(0.21, "#ffc35ba8");
  light.addColorStop(0.5, "#ff953837");
  light.addColorStop(1, "#ff950000");
  dot(g, 56, 56, 56, light);
  return tile;
}
export function aquarium(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  const stamps = hues.map(pearl),
    shimmer = halo();
  return (
    s: Bed,
    cam: Camera,
    batch: number,
    tick: number,
    layer: Layer,
    wide: boolean,
    focus: V,
  ) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      k = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    if (
      canvas.width !== Math.round(w * k) ||
      canvas.height !== Math.round(h * k)
    ) {
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
    }
    c.setTransform(k, 0, 0, k, 0, 0);
    c.globalAlpha = 1;
    c.lineCap = "round";
    const span = wide ? 10.6 : 6.35;
    const base = cam.zoom * Math.min(w / (wide ? 10.3 : 5.35), h / span);
    const cy = Math.cos(cam.yaw),
      sy = Math.sin(cam.yaw),
      cp = Math.cos(cam.pitch),
      sp = Math.sin(cam.pitch);
    const project = (p: V): P => {
      const x = p.x - focus.x,
        z = p.z - focus.z,
        y = p.y - focus.y;
      const far = x * sy + z * cy;
      const depth = far * cp + y * sp,
        r = (base * 18) / (18 - depth);
      return {
        x: w * 0.5 + (x * cy - z * sy) * r,
        y: h * 0.49 - (y * cp - far * sp) * r,
        r,
        depth,
      };
    };
    const lamp = light(s.time) / 1024;
    const bg = c.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#13475c");
    bg.addColorStop(0.48, "#062538");
    bg.addColorStop(1, "#041222");
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    const sun = w * (0.45 + 0.13 * Math.sin(tick * 0.016));
    const rays = c.createRadialGradient(
      sun,
      -h * 0.12,
      0,
      sun,
      -h * 0.08,
      h * 0.99,
    );
    rays.addColorStop(0, "#67f8db");
    rays.addColorStop(0.34, "#1a97a7");
    rays.addColorStop(1, "#07567700");
    c.globalAlpha = 0.3 + lamp * 0.47;
    c.fillStyle = rays;
    c.fillRect(0, 0, w, h);
    const beam = c.createLinearGradient(0, 0, 0, h * 0.9);
    beam.addColorStop(0, "#a0fff2");
    beam.addColorStop(1, "#92e7fe00");
    c.fillStyle = beam;
    for (let i = 0; i < 48; i++) {
      const n = key(71, i, 382),
        x = ((n & 1023) / 1024) * w + Math.cos(i + tick * 0.019) * 10,
        b = x + (x - sun) * 0.64;
      const size = (w * (2 + ((n >>> 12) & 31))) / 990;
      c.globalAlpha = 0.012 + lamp * 0.021;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + size, 0);
      c.lineTo(b + 2 * size, h);
      c.lineTo(b, h);
      c.fill();
    }
    c.globalAlpha = 1;
    const screen = points.map(project),
      film = glass.map(project);
    const ring = (y: number, rad: number, phase: number) =>
      project({ x: rad * Math.cos(phase), y, z: rad * Math.sin(phase) });
    // The glass outline and register are fixed in world space.
    for (const j of [-3.3, 3.3]) {
      for (let i = 0; i < 6; i++) {
        const a = ring(j, 4.32, (tau * i) / 6),
          b = ring(j, 4.32, (tau * (i + 1)) / 6);
        line(c, a, b, 1, "#abf3fa40");
        if (j < 0) line(c, a, ring(-j, 4.32, (tau * i) / 6), 0.9, "#abf3fa24");
      }
    }
    for (const { a, b, vertical } of links) {
      if (!vertical && sites[a].h === 0)
        line(c, screen[a], screen[b], 1, "#92ded321");
    }
    // Individual motes show the actual local liquid count. Small offsets
    // separate co-located units in the display only.
    const loose = "hsl(" + tint(batch) + " 86% 80% / 45%)";
    if (layer === "all")
      for (let i = 0; i < screen.length; i++) {
        const p = screen[i];
        for (let j = 0; j < s.salt[i]; j++) {
          const rnd = key(421, i, j);
          const x = p.x + (((rnd & 255) - 127) * p.r) / 370,
            y = p.y + ((((rnd >> 8) & 255) - 127) * p.r) / 370;
          dot(c, x, y, Math.min(2.2, 0.7 + p.r * 0.007), loose);
        }
      }
    const hue = tint(batch),
      ink = (v: number) => "hsl(" + hue + " 76% " + v + "%)";
    const items: {
      z: number;
      kind: "trace" | "grain" | "bond";
      index: number;
    }[] = [];
    if (layer !== "solid") {
      for (let i = 0; i < s.trace.length; i++)
        if (s.trace[i])
          items.push({ z: film[i].depth, kind: "trace", index: i });
    }
    if (layer !== "trace") {
      for (let i = 0; i < screen.length; i++)
        if (s.degree[i])
          items.push({ z: screen[i].depth, kind: "grain", index: i });
      for (let i = 0; i < links.length; i++)
        if (s.bonds[i]) {
          const { a, b } = links[i];
          items.push({
            z: Math.min(screen[a].depth, screen[b].depth) - 0.005,
            kind: "bond",
            index: i,
          });
        }
    }
    items.sort((a, b) => a.z - b.z);
    for (const { index: i, kind, z } of items) {
      const alpha = Math.max(0.37, Math.min(1, 0.86 + 0.085 * z));
      c.globalAlpha = alpha;
      if (kind === "trace") {
        const p = film[i],
          t = s.trace[i] / LIFE,
          r = p.r * (0.035 + 0.036 * t);
        c.globalAlpha = alpha * t;
        c.drawImage(shimmer, p.x - 5 * r, p.y - 5 * r, 10 * r, 10 * r);
        c.beginPath();
        c.moveTo(p.x, p.y - r);
        c.lineTo(p.x + r * 0.78, p.y);
        c.lineTo(p.x, p.y + r);
        c.lineTo(p.x - r * 0.78, p.y);
        c.closePath();
        c.fillStyle = "#fff1a2";
        c.fill();
        c.lineWidth = 1;
        c.strokeStyle = "#ffb545";
        c.stroke();
      } else if (kind === "grain") {
        const p = screen[i],
          r = p.r * (wide ? 0.195 : 0.222);
        c.drawImage(
          stamps[batch % stamps.length],
          p.x - r,
          p.y - r,
          2 * r,
          2 * r,
        );
      } else {
        const e = links[i],
          a = screen[e.a],
          b = screen[e.b],
          r = (a.r + b.r) * 0.5;
        const side = e.vertical;
        line(c, a, b, r * 0.126, "#001828bb");
        line(c, a, b, r * 0.093, side ? "#ef8042" : ink(52));
        line(c, a, b, r * 0.03, side ? "#ffefa0" : "#dbffff");
        if (side) {
          const x = (a.x + b.x) / 2,
            y = (a.y + b.y) / 2;
          dot(c, x, y, r * 0.084, "#eb753a");
          dot(c, x, y, r * 0.058, "#ffda73");
          dot(c, x, y, r * 0.031, "#fffde8");
        }
      }
    }
    c.globalAlpha = 1;
  };
}
export function center(q: number, r: number) {
  return { x: q + r * 0.5, y: 0, z: r * 0.8660254 };
}
