import { describe, expect, it } from "vitest";
import { Study, measure } from "../src/succession/study.ts";
import { Replay } from "../src/succession/replay.ts";
import { END, FIRST, SWITCH, LATE, pulse } from "../src/succession/weather.ts";
import { edges, key } from "../src/wake/water.ts";
import { RANGE, LIFE } from "../src/wake/physics.ts";
import { translate } from "../src/wake/measure.ts";

describe("Succession", () => {
  it("starts with zero expression, including every paid founder link", () => {
    const r = new Study({ seed: 6 }).run(72);
    expect(r.tank.connections.length).toBeGreaterThan(0);
    expect(r.water.bit.some(Boolean)).toBe(false);
    expect(r.water.mutations).toBe(0);
    r.run(SWITCH);
    expect(r.water.mutations).toBeGreaterThan(0);
    expect(r.tank.connections.every((c) => c.tick <= 72)).toBe(true);
    expect(r.rims.filter((m) => !m.stage).every((m) => !m.bits)).toBe(true);
  });
  it("shears only vertical links and pauses paid bids while ordinary signal binding stays possible", () => {
    const r = new Study({ seed: 6 });
    const pulses: number[] = [];
    for (let t = 1; t <= END; t++) {
      r.run(t);
      if (pulse(t, r.cfg)) pulses.push(t);
      if (r.water.sheared.size) {
        expect(pulse(t, r.cfg)).toBe(true);
        for (const k of r.water.sheared) {
          expect(edges[k].axis).toBe(3);
          expect(r.water.lastChange!.broken).toContain(k);
          expect(key(6, t, 528000 + k) % 100).toBeLessThan(90);
        }
      }
      if (t % 64 === 0) r.tank.check();
    }
    expect(pulses).toEqual([
      FIRST,
      786,
      1015,
      1244,
      1473,
      1702,
      1931,
      2160,
      2389,
    ]);
    expect(
      r.tank.connections.every((o) =>
        pulses.every((p) => o.tick < p || o.tick >= p + 4),
      ),
    ).toBe(true);
    expect(r.tank.film.adhesionCost).toBe(r.tank.connections.length * 32);
  });
  it("distinguishes payment, successful firing, and later transfer of a new third partner", () => {
    const r = new Study({ seed: 6 }).run(920);
    expect(r.tank.connections.at(-1)?.tick).toBe(920);
    expect(r.history.extensions).toHaveLength(0);
    r.run(981);
    const b = r.history.extensions[0];
    expect(b.paid).toBe(920);
    expect(new Set(b.ids)).toEqual(new Set([3, 4, 6]));
    expect(b.next).toBeUndefined();
    expect(b.rims.every((m) => m.sampled && m.event === b.event)).toBe(true);
    r.run(1189);
    expect(b.next?.tick).toBe(1189);
    for (const p of b.rims)
      expect(r.rims.some((m) => m.parent === p && m.event === b.next)).toBe(
        true,
      );
  });
  it("follows the same two lines through different shears, with no sibling shortcuts", () => {
    const r = new Study({ seed: 6 }).run(1874);
    expect(r.history.repeats).toHaveLength(0);
    r.run(1875);
    const b = r.history.repeats[0];
    expect([
      b.prior!.shear,
      b.prior!.paid,
      b.shear,
      b.paid,
      b.event.tick,
      b.next!.tick,
    ]).toEqual([1244, 1248, 1473, 1541, 1612, 1875]);
    expect(b.matureRepair).toBe(true);
    expect(b.rims.every((m) => b.prior!.rims.includes(m.parent!))).toBe(true);
    expect(b.prior!.event.tick).toBe(1402);
    expect(
      r.history.joins.some((x) => x.event.tick === 1374 && x.paid === 1253),
    ).toBe(true);
    r.run(END);
    expect(measure(r)).toMatchObject({
      rims: 19,
      deepest: 9,
      repairs: 8,
      repeats: 2,
      extended: 1,
    });
    for (const m of r.rims.filter((m) => m.stage)) {
      const p = m.parent!;
      expect(m.event.tick - p.event.tick).toBeGreaterThan(RANGE + LIFE);
      expect(
        m.event.grains.some(
          (g) =>
            p.event.grains.includes(g) || p.parent?.event.grains.includes(g),
        ),
      ).toBe(false);
      expect(
        p.event.directions.map((d) => translate(p.links, d)),
      ).toContainEqual(m.links);
    }
  });
  it("records the same two grains on both sides of a real gap", () => {
    const s = new Study({ seed: 6 }).run(785);
    const ids = [...s.tank.w.bonds.entries()].filter(
      ([k]) => edges[k].axis === 3,
    );
    s.run(786);
    const gaps = new Set(s.water.sheared);
    s.run(801);
    const o = s.tank.connections.find((x) => x.tick === 801)!;
    expect(gaps.has(o.edge)).toBe(true);
    expect(ids.find(([k]) => k === o.edge)![1]).toMatchObject({
      u: o.u,
      v: o.v,
    });
    expect(s.tank.w.bonds.get(o.edge)).toMatchObject({
      u: o.u,
      v: o.v,
      born: 801,
    });
  });
  it("distinguishes a new port from a restored edge", () => {
    const movie = new Replay({ seed: 12 });
    movie.seek(1032);
    const gaps = movie.overlay(false).missing;
    movie.seek(1094);
    const b = movie.current.history.rediscoveries.find((x) => x.paid === 1032)!;
    expect(b).toMatchObject({
      rediscovery: true,
      novel: true,
      repair: false,
      shear: 1015,
    });
    expect(gaps).toContain(b.shearEdge);
    expect(b.shearEdge).not.toBe(b.edge);
    movie.seek(1014);
    expect(movie.overlay(false).missing).toHaveLength(0);
    movie.seek(END);
    expect(measure(movie.current).rims).toBe(11);
  });
  it("keeps both roles of the ancestral intervention and the shuffle distinct", () => {
    const make = (arm: "inherit" | "revert" | "shuffle" | "resetSignals") =>
      new Study({ seed: 6, arm }).run(LATE);
    const signature = (r: Study) =>
      [...r.tank.w.sea.bonded].map((k) => [
        r.water.bit[k],
        r.water.variantId[k],
      ]);
    const x = make("inherit"),
      y = make("revert"),
      z = make("shuffle"),
      w = make("resetSignals");
    const traits = signature(x);
    for (const run of [x, y, z, w]) {
      expect(signature(run)).toEqual(traits);
      run.water.begin();
    }
    expect(signature(y).every(([b, v]) => b === 0 && v === 0)).toBe(true);
    expect(signature(w)).toEqual(traits);
    expect(signature(z)).not.toEqual(traits);
    expect(signature(z).sort()).toEqual(traits.sort());
    expect(x.tank.w.sea.voltage).toEqual(y.tank.w.sea.voltage);
  });
  it("shares the error of a received signal, even across delayed construction", () => {
    const r = new Study({ seed: 6, shared: true });
    let delayed = 0,
      lit = 0;
    for (let t = 1; t <= 1200; t++) {
      r.run(t);
      for (const e of r.water.lastChange!.lit) {
        const faces = edges[e].faces;
        const f = faces[key(6, t, 150000 + e) % faces.length];
        const p = r.water.landed[f]!;
        const arrival = t - p.power + r.tank.w.sea.trace[f];
        if (arrival < t) delayed++;
        expect(r.water.bit[e]).toBe(
          p.bit ^ +((key(6, arrival, 750000) & 7) === 0),
        );
        lit++;
      }
    }
    expect(delayed).toBeGreaterThan(0);
    expect(lit).toBeGreaterThan(100);
    r.tank.check();
  });
  it("keeps every unsuccessful comparison and allows an adhesive lineage to lose", () => {
    const on = new Study({ seed: 115 }).run(),
      off = new Study({ seed: 115, arm: "blocked" }).run();
    expect(measure(on).rims).toBe(2);
    expect(measure(off)).toMatchObject({ rims: 15, offers: 0, repairs: 0 });
    expect(off.water.mutations).toBeGreaterThan(0);
  });
});
