// The front glass shared by every world in this programme. It knows about
// water, sand, plants, particles and bodies. It knows nothing about species:
// each world hands it a painter that draws a body from that body's own state.
import { H, L, W, clip, type Point } from "../../tidepool/water";
import { landscape, waterlight, blades } from "../../shallows/habitat";
const { abs, min, max, sin } = Math;
type C = CanvasRenderingContext2D;

export interface Swimmer extends Point {
  id: number;
  vx: number;
  vy: number;
  vz: number;
}
export interface Speck extends Point {
  id: number;
}
export interface Plant extends Point {
  id: number;
}
export interface Near {
  local(p: Point): { x: number; y: number };
  frac: number;
}
export interface Stage<B extends Swimmer, M extends Speck> {
  t: number;
  sun: number; // 0 dark to 1 noon
  flow(p: Point): number;
  plants: readonly Plant[];
  motes: readonly M[];
  bodies: readonly B[];
  // Body length as a share of the scene, and how fast its tail beats.
  length(b: B): number;
  beat(b: B): number;
  // Paints the body facing right in a box about 200 units long. `near` is
  // for a painter that draws something beside the body: `local` gives a
  // place in the water as a place in this body's box, and `frac` is how far
  // the glass is through the present tick, 0 to 1.
  paint(c: C, b: B, phase: number, bite: number, near?: Near): void;
  // A bite in progress: where the food was, how far through, and a colour.
  // `line` draws a stroke from the eater to that place as well.
  bite(b: B): { at: Point; progress: number; colour: string; line?: boolean } | undefined;
  speck(m: M): { colour: string; r: number; glow?: string } | undefined;
  // Optional. A fading line behind each body, this many ticks long. It is
  // kept by the glass and never touches a body.
  trail?: number;
  // Optional. What a body is holding on to, if anything: a line is drawn to
  // it and the body faces it.
  tether?(b: B): Point | undefined;
}

export function glassOf<B extends Swimmer, M extends Speck>(
  glass: HTMLCanvasElement,
) {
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
    pan = 0.5,
    mood = 1,
    snap = true,
    lastAge = 0;
  const facing = new Map<number, number>(),
    pitch = new Map<number, number>(),
    wake = new Map<number, { t: number; x: number; y: number; z: number }[]>();
  type Hit = { x: number; y: number; r: number; who: B };
  let hits: Hit[] = [];
  function size() {
    w = glass.clientWidth;
    h = glass.clientHeight;
    tw = max(w, h * 1.18);
    dpr = min(2, globalThis.devicePixelRatio, 2200 / tw);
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
  function pick(x: number, y: number) {
    let best: B | undefined,
      cost = Infinity;
    for (const a of hits) {
      const d = Math.hypot(x - (a.x * zoom + ox), y - (a.y * zoom + oy));
      if (d < max(18, a.r * zoom) && d < cost) {
        best = a.who;
        cost = d;
      }
    }
    return best;
  }
  function render(
    g: Stage<B, M>,
    selected: B | undefined,
    frac: number,
    dt: number,
    tint?: (b: B) => string | undefined,
    // A plain overlay shows what bodies are doing now: no trails, rings of
    // one size whatever the body's, and holds drawn boldly.
    plain = false,
  ) {
    const t = (g.t + frac) / 12;
    const relax = 1 - Math.exp(-dt * 4);
    // After a jump in time the light is shown as it is, not eased toward.
    if (snap) mood = g.sun;
    else mood += (g.sun - mood) * relax;
    snap = false;
    const elapsed = clip(abs(t - lastAge), 0, 0.16);
    lastAge = t;
    parallax = 0.013 * sin(t * 0.13);
    const at = (m: B) =>
      project({
        x: m.x + frac * m.vx,
        y: m.y + frac * m.vy,
        z: m.z + frac * m.vz,
      });
    const s = selected ? at(selected) : undefined;
    zoom += ((s ? 1.9 : 1) - zoom) * relax;
    const px = s?.x ?? tw * pan,
      py = s?.y ?? h * 0.5;
    ox += (clip(w * 0.5 - zoom * px, w - tw * zoom, 0) - ox) * relax;
    oy += (clip(h * 0.48 - py * zoom, h - h * zoom, 0) - oy) * relax;
    ox = clip(ox, w - tw * zoom, 0);
    oy = clip(oy, h - h * zoom, 0);
    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood);
    const scale = min(tw, h * 2.05);
    for (const m of g.bodies) {
      if (m.y > H * 0.45) continue;
      const p = project({ x: m.x + frac * m.vx, y: 0, z: m.z + frac * m.vz });
      const r = g.length(m) * scale * 0.45;
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.12, 0, 0, 2 * Math.PI);
      c.fillStyle = "rgba(0,27,45," + 0.3 * (1 - m.y / (H * 0.45)) ** 2 + ")";
      c.fill();
    }
    hits = [];
    type Item =
      | { z: number; plant: Plant }
      | { z: number; mote: M }
      | { z: number; body: B };
    const items: Item[] = [];
    for (const plant of g.plants) items.push({ z: plant.z, plant });
    for (const mote of g.motes) items.push({ z: mote.z, mote });
    for (const body of g.bodies) items.push({ z: body.z, body });
    items.sort((a, b) => a.z - b.z);
    const live = new Set<number>();
    for (const item of items) {
      if ("body" in item) {
        const m = item.body;
        live.add(m.id);
        const { x, y, z } = at(m);
        const length = g.length(m) * scale * (0.74 + 0.46 * z);
        hits.push({ x, y, r: length * 0.5, who: m });
        const grip = g.tether?.(m);
        if (g.trail) {
          // Where it has been, sampled every few ticks and forgotten after
          // `trail` ticks or a jump in time.
          let list = wake.get(m.id);
          if (!list) wake.set(m.id, (list = []));
          const last = list[list.length - 1];
          if (last && (g.t < last.t || g.t - last.t > 60)) list.length = 0;
          if (!list.length || g.t - list[list.length - 1].t >= 4) list.push({ t: g.t, x: m.x, y: m.y, z: m.z });
          while (list.length && g.t - list[0].t > g.trail) list.shift();
          if (list.length > 1 && !plain) {
            c.lineCap = "round";
            c.lineWidth = max(1, length * 0.09);
            for (let i = 1; i < list.length; i++) {
              const a = project(list[i - 1]),
                b = project(list[i]);
              c.strokeStyle = "rgba(214,244,255," + 0.34 * (1 - (g.t - list[i].t) / g.trail) + ")";
              c.beginPath();
              c.moveTo(a.x, a.y);
              c.lineTo(b.x, b.y);
              c.stroke();
            }
          }
        }
        if (grip) {
          const q = project(grip);
          c.strokeStyle = plain ? "rgb(255,240,150)" : "rgba(255,236,170,0.85)";
          c.lineWidth = plain ? 3 : max(1.2, length * 0.08);
          c.lineCap = "round";
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(q.x, q.y);
          c.stroke();
        }
        const prev = facing.get(m.id) ?? (m.vx >= 0 ? 1 : -1);
        const dir = grip ? (grip.x >= m.x ? 1 : -1) : abs(m.vx) < 2 ? Math.sign(prev) || 1 : m.vx > 0 ? 1 : -1;
        const steer = 1 - Math.exp(-elapsed * 5);
        const yaw = prev + (dir - prev) * steer;
        facing.set(m.id, yaw);
        const target = clip(-Math.atan2(m.vy, abs(m.vx) + 12), -0.55, 0.55);
        const angle = pitch.get(m.id) ?? target;
        pitch.set(m.id, angle + (target - angle) * steer);
        const bite = g.bite(m);
        c.save();
        c.translate(x, y);
        const turn = angle * yaw;
        c.rotate(turn);
        const k = length / 200;
        const breadth = 0.3 + 0.7 * abs(yaw);
        const kx = k * breadth * (yaw >= 0 ? 1 : -1);
        c.scale(kx, k);
        c.globalAlpha = m === selected ? 1 : 0.82 + 0.18 * z;
        g.paint(
          c,
          m,
          t * g.beat(m) + m.id,
          bite ? sin(bite.progress * Math.PI) : 0,
          {
            frac,
            local(p) {
              const q = project(p);
              const dx = q.x - x,
                dy = q.y - y;
              return { x: (dx * Math.cos(turn) + dy * sin(turn)) / kx, y: (dy * Math.cos(turn) - dx * sin(turn)) / k };
            },
          },
        );
        c.restore();
        // The overlay is a ring only, so the body keeps the colours of what
        // it has eaten and both can be read on one body.
        const wash = tint?.(m);
        if (wash) {
          c.strokeStyle = wash;
          c.lineWidth = 2.2;
          c.beginPath();
          c.arc(x, y, plain ? 11 : max(5, length * 0.56), 0, 2 * Math.PI);
          c.stroke();
        }
        if (bite) {
          const q = project(bite.at);
          c.globalAlpha = (1 - bite.progress) * 0.9;
          c.strokeStyle = bite.colour;
          if (bite.line) {
            // A bite on another body: a bright stroke from the eater back to
            // where it bit, and a dot there.
            c.strokeStyle = c.fillStyle = "rgb(255, 92, 66)";
            c.lineWidth = 2.6;
            c.lineCap = "round";
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(q.x, q.y);
            c.stroke();
            c.beginPath();
            c.arc(q.x, q.y, 2.6, 0, Math.PI * 2);
            c.fill();
            c.strokeStyle = bite.colour;
          }
          c.lineWidth = 1.5;
          c.beginPath();
          c.arc(q.x, q.y, 2 + bite.progress * length * 0.3, 0, Math.PI * 2);
          c.stroke();
          c.globalAlpha = 1;
        }
      } else if ("plant" in item) {
        const m = item.plant;
        const { x, y, z } = project(m);
        const root = project({ ...m, y: 0 });
        c.save();
        c.globalAlpha = 0.94;
        blades(c, x, root.y, root.y - y, m.id, t, g.flow(m), z);
        c.restore();
      } else {
        const look = g.speck(item.mote);
        if (!look) continue;
        const { x, y, z } = project(item.mote);
        c.fillStyle = look.colour;
        c.beginPath();
        c.arc(x, y, look.r * (0.72 + z * 0.5), 0, 2 * Math.PI);
        c.fill();
      }
    }
    if (facing.size > live.size + 64)
      for (const id of facing.keys())
        if (!live.has(id)) {
          facing.delete(id);
          pitch.delete(id);
          wake.delete(id);
        }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "rgba(2,15,57," + 0.56 * (1 - mood) + ")";
    c.fillRect(0, 0, w, h);
    if (mood < 0.76) {
      c.save();
      c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
      c.globalCompositeOperation = "screen";
      const night = 1 - mood / 0.76;
      for (const m of g.motes) {
        const look = g.speck(m);
        if (!look?.glow) continue;
        const q = project(m);
        c.globalAlpha = night * (0.62 + 0.28 * sin(m.id * 3.51 + t * 1.5));
        c.fillStyle = look.glow;
        c.beginPath();
        c.arc(q.x, q.y, 1.7, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263870");
    shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(0.74, "#00263800");
    shade.addColorStop(1, "#00192985");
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
    vig.addColorStop(1, "#001221a3");
    c.fillStyle = vig;
    c.fillRect(0, 0, w, h);
    if (s && selected) {
      const tx = s.x * zoom + ox,
        ty = s.y * zoom + oy;
      c.strokeStyle = "#e2fff4cc";
      c.lineWidth = 1.65;
      const d = max(22, g.length(selected) * scale * zoom * 0.7);
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.arc(tx, ty, d, Math.PI * 0.5 * i + 0.55, Math.PI * 0.5 * i + 1.02);
        c.stroke();
      }
    }
  }
  size();
  return {
    render,
    size,
    pick,
    drag(dx: number) {
      pan = clip(pan - dx / tw, (0.5 * w) / tw, 1 - (0.5 * w) / tw);
    },
    reset() {
      facing.clear();
      pitch.clear();
      pan = 0.5;
      snap = true;
    },
    jump() {
      snap = true;
    },
  };
}
