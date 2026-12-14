import { cell, H, L, W, clip, type Point } from "../tidepool/water";
import { MESA_RANGES, MESA_Y, bedY, type PelagoBody, type Pelagobenthic, type Site } from "./model";
import { drawMorphOrganism } from "../morph/anatomy";
import type { MorphBody } from "../morph/model";
import { blades, landscape, waterlight } from "../shallows/habitat";

const { abs, cbrt, cos, max, min, sin, PI } = Math;

export type Resident = PelagoBody | Site;

function asMorphView(b: PelagoBody): MorphBody {
  return { ...b, physGeom: b.geom, normalLoad: 0, tractionForce: 0 };
}

export function pelagoAquarium(glass: HTMLCanvasElement) {
  const c = glass.getContext("2d", { alpha: false })!;
  let w = 0, h = 0, tw = 0, dpr = 1, terrain: HTMLCanvasElement;
  let parallax = 0, zoom = 1, ox = 0, oy = 0, pan = 0.5;
  let mood = 1, showOverlay = false;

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

  function bodyVisualScale(scale: number, z: number, mass: number) {
    return 0.00056 * scale * (0.74 + 0.46 * z) * cbrt(max(1, mass) / 10);
  }

  function render(g: Pelagobenthic, selected: Resident | undefined, frac: number, dt: number) {
    const t = (g.t + frac) / 12;
    const sun = clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    parallax = 0.012 * sin(t * 0.13);

    const interpolate = (b: PelagoBody) =>
      project({ x: b.x + frac * b.vx, y: b.y + frac * b.vy, z: b.z + frac * b.vz });

    const s = selected ? ("genome" in selected ? interpolate(selected) : project(selected)) : undefined;
    zoom += ((s ? 1.85 : 1) - zoom) * relax;
    const px = s?.x ?? tw * pan, py = s?.y ?? h * 0.5;
    ox += (clip(w * 0.5 - zoom * px, w - tw * zoom, 0) - ox) * relax;
    oy += (clip(h * (s?.y && s.y > h * 0.64 ? 0.52 : 0.46) - py * zoom, h - h * zoom, 0) - oy) * relax;
    ox = clip(ox, w - tw * zoom, 0); oy = clip(oy, h - h * zoom, 0);

    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood);

    // Draw the 3 elevated sunlit reef mesas and dark pelagic trenches directly from unified bedY()
    c.save();
    if (g.mode !== "continuous_reef") {
      // Dark trench curtains
      for (const [tx0, tx1] of [[3 * 512, 5 * 512], [8 * 512, 10 * 512]] as const) {
        const pL = project({ x: tx0, y: H, z: L * 0.5 });
        const pR = project({ x: tx1, y: 0, z: L * 0.5 });
        c.fillStyle = "rgba(2, 12, 26, 0.34)";
        c.fillRect(pL.x, 0, pR.x - pL.x, h);
      }
      // Three elevated rock mesas
      for (let mk = 0; mk < MESA_RANGES.length; mk++) {
        const [lo, hi] = MESA_RANGES[mk];
        const tl = project({ x: lo, y: MESA_Y, z: L * 0.55 });
        const tr = project({ x: hi, y: MESA_Y, z: L * 0.55 });
        const bl = project({ x: lo, y: 0, z: L * 0.55 });
        const br = project({ x: hi, y: 0, z: L * 0.55 });
        const grad = c.createLinearGradient(0, tl.y, 0, bl.y);
        grad.addColorStop(0, "rgba(74, 118, 108, 0.88)");
        grad.addColorStop(0.2, "rgba(38, 66, 72, 0.90)");
        grad.addColorStop(1, "rgba(14, 28, 38, 0.94)");
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(tl.x, tl.y); c.lineTo(tr.x, tr.y); c.lineTo(br.x, br.y); c.lineTo(bl.x, bl.y);
        c.closePath(); c.fill();
        c.strokeStyle = "rgba(155, 224, 198, 0.45)";
        c.lineWidth = 2.0;
        c.beginPath(); c.moveTo(tl.x, tl.y); c.lineTo(tr.x, tr.y); c.stroke();
      }
    } else {
      const tl = project({ x: 0, y: MESA_Y, z: L * 0.55 });
      const tr = project({ x: W, y: MESA_Y, z: L * 0.55 });
      c.fillStyle = "rgba(44, 78, 78, 0.65)";
      c.fillRect(tl.x, tl.y, tr.x - tl.x, h - tl.y);
    }
    c.restore();

    const scale = min(tw, h * 2.05);
    hits = [];
    const drawList: Array<Site | PelagoBody | (typeof g.snow)[number]> = [...g.sites, ...g.snow, ...g.bodies];
    drawList.sort((a, b) => a.z - b.z);

    for (const m of drawList) {
      if ("genome" in m) {
        const p = interpolate(m);
        const { x, y, z } = p;
        const ds = bodyVisualScale(scale, z, m.mass);
        const hitR = max(14, ds * 44);
        hits.push({ x, y, r: hitR, who: m });

        const simYaw = m.yaw + frac * m.vyaw, simPitch = m.pitch + frac * m.vpitch;
        const cosYaw = cos(simYaw), breadth = 0.32 + 0.68 * abs(cosYaw);
        const eating = m.lastMeal >= 0 && g.t - m.lastMeal < 8;
        const bite = eating ? sin(((g.t - m.lastMeal + frac) * PI) / 8) : 0;
        const alphaBase = m === selected ? 1 : 0.84 + 0.16 * z;
        const lineageHue = showOverlay
          ? m.stage === "larva" ? 195 : m.stage === "remodeling" ? 42 : 125
          : undefined;

        c.save();
        c.translate(x, y);
        c.rotate(-simPitch * cosYaw);
        c.scale(ds * breadth * (cosYaw >= 0 ? 1 : -1), ds);
        c.globalAlpha = alphaBase;
        drawMorphOrganism(c, asMorphView(m), t, bite, m.geom, { lineageHue });
        c.restore();

        if (m.stage === "remodeling") {
          c.strokeStyle = "rgba(255, 214, 112, 0.85)";
          c.lineWidth = 2.0;
          c.beginPath(); c.arc(x, y, hitR * 0.72, 0, PI * 2); c.stroke();
        }
      } else if ("capacity" in m) {
        const p = project(m), root = project({ ...m, y: bedY(m.x, g.mode) }), len = max(10, root.y - p.y);
        c.save(); c.globalAlpha = 0.94;
        blades(c, p.x, root.y, len, m.id, t, g.field.u[cell(m)], p.z);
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
