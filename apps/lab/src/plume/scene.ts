import { cell, H, L, W, clip, type Point } from "../tidepool/water";
import { type Plume, type PlumeBody, type Site } from "./model";
import { drawMorphOrganism } from "../morph/anatomy";
import type { MorphBody } from "../morph/model";
import { blades, landscape, waterlight } from "../shallows/habitat";

const { abs, cos, max, min, sin, PI } = Math;

export type Resident = PlumeBody | Site;

function asMorphView(b: PlumeBody): MorphBody {
  return { ...b, physGeom: b.geom };
}

export function plumeAquarium(glass: HTMLCanvasElement) {
  const c = glass.getContext("2d", { alpha: false })!;
  let w = 0, h = 0, tw = 0, dpr = 1, terrain: HTMLCanvasElement;
  let parallax = 0, zoom = 1, ox = 0, oy = 0, pan = 0.5;
  let mood = 1;
  let showOverlay = false;

  type Hit = { x: number; y: number; r: number; who: Resident };
  let hits: Hit[] = [];

  function size() {
    w = glass.clientWidth;
    h = glass.clientHeight;
    tw = max(w, h * 1.18);
    dpr = min(2, globalThis.devicePixelRatio || 1, 2200 / max(1, tw));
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
      x: tw * (0.5 + (p.x / W - 0.5) * (0.91 + 0.16 * z) + parallax * (z - 0.5)),
      y: h * (0.78 + 0.16 * z - (p.y / H) * (0.69 + 0.14 * z)),
      z,
    };
  }

  function toWater(x: number, y: number) {
    const z = 0.6;
    return {
      x: Math.round((((x - ox) / zoom / tw - 0.5 - parallax * (z - 0.5)) / (0.91 + 0.16 * z) + 0.5) * W),
      y: Math.round(((0.78 + 0.16 * z - (y - oy) / zoom / h) / (0.69 + 0.14 * z)) * H),
      z: Math.round(z * L),
    };
  }

  function pick(x: number, y: number) {
    let best: Resident | undefined;
    let cost = Infinity;
    for (const a of hits) {
      const d = Math.hypot(x - (a.x * zoom + ox), y - (a.y * zoom + oy));
      if (d < max(20, a.r * zoom) && d < cost) {
        best = a.who;
        cost = d;
      }
    }
    return best;
  }

  function bodyVisualScale(scale: number, z: number) {
    return 0.00058 * scale * (0.74 + 0.46 * z);
  }

  function render(g: Plume, selected: Resident | undefined, frac: number, dt: number) {
    const t = (g.t + frac) / 12;
    const sun = clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    parallax = 0.012 * sin(t * 0.13);

    const interpolate = (b: PlumeBody) =>
      project({ x: b.x + frac * b.vx, y: b.y + frac * b.vy, z: b.z + frac * b.vz });

    const s = selected ? ("genome" in selected ? interpolate(selected) : project(selected)) : undefined;
    zoom += ((s ? 1.85 : 1) - zoom) * relax;
    const px = s?.x ?? tw * pan;
    const py = s?.y ?? h * 0.5;
    ox += (clip(w * 0.5 - zoom * px, w - tw * zoom, 0) - ox) * relax;
    oy += (clip(h * (s?.y && s.y > h * 0.64 ? 0.52 : 0.46) - py * zoom, h - h * zoom, 0) - oy) * relax;
    ox = clip(ox, w - tw * zoom, 0);
    oy = clip(oy, h - h * zoom, 0);

    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, g.patchy ? mood * 0.55 : mood);

    // Render shifting sunlit oasis shafts directly from actual continuous shaft coordinates
    if (g.patchy && mood > 0.05) {
      c.save();
      c.globalCompositeOperation = "lighter";
      const shafts = g.getShafts();
      for (const sh of shafts) {
        const top = project({ x: sh.x, y: H, z: sh.z });
        const bot = project({ x: sh.x, y: 0, z: sh.z });
        const halfW = (sh.sigma / W) * tw * (0.82 + 0.25 * top.z);
        const grad = c.createLinearGradient(top.x, top.y, bot.x, bot.y);
        grad.addColorStop(0, `rgba(148, 244, 240, ${(0.24 * mood).toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(96, 212, 224, ${(0.11 * mood).toFixed(3)})`);
        grad.addColorStop(1, "rgba(64, 180, 200, 0)");
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(top.x - halfW * 0.65, 0);
        c.lineTo(top.x + halfW * 0.65, 0);
        c.lineTo(bot.x + halfW * 1.15, bot.y);
        c.lineTo(bot.x - halfW * 1.15, bot.y);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    const scale = min(tw, h * 2.05);

    // Faint overlapping chemical plume wisps from actual emitters (including spent waste — never target-specific halos!)
    c.save();
    for (let i = 0; i < g.snow.length; i += 2) {
      const m = g.snow[i];
      const ci = cell(m);
      const p = project({
        x: clip(m.x + g.field.u[ci] * 4, 0, W - 1),
        y: clip(m.y + g.field.v[ci] * 2, 0, H - 1),
        z: clip(m.z + g.field.w[ci] * 4, 0, L - 1),
      });
      const r = (m.source === "carcass" || m.source === "feed" ? 26 : 16) * (0.7 + 0.4 * p.z);
      const alpha = showOverlay ? 0.14 : 0.055;
      const gRad = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gRad.addColorStop(0, `rgba(255, 224, 146, ${alpha})`);
      gRad.addColorStop(1, "rgba(255, 224, 146, 0)");
      c.fillStyle = gRad;
      c.beginPath();
      c.arc(p.x, p.y, r, 0, PI * 2);
      c.fill();
    }
    c.restore();

    for (const b of g.bodies) {
      const p = project({ x: b.x + frac * b.vx, y: 0, z: b.z + frac * b.vz });
      const r = 34 * bodyVisualScale(scale, p.z) * (0.7 + 0.08 * b.geom.segCount);
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.13, 0, 0, PI * 2);
      c.fillStyle = `rgba(0,24,40,${(0.22 * (1 - b.y / H) ** 2).toFixed(3)})`;
      c.fill();
    }

    hits = [];
    const drawList: Array<Site | PlumeBody | (typeof g.snow)[number]> = [
      ...g.sites,
      ...g.snow,
      ...g.bodies,
    ];
    drawList.sort((a, b) => a.z - b.z);

    for (const m of drawList) {
      if ("genome" in m) {
        const p = interpolate(m);
        const { x, y, z } = p;
        const ds = bodyVisualScale(scale, z);
        const hitR = max(14, ds * 44 * (0.7 + 0.07 * m.geom.segCount));
        hits.push({ x, y, r: hitR, who: m });

        const simYaw = m.yaw + frac * m.vyaw;
        const simPitch = m.pitch + frac * m.vpitch;
        const cosYaw = cos(simYaw);
        const breadth = 0.32 + 0.68 * abs(cosYaw);
        const eating = m.lastMeal >= 0 && g.t - m.lastMeal < 8;
        const bite = eating ? sin(((g.t - m.lastMeal + frac) * PI) / 8) : 0;
        const alphaBase = m === selected ? 1 : 0.82 + 0.18 * z;
        const lineageHue = showOverlay ? (m.founderId * 137.508) % 360 : undefined;

        c.save();
        c.translate(x, y);
        c.rotate(-simPitch * cosYaw);
        c.scale(ds * breadth * (cosYaw >= 0 ? 1 : -1), ds);
        c.globalAlpha = alphaBase;
        drawMorphOrganism(c, asMorphView(m), t, bite, m.geom, { lineageHue });
        // Physical whiskers strictly proportional to whiskerLen
        if (m.genome.whiskerLen > 0) {
          const wl = 12 + m.genome.whiskerLen * 8.5;
          c.strokeStyle = "rgba(184, 248, 255, 0.56)";
          c.lineWidth = 1.3;
          c.beginPath();
          c.moveTo(16, -2);
          c.quadraticCurveTo(16 + wl * 0.5, -wl * 0.45, 16 + wl, -wl * 0.34);
          c.moveTo(16, 2);
          c.quadraticCurveTo(16 + wl * 0.5, wl * 0.45, 16 + wl, wl * 0.34);
          c.stroke();
        }
        c.restore();

        if (eating && m.lastFood) {
          const q = project(m.lastFood);
          const prog = (g.t - m.lastMeal + frac) / 8;
          c.strokeStyle =
            m.lastFood.origin === "prey"
              ? `rgba(255,152,132,${((1 - prog) * 0.92).toFixed(3)})`
              : `rgba(255,248,168,${((1 - prog) * 0.85).toFixed(3)})`;
          c.lineWidth = m.lastFood.origin === "prey" ? 2.0 : 1.4;
          c.beginPath();
          c.arc(q.x, q.y, 2 + prog * 14, 0, PI * 2);
          c.stroke();
        }
      } else if ("capacity" in m) {
        const p = project(m);
        const root = project({ ...m, y: 0 });
        const len = root.y - p.y;
        c.save();
        c.globalAlpha = 0.94;
        blades(c, p.x, root.y, len, m.id, t, g.field.u[cell(m)], p.z);
        c.restore();
        hits.push({ x: p.x, y: p.y + len * 0.28, r: max(18, len * 0.34), who: m });
      } else {
        const p = project(m);
        const fill =
          m.source === "feed"
            ? "#ffde72"
            : m.source === "carcass"
              ? "#ffd5b0"
              : m.energy === 0
                ? "rgba(155,152,132,0.5)"
                : "#c9925c";
        const r = m.source === "feed" ? 3.2 : m.source === "carcass" ? 2.1 : 1.5;
        c.fillStyle = fill;
        c.beginPath();
        c.arc(p.x, p.y, r * (0.72 + p.z * 0.48), 0, PI * 2);
        c.fill();
      }
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = `rgba(2,15,57,${(0.58 * (1 - mood)).toFixed(3)})`;
    c.fillRect(0, 0, w, h);

    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263868");
    shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800");
    shade.addColorStop(1, "#00192980");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);

    if (s && selected) {
      const tx = s.x * zoom + ox;
      const ty = s.y * zoom + oy;
      c.strokeStyle = "#e2fff4cc";
      c.lineWidth = 1.65;
      const d = 30;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.arc(tx, ty, d, PI * 0.5 * i + 0.55, PI * 0.5 * i + 1.02);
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
    setOverlay(on: boolean) { showOverlay = on; },
    get overlay() { return showOverlay; },
    drag(dx: number) { pan = clip(pan - dx / tw, (0.5 * w) / tw, 1 - (0.5 * w) / tw); },
    reset() { pan = 0.5; },
  };
}
