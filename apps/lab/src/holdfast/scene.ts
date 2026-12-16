import { cell, H, L, W, clip, type Point } from "../tidepool/water.ts";
import { type HoldfastWorld, type HoldfastBody } from "./model.ts";
import { drawMorphOrganism } from "../morph/anatomy.ts";
import type { MorphBody } from "../morph/model.ts";
import { blades, landscape, waterlight } from "../shallows/habitat.ts";

const { abs, cos, max, min, sin, PI } = Math;

function asMorphView(b: HoldfastBody): MorphBody {
  return { ...b, physGeom: b.geom };
}

export function holdfastAquarium(glass: HTMLCanvasElement) {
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

  function bodyVisualScale(scale: number, z: number) {
    return 0.00058 * scale * (0.74 + 0.46 * z);
  }

  function drawMounds(g: HoldfastWorld) {
    const isGhost = g.mode === "ghost_reef";
    for (const bm of g.mounds) {
      if (bm.mass <= 0) continue;
      const base = project({ x: bm.x, y: 0, z: bm.z });
      const top = project({ x: bm.x, y: min(380, bm.mass * 11 + 28), z: bm.z });
      const mh = max(7, base.y - top.y);
      const mw = (11 + min(24, bm.mass * 0.65)) * (0.75 + 0.4 * base.z);
      c.save();
      if (isGhost) c.globalAlpha = 0.28;
      const grad = c.createLinearGradient(base.x, top.y, base.x, base.y);
      grad.addColorStop(0, bm.mass >= 8 ? "rgba(210, 245, 226, 0.96)" : "rgba(154, 194, 186, 0.78)");
      grad.addColorStop(0.5, "rgba(148, 174, 162, 0.94)");
      grad.addColorStop(1, "rgba(62, 82, 88, 0.96)");
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(base.x - mw, base.y + 2);
      c.quadraticCurveTo(base.x - mw * 0.85, top.y, base.x, top.y - mh * 0.12);
      c.quadraticCurveTo(base.x + mw * 0.85, top.y, base.x + mw, base.y + 2);
      c.closePath();
      c.fill();
      c.strokeStyle = bm.occupants > 0 ? "rgba(255, 222, 130, 0.85)" : "rgba(218, 245, 236, 0.34)";
      c.lineWidth = bm.occupants > 0 ? 1.6 : 0.9;
      c.stroke();

      if (!isGhost && bm.mass >= 8) {
        const poreW = clip((bm.rPore / 180) * mw * 0.56, 3.2, mw * 0.55);
        const poreH = min(mh * 0.54, poreW * 1.1);
        c.fillStyle = "rgba(4, 18, 28, 0.88)";
        c.beginPath();
        c.ellipse(base.x, base.y - poreH * 0.45, poreW, poreH, 0, PI, 0);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
  }

  function render(g: HoldfastWorld, dt: number) {
    if (!w) size();
    const t = g.t / 12;
    stormBlend += ((g.isStorm ? 1 : 0) - stormBlend) * min(1, dt * 3);
    mood += (0.9 - mood) * min(1, dt * 2);

    const ox = (w - tw) * 0.5;
    c.setTransform(dpr, 0, 0, dpr, ox * dpr, 0);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood * (1 - 0.25 * stormBlend));

    const scale = min(tw, h * 2.05);
    drawMounds(g);

    const drawList: Array<typeof g.sites[number] | HoldfastBody | typeof g.snow[number]> = [...g.sites, ...g.snow, ...g.bodies];
    drawList.sort((a, b) => a.z - b.z);

    for (const m of drawList) {
      if ("genome" in m) {
        const p = project(m);
        const ds = bodyVisualScale(scale, p.z);
        if (m.anchoredSlot >= 0) {
          const bm = g.mounds[m.anchoredSlot];
          const mp = project({ x: bm.x, y: 12, z: bm.z });
          c.save();
          c.strokeStyle = "rgba(255, 224, 128, 0.78)";
          c.lineWidth = 2.0;
          c.beginPath();
          c.moveTo(p.x, p.y + 4);
          c.lineTo(mp.x, mp.y);
          c.stroke();
          c.restore();
        }
        const cosYaw = cos(m.yaw), breadth = 0.32 + 0.68 * abs(cosYaw);
        const eating = m.lastMeal >= 0 && g.t - m.lastMeal < 8;
        const bite = eating ? sin(((g.t - m.lastMeal) * PI) / 8) : 0;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(-m.pitch * cosYaw);
        c.scale(ds * breadth * (cosYaw >= 0 ? 1 : -1), ds);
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
        c.beginPath();
        c.arc(p.x, p.y, (m.source === "feed" ? 3.0 : 1.9) * (0.72 + p.z * 0.48), 0, PI * 2);
        c.fill();
      }
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (stormBlend > 0.04) {
      c.fillStyle = `rgba(180, 232, 245, ${0.14 * stormBlend})`;
      c.fillRect(0, 0, w, h);
    }
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263868"); shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800"); shade.addColorStop(1, "#00192980");
    c.fillStyle = shade; c.fillRect(0, 0, w, h);
  }

  size();
  return { size, render };
}
