import { describe, expect, it } from "vitest";
import type { Options, Policy } from "../src/programme/fledge-types";
import { maturation } from "../src/programme/maturation";
import { PORTS, timing } from "../src/programme/timing";
import type { Contacts } from "../src/programme/rounds/06";
import { N, key } from "../src/wake/water";

// Choose contacts and draws, but use the mobile hook order, charge and clocks.
// Undirected connectivity is supplied only to the mechanical benchmark.
function tank(arm: Policy, options: Options = {}) {
  const v = () => new Int32Array(PORTS + 1);
  const c: Contacts = {
    east: v(),
    west: v(),
    pair: v(),
    weak: v(),
    birth: v(),
    pos: v(),
    grid: new Int32Array(N),
  };
  const gate = maturation(1, arm, { trace: true, ...options });
  const timer = timing(
    1,
    "evolve",
    new Int32Array(256),
    undefined,
    undefined,
    gate,
  );
  const { rules } = timer;
  rules.init(c);
  let now = 0;
  function apart(a: number, origins: number[]) {
    if (arm !== "mature") throw Error("Unexpected graph query");
    const seen = new Set([a]);
    for (const u of seen)
      for (const b of [c.west[u], c.east[u], c.pair[u]]) if (b) seen.add(b);
    return origins.every((b) => !seen.has(b));
  }
  function tick(action?: () => void) {
    rules.start(++now);
    action?.();
    rules.finish!(apart);
  }
  function to(t: number) {
    while (now < t) tick();
  }
  function bind(u: number, v: number, x = 0, draw = 0) {
    if (c.east[u] || c.west[v]) throw Error("Occupied port");
    if (x && (c.pair[u] !== x || c.pair[v] !== c.east[x] || c.birth[x] >= now))
      throw Error("Invalid template");
    if (!rules.accept(u, v, draw, 1)) throw Error("Failed join");
    c.east[u] = v;
    c.west[v] = u;
    c.birth[u] = now;
    rules.joined(u, x);
  }
  function drop(u: number) {
    rules.drop(u);
    c.west[c.east[u]] = 0;
    c.east[u] = 0;
  }
  function face(u: number, b = 0) {
    if (c.pair[u]) c.pair[c.pair[u]] = 0;
    c.pair[u] = b;
    if (b) {
      if (c.pair[b]) throw Error("Occupied rung");
      c.pair[b] = u;
      c.weak[u] = c.weak[b] = now;
    }
  }
  return { ...timer, gate, tick, to, bind, drop, face, c };
}

// Seed 1, tick 3, port 4 flips the retry bit. The old resident, template
// and candidate all differ, so they cannot accidentally stand in for one another.
function offer(arm: Policy, options?: Options) {
  const x = tank(arm, options);
  x.tick(() => x.bind(1, 3));
  x.tick();
  x.tick(() => {
    x.face(4, 1);
    x.face(6, 3);
    x.bind(4, 6, 1);
  });
  expect(x.gate.events[0]).toMatchObject({
    u: 4,
    v: 6,
    x: 1,
    y: 3,
    born: 3,
    old: 4,
    donor: 1,
    next: 3,
  });
  return x;
}

describe("Fledge settled contact gate", () => {
  it("keeps both original grain IDs through source fragmentation, same-tick redocking and swapped contacts", () => {
    const x = offer("local");
    const p = x.gate.events[0];
    x.tick(() => x.drop(1));
    x.tick(() => {
      x.face(4);
      x.face(6);
      x.face(4, 1);
    });
    expect(x.gate.pending.get(4)).toBe(p);
    x.tick(() => x.face(4, 3));
    expect(x.gate.pending.get(4)).toBe(p);
    x.tick(() => {
      x.face(4, 7);
      x.face(6, 9);
    });
    expect(p).toMatchObject({ committed: 7, discarded: 0 });
    expect(x.codes[4]).toBe(3);
    x.tick(() => x.face(4, 1));
    x.tick(() => x.face(4));
    expect(x.counters().writes).toBe(1);
    expect(x.gate.metrics()).toMatchObject({
      proposals: 1,
      discarded: 0,
      open: 0,
    });
  });

  it.each(["local", "mature"] as const)(
    "distinguishes an indirect path under %s",
    (arm) => {
      const x = offer(arm);
      x.tick(() => {
        x.face(4);
        x.face(6);
        x.face(8, 7);
        x.bind(3, 7);
        x.bind(6, 8);
      });
      const p = x.gate.events[0];
      expect(p.committed).toBe(arm === "local" ? 4 : 0);
      x.tick(() => x.face(8));
      expect(p.committed).toBe(arm === "local" ? 4 : 5);
      expect(x.counters().writes).toBe(1);
    },
  );

  it("discards before same-port rebinding and never revives the previous offer", () => {
    const x = offer("local");
    x.tick(() => {
      x.drop(4);
      x.bind(4, 6, 1);
    });
    expect(x.gate.events[0]).toMatchObject({ committed: 0, discarded: 4 });
    expect(x.gate.pending.get(4)).toMatchObject({ born: 4, old: 4, next: 1 });
    x.tick(() => {
      x.face(4);
      x.face(6);
    });
    expect(x.gate.events[1].committed).toBe(5);
    expect(x.codes[4]).toBe(1);
    expect(x.gate.metrics()).toMatchObject({
      proposals: 2,
      discarded: 1,
      open: 0,
    });
    expect(x.counters().writes).toBe(1);
  });

  it("gives break priority over opening and reserves a retry with the resident schedule", () => {
    const x = offer("local");
    x.to(19);
    x.tick(() => {
      x.drop(4);
      x.face(4);
      x.face(6);
    });
    expect(x.retry[4]).toBe(21);
    expect(x.gate.events[0]).toMatchObject({ committed: 0, discarded: 20 });
    expect(x.codes[4]).toBe(4);
    expect(x.counters()).toMatchObject({
      writes: 0,
      repairPaid: 1,
      residual: 0,
    });
    x.tick(() => x.bind(4, 6, 0, 1));
    expect(x.repaired[4]).toBe(1);
    expect(x.gate.pending.size).toBe(0);
  });
});

describe("Fledge ownership and expression", () => {
  it("freezes both donor codes and tags even when the two offers commit in reverse directions", () => {
    const x = offer("local");
    x.tick(() => {
      x.drop(1);
      x.bind(1, 3, 4);
    });
    expect(x.gate.events[1]).toMatchObject({
      fromPending: true,
      donor: 4,
      next: 4,
    });
    expect(x.gate.metrics()).toMatchObject({
      open: 2,
      pendingDonations: 1,
      backDonations: 1,
    });
    x.tick(() => {
      x.face(4);
      x.face(6);
    });
    expect([x.codes[4], x.codes[1]]).toEqual([3, 4]);
    // The exchange preserves both founder labels even with the single bit flip.
    expect(x.counters()).toMatchObject({
      labels: PORTS,
      writes: 2,
      mutations: 1,
      matches: 1,
    });
  });

  it("donates the old resident through the opening tick and the new rule thereafter", () => {
    const x = offer("local");
    x.tick(() => {
      x.face(4, 7);
      x.face(6, 9);
      x.bind(7, 9, 4);
    });
    expect(x.gate.events[0].committed).toBe(4);
    expect(x.gate.events[1]).toMatchObject({ fromPending: true, donor: 4 });
    expect(x.gate.sourceReady[7]).toBe(false);
    x.tick(() => {
      x.face(4, 11);
      x.face(6, 13);
      x.bind(11, 13, 4);
    });
    expect(x.gate.events[2]).toMatchObject({ fromPending: false, donor: 3 });
    expect(x.gate.sourceReady[11]).toBe(true);
    expect(x.gate.metrics()).toMatchObject({
      proposals: 3,
      open: 1,
      pendingDonations: 1,
      backDonations: 0,
    });
    x.tick(() => {
      x.drop(4);
      x.face(4);
      x.face(6);
    });
    expect(x.gate.live[4]).toBeUndefined();
    expect(x.gate.events[2].committed).toBe(6);
    expect(x.counters()).toMatchObject({ writes: 3, residual: 0 });
  });

  it("cannot credit a fresh unguided donor with its old bond's commitment", () => {
    const x = offer("local");
    x.tick(() => {
      x.face(4);
      x.face(6);
    });
    x.tick(() => {
      x.drop(4);
      x.bind(4, 6);
    });
    x.tick(() => {
      x.face(4, 7);
      x.face(6, 9);
      x.bind(7, 9, 4);
    });
    // Same grains and stored bits, different bond.
    expect(x.gate.events[1]).toMatchObject({ donor: 3, fromPending: false });
    expect(x.gate.sourceReady[7]).toBe(false);
    expect(x.parentBirths[7]).toBe(5);
  });

  it.each(["local", "silent"] as const)(
    "retains the original %s hold and release clocks through commitment",
    (arm) => {
      const x = tank(arm);
      x.tick(() => {
        x.bind(1, 2);
        x.bind(3, 5);
      });
      x.to(39);
      x.tick(() => {
        // Deposit the first link's charge and spend 32 on a guided join.
        x.drop(1);
        x.face(4, 3);
        x.face(6, 5);
        x.bind(4, 6, 3, 1);
      });
      expect(x.gate.events[0]).toMatchObject({ old: 4, next: 1 });
      const until = arm === "local" ? 88 : 44;
      expect(x.until[4]).toBe(until);
      x.tick(() => x.face(4, 7));
      x.tick(() => x.face(6));
      expect(x.codes[4]).toBe(1);
      expect(x.until[4]).toBe(until);
      // The new rung has only the recipient as a payer. Its clock starts
      // at tick 41 and cannot be restarted by the commitment on tick 42.
      const cut = 41 + (arm === "local" ? 24 : 64);
      x.to(cut - 1);
      expect(x.counters().cuts).toBe(0);
      x.to(cut);
      expect(x.rung(0, cut, 4)).toBe(1024);
      expect(x.counters()).toMatchObject({ writes: 1, cuts: 1, residual: 0 });
    },
  );

  it("skips birth age and applies the timer to surviving attempts at the selected age and bath phase", () => {
    const hazards = Array<number>(99 * 8).fill(0);
    hazards[(22 - 1) * 8 + 1] = 1 << 24;
    const risk: number[][] = [];
    const x = offer("timer", {
      hazards,
      risk: (age, t, ok) => risk.push([age, t, +ok]),
    });
    expect(risk).toHaveLength(0);
    x.to(24);
    expect(x.gate.pending.size).toBe(1);
    x.to(27);
    expect(x.c.pair[4]).toBe(1);
    expect(x.gate.events[0].committed).toBe(25);
    expect(risk).toHaveLength(22);
    expect(risk.at(-1)).toEqual([22, 25, 1]);
    expect(x.gate.metrics()).toMatchObject({
      phase1: 1,
      by16: 0,
      by24: 1,
      kept3: 1,
      delaySum: 22,
    });
  });

  it("commits immediately only in the Rhythm reference policy", () => {
    const x = offer("immediate");
    expect(x.gate.pending.size).toBe(0);
    expect(x.gate.events[0].committed).toBe(3);
    expect(x.codes[4]).toBe(3);
    expect(x.counters()).toMatchObject({ writes: 1, mutations: 1 });
  });
});

it("uses a strict comparison against the keyed 24-bit timer threshold", () => {
  const draw = key(1, 4, 1540004) >>> 8;
  for (const delta of [0, 1]) {
    const hazards = Array<number>(99 * 8).fill(0);
    hazards[0] = draw + delta;
    const x = offer("timer", { hazards });
    x.tick();
    expect(x.gate.events[0].committed).toBe(delta ? 4 : 0);
  }
});
