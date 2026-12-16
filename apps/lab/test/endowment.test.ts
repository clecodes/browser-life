import { describe, it, expect } from "vitest";
import { Film, LIFE } from "../src/endowment/film.ts";
import { Race, END } from "../src/endowment/tank.ts";
import { Replay } from "../src/endowment/replay.ts";
import { water, join, type Water } from "../src/wake/physics.ts";
import { advance, observe } from "../src/wake/watch.ts";
import {
  current,
  edges,
  points,
  centre,
  shift,
  link,
  above,
} from "../src/wake/water.ts";
import { phase } from "../src/haven/garden.ts";
const config = { seed: 1152, swap: true, stack: 2, loop: 3, q: 45 };
function plain(s: Water) {
  return {
    ...s,
    packets: s.packets.map(({ face, d, left, power }) => ({
      face,
      d,
      left,
      power,
    })),
  };
}
describe("Endowment", () => {
  it("keeps unmodified Wake exact when spending and weather are off", () => {
    for (const seed of [1, 3, 7]) {
      const r = new Race({ ...config, seed, mode: "off", hazard: 0 });
      const w = observe(structuredClone(r.w.sea));
      for (let j = 1; j <= 355; j++) {
        r.step();
        advance(w);
        if (j === 111 || j === 355 || j === w.records[0]?.tick)
          expect(plain(r.w.sea)).toEqual(w.sea);
      }
      expect(w.records).toEqual(r.w.records);
      expect(r.film.paid).toBe(0);
      r.check();
    }
    expect(edges.length).toBeLessThan(10000);
  });
  it("pays once, leaves half at each end and expires after six exposures", () => {
    const s = water(1),
      k = link(centre, shift(centre, 0));
    expect(join(s, k)).toBe(true);
    s.voltage[k] = 5;
    const f = new Film(s, config);
    f.seed([k], 0, 4);
    f.begin();
    expect([
      f.depth[centre],
      f.depth[edges[k].b],
      f.paid,
      s.voltage[k],
    ]).toEqual([4, 4, 4, 1]);
    expect(f.cover(above(centre, 1))).toBe(4);
    expect(f.cover(above(centre, 2))).toBe(0);
    for (s.t = 1; s.t < LIFE; s.t++) {
      f.begin();
      expect(f.audit().held).toBe(8);
    }
    f.begin();
    expect(f.audit()).toEqual({ held: 0, voltage: 1 });
  });
  it("gives both sides the same 24 occupied positions up to translation", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = new Race({ ...config, seed });
      const [stack, ...loops] = r.lines;
      const sites = (ks: number[]) =>
        new Set(ks.flatMap((e) => [edges[e].a, edges[e].b]));
      expect(stack.initial.length).toBe(27);
      expect(sites(stack.initial).size).toBe(24);
      expect(
        new Set([...sites(stack.initial)].map((i) => shift(i, 0, 6))),
      ).toEqual(sites(loops.flatMap((x) => x.initial)));
      loops.forEach((l, h) => {
        expect(l.initial.length).toBe(6);
        expect(
          [...sites(l.initial)].every(
            (i) => points[i].h === h + 1 && r.w.sea.degree[i] === 2,
          ),
        ).toBe(true);
      });
    }
  });
  it("uses one prepayment snapshot for all contacts in responsive mode", () => {
    const r = new Race({ ...config, mode: "responsive" });
    const alt = new Race(r.config);
    alt.w.sea.bonded = new Set([...alt.w.sea.bonded].reverse());
    for (let i = 0; i < 40; i++) {
      r.step();
      alt.step();
    }
    expect(alt.film.depth).toEqual(r.film.depth);
    expect(alt.film.paid).toBe(r.film.paid);
  });
  it("accounts for every grain and unit of stored charge in all modes", () => {
    for (const mode of [
      "paid",
      "discard",
      "off",
      "responsive",
      "local",
      "isotropic",
    ] as const) {
      const r = new Race({ ...config, mode, mutate: true });
      for (let t = 0; t < 440; t++) {
        r.step();
        if (t % 13 === 0) r.check();
      }
      r.check();
      if (mode === "discard" || mode === "off")
        expect(r.film.audit().held).toBe(0);
      if (mode !== "off") expect(r.film.paid).toBeGreaterThan(0);
    }
  });
  it("uses a seeded priority for equally strong arrivals regardless of iteration order", () => {
    for (const rev of [false, true]) {
      const s = water(1, "flow", phase(1)),
        f = new Film(s, config);
      const k = 0,
        packets = [1, 4].map((rate) => ({
          face: edges[k].faces[0],
          power: 37,
          d: current(1),
          left: 0,
          priority: rate,
          rate,
          mutant: 0,
          variant: 0,
        }));
      for (const face of edges[k].faces)
        for (const pkt of rev ? packets.slice().reverse() : packets) {
          f.land({ ...pkt, face });
          s.trace[face] = 37;
        }
      f.settle({
        joined: [k],
        emitted: [],
        flashes: [],
        broken: [],
        lit: new Set([k]),
      });
      expect(f.rate[k]).toBe(4);
    }
  });
  it("requires disjoint identities and verifies two generations of rate copying", () => {
    const r = new Race(config).run(END, true);
    const stack = r.lines[0];
    expect([stack.b.length, stack.c.length]).toEqual([2, 2]);
    for (const c of stack.c) {
      const b = stack.b.find((x) => x.e.id === c.parent)!.e;
      expect(
        new Set([...stack.root!.e.grains, ...b.grains, ...c.grains]).size,
      ).toBe(72);
      expect(r.signals.get(c.id)!.rates.every((n) => n === 2)).toBe(true);
      expect(stack.coveredC).toContain(c);
    }
    const variant = new Race({ ...config, seed: 1111, mutate: true }).run(
      END,
      true,
    );
    const line = variant.lines[0],
      changed = line.b.flatMap((x) =>
        variant.signals.get(x.e.id)!.variants.filter(Boolean),
      );
    expect(
      line.c.some((e) =>
        variant.signals.get(e.id)!.variants.some((id) => changed.includes(id)),
      ),
    ).toBe(true);
  });
  it("separates old film from ongoing spending without refunding the launch", () => {
    const kept = new Replay(config),
      rinse = new Replay(config, "rinse"),
      drain = new Replay(config, "drain");
    for (const r of [kept, rinse, drain]) r.seek(151);
    expect(rinse.current.w).toEqual(kept.current.w);
    expect(drain.current.w).toEqual(kept.current.w);
    expect(drain.current.film.depth).toEqual(kept.current.film.depth);
    expect(rinse.current.film.audit().held).toBe(0);
    for (const r of [kept, rinse, drain]) r.seek(END);
    expect(rinse.stats(0).c).toBe(2);
    expect(drain.stats(0).c).toBe(0);
    expect(drain.current.film.audit().held).toBe(0);
    expect(drain.stats(0).paid).toBe(kept.stats(0).paid);
  });
  it("preserves scores through rewind and can show a loop victory", () => {
    const r = new Replay({ ...config, seed: 1104 });
    r.seek(END);
    const done = r.stats(1);
    expect(done.c).toBeGreaterThan(r.stats(0).c);
    r.seek(88);
    r.seek(END);
    expect(r.stats(1)).toEqual(done);
  });
  it("can find a verified chain from loose grains with no planted contacts", () => {
    const r = new Replay({
      ...config,
      seed: 1501,
      layout: "loose",
      mutate: true,
    });
    expect(r.current.w.sea.bonded.size).toBe(0);
    expect(r.scene[2].parent).toBe(r.scene[1].id);
  });
});
