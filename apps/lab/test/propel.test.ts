import { expect, it } from "vitest";
import {
  applyImplicitQuadDrag,
  propel,
  validateGenome,
  type PropelMode,
} from "../src/propel/model";
import { DAY } from "../src/tidepool/water";

it("implicit quadratic drag never increases kinetic energy even at extreme speeds", () => {
  for (const speed of [1, 20, 120, 800]) {
    const [wx, wy, wz] = applyImplicitQuadDrag(speed, speed * 0.5, -speed * 0.3, 1, 0, 0, 0.05, 0.2, 4);
    const before = speed * speed * (1 + 0.25 + 0.09);
    const after = wx * wx + wy * wy + wz * wz;
    expect(after).toBeLessThanOrEqual(before);
    expect(wx).toBeGreaterThanOrEqual(0);
  }
});

it("conserves every integer matter unit across all five Round 2 modes", () => {
  const modes: PropelMode[] = [
    "evolve",
    "free_thrust",
    "no_support",
    "constant_stroke",
    "neutral_loco",
  ];
  for (const mode of modes) {
    const tank = propel(1, { mode });
    const start = tank.matter();
    for (let i = 0; i < DAY; i++) {
      tank.step();
      if (i % 120 === 0) tank.check();
    }
    tank.check();
    expect(tank.matter()).toBe(start);
  }
});

it("replays bit-identically and maintains valid 5-tissue genomes", () => {
  const a = propel(5, { mode: "evolve" });
  const b = propel(5, { mode: "evolve" });
  for (let i = 0; i < 600; i++) {
    a.step();
    b.step();
  }
  expect(a.bodies).toEqual(b.bodies);
  expect(a.sediment).toBe(b.sediment);
  for (const body of a.bodies) expect(validateGenome(body.genome)).toBe(true);
});
