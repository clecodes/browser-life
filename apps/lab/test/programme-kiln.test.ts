import { it, expect } from "vitest";
import { rank, kiln } from "../src/programme/rounds/03";
import { link, site } from "../src/wake/water";

it("separates closures from bridges across disjoint survivors", () => {
  const loop = (q: number) => {
    const a = site(q, 0, 0),
      b = site(q + 1, 0, 0),
      c = site(q + 1, 0, 1),
      d = site(q, 0, 1);
    return [link(a, b), link(b, c), link(c, d), link(a, d)];
  };
  const two = [...loop(0), ...loop(2)];
  expect(rank(two)).toBe(2);
  expect(rank([...two, link(site(1, 0, 0), site(2, 0, 0))])).toBe(2);
  expect(rank(two.slice(1))).toBe(1);
});
it("conserves unique grains and charge through curing and loss", () => {
  const a = kiln(2, {}, 1152);
  for (let i = 0; i < a.end; i++) {
    a.step();
    if (i % 96 === 0) a.check();
  }
  a.check();
  const m = a.extras!();
  expect(m.cured).toBeGreaterThan(0);
  expect(m.lost).toBeGreaterThan(0);
  expect(m.input).toBe(m.stored + m.lost);
});
import { observe } from "../src/wake/watch";
import { water, join } from "../src/wake/physics";
import { edges } from "../src/wake/water";
import { growth } from "../src/programme/rounds/03";
it("credits a closure on surviving bonds, excludes two cyclic parents and same-address rebuilds", () => {
  function experiment(merge: boolean, rebuild: boolean, split: boolean) {
    const w = observe(water(3)),
      obs = growth(w, 384);
    const add = (e: number) => {
      const { a, b } = edges[e];
      expect(join(w.sea, e)).toBe(true);
      w.bonds.set(e, {
        u: w.sea.grain[a],
        v: w.sea.grain[b],
        parent: 0,
        born: w.sea.t,
      });
    };
    const loop = (q: number) => {
      const a = site(q, 0, 0),
        b = site(q + 1, 0, 0),
        c = site(q + 1, 0, 1),
        d = site(q, 0, 1);
      return [link(a, b), link(b, c), link(c, d), link(a, d)];
    };
    const a = loop(0),
      b = loop(2),
      bridge = link(site(1, 0, 0), site(2, 0, 0));
    w.sea.t = 192;
    a.forEach(add);
    b.slice(0, merge ? 4 : 3).forEach(add);
    if (split) add(bridge);
    obs.sample();
    w.sea.t = 384;
    if (!merge) add(b[3]);
    if (!split) add(bridge);
    else w.bonds.delete(bridge);
    if (rebuild) w.bonds.get(a[0])!.born = 383;
    obs.sample();
    return obs.stats;
  }
  expect(experiment(false, false, false).extensions).toBe(1);
  expect(experiment(true, false, false).mergers).toBe(1);
  expect(experiment(true, false, false).extensions).toBe(0);
  expect(experiment(false, true, false).extensions).toBe(0);
  expect(experiment(true, false, true).extensions).toBe(0);
});
