import { cell, H, L, W, clip, type Point } from "../tidepool/water";
import { type Burrow, type BurrowBody, type Site } from "./model";
import { drawMorphOrganism } from "../morph/anatomy";
import type { MorphBody } from "../morph/model";
import { blades, landscape, waterlight } from "../shallows/habitat";

const { abs, cos, max, min, sin, PI } = Math;

export type Resident = BurrowBody | Site;

function asMorphView(b: BurrowBody): MorphBody {
  return { ...b, physGeom: b.geom };
}

export function burrowAquarium(glass: HTMLCanvasElement) {
  const c = glass.getContext("2d", { alpha: false })!;
  let w = 0, h = 0, tw = 0, dpr = 1, terrain: HTMLCanvasElement;
  let parallax = 0, zoom = 1, ox = 0, oy = 0, pan = 0.5;
  let mood = 1, stormBlend = 0, showOverlay = false;

  type Hit = { x: number; y: number; r: number; who: Resident };
  let hits: Hit[] = [];

  function size() {
    w = glass.clientWidth; h = glass.clientHeight;
    tw = max(w, h * 1.18);
    dpr = min(2, globalThis.devicePixelRatio || 1, 2200 / max(1, tw));
    glass.width = Math.round(w * dpr); glass.height = Math.round(h * dpr);
    terrain = landscape(tw, h, dpr);
    ox = (w - tw) * 0.5; oy = 0; zoom = 1;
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
    let best: Resident | undefined, cost = Infinity;
    for (const a of hits) {
      const d = Math.hypot(x - (a.x * zoom + ox), y - (a.y * zoom + oy));
      if (d < max(20, a.r * zoom) && d < cost) { best = a.who; cost = d; }
    }
    return best;
  }

  function bodyVisualScale(scale: number, z: number) {
    return 0.00058 * scale * (0.74 + 0.46 * z);
  }

  /** Render actual conserved calcified arches & dark aperture openings scaled strictly to mass and rPore. */
  function drawBurrowArches(g: Burrow) {
    if (g.mode === "ghost_reef") return; // ghost deposits are mechanically inert & visually absent
    for (const bm of g.burrows) {
      if (bm.mass <= 0) continue;
      const base = project({ x: bm.x, y: 0, z: bm.z });
      const top = project({ x: bm.x, y: min(360, bm.mass * 10 + 36), z: bm.z });
      const mh = max(8, base.y - top.y);
      const mw = (14 + min(26, bm.mass * 0.72)) * (0.75 + 0.4 * base.z);
      c.save();
      const grad = c.createLinearGradient(base.x, top.y, base.x, base.y);
      grad.addColorStop(0, "rgba(196, 232, 218, 0.94)");
      grad.addColorStop(0.45, "rgba(168, 178, 166, 0.94)");
      grad.addColorStop(1, "rgba(74, 88, 92, 0.96)");
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(base.x - mw, base.y + 2);
      c.quadraticCurveTo(base.x - mw * 0.85, top.y, base.x, top.y - mh * 0.12);
      c.quadraticCurveTo(base.x + mw * 0.85, top.y, base.x + mw, base.y + 2);
      c.closePath();
      c.fill();
      c.strokeStyle = bm.occupants.length > 0 ? "rgba(154, 255, 224, 0.72)" : "rgba(218, 245, 236, 0.36)";
      c.lineWidth = bm.occupants.length > 0 ? 1.5 : 1.0;
      c.stroke();

      // Actual aperture cavity opening proportional to rPore when shelter-capable (mass >= 8)
      if (bm.mass >= 8) {
        const poreW = clip((bm.rPore / 180) * mw * 0.56, 3.5, mw * 0.55);
        const poreH = min(mh * 0.56, poreW * 1.1);
        c.fillStyle = "rgba(4, 18, 28, 0.88)";
        c.beginPath();
        c.ellipse(base.x, base.y - poreH * 0.45, poreW, poreH, 0, PI, 0);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
  }

  function render(g: Burrow, selected: Resident | undefined, frac: number, dt: number) {
    const t = (g.t + frac) / 12;
    const sun = clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    stormBlend += ((g.isStormActive() ? 1 : 0) - stormBlend) * relax;
    parallax = 0.012 * sin(t * 0.13);

    const interpolate = (b: BurrowBody) =>
      project({ x: b.x + frac * b.vx, y: b.y + frac * b.vy, z: b.z + frac * b.vz });

    const s = selected ? ("genome" in selected ? interpolate(selected) : project(selected)) : undefined;
    zoom += ((s ? 1.85 : 1) - zoom) * relax;
    const px = s?.x ?? tw * pan, py = s?.y ?? h * 0.5;
    ox += (clip(w * 0.5 - zoom * px, w - tw * zoom, 0) - ox) * relax;
    oy += (clip(h * (s?.y && s.y > h * 0.64 ? 0.52 : 0.46) - py * zoom, h - h * zoom, 0) - oy) * relax;
    ox = clip(ox, w - tw * zoom, 0); oy = clip(oy, h - h * zoom, 0);

    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood * (1 - 0.25 * stormBlend));

    const scale = min(tw, h * 2.05);
    drawBurrowArches(g);

    for (const b of g.bodies) {
      const p = project({ x: b.x + frac * b.vx, y: 0, z: b.z + frac * b.vz });
      const r = 34 * bodyVisualScale(scale, p.z) * (0.7 + 0.08 * b.geom.segCount);
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.13, 0, 0, PI * 2);
      c.fillStyle = `rgba(0,24,40,${(0.22 * (1 - b.y / H) ** 2).toFixed(3)})`;
      c.fill();
    }

    hits = [];
    const drawList: Array<Site | BurrowBody | (typeof g.snow)[number]> = [...g.sites, ...g.snow, ...g.bodies];
    drawList.sort((a, b) => a.z - b.z);

    for (const m of drawList) {
      if ("genome" in m) {
        const p = interpolate(m);
        const { x, y, z } = p;
        const ds = bodyVisualScale(scale, z);
        const hitR = max(14, ds * 44 * (0.7 + 0.07 * m.geom.segCount));
        hits.push({ x, y, r: hitR, who: m });

        const simYaw = m.yaw + frac * m.vyaw, simPitch = m.pitch + frac * m.vpitch;
        const cosYaw = cos(simYaw), breadth = 0.32 + 0.68 * abs(cosYaw);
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
        c.restore();

        if (showOverlay && m.tuckedSlot >= 0) {
          c.strokeStyle = "rgba(148, 255, 224, 0.78)";
          c.lineWidth = 1.4;
          c.beginPath();
          c.arc(x, y, hitR * 0.7, 0, PI * 2);
          c.stroke();
        }
      } else if ("capacity" in m) {
        const p = project(m), root = project({ ...m, y: 0 }), len = root.y - p.y;
        c.save(); c.globalAlpha = 0.94;
        blades(c, p.x, root.y, len, m.id, t, g.field.u[cell(m)] + (g.isStormActive() ? 80 : 0), p.z);
        c.restore();
        hits.push({ x: p.x, y: p.y + len * 0.28, r: max(18, len * 0.34), who: m });
      } else {
        const p = project(m);
        c.fillStyle = m.source === "feed" ? "#ffde72" : m.source === "carcass" ? "#ffd5b0" : m.energy === 0 ? "rgba(155,152,132,0.5)" : "#c9925c";
        c.beginPath();
        c.arc(p.x, p.y, (m.source === "feed" ? 3.2 : m.source === "carcass" ? 2.1 : 1.5) * (0.72 + p.z * 0.48), 0, PI * 2);
        c.fill();
      }
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = `rgba(2,15,57,${(0.56 * (1 - mood)).toFixed(3)})`;
    c.fillRect(0, 0, w, h);
    if (stormBlend > 0.01) {
      c.fillStyle = `rgba(20, 68, 82, ${(0.20 * stormBlend).toFixed(3)})`;
      c.fillRect(0, 0, w, h);
    }
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263868"); shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800"); shade.addColorStop(1, "#00192980");
    c.fillStyle = shade; c.fillRect(0, 0, w, h);

    if (s && selected) {
      const tx = s.x * zoom + ox, ty = s.y * zoom + oy;
      c.strokeStyle = "#e2fff4cc"; c.lineWidth = 1.65;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(tx, ty, 30, PI * 0.5 * i + 0.55, PI * 0.5 * i + 1.02); c.stroke(); }
    }
  }

  size();
  return {
    render, size, pick, toWater,
    setOverlay(on: boolean) { showOverlay = on; },
    get overlay() { return showOverlay; },
    drag(dx: number) { pan = clip(pan - dx / tw, (0.5 * w) / tw, 1 - (0.5 * w) / tw); },
    reset() { pan = 0.5; },
  };
}
