import { cos, cell, H, L, W, clip, type Point } from "../tidepool/water";
import { angles, type Body, type Tank } from "./model";
import { swimmer, pigment } from "./anatomy";
import { profile } from "./filament";
import { landscape, waterlight, blades } from "../shallows/habitat";
const { abs, min, max, sin, PI } = Math;

// Perspective and camera match Shallows. Projected area scales with the
// measured material held in this store, independently of its family.
function span(m: Body, scale: number) {
  return scale * 0.073 * Math.sqrt(m.mass / 18) * (0.73 + (0.49 * m.z) / L);
}
// Match the illustrated chain in anatomy.ts and filament.ts. Frame the full
// bend, including room for the moving paddles, instead of centering the head.
export function bounds(m: Body) {
  const jointed = m.word || m.fabric;
  let left = jointed ? -68 : -162,
    right = 80,
    top = -65,
    bottom = 65,
    x = 0,
    y = 0;
  const step = m.fabric ? 35 : 33;
  for (const a of jointed ? angles(m) : []) {
    x -= step * Math.cos((a * PI) / 180);
    y -= step * sin((a * PI) / 180);
    top = min(top, y - 82);
    bottom = max(bottom, y + 82);
    left = min(left, x - 52);
    right = max(right, x + 52);
  }
  return {
    width: right - left,
    height: bottom - top,
    cx: (left + right) / 2,
    cy: (top + bottom) / 2,
  };
}
export function aquarium(glass: HTMLCanvasElement) {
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
  // Weak keys allow deaths to be collected during unattended long runs.
  type Pose = {
    yaw: number;
    pitch: number;
    phase: number;
    tick: number;
    rate: number;
  };
  let poses = new WeakMap<Body, Pose>();
  type Hit = { x: number; y: number; r: number; who: Body };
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
    let best: Body | undefined,
      cost = Infinity;
    for (const a of hits) {
      const d = Math.hypot(x - (a.x * zoom + ox), y - (a.y * zoom + oy));
      if (d < max(20, a.r * zoom) && d < cost) {
        best = a.who;
        cost = d;
      }
    }
    return best;
  }
  function glints(
    g: Tank,
    m: Body,
    frac: number,
    x: number,
    y: number,
    length: number,
  ) {
    const meal = g.t - m.lastMeal + frac;
    const age = g.t - m.born + frac;
    const bite = meal < 8 ? sin((meal * PI) / 8) : 0;
    // Keep the exchange at its recorded endpoints, even when the
    // chain has moved or lost that plate since. No flash at the nose.
    const r = length / 168;
    c.save();
    c.lineCap = "round";
    if (meal < 8 && m.lastFood?.at) {
      const q = project(m.lastFood);
      const p = project(m.lastFood.at);
      const ink = pigment[m.lastFood.source];
      c.globalAlpha = 1 - meal / 8;
      c.strokeStyle = ink;
      c.lineWidth = 2.8 * r;
      c.beginPath();
      c.moveTo(q.x, q.y);
      c.lineTo(p.x, p.y);
      c.stroke();
      c.beginPath();
      c.arc(q.x, q.y, (5 + meal * 1.7) * r, 0, 2 * PI);
      c.stroke();
      c.fillStyle = ink;
      c.beginPath();
      c.arc(p.x, p.y, (6 + 5 * bite) * r, 0, 2 * PI);
      c.fill();
      c.fillStyle = "#ffffe4";
      c.beginPath();
      c.arc(p.x, p.y, 4 * r, 0, 2 * PI);
      c.fill();
    }
    if (m.cutAt && m.snap && g.t - m.snap < 14) {
      const p = project(m.cutAt);
      const hinge = g.hinges.get(m);
      const f = (g.t + frac - m.snap) / 14;
      c.globalAlpha = 1 - f;
      if (hinge) {
        const q = project(hinge);
        c.strokeStyle = "#ff98ab";
        c.lineWidth = 3.5 * r;
        c.beginPath();
        c.moveTo(q.x, q.y);
        c.lineTo(p.x, p.y);
        c.stroke();
      }
      c.save();
      c.translate(p.x, p.y);
      c.strokeStyle = "#fff9bc";
      c.lineWidth = 3 * r;
      const reach = (5 + f * 21) * r;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        c.rotate(PI / 3);
        c.moveTo(0, reach);
        c.lineTo(0, reach + 7 * r);
      }
      c.stroke();
      c.restore();
    }
    if (g.t - m.scar < 10) {
      const f = (g.t + frac - m.scar) / 10;
      c.globalAlpha = 1 - f;
      c.strokeStyle = "#ff7654";
      c.lineWidth = 4 * r;
      c.beginPath();
      c.arc(x, y, (19 + f * 14) * r, -2.5, -0.6);
      c.stroke();
    }
    if (m.parent && age < 14) {
      c.globalAlpha = 1 - age / 14;
      c.strokeStyle = "#cbfff5";
      c.lineWidth = 2.6 * r;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.arc(x, y, (23 + age) * r, side * 1.55 - 0.6, side * 1.55 + 0.6);
        c.stroke();
      }
    }
    c.restore();
  }
  function render(
    g: Tank,
    selected: Body | undefined,
    frac: number,
    dt: number,
    { magnified, hidden }: { magnified: boolean; hidden: boolean },
  ) {
    const t = (g.t + frac) / 12;
    const sun = clip(g.sky().sun / 840, 0, 1);
    const relax = 1 - Math.exp(-dt * 4);
    mood = lastAge === 0 ? sun : mood + (sun - mood) * relax;
    const elapsed = clip(t - lastAge, 0, 0.16);
    lastAge = t;
    parallax = 0.013 * sin(t * 0.13);
    const interpolate = (m: Body) =>
      project({
        x: m.x + frac * m.vx,
        y: m.y + frac * m.vy,
        z: m.z + frac * m.vz,
      });
    const s = selected && interpolate(selected);
    const scale = min(tw, h * 2.05);
    const lengthOf = (m: Body) =>
      span(m, scale) * (m.braid ? 1.35 : g.round >= 20 ? 1.24 : 1);
    const jointed = (m: Body) => g.round >= 14 && (m.word || m.fabric);
    let target = s ? 2.05 : 1,
      px = s?.x ?? tw * pan,
      py = s?.y ?? h * 0.5,
      ax = 0.5,
      ay = s && s.y > h * 0.64 ? 0.52 : 0.46;
    if (magnified && selected && s) {
      const { width, height, cx, cy } = bounds(selected);
      const unit = lengthOf(selected) / 168;
      const yaw =
        poses.get(selected)?.yaw ??
        (jointed(selected)
          ? cos(selected.heading) / 1024
          : selected.vx < 0
            ? -1
            : 1);
      px += cx * (selected.braid ? profile(yaw) : yaw) * unit;
      py += cy * unit;
      // On a phone the tank extends past the glass. Let a long strand
      // use more of the available width and ease back to fit its tail.
      const available = w < h ? 0.9 * w : 0.74 * w;
      target = clip(
        min(available / (width * unit), (h * 0.76) / (height * unit)),
        1,
        4,
      );
      if (hidden) ay = 0.5;
      else if (w <= 640 && h > 480) ay = selected.y < H * 0.4 ? 0.66 : 0.35;
      else ax += min(0.21, 165 / w);
    }
    // Interpolate both ends of the transform together so a swimmer stays
    // in frame during zoom. A deep link starts on the requested framing.
    const ease = magnified && dt >= 1 ? 1 : relax;
    zoom += (target - zoom) * ease;
    ox += (clip(w * ax - target * px, w - tw * target, 0) - ox) * ease;
    oy += (clip(h * ay - target * py, h - h * target, 0) - oy) * ease;
    ox = clip(ox, w - tw * zoom, 0);
    oy = clip(oy, h - h * zoom, 0);
    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, ox * dpr, oy * dpr);
    c.drawImage(terrain, 0, 0, tw, h);
    waterlight(c, tw, h, t, mood);
    const night = 1 - mood;
    c.fillStyle = "rgba(2,15,57," + 0.52 * night + ")";
    c.fillRect(0, 0, tw, h);
    if (g.soil)
      for (const [i, n] of g.soil.stock.entries()) {
        if (!n) continue;
        const p = project({
          x: (i % 13) * 512 + 256,
          y: 20,
          z: ((i / 13) | 0) * 512 + 256,
        });
        const r = scale * 0.039;
        c.fillStyle = "rgba(255,211,115," + Math.min(0.34, n * 0.014) + ")";
        c.beginPath();
        c.ellipse(p.x, p.y, r, r * 0.19, 0, 0, 2 * PI);
        c.fill();
        for (let j = 0; j < Math.min(n, 22); j++) {
          c.fillStyle = "#ffe2a48a";
          c.beginPath();
          c.arc(
            p.x + r * 0.86 * sin(17 * j + i),
            p.y + r * 0.15 * sin(13 * j + 41 * i),
            0.9,
            0,
            PI * 2,
          );
          c.fill();
        }
      }
    for (const m of g.movers) {
      const p = project({ x: m.x + frac * m.vx, y: 0, z: m.z + frac * m.vz });
      const r = span(m, scale) * 0.45;
      c.beginPath();
      c.ellipse(p.x, p.y, r, r * 0.12, 0, 0, 2 * Math.PI);
      c.fillStyle = "rgba(0,27,45," + 0.22 * (1 - m.y / H) ** 2 + ")";
      c.fill();
    }
    for (const link of g.network.links) {
      const a = interpolate(link.a),
        b = interpolate(link.b);
      const x = (a.x + b.x) / 2,
        y =
          (a.y + b.y) / 2 +
          (span(link.a, scale) + span(link.b, scale)) * 0.37 +
          6 * sin(t * 2 + link.a.id);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.quadraticCurveTo(x, y, b.x, b.y);
      c.lineWidth = 4;
      c.strokeStyle = "#0e52698f";
      c.stroke();
      c.lineWidth = 1.6;
      c.strokeStyle = "#90ffe6dc";
      c.stroke();
      if (link.flow) {
        const f = ((g.t - link.start + frac) % 11) / 11;
        const u = link.flow > 0 ? f : 1 - f,
          v = 1 - u;
        c.fillStyle = "#f0ffaa";
        c.beginPath();
        c.arc(
          a.x * v * v + 2 * x * u * v + b.x * u * u,
          a.y * v * v + 2 * y * u * v + b.y * u * u,
          2 + 0.45 * abs(link.flow),
          0,
          2 * PI,
        );
        c.fill();
      }
    }
    hits = [];
    // From 31 the rooted layer sits behind the free water, with a wash
    // over the reef. Keep the tips at their measured contact positions.
    const reef = g.round >= 31;
    const depth = (p: Point) => p.z - (reef && "height" in p ? L + 1 : 0);
    let wash = reef;
    for (const m of [...g.sites, ...g.snow, ...g.movers].sort(
      (a, b) => depth(a) - depth(b),
    )) {
      if (wash && !("height" in m)) {
        const veil = c.createLinearGradient(0, h * 0.43, 0, h * 0.9);
        veil.addColorStop(0, "#00394b00");
        veil.addColorStop(0.62, "#00334952");
        veil.addColorStop(1, "#032c435f");
        c.fillStyle = veil;
        c.fillRect(0, 0, tw, h);
        if (g.wakes) {
          const [u, v, w] = g.wakes.last;
          c.lineCap = "round";
          for (let j = 0; j < u.length; j++) {
            if (!u[j] && !v[j] && !w[j]) continue;
            const p = {
              x: ((j % 13) + 0.5) * 512,
              y: (Math.floor(j / 78) + 0.5) * 512,
              z: ((Math.floor(j / 13) % 6) + 0.5) * 512,
            };
            const a = project(p),
              b = project({
                x: p.x + u[j] * 14,
                y: p.y + v[j] * 14,
                z: p.z + w[j] * 14,
              });
            c.beginPath();
            c.moveTo(a.x, a.y);
            c.lineTo(b.x, b.y);
            c.lineWidth = 1.7;
            c.strokeStyle = "#c9fffc70";
            c.stroke();
            c.beginPath();
            c.arc(b.x, b.y, 1.4, 0, 2 * PI);
            c.fillStyle = "#c9fffcaf";
            c.fill();
          }
        }
        wash = false;
      }
      const moving = "vx" in m;
      const p = moving ? interpolate(m) : project(m);
      const { x, y, z } = p;
      if (moving) {
        const length = lengthOf(m);
        hits.push({ x, y, r: length * 0.46, who: m });
        const target = clip(-Math.atan2(m.vy, abs(m.vx) + 7), -0.96, 0.96);
        const pose = poses.get(m) ?? {
          yaw:
            (magnified || m.braid) && jointed(m)
              ? cos(m.heading) / 1024
              : m.vx < 0
                ? -1
                : 1,
          pitch: target,
          phase: m.phase,
          tick: g.t,
          rate: 0,
        };
        const steer = 1 - Math.exp(-elapsed * 7);
        const dir =
          (g.round === 6 && m.drive) || jointed(m)
            ? cos(m.heading) / 1024
            : abs(m.vx) < 2
              ? pose.yaw < 0
                ? -1
                : 1
              : Math.sign(m.vx);
        pose.yaw += (dir - pose.yaw) * steer;
        pose.pitch += (target - pose.pitch) * steer;
        if (pose.tick !== g.t) {
          pose.rate =
            (((m.phase - pose.phase + 540) % 360) - 180) / (g.t - pose.tick);
          pose.phase = m.phase;
          pose.tick = g.t;
        }
        poses.set(m, pose);
        const meal = g.t - m.lastMeal + frac;
        const bite = m.lastFood && meal < 8 ? sin((meal * PI) / 8) : 0;
        c.save();
        c.translate(x, y);
        c.rotate(jointed(m) ? 0 : pose.pitch * pose.yaw);
        c.scale(length / 168, length / 168);
        c.globalAlpha =
          m === selected
            ? 1
            : m.braid
              ? (0.9 + 0.1 * z) * (1 - 0.08 * night)
              : (0.78 + 0.22 * z) * (1 - 0.17 * night);
        swimmer(
          c,
          m,
          pose.yaw,
          ((m.phase + pose.rate * frac) * PI) / 180,
          bite,
          night,
          g.round > 20 || (g.round === 20 && g.mode !== "off"),
        );
        c.restore();
        // Only real exchanges light the water. A single ripple marks
        // ingestion at the source, a double pearl marks a new daughter.
        const age = g.t - m.born + frac;
        if (m.braid) {
          glints(g, m, frac, x, y, length);
          continue;
        }
        if (meal < 8 && m.lastFood) {
          const q = project(m.lastFood);
          c.save();
          c.globalAlpha = 0.94 * (1 - meal / 8);
          if (m.lastFood.at) {
            const tip = project(m.lastFood.at);
            c.strokeStyle = "#c3ff81";
            c.lineWidth = 1.8;
            c.beginPath();
            c.moveTo(q.x, q.y);
            c.lineTo(tip.x, tip.y);
            c.stroke();
            c.fillStyle = "#deffa0";
            c.beginPath();
            c.arc(tip.x, tip.y, 3.4, 0, 2 * PI);
            c.fill();
          }
          c.strokeStyle = pigment[m.lastFood.source];
          c.lineWidth = 2;
          c.beginPath();
          c.arc(q.x, q.y, 3 + (meal * length) / 29, 0, 2 * PI);
          c.stroke();
          c.restore();
        }
        if (m.cutAt && m.snap && g.t - m.snap < 14) {
          const rest = project(m.cutAt),
            f = (g.t - m.snap + frac) / 14;
          c.save();
          c.globalAlpha = (1 - f) * 0.95;
          c.lineCap = "round";
          if (g.round >= 20) {
            const hinge = g.hinges.get(m);
            if (hinge) {
              const p = project(hinge);
              c.strokeStyle = "#ffcaec";
              c.lineWidth = 3;
              c.beginPath();
              c.arc(p.x, p.y, 4 + length * f * 0.32, 0, 2 * PI);
              c.stroke();
              c.beginPath();
              c.moveTo(p.x, p.y);
              c.lineTo(rest.x, rest.y);
              c.lineWidth = 1.5;
              c.stroke();
            }
          }
          c.strokeStyle = "#ffab7c";
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(rest.x, rest.y);
          c.stroke();
          c.strokeStyle = "#fff8cd";
          for (let j = 0; j < 6; j++) {
            const a = (j * PI) / 3;
            const r = 5 + f * length * 0.46;
            c.beginPath();
            c.moveTo(rest.x + r * Math.cos(a), rest.y + r * Math.sin(a));
            c.lineTo(
              rest.x + (r + 6) * Math.cos(a),
              rest.y + (r + 6) * Math.sin(a),
            );
            c.stroke();
          }
          c.restore();
        }
        if (g.t - m.scar < 10) {
          const fade = (g.t + frac - m.scar) / 10;
          c.save();
          c.globalAlpha = 1 - fade;
          c.strokeStyle = "#ff8066";
          c.lineWidth = 3;
          c.beginPath();
          c.arc(x, y, length * (0.31 + fade * 0.33), 0, 2 * PI);
          c.stroke();
          c.restore();
        }
        if (m.parent && age < 14) {
          c.save();
          c.globalAlpha = 0.86 * (1 - age / 14);
          c.strokeStyle = "#b6fff8";
          c.lineWidth = 1.5;
          c.beginPath();
          c.arc(x, y, length * (0.36 + age * 0.028), 0, 2 * PI);
          c.stroke();
          c.beginPath();
          c.arc(x, y, length * (0.42 + age * 0.033), 0, 2 * PI);
          c.stroke();
          c.restore();
        }
      } else if ("mass" in m) {
        const root = project({ ...m, y: 0 });
        const len = root.y - y;
        c.save();
        const occludes =
          selected && s && selected.z < m.z && abs(s.x - x) < len * 0.45;
        c.globalAlpha = (!reef && occludes ? 0.33 : 0.9) * (1 - 0.49 * night);
        blades(c, x, root.y, len, m.id, t, g.field.u[cell(m)], z);
        // A branching sheath at the tip. Every amber node is one trapped unit.
        const lace = g.lace[m.id - 1];
        if (lace.length) {
          c.translate(x, y);
          c.scale(scale / 1180, scale / 1180);
          const nodes = [[0, 0]];
          for (let j = 0; j < lace.length; j++) {
            const [px, py] = nodes[Math.floor(j / 2)];
            const dx = (j % 2 ? 1 : -1) * (6 + 3 * Math.sin(j * 3 + m.id));
            const nx = px + dx,
              ny = py - 8 - 3 * Math.sin(j * 0.81);
            nodes.push([nx, ny]);
            c.beginPath();
            c.moveTo(px, py);
            c.quadraticCurveTo(px, py - 5, nx, ny);
            c.lineWidth = 2.5;
            c.strokeStyle = "#ed9351";
            c.stroke();
            c.beginPath();
            c.arc(nx, ny, 3.6, 0, 2 * PI);
            const fresh = clip(1 - (g.t - lace[j].t) / 1440, 0, 1);
            c.fillStyle =
              "hsl(" + (22 + 27 * fresh) + ",94%," + (40 + 36 * fresh) + "%)";
            c.fill();
            c.beginPath();
            c.arc(nx - 1, ny - 1, 1.7, 0, 2 * PI);
            c.fillStyle = "#fffdd6";
            c.fill();
          }
        }
        c.restore();
      } else {
        const bloom = m.source === "bloom";
        if (m.drift !== undefined) {
          c.fillStyle = m.drift > 0 ? "#8dffdc" : "#ffc976";
          c.beginPath();
          c.ellipse(
            x,
            y,
            1.65,
            2 + Math.min(2, Math.abs(m.drift) / 5),
            0,
            0,
            2 * PI,
          );
          c.fill();
          c.fillStyle = "#ffffdc";
          c.fillRect(x - 0.7, y - Math.sign(m.drift) * 1.8, 1.4, 1.4);
          continue;
        }
        if (m.loft) {
          c.save();
          c.translate(x, y);
          if (reef) c.scale(0.74, 0.74);
          c.rotate(0.8 * sin(t * 2 + m.id));
          c.fillStyle = bloom ? "#89ffcce0" : "#8ebec057";
          c.beginPath();
          c.ellipse(0, 0, bloom ? 4.8 : 1.8, bloom ? 2.5 : 2.7, 0, 0, 2 * PI);
          c.fill();
          if (bloom) {
            c.fillStyle = "#f3ffb5";
            c.beginPath();
            c.arc(0, 0, 1.55, 0, 2 * PI);
            c.fill();
          }
          c.restore();
          continue;
        }
        const radius =
          (bloom ? (reef ? 1.6 : 2.2) : m.source === "waste" ? 1.4 : 3.5) *
          (0.75 + z * 0.5);
        c.fillStyle = night > 0.55 && bloom ? "#93fff7" : pigment[m.source];
        c.beginPath();
        c.arc(x, y, radius, 0, 2 * PI);
        c.fill();
        if (m.source !== "waste") {
          c.globalAlpha = 0.08 + night * 0.14;
          c.beginPath();
          c.arc(x, y, radius * 2.45, 0, 2 * PI);
          c.fill();
          c.globalAlpha = 1;
        }
      }
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#00263870");
    shade.addColorStop(0.18, "#00263800");
    shade.addColorStop(reef ? 0.84 : 0.74, "#00263800");
    shade.addColorStop(1, reef ? "#00192954" : "#00192985");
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
    if (s && selected && !hidden) {
      const len = span(selected, scale);
      const tx = s.x * zoom + ox,
        ty = s.y * zoom + oy;
      c.strokeStyle = "#e2fff4cc";
      c.lineWidth = 1.65;
      const d = max(24, len * zoom * 0.68);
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
    toWater,
    drag(dx: number) {
      pan = clip(pan - dx / tw, (0.5 * w) / tw, 1 - (0.5 * w) / tw);
    },
    reset() {
      poses = new WeakMap();
      hits = [];
      lastAge = 0;
      mood = 1;
      zoom = 1;
      ox = (w - tw) * 0.5;
      oy = 0;
      pan = 0.5;
    },
  };
}
