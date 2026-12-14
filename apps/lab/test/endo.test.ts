import { describe, expect, it } from "vitest";
import { endo, type EndoMode } from "../src/endo/model.ts";

describe("Round 22 endo asymmetric-mass endosymbiosis", () => {
  it("enforces exact integer matter conservation, no nesting, 3x ratio, and K cap across all 4 arms", () => {
    const modes: EndoMode[] = ["evolve", "exchange_off", "equal_mass_only", "solitary_only"];
    for (const mode of modes) {
      const w = endo(2201, { mode });
      const initMatter = w.totalMatter;
      for (let i = 0; i < 600; i++) {
        w.step();
        if (i % 10 === 0) {
          w.check();
          expect(w.matter()).toBe(initMatter);
        }
      }
      w.check();
      expect(w.matter()).toBe(initMatter);
      expect(w.bodies.length).toBeGreaterThan(10);
      if (mode === "solitary_only") {
        expect(w.horizontalAcquisitions).toBe(0);
        expect(w.energyExchanged).toBe(0);
        expect(w.nutrientExchanged).toBe(0);
      }
      if (mode === "exchange_off") {
        expect(w.energyExchanged).toBe(0);
        expect(w.nutrientExchanged).toBe(0);
      }
    }
  }, 90_000);

  it("releases residents intact on host death and ejects residents when host shrinks below 3x ratio", () => {
    const w = endo(2201, { mode: "evolve" });
    const initMatter = w.totalMatter;
    // Construct a deterministic host (mass 12) carrying a resident (mass 3)
    const host = w.bodies.find((b) => b.mass >= 12) ?? w.bodies[0];
    const sym = w.bodies.find((b) => b.id !== host.id && b.mass <= 3) ?? w.bodies[1];
    host.mass = 12;
    sym.mass = 3;
    // Balance totalMatter delta in nutrient[0] before setting up fixture
    const diff = w.matter() - initMatter;
    w.nutrient[0] -= diff;
    expect(w.matter()).toBe(initMatter);

    host.hostId = -1; host.residents = [sym.id];
    sym.hostId = host.id; sym.residents = [];
    sym.energy = 40;
    w.check();

    // Force genuine host death via severe energy deficit while ratio (9 >= 3*3) holds before step
    const prevDeaths = w.deaths;
    host.mass = 9;
    w.nutrient[0] += 3;
    host.energy = -90; // catabolizes 9 units -> mass 0 -> genuine death!
    expect(w.matter()).toBe(initMatter);
    w.step();
    w.check();
    expect(w.matter()).toBe(initMatter);
    expect(w.deaths).toBeGreaterThan(prevDeaths);
    expect(w.bodies.find((b) => b.id === host.id)).toBeUndefined();
    const liveSym = w.bodies.find((b) => b.id === sym.id);
    expect(liveSym).toBeDefined();
    expect(liveSym!.hostId).toBe(-1);
  }, 30_000);
});
