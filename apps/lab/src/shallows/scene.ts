import { cell, H, L, W, clip, type Point } from "../tidepool/water";
import type { Mover, Site, Shallows } from "./model";
import { drawAnimal, headOn } from "./anatomy";
import { landscape, waterlight, blades } from "./habitat";
const { abs, min, max, sin } = Math;
export type Resident = Mover | Site;
const widths = {
  hunter: 0.168,
  grazer: 0.128,
  shoal: 0.05,
  jelly: 0.062,
  shrimp: 0.069,
};
const beats = { hunter: 5.5, grazer: 5, shoal: 10, jelly: 2.51, shrimp: 6 };
export function aquarium(glass: HTMLCanvasElement) {
  const c = glass.getContext("2d", { alpha: false })!;
  let w = 0,
    h = 0,
    tw = 0,
    dpr = 1,
    terrain: HTMLCanvasElement,
    parallax = 0,
    zoom = 1,
    ox = 0,
    oy = 0,
    pan = 0.5;
  let mood = 1;
  let lastAge = 0;
  const facing = new Map<number, number>(),
    pitch = new Map<number, number>();
  type Hit = { x: number; y: number; r: number; who: Resident };
  let hits: Hit[] = [];
  function size() {
    w = glass.clientWidth;
    h = glass.clientHeight;
    tw = max(w, h * 1.18);
    dpr = min(2, globalThis.devicePixelRatio, 2200 / tw);
    glass.width = Math.round(w * dpr);
    glass.height = Math.round(h * dpr);
    terrain = landscape(tw, h, dpr);
    ox = (w - tw) * 0.5;
    oy = 0;
    zoom = 1;
  }
  function project(p: Point) {
    const z = p.z / L;
    return {
      x:
        tw * (0.5 + (p.x / W - 0.5) * (0.91 + 0.16 * z) + parallax * (z - 0.5)),
      y: h * (0.78 + 0.16 * z - (p.y / H) * (0.69 + 0.14 * z)),
      z,
    };
  }
  function toWater(x: number, y: number) {
    const z = 0.6;
    return {
      x: Math.round(
        (((x - ox) / zoom / tw - 0.5 - parallax * (z - 0.5)) /
          (0.91 + 0.16 * z) +
          0.5) *
          W,
      ),
      y: Math.round(
        ((0.78 + 0.16 * z - (y - oy) / zoom / h) / (0.69 + 0.14 * z)) * H,
      ),
      z: Math.round(z * L),
    };
  }
  function pick(x: number, y: number) {
    let best: Resident | undefined,
      cost = Infinity;
    for (const a of hits) {
      const d = Math.hypot(x - (a.x * zoom + ox), y - (a.y * zoom + oy));
      if (d < max(20, a.r * zoom) && d < cost) {
        best = a.who;
        cost = d;
      }
    }
    return best;
  }
  function render(
    g: Shallows,
    selected: Resident | undefined,
    frac: number,
    dt: number,
  ) {
    const t = (g.t + frac) / 12;
    const sun = clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    const elapsed = clip(t - lastAge, 0, 0.16);
    lastAge = t;
    parallax = 0.013 * sin(t * 0.13);
    const interpolate = (m: Mover) =>
      project({
        x: m.x + frac * m.vx,
        y: m.y + frac * m.vy,
        z: m.z + frac * m.vz,
      });
    const s = selected
      ? "kind" in selected
        ? interpolate(selected)
        : project(selected)
      : undefined;
    zoom += ((s ? 1.65 : 1) - zoom) * relax;
    const px = s?.x ?? tw * pan,
      py = s?.y ?? h * 0.5;
    ox += (clip(w * 0.5 - zoom * px, w - tw * zoom, 0) - ox) * relax;
    oy +=
      (clip(
        h * (s?.y && s.y > h * 0.64 ? 0.52 : 0.46) - py * zoom,
        h - h * zoom,
        0,
      ) -
        oy) *
      relax;
    ox = clip(ox, w - tw * zoom, 0);
    oy = clip(oy, h - h * zoom, 0);
    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood);
    const scale = min(tw, h * 2.05);
    for (const m of g.movers) {
      const p = project({ x: m.x + frac * m.vx, y: 0, z: m.z + frac * m.vz });
      const r = widths[m.kind] * scale * 0.45;
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.12, 0, 0, 2 * Math.PI);
      c.fillStyle = "rgba(0,27,45," + 0.22 * (1 - m.y / H) ** 2 + ")";
      c.fill();
    }
    hits = [];
    for (const m of [...g.sites, ...g.snow, ...g.movers].sort(
      (a, b) => a.z - b.z,
    )) {
      const moving = "kind" in m;
      const p = moving ? interpolate(m) : project(m);
      const { x, y, z } = p;
      if (moving) {
        const isBell = m.kind === "jelly",
          swimming =
            m.kind === "hunter" || m.kind === "shoal" || m.kind === "grazer";
        const length =
          widths[m.kind] *
          scale *
          (0.74 + 0.46 * z) *
          (1 + 0.08 * sin(m.id * 355));
        hits.push({ x, y, r: length * 0.47, who: m });
        c.save();
        c.translate(x, y);
        const prev = facing.get(m.id) ?? (m.vx >= 0 ? 1 : -1);
        const dir = abs(m.vx) < 3 ? Math.sign(prev) : m.vx > 0 ? 1 : -1;
        const steer = 1 - Math.exp(-elapsed * 5);
        const yaw = prev + (dir - prev) * steer;
        facing.set(m.id, yaw);
        const target = clip(-Math.atan2(m.vy, abs(m.vx) + 12), -0.55, 0.55);
        const angle = pitch.get(m.id) ?? target;
        pitch.set(m.id, angle + (target - angle) * steer);
        const eating = m.lastMeal >= 0 && g.t - m.lastMeal < 7;
        const bite = eating
          ? sin(((g.t - m.lastMeal + frac) * Math.PI) / 7)
          : 0;
        const size = length / (isBell ? 90 : 195);
        const breadth = 0.24 + 0.76 * abs(yaw);
        const front = swimming ? clip(1.4 - abs(yaw) * 3.3, 0, 1) : 0;
        c.rotate(
          isBell
            ? m.vx * 0.012
            : swimming
              ? angle * yaw
              : -0.06 * sin(t * 3 + m.id),
        );
        c.scale(size, size);
        const light = m === selected ? 1 : 0.8 + 0.2 * z;
        if (front < 1) {
          c.save();
          c.scale(isBell ? 1 : breadth * (yaw >= 0 ? 1 : -1), 1);
          c.globalAlpha = light * (1 - front);
          drawAnimal(c, m, t * beats[m.kind], bite);
          c.restore();
        }
        if (front > 0) {
          c.globalAlpha = light * front;
          headOn(c, m, t * beats[m.kind]);
        }
        c.restore();
        if (eating && m.lastFood) {
          const q = project(m.lastFood),
            progress = (g.t - m.lastMeal + frac) / 7;
          c.strokeStyle = "rgba(255,248,168," + (1 - progress) * 0.85 + ")";
          c.lineWidth = 1.45;
          c.beginPath();
          c.arc(q.x, q.y, 2 + progress * length * 0.22, 0, Math.PI * 2);
          c.stroke();
        }
      } else if ("mass" in m) {
        const root = project({ ...m, y: 0 });
        const len = root.y - y;
        c.save();
        c.globalAlpha =
          selected &&
          selected !== m &&
          selected.z < m.z &&
          abs(project(selected).x - x) < len * 0.45
            ? 0.5
            : 0.94;
        blades(c, x, root.y, len, m.id, t, g.field.u[cell(m)], z);
        c.restore();
        hits.push({ x, y: y + len * 0.29, r: max(18, len * 0.35), who: m });
      } else {
        c.fillStyle =
          m.source === "feed"
            ? "#ffde72"
            : m.source === "bloom"
              ? "#e1ff97"
              : "#d39c69";
        const r = m.source === "feed" ? 3.5 : m.source === "bloom" ? 1.9 : 1.45;
        c.beginPath();
        c.arc(x, y, r * (0.72 + z * 0.5), 0, 2 * Math.PI);
        c.fill();
        if (m.source === "feed") {
          c.fillStyle = "#ffd25643";
          c.beginPath();
          c.arc(x, y, r * 2.1, 0, 2 * Math.PI);
          c.fill();
        }
      }
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "rgba(2,15,57," + 0.56 * (1 - mood) + ")";
    c.fillRect(0, 0, w, h);
    if (mood < 0.76) {
      c.save();
      c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
      c.globalCompositeOperation = "screen";
      const night = 1 - mood / 0.76;
      for (const m of g.movers) {
        if (m.kind !== "jelly") continue;
        const p = interpolate(m);
        const size =
          widths.jelly *
          scale *
          (0.74 + 0.46 * p.z) *
          (1 + 0.08 * sin(m.id * 355));
        const glow = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, size);
        glow.addColorStop(0, "#a984fa85");
        glow.addColorStop(0.4, "#6875ff49");
        glow.addColorStop(1, "#1e9cee00");
        c.globalAlpha = night;
        c.fillStyle = glow;
        c.fillRect(p.x - size, p.y - size, size * 2, size * 2);
        c.save();
        c.translate(p.x, p.y);
        c.rotate(m.vx * 0.012);
        c.scale(size / 90, size / 90);
        drawAnimal(c, m, t * beats.jelly, 0);
        c.restore();
      }
      for (const food of g.snow) {
        if (food.source === "waste") continue;
        const q = project(food);
        c.globalAlpha = night * (0.62 + 0.28 * sin(food.id * 3.51 + t * 1.5));
        c.fillStyle = food.source === "feed" ? "#ffd057" : "#75fff1";
        c.beginPath();
        c.arc(q.x, q.y, 1.7, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha *= 0.18;
        c.beginPath();
        c.arc(q.x, q.y, 4, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263870");
    shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800");
    shade.addColorStop(1, "#00192985");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    const vig = c.createRadialGradient(
      w * 0.5,
      h * 0.44,
      min(w, h) * 0.32,
      w * 0.5,
      h * 0.44,
      Math.hypot(w * 0.54, h * 0.61),
    );
    vig.addColorStop(0, "#001c2d00");
    vig.addColorStop(1, "#001221a3");
    c.fillStyle = vig;
    c.fillRect(0, 0, w, h);
    if (s && selected) {
      const len = "kind" in selected ? widths[selected.kind] * scale : 34;
      const tx = s.x * zoom + ox,
        ty = s.y * zoom + oy;
      c.strokeStyle = "#e2fff4cc";
      c.lineWidth = 1.65;
      const d = "kind" in selected ? max(24, len * zoom * 0.68) : 24;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.arc(tx, ty, d, Math.PI * 0.5 * i + 0.55, Math.PI * 0.5 * i + 1.02);
        c.stroke();
      }
    }
  }
  size();
  return {
    render,
    size,
    pick,
    toWater,
    drag(dx: number) {
      pan = clip(pan - dx / tw, (0.5 * w) / tw, 1 - (0.5 * w) / tw);
    },
    reset() {
      facing.clear();
      pitch.clear();
      pan = 0.5;
    },
  };
}
