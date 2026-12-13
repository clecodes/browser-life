import {
  X,
  Y,
  edges,
  patches,
  points,
  wrap,
  key,
  centre,
  sun,
} from "./water.ts";
import { THRESHOLD, LIFE } from "./physics.ts";
import type { Replay } from "./replay.ts";
import type { Event } from "./watch.ts";
export type Camera = { yaw: number; pitch: number; zoom: number };
export const initial = (): Camera => ({ yaw: 1.26, pitch: 0.37, zoom: 1 });
type C = CanvasRenderingContext2D;
export type Point = { x: number; y: number; h: number };
export type P = { x: number; y: number; z: number; k: number };
export const hues = [173, 15, 84, 198];
const tau = 2 * Math.PI;
export function average(ids: number[]): Point {
  const a = points[ids[0]];
  let x = 0,
    y = 0,
    h = 0;
  for (const i of ids) {
    const p = points[i];
    x += wrap(p.x - a.x, X);
    y += wrap(p.y - a.y, Y);
    h += p.h;
  }
  return {
    x: a.x + x / ids.length,
    y: a.y + y / ids.length,
    h: h / ids.length,
  };
}
export const clouds = patches.map((p) => average(p.sites));
function midpoint(e: Event) {
  return average(e.edges.flatMap((k) => [edges[k].a, edges[k].b]));
}
type View = Pick<Replay, "w" | "now" | "scene" | "expected">;
interface Overlay {
  focus?: Point;
  followWeight?: number;
  links: number[];
  colours?: Map<number, number>;
  missing: number[];
  // Optional local cues and paid reinforcement in Undertow.
  roughFloor?: Uint8Array;
  braced?: Uint16Array;
  selected?: number;
  field?: Uint16Array;
  ceiling: number;
  // Optional observation layer in Imprint. All positions use this camera,
  // including picking and annotations for links that have just disappeared.
  instrument?: {
    ink: (edge: number) => string;
    opacity: (edge: number) => number;
    draw: (c: C, screen: P[], project: (p: Point) => P) => void;
  };
}
function focus(run: View, track: boolean) {
  const t = run.now;
  if (!track || !run.scene.length) return { ...points[centre], h: 2.5 };
  const path =
    run.scene.length === 2 && run.expected
      ? [...run.scene, run.expected]
      : run.scene;
  const p = midpoint(path[0]);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      q = midpoint(b);
    const u = Math.max(0, Math.min(1, (t - a.tick + 3) / 16));
    const f = u * u * (3 - 2 * u);
    p.x += wrap(q.x - p.x, X) * f;
    p.y += wrap(q.y - p.y, Y) * f;
    p.h += (q.h - p.h) * f;
  }
  return p;
}
function disk(
  c: C,
  x: number,
  y: number,
  r: number,
  fill: string | CanvasGradient,
) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = fill;
  c.fill();
}
function line(
  c: C,
  x: number,
  y: number,
  u: number,
  v: number,
  w: number,
  ink: string | CanvasGradient,
) {
  c.lineWidth = w;
  c.strokeStyle = ink;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}
function tile() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  return cv.getContext("2d")!;
}
function lens(h: number) {
  const c = tile();
  const color = (l: number) => "hsl(" + h + " 86% " + l + "%)";
  const g = c.createRadialGradient(48, 38, 0, 64, 64, 60);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.32, color(76));
  g.addColorStop(0.63, color(41));
  g.addColorStop(0.8, color(23));
  g.addColorStop(0.91, color(54));
  g.addColorStop(0.99, color(89));
  disk(c, 64, 64, 60, g);
  c.strokeStyle = "#d3f8ffad";
  c.lineWidth = 3;
  c.beginPath();
  c.arc(64, 64, 48, 0.5, 2.3);
  c.stroke();
  disk(c, 45, 32, 10, "#ffffffed");
  disk(c, 62, 26, 4, "#fff");
  return c.canvas;
}
function glow() {
  const c = tile();
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#ffffca");
  g.addColorStop(0.18, "#ffde74af");
  g.addColorStop(0.5, "#ffa71c42");
  g.addColorStop(1, "#ff9f0000");
  disk(c, 64, 64, 64, g);
  return c.canvas;
}
export function aquarium(cv: HTMLCanvasElement) {
  const c = cv.getContext("2d")!,
    palette = [...hues, 287],
    pearls = palette.map(lens),
    spark = glow();
  const stamp = (tile: HTMLCanvasElement, x: number, y: number, r: number) =>
    c.drawImage(tile, x - r, y - r, 2 * r, 2 * r);
  return (
    run: View,
    cam: Camera,
    track: boolean,
    grain: boolean,
    overlay?: Overlay,
  ) => {
    const w = cv.clientWidth,
      h = cv.clientHeight,
      dpr = Math.min(2, window.devicePixelRatio);
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const s = run.w.sea,
      t = s.t,
      lamp = sun(t + s.phase, s.policy === "steady") / 1024;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineCap = "round";
    c.globalAlpha = 1;
    const sea = c.createLinearGradient(0, 0, 0, h);
    sea.addColorStop(0, lamp > 0.62 ? "#186f80" : "#0f445b");
    sea.addColorStop(0.36, "#093147");
    sea.addColorStop(0.82, "#051725");
    sea.addColorStop(1, "#030f19");
    c.fillStyle = sea;
    c.fillRect(0, 0, w, h);
    const sunX = w * (0.47 + 0.13 * Math.sin(t * 0.013));
    const beam = c.createLinearGradient(0, 0, 0, h * 0.85);
    beam.addColorStop(0, "#90ffeb");
    beam.addColorStop(1, "#2ed6ed00");
    c.fillStyle = beam;
    for (let i = 0; i < 72; i++) {
      const n = key(8, i, 16),
        x = (w * (n % 1024)) / 1024 + Math.sin(t * 0.02 + i) * 9,
        b = x + (x - sunX) * 0.78,
        width = w * (0.002 + ((n >>> 10) & 31) * 0.0013);
      c.globalAlpha = 0.014 + 0.042 * lamp;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + width, 0);
      c.lineTo(b + width * 2, h);
      c.lineTo(b, h);
      c.fill();
    }
    c.globalAlpha = 1;
    const f = overlay?.focus ?? focus(run, track);
    if (overlay?.followWeight !== undefined) {
      const a = points[centre],
        u = overlay.followWeight;
      f.x = a.x + wrap(f.x - a.x, X) * u;
      f.y = a.y + wrap(f.y - a.y, Y) * u;
      f.h = 2.5 + (f.h - 2.5) * u;
    }
    const cp = Math.cos(cam.pitch),
      sp = Math.sin(cam.pitch),
      co = Math.cos(cam.yaw),
      si = Math.sin(cam.yaw);
    const zoom =
      cam.zoom *
      (track
        ? Math.min(w / (w < 560 ? 6 : 10), h / 7.6)
        : Math.min(w / 24, h / 16));
    function project(p: Point): P {
      const dx = wrap(p.x - f.x, X),
        dz = wrap(p.y - f.y, Y) * 0.866,
        dy = p.h - f.h;
      const x = dx * co + dz * si,
        far = dx * si - dz * co;
      const z = far * cp + dy * sp,
        k = (zoom * 32) / (32 - z);
      return {
        x: w * 0.5 + x * k,
        y: h * 0.5 - (dy * cp - far * sp) * k,
        z,
        k,
      };
    }
    const screen = points.map(project);
    const visible = (p: P) =>
      p.x > -50 && p.x < w + 50 && p.y > -50 && p.y < h + 50;
    const adjacent = (a: P, b: P) =>
      Math.abs(a.z - b.z) < 2 && Math.hypot(a.x - b.x, a.y - b.y) < 2 * a.k;
    c.globalAlpha = 0.115;
    for (let i = 0; i < X * Y; i++) {
      const a = screen[i];
      if (!visible(a)) continue;
      for (const e of points[i].edges) {
        const j = edges[e].b,
          b = screen[j];
        if (j === i || edges[e].axis === 3 || !adjacent(a, b)) continue;
        const rough = overlay?.roughFloor?.[i];
        c.globalAlpha = rough ? 0.35 : 0.115;
        line(
          c,
          a.x,
          a.y,
          b.x,
          b.y,
          rough ? 1.35 : 0.7,
          rough ? "#ffb269" : "#7dc6c6",
        );
      }
    }
    if (overlay?.field) {
      for (const [i, p] of screen.entries()) {
        if (!overlay.field[i] || !visible(p)) continue;
        const power = Math.min(1, overlay.field[i] / overlay.ceiling);
        const r = p.k * (0.32 + power * 0.22);
        c.globalAlpha = 0.2 + 0.56 * power;
        c.beginPath();
        c.ellipse(p.x, p.y, r, r * (0.18 + 0.7 * Math.abs(sp)), 0, 0, tau);
        c.fillStyle = "#ad85ff33";
        c.fill();
        c.strokeStyle = "#bcacff";
        c.lineWidth = Math.max(1, r * 0.065);
        c.stroke();
      }
    }
    if (grain)
      for (const [i, p] of screen.entries()) {
        if (!visible(p)) continue;
        for (let g = s.free[i]; g; g = s.next[g]) {
          const k = key(5, 8, g);
          c.globalAlpha = 0.18 + 0.18 * ((k >> 16) & 1);
          disk(
            c,
            p.x + (((k & 255) - 127) * p.k) / 290,
            p.y + ((((k >> 8) & 255) - 127) * p.k) / 290,
            Math.max(0.65, 0.014 * p.k),
            "#9de4ea",
          );
        }
      }
    c.globalAlpha = 1;
    const depth: { z: number; paint: () => void }[] = [];
    const inStory = new Map<number, number>();
    const sites = new Map<number, number>();
    const layer = overlay?.instrument;
    for (const [n, rec] of run.scene.entries())
      if (t >= rec.first && t < rec.tick)
        for (const e of rec.edges)
          if (s.voltage[e] && run.w.bonds.get(e)!.born >= rec.first)
            inStory.set(e, n);
    if (overlay)
      for (const e of overlay.links) if (s.voltage[e]) inStory.set(e, 0);
    if (overlay?.colours)
      for (const [k, index] of overlay.colours)
        if (s.voltage[k]) inStory.set(k, index);
    const show = (p: P, l: number) =>
      depth.push({
        z: p.z,
        paint: () => {
          const r = p.k * 0.095;
          c.globalAlpha = l;
          stamp(spark, p.x, p.y, 4 * r);
          c.fillStyle = "#ffea84";
          c.beginPath();
          c.moveTo(p.x, p.y - r);
          c.lineTo(p.x + 0.7 * r, p.y);
          c.lineTo(p.x, p.y + r);
          c.lineTo(p.x - 0.7 * r, p.y);
          c.fill();
        },
      });
    for (const f of s.active) {
      const p = project(clouds[f]);
      if (visible(p)) show(p, (s.trace[f] / LIFE) * 0.78);
    }
    const moving = new Set<number>();
    for (const packet of s.packets) {
      const id = packet.face * 6 + packet.d;
      if (moving.has(id)) continue;
      moving.add(id);
      const p = project(clouds[packet.face]),
        q = project(clouds[patches[packet.face].next[packet.d]]);
      if (!visible(p)) continue;
      if (adjacent(p, q)) {
        c.globalAlpha = 0.45;
        line(
          c,
          p.x,
          p.y,
          p.x + (q.x - p.x) * 0.24,
          p.y + (q.y - p.y) * 0.24,
          1.4,
          "#ffd477",
        );
      }
      show(p, 0.98);
    }
    for (const e of s.bonded) {
      const { a, b, axis } = edges[e],
        p = screen[a],
        q = screen[b];
      const idx = inStory.get(e) ?? 3;
      // 3 is untracked water. A highlighted rim takes precedence over
      // an ordinary bridge, including the fourth rim (palette index 4).
      for (const i of [a, b]) {
        const prev = sites.get(i);
        if (prev === undefined || prev === 3 || (idx !== 3 && idx < prev))
          sites.set(i, idx);
      }
      if (!adjacent(p, q) || (!visible(p) && !visible(q))) continue;
      const k = (p.k + q.k) / 2,
        v = s.voltage[e] / THRESHOLD;
      depth.push({
        z: Math.min(p.z, q.z) - 0.02,
        paint: () => {
          c.globalAlpha = layer
            ? layer.opacity(e)
            : idx === 3 && track && inStory.size
              ? 0.52
              : 1;
          const braced = (overlay?.braced?.[e] ?? 0) > 0;
          const ink =
            layer?.ink(e) ??
            (braced
              ? "#c399fc"
              : axis === 3
                ? "#f5a548"
                : "hsl(" + palette[idx] + " 72% 52%)");
          if (braced) line(c, p.x, p.y, q.x, q.y, k * 0.235, "#bd8afd91");
          line(c, p.x, p.y, q.x, q.y, k * 0.127, "#061924");
          line(c, p.x, p.y, q.x, q.y, k * 0.097, ink);
          line(c, p.x, p.y, q.x, q.y, k * 0.033, "#e0ffffdc");
          if (v > 0.22 && !layer) {
            const x = (p.x + q.x) / 2,
              y = (p.y + q.y) / 2;
            c.globalAlpha *= v;
            stamp(spark, x, y, k * 0.32);
            disk(c, x, y, k * 0.06, "#fffaba");
          }
        },
      });
    }
    if (overlay && overlay.missing.length <= 4)
      for (const e of overlay.missing) {
        const { a, b } = edges[e],
          p = screen[a],
          q = screen[b];
        if (!adjacent(p, q)) continue;
        depth.push({
          z: Math.min(p.z, q.z),
          paint: () => {
            c.globalAlpha = 1;
            c.save();
            c.lineCap = "butt";
            c.setLineDash([6, 5]);
            line(c, p.x, p.y, q.x, q.y, Math.max(2, p.k * 0.07), "#ff9177");
            c.restore();
          },
        });
      }
    for (const [i, idx] of sites) {
      const p = screen[i];
      if (!visible(p)) continue;
      const strength =
        Math.max(...points[i].edges.map((e) => s.voltage[e])) / THRESHOLD;
      depth.push({
        z: p.z,
        paint: () => {
          c.globalAlpha =
            (idx === 3 && track && inStory.size ? 0.58 : 1) *
            Math.min(1, 0.9 + p.z * 0.048);
          if (layer)
            c.globalAlpha *= Math.max(
              ...points[i].edges.map((k) =>
                s.voltage[k] ? layer.opacity(k) : 0,
              ),
            );
          const r = p.k * (idx === 3 ? 0.185 : 0.219);
          stamp(pearls[idx], p.x, p.y, r);
          disk(c, p.x, p.y, r * 0.44, "#06263b99");
          disk(
            c,
            p.x,
            p.y,
            r * (0.13 + 0.27 * strength),
            strength > 0.65 ? "#fff4a2" : "#deffff",
          );
        },
      });
    }
    depth.sort((a, b) => a.z - b.z);
    for (const item of depth) item.paint();
    c.globalAlpha = 1;
    layer?.draw(c, screen, project);
    if (overlay?.selected !== undefined) {
      const e = edges[overlay.selected],
        p = screen[e.a],
        q = screen[e.b];
      if (adjacent(p, q)) {
        const r = Math.max(10, p.k * 0.19);
        c.save();
        c.strokeStyle = "#fff8da";
        c.lineWidth = 1.8;
        c.beginPath();
        c.arc((p.x + q.x) / 2, (p.y + q.y) / 2, r, 0, tau);
        c.stroke();
        c.restore();
      }
    }
  };
}
