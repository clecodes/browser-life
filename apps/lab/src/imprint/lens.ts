import {
  aquarium,
  average,
  clouds,
  type P,
  type Camera,
} from "../wake/lens.ts";
import { X, Y, edges, patches, wrap } from "../wake/water.ts";
import { THRESHOLD } from "../wake/physics.ts";
import { rough } from "../undertow/tide.ts";
import { signed, type Tape } from "./replay.ts";
import type { Study } from "./study.ts";

export interface Pick {
  edge: number;
  born: number;
}
const blue = "#57ceff",
  amber = "#ffb543",
  silver = "#bfccdc",
  mint = "#56f5c0",
  coral = "#ff836f";
const hue = (v: number) => (v > 0 ? amber : v < 0 ? blue : silver);
const ends = (k: number) => [edges[k].a, edges[k].b];
export function target(tape: Tape, tick: number, pin?: Pick): Pick | undefined {
  if (pin) return pin;
  const story = tape.story;
  if (!story || tick < story.b.parentBorn || tick >= story.child.event.tick)
    return;
  const { b } = story;
  if (tick < b.launch) return { edge: b.parent, born: b.parentBorn };
  if (tick >= b.tick) return { edge: b.edge, born: b.tick };
}
export const legends = {
  memory: [
    [blue, "Blue means rough"],
    [amber, "Amber means rough"],
    [silver, "No memory"],
  ],
  outcome: [
    [mint, "Correct"],
    [coral, "Miss"],
    [silver, "No harvest"],
  ],
  charge: [
    ["#ac92ff", "Low charge"],
    ["#ffcc45", "Near discharge"],
  ],
};
export type Layer = keyof typeof legends;
export function lens(canvas: HTMLCanvasElement) {
  const paint = aquarium(canvas);
  const hit: { a: P; b: P; pick: Pick }[] = [];
  const pick = (x: number, y: number) => {
    let best = 14,
      result: Pick | undefined;
    for (const { a, b, pick } of hit) {
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const u = Math.max(
        0,
        Math.min(
          1,
          ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1),
        ),
      );
      const d = Math.hypot(x - a.x - u * dx, y - a.y - u * dy);
      if (d < best) {
        best = d;
        result = pick;
      }
    }
    return result;
  };
  function draw(
    run: Study,
    tape: Tape,
    cam: Camera,
    follow: boolean,
    layer: Layer,
    trails: boolean,
    pin?: Pick,
    colourBy?: (edge: number) => string,
  ) {
    hit.length = 0;
    const { now: t, tank, tide: m } = run,
      w = tank.w,
      s = w.sea;
    const story = !pin ? tape.story : undefined,
      b = story?.b;
    const selected = target(tape, t, pin);
    const alive =
      selected && w.bonds.get(selected.edge)?.born === selected.born
        ? selected.edge
        : undefined;
    const guided =
      story && b && t >= b.parentBorn && t <= story.child.event.tick;
    const route = !!(
      guided &&
      b &&
      t >= b.launch &&
      t <= story.initial.tick + 10
    );
    const bid = story?.bid?.tick === t ? story.bid : undefined;
    const actions = pin ? [] : tape.atPort(t);
    let focus;
    if (follow && pin) focus = average(ends(pin.edge));
    if (follow && guided && story && b) {
      // Ease the camera only. The packet itself always moves one face per step.
      const p = average(
        (t < b.launch ? story.parent : story.child).links.flatMap(ends),
      );
      const q = average([...ends(b.parent), ...ends(b.edge)]);
      const u = Math.max(
        0,
        Math.min(
          1,
          (t - b.launch + 10) / 10,
          (story.initial.tick + 20 - t) / 10,
        ),
      );
      const blend = u * u * (3 - 2 * u);
      focus = {
        x: p.x + wrap(q.x - p.x, X) * blend,
        y: p.y + wrap(q.y - p.y, Y) * blend,
        h: p.h + (q.h - p.h) * blend,
      };
    }
    // Dim unrelated structures only in close-up. Check the birth time so
    // a later occupant of this site never gets the selected link's mark.
    const group = new Set<number>();
    if (focus && alive !== undefined) {
      group.add(alive);
      for (const k of group)
        for (const j of edges[k].near) if (s.voltage[j]) group.add(j);
    }
    const opacity = (k: number) => (group.size && !group.has(k) ? 0.31 : 1);
    const outcomes = new Map(m.recent.map((p) => [p.edge, p]));
    const ink = (k: number) => {
      if (colourBy) return colourBy(k);
      if (layer === "charge")
        return (
          "hsl(" +
          (260 - 217 * Math.min(1, s.voltage[k] / THRESHOLD)) +
          " 100% 66%)"
        );
      if (layer === "outcome") {
        const p = outcomes.get(k);
        return !p || m.born[k] !== p.born
          ? silver
          : p.predicted === p.rough
            ? mint
            : coral;
      }
      return hue(m.weight[k]);
    };
    const floor = Uint8Array.from(
      { length: X * Y },
      (_, i) => +rough(m.cfg, t, i),
    );
    paint(
      { w, now: t, scene: [], expected: undefined },
      follow && !focus ? { ...cam, zoom: cam.zoom / 2.5 } : cam,
      false,
      true,
      {
        focus,
        links: [],
        missing: [],
        braced: m.until,
        roughFloor: floor,
        ceiling: 45,
        instrument: {
          ink,
          opacity,
          draw(c, screen, project) {
            const across = (k: number, fn: (a: P, b: P) => void) => {
              const p = screen[edges[k].a],
                q = screen[edges[k].b];
              if (
                Math.abs(p.z - q.z) < 2 &&
                Math.hypot(p.x - q.x, p.y - q.y) < 2 * p.k
              )
                fn(p, q);
            };
            const line = (a: P, b: P, color: string, width: number) => {
              c.strokeStyle = color;
              c.lineWidth = width;
              c.beginPath();
              c.moveTo(a.x, a.y);
              c.lineTo(b.x, b.y);
              c.stroke();
            };
            const ring = (
              x: number,
              y: number,
              r: number,
              color: string,
              width = 1.7,
            ) => {
              c.beginPath();
              c.arc(x, y, r, 0, 2 * Math.PI);
              c.strokeStyle = color;
              c.lineWidth = width;
              c.stroke();
            };
            const label = (p: P, text: string, color: string, up = true) => {
              const w = canvas.clientWidth,
                h = canvas.clientHeight;
              if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) return;
              c.font = "600 " + (w < 520 ? 11 : 13) + "px system-ui";
              const size = c.measureText(text).width + 22;
              const x = Math.max(9, Math.min(w - size - 9, p.x - size / 2));
              const y = Math.max(
                55,
                Math.min(
                  h - 94,
                  p.y + (up ? -1 : 1) * Math.max(43, p.k * 0.66) - 14,
                ),
              );
              line(p, { ...p, x: x + size / 2, y: y + 14 }, color, 1.1);
              c.beginPath();
              c.roundRect(x, y, size, 28, 7);
              c.fillStyle = "#031724f7";
              c.fill();
              c.strokeStyle = color;
              c.lineWidth = 1.2;
              c.stroke();
              c.fillStyle = color;
              c.fillText(text, x + 11, y + 18.5);
            };
            c.save();
            for (const edge of s.bonded)
              across(edge, (a, b) => {
                hit.push({ a, b, pick: { edge, born: m.born[edge] } });
                const v = m.weight[edge];
                c.globalAlpha = opacity(edge);
                // Ticks across a live link encode magnitude, hue encodes sign.
                const n = !colourBy && layer === "memory" ? Math.abs(v) : 1;
                const dx = b.x - a.x,
                  dy = b.y - a.y,
                  d = Math.hypot(dx, dy);
                if (d < 10) return;
                const radius = Math.min(6, Math.max(2, a.k * 0.09));
                for (let j = 0; j < n; j++) {
                  const u = 0.5 + (j - (n - 1) / 2) * 0.122;
                  const x = a.x + dx * u,
                    y = a.y + dy * u;
                  const a1 = {
                      ...a,
                      x: x + (radius * dy) / d,
                      y: y - (radius * dx) / d,
                    },
                    b1 = {
                      ...a,
                      x: x - (radius * dy) / d,
                      y: y + (radius * dx) / d,
                    };
                  line(a1, b1, "#031927", Math.max(3, d * 0.072));
                  line(a1, b1, ink(edge), Math.max(1.8, d * 0.048));
                }
              });
            c.globalAlpha = 1;
            if (trails)
              for (const mark of tape.recent(t))
                across(mark.edge, (a, z) => {
                  const age = t - mark.tick;
                  c.globalAlpha = (1 - age / 16) * 0.9;
                  const x = (a.x + z.x) / 2,
                    y = (a.y + z.y) / 2;
                  switch (mark.kind) {
                    case "sample":
                      ring(x, y, 4 + age * 0.9, hue(mark.weight!));
                      break;
                    case "build":
                    case "bridge":
                    case "redirect":
                      line(a, z, mint, mark.kind === "build" ? 2.4 : 5);
                      break;
                    case "refusal":
                    case "failed":
                      line(
                        { ...a, x: x - 4, y: y - 4 },
                        { ...a, x: x + 4, y: y + 4 },
                        coral,
                        1.7,
                      );
                      line(
                        { ...a, x: x + 4, y: y - 4 },
                        { ...a, x: x - 4, y: y + 4 },
                        coral,
                        1.7,
                      );
                      break;
                    case "hit":
                    case "brace":
                      ring(x, y, 7 + age * 0.4, "#dbaaff", 2.5);
                      break;
                    default:
                      c.setLineDash([4, 5]);
                      line(
                        a,
                        z,
                        mark.kind === "pulse" ? "#ffe195" : coral,
                        2.2,
                      );
                      c.setLineDash([]);
                  }
                });
            c.globalAlpha = 1;
            // Retrospective path stops exactly at the signal's current face.
            if (route && b && story) {
              let face = b.origin,
                prev = project(clouds[face]);
              const origin = prev;
              if (trails) {
                c.globalAlpha = 0.65;
                c.setLineDash([4, 5]);
                for (const k of story.parent.links)
                  across(k, (a, z) => line(a, z, "#fff0bf", 2));
                c.setLineDash([]);
                c.globalAlpha = 1;
              }
              for (let i = b.launch; i < Math.min(t, b.arrival); i++) {
                face = patches[face].next[b.d];
                const p = project(clouds[face]);
                if (
                  Math.abs(prev.z - p.z) < 2 &&
                  Math.hypot(prev.x - p.x, prev.y - p.y) < 2 * prev.k
                ) {
                  c.setLineDash([4, 6]);
                  line(prev, p, "#ffefab", 2);
                  c.setLineDash([]);
                }
                ring(prev.x, prev.y, 3, "#ffe98c", 2);
                prev = p;
              }
              if (t < b.tick) {
                ring(prev.x, prev.y, 12, "#fff2b3", 2);
                label(
                  prev,
                  (t < b.arrival ? "In flight  " : "Landed  ") +
                    signed(b.weight),
                  "#fff2b3",
                );
              } else if (trails && Math.abs(origin.x - prev.x) > 135)
                label(origin, "Parent trace", "#ffedc3", false);
            }
            for (const [index, action] of actions.entries())
              across(action.edge, (a, z) => {
                const broken =
                  action.kind === "shear" || action.kind === "dissolve";
                c.setLineDash(broken ? [4, 4] : []);
                line(
                  a,
                  z,
                  broken ? coral : action.kind === "join" ? mint : "#dbb3ff",
                  5,
                );
                c.setLineDash([]);
                label(
                  { ...a, x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 },
                  action.kind === "hit"
                    ? "Hit absorbed"
                    : broken
                      ? "Lost"
                      : action.kind,
                  broken ? coral : "#dbedff",
                  index % 2 === 1,
                );
              });
            if (bid)
              across(bid.port, (a, z) => {
                c.setLineDash(bid.choice ? [] : [5, 5]);
                line(a, z, bid.choice ? mint : coral, 5);
                c.setLineDash([]);
              });
            if (alive !== undefined)
              across(alive, (a, z) => {
                const mid = { ...a, x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 };
                const color = "#f8ffff";
                ring(mid.x, mid.y, Math.max(10, 0.22 * a.k), "#031d30", 4);
                ring(mid.x, mid.y, Math.max(10, 0.22 * a.k), color, 2);
                const name = pin
                  ? "Link " + alive
                  : bid
                    ? bid.choice
                      ? bid.pivotal
                        ? "Joined"
                        : "Offered"
                      : "Refused"
                    : t < b!.launch
                      ? "Parent"
                      : "Child";
                const above = bid
                  ? mid.y <
                    (screen[edges[bid.port].a].y +
                      screen[edges[bid.port].b].y) /
                      2
                  : true;
                label(
                  mid,
                  name + "   ·   " + signed(bid?.weight ?? m.weight[alive]),
                  color,
                  above,
                );
              });
            c.restore();
          },
        },
      },
    );
  }
  return { draw, pick };
}
