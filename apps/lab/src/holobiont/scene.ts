import { cell, H, L, W, X, Z, clip, type Point } from "../tidepool/water.ts";
import { type HoloBody, type HolobiontWorld } from "./model.ts";
import { drawMorphOrganism } from "../morph/anatomy.ts";
import type { MorphBody } from "../morph/model.ts";
import { blades, landscape, waterlight } from "../shallows/habitat.ts";

const { abs, cos, max, min, sin, PI } = Math;
function asMorphView(b: HoloBody): MorphBody { return { ...b, physGeom: b.geom }; }

export function holobiontAquarium(glass: HTMLCanvasElement) {
  const c = glass.getContext("2d", { alpha: false })!;
  let w = 0, h = 0, tw = 0, dpr = 1, terrain: HTMLCanvasElement;
  let mood = 1, stormBlend = 0;

  function size() {
    w = glass.clientWidth; h = glass.clientHeight;
    tw = max(w, h * 1.18);
    dpr = min(2, globalThis.devicePixelRatio || 1, 2200 / max(1, tw));
    glass.width = Math.round(w * dpr); glass.height = Math.round(h * dpr);
    terrain = landscape(tw, h, dpr);
  }

  function project(p: Point) {
    const z = p.z / L;
    return {
      x: tw * (0.5 + (p.x / W - 0.5) * (0.91 + 0.16 * z)),
      y: h * (0.78 + 0.16 * z - (p.y / H) * (0.69 + 0.14 * z)),
      z,
    };
  }

  function bodyVisualScale(scale: number, z: number) { return 0.00058 * scale * (0.74 + 0.46 * z); }

  function render(g: HolobiontWorld, dt: number) {
    if (!w) size();
    const t = g.t / 12;
    stormBlend += ((g.isStorm ? 1 : 0) - stormBlend) * min(1, dt * 3);
    mood += (0.9 - mood) * min(1, dt * 2);

    const ox = (w - tw) * 0.5;
    c.setTransform(dpr, 0, 0, dpr, ox * dpr, 0);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood * (1 - 0.25 * stormBlend));

    // Biofilm ECM glow
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const m = g.ecmMass[x + X * z];
        if (m <= 0) continue;
        const p = project({ x: (x + 0.5) * 512, y: 0, z: (z + 0.5) * 512 });
        const rx = (34 + min(36, m * 1.1)) * (0.75 + 0.4 * p.z);
        const ry = (8 + min(14, m * 0.4)) * (0.75 + 0.4 * p.z);
        c.save();
        const grad = c.createRadialGradient(p.x, p.y, rx * 0.1, p.x, p.y, rx);
        grad.addColorStop(0, "rgba(92, 242, 198, 0.42)");
        grad.addColorStop(1, "rgba(24, 96, 92, 0)");
        c.fillStyle = grad;
        c.beginPath(); c.ellipse(p.x, p.y, rx, ry, 0, 0, PI * 2); c.fill();
        c.restore();
      }
    }

    // Calcified micro-shelters
    for (const bm of g.mounds) {
      if (bm.mass <= 0) continue;
      const base = project({ x: bm.x, y: 0, z: bm.z });
      const top = project({ x: bm.x, y: min(360, bm.mass * 10 + 28), z: bm.z });
      const mh = max(7, base.y - top.y);
      const mw = (11 + min(24, bm.mass * 0.65)) * (0.75 + 0.4 * base.z);
      c.save();
      c.fillStyle = "rgba(182, 214, 198, 0.9)";
      c.beginPath();
      c.moveTo(base.x - mw, base.y + 2);
      c.quadraticCurveTo(base.x - mw * 0.85, top.y, base.x, top.y - mh * 0.12);
      c.quadraticCurveTo(base.x + mw * 0.85, top.y, base.x + mw, base.y + 2);
      c.closePath(); c.fill();
      if (bm.mass >= 8) {
        const poreW = clip((bm.rPore / 180) * mw * 0.56, 3.2, mw * 0.55);
        c.fillStyle = "rgba(4, 18, 28, 0.88)";
        c.beginPath(); c.ellipse(base.x, base.y - poreW * 0.45, poreW, poreW * 0.9, 0, PI, 0); c.fill();
      }
      c.restore();
    }

    const scale = min(tw, h * 2.05);
    const byId = new Map<number, HoloBody>();
    for (const b of g.bodies) byId.set(b.id, b);

    const drawList: Array<typeof g.sites[number] | HoloBody | typeof g.snow[number]> = [...g.sites, ...g.snow, ...g.bodies];
    drawList.sort((a, b) => a.z - b.z);

    for (const m of drawList) {
      if ("genome" in m) {
        const p = project(m);
        const ds = bodyVisualScale(scale, p.z);
        if (m.residents.length > 0) {
          c.save();
          const rad = (14 + m.mass * 1.15) * (0.75 + 0.4 * p.z);
          const grad = c.createRadialGradient(p.x, p.y, rad * 0.2, p.x, p.y, rad);
          grad.addColorStop(0, "rgba(128, 255, 224, 0.28)");
          grad.addColorStop(1, "rgba(40, 180, 195, 0)");
          c.fillStyle = grad; c.beginPath(); c.arc(p.x, p.y, rad, 0, PI * 2); c.fill();
          c.restore();
        }
        if (m.hostId !== -1) {
          const host = byId.get(m.hostId);
          if (host) {
            const hp = project(host);
            c.save();
            c.strokeStyle = g.t - m.lastFluxTick < 24 ? "rgba(255, 224, 120, 0.88)" : "rgba(120, 245, 206, 0.52)";
            c.lineWidth = 1.4; c.beginPath(); c.moveTo(hp.x, hp.y); c.lineTo(p.x, p.y); c.stroke();
            c.restore();
          }
        }
        const cosYaw = cos(m.yaw), breadth = 0.32 + 0.68 * abs(cosYaw);
        const eating = m.lastMeal >= 0 && g.t - m.lastMeal < 8;
        const bite = eating ? sin(((g.t - m.lastMeal) * PI) / 8) : 0;
        c.save();
        c.translate(p.x, p.y); c.rotate(-m.pitch * cosYaw); c.scale(ds * breadth * (cosYaw >= 0 ? 1 : -1), ds);
        c.globalAlpha = 0.84 + 0.16 * p.z;
        drawMorphOrganism(c, asMorphView(m), t, bite, m.geom, {});
        c.restore();
      } else if ("capacity" in m) {
        const p = project(m), root = project({ ...m, y: 0 }), len = root.y - p.y;
        c.save(); c.globalAlpha = 0.94;
        blades(c, p.x, root.y, len, m.id, t, g.field.u[cell(m)] + (g.isStorm ? 80 : 0), p.z);
        c.restore();
      } else {
        const p = project(m);
        c.fillStyle = m.source === "feed" ? "#ffde72" : m.source === "carcass" ? "#ffd5b0" : "#c9925c";
        c.beginPath(); c.arc(p.x, p.y, (m.source === "feed" ? 3.0 : 1.9) * (0.72 + p.z * 0.48), 0, PI * 2); c.fill();
      }
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263868"); shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800"); shade.addColorStop(1, "#00192980");
    c.fillStyle = shade; c.fillRect(0, 0, w, h);
  }

  size();
  return { size, render };
}
