import { cell, H, L, W, X, Y, Z, clip, type Point } from "../tidepool/water";
import { FOUNDER_GENOME, type Organism, type Site, type Troph } from "./model";
import { drawTrophOrganism } from "./anatomy";
import { blades, landscape, waterlight } from "../shallows/habitat";

type C = CanvasRenderingContext2D;
const { abs, cbrt, cos, max, min, sin } = Math;

export type Resident = Organism | Site;

export function trophAquarium(glass: HTMLCanvasElement) {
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

  function bodyVisualLength(b: Organism, scale: number, z: number) {
    return 0.068 * scale * cbrt(b.mass / 12) * (0.74 + 0.46 * z);
  }

  function render(g: Troph, selected: Resident | undefined, frac: number, dt: number) {
    const t = (g.t + frac) / 12;
    const sun = g.mode === "dark" ? 0 : clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    parallax = 0.012 * sin(t * 0.13);

    const interpolate = (b: Organism) =>
      project({ x: b.x + frac * b.vx, y: b.y + frac * b.vy, z: b.z + frac * b.vz });

    const s = selected ? ("genome" in selected ? interpolate(selected) : project(selected)) : undefined;
    zoom += ((s ? 1.75 : 1) - zoom) * relax;
    const px = s?.x ?? tw * pan;
    const py = s?.y ?? h * 0.5;
    ox += (clip(w * 0.5 - zoom * px, w - tw * zoom, 0) - ox) * relax;
    oy += (clip(h * (s?.y && s.y > h * 0.64 ? 0.52 : 0.46) - py * zoom, h - h * zoom, 0) - oy) * relax;
    ox = clip(ox, w - tw * zoom, 0);
    oy = clip(oy, h - h * zoom, 0);

    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    if (g.mode !== "dark") waterlight(c, tw, h, t, mood);

    const scale = min(tw, h * 2.05);

    // Optional dissolved-nutrient overlay bands (strictly invisible unless toggled ON)
    if (showOverlay) {
      for (let y = 0; y < Y; y++) {
        let sumN = 0;
        for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) sumN += g.nutrient[x + X * (z + Z * y)];
        const alpha = clip(sumN / 420, 0, 0.24);
        if (alpha > 0.01) {
          const pTop = project({ x: W / 2, y: (y + 1) * 512, z: L / 2 });
          const pBot = project({ x: W / 2, y: y * 512, z: L / 2 });
          c.fillStyle = `rgba(92, 224, 198, ${alpha.toFixed(3)})`;
          c.fillRect(0, pTop.y, tw, pBot.y - pTop.y);
        }
      }
    }

    for (const b of g.bodies) {
      const p = project({ x: b.x + frac * b.vx, y: 0, z: b.z + frac * b.vz });
      const r = bodyVisualLength(b, scale, p.z) * 0.44;
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.13, 0, 0, Math.PI * 2);
      c.fillStyle = `rgba(0,24,40,${(0.22 * (1 - b.y / H) ** 2).toFixed(3)})`;
      c.fill();
    }

    hits = [];
    const drawList: Array<Site | Organism | (typeof g.snow)[number]> = [
      ...g.sites,
      ...g.snow,
      ...g.bodies,
    ];
    drawList.sort((a, b) => a.z - b.z);

    for (const m of drawList) {
      if ("genome" in m) {
        const p = interpolate(m);
        const { x, y, z } = p;
        const length = bodyVisualLength(m, scale, z);
        hits.push({ x, y, r: max(14, length * 0.48), who: m });

        const simYaw = m.yaw + frac * m.vyaw;
        const simPitch = m.pitch + frac * m.vpitch;
        const cosYaw = cos(simYaw);
        const breadth = 0.26 + 0.74 * abs(cosYaw);
        const eating = m.lastMeal >= 0 && g.t - m.lastMeal < 8;
        const bite = eating ? sin(((g.t - m.lastMeal + frac) * Math.PI) / 8) : 0;
        const maturity = clip((m.mass - 3) / max(5, m.genome.divMass - 3), 0.35, 1);
        const alphaBase = (m === selected ? 1 : 0.78 + 0.22 * z) * (0.72 + 0.28 * maturity);
        const drawScale = length / 168;
        const displayG = g.mode === "neutral_metab" ? FOUNDER_GENOME : m.genome;
        const lineageHue = showOverlay ? (m.founderId * 137.508) % 360 : undefined;

        c.save();
        c.translate(x, y);
        c.rotate(-simPitch * cosYaw);
        c.scale(drawScale * breadth * (cosYaw >= 0 ? 1 : -1), drawScale);
        c.globalAlpha = alphaBase;
        drawTrophOrganism(c, m, t, bite, displayG, lineageHue);
        c.restore();

        if (m.lastDivide >= 0 && g.t - m.lastDivide < 22) {
          const prog = (g.t - m.lastDivide + frac) / 22;
          c.strokeStyle = `rgba(180,255,235,${((1 - prog) * 0.72).toFixed(3)})`;
          c.lineWidth = 1.5;
          c.beginPath();
          c.arc(x, y, length * (0.35 + prog * 0.45), 0, Math.PI * 2);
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
          c.arc(q.x, q.y, 2 + prog * length * 0.28, 0, Math.PI * 2);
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
        c.arc(p.x, p.y, r * (0.72 + p.z * 0.48), 0, Math.PI * 2);
        c.fill();
      }
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = `rgba(2,15,57,${(0.56 * (1 - mood)).toFixed(3)})`;
    c.fillRect(0, 0, w, h);

    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263868");
    shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800");
    shade.addColorStop(1, "#00192980");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);

    if (s && selected) {
      const len = "genome" in selected ? bodyVisualLength(selected, scale, s.z) : 34;
      const tx = s.x * zoom + ox;
      const ty = s.y * zoom + oy;
      c.strokeStyle = "#e2fff4cc";
      c.lineWidth = 1.65;
      const d = "genome" in selected ? max(22, len * zoom * 0.68) : 24;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.arc(tx, ty, d, Math.PI * 0.5 * i + 0.55, Math.PI * 0.5 * i + 1.02);
        c.stroke();
      }
    }

    if (showOverlay && w > 420) {
      drawTrophicPanel(c, g, w, h);
    }
  }

  function drawTrophicPanel(c: C, g: Troph, _vw: number, vh: number) {
    const pw = 252;
    const ph = 158;
    const px = 22;
    const py = vh - ph - 98;
    c.save();
    c.fillStyle = "rgba(5, 25, 38, 0.86)";
    c.strokeStyle = "rgba(210, 255, 245, 0.28)";
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(px, py, pw, ph, 14);
    c.fill();
    c.stroke();

    c.fillStyle = "#c8f2e8";
    c.font = "500 11px Rubik, system-ui, sans-serif";
    c.fillText("Trophic Position (TP 1..3) vs Depth", px + 10, py + 18);

    const gx = px + 14;
    const gy = py + 28;
    const gw = pw - 28;
    const gh = ph - 48;
    c.strokeStyle = "rgba(255,255,255,0.16)";
    c.strokeRect(gx, gy, gw, gh);

    for (const b of g.bodies) {
      const x = gx + clip((b.tp - 0.8) / 2.4, 0, 1) * gw;
      const y = gy + (1 - b.y / H) * gh;
      const col =
        b.genome.photo >= b.genome.jaw && b.genome.photo >= b.genome.gut
          ? "#5ff2a8"
          : b.genome.jaw >= b.genome.gut
            ? "#ff9b6a"
            : "#e6b85c";
      c.fillStyle = col;
      c.beginPath();
      c.arc(x, y, 2.8, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#9ec4cb";
    c.font = "10px Rubik, system-ui, sans-serif";
    c.fillText("TP 1 (Photo)", gx, py + ph - 5);
    c.fillText("TP 2", gx + gw * 0.45, py + ph - 5);
    c.fillText("TP 3 (Pred)", gx + gw - 52, py + ph - 5);
    c.restore();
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
