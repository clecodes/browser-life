import { describe, expect, it } from "vitest";
import { holobiont, type HolobiontMode } from "../src/holobiont/model.ts";

describe("Round 25 holobiont Arc A synthesis", () => {
  it("dissolves both lifeless ECM and calcified mounds to exact zero within finite bound", () => {
    const w = holobiont(2501, { mode: "evolve", lifelessTest: true });
    const init = w.totalMatter;
    expect(w.ecmTotal()).toBeGreaterThan(0);
    expect(w.moundMassTotal()).toBeGreaterThan(0);
    for (let i = 0; i < 256 * 12; i++) {
      w.step();
      if (i % 64 === 0) { w.check(); expect(w.matter()).toBe(init); }
      if (w.ecmTotal() === 0 && w.moundMassTotal() === 0) break;
    }
    w.check();
    expect(w.ecmTotal()).toBe(0);
    expect(w.moundMassTotal()).toBe(0);
  }, 30_000);

  it("enforces exact 8-pool integer matter conservation, gut-cap, and carrying invariants across all 4 arms", () => {
    const modes: HolobiontMode[] = ["evolve", "no_symbiosis", "no_engineering", "solitary_only"];
    for (const mode of modes) {
      const w = holobiont(2501, { mode });
      const init = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        if (i % 15 === 0) { w.check(); expect(w.matter()).toBe(init); }
      }
      w.check();
      expect(w.matter()).toBe(init);
      expect(w.bodies.length).toBeGreaterThan(10);
      if (mode === "no_symbiosis" || mode === "solitary_only") {
        expect(w.energyExchanged).toBe(0);
        expect(w.nutrientExchanged).toBe(0);
        expect(w.verticalAcquisitions).toBe(0);
      }
    }
  }, 90_000);
});
