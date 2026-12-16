import { cell, H, L, W, clip, type Point } from "../tidepool/water.ts";
import { type Biosphere, type BiosphereBody, type Site } from "./model.ts";
import { drawMorphOrganism } from "../morph/anatomy.ts";
import type { MorphBody } from "../morph/model.ts";
import { blades, landscape, waterlight } from "../shallows/habitat.ts";

const { abs, cos, max, min, sin, PI } = Math;

function asMorphView(b: BiosphereBody): MorphBody {
  return { ...b, physGeom: b.geom, lastPhotons: 0, lastDivide: -1, offspring: 0 };
}

export function biosphereAquarium(glass: HTMLCanvasElement) {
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

  function render(bio: Biosphere, frac: number, dt: number) {
    const t = (bio.t + frac) / 12;
    const sun = clip(bio.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    parallax = 0.012 * sin(t * 0.13);

    c.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood);

    const scale = min(tw, h * 2.05);
    const byId = new Map<number, BiosphereBody>();
    for (const b of bio.bodies) byId.set(b.id, b);

    // Live symbiotic partner tethers
    c.save();
    for (const lk of bio.partners) {
      const a = byId.get(lk.aId), b = byId.get(lk.bId);
      if (!a || !b) continue;
      const pa = project({ x: a.x + frac * a.vx, y: a.y + frac * a.vy, z: a.z + frac * a.vz });
      const pb = project({ x: b.x + frac * b.vx, y: b.y + frac * b.vy, z: b.z + frac * b.vz });
      const activeFlux = lk.lastFluxTick >= 0 && bio.t - lk.lastFluxTick <= 16;
      c.strokeStyle = activeFlux ? "rgba(128, 255, 206, 0.85)" : "rgba(180, 232, 240, 0.40)";
      c.lineWidth = activeFlux ? 2.2 : 1.3;
      c.beginPath(); c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); c.stroke();
    }
    c.restore();

    const drawList: Array<BiosphereBody | Site | (typeof bio.snow)[number]> = [...bio.sites, ...bio.snow, ...bio.bodies];
    drawList.sort((a, b) => a.z - b.z);

    for (const m of drawList) {
      if ("genome" in m) {
        const p = project({ x: m.x + frac * m.vx, y: m.y + frac * m.vy, z: m.z + frac * m.vz });
        const sc = 0.74 + 0.46 * p.z;
        const ds = 0.00058 * scale * sc;
        const cosYaw = cos(m.yaw);
        const breadth = 0.45 + 0.55 * abs(cosYaw);
        const eating = m.lastMeal >= 0 && bio.t - m.lastMeal < 8;
        const bite = eating ? sin(((bio.t - m.lastMeal + frac) * PI) / 8) : 0;

        if (m.genome.act.leg > 0) {
          const nLegs = min(4, Math.ceil(m.genome.act.leg * 0.75));
          const legLen = (4 + m.genome.act.leg * 1.5) * sc;
          c.strokeStyle = m.legStepping ? "rgba(255, 214, 118, 0.85)" : "rgba(182, 198, 206, 0.45)";
          c.lineWidth = Math.max(1.0, 1.3 * sc);
          for (let k = 0; k < nLegs; k++) {
            const oxLeg = (k - (nLegs - 1) * 0.5) * 4.2 * sc;
            const swing = m.legStepping ? sin(bio.t * 0.9 + k * 2.1) * 3.2 * sc : 0;
            c.beginPath(); c.moveTo(p.x + oxLeg, p.y + 2 * sc); c.lineTo(p.x + oxLeg + swing, p.y + 2 * sc + legLen); c.stroke();
          }
        }
        if (m.jetFiring && m.genome.act.jet > 0) {
          c.strokeStyle = "rgba(116, 232, 255, 0.58)";
          c.lineWidth = 1.4;
          c.beginPath(); c.arc(p.x + (cosYaw >= 0 ? -9 : 9) * sc, p.y, (3.5 + m.genome.act.jet * 1.2) * sc, 0, PI * 2); c.stroke();
        }
        if (m.genome.toxinLoad >= 3) {
          const hue = (m.genome.toxinKey * 1.40625) % 360;
          c.strokeStyle = `hsla(${hue.toFixed(0)}, 82%, 68%, ${(0.10 + m.genome.toxinLoad * 0.045).toFixed(2)})`;
          c.lineWidth = 1.2;
          c.beginPath(); c.arc(p.x, p.y, (7 + m.mass * 0.36) * sc, 0, PI * 2); c.stroke();
        }

        c.save();
        c.translate(p.x, p.y);
        c.rotate(-m.pitch * cosYaw);
        c.scale(ds * breadth * (cosYaw >= 0 ? 1 : -1), ds);
        c.globalAlpha = 0.82 + 0.18 * p.z;
        drawMorphOrganism(c, asMorphView(m), t, bite, m.geom, {});
        c.restore();

        if (m.lastSpit >= 0 && bio.t - m.lastSpit < 10) {
          const prog = (bio.t - m.lastSpit + frac) / 10;
          c.strokeStyle = `rgba(255, 112, 214, ${((1 - prog) * 0.85).toFixed(3)})`;
          c.lineWidth = 1.8;
          c.beginPath(); c.arc(p.x, p.y, 7 + prog * 16, 0, PI * 2); c.stroke();
        }
      } else if ("capacity" in m) {
        const p = project(m), root = project({ ...m, y: 0 }), len = root.y - p.y;
        c.save(); c.globalAlpha = 0.94;
        blades(c, p.x, root.y, len, m.id, t, bio.field.u[cell(m)], p.z);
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
