import {
  X,
  Z,
  cell,
  clip,
  currents,
  key,
  settle,
  type Point,
} from "./water.ts";
import {
  MASS,
  dist2,
  grain,
  inside,
  open,
  other,
  record,
  type Grain,
  type Tank,
} from "./matter.ts";
import { bins, dock, move, near, spoke } from "./mechanics.ts";

export function field(s: Tank) {
  const f = s.field;
  f.drag.fill(0);
  f.shade.fill(0);
  for (const p of s.grains) {
    const site = cell(p);
    const i =
      s.mode === "shifted"
        ? site - (site % (X * Z)) + ((site + 32) % (X * Z))
        : site;
    f.shade[i] += 70 + 22 * p.pigment;
    f.drag[i] += p.joint ? 90 : p.next && p.prev ? 57 : 25;
  }
  currents(f, s.tick, s.mode);
}

// An individual snow flake is one matter unit, including after dissolution.
function feed(s: Tank) {
  const b = bins(s.grains);
  let keep = 0;
  for (let k = 0; k < s.snow.length; k++) {
    const flake = s.snow[k],
      r = key(s.seed, s.tick, k + 1048576);
    settle(flake, s.field, r);
    const pick: { p?: Grain } = {};
    let best = 194 ** 2;
    if ((r & 0x3000) === 0)
      near(b, flake, (p) => {
        const d = dist2(p, flake);
        if (
          p.food < MASS &&
          (d < best || (d === best && pick.p && p.id < pick.p.id))
        ) {
          pick.p = p;
          best = d;
        }
      });
    if (pick.p) pick.p.food++;
    else s.snow[keep++] = flake;
  }
  s.snow.length = keep;
}
function dissolve(s: Tank, p: Grain) {
  if (p.prev) open(s, p.prev);
  if (p.next) open(s, p);
  for (let i = 0; i < MASS + p.food; i++)
    s.snow.push({ x: p.x, y: p.y, z: p.z });
  s.counts.losses++;
  record(s, "loss", p, null);
}
function condense(s: Tank, p: Grain) {
  const v = spoke(p);
  const at: Point = { x: p.x + v.x, y: p.y + v.y, z: p.z + v.z };
  inside(at);
  if (s.grains.some((g) => dist2(g, at) < 170 ** 2)) return;
  const q = grain(++s.serial, at, s.seed, s.tick, p.id);
  const roll = key(s.seed, s.tick, p.id + 40007);
  q.pigment = clip(
    p.pigment + ((roll & 7) === 0 ? (roll & 8 ? 1 : -1) : 0),
    0,
    7,
  );
  if (q.pigment !== p.pigment) s.counts.mutations++;
  q.cool = 12;
  p.food -= MASS;
  s.grains.push(q);
  s.counts.builds++;
  record(s, "grow", p, q);
}

// Sample all neighbours before advancing the refractory clocks. A pulse
// needs charge at the recipient. Only transmission across a joint repairs it.
export function excite(s: Tank) {
  const firing: Grain[] = [];
  for (const p of s.grains) {
    const i = cell(p),
      r = key(s.seed, s.tick, p.id + 9403);
    if (p.cool) p.cool--;
    const gain = s.field.light[i] * (5 + p.pigment);
    p.energy = Math.min(256, p.energy + ((gain + (r & 1023)) >> 10));
    const q = other(p);
    const local = p.next?.flash === 8 || p.prev?.flash === 8;
    const across = q?.flash === 8;
    if (
      p.flash === 0 &&
      p.energy >= 48 &&
      (p.energy >= 244 || local || across)
    ) {
      firing.push(p);
      if (across && p.joint && s.mode !== "quiet") {
        s.counts.relays++;
        p.joint.strength = Math.min(620, p.joint.strength + 130);
        // A pulse crossing a spring draws a loose unit toward a fuller
        // deposit. Endpoints cannot both fire and be a source on this tick.
        if (q && q.food > 0 && p.food >= q.food && p.food < MASS) {
          q.food--;
          p.food++;
          s.counts.carried++;
        }
      }
    }
  }
  for (const p of s.grains) if (p.flash) p.flash--;
  for (const p of firing) {
    p.flash = 12;
    p.energy -= Math.min(158, p.energy);
    s.counts.flashes++;
    if (p.food >= MASS && p.prev && p.next) condense(s, p);
  }
}

function weather(s: Tank) {
  const keep: Grain[] = [];
  for (const p of s.grains) {
    const i = cell(p),
      h = s.field.heat[i],
      r = key(s.seed, s.tick, p.id + 9929);
    // Strong interior contacts protect material. The temperature extremes
    // weather exposed surfaces. Even a maintained rim pays a nonzero cost.
    const strain = Math.max(0, h - 540) + Math.max(0, 260 - h);
    p.wear += 1 + +(!p.prev || !p.next) + (strain >> 7);
    if (p.wear > 3200 + (key(s.seed, p.id, 872) & 2047)) {
      dissolve(s, p);
      continue;
    }
    if (p.next && s.tick - p.rimAt > 30 && (r & 65535) < 18 + (strain >> 1))
      open(s, p);
    keep.push(p);
  }
  s.grains = keep;
}
export function tick(s: Tank) {
  s.tick++;
  field(s);
  feed(s);
  excite(s);
  weather(s);
  move(s);
  dock(s);
}
