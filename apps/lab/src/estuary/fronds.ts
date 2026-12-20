import { strips } from "./meadow";
import type { Estuary } from "./pool.ts";

type Point = { x: number; y: number };
type Project = (point: Point) => Point;
type Brush = CanvasRenderingContext2D;
const { min, sin, cos, PI } = Math;

function stroke(c: Brush, ink: string, width: number) {
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke();
}
function bead(c: Brush, p: Point, radius: number, ink: string) {
  c.beginPath();
  c.arc(p.x, p.y, radius, 0, 2 * PI);
  c.fillStyle = ink;
  c.fill();
}

// Keep the same sampling frame in both views, even once the crop drifts away.
export type BirthMap = { births: (Point & { tick: number })[]; shift: number };
export function birthSites(
  c: Brush,
  project: Project,
  { births, shift }: BirthMap,
  now: number,
  unit: number,
) {
  c.save();
  c.scale(1 / unit, 1 / unit);
  for (const offset of shift ? [-shift, shift] : [0]) {
    for (const { left, right } of strips(offset)) {
      const a = project({ x: left, y: 1792 });
      const b = project({ x: right, y: 512 });
      c.beginPath();
      c.rect(a.x * unit, a.y * unit, (b.x - a.x) * unit, (b.y - a.y) * unit);
      c.fillStyle = offset === shift ? "#bfffc822" : "#1027454d";
      c.fill();
      c.setLineDash([3, 5]);
      stroke(c, offset === shift ? "#cbffdbd4" : "#b8dafe8c", 1);
    }
  }
  c.setLineDash([]);
  for (const birth of births) {
    const p = project(birth);
    const age = now - birth.tick;
    const size = (shift ? 3 : 4) + 6 * Math.max(0, 1 - age / 42);
    c.save();
    c.translate(p.x * unit, p.y * unit);
    c.rotate(PI / 4);
    c.beginPath();
    c.rect(-size, -size, size * 2, size * 2);
    c.fillStyle = "#d6ff97";
    c.fill();
    stroke(c, "#0c3646", 2);
    c.restore();
  }
  c.restore();
}

// Stem bends and food positions come from the same sites used by capture.
// The broad tissue and fine veins are illustrative, like the cell fins.
export function fronds(
  c: Brush,
  g: Estuary,
  project: Project,
  sun: number,
  overlay: boolean,
) {
  const bed = g.bed;
  if (!bed) return;
  const dx = project({ x: 1, y: 0 }).x - project({ x: 0, y: 0 }).x;
  const dy = project({ x: 0, y: 0 }).y - project({ x: 0, y: 1 }).y;
  c.save();
  c.lineJoin = "round";
  for (const [i, s] of bed.stands.entries()) {
    let n = s.blades.length;
    while (n && !s.blades[n - 1].grain) n--;
    const root = project(s);
    c.globalAlpha = 0.72 + 0.28 * sun;
    c.beginPath();
    c.moveTo(root.x, root.y + 16);
    for (let j = 0; j < n; j++) {
      const here = project(s.blades[j]);
      c.lineTo(here.x, here.y);
    }
    stroke(c, "#062f36cf", 23);
    stroke(c, i % 3 === 2 ? "#438557" : "#27765b", 16);
    stroke(c, "#caf99f8c", 5);
    for (const sign of [-1, 1]) {
      c.beginPath();
      c.moveTo(root.x, root.y - 15);
      c.quadraticCurveTo(
        root.x + sign * 22,
        root.y + 20,
        root.x + sign * 87 * dx,
        root.y + 31 * dy,
      );
      stroke(c, "#163f37e6", 15);
      stroke(c, "#b2c6799e", 4);
    }
    bead(c, root, 23, "#183b38");
    bead(c, { x: root.x, y: root.y - 5 }, 13, "#cfdb83");
    for (const [j, site] of s.blades.entries()) {
      const p = project(site);
      if (!site.grain) {
        if (overlay && j < n) {
          bead(c, p, 16, "#082b38");
          stroke(c, "#ccffe899", 3);
        }
        continue;
      }
      const phase = i * 23 + j * 7;
      const age = min(1, (1 + g.t - site.since) / 17);
      const sign = (j + i) % 2 ? 1 : -1;
      const curl = sin(phase + g.t / 49) * 26;
      const tip = j === n - 1;
      const length =
        (tip ? 317 : 221) + 48 * cos(phase) + (site.grain.kind > 0 ? 24 : 0);
      const bend = (tip ? 57 : 155) + 38 * sin(phase) + curl;
      const gold = site.grain.kind > 0;
      const charged = !!site.grain.energy;
      c.save();
      c.globalAlpha = (overlay ? 0.38 : 0.98) * (0.76 + sun * 0.24);
      c.translate(p.x, p.y);
      c.scale(dx * sign * (0.4 + 0.6 * age), dy * (0.35 + 0.65 * age));
      const green = c.createLinearGradient(0, 0, bend, -length);
      green.addColorStop(0, "#06453f");
      green.addColorStop(0.58, gold ? "#7da435" : "#159268");
      green.addColorStop(
        1,
        charged ? (gold ? "#daf47b" : "#89e3b5") : "#4f9c78",
      );
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(
        -41,
        -length * 0.59,
        bend * 0.91 - 60,
        -length * 0.45,
        bend,
        -length,
      );
      c.bezierCurveTo(
        bend + curl + 58,
        -length * 0.51,
        91,
        -length * 0.1,
        0,
        0,
      );
      c.fillStyle = green;
      c.fill();
      stroke(c, gold ? "#bdf77cbe" : "#92f7c7c9", 4);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(
        35,
        -length * 0.39,
        bend + curl * 0.45,
        -length * 0.48,
        bend,
        -length + 3,
      );
      stroke(c, "#dbffa78a", 4);
      for (let k = 1; k < 5; k++) {
        const f = k / 6;
        c.beginPath();
        c.moveTo(bend * f, -length * f);
        c.quadraticCurveTo(
          bend * f + 23,
          -length * f - 7,
          bend * f + 33,
          -length * f - 33,
        );
        stroke(c, "#efffa450", 2);
      }
      c.restore();
      c.globalAlpha = 1;
      const tint = gold ? "#ffe06b" : "#79ffff";
      if (charged) {
        const light = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 61);
        light.addColorStop(0, tint + "ae");
        light.addColorStop(1, tint + "00");
        c.fillStyle = light;
        c.fillRect(p.x - 61, p.y - 61, 122, 122);
      }
      bead(
        c,
        p,
        charged ? 24 : 14,
        charged ? (gold ? "#9a521c" : "#0a646d") : "#164739",
      );
      bead(c, p, charged ? 17 : 9, charged ? tint : "#6caa71");
      if (charged) bead(c, { x: p.x - 4, y: p.y - 7 }, 7, "#ffffee");
    }
  }
  c.restore();
}

export function plucks(c: Brush, g: Estuary, project: Project) {
  if (!g.bed) return;
  for (const bite of g.bed.bites) {
    const p = project(bite),
      end = project(bite.cell);
    const f = (g.t - bite.tick + 1) / 14;
    const ink = bite.kind > 0 ? "#ffe271" : "#89ffff";
    c.save();
    c.globalAlpha = 1 - f;
    c.beginPath();
    c.arc(p.x, p.y, 40 + 90 * f, 0, 2 * PI);
    stroke(c, "#dcff91", 7);
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4 + bite.index;
      bead(
        c,
        { x: p.x + cos(a) * f * 125, y: p.y + sin(a) * f * 110 - 74 * f },
        12,
        "#d7ff85",
      );
    }
    c.globalAlpha = min(1, (1 - f) * 3);
    const x = p.x + (end.x - p.x) * f,
      y = p.y + (end.y - p.y) * f - sin(f * PI) * 42;
    bead(c, { x, y }, 28, ink);
    stroke(c, "#133e3c", 5);
    bead(c, { x: x - 6, y: y - 8 }, 10, "#ffffef");
    c.restore();
  }
}
