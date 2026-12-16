import { cell, H, L, W, X, Y, Z, clip, type Point } from "../tidepool/water";
import { evalController, type Sense, type SenseBody, type Site } from "./model";
import { drawMorphOrganism } from "../morph/anatomy";
import type { MorphBody } from "../morph/model";
import { blades, landscape, waterlight } from "../shallows/habitat";

type C = CanvasRenderingContext2D;
const { abs, cos, max, min, sin, PI } = Math;

export type Resident = SenseBody | Site;

function asMorphView(b: SenseBody): MorphBody {
  return { ...b, physGeom: b.geom };
}

export function senseAquarium(glass: HTMLCanvasElement) {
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

  function bodyVisualScale(scale: number, z: number) {
    return 0.00058 * scale * (0.74 + 0.46 * z);
  }

  function drawSensoryOrgans(c: C, b: SenseBody, time: number) {
    const head = b.geom.segments[0];
    if (!head) return;
    const hx = (head.x1 - b.geom.comX) * 24;
    const hy = -head.y1 * 24;

    // Paid chemical whiskers/barbels extending from anterior head (length proportional to whiskerLen 1..6!)
    const wLen = 6 + b.genome.whiskerLen * 5.2;
    const sway = sin(time * 2.4 + b.id) * 2.2;
    const chemoGlow = clip(abs(b.lastChemoLR), 0, 1);
    c.save();
    c.strokeStyle = `rgba(195,255,235,${(0.45 + 0.45 * chemoGlow).toFixed(3)})`;
    c.lineWidth = 1.05;
    for (const sgn of [-1, 1]) {
      c.beginPath();
      c.moveTo(hx - 2, hy + sgn * 3);
      c.quadraticCurveTo(hx + wLen * 0.55, hy + sgn * (wLen * 0.48) + sway, hx + wLen, hy + sgn * (wLen * 0.72));
      c.stroke();
      // Sensory tip bulb
      c.fillStyle = chemoGlow > 0.25 ? "rgba(130,255,220,0.9)" : "rgba(210,250,245,0.6)";
      c.beginPath();
      c.arc(hx + wLen, hy + sgn * (wLen * 0.72), 1.6, 0, PI * 2);
      c.fill();
    }

    // Paid eyespot halo scaling directly with eyeSize (0..4)
    if (b.genome.eyeSize >= 2) {
      const ex = (head.x0 + (head.x1 - head.x0) * 0.58 - b.geom.comX) * 24;
      const ey = -(head.y0 + (head.y1 - head.y0) * 0.58) * 24 - head.radius * 24 * 0.28;
      const r = 1.8 + b.genome.eyeSize * 1.15;
      c.strokeStyle = "rgba(255,244,175,0.75)";
      c.lineWidth = 1.1;
      c.beginPath();
      c.arc(ex, ey, r, 0, PI * 2);
      c.stroke();
    }
    c.restore();
  }

  function render(g: Sense, selected: Resident | undefined, frac: number, dt: number) {
    const t = (g.t + frac) / 12;
    const sun = clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    parallax = 0.012 * sin(t * 0.13);

    const interpolate = (b: SenseBody) =>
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
    waterlight(c, tw, h, t, mood);

    const scale = min(tw, h * 2.05);

    // Sparse chemical plume wisps when overlay is ON (or very faint atmospheric haze when high)
    if (showOverlay) {
      for (let y = 0; y < Y; y++) {
        for (let x = 0; x < X; x++) {
          let sumP = 0;
          for (let z = 0; z < Z; z++) sumP += g.plume[x + X * (z + Z * y)];
          const alpha = clip(sumP / 280, 0, 0.24);
          if (alpha > 0.02) {
            const p = project({ x: (x + 0.5) * 512, y: (y + 0.5) * 512, z: L * 0.5 });
            c.fillStyle = `rgba(255, 224, 130, ${alpha.toFixed(3)})`;
            c.beginPath();
            c.arc(p.x, p.y, 26, 0, PI * 2);
            c.fill();
          }
        }
      }
    }

    for (const b of g.bodies) {
      const p = project({ x: b.x + frac * b.vx, y: 0, z: b.z + frac * b.vz });
      const r = 34 * bodyVisualScale(scale, p.z) * (0.7 + 0.08 * b.geom.segCount);
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.13, 0, 0, PI * 2);
      c.fillStyle = `rgba(0,24,40,${(0.22 * (1 - b.y / H) ** 2).toFixed(3)})`;
      c.fill();
    }

    hits = [];
    const drawList: Array<Site | SenseBody | (typeof g.snow)[number]> = [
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
        drawSensoryOrgans(c, m, t);
        c.restore();

        if (m.lastDivide >= 0 && g.t - m.lastDivide < 20) {
          const prog = (g.t - m.lastDivide + frac) / 20;
          c.strokeStyle = `rgba(180,255,235,${((1 - prog) * 0.72).toFixed(3)})`;
          c.lineWidth = 1.4;
          c.beginPath();
          c.arc(x, y, hitR * (0.65 + prog * 0.6), 0, PI * 2);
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

    if (showOverlay && w > 420) {
      drawSensoryPanel(c, g, w, h);
    }
  }

  function drawSensoryPanel(c: C, g: Sense, _vw: number, vh: number) {
    const pw = 264;
    const ph = 162;
    const px = 22;
    const py = vh - ph - 98;
    c.save();
    c.fillStyle = "rgba(5, 25, 38, 0.88)";
    c.strokeStyle = "rgba(210, 255, 245, 0.28)";
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(px, py, pw, ph, 14);
    c.fill();
    c.stroke();

    c.fillStyle = "#c8f2e8";
    c.font = "500 11px Rubik, system-ui, sans-serif";
    c.fillText("Evolved Chemo Turn vs Light Pitch", px + 10, py + 18);

    const gx = px + 14;
    const gy = py + 28;
    const gw = pw - 28;
    const gh = ph - 48;
    c.strokeStyle = "rgba(255,255,255,0.16)";
    c.strokeRect(gx, gy, gw, gh);
    c.beginPath();
    c.moveTo(gx + gw * 0.5, gy);
    c.lineTo(gx + gw * 0.5, gy + gh);
    c.moveTo(gx, gy + gh * 0.5);
    c.lineTo(gx + gw, gy + gh * 0.5);
    c.stroke();

    for (const b of g.bodies) {
      const rPos = evalController(b.genome.weights, [0.8, 0, 0, 0, 0.8, 0], 0, 0, 0, 0, g.mode);
      const rNeg = evalController(b.genome.weights, [-0.8, 0, 0, 0, -0.8, 0], 0, 0, 0, 0, g.mode);
      const chemoGain = (rPos.yawCmd - rNeg.yawCmd) * 0.5;
      const lightGain = (rPos.pitchCmd - rNeg.pitchCmd) * 0.5;
      const x = gx + clip((chemoGain + 1) * 0.5, 0, 1) * gw;
      const y = gy + clip(1 - (lightGain + 1) * 0.5, 0, 1) * gh;
      c.fillStyle = b.tp < 1.35 ? "#5ff2a8" : "#ffba75";
      c.beginPath();
      c.arc(x, y, 2.8, 0, PI * 2);
      c.fill();
    }
    c.fillStyle = "#9ec4cb";
    c.font = "10px Rubik, system-ui, sans-serif";
    c.fillText("Chemo Yaw (-..+)", gx, py + ph - 5);
    c.fillText("Light Pitch", gx + gw - 52, py + ph - 5);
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
