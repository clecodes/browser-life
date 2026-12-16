import { describe, expect, it } from "vitest";
import { MIX } from "../src/confluence/start.ts";
import {
  Trust,
  cap,
  flips,
  trustStudy,
  update,
} from "../src/credence/trust.ts";
import { PERIOD, SWITCH, predict } from "../src/imprint/memory.ts";
import { Study, id, measure } from "../src/imprint/study.ts";
import { audit } from "../src/wake/audit.ts";
import { join, THRESHOLD, tick, water } from "../src/wake/physics.ts";
import { stack } from "../src/wake/source.ts";
import { edges, key } from "../src/wake/water.ts";

describe("Credence local evidence", () => {
  it("limits only incoming weight and detects conflict before fading", () => {
    for (let gene = 0; gene < 16; gene++) {
      const max = gene % 4;
      for (let w = -3; w <= 3; w++) {
        const magnitude = Math.min(max, Math.abs(w));
        expect(cap(gene, w)).toBe(magnitude ? magnitude * Math.sign(w) : 0);
        for (const evidence of [-1, 1] as const) {
          const gain = gene >= 8 && evidence * w < 0 ? 3 : 1;
          for (const n of [1, 2, 3, 4]) {
            const decay = gene % 8 >= 4 && n % 2 === 0 ? Math.sign(w) : 0;
            const net = w - decay + gain * evidence;
            expect(update(gene, w, evidence, n)).toBe(
              Math.max(-3, Math.min(3, net)),
            );
          }
        }
      }
    }
    // With pre-fade +1, fading reaches zero but the contradiction still triples.
    expect(update(13, 1, -1, 2)).toBe(-3);
    expect(update(13, 0, -1, 2)).toBe(-1);
    expect(update(0, 2, 1, 1)).toBe(3);
  });

  it("shifts colour on the scheduled tick with shared noise, load and blank guesses", () => {
    const seed = 27,
      changes = flips(seed);
    let previous = SWITCH + 1;
    for (const t of changes) {
      expect(t - previous).toBeGreaterThanOrEqual(120);
      expect(t - previous).toBeLessThanOrEqual(240);
      previous = t;
    }
    expect(changes.length).toBeGreaterThan(6);
    const run = trustStudy({ seed, regime: "shifting", detail: true });
    const m = run.tide,
      e = stack("22")[0],
      i = edges[e].a;
    for (const [j, t] of changes.entries()) {
      for (const tick of [t - 1, t]) {
        const switched = (j + Number(tick === t)) % 2 === 1;
        const steady = predict({ seed }, tick, i, e, 1);
        const p = m.forecast(tick, i, e, 1);
        expect(p.rough).toBe(steady.rough);
        expect(p.zero).toBe(steady.zero);
        expect(p.colour).toBe(switched ? !steady.colour : steady.colour);
        expect(m.forecast(tick, i, e, -1).predicted).toBe(!p.predicted);
        expect(m.forecast(tick, i, e, 0).predicted).toBe(steady.zero);
      }
    }
  });
});

describe("Credence transmission", () => {
  it.each([0, 3])(
    "matches Imprint's full physical history under constant rule %i",
    (fixed) => {
      const seed = 85;
      const control = new Study({ seed, mode: fixed ? "copy" : "erase" }).run();
      const run = trustStudy({ seed, fixed });
      run.run();
      expect(measure(run)).toEqual(measure(control));
      expect(run.tank.w.records).toEqual(control.tank.w.records);
      expect(run.tide.bit).toEqual(control.tide.bit);
      expect(run.tide.weight).toEqual(control.tide.weight);
      expect(run.tide.s.voltage).toEqual(control.tide.s.voltage);
      expect(run.tide.transfers.every((b) => b.gene === fixed)).toBe(true);
    },
  );

  it("suppresses both trust traits under neutral expression while retaining silent mutations", () => {
    const seed = 45;
    const neutral = trustStudy({
      seed,
      regime: "shifting",
      neutral: true,
      genes: Array(8).fill(12),
    });
    const active = trustStudy({ seed, regime: "shifting", fixed: 3 });
    neutral.run();
    active.run();
    expect(measure(neutral)).toEqual(measure(active));
    expect(neutral.tank.w.records).toEqual(active.tank.w.records);
    expect(neutral.tide.transfers.some((b) => b.parentGene !== b.gene)).toBe(
      true,
    );
    expect(
      neutral.tide.transfers.some((b) => b.parentShadow !== b.shadow),
    ).toBe(true);
  });

  it("changes just the specified newborn rule before interpreting the incoming weight", () => {
    // A strict handoff from Imprint's paired intervention.
    const seed = 85,
      edge = 2345,
      tick = 580;
    const original = trustStudy({ seed, frozen: true });
    const changed = trustStudy({
      seed,
      frozen: true,
      overrideRule: { edge, tick, gene: 0 },
    });
    original.run(tick);
    changed.run(tick);
    const a = original.tide,
      b = changed.tide;
    const g = a.gene.slice(),
      w = a.weight.slice();
    expect(g[edge]).toBe(3);
    expect(w[edge]).toBe(1);
    g[edge] = w[edge] = 0;
    expect(b.gene).toEqual(g);
    expect(b.weight).toEqual(w);
    expect(b.shadow).toEqual(a.shadow);
    expect(b.bit).toEqual(a.bit);
    expect(b.s.voltage).toEqual(a.s.voltage);
    expect(b.s.grain).toEqual(a.s.grain);
    original.run(613);
    changed.run(613);
    for (const m of [a, b]) {
      const v = m.bids.find(
        (d) => d.tick === 613 && d.port === 2419 && d.edge === edge,
      )!;
      expect(v.choice).toBe(+(m === a));
      expect(m.s.bonded.has(2419)).toBe(m === a);
    }
  });

  it("moves paired rules with the founding grains and leaves silent variation physically inert", () => {
    const seed = 3,
      genes = [0, 5, 10, 15, 9, 6, 11, 12];
    const first = trustStudy({
      seed,
      genes,
      shadows: genes,
      regime: "shifting",
    });
    const second = trustStudy({
      seed,
      genes,
      shadows: genes.map((v) => 15 - v),
      regime: "shifting",
    });
    for (const tick of [0, MIX]) {
      first.run(tick);
      second.run(tick);
      second.tank.founders.forEach((f, j) => {
        expect(f.edges).toHaveLength(6);
        for (const k of f.edges) {
          expect(second.tide.gene[k]).toBe(genes[j]);
          expect(second.tide.shadow[k]).toBe(15 - genes[j]);
        }
      });
    }
    first.run();
    second.run();
    expect(measure(first)).toEqual(measure(second));
    expect(first.tank.w.records).toEqual(second.tank.w.records);
    expect(first.tide.transfers.map((b) => b.gene)).toEqual(
      second.tide.transfers.map((b) => b.gene),
    );
    expect(first.tide.transfers.map((b) => b.shadow)).not.toEqual(
      second.tide.transfers.map((b) => b.shadow),
    );
    const mask = (tick: number, stream: number) => {
      const r = key(seed, tick, stream);
      return r & 15 ? 0 : 1 << ((r >>> 4) & 3);
    };
    // Reuse of the same address must not inherit a previous occupant's
    // personal observations, counter, or transfer depth.
    const births = new Map(
      first.tide.transfers.map((b) => [id(b.edge, b.tick), b]),
    );
    const local = new Map<number, number>();
    for (const p of first.tide.lessons) {
      const k = id(p.edge, p.born);
      let value = local.get(k) ?? 0;
      expect(p.localBefore).toBe(value);
      if (p.learned)
        value = update(
          p.gene,
          value,
          p.rough === p.colour ? 1 : -1,
          p.age / PERIOD,
        );
      expect(p.localAfter).toBe(value);
      local.set(k, value);
    }
    let altered = 0;
    for (const b of first.tide.transfers) {
      const parent = births.get(id(b.parent, b.parentBorn));
      expect(b.depth).toBe(1 + (parent?.depth ?? 0));
      expect(b.founder).toBe(parent?.founder ?? b.parentBorn === 0);
      expect(b.gene ^ b.parentGene).toBe(mask(b.tick, 970000 + b.edge));
      expect(b.shadow ^ b.parentShadow).toBe(mask(b.tick, 980000 + b.edge));
      expect(b.received).toBe(cap(b.gene, b.weight));
      if (b.received !== cap(b.parentGene, b.weight)) altered++;
    }
    expect(altered).toBeGreaterThan(0);
  });
});

// Trigger either a discharge or a paid port on a scheduled update tick.
const links = stack("22"),
  lower = links.slice(0, 6),
  bridge = links[6],
  upper = links.slice(7, 13);
function fixture(seed: number, ring: number[], charge: number) {
  const s = water(seed);
  s.t = SWITCH;
  for (const e of ring) {
    if (!join(s, e)) throw Error("Missing grain");
    s.voltage[e] = charge;
  }
  const m = new Trust(s, { seed, frozen: true, detail: true });
  for (const e of ring) {
    m.phase[e] = m.age[e] = PERIOD - 1;
    m.gene[e] = 13;
    m.shadow[e] = e % 16;
  }
  function step() {
    m.begin();
    tick(s, undefined, m);
    audit(s);
    m.audit();
  }
  return { m, s, step };
}

describe("Credence physical timing", () => {
  it("sends the last feedback on the winning packet and starts the child's personal record blank", () => {
    const { m, s, step } = fixture(16, lower, THRESHOLD - 1);
    for (const e of lower) {
      const p = predict({ seed: 16 }, SWITCH + 1, edges[e].a, e, 1);
      m.weight[e] = p.colour === p.rough ? -1 : 1;
    }
    step();
    expect(m.updates).toBe(6);
    expect(s.packets.length).toBeGreaterThan(0);
    expect(lower.every((e) => !s.bonded.has(e))).toBe(true);
    for (let i = 0; i < 20; i++) step();
    expect(m.transfers.length).toBeGreaterThan(0);
    for (const b of m.transfers) {
      const lesson = m.lessons.find(
        (p) => p.tick === b.launch && p.edge === b.parent,
      )!;
      expect(lesson.after).toBe(-2 * lesson.weight);
      expect(b.weight).toBe(lesson.after);
      expect(b.received).toBe(Math.sign(b.weight));
      expect(b.gene).toBe(13);
      expect(b.shadow).toBe(b.parent % 16);
      const first = m.lessons.find(
        (p) => p.edge === b.edge && p.born === b.tick,
      );
      expect(first).toMatchObject({
        age: 1,
        weight: b.received,
        localBefore: 0,
        localAfter: 0,
      });
    }
  });

  it("retains pre-feedback choices for actual and personal-only histories at an open port", () => {
    const { m, s, step } = fixture(22, [...lower, ...upper], 128);
    for (const e of lower) m.bit[e] = 9;
    for (const e of upper) {
      m.bit[e] = 8;
      const p = predict({ seed: 22 }, SWITCH + 1, edges[bridge].a, e, 0);
      m.weight[e] = p.colour ? 1 : -1;
      m.local[e] = -m.weight[e];
    }
    step();
    expect(m.counts.spent).toBe(32);
    expect(s.bonded.has(bridge)).toBe(true);
    const vote = m.bids.find((b) => upper.includes(b.edge))!;
    expect(vote).toMatchObject({
      port: bridge,
      weight: 1,
      choice: 1,
      predicted: true,
      localBefore: -1,
      localPredicted: false,
      localChoice: 0,
    });
    expect(m.weight[vote.edge]).toBe(-2);
    expect(m.gene[bridge]).toBe(3);
    expect(m.weight[bridge]).toBe(0);
    expect(m.local[bridge]).toBe(0);
  });
});
