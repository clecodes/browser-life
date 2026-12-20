// Thin section through Tidepool. Only adjacent cells exchange forces. No colony state.
import { meadow, cushion, type MeadowOptions } from "./meadow.ts";
import { gyre } from "./gyre.ts";
import {
  water,
  currents,
  key,
  clip,
  sky,
  W,
  H,
  cos,
  sin,
} from "../tidepool/water.ts";
export type Arm = "live" | "off" | "clone" | "redraw";
export type Grain = {
  x: number;
  y: number;
  id: number;
  kind: number;
  energy: number;
};
export type Node = {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  wx: number;
  wy: number;
  id: number;
  kind: number;
  gate: number;
  drive: number;
  trace: number;
  delta: number;
  fuel: number;
  stock: number;
  pulse: number;
  born: number;
  root: number;
  parent: number;
  gen: number;
  links: Node[];
  fx: number;
  fy: number;
};
type Reef = { x: number; y: number; age: number; kind: number };
export type Event = (
  action: string,
  a: Node,
  t: number,
  b?: Node,
  amount?: number,
) => void;
const at = (a: { x: number; y: number }) =>
  (a.x >> 9) + 13 * (3 + 6 * (a.y >> 9));
const { round: near, min, max } = Math;
const bin = (p: { x: number; y: number }) =>
  1 + (p.x >> 8) + 28 * (1 + (p.y >> 8));
const offsets = [-29, -28, -27, -1, 0, 1, 27, 28, 29];
function connect(a: Node, b: Node) {
  a.links.push(b);
  b.links.push(a);
}
function remove(a: Node, b: Node) {
  a.links.splice(a.links.indexOf(b), 1);
  b.links.splice(b.links.indexOf(a), 1);
}
export function pool(
  round: number,
  seed: number,
  arm: Arm = "live",
  event?: Event,
  detached = false,
  garden = false,
  unbroken = false,
  paidTwin = false,
  freezeAfter = Infinity,
  habitat: MeadowOptions = {},
) {
  const planted = round === 61 && (arm === "live" || arm === "clone");
  const bed = planted ? meadow(habitat.even, habitat.shift) : undefined;
  const buffered = round === 61 && (arm === "live" || arm === "off");
  const seams = new Map<string, number>();
  const pair = (a: Node, b: Node) =>
    a.id < b.id ? a.id + "." + b.id : b.id + "." + a.id;
  const seam = (a: Node, b: Node) => seams.get(pair(a, b));
  const flow = new Map<string, number>();
  function unlink(a: Node, b: Node) {
    if (seams.size) {
      seams.delete(pair(a, b));
      flow.delete(pair(a, b));
    }
    remove(a, b);
  }
  const cooldown = new Map<Node, number>();
  const neutral =
    round > 48 || (round === 48 && (arm === "live" || arm === "off"));
  const branching =
    round > 48 || (round === 48 && (arm === "live" || arm === "clone"));
  const cement = round === 45 && arm !== "redraw",
    oldSites = new Uint8Array(546);
  const ripple = round === 44 && arm !== "off",
    contract = ripple && arm !== "clone",
    drag = contract && arm !== "redraw";
  const packets: { from: Node; to: Node; tick: number }[] = [];
  const sparks: typeof packets = [];
  const scraps: typeof packets = [];
  const jets = new Map<Node, [number, number]>();
  let omitted: [number, number, number] | undefined;
  let sealed: [number, number] | undefined;
  const field = water(),
    nodes: Node[] = [],
    dust: Grain[] = [],
    reefs: Reef[] = [];
  const rolls = gyre(),
    stream = round >= 46 && !(round === 46 && arm === "off"),
    smooth = stream && !(round === 46 && arm === "redraw");
  const u = (p: { x: number; y: number }, i = at(p)) =>
    smooth ? rolls.u(p.x, p.y) : field.u[i];
  const v = (p: { x: number; y: number }, i = at(p)) =>
    smooth ? rolls.v(p.x, p.y) : field.v[i];
  const direct =
    round > 47 || (round === 47 && (arm === "live" || arm === "clone"));
  const midpoint =
    round > 47 || (round === 47 && (arm === "live" || arm === "redraw"));
  function carry(
    a: Pick<Node, "x" | "y" | "vx" | "vy" | "wx" | "wy">,
    fx = 0,
    fy = 0,
  ) {
    let dx = u(a),
      dy = v(a);
    if (midpoint) {
      const x = a.x + near(dx / 2),
        y = a.y + near(dy / 2);
      dx = rolls.u(x, y);
      dy = rolls.v(x, y);
    }
    if (buffered) {
      fx += cushion(a.x, W);
      fy += cushion(a.y, H);
    }
    a.vx = clip(
      direct
        ? dx + near(((a.vx - a.wx) * 3 + fx) / 4)
        : near((3 * a.vx + dx + fx) / 4),
      -50,
      50,
    );
    a.vy = clip(
      direct
        ? dy + near(((a.vy - a.wy) * 3 + fy) / 4)
        : near((3 * a.vy + dy + fy) / 4),
      -50,
      50,
    );
    a.wx = direct ? dx : 0;
    a.wy = direct ? dy : 0;
    a.x = clip(a.x + a.vx, 58, W - 59);
    a.y = clip(a.y + a.vy, 58, H - 59);
  }
  const bodies = Array.from({ length: 448 }, () => [] as Node[]),
    particles = Array.from({ length: 448 }, () => [] as Grain[]);
  let t = 0,
    id = 0,
    serial = 0,
    births = 0,
    deaths = 0,
    spent = 0,
    light = 0;
  function grain(x: number, y: number, energy = 0) {
    const kind = key(seed, 0, ++serial + 3704) & 1 ? 1 : -1;
    dust.push({ x, y, id: serial, kind, energy });
  }
  function create(
    x: number,
    y: number,
    kind: number,
    fuel: number,
    p?: Node,
    gate = 0,
  ) {
    const a: Node = {
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      wx: 0,
      wy: 0,
      kind,
      gate,
      drive: 0,
      trace: -1,
      delta: 0,
      fuel,
      stock: 0,
      id: ++id,
      pulse: 0,
      root: p?.root ?? id,
      parent: p?.id ?? 0,
      gen: p ? p.gen + 1 : 0,
      links: [],
      born: t,
      fx: 0,
      fy: 0,
    };
    if (round >= 56 && p && t > 3840) {
      const parent =
        round === 56 && arm === "redraw"
          ? nodes[key(seed, t, a.id + 19311) % nodes.length]
          : p;
      const draw = key(seed, t, a.id + 21982);
      a.drive =
        round === 57 || t > freezeAfter
          ? p.drive
          : clip(
              parent.drive + ((draw & 3) === 0 ? (draw & 4 ? 1 : -1) : 0),
              -1,
              1,
            );
    }
    nodes.push(a);
    if (p) {
      if ((!detached || p.links.length < 2) && p.links.length < 3)
        connect(a, p);
      births++;
      event?.("birth", p, t, a);
      if (oldSites[at(a)]) event?.("settle", a, t);
    }
    return a;
  }
  for (let i = 0; i < 24; i++) {
    const x = 512 + (key(seed, 0, i) % (W - 1024)),
      y = 330 + (key(seed, 1, i) % (H - 660)),
      d = key(seed, 2, i) % 360;
    const a = create(x, y, 0, 250);
    for (const s of [-1, 1]) {
      const b = create(
        x + s * near((145 * cos(d)) / 1024),
        y + s * near((145 * sin(d)) / 1024),
        0,
        250,
      );
      b.root = a.id;
      connect(a, b);
    }
  }
  for (let j = 0; j < 330; j++)
    grain(key(seed, 3, j) % W, key(seed, 4, j) % H, 90);
  function matter() {
    let n = dust.length + 3 * reefs.length;
    for (const a of nodes) n += 3 + a.stock;
    return n;
  }
  function energy() {
    let n = 0;
    for (const a of nodes) n += a.fuel;
    for (const p of dust) n += p.energy;
    return n;
  }
  const initial = matter(),
    charge = energy();
  function check() {
    bed?.check(dust);
    if (initial !== matter() || charge + light !== spent + energy())
      throw Error("balance " + t);
    for (const a of nodes) {
      if (
        a.fuel <= 0 ||
        a.stock < 0 ||
        !Number.isInteger(a.x + a.y + a.stock + a.fuel) ||
        a.x < 0 ||
        a.x >= W ||
        a.y < 0 ||
        a.y >= H
      )
        throw Error("state " + t);
      for (const b of a.links)
        if (!b.links.includes(a) || b.fuel <= 0) throw Error("dangling spring");
    }
  }
  function dissipate(a: Node, v: number) {
    let used = min(a.fuel, v);
    a.fuel -= used;
    spent += used;
  }
  function conductance(a: Node, b: Node) {
    if (sealed?.includes(a.id) && sealed.includes(b.id)) return 0;
    if (round === 51 && arm === "redraw" && seam(a, b)) return 0;
    return arm === "off" && (round === 49 || (round === 50 && t > 11520))
      ? 0
      : round === 49 && arm === "clone"
        ? 2
        : min(a.gate, b.gate);
  }
  function step() {
    t++;
    while (scraps.length && scraps[0].tick + 12 <= t) scraps.shift();
    while (sparks.length && sparks[0].tick + 12 <= t) sparks.shift();
    if (round === 57 && t === 3841) {
      const shift = arm === "off" ? 1 : arm === "clone" ? 2 : 0;
      const order = nodes
        .slice()
        .sort(
          (a, b) =>
            a.links.length - b.links.length ||
            a.fuel - b.fuel ||
            a.stock - b.stock ||
            a.id - b.id,
        );
      for (let j = 0; j < order.length - (order.length % 3); j++) {
        const p = order[j];
        p.drive = [0, 1, -1][(j + shift) % 3];
        event?.("start", p, t);
      }
    }
    const switched = round === 43 && t > 3840;
    const frozen =
      switched ||
      garden ||
      t > freezeAfter ||
      (round === 57 && t > 3840) ||
      (round === 50 && arm === "clone" && t > 11520);
    const foreign = round === 50 && arm === "redraw" && t > 11520;
    if (cement) {
      let j = 0;
      oldSites.fill(0);
      for (const q of reefs) {
        if (++q.age === 1920) {
          for (let k = 0; k < 3; k++) grain(q.x, q.y);
          continue;
        }
        if (q.age > 960) oldSites[at(q)] = 1;
        reefs[j++] = q;
      }
      reefs.length = j;
    }
    if (t % 4 === 1) {
      field.shade.fill(0);
      field.drag.fill(0);
      for (const a of nodes) {
        const i = at(a);
        field.shade[i] += 24;
        field.drag[i] += 8;
      }
      if (cement && arm !== "off")
        for (const q of reefs) {
          const i = at(q);
          field.drag[arm === "clone" ? i - (i % 13) + ((i + 6) % 13) : i] +=
            104;
        }
      currents(field, t + 174, "ocean");
      if (stream) {
        rolls.set(round === 46 && arm === "clone" ? 0 : t + 174);
        for (let y = 256; y < H; y += 512)
          for (let x = 256; x < W; x += 512) {
            const i = at({ x, y });
            field.u[i] = rolls.u(x, y);
            field.v[i] = rolls.v(x, y);
          }
      }
    }
    const retain = planted && t <= (habitat.releaseAfter ?? Infinity);
    bed?.prepare(t, u, retain);
    for (const b of particles) b.length = 0;
    for (const b of bodies) b.length = 0;
    for (const p of dust) {
      const i = at(p),
        r = key(seed, t, p.id + 10000);
      if (!outage() && !p.energy && (r & 65535) < field.light[i]) {
        p.energy = 90;
        light += 90;
      }
      if (retain && bed!.bound.has(p)) {
        if (p.energy) particles[bin(p)].push(p);
        continue;
      }
      const drift = v(p, i);
      p.x = clip(p.x + u(p, i) + ((r >> 16) & 15) - ((r >> 20) & 15), 0, W - 1);
      p.y = clip(
        p.y +
          drift +
          (neutral ? 0 : p.kind) *
            (switched && (arm === "off" || arm === "redraw") ? -3 : 3) +
          ((r >> 24) & 15) -
          (r >>> 28),
        0,
        H - 1,
      );
      if (retain) bed!.attach(p, t);
      if (p.energy) particles[bin(p)].push(p);
    }
    for (const a of nodes) {
      a.fx = 0;
      a.fy = 0;
      const b = bin(a);
      for (const o of offsets)
        for (const q of bodies[b + o]) {
          const dx = a.x - q.x,
            dy = a.y - q.y,
            d2 = dx * dx + dy * dy;
          if (d2 >= 132 ** 2) continue;
          // First crossing from outside one contact diameter. Relative motion is
          // the previous integrated velocity minus its sampled current.
          if (
            t > 3840 &&
            (round === 61 ||
              (round === 59 && (arm === "live" || arm === "clone")) ||
              (round === 60 && (t <= 15360 || arm !== "off"))) &&
            !a.links.includes(q) &&
            (a.prevX - q.prevX) ** 2 + (a.prevY - q.prevY) ** 2 >= 132 ** 2
          ) {
            const fromA = -(a.vx - a.wx) * dx - (a.vy - a.wy) * dy;
            const fromQ = (q.vx - q.wx) * dx + (q.vy - q.wy) * dy;
            if (fromA !== fromQ && max(fromA, fromQ) > 0) {
              const wins =
                paidTwin || (round === 60 && arm === "redraw" && t > 15360)
                  ? (key(seed, t, a.id * 3209 + q.id) & 1) !== 0
                  : fromA > fromQ;
              const receiver = wins ? a : q,
                donor = wins ? q : a;
              event?.("impact", receiver, t, donor);
              const skip =
                omitted &&
                t === omitted[0] &&
                receiver.id === omitted[1] &&
                donor.id === omitted[2];
              if (receiver.stock < 5 && donor.stock && !skip) {
                const amount = min(18, donor.fuel - 1, 600 - receiver.fuel);
                donor.stock--;
                receiver.stock++;
                donor.fuel -= amount;
                receiver.fuel += amount;
                scraps.push({ from: donor, to: receiver, tick: t });
                event?.("strip", receiver, t, donor, amount);
              }
            }
          }
          const d = max(1, near(Math.sqrt(d2))),
            f = (132 - d) / (d * 3),
            x = near((dx || 1) * f),
            y = near(dy * f);
          a.fx += x;
          q.fx -= x;
          a.fy += y;
          q.fy -= y;
        }
      bodies[b].push(a);
    }
    if (
      round >= 51 &&
      round <= 54 &&
      t > 3840 &&
      t % 16 === 0 &&
      !(round === 51 && arm === "off") &&
      !(round === 54 && arm === "redraw")
    ) {
      const choices = new Map<Node, Node>();
      const available = (a: Node) =>
        a.links.length < 3 && a.fuel > 6 && (cooldown.get(a) ?? 0) <= t;
      for (const a of nodes)
        if (available(a)) {
          let best = 164 ** 2;
          for (const off of offsets)
            for (const b of bodies[bin(a) + off]) {
              if (a === b || !available(b) || a.links.includes(b)) continue;
              const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
              if (d < best) {
                best = d;
                choices.set(a, b);
              }
            }
        }
      for (const [a, b] of choices)
        if (a.id < b.id && choices.get(b) === a) {
          for (const p of [a, b]) {
            dissipate(p, 6);
            cooldown.set(p, t + 480);
          }
          event?.("meet", a, t, b);
          if (round === 51 && arm === "clone") continue;
          connect(a, b);
          seams.set(pair(a, b), t);
          event?.("join", a, t, b);
        }
    }
    if (ripple)
      for (const a of nodes)
        if (!a.pulse && a.fuel > 2 && a.links.some((b) => b.pulse === 12)) {
          a.pulse = 16;
          dissipate(a, 2);
          event?.("wave", a, t);
        }
    for (const a of nodes)
      for (let j = a.links.length - 1; j >= 0; j--) {
        const q = a.links[j];
        if (a.id > q.id) continue;
        const dx = q.x - a.x,
          dy = q.y - a.y,
          d = max(1, near(Math.sqrt(dx * dx + dy * dy)));
        const since = round === 54 ? seam(a, q) : undefined;
        const expired =
          since !== undefined && t - (flow.get(pair(a, q)) ?? since) >= 160;
        if (since !== undefined) event?.("contactTime", a, t, q);
        if (
          expired ||
          d > 225 ||
          (seams.size &&
            seam(a, q) &&
            (key(seed, t, a.id * 7919 + q.id) & 1023) === 0)
        ) {
          unlink(a, q);
          event?.("snap", a, t, q);
          continue;
        }
        const shorten = contract ? (+(a.pulse >= 9) + +(q.pulse >= 9)) * 23 : 0;
        const f = (d - 145 + shorten) / (d * 4),
          x = near(dx * f),
          y = near(dy * f);
        a.fx += x;
        q.fx -= x;
        a.fy += y;
        q.fy -= y;
      }
    if (round >= 49 && t % 8 === 0) {
      packets.length = 0;
      for (const a of nodes)
        for (const b of a.links) {
          if (a.fuel - b.fuel < 48) continue;
          const conduct = conductance(a, b);
          if (!conduct) continue;
          // At most three edges debit 3*(8+1) and deliver 3*8. The gradient leaves room at both ends.
          const amount = 4 * conduct;
          a.delta -= amount + 1;
          b.delta += amount;
          spent++;
          packets.push({ from: a, to: b, tick: t });
          if (round === 54 && seam(a, b)) {
            const id = pair(a, b);
            if (arm === "live") flow.set(id, t);
            if (arm === "clone") {
              const keys = [...seams.keys()];
              flow.set(keys[key(seed, t, a.id * 3701 + b.id) % keys.length], t);
            }
            event?.("stitch", a, t, b, amount);
          }
          event?.("flux", a, t, b, amount);
        }
      for (const a of nodes) {
        a.fuel += a.delta;
        a.delta = 0;
      }
    }
    jets.clear();
    // Same-state counterfactual budget for temporal vs absolute vs scrambled information.
    let permitted: Set<Node> | undefined;
    if (round >= 58) {
      const firing: Node[] = [];
      for (const a of nodes) {
        const s = field.light[at(a)];
        a.trace = a.trace < 0 ? 32 * s : a.trace + s - near(a.trace / 32);
        if (a.links.length === 1 && a.pulse && a.drive && a.fuel > 1)
          firing.push(a);
      }
      const own = firing.filter((p) => field.light[at(p)] + 8 < p.trace / 32);
      permitted = new Set(own);
      if (round === 58 && (arm === "clone" || arm === "redraw")) {
        const rank = (p: Node) => key(seed, t - (t % 16), p.id + 91372);
        firing.sort(
          (a, b) =>
            (arm === "clone" ? field.light[at(a)] - field.light[at(b)] : 0) ||
            rank(a) - rank(b),
        );
        permitted = new Set(firing.slice(0, own.length));
        for (const p of permitted)
          if (!own.includes(p)) event?.("changed", p, t);
      }
    }
    if (
      ((round === 61 && !habitat.silent) ||
        ((round === 55 || round === 56 || round === 58) && arm !== "off") ||
        round === 57 ||
        (round === 59 && (arm === "live" || arm === "off")) ||
        (round === 60 && (t <= 15360 || arm !== "clone"))) &&
      t > 3840
    ) {
      for (const a of nodes)
        if (a.links.length === 1 && a.pulse && a.fuel > 1) {
          const b = a.links[0];
          const dx = a.x - b.x,
            dy = a.y - b.y;
          const direction =
            round === 55 ? (arm === "redraw" ? -1 : 1) : a.drive;
          if (!direction || (permitted && !permitted.has(a))) continue;
          const magnitude =
            (9 * direction) / max(1, near(Math.sqrt(dx * dx + dy * dy)));
          dissipate(a, 1);
          event?.("work", a, t, b);
          if (
            round === 57
              ? arm === "redraw" || paidTwin
              : round < 58 && arm === "clone"
          )
            continue;
          const x = near(dx * magnitude),
            y = near(dy * magnitude);
          jets.set(a, [x, y]);
          a.fx += x;
          a.fy += y;
        }
    }
    const n = nodes.length,
      first = key(seed, t, 81000) % max(1, n);
    for (let j = 0; j < n; j++) {
      const a = nodes[(j + first) % n],
        i = at(a),
        r = key(seed, t, a.id);
      if (a.pulse) a.pulse--;
      if (a.stock < 5 && (r & 7) === 0) {
        let best: Grain | undefined,
          dd = 150 ** 2;
        for (const o of offsets)
          for (const p of particles[bin(a) + o]) {
            if (!p.energy) continue;
            const d = (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
            if (d < dd) {
              dd = d;
              best = p;
            }
          }
        if (best) {
          const k =
            round === 42 && arm === "off"
              ? 0
              : switched && (arm === "clone" || arm === "redraw")
                ? -a.kind
                : a.kind;
          const got = min(600 - a.fuel, 60 + 15 * k * best.kind);
          a.fuel += got;
          spent += 90 - got;
          // One additional conversion of chemical residue. Storage overflow is lost.
          if (round === 52 && t > 3840 && a.links.length && arm !== "off") {
            const neighbour =
              a.links[key(seed, t, a.id + 31618) % a.links.length];
            const b = arm === "clone" ? a : neighbour;
            const waste = 30 - 15 * k * best.kind;
            const catalyst = arm === "redraw" ? k : b.kind;
            const extra =
              b.fuel > 0
                ? min(
                    600 - b.fuel,
                    Math.floor((waste * (60 + 15 * catalyst * best.kind)) / 90),
                  )
                : 0;
            event?.("offer", a, t, neighbour, best.kind);
            if (extra > 0) {
              b.fuel += extra;
              spent -= extra;
              sparks.push({ from: a, to: b, tick: t });
              event?.("second", a, t, b, extra);
            }
          }
          const blade = bed?.graze(best, a, t);
          if (blade) event?.("graze", a, t, undefined, blade.index);
          if (round >= 55) event?.("meal", a, t);
          best.energy = 0;
          a.stock++;
          if (!ripple) a.pulse = 16;
          else if (!a.pulse && a.fuel > 2) {
            a.pulse = 16;
            dissipate(a, 2);
            event?.("ignite", a, t);
          }
          if (oldSites[i]) event?.("legacy", a, t);
          event?.(best.kind > 0 ? "gold" : "blue", a, t, undefined, got);
        }
      }
      const damp = drag && a.pulse >= 9 ? 0.6 : 2;
      a.prevX = a.x;
      a.prevY = a.y;
      carry(a, a.fx * damp, a.fy * damp);
      if (((r >>> 8) & 255) < (field.heat[i] > 370 ? 38 : 30)) dissipate(a, 1);
      if (
        a.stock >= 3 &&
        a.fuel >= 180 &&
        (a.links.length < (branching ? 3 : 2) || (round === 53 && t > 3840)) &&
        ((r >>> 17) & 31) === 0
      ) {
        const full = a.links.length === 3;
        if (full) {
          event?.("blocked", a, t);
          if (arm === "off") continue;
        }
        const q = a.links[0],
          d = key(seed, t, a.id + 4410) % 360;
        let dx = near((cos(d) * 145) / 1024),
          dy = near((sin(d) * 145) / 1024);
        if (q) {
          dx = clip(a.x - q.x, -150, 150);
          dy = clip(a.y - q.y, -150, 150);
        }
        if (a.links.length === 2) {
          const h = a.links[1],
            x = h.x - q.x,
            y = h.y - q.y;
          const s =
            (key(seed, t, a.id + 92941) & 1 ? 145 : -145) /
            max(1, near(Math.sqrt(x * x + y * y)));
          dx = near(-y * s);
          dy = near(x * s);
        }
        const x = clip(a.x + dx, 58, W - 59),
          y = clip(a.y + dy, 58, H - 59);
        if ((a.x - x) ** 2 + (a.y - y) ** 2 >= 90 ** 2) {
          const donor =
            foreign || (round === 42 && arm === "redraw")
              ? nodes[key(seed, t, a.id + 801) % n]
              : a;
          const k =
            round === 42 && arm === "clone"
              ? 0
              : frozen
                ? a.kind
                : clip(
                    donor.kind + (r >>> 30 === 0 ? (r & 64 ? 1 : -1) : 0),
                    -2,
                    2,
                  );
          a.stock -= 3;
          dissipate(a, 30);
          const e = a.fuel >> 1;
          a.fuel -= e;
          const mutation = key(seed, t, a.id + 47503);
          const prior = foreign
            ? donor
            : round === 49 && arm === "redraw"
              ? nodes[key(seed, t, a.id + 47504) % n]
              : a;
          const gate = frozen
            ? a.gate
            : round >= 49
              ? clip(
                  prior.gate +
                    ((mutation & 3) === 0 ? (mutation & 4 ? 1 : -1) : 0),
                  0,
                  2,
                )
              : 0;
          if (full && arm !== "clone") {
            const distance = (b: Node) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
            const broken =
              arm === "redraw"
                ? a.links[key(seed, t, a.id + 5764) % 3]
                : a.links.reduce((b, c) =>
                    distance(b) >= distance(c) ? b : c,
                  );
            remove(a, broken);
            seams.delete(pair(a, broken));
            event?.("spill", a, t, broken);
          }
          const bud = create(x, y, k, e, a, gate);
          if (full) event?.("overflow", a, t, bud);
        }
      }
    }
    let z = 0;
    for (const p of dust)
      if (p.energy || particles[bin(p)].indexOf(p) === -1) dust[z++] = p;
    dust.length = z;
    z = 0;
    for (const a of nodes) {
      if (!a.fuel) {
        deaths++;
        event?.("death", a, t);
        cooldown.delete(a);
        while (a.links.length) unlink(a, a.links[0]);
        if (cement) reefs.push({ x: a.x, y: a.y, kind: a.kind, age: 0 });
        for (let j = 0; j < a.stock + (cement ? 0 : 3); j++) grain(a.x, a.y);
        continue;
      }
      if (a.stock && (key(seed, t, a.id + 9803) & 255) === 0) {
        a.stock--;
        grain(a.x, a.y);
      }
      nodes[z++] = a;
    }
    nodes.length = z;
  }
  function outage() {
    if (round === 61) return t > (habitat.darkAfter ?? Infinity);
    return round === 50 && !unbroken && t > 23040 && t <= 24960;
  }
  return {
    bed,
    buffered,
    seam,
    seams,
    outage,
    sparks,
    scraps,
    flow,
    pair,
    jets,
    conductance,
    packets,
    omitTransfer(tick: number, receiver: number, donor: number) {
      omitted = [tick, receiver, donor];
    },
    seal(a: number, b: number) {
      sealed = [a, b];
    },
    carry,
    u,
    v,
    nodes,
    dust,
    reefs,
    round,
    field,
    seed,
    arm,
    initial,
    charge,
    check,
    energy,
    step,
    matter,
    sky: () => sky(t + 174, "ocean"),
    get t() {
      return t;
    },
    get births() {
      return births;
    },
    get deaths() {
      return deaths;
    },
    get spent() {
      return spent;
    },
    get light() {
      return light;
    },
  };
}
export type Estuary = ReturnType<typeof pool>;
