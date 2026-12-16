import { cell, H, L, W, X, Z, clip, type Point } from "../tidepool/water";
import { componentKey, type Pelagic, type PelagicBody, type Site } from "./model";
import { drawMorphOrganism } from "../morph/anatomy";
import type { MorphBody } from "../morph/model";
import { blades, landscape, waterlight } from "../shallows/habitat";

const { abs, cos, max, min, sin, PI } = Math;

export type Resident = PelagicBody | Site;

function asMorphView(b: PelagicBody): MorphBody {
  return { ...b, physGeom: b.geom };
}

export function pelagicAquarium(glass: HTMLCanvasElement) {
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
  let stormBlend = 0;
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

  function drawLivingReefMounds(g: Pelagic) {
    for (let z = 0; z < Z; z++) {
      for (let x = 0; x < X; x++) {
        const rm = g.reefMass[x + X * z];
        if (rm <= 0) continue;
        const base = project({ x: (x + 0.5) * 512, y: 0, z: (z + 0.5) * 512 });
        const top = project({ x: (x + 0.5) * 512, y: min(1450, rm * 34), z: (z + 0.5) * 512 });
        const mh = max(6, base.y - top.y);
        const mw = (26 + min(34, rm * 0.9)) * (0.75 + 0.4 * base.z);
        c.save();
        const grad = c.createLinearGradient(base.x, top.y, base.x, base.y);
        grad.addColorStop(0, "rgba(182, 232, 218, 0.92)");
        grad.addColorStop(0.35, "rgba(195, 198, 178, 0.92)");
        grad.addColorStop(1, "rgba(84, 96, 98, 0.94)");
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(base.x - mw, base.y + 3);
        c.quadraticCurveTo(base.x - mw * 0.72, top.y + mh * 0.15, base.x - mw * 0.22, top.y);
        c.quadraticCurveTo(base.x, top.y - mh * 0.14, base.x + mw * 0.24, top.y + mh * 0.06);
        c.quadraticCurveTo(base.x + mw * 0.75, top.y + mh * 0.22, base.x + mw, base.y + 3);
        c.closePath();
        c.fill();
        c.strokeStyle = "rgba(220, 255, 240, 0.42)";
        c.lineWidth = 1.1;
        c.stroke();
        c.restore();
      }
    }
  }

  function render(g: Pelagic, selected: Resident | undefined, frac: number, dt: number) {
    const t = (g.t + frac) / 12;
    const sun = clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    const stormTarget = g.isStormActive() ? 1 : 0;
    stormBlend += (stormTarget - stormBlend) * relax;
    parallax = 0.012 * sin(t * 0.13);

    const interpolate = (b: PelagicBody) =>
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
    waterlight(c, tw, h, t, mood * (1 - 0.28 * stormBlend));

    const scale = min(tw, h * 2.05);

    drawLivingReefMounds(g);

    const byId = new Map<number, PelagicBody>();
    for (const b of g.bodies) byId.set(b.id, b);

    for (const b of g.bodies) {
      const p = project({ x: b.x + frac * b.vx, y: 0, z: b.z + frac * b.vz });
      const r = 34 * bodyVisualScale(scale, p.z) * (0.7 + 0.08 * b.geom.segCount);
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.13, 0, 0, PI * 2);
      c.fillStyle = `rgba(0,24,40,${(0.22 * (1 - b.y / H) ** 2).toFixed(3)})`;
      c.fill();
    }

    // Physical stolon links pulsing strictly when settled transfer occurred
    c.save();
    for (const lk of g.links) {
      const a = byId.get(lk.aId);
      const b = byId.get(lk.bId);
      if (!a || !b) continue;
      const pa = interpolate(a);
      const pb = interpolate(b);
      c.strokeStyle =
        lk.stretchTicks > 0
          ? "rgba(255, 178, 138, 0.82)"
          : lk.lastFlux !== 0
            ? "rgba(148, 255, 224, 0.88)"
            : "rgba(182, 232, 240, 0.5)";
      c.lineWidth = lk.lastFlux !== 0 ? 2.3 : 1.4;
      c.beginPath();
      c.moveTo(pa.x, pa.y);
      c.lineTo(pb.x, pb.y);
      c.stroke();
      if (lk.lastFlux !== 0) {
        const u = (t * 2.4) % 1;
        const f = lk.lastFlux > 0 ? u : 1 - u;
        c.fillStyle = "rgba(188, 255, 236, 0.95)";
        c.beginPath();
        c.arc(pa.x + (pb.x - pa.x) * f, pa.y + (pb.y - pa.y) * f, 2.7, 0, PI * 2);
        c.fill();
      }
    }
    c.restore();

    hits = [];
    const drawList: Array<Site | PelagicBody | (typeof g.snow)[number] | (typeof g.seeds)[number]> = [
      ...g.sites,
      ...g.snow,
      ...g.seeds,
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
        if (m.genome.whiskerLen > 0) {
          const wl = 14 + m.genome.whiskerLen * 6.5;
          c.strokeStyle = "rgba(182, 245, 255, 0.45)";
          c.lineWidth = 1.25;
          c.beginPath();
          c.moveTo(16, -2);
          c.quadraticCurveTo(16 + wl * 0.55, -wl * 0.42, 16 + wl, -wl * 0.28);
          c.moveTo(16, 2);
          c.quadraticCurveTo(16 + wl * 0.55, wl * 0.42, 16 + wl, wl * 0.28);
          c.stroke();
        }
        c.restore();

        if (m.lastExudate > 0.12) {
          c.strokeStyle = `rgba(116,255,216,${min(0.68, m.lastExudate * 0.22).toFixed(3)})`;
          c.lineWidth = 1.2;
          c.beginPath();
          c.arc(x, y, hitR * 0.72, 0, PI * 2);
          c.stroke();
        }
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
      } else if ("mass" in m) {
        const p = project(m);
        c.fillStyle = "#88ff9e";
        c.strokeStyle = "#e6ffe8";
        c.lineWidth = 1.0;
        c.beginPath();
        c.arc(p.x, p.y, 3.8 * (0.72 + p.z * 0.48), 0, PI * 2);
        c.fill();
        c.stroke();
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
    c.fillStyle = `rgba(2,15,57,${(0.56 * (1 - mood)).toFixed(3)})`;
    c.fillRect(0, 0, w, h);

    // Honest visual storm turbidity veil strictly when conserved upwelling storm is active
    if (stormBlend > 0.01) {
      c.fillStyle = `rgba(18, 66, 76, ${(0.22 * stormBlend).toFixed(3)})`;
      c.fillRect(0, 0, w, h);
    }

    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263868");
    shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800");
    shade.addColorStop(1, "#00192980");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);

    if (showOverlay) {
      const comps = new Set<string>();
      const shad = new Set<string>();
      for (const b of g.bodies) {
        comps.add(componentKey(b.genome));
        shad.add(componentKey(b.shadow));
      }
      c.save();
      c.fillStyle = "rgba(4, 20, 32, 0.72)";
      c.fillRect(14, h - 54, 330, 36);
      c.strokeStyle = "rgba(128, 224, 214, 0.35)";
      c.strokeRect(14, h - 54, 330, 36);
      c.fillStyle = "#e6fff8";
      c.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
      c.fillText(
        `Components: ${comps.size} live / ${shad.size} shadow · ${g.isStormActive() ? "STORM UPWELLING" : "Calm water"}`,
        24,
        h - 32,
      );
      c.restore();
    }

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
    setOverlay(on: boolean) {
      showOverlay = on;
    },
    get overlay() {
      return showOverlay;
    },
    drag(dx: number) {
      pan = clip(pan - dx / tw, (0.5 * w) / tw, 1 - (0.5 * w) / tw);
    },
    reset() {
      pan = 0.5;
    },
  };
}
