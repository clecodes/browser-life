import { describe, expect, it } from "vitest";
import { Tank } from "../src/confluence/tank.ts";
import { scatter, MIX, END } from "../src/confluence/start.ts";
import { drift } from "../src/confluence/drift.ts";
import { examples, Replay, scores } from "../src/confluence/replay.ts";
import { edges, points, link, shift, N } from "../src/wake/water.ts";
import { observe, advance } from "../src/wake/watch.ts";
import { Film } from "../src/endowment/film.ts";
import { translate } from "../src/wake/measure.ts";

describe("Confluence", () => {
  it("starts with eight separate loops, no ports facing a neighbour and balanced variation", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { s, founders } = scatter({ seed, start: "mixed" });
      expect(s.bonded.size).toBe(48);
      expect(new Set(founders.flatMap((f) => f.grains)).size).toBe(48);
      expect(founders.filter((f) => f.bit)).toHaveLength(4);
      for (const f of founders)
        for (const i of f.sites)
          expect(
            points[i].near.some((j) => s.degree[j] && !f.sites.includes(j)),
          ).toBe(false);
    }
  });
  it("every lattice shift preserves contacts, including across seams", () => {
    for (let d = 0; d < 6; d++)
      for (const { a, b } of edges) {
        const p = shift(a, d),
          q = shift(b, d),
          e = edges[link(p, q)];
        if (e.a !== p || e.b !== q) throw Error("Non-translating contact");
      }
  });
  it("transports contact identity and voltage but leaves six ticks of film behind", () => {
    const t = new Tank({ seed: 42 }).run(5),
      s = t.w.sea,
      f = t.film;
    const before = f.depth.slice(),
      v = s.voltage,
      b = t.w.bonds;
    const moved = drift(t.w);
    f.move(moved);
    expect([...moved].some(([k, j]) => k !== j)).toBe(true);
    for (const [k, j] of moved) {
      expect(t.w.bonds.get(j)).toBe(b.get(k));
      expect(s.voltage[j]).toBe(v[k]);
    }
    expect(f.depth).toEqual(before);
    f.rate.fill(0);
    for (let j = 0; j < 6; j++) {
      s.t++;
      f.begin();
    }
    expect(f.depth).toEqual(new Uint16Array(N));
    expect(f.audit().held).toBe(0);
  });
  it("agrees with Endowment when motion and new joining are off", () => {
    const cfg = { seed: 81, still: true, mode: "off" as const };
    const t = new Tank(cfg);
    const { s, founders } = scatter(cfg),
      w = observe(s),
      f = new Film(s, { q: 45 });
    for (const a of founders) f.seed(a.edges, 0, 4);
    for (let i = 0; i < 640; i++) {
      f.begin();
      advance(w, undefined, f);
      t.step();
    }
    expect(t.w.sea.voltage).toEqual(s.voltage);
    expect(t.w.sea.grain).toEqual(s.grain);
    expect(t.w.records).toEqual(w.records);
    expect(t.film.audit()).toEqual(f.audit());
    t.check();
  });
  it("preserves matter, charge, grain ids and film throughout shear", () => {
    for (const cfg of [
      examples.four,
      { seed: 2226 },
      { seed: 42, mode: "pin" as const },
    ]) {
      const t = new Tank(cfg);
      while (t.now < MIX) {
        t.step();
        expect(
          t.check().matter.loose +
            t.check().matter.cooling +
            t.check().matter.bound,
        ).toBe(2400);
        for (const f of t.founders)
          if (f.edges.length) {
            const g = new Set(
              f.edges.flatMap((k) => [
                t.w.bonds.get(k)!.u,
                t.w.bonds.get(k)!.v,
              ]),
            );
            expect(g).toEqual(new Set(f.grains));
          }
      }
      expect(t.w.records.length).toBe(0);
    }
  });
  it("matches the first debit and the original pair for sham, tether and real connection", () => {
    const [on, sham, pin] = (["once", "sham", "pin"] as const).map((mode) =>
      new Tank({ seed: 2237, hazard: 0, mode }).run(MIX),
    );
    const o = on.connections[0];
    expect(o.separate).toBe(true);
    expect(o.pair).toHaveLength(2);
    for (const t of [on, sham, pin]) {
      expect(t.connections).toHaveLength(1);
      expect(t.film.adhesionCost).toBe(32);
      expect(t.connections[0]).toEqual({ ...o, live: t === on });
      t.check();
    }
    expect(sham.active.size).toBe(0);
    expect(pin.active.size).toBe(0);
  });
  it("follows the same two partners when a third founder survives in both controls", () => {
    for (const mode of ["once", "sham", "pin"] as const) {
      const t = new Tank({ ...examples.pair, mode }).run(END);
      const first = t.connections[0];
      expect(first.tick).toBe(13);
      expect(first.pair).toEqual([1, 2]);
      expect(t.film.adhesionCost).toBe(32);
      const copies = t.motifs.filter((m) => m.stage === 2);
      expect(copies.map((m) => m.id)).toEqual(mode === "once" ? [1, 2] : [0]);
      if (mode === "once") {
        expect(
          copies.every((m) => m.exact && m.joined && m.event.tick === 680),
        ).toBe(true);
        expect(copies[0].event.edges.length).toBe(13);
      }
      t.check();
    }
  });
  it("copies a discovered 29-contact four-ring assembly twice without renewed adhesion", () => {
    const r = new Tank(examples.four).run(END);
    expect(r.connections.every((c) => c.tick <= MIX)).toBe(true);
    const stages = [196, 400, 652].map((tick) =>
      r.motifs.filter((m) => m.event.tick === tick),
    );
    const events = stages.map((ms, i) => {
      expect(ms).toHaveLength(4);
      expect(
        ms.every(
          (m) => m.joined && m.exact && m.strict && m.sampled && m.stage === i,
        ),
      ).toBe(true);
      expect(ms[0].event.edges).toHaveLength(29);
      return ms[0].event;
    });
    expect(new Set(events.flatMap((e) => e.grains)).size).toBe(72);
    for (const [a, b] of [
      [events[0], events[1]],
      [events[1], events[2]],
    ]) {
      expect(a.directions.map((d) => translate(a.edges, d))).toContainEqual(
        b.edges,
      );
      expect(b.parent).toBe(a.id);
    }
    expect(scores(r).exact).toBe(2);
    r.check();
  });
  it("keeps adhesion mutation ancestry independent of the film packet", () => {
    const t = new Tank({ seed: 41, start: "mixed", mutate: true }).run(
      END,
      true,
    );
    const m = t.motifs.find((m) => m.id === 4 && m.stage === 2)!;
    expect(m.parent!.variants).toHaveLength(2);
    expect(new Set(m.variants)).toEqual(new Set(m.parent!.variants));
    expect(m.inherited).toEqual(m.variants);
    expect(t.film.changes).toBe(0);
  });
  it("replays both success and loss, with identical scores after rewind", () => {
    const view = new Replay(examples.loss);
    view.seek(END);
    const final = scores(view.current);
    view.seek(0);
    expect(view.current.connections).toHaveLength(0);
    view.seek(END);
    expect(scores(view.current)).toEqual(final);
    expect(final.c).toBe(1);
    expect(scores(new Tank({ ...examples.loss, mode: "off" }).run(END)).c).toBe(
      6,
    );
  });
  it("starts inactive, then preserves each donor's newly active label across two handoffs", () => {
    const t = new Tank(examples.storm);
    expect(t.film.bit.some(Boolean)).toBe(false);
    t.run(MIX);
    const flips = t.film.mutations,
      offers = t.connections.length;
    const o = t.connections.find((o) => o.separate)!;
    expect(o.donors.every((id) => id > 0)).toBe(true);
    t.run(END);
    expect(t.film.mutations).toBe(flips);
    expect(t.connections).toHaveLength(offers);
    for (const [j, id] of o.pair.entries()) {
      const copies = t.motifs.filter(
        (m) => m.id === id && m.stage === 2 && m.joined && m.exact,
      );
      expect(copies).toHaveLength(2);
      for (const child of copies) {
        expect(child.inherited).toContain(o.donors[j]);
        expect(child.parent!.inherited).toContain(o.donors[j]);
        expect(child.parent!.parent!.variants).toContain(o.donors[j]);
      }
    }
    expect(scores(t).c).toBe(6);
  });
  it("does not plant anything in unseeded water", () => {
    const t = new Tank(examples.loose);
    expect(t.w.sea.bonded.size).toBe(0);
    t.run(250);
    t.check();
    expect(t.motifs).toHaveLength(0);
  });
});
