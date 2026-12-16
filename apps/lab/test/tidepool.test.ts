import { describe, expect, it } from "vitest";
import {
  DAY,
  TIDE,
  D,
  H,
  W,
  L,
  X,
  Z,
  sky,
  cell,
  settle,
  water,
  type Mode,
} from "../src/tidepool/water.ts";
import {
  arc,
  cut,
  dist2,
  members,
  open,
  other,
  plant,
  residual,
  unlink,
  type Tank,
} from "../src/tidepool/matter.ts";
import { excite, field, tick } from "../src/tidepool/kernel.ts";
import { move } from "../src/tidepool/mechanics.ts";
import { census, film, milestones, replay } from "../src/tidepool/observe.ts";
import { framing, lens } from "../src/tidepool/ocean.ts";

function advance(s: Tank, n: number) {
  for (let k = 0; k < n; k++) tick(s);
  return s;
}
function audit(s: Tank) {
  if (residual(s) !== 0) throw Error("matter");
  const set = new Set(s.grains);
  for (const g of set) {
    if (g.prev && (g.prev.next !== g || !set.has(g.prev)))
      throw Error("rim in");
    if (
      g.next &&
      (g.next.prev !== g ||
        !set.has(g.next) ||
        Math.abs(Math.sqrt(dist2(g, g.next)) - 256) > 6)
    )
      throw Error("rim out");
    const q = other(g);
    if (q && (!set.has(q) || q === g || other(q) !== g || !g.prev || !g.next))
      throw Error("spring");
    if (!(g.food >= 0 && g.food <= 5 && g.energy >= 0 && g.energy <= 256))
      throw Error("stores");
  }
  for (const p of [...s.snow, ...s.grains]) {
    if (!(
      p.x >= 0 &&
      p.x < W &&
      p.y >= 0 &&
      p.y < H &&
      p.z >= 0 &&
      p.z < L &&
      [p.x, p.y, p.z].every(Number.isInteger)
    ))
      throw Error("position");
  }
}

describe("Tidepool", () => {
  it("starts as loose matter and keeps every unit across days, tides and weathering", () => {
    const s = plant();
    expect(s.grains.every((p) => !p.prev && !p.next && !p.joint)).toBe(true);
    for (let i = 0; i < DAY * 4; i++) {
      tick(s);
      audit(s);
    }
    for (const k of [
      "docks",
      "splits",
      "builds",
      "losses",
      "opened",
      "carried",
      "mutations",
    ] as const)
      expect(s.counts[k]).toBeGreaterThan(0);
  }, 15000);
  it.each(["ocean", "clear", "steady", "shifted", "quiet"] as Mode[])(
    "restores the graph, field, reserves and motion in %s",
    (mode) => {
      const s = advance(plant(2, mode), 201);
      const copy = structuredClone(s);
      advance(s, TIDE);
      advance(copy, TIDE);
      audit(s);
      // Compare plain records without recursing through cycles of grain references.
      const flatten = (tank: Tank) => ({
        ...tank,
        grains: tank.grains.map((g) => ({
          ...g,
          prev: g.prev?.id,
          next: g.next?.id,
          joint: g.joint && [other(g)?.id, g.joint.at, g.joint.strength],
        })),
      });
      expect(flatten(s)).toEqual(flatten(copy));
      if (mode === "quiet") expect(census(s).old).toBe(0);
    },
  );
  it("casts local shadows and slows water, with delayed temperature response", () => {
    const s = plant(1, "ocean", 1);
    const p = s.grains[0];
    Object.assign(p, { x: 4 * D, y: 5 * D, z: 2 * D, pigment: 7 });
    const c = structuredClone(s);
    c.mode = "clear";
    for (let i = 0; i < 50; i++) {
      s.tick = c.tick = 120 + i;
      field(s);
      field(c);
    }
    const i = cell(p),
      below = i - X * Z;
    expect(s.field.light[i]).toBe(c.field.light[i]);
    expect(s.field.light[below]).toBeLessThan(c.field.light[below]);
    expect(s.field.heat[below]).toBeLessThan(c.field.heat[below]);
    expect(Math.abs(s.field.u[i])).toBeLessThan(Math.abs(c.field.u[i]));
    const before = s.field.heat[below];
    s.tick = 700;
    field(s);
    expect(s.field.light[below]).toBe(0);
    expect(s.field.heat[below]).toBeGreaterThan(before / 2);
  });
  it("reverses the tide independently of the day and sweeps snow in all three dimensions", () => {
    expect(sky(110, "ocean").tide).toBeGreaterThan(900);
    expect(sky(330, "ocean").tide).toBeLessThan(-900);
    expect(sky(DAY, "ocean").tide).not.toBe(0);
    const p = { x: 1024, y: 1024, z: 1024 },
      f = water();
    const i = cell(p);
    f.u[i] = 10;
    f.v[i] = -10;
    f.w[i] = 7;
    settle(p, f, 0);
    expect(p).toEqual({ x: 1034, y: 1012, z: 1031 });
  });
  it("documents a six plus six join that can be cut without unravelling either ring", () => {
    const s = plant(),
      h = film();
    for (let k = 0; k < TIDE; k++) h.advance(s);
    const clip = h.latest!;
    expect(clip.event).toMatchObject({ at: 151, left: 6, right: 6 });
    expect(milestones(clip, TIDE)).toEqual([
      { at: 151, rings: 2 },
      { at: 204, rings: 4 },
      { at: 277, rings: 5 },
      { at: 328, rings: 6 },
    ]);
    const ids = (t: number) => {
      const state = replay(clip, t);
      return new Set(
        [...members(state.grains.find((g) => g.id === clip.event.a)!)].map(
          (p) => p.id,
        ),
      );
    };
    const four = ids(204),
      split = ids(224),
      six = ids(328);
    expect([four.size, split.size, six.size]).toEqual([24, 18, 36]);
    expect([...four].every((id) => six.has(id))).toBe(true);
    const at = replay(clip, 150);
    const a = at.grains.find((p) => p.id === clip.event.a)!;
    const b = at.grains.find((p) => p.id === clip.event.b)!;
    expect(arc(a)[0].prev).toBeTruthy();
    expect(arc(b)[0].prev).toBeTruthy();
    expect(members(a).has(b)).toBe(false);
    tick(at);
    expect(other(a) === b).toBe(true);
    expect(members(a).size).toBe(12);
    const frame = framing([...arc(a), ...arc(b)], a, [a, b]);
    const project = lens(800, 600, frame, a);
    expect(project(a).x).toBe(400);
    expect(project(b).d).not.toBe(0);
    cut(at, a);
    expect(members(a).size).toBe(6);
    expect(members(b).size).toBe(6);
    expect(at.log[0].kind).toBe("cut");
    const before = at.counts.splits;
    open(at, a);
    expect(at.counts.splits).toBe(before);
    open(at, a.prev!);
    expect(at.counts.splits).toBe(before + 1);
    audit(at);
    h.reset();
    expect(h.latest).toBe(null);
  });
  it("distinguishes a redundant spring from a separating one", () => {
    const s = advance(plant(), 151),
      a = s.grains.find((g) => g.id === 20)!,
      b = other(a)!;
    const p = a.next!.next!,
      q = b.next!.next!;
    p.joint = q.joint = { a: p, b: q, at: s.tick, strength: 420 };
    const before = s.counts.splits;
    unlink(s, a.joint!);
    expect(s.counts.splits).toBe(before);
    unlink(s, p.joint);
    expect(s.counts.splits).toBe(before + 1);
  });
  it("repairs a conducting joint, moves one unit and respects the upkeep control", () => {
    const s = advance(plant(), 151);
    const p = s.grains.find((g) => g.id === 20)!,
      q = other(p)!;
    p.food = 2;
    q.food = 1;
    p.energy = 70;
    p.flash = 0;
    q.flash = 8;
    s.total += residual(s);
    const otherWorld = structuredClone(s);
    otherWorld.mode = "quiet";
    const old = p.joint!.strength;
    excite(s);
    excite(otherWorld);
    expect([p.food, q.food, p.flash]).toEqual([3, 0, 12]);
    expect(p.joint!.strength).toBeGreaterThan(old);
    const same = otherWorld.grains.find((g) => g.id === 20)!;
    expect([same.food, same.joint!.strength, same.flash]).toEqual([2, old, 12]);
    audit(s);
    audit(otherWorld);
  });
  it("uses heat at both ends and lets an overloaded spring fail", () => {
    const s = advance(plant(), 151),
      p = s.grains.find((g) => g.id === 20)!,
      q = other(p)!;
    s.field.heat[cell(q)] = 1100;
    const otherWorld = structuredClone(s),
      j = otherWorld.grains.find((g) => g.id === 20)!.joint!;
    [j.a, j.b] = [j.b, j.a];
    move(s);
    move(otherWorld);
    expect(p.joint!.strength).toBe(j.strength);
    q.x = p.x < W / 2 ? W - 100 : 100;
    move(s);
    expect(p.joint).toBeNull();
  });
});
