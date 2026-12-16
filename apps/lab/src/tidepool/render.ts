import {
  dot,
  lens,
  line,
  middle,
  overlay,
  sea,
  type Brush,
  type Camera,
  type Pixel,
} from "./ocean.ts";
import { members, type Grain, type Tank } from "./matter.ts";
import { spoke } from "./mechanics.ts";
import { cell, clip } from "./water.ts";
import type { Clip } from "./observe.ts";

const hues = [190, 172, 151, 105, 42, 20, 349, 282];
function pearl(h: number) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  const c = tile.getContext("2d")!;
  const g = c.createRadialGradient(48, 40, 0, 66, 64, 55);
  g.addColorStop(0, "hsl(" + h + " 100% 88%)");
  g.addColorStop(0.36, "hsl(" + h + " 76% 59%)");
  g.addColorStop(0.74, "hsl(" + h + " 76% 27%)");
  g.addColorStop(0.86, "hsl(" + h + " 80% 43%)");
  g.addColorStop(0.94, "hsl(" + h + " 95% 78%)");
  g.addColorStop(1, "hsl(" + h + " 76% 25%)");
  dot(c, 64, 64, 54, g);
  c.strokeStyle = "#091a3799";
  c.lineWidth = 2;
  c.stroke();
  dot(c, 65, 65, 25, "hsl(" + h + " 85% 26% / .61)");
  dot(c, 66, 64, 18, "hsl(" + h + " 90% 72%)");
  dot(c, 69, 61, 10, "#ffffdbb5");
  dot(c, 42, 36, 11, "#ffffffbd");
  dot(c, 85, 90, 5, "#ffffff99");
  return tile;
}
function glow() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  const c = tile.getContext("2d")!,
    g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#fffad0");
  g.addColorStop(0.17, "#ffed7dcd");
  g.addColorStop(0.48, "#ffd35844");
  g.addColorStop(1, "#ffc85600");
  dot(c, 64, 64, 64, g);
  return tile;
}
function connector(
  c: Brush,
  a: Pixel,
  b: Pixel,
  joint: boolean,
  energy: number,
  active: boolean,
) {
  const r = (a.scale + b.scale) * 0.5;
  const ink = joint ? "#ff975a" : "#69e8c8";
  const size = joint ? 0.115 : 0.16;
  line(c, a, b, "#02142599", r * (size + 0.067));
  line(c, a, b, active ? "#ffffff" : ink, r * size);
  line(c, a, b, joint ? "#fff49a" : "#dcfff9", r * 0.044);
  if (joint) {
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2;
    dot(c, x, y, r * 0.14, "#c5523a");
    dot(c, x, y, r * 0.1, energy > 190 ? "#ffdf91" : "#ff8364");
  }
}
// Depth sorted, shaded billboards for the spherical grains. Bond endpoints,
// shadow footprints, resource flakes and picks use the same orbit projection.
export function renderer(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!,
    stack = hues.map(pearl),
    a = pearl(167),
    b = pearl(263),
    later = pearl(37),
    shine = glow();
  let picks: { id: number; p: Pixel }[] = [];
  function draw(
    s: Tank,
    cam: Camera,
    selected: number,
    follow: boolean,
    view: string,
    clipData?: Clip,
  ) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    if (
      canvas.width !== Math.round(w * dpr) ||
      canvas.height !== Math.round(h * dpr)
    ) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineCap = "round";
    c.globalAlpha = 1;
    const find = (id: number) => s.grains.find((g) => g.id === id);
    const followJoin = clipData && s.tick >= clipData.event.at;
    const focus = find(followJoin ? clipData.event.a : selected);
    const group = focus ? members(focus) : null;
    const target =
      follow && focus ? { x: focus.x, y: focus.y, z: focus.z } : { ...middle };
    if (clipData) {
      const one = find(clipData.event.a),
        two = find(clipData.event.b);
      Object.assign(target, clipData.center);
      if (one && two) {
        target.x = (one.x + two.x) / 2;
        target.y = (one.y + two.y) / 2;
        target.z = (one.z + two.z) / 2;
      }
    }
    let zoom = cam.zoom;
    // Pull back when a new group joins. Moving the lens never moves matter.
    if (followJoin && group && clipData) {
      const blend = clip((s.tick - clipData.event.at - 16) / 24, 0, 1);
      if (blend > 0) {
        for (const k of ["x", "y", "z"] as const) {
          let sum = 0;
          for (const p of group) sum += p[k];
          target[k] += blend * (sum / group.size - target[k]);
        }
        let radius = 1;
        for (const p of group)
          radius = Math.max(
            radius,
            Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z) / 256,
          );
        zoom *= 1 - blend * (1 - Math.min(1, 2.1 / radius));
      }
    }
    const project = lens(w, h, { ...cam, zoom }, target);
    sea(c, project, s, w, h, cam);
    if (view === "heat" || view === "flow")
      overlay(c, project, s, view === "heat");
    if (view !== "bonds") {
      for (const flake of s.snow) {
        const p = project(flake);
        const r = Math.max(0.55, p.scale * 0.044);
        c.globalAlpha = clip(0.47 + p.d * 0.028, 0.15, 0.9);
        dot(c, p.x, p.y, r, "#e1fbff");
      }
    }
    const points = new Map<Grain, Pixel>();
    for (const p of s.grains) points.set(p, project(p));
    type Item = { p: Grain; q: Grain | null; d: number };
    const items: Item[] = [];
    for (const [p, t] of points) {
      items.push({ p, q: null, d: t.d });
      if (p.next)
        items.push({
          p,
          q: p.next,
          d: Math.min(t.d, points.get(p.next)!.d) - 0.01,
        });
      if (p.joint?.a === p)
        items.push({
          p,
          q: p.joint.b,
          d: Math.min(t.d, points.get(p.joint.b)!.d) - 0.01,
        });
    }
    items.sort((a, b) => a.d - b.d);
    picks = [];
    for (const { p, q } of items) {
      const t = points.get(p)!,
        x = t.x,
        y = t.y,
        r = t.scale * 0.354;
      const first = clipData?.first.has(p.id),
        second = clipData?.second.has(p.id);
      const selectedGroup =
        clipData && !followJoin ? first || second : group?.has(p);
      const dim = clipData || group ? !selectedGroup : false;
      const alpha = dim
        ? follow || clipData
          ? 0.08
          : 0.34
        : selectedGroup
          ? 1
          : clip(
              0.76 + t.d * 0.054 + s.field.light[cell(p)] * 0.00012,
              0.33,
              1,
            );
      c.globalAlpha = alpha;
      if (q) {
        connector(
          c,
          t,
          points.get(q)!,
          q !== p.next,
          p.joint?.strength ?? 0,
          p.flash === 10,
        );
        continue;
      }
      const loose = !p.prev && !p.next;
      if (view === "bonds" && loose) continue;
      if (x < -r || y < -r || x > w + r || y > h + r) continue;
      picks.push({ id: p.id, p: t });
      for (const side of [-1, 1]) {
        if (side === 1 ? p.next : p.prev) continue;
        const o = spoke(p, side * 60),
          v = spoke(p);
        const tip = project({
          x: p.x + (o.x - v.x) * 0.49,
          y: p.y + (o.y - v.y) * 0.49,
          z: p.z + (o.z - v.z) * 0.49,
        });
        line(c, t, tip, side > 0 ? "#dbfbee" : "#61b6cd", r * 0.23);
        dot(c, tip.x, tip.y, r * 0.2, side > 0 ? "#f9ffe8" : "#65afc9");
      }
      const tex = first
        ? a
        : second
          ? b
          : clipData && selectedGroup
            ? later
            : stack[p.pigment];
      const z = loose ? r * 0.88 : r;
      c.drawImage(tex, x - z, y - z, z * 2, z * 2);
      if (p.flash) {
        const lum = (p.flash / 12) ** 1.35;
        c.globalAlpha = alpha * lum;
        c.drawImage(shine, x - 2.8 * r, y - 2.8 * r, 5.6 * r, 5.6 * r);
        dot(c, x, y, 0.39 * r, "#fffcca");
      }
      if (r > 16 && p.food) {
        c.globalAlpha = alpha;
        for (let j = 0; j < p.food; j++) {
          const f = (j * Math.PI * 2) / 5;
          dot(
            c,
            x + Math.sin(f) * r * 0.59,
            y + Math.cos(f) * r * 0.59,
            r * 0.062,
            "#eaffff",
          );
        }
      }
    }
    c.globalAlpha = 1;
    if (focus && !clipData) {
      const t = points.get(focus)!;
      c.beginPath();
      c.arc(t.x, t.y, t.scale * 0.63, 0, Math.PI * 2);
      c.strokeStyle = "#ffde55";
      c.lineWidth = 2.5;
      c.stroke();
    }
  }
  function pick(x: number, y: number) {
    return picks.findLast(
      ({ p }) => Math.hypot(p.x - x, p.y - y) < Math.max(8, p.scale * 0.44),
    )?.id;
  }
  return { draw, pick };
}
