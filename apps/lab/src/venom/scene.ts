import { cell, H, L, W, clip, type Point } from "../tidepool/water.ts";
import { type Venom, type VenomBody, type Site } from "./model.ts";
import { drawMorphOrganism } from "../morph/anatomy.ts";
import type { MorphBody } from "../morph/model.ts";
import { blades, landscape, waterlight } from "../shallows/habitat.ts";

const { abs, cos, max, min, sin, PI } = Math;

function asMorphView(b: VenomBody): MorphBody {
  return { ...b, physGeom: b.geom, lastPhotons: 0, lastDivide: -1, offspring: 0 };
}

export function venomAquarium(glass: HTMLCanvasElement) {
  const c = glass.getContext("2d", { alpha: false })!;
  let w = 0, h = 0, tw = 0, dpr = 1, terrain: HTMLCanvasElement;
  let parallax = 0, ox = 0, oy = 0, mood = 1;

  function size() {
    w = glass.clientWidth; h = glass.clientHeight;
    tw = max(w, h * 1.18);
    dpr = min(2, globalThis.devicePixelRatio || 1, 2200 / max(1, tw));
    glass.width = Math.round(w * dpr); glass.height = Math.round(h * dpr);
    terrain = landscape(tw, h, dpr);
    ox = (w - tw) * 0.5; oy = 0;
  }

  function project(p: Point) {
    const z = p.z / L;
    return {
      x: tw * (0.5 + (p.x / W - 0.5) * (0.91 + 0.16 * z) + parallax * (z - 0.5)),
      y: h * (0.78 + 0.16 * z - (p.y / H) * (0.69 + 0.14 * z)),
      z,
    };
  }

  function render(v: Venom, frac: number, dt: number) {
    const t = (v.t + frac) / 12;
    const sun = clip(v.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    parallax = 0.012 * sin(t * 0.13);

    c.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood);

    const scale = min(tw, h * 2.05);
    const drawList: Array<VenomBody | Site | (typeof v.snow)[number]> = [...v.sites, ...v.snow, ...v.bodies];
    drawList.sort((a, b) => a.z - b.z);

    for (const m of drawList) {
      if ("genome" in m) {
        const p = project({ x: m.x + frac * m.vx, y: m.y + frac * m.vy, z: m.z + frac * m.vz });
        const ds = 0.00058 * scale * (0.74 + 0.46 * p.z);
        const cosYaw = cos(m.yaw);
        const breadth = 0.45 + 0.55 * abs(cosYaw);
        const eating = m.lastMeal >= 0 && v.t - m.lastMeal < 8;
        const bite = eating ? sin(((v.t - m.lastMeal + frac) * PI) / 8) : 0;
        // Aposematic chemical aura scaled strictly by real toxinLoad and tinted by toxinKey
        if (m.genome.toxinLoad >= 3) {
          const hue = (m.genome.toxinKey * 1.40625) % 360;
          const auraR = (7 + m.mass * 0.4) * (0.74 + 0.46 * p.z);
          c.strokeStyle = `hsla(${hue.toFixed(0)}, 85%, 68%, ${(0.12 + m.genome.toxinLoad * 0.055).toFixed(2)})`;
          c.lineWidth = 1.4;
          c.beginPath();
          c.arc(p.x, p.y, auraR, 0, PI * 2);
          c.stroke();
        }
        c.save();
        c.translate(p.x, p.y);
        c.rotate(-m.pitch * cosYaw);
        c.scale(ds * breadth * (cosYaw >= 0 ? 1 : -1), ds);
        c.globalAlpha = 0.82 + 0.18 * p.z;
        drawMorphOrganism(c, asMorphView(m), t, bite, m.geom, {});
        c.restore();

        // Recorded chemical spit/recoil flash
        if (m.lastSpit >= 0 && v.t - m.lastSpit < 10) {
          const prog = (v.t - m.lastSpit + frac) / 10;
          c.strokeStyle = `rgba(255, 112, 214, ${((1 - prog) * 0.90).toFixed(3)})`;
          c.lineWidth = 2.0;
          c.beginPath();
          c.arc(p.x, p.y, 8 + prog * 18, 0, PI * 2);
          c.stroke();
        }
      } else if ("capacity" in m) {
        const p = project(m), root = project({ ...m, y: 0 }), len = root.y - p.y;
        c.save(); c.globalAlpha = 0.94;
        blades(c, p.x, root.y, len, m.id, t, v.field.u[cell(m)], p.z);
        c.restore();
      } else {
        const p = project(m);
        c.fillStyle = m.source === "carcass" ? "#ffd5b0" : "#c9925c";
        c.beginPath();
        c.arc(p.x, p.y, (m.source === "carcass" ? 2.1 : 1.5) * (0.72 + p.z * 0.48), 0, PI * 2);
        c.fill();
      }
    }
  }

  size();
  return { size, render };
}
