import { it, expect } from "vitest";
import { tank, genes } from "../src/neritic/model";
import { worlds } from "../src/neritic/catalogue";

for (const [i, w] of worlds.entries())
  it(w.name + " repeats with balanced fluxes and live parentage", () => {
    let changed = 0;
    const a = tank(i + 1, 1, "live", {
      birth(p, m) {
        expect(m.family).toBe(p.family);
        expect(m.parent).toBe(p.id);
        expect(m.gen).toBe(p.gen + 1);
        if (JSON.stringify(genes(m)) !== JSON.stringify(genes(p))) changed++;
      },
    });
    const b = tank(i + 1, 1);
    const initial = a.matter();
    for (let t = 0; t < 2880; t++) {
      a.step();
      a.check();
      b.step();
    }
    expect(a.movers).toEqual(b.movers);
    expect(a.snow).toEqual(b.snow);
    expect(a.matter()).toBe(initial);
    expect(a.movers.length).toBe(36 + a.births - a.deaths);
    if (!i) expect(changed).toBeGreaterThan(0);
  });
it("no variation leaves all heritable coefficients fixed", () => {
  const g = tank(worlds.length, 3, "clone");
  const start = genes(g.movers[0]);
  for (let t = 0; t < 1920; t++) g.step();
  for (const m of g.movers) expect(genes(m)).toEqual(start);
});
