import { it, expect } from "vitest";
import { offset, permutation, mix } from "../src/programme/rounds/05";
import { edges, points } from "../src/wake/water";
import { water } from "../src/wake/physics";
import { audit } from "../src/wake/audit";
it("moves the whole field and preserves strata and unique grains", () => {
  const p = permutation(2);
  expect(new Set(p).size).toBe(edges.length);
  expect(
    edges.every(
      ({ axis, a }, i) =>
        edges[p[i]].axis === axis &&
        points[edges[p[i]].a].h === points[a].h &&
        offset(i) !== i &&
        offset(offset(i)) === i,
    ),
  ).toBe(true);
  const s = water(99);
  const before = audit(s);
  mix(s);
  expect(audit(s)).toEqual(before);
});
