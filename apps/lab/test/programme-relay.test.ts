import { expect, it } from "vitest";
import {
  mobile,
  type Contacts,
  type Frame,
  type Copy,
} from "../src/programme/rounds/06";
import { DEADLINE, monitor, outcomes, relay } from "../src/programme/rounds/11";
import { surface, EAST, FORK, spaces } from "../src/programme/surface";
import { N, points } from "../src/wake/water";

function setup(arm = "intact") {
  const v = () => new Int32Array(385);
  const c: Contacts = {
    east: v(),
    west: v(),
    pos: v(),
    birth: v(),
    weak: v(),
    pair: v(),
    grid: new Int32Array(N),
  };
  const bed = surface(1, arm);
  bed.rules.init(c);
  // Both original component payments have dissipated all remaining charge.
  for (const i of [0, EAST[0]]) {
    const u = 50 + 2 * i;
    bed.rails.set(i, {
      energy: 0,
      muted: false,
      hard: true,
      supported: false,
      source: {
        id: u,
        site: i,
        born: 4000 + i,
        code: 1,
        grains: [u, u + 1],
        bonds: [[u, u + 1, 1, false]],
      },
    });
  }
  const observer = monitor(bed);
  const frame: Frame = {
    ...c,
    t: FORK,
    recent: [],
    via: v(),
    sourceBorn: v(),
    types: new Uint8Array(385),
    apart: () => false,
  };
  function tick(t: number, recent: number[] = []) {
    observer.inspect({ ...frame, t, recent });
  }
  function build(t = FORK + 1) {
    c.pos.set(spaces(0), 1);
    c.east.set([2, 3], 1);
    c.west.set([1, 2], 2);
    c.birth.set([t, t], 1);
    bed.bornAt.set([0, EAST[0]], 1);
    bed.assistedBy.set([50, 52], 1);
  }
  function move() {
    c.pos.set(spaces(10), 1);
  }
  return { bed, c, tick, build, move, ...observer };
}

it("excludes live contacts, shared material and payer grains still at the site", () => {
  for (const reason of ["weak", "strong", "shared", "payer", "age"]) {
    const { bed, c, tick } = setup();
    const source = bed.rails.get(0)!.source;
    if (reason === "weak") {
      source.bonds.push([50, 55, 3, true]);
      c.pair[50] = 55;
      c.weak[50] = 3;
    }
    if (reason === "strong") {
      c.east[50] = 51;
      c.birth[50] = 1;
    }
    if (reason === "shared") source.grains.push(52);
    if (reason === "payer") c.grid[2] = 51;
    if (reason === "age") source.born = 4001;
    tick(FORK);
    expect(bed.targets, reason).toHaveLength(0);
  }
});

it("freezes the same history then moves only the selected original or mutes in place", () => {
  const hashes = new Set<number>();
  for (const arm of [
    "intact",
    "moveLeft",
    "muteLeft",
    "moveRight",
    "moveBoth",
  ]) {
    const { bed, tick } = setup(arm);
    tick(FORK);
    const {
      site,
      destinations: [x, y],
    } = bed.targets[0];
    expect(new Set([...spaces(site), x, EAST[x], y, EAST[y]]).size).toBe(7);
    expect(points[x].h).toEqual(points[0].h);
    const left = bed.rails.get(
      arm === "moveLeft" || arm === "moveBoth" ? x : site,
    )!;
    expect(left.source.id).toBe(50);
    expect(left.muted).toBe(arm === "muteLeft");
    expect(bed.rails.size).toBe(2);
    hashes.add(bed.account().forkHash);
  }
  expect(hashes.size).toBe(1);
});

it("spends the same solar work at a muted contact without creating assistance or a hold", () => {
  for (const arm of ["intact", "muteLeft"]) {
    const { bed, tick } = setup(arm);
    tick(FORK);
    for (let t = FORK + 1; t <= FORK + 32; t++) bed.rules.start(t);
    const before = bed.account();
    expect(bed.rules.accept(1, 2, 40, 1)).toBe(arm === "intact");
    expect(bed.account().stored).toBe(before.stored - 32);
    expect(bed.account().residual).toBe(0);
    expect(bed.rules.held(1)).toBe(arm === "intact");
    bed.rules.start(FORK + 56);
    expect(bed.rules.held(1)).toBe(arm === "intact");
    bed.rules.start(FORK + 57);
    expect(bed.rules.held(1)).toBe(false);
  }
});

it("requires fresh material and both original formation addresses, counting simultaneous births once", () => {
  for (const reason of ["old", "wrong", "builder", "valid"]) {
    const { bed, c, tick, build } = setup();
    tick(FORK);
    build();
    if (reason === "old") c.birth[1] = FORK;
    if (reason === "wrong") bed.bornAt[2] = 5;
    if (reason === "builder") bed.targets[0].right.grains.push(3);
    tick(FORK + 1, [1, 2]);
    expect(bed.targets[0].spans, reason).toHaveLength(
      reason === "valid" ? 1 : 0,
    );
  }
});

it("requires 24 continuous ticks away before the cutoff and rejects a re-formed bond", () => {
  for (const reason of ["late", "reformed", "returned", "valid"]) {
    const { bed, c, tick, build, move } = setup();
    tick(FORK);
    const built = DEADLINE - 24 + Number(reason === "late");
    build(built);
    tick(built, [1, 2]);
    for (let t = built + 1; t <= DEADLINE + 2; t++) {
      move();
      if (t === DEADLINE - 1 && reason === "returned") c.pos[1] = EAST[0];
      if (t === DEADLINE - 1 && reason === "reformed") c.birth[2] = t;
      tick(t);
    }
    expect(outcomes(bed.targets).assisted, reason).toBe(
      Number(reason === "valid"),
    );
  }
});

it("checks mother continuity through completion, timing and child formation away from both payers", () => {
  const { bed, c, tick, build, move, onCopy } = setup();
  tick(FORK);
  build();
  tick(FORK + 1, [1, 2]);
  move();
  for (let t = FORK + 2; t <= FORK + 25; t++) tick(t);
  const copy = {
    ids: [1, 2, 3, 4, 5, 6],
    sequences: ["ABA", "BAB"],
    depth: 1,
    previous: 0,
    first: FORK + 26,
    formed: FORK + 27,
    released: FORK + 31,
  };
  const span = bed.targets[0].spans[0];
  expect(span.departed).toBe(FORK + 25);
  c.east[1] = 0;
  tick(FORK + 28);
  onCopy(copy); // birth addresses still overlap target
  expect(span.copied).toBeUndefined();
  bed.bornAt.set([40, EAST[40]], 4);
  onCopy({ ...copy, first: FORK + 25 });
  onCopy({ ...copy, formed: FORK + 28 });
  onCopy({ ...copy, ids: [1, 2, 3, 4, 5, 51] });
  expect(span.copied).toBeUndefined();
  onCopy(copy);
  expect(span.copied).toBe(copy.released);
  expect(outcomes(bed.targets).assistedCopies).toBe(1);
});

it("reproduces two paid departures and subsequent reuse at site 1109 with exact matter and charge", () => {
  const sim = relay(1, "intact");
  for (let i = 0; i < 6732; i++) sim.step();
  sim.check();
  const job = sim.targets.find((j) => j.site === 1109)!;
  expect(job.spans.map((s) => [s.departed, s.assisted])).toEqual([
    [6425, true],
    [6466, true],
    [6732, false],
  ]);
  expect(outcomes([job])).toMatchObject({
    departed: 1,
    reused: 1,
    assisted: 1,
  });
  const a = sim.extras!();
  expect(a.paid).toBeGreaterThan(0);
  expect(a.dose - a.stored - a.lostCharge).toBe(0);
}, 30000);

// Place two complementary strands one layer apart. Only choose which lateral
// contacts can close. All breaks, template attribution, weak contacts, graph
// separation and lineage accounting go through the real mobile engine.
// Seed 1483 cuts 1, 2 and 4 under a 255/1024 challenge on tick 64.
function fixture(kind: "source" | "child" | "reuse" | "deposit") {
  const seed = 1483,
    bed = surface(seed, "intact"),
    copies: Copy[] = [];
  let now = 0;
  const cut = new Uint8Array(7);
  const g = mobile(seed, {
    n: kind === "deposit" ? 3 : 6,
    loss(t) {
      cut.fill(0);
      if (t === 64) {
        if (kind === "child") cut[4] = 255;
        else {
          cut[1] = 255;
          if (kind !== "source") cut[2] = 255;
        }
      }
      return cut;
    },
    rung: (_, t) => (t === (kind === "reuse" ? 62 : 66) ? 1024 : 0),
    surface: {
      ...bed.rules,
      init(c) {
        c.grid.fill(0);
        for (let u = 1; u < c.pos.length; u++) {
          const i = u <= 3 ? u - 1 : N / 6 + u - 4;
          c.pos[u] = i;
          c.grid[i] = u;
        }
        bed.rules.init(c);
      },
      held: () => true,
      start(t) {
        now = t;
        bed.rules.start(t);
      },
      accept(u) {
        if (u <= 2)
          return (
            now === 1 ||
            (kind === "source" && now === 64) ||
            (kind === "reuse" && now === 120)
          );
        return (
          (u === 4 && now === 60) ||
          (u === 5 && now === (kind === "source" ? 65 : 61)) ||
          (kind === "child" && now === 64)
        );
      },
    },
    onCopy: (x) => copies.push(x),
  });
  for (let t = 1; t <= (kind === "reuse" ? 120 : 66); t++) g.step();
  g.check();
  return { bed, copies, metrics: g.extras!() };
}
it("captures both deposits against the uncut three-grain component on simultaneous loss", () => {
  const { bed } = fixture("deposit");
  expect(bed.rails.size).toBe(2);
  for (const rail of bed.rails.values()) {
    expect(rail.source.born).toBe(64);
    expect(new Set(rail.source.grains)).toEqual(new Set([1, 2, 3]));
    expect(rail.source.bonds).toEqual(
      expect.arrayContaining([
        [1, 2, 1, false],
        [2, 3, 1, false],
      ]),
    );
  }
  expect(bed.account().residual).toBe(0);
});
it("rejects a template cut and rejoined between the child's two births", () => {
  const { metrics, copies } = fixture("source");
  expect(metrics.early_docked).toBe(1);
  expect(metrics.early_eligible).toBe(0);
  expect(copies).toEqual([]);
});
it("drops a pending release when the child breaks, then credits only the new birth", () => {
  const { metrics, copies } = fixture("child");
  expect(metrics.early_eligible).toBe(2);
  expect(copies.map((x) => [x.formed, x.released])).toEqual([[64, 66]]);
});
it("rejects a return handoff to the original three grains", () => {
  const { metrics, copies } = fixture("reuse");
  expect(metrics.early_docked).toBe(2);
  expect(metrics.early_eligible).toBe(1);
  expect(copies.map((x) => x.ids)).toEqual([[1, 2, 3, 4, 5, 6]]);
});
