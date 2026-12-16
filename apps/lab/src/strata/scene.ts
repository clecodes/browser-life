import { cell, H, L, W, clip, type Point } from "../tidepool/water";
import { FOUNDER_GENOME, type Body, type Site, type Strata } from "./model";
import { drawHeadOn, drawOrganism } from "./anatomy";
import { blades, landscape, waterlight } from "../shallows/habitat";

type C = CanvasRenderingContext2D;
const { abs, cbrt, max, min, sin } = Math;

export type Resident = Body | Site;

export function strataAquarium(glass: HTMLCanvasElement) {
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
  let lastAge = 0;
  let showOverlay = false;

  const facing = new Map<number, number>();
  const pitch = new Map<number, number>();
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
      x:
        tw * (0.5 + (p.x / W - 0.5) * (0.91 + 0.16 * z) + parallax * (z - 0.5)),
      y: h * (0.78 + 0.16 * z - (p.y / H) * (0.69 + 0.14 * z)),
      z,
    };
  }

  function toWater(x: number, y: number) {
    const z = 0.6;
    return {
      x: Math.round(
        (((x - ox) / zoom / tw - 0.5 - parallax * (z - 0.5)) /
          (0.91 + 0.16 * z) +
          0.5) *
          W,
      ),
      y: Math.round(
        ((0.78 + 0.16 * z - (y - oy) / zoom / h) / (0.69 + 0.14 * z)) * H,
      ),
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

  function bodyVisualLength(b: Body, scale: number, z: number) {
    // Cube-root scaling from real conserved structural mass (juveniles small, adults full)
    const massScale = cbrt(b.mass / 16);
    return 0.068 * scale * massScale * (0.74 + 0.46 * z);
  }

  function render(
    g: Strata,
    selected: Resident | undefined,
    frac: number,
    dt: number,
  ) {
    const t = (g.t + frac) / 12;
    const sun = clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood += (sun - mood) * relax;
    const elapsed = clip(t - lastAge, 0, 0.16);
    lastAge = t;
    parallax = 0.012 * sin(t * 0.13);

    const interpolate = (b: Body) =>
      project({
        x: b.x + frac * b.vx,
        y: b.y + frac * b.vy,
        z: b.z + frac * b.vz,
      });

    // Clear stale facing/pitch entries occasionally
    if (facing.size > g.bodies.length * 3 + 128) {
      const liveIds = new Set(g.bodies.map((b) => b.id));
      for (const id of facing.keys()) {
        if (!liveIds.has(id)) {
          facing.delete(id);
          pitch.delete(id);
        }
      }
    }

    const s = selected
      ? "genome" in selected
        ? interpolate(selected)
        : project(selected)
      : undefined;
    zoom += ((s ? 1.7 : 1) - zoom) * relax;
    const px = s?.x ?? tw * pan;
    const py = s?.y ?? h * 0.5;
    ox += (clip(w * 0.5 - zoom * px, w - tw * zoom, 0) - ox) * relax;
    oy +=
      (clip(
        h * (s?.y && s.y > h * 0.64 ? 0.52 : 0.46) - py * zoom,
        h - h * zoom,
        0,
      ) -
        oy) *
      relax;
    ox = clip(ox, w - tw * zoom, 0);
    oy = clip(oy, h - h * zoom, 0);

    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood);

    const scale = min(tw, h * 2.05);

    // Subdued floor shadows under living organisms
    for (const b of g.bodies) {
      const p = project({ x: b.x + frac * b.vx, y: 0, z: b.z + frac * b.vz });
      const r = bodyVisualLength(b, scale, p.z) * 0.42;
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.13, 0, 0, Math.PI * 2);
      c.fillStyle = `rgba(0,24,40,${(0.2 * (1 - b.y / H) ** 2).toFixed(3)})`;
      c.fill();
    }

    // Fading death ghosts where carcasses just fragmented into conserved motes
    for (const d of g.recentDeaths) {
      const ageTicks = g.t - d.t;
      if (ageTicks < 0 || ageTicks > 36) continue;
      const alpha = (1 - ageTicks / 36) * 0.45;
      const p = project({ x: d.x, y: max(0, d.y - ageTicks * 5), z: d.z });
      c.save();
      c.globalAlpha = alpha;
      c.strokeStyle = "#ffd9bc";
      c.lineWidth = 1.2;
      c.beginPath();
      c.ellipse(p.x, p.y, 12 + ageTicks * 0.45, 5 + ageTicks * 0.15, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    hits = [];
    const drawList: Array<Site | Body | (typeof g.snow)[number]> = [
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

        const prev = facing.get(m.id) ?? (m.vx >= 0 ? 1 : -1);
        const dir = abs(m.vx) < 2 ? Math.sign(prev || 1) : m.vx > 0 ? 1 : -1;
        const steer = 1 - Math.exp(-elapsed * 5.5);
        const yaw = prev + (dir - prev) * steer;
        facing.set(m.id, yaw);

        const targetPitch = clip(-Math.atan2(m.vy, abs(m.vx) + 10), -0.55, 0.55);
        const ang = pitch.get(m.id) ?? targetPitch;
        pitch.set(m.id, ang + (targetPitch - ang) * steer);

        const eating = m.lastMeal >= 0 && g.t - m.lastMeal < 8;
        const bite = eating ? sin(((g.t - m.lastMeal + frac) * Math.PI) / 8) : 0;

        // Juveniles are slightly translucent until they approach division mass
        const maturity = clip((m.mass - 4) / max(6, m.genome.divMass - 4), 0.35, 1);
        const alphaBase = (m === selected ? 1 : 0.78 + 0.22 * z) * (0.7 + 0.3 * maturity);

        const breadth = 0.26 + 0.74 * abs(yaw);
        const front = clip(1.35 - abs(yaw) * 3.2, 0, 1);
        const drawScale = length / 168;
        const lineageHue = showOverlay ? (m.founderId * 137.508) % 360 : undefined;

        c.save();
        c.translate(x, y);
        c.rotate(ang * yaw);
        c.scale(drawScale, drawScale);
        const displayGenome = g.mode === "neutral" ? FOUNDER_GENOME : m.genome;
        if (front < 1) {
          c.save();
          c.scale(breadth * (yaw >= 0 ? 1 : -1), 1);
          c.globalAlpha = alphaBase * (1 - front);
          drawOrganism(c, m, t, bite, lineageHue, displayGenome);
          c.restore();
        }
        if (front > 0) {
          c.globalAlpha = alphaBase * front;
          drawHeadOn(c, m, t);
        }
        c.restore();

        // Visible division halo when an organism just split
        if (m.lastDivide >= 0 && g.t - m.lastDivide < 22) {
          const prog = (g.t - m.lastDivide + frac) / 22;
          c.strokeStyle = `rgba(180,255,235,${((1 - prog) * 0.75).toFixed(3)})`;
          c.lineWidth = 1.6;
          c.beginPath();
          c.arc(x, y, length * (0.35 + prog * 0.45), 0, Math.PI * 2);
          c.stroke();
        }

        // Bite ring at exact physical transfer point
        if (eating && m.lastFood) {
          const q = project(m.lastFood);
          const prog = (g.t - m.lastMeal + frac) / 8;
          c.strokeStyle = `rgba(255,248,168,${((1 - prog) * 0.85).toFixed(3)})`;
          c.lineWidth = 1.4;
          c.beginPath();
          c.arc(q.x, q.y, 2 + prog * length * 0.26, 0, Math.PI * 2);
          c.stroke();
        }
      } else if ("capacity" in m) {
        const p = project(m);
        const root = project({ ...m, y: 0 });
        const len = root.y - p.y;
        c.save();
        c.globalAlpha =
          selected &&
          selected !== m &&
          selected.z < m.z &&
          abs(project(selected).x - p.x) < len * 0.45
            ? 0.48
            : 0.94;
        blades(c, p.x, root.y, len, m.id, t, g.field.u[cell(m)], p.z);
        c.restore();
        hits.push({ x: p.x, y: p.y + len * 0.28, r: max(18, len * 0.34), who: m });
      } else {
        const p = project(m);
        let fill = "#c9925c";
        let r = 1.5;
        if (m.source === "feed") {
          fill = "#ffde72";
          r = 3.4;
        } else if (m.source === "bloom") {
          // Physically reflect marine-snow aging (fresh bright gold-green -> aged pale snow)
          fill = m.refractory <= 2 ? "#e1ff97" : "#9bd4b8";
          r = m.refractory <= 2 ? 2.1 : 1.75;
        } else if (m.source === "carcass") {
          fill = "#ffd5b0";
          r = 2.0;
        } else if (m.energy === 0) {
          fill = "rgba(155,152,132,0.55)";
          r = 1.25;
        }
        c.fillStyle = fill;
        c.beginPath();
        c.arc(p.x, p.y, r * (0.72 + p.z * 0.48), 0, Math.PI * 2);
        c.fill();
        if (m.source === "feed") {
          c.fillStyle = "#ffd25640";
          c.beginPath();
          c.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
          c.fill();
        }
      }
    }

    // Night darkening + restrained bioluminescent glints on fresh plankton & buoyant swimmers
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = `rgba(2,15,57,${(0.54 * (1 - mood)).toFixed(3)})`;
    c.fillRect(0, 0, w, h);

    if (mood < 0.76) {
      c.save();
      c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
      c.globalCompositeOperation = "screen";
      const night = 1 - mood / 0.76;
      for (const food of g.snow) {
        if (food.energy <= 4 || food.source === "waste") continue;
        const q = project(food);
        c.globalAlpha = night * (0.55 + 0.25 * sin(food.id * 3.51 + t * 1.5));
        c.fillStyle = food.source === "feed" ? "#ffd057" : "#75fff1";
        c.beginPath();
        c.arc(q.x, q.y, 1.7, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // Atmospheric glass vignette (matches Shallows)
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263868");
    shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800");
    shade.addColorStop(1, "#00192980");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);

    const vig = c.createRadialGradient(
      w * 0.5,
      h * 0.44,
      min(w, h) * 0.32,
      w * 0.5,
      h * 0.44,
      Math.hypot(w * 0.54, h * 0.61),
    );
    vig.addColorStop(0, "#001c2d00");
    vig.addColorStop(1, "#0012219e");
    c.fillStyle = vig;
    c.fillRect(0, 0, w, h);

    // Follow-camera reticle
    if (s && selected) {
      const len =
        "genome" in selected
          ? bodyVisualLength(selected, scale, s.z)
          : 34;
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

    // Optional diagnostic overlay (OFF by default — unaided view first!)
    if (showOverlay && w > 420) {
      drawDiagnosticPanel(c, g, w, h);
    }
  }

  function drawDiagnosticPanel(c: C, g: Strata, vw: number, vh: number) {
    const pw = 232;
    const ph = 152;
    const px = 22;
    const py = vh - ph - 98;
    c.save();
    c.fillStyle = "rgba(5, 25, 38, 0.84)";
    c.strokeStyle = "rgba(210, 255, 245, 0.28)";
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(px, py, pw, ph, 14);
    c.fill();
    c.stroke();

    c.fillStyle = "#c8f2e8";
    c.font = "500 11px Rubik, system-ui, sans-serif";
    c.fillText("Tissue vs Depth (filter=cyan · jaw=gold · gut=amber)", px + 10, py + 18);

    const gx = px + 14;
    const gy = py + 28;
    const gw = pw - 28;
    const gh = ph - 46;
    c.strokeStyle = "rgba(255,255,255,0.16)";
    c.strokeRect(gx, gy, gw, gh);

    for (const b of g.bodies) {
      const { filter, jaw, gut } = b.genome;
      // X-axis: filter (-1) .. jaw (0) .. gut (+1)
      const axis = (gut - filter) / 16; // -1..1
      const x = gx + (0.5 + axis * 0.46) * gw;
      const y = gy + (1 - b.y / H) * gh;
      const dom =
        filter >= jaw && filter >= gut
          ? "#72f5f0"
          : jaw >= gut
            ? "#ffd25c"
            : "#e69255";
      c.fillStyle = dom;
      c.beginPath();
      c.arc(x, y, 2.7, 0, Math.PI * 2);
      c.fill();
    }

    c.fillStyle = "#9ec4cb";
    c.font = "10px Rubik, system-ui, sans-serif";
    c.fillText("← Filter", gx, py + ph - 5);
    c.fillText("Jaw", gx + gw * 0.45, py + ph - 5);
    c.fillText("Gut →", gx + gw - 30, py + ph - 5);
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
      facing.clear();
      pitch.clear();
      pan = 0.5;
    },
  };
}
