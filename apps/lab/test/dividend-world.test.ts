import { describe, expect, it } from "vitest";
import { MIX } from "../src/confluence/start.ts";
import { start } from "../src/credence/population.ts";
import { trustStudy } from "../src/credence/trust.ts";
import {
  COST,
  Dividend,
  initialHelp,
  world,
  type Mode,
  type Route,
} from "../src/dividend/world.ts";
import { FORK, SWITCH } from "../src/imprint/memory.ts";
import { id } from "../src/imprint/study.ts";
import { audit } from "../src/wake/audit.ts";
import { join, tick, water } from "../src/wake/physics.ts";
import { stack } from "../src/wake/source.ts";
import { edges, key } from "../src/wake/water.ts";

const links = stack("22"),
  lower = links.slice(0, 6),
  bridge = links[6],
  upper = links.slice(7, 13);
const [a, b, c, d, , f] = lower;

function fixture(
  route: Route,
  mode: Mode,
  charges: Record<number, number>,
  list = lower,
  seed = 1,
  t = SWITCH,
) {
  const s = water(seed);
  s.t = t;
  for (const e of list) {
    if (!join(s, e)) throw Error("Missing initial grain");
    s.voltage[e] = charges[e] ?? 80;
  }
  const m = new Dividend(s, { seed }, { seed, route, mode });
  m.help[a] = 1;
  return m;
}

describe("Dividend physical payments", () => {
  it("applies the debit after film and before wear, including the two controls", () => {
    for (const mode of ["give", "burn", "hold", "open", "silent"] as const) {
      const m = fixture("contact", mode, { [a]: 163, [b]: 735 }),
        s = m.s;
      m.rate[a] = m.rate[b] = 3;
      m.begin();
      const pay = mode !== "hold" && mode !== "silent",
        deliver = mode === "give" || mode === "open";
      expect(m.acts).toHaveLength(mode === "silent" ? 0 : 1);
      if (m.acts.length)
        expect(m.acts[0]).toMatchObject({
          tick: 481,
          donor: { edge: a, charge: 160 },
          recipient: { edge: b, charge: 732 },
        });
      expect(m.lost).toBe(mode === "burn" ? COST : 0);
      expect([s.voltage[a], s.voltage[b]]).toEqual([
        160 - (pay ? 128 : 0),
        732 + (deliver ? 128 : 0),
      ]);
      m.audit();
      const log = tick(s, undefined, m);
      expect(log.emitted.includes(b)).toBe(deliver);
      expect(log.emitted.includes(a)).toBe(deliver);
      if (deliver) expect(m.emittedPower[a]).toBeLessThan(40);
      audit(s);
      m.audit();
    }
  });
  it("uses exact pre-transfer windows and first-event horizon", () => {
    for (const [donor, recipient, t, allowed] of [
      [159, 732, 481, false],
      [160, 732, 480, false],
      [160, 731, 481, false],
      [732, 844, 481, false],
      [731, 845, 481, false],
      [731, 844, 481, true],
      [160, 732, FORK, true],
      [160, 732, FORK + 1, false],
    ] as const) {
      const m = fixture(
        "contact",
        "give",
        { [a]: donor, [b]: recipient },
        lower,
        1,
        t - 1,
      );
      m.begin();
      expect(m.acts.length).toBe(+allowed);
      m.audit();
    }
  });
  it("requires a supported recipient across an empty axial port for gap payments", () => {
    const target = upper[5];
    for (const [route, extra, allowed] of [
      ["contact", upper, false],
      ["gap", upper, true],
      ["gap", [target], false],
      ["gap", [...upper, bridge], false],
    ] as const) {
      const m = fixture(route, "open", { [a]: 650, [target]: 820 }, [
        ...lower,
        ...extra,
      ]);
      m.begin();
      expect(m.acts.length).toBe(+allowed);
      if (allowed) expect(m.acts[0].recipient.edge).toBe(target);
      m.audit();
    }
  });
  it("resolves competing nominations by keyed rank without retries or traversal order effects", () => {
    // At seed 3 each source nominates b, despite each having a different alternative.
    const seed = 3;
    const attempts = [lower, [...lower].reverse()].map((list) => {
      const m = fixture(
        "contact",
        "open",
        { [a]: 600, [c]: 630, [b]: 800, [d]: 800, [f]: 800 },
        list,
        seed,
      );
      m.help[c] = 1;
      m.begin();
      m.audit();
      return m.acts;
    });
    expect(attempts[0]).toHaveLength(1);
    expect(attempts[0]).toEqual(attempts[1]);
    const priority = (e: number) => key(seed, SWITCH + 1, 1030000 + e);
    expect(attempts[0][0]).toMatchObject({
      donor: { edge: priority(a) < priority(c) ? a : c },
      recipient: { edge: b },
    });
  });
  it.each(["contact", "gap"] as const)(
    "matches the focal snapshots and limits each %s treatment to one action",
    (route) => {
      const runs = (["give", "burn", "hold"] as const).map((mode) =>
        world({ seed: 1, route, mode }).run(),
      );
      for (const run of runs) {
        run.tank.check();
        expect(run.tide.acts).toHaveLength(1);
        expect(run.tide.acts).toEqual(runs[0].tide.acts);
      }
      const { donor, recipient } = runs[0].tide.acts[0];
      expect(edges[donor.edge].near.includes(recipient.edge)).toBe(
        route === "contact",
      );
    },
  );
});

describe("Dividend ancestry", () => {
  it("balances and complements both allocations and transports individual founders through mixing", () => {
    for (const layout of ["whole", "mixed"] as const) {
      const seed = 3,
        run = world({ seed, mode: "silent", route: "contact", layout }),
        m = run.tide;
      const inverse = initialHelp(seed, layout, true);
      expect(m.initialHelp.reduce((a, b) => a + b)).toBe(24);
      expect(inverse[0]).toBe(0);
      const founding = new Map<string, number>();
      const grains = (e: number) =>
        [m.s.grain[edges[e].a], m.s.grain[edges[e].b]].sort().join(",");
      for (const t of [0, MIX]) {
        run.run(t);
        for (const [i, ring] of run.tank.founders.entries()) {
          expect(ring.edges).toHaveLength(6);
          let enabled = 0;
          for (const e of ring.edges) {
            if (t === 0) founding.set(grains(e), m.root[e]);
            expect(m.root[e]).toBe(founding.get(grains(e)));
            expect(Math.floor((m.root[e] - 1) / 6)).toBe(i);
            expect(m.help[e]).toBe(1 - inverse[m.root[e]]);
            expect(m.intact[e]).toBe(1);
            enabled += m.help[e];
          }
          expect(layout === "whole" ? [0, 6] : [3]).toContain(enabled);
        }
        expect(new Set(founding.values()).size).toBe(48);
      }
    }
  });
  it("leaves the Credence trajectory unchanged when the rule is silent or the donation withheld", () => {
    const seed = 1,
      reference = trustStudy({
        seed,
        regime: "shifting",
        ...start(seed),
      }).run();
    for (const mode of ["silent", "hold"] as const) {
      const run = world({
        seed,
        route: "contact",
        mode,
        invert: mode === "silent",
      }).run();
      run.tank.check();
      expect(run.tide.s.voltage).toEqual(reference.tide.s.voltage);
      expect(run.tank.w.records).toEqual(reference.tank.w.records);
      expect(run.tide.transfers).toMatchObject(reference.tide.transfers);
    }
  });
  it("traces real winners through address reuse, bare mutations and a reversion", () => {
    let reversions = 0,
      unassignedFlips = 0,
      reused = 0;
    for (const seed of [1, 2]) {
      const run = world({
          seed,
          mode: "open",
          route: "contact",
          layout: "mixed",
        }).run(MIX),
        m = run.tide;
      const lineage = new Map<
        number,
        { root: number; help: number; intact: number }
      >();
      for (const e of m.s.bonded)
        lineage.set(id(e, m.born[e]), {
          root: m.root[e],
          help: m.help[e],
          intact: m.intact[e],
        });
      const seen = new Set<number>();
      run.run();
      run.tank.check();
      for (const x of m.transfers) {
        if (seen.has(x.edge)) reused++;
        seen.add(x.edge);
        const parent = lineage.get(id(x.parent, x.parentBorn)) ?? {
          root: 0,
          help: 0,
          intact: 0,
        };
        const flip = (key(seed, x.tick, 1040000 + x.edge) & 63) === 0;
        expect([x.root, x.founder, x.help, x.intact, x.flip]).toEqual([
          parent.root,
          !!parent.root,
          parent.help ^ +flip,
          flip ? 0 : parent.intact,
          flip,
        ]);
        lineage.set(id(x.edge, x.tick), x);
        if (x.root && !x.intact && x.help === m.initialHelp[x.root])
          reversions++;
        if (!x.root && flip) unassignedFlips++;
      }
      for (const e of m.s.bonded) {
        const x = lineage.get(id(e, m.born[e]));
        expect([m.root[e], m.help[e], m.intact[e]]).toEqual([
          x?.root ?? 0,
          x?.help ?? 0,
          x?.intact ?? 0,
        ]);
      }
    }
    expect(reversions).toBeGreaterThan(0);
    expect(unassignedFlips).toBeGreaterThan(0);
    expect(reused).toBeGreaterThan(0);
  });
});
