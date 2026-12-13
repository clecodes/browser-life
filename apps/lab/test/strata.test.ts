import { expect, it } from "vitest";
import {
  FOUNDER_GENOME,
  responseProb,
  strata,
  validateGenome,
  type StrataMode,
} from "../src/strata/model";
import { DAY, H, L, W } from "../src/tidepool/water";

it("strictly conserves every integer matter unit across all six control modes", () => {
  const modes: StrataMode[] = [
    "evolve",
    "neutral",
    "clonal",
    "shuffled",
    "linear",
    "unstratified",
  ];
  for (const mode of modes) {
    const tank = strata(1, { mode });
    const start = tank.matter();
    for (let i = 0; i < DAY; i++) {
      if (i === 200) tank.scatter(W / 2, Math.round(H * 0.7), L / 2);
      tank.step();
      if (i % 60 === 0) tank.check();
    }
    tank.check();
    expect(tank.matter()).toBe(start);
  }
});

it("replays bit-identically for the same seed and input sequence", () => {
  const a = strata(7, { mode: "evolve" });
  const b = strata(7, { mode: "evolve" });
  for (let i = 0; i < 600; i++) {
    if (i === 120) {
      a.scatter(2400, 2100, 1500);
      b.scatter(2400, 2100, 1500);
    }
    a.step();
    b.step();
  }
  expect(a.sediment).toBe(b.sediment);
  expect(a.births).toBe(b.births);
  expect(a.deaths).toBe(b.deaths);
  expect(a.bodies).toEqual(b.bodies);
  expect(a.sites).toEqual(b.sites);
  expect(a.snow).toEqual(b.snow);
});

it("matches founder efficiency exactly between convex and linear response curves", () => {
  const conv = responseProb(4, 0.06, 0.88, false);
  const lin = responseProb(4, 0.06, 0.88, true);
  expect(lin).toBeCloseTo(conv, 10);
  expect(responseProb(16, 0.06, 0.88, false)).toBeGreaterThan(
    responseProb(16, 0.06, 0.88, true),
  );
});

it("keeps clonal founders viable and reproduces with valid conserved genomes", () => {
  const tank = strata(2, { mode: "evolve" });
  for (let i = 0; i < 4 * DAY; i++) {
    tank.step();
    if (i % 240 === 0) tank.check();
  }
  tank.check();
  expect(tank.bodies.length).toBeGreaterThan(20);
  expect(tank.births).toBeGreaterThan(20);
  for (const b of tank.bodies) {
    expect(validateGenome(b.genome)).toBe(true);
  }
  // Ensure clonal mode has zero mutation
  const clonal = strata(2, { mode: "clonal" });
  for (let i = 0; i < 2 * DAY; i++) clonal.step();
  for (const b of clonal.bodies) {
    expect(b.genome).toEqual(FOUNDER_GENOME);
  }
});

it("recycles suspended motes back to sediment in unstratified mode without exhausting the bed", () => {
  const tank = strata(3, { mode: "unstratified", founders: [] });
  for (let i = 0; i < 6 * DAY; i++) tank.step();
  tank.check();
  expect(tank.sediment).toBeGreaterThan(500);
  expect(tank.snow.length).toBeLessThan(1200);
});
