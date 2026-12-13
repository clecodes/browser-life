import { it, expect } from "vitest";
import { reflect } from "../src/neritic/fragments";
import { tank } from "../src/neritic/model";
it("keeps the missing prefix out of the edge guess", () => {
  const s = [-1, 2, 5];
  const all = [6, ...s];
  expect(reflect(s, all, "live")).toEqual([2, -1, 2, 5]);
  expect(reflect(s, all, "rotate")).toEqual([-1, 2, 5, 2]);
  expect(reflect(s, all, "master")).toEqual(all);
  expect(reflect(s, all, "redraw")).toEqual([2, 5, 2, -1]);
  expect(s).toEqual([-1, 2, 5]);
});
it("wounds only after the exact same internal failure in every reading", () => {
  let first: number[] = [];
  for (const mode of ["live", "clone", "off", "redraw"] as const) {
    let event: number[] = [];
    const g = tank(21, 2101, mode, {
      wound(p, m, t) {
        event = [p.id, m.id, t, m.mass, m.energy];
      },
    });
    while (!event.length && g.t < 11520) {
      g.step();
      g.check();
    }
    if (!first.length) first = event;
    expect(event).toEqual(first);
  }
  expect(first.length).toBe(5);
});
