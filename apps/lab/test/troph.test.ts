import { expect, it } from "vitest";
import { troph, validateGenome, type TrophMode } from "../src/troph/model";
import { DAY } from "../src/tidepool/water";

it("strictly conserves exact integer matter across dissolved N_cell, sediment, sites, motes & bodies in all 5 modes", () => {
  const modes: TrophMode[] = ["evolve", "dark", "no_predation", "well_mixed_N", "neutral_metab"];
  for (const mode of modes) {
    const tank = troph(1, { mode });
    const total = tank.matter();
    for (let i = 0; i < DAY; i++) {
      tank.step();
      if (i % 120 === 0) tank.check();
    }
    tank.check();
    expect(tank.matter()).toBe(total);
  }
});

it("goes 100% extinct in dark mode (zero hidden energy leaks)", () => {
  const tank = troph(1, { mode: "dark" });
  for (let i = 0; i < 6 * DAY; i++) {
    tank.step();
    if (i % 480 === 0) tank.check();
  }
  tank.check();
  expect(tank.bodies.length).toBe(0);
});

it("replays bit-identically and maintains valid genomes", () => {
  const a = troph(4, { mode: "evolve" });
  const b = troph(4, { mode: "evolve" });
  for (let i = 0; i < 500; i++) {
    a.step();
    b.step();
  }
  expect(a.bodies).toEqual(b.bodies);
  expect(a.nutrientTotal()).toBe(b.nutrientTotal());
  for (const body of a.bodies) expect(validateGenome(body.genome)).toBe(true);
});
