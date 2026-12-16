import { describe, expect, it } from "vitest";
import { Tank } from "../src/confluence/tank.ts";
import {
  FORK,
  Memory,
  PERIOD,
  SWITCH,
  predict,
  type Settings,
} from "../src/imprint/memory.ts";
import { Tide, rough, trial } from "../src/undertow/tide.ts";
import { audit } from "../src/wake/audit.ts";
import { join, RANGE, THRESHOLD, tick, water } from "../src/wake/physics.ts";
import { stack } from "../src/wake/source.ts";
import { edges, key, patches } from "../src/wake/water.ts";

const links = stack("22");
const lower = links.slice(0, 6);
const bridge = links[6];
const upper = links.slice(7, 13);

function fixture(cfg: Settings, clock = SWITCH, ring = lower, charge = 128) {
  const s = water(cfg.seed);
  s.t = clock;
  for (const e of ring) {
    if (!join(s, e)) throw Error("Missing fixture grain");
    s.voltage[e] = charge;
  }
  const m = new Memory(s, { ...cfg, detail: true });
  function run(steps = 1) {
    for (let i = 0; i < steps; i++) {
      m.begin();
      tick(s, undefined, m);
    }
    audit(s);
    m.audit();
  }
  return { s, m, run };
}

describe("Imprint local memory", () => {
  it("preserves Undertow through mixing, mutation and the last uncued tick", () => {
    const cfg = { seed: 29 };
    const baseline = new Tank(trial(cfg), (s) => new Tide(s, cfg), Infinity);
    const tank = new Tank(
      trial(cfg),
      (s) => new Memory(s, { ...cfg, mode: "evolve" }),
      Infinity,
    );
    while (tank.now < SWITCH) {
      baseline.step();
      tank.step();
    }
    const m = tank.film as Memory;
    const { packets, ...state } = m.s;
    const { packets: original, ...control } = baseline.film.s;
    expect(state).toEqual(control);
    expect(packets).toMatchObject(original);
    expect(m.mutations).toBeGreaterThan(0);
    expect(m.bit).toEqual(baseline.film.bit);
    expect(m.variantId).toEqual(baseline.film.variantId);
    expect(m.mutations).toBe(baseline.film.mutations);
    expect(m.weight.some(Boolean)).toBe(false);
    expect(m.age.some(Boolean)).toBe(false);
    expect(m.predictions).toBe(0);
    expect(m.missed).toBe(0);
  });

  it("reverses the colour mapping after the fork while preserving the band and the paired guess", () => {
    const cfg = { seed: 16, fork: true };
    const reverse = { ...cfg, convention: "reverse" as const };
    const e = lower[0],
      i = edges[e].a;
    expect(predict(reverse, FORK, i, e, 1)).toEqual(
      predict(cfg, FORK, i, e, 1),
    );
    for (const t of [FORK + 1, FORK + 120]) {
      const a = predict(cfg, t, i, e, 1);
      const b = predict(reverse, t, i, e, 1);
      const c = predict({ ...cfg, convention: "noise" }, t, i, e, 0);
      expect(a.rough).toBe(rough(cfg, t, i));
      expect(b.rough).toBe(a.rough);
      expect(c.rough).toBe(a.rough);
      expect(b.colour).toBe(!a.colour);
      expect(a.predicted).toBe(a.colour);
      expect(predict(cfg, t, i, e, -3).predicted).toBe(!a.colour);
      expect(b.zero).toBe(a.zero);
      expect(c.predicted).toBe(a.zero);
    }
  });

  it("learns from personal harvests only, after pricing that harvest, with bounded signed weights", () => {
    const { s, m, run } = fixture({ seed: 16 });
    const free = fixture({ seed: 16, free: true });
    const isolated = fixture({ seed: 16 }, SWITCH, [lower[0]]);
    isolated.run();
    expect(isolated.s.bonded.has(lower[0])).toBe(true);
    expect(isolated.m.predictions).toBe(0);
    expect(isolated.m.age[lower[0]]).toBe(0);
    run(PERIOD - 1);
    free.run(PERIOD - 1);
    expect(m.updates).toBe(0);
    const previous = m.missed;
    const delta = (e: number) => free.s.voltage[e] - s.voltage[e];
    const before = lower.map(delta);
    for (const e of lower) {
      const cue = predict(m.policy, s.t + 1, edges[e].a, e, 0);
      const sign = cue.rough === cue.colour ? 1 : -1;
      m.weight[e] = free.m.weight[e] = e === lower[0] ? 3 * sign : -sign;
    }
    run();
    free.run();
    expect(m.updates).toBe(6);
    expect(m.missed - previous).toBe(10);
    expect(free.m.missed).toBe(0);
    expect(m.lost - free.m.lost).toBe(m.missed);
    expect(m.income).toBe(free.m.income);
    for (const e of lower) {
      const p = m.probes.find((x) => x.edge === e && x.due)!;
      expect(p.age).toBe(PERIOD);
      expect(p.predicted === p.rough).toBe(e === lower[0]);
      expect(p.after).toBe(e === lower[0] ? p.weight : 0);
      expect(m.weight[e]).toBe(p.after);
      expect(delta(e) - before[lower.indexOf(e)]).toBe(e === lower[0] ? 0 : 2);
    }
  });
});

// These six contacts complete their first sample on the exact tick they fire.
// Their packets are still in flight when the recipient intervention begins.
function discharge(cfg: Settings, clock = FORK - 1) {
  const f = fixture(cfg, clock, lower, THRESHOLD - 1);
  lower.forEach((e, i) => {
    f.m.bit[e] = i + 1;
    f.m.age[e] = f.m.phase[e] = PERIOD - 1;
  });
  f.run();
  return f;
}

describe("Imprint handoff", () => {
  it("carries the final observation of the exact emitting edge and applies the intervention at receipt", () => {
    for (const mode of ["copy", "erase", "negate"] as const) {
      const { m, run, s } = discharge({ seed: 16, mode, fork: true });
      expect(s.t).toBe(FORK);
      expect(m.updates).toBe(6);
      expect(s.packets.length).toBeGreaterThan(0);
      expect(m.births).toHaveLength(0);
      for (const e of lower) {
        expect(s.bonded.has(e)).toBe(false);
        expect(m.age[e]).toBe(0);
        expect(m.weight[e]).toBe(0);
      }
      run(13);
      expect(m.births).toHaveLength(6);
      for (const b of m.births) {
        const parent = m.probes.find((p) => p.edge === b.parent)!;
        expect(parent.tick).toBe(FORK);
        expect(parent.weight).toBe(0);
        expect(parent.after).toBe(parent.colour === parent.rough ? 1 : -1);
        expect(b.weight).toBe(parent.after);
        expect(b.received).toBe(
          mode === "erase" ? 0 : mode === "negate" ? -b.weight : b.weight,
        );
        expect(b.parentCode).toBe(lower.indexOf(b.parent) + 1);
        expect(b.code).toBe(b.parentCode);
        expect(b.launch).toBe(FORK);
        expect(b.arrival).toBe(FORK + RANGE);
        expect(b.tick).toBeGreaterThanOrEqual(b.arrival);
        expect(edges[b.parent].faces).toContain(b.origin);
        let face = b.origin;
        for (let step = b.launch; step < b.arrival; step++)
          face = patches[face].next[b.d];
        const faces = edges[b.edge].faces;
        expect(face).toBe(b.face);
        expect(face).toBe(
          faces[key(s.seed, b.tick, 150000 + b.edge) % faces.length],
        );
        expect(m.weight[b.edge]).toBe(b.received);
        expect(m.born[b.edge]).toBe(b.tick);
      }
      run(PERIOD);
      expect(m.updates).toBe(6);
      expect(m.mutations).toBe(0);
      for (const b of m.births) {
        const first = m.probes.find(
          (p) => p.edge === b.edge && p.born === b.tick,
        )!;
        expect(first).toMatchObject({
          age: 1,
          weight: b.received,
          after: b.received,
        });
      }
    }
  });

  it("freezes mutations while allowing relearning after a reversal", () => {
    const { m, run } = discharge({
      seed: 16,
      mode: "erase",
      fork: true,
      convention: "reverse",
      relearn: true,
    });
    run(13 + PERIOD);
    expect(m.mutations).toBe(0);
    expect(m.updates).toBeGreaterThan(6);
    const next = m.probes.filter((p) => p.born > FORK && p.age === PERIOD);
    expect(next).toHaveLength(6);
    for (const p of next) {
      expect(p.weight).toBe(0);
      expect(p.after).toBe(p.rough === p.colour ? 1 : -1);
    }
  });

  it("clears only new arrivals at a fork and preserves the state of existing collectors", () => {
    const { m, run } = fixture({ seed: 16, mode: "erase", fork: true }, FORK);
    for (const e of lower) m.weight[e] = -2;
    run(PERIOD);
    expect(m.updates).toBe(0);
    const due = m.probes.filter((p) => p.due);
    expect(due).toHaveLength(6);
    for (const p of due) {
      expect(p).toMatchObject({ weight: -2, after: -2, learned: false });
      expect(m.weight[p.edge]).toBe(-2);
    }
  });

  it("keeps receiver mutations in the neutral control while silencing reception", () => {
    const active = discharge({ seed: 16, mode: "evolve" }, SWITCH);
    const neutral = discharge({ seed: 16, mode: "neutral" }, SWITCH);
    active.run(16);
    neutral.run(16);
    const births = active.m.births;
    expect(new Set(births.map((b) => b.receiver))).toEqual(new Set([0, 1]));
    expect(neutral.m.births).toEqual(
      births.map((b) => ({ ...b, received: 0 })),
    );
    for (const b of births) {
      expect(b.parentReceiver).toBe(0);
      expect(b.received).toBe(b.receiver ? b.weight : 0);
    }
  });

  it("can transmit observation phase independently of the learned state", () => {
    for (const mode of ["copy", "erase", "blank"] as const) {
      const { m, run } = fixture(
        { seed: 16, mode, period: 12, inheritPhase: true },
        SWITCH,
        lower,
        THRESHOLD - 1,
      );
      for (const e of lower) {
        m.phase[e] = m.age[e] = 10;
        m.weight[e] = mode === "blank" ? 0 : 1;
      }
      run(20);
      expect(m.births).toHaveLength(6);
      for (const b of m.births) {
        expect(b.phase).toBe(11);
        const first = m.probes.find((p) => p.edge === b.edge)!;
        expect(first).toMatchObject({
          age: 1,
          weight: mode === "copy" ? 1 : 0,
          due: true,
          learned: mode !== "blank",
        });
      }
    }
  });

  it("uses the donor's pre-feedback prediction at a paid port and starts the bridge blank", () => {
    // Seed 22 nominates this one open port at tick 481.
    for (const accept of [false, true]) {
      const { s, m, run } = fixture({ seed: 22, period: 1 }, SWITCH, [
        ...lower,
        ...upper,
      ]);
      for (const e of lower) m.bit[e] = 9;
      for (const e of upper) {
        const { colour } = predict(m.policy, SWITCH + 1, edges[bridge].a, e, 0);
        m.bit[e] = 8;
        m.weight[e] = colour === accept ? 1 : -1;
      }
      run();
      const vote = m.bids.find((b) => upper.includes(b.edge))!;
      expect(vote).toMatchObject({
        port: bridge,
        predicted: accept,
        choice: +accept,
        alternative: 0,
        pivotal: true,
      });
      expect(s.bonded.has(bridge)).toBe(accept);
      expect(m.counts.spent).toBe(accept ? 32 : 0);
      if (accept) {
        // This harvest resets the donor to zero, which would refuse the offer.
        expect(vote.weight).toBe(1);
        expect(m.weight[vote.edge]).toBe(0);
        expect(m.born[bridge]).toBe(SWITCH + 1);
        expect(m.age[bridge]).toBe(0);
        expect(m.weight[bridge]).toBe(0);
        expect(m.receiver[bridge]).toBe(0);
      }
    }
  });
});
