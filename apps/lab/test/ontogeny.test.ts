import { describe, expect, it } from "vitest";
import {
  FOUNDER_GENOME,
  expressedGenome,
  metaDistance,
  ontogeny,
  type OntogenyGenome,
  type OntogenyMode,
} from "../src/ontogeny/model.ts";

describe("Ontogeny (Round 5 — Reproduction & Developmental Metamorphosis)", () => {
  it("conserves exact integer matter across all 4 control modes", () => {
    const modes: OntogenyMode[] = ["evolve", "fixed_split", "no_ontogeny", "both_off"];
    for (const mode of modes) {
      const g = ontogeny(201, { mode });
      const init = g.matter();
      g.check();
      for (let i = 0; i < 700; i++) {
        g.step();
        if (i % 100 === 99) {
          g.check();
          expect(g.matter()).toBe(init);
        }
      }
      g.check();
      expect(g.matter()).toBe(init);
    }
  });

  it("switches expressed anatomy at meta only when ontogeny is active", () => {
    const g: OntogenyGenome = {
      ...FOUNDER_GENOME,
      prop: 4,
      meta: 9,
      jax: { photo: 5, jaw: 0, gut: 0, fin: 0, vac: 3 },
      jlat: { photo: 5, jaw: 0, gut: 0, fin: 0, vac: 3 },
      ax: { photo: 0, jaw: 5, gut: 1, fin: 2, vac: 0 },
      lat: { photo: 0, jaw: 3, gut: 2, fin: 3, vac: 0 },
    };
    expect(metaDistance(g)).toBe(32);

    const jEv = expressedGenome(g, 6, "evolve");
    expect(jEv.isJuvenile).toBe(true);
    expect(jEv.expr.ax.photo).toBe(5);
    expect(jEv.expr.ax.jaw).toBe(0);

    const aEv = expressedGenome(g, 9, "evolve");
    expect(aEv.isJuvenile).toBe(false);
    expect(aEv.expr.ax.jaw).toBe(5);

    const jOff = expressedGenome(g, 6, "no_ontogeny");
    expect(jOff.isJuvenile).toBe(false);
    expect(jOff.expr.ax.jaw).toBe(5);
  });

  it("replays deterministically for the same seed", () => {
    const a = ontogeny(203, { mode: "evolve" });
    const b = ontogeny(203, { mode: "evolve" });
    for (let i = 0; i < 400; i++) {
      a.step();
      b.step();
    }
    expect(a.bodies.length).toBe(b.bodies.length);
    expect(a.births).toBe(b.births);
    expect(a.metamorphoses).toBe(b.metamorphoses);
    expect(a.nutrientTotal()).toBe(b.nutrientTotal());
  });
});
