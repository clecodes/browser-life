import { expect, it } from "vitest";
import { clusters } from "../src/programme/clusters.ts";
import { join, water } from "../src/wake/physics.ts";
import { stack } from "../src/wake/source.ts";
import { above, centre, link, shift } from "../src/wake/water.ts";
import { observe } from "../src/wake/watch.ts";

const links = stack("22");
const lower = links.slice(0, 6),
  upper = links.slice(7, 13);
const first = links[6],
  opposite = shift(centre, 3);
const second = link(above(opposite, 1), above(opposite, 2));

function snapshot(...parts: [number[], number][]) {
  const s = water(1);
  s.t = 200;
  for (const [list] of parts)
    for (const e of list) {
      if (!join(s, e)) throw Error("Invalid fixture");
    }
  const w = observe(s);
  for (const [list, age] of parts)
    for (const e of list) w.bonds.get(e)!.born = s.t - age;
  return clusters(w);
}

it("separates rings and uses continuous bond ages at both boundaries", () => {
  expect(snapshot()).toEqual([]);
  for (const [old, young, integrated] of [
    [96, 47, true],
    [95, 0, false],
    [110, 48, false],
  ] as const) {
    const groups = snapshot(
      [lower.slice(0, 5), old],
      [[lower[5]], young],
      [upper, 10],
    );
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({
      oldest: old,
      youngest: young,
      integrated,
      hex: true,
      cycles: 1,
    });
    expect(groups[1]).toMatchObject({
      oldest: 10,
      youngest: 10,
      integrated: false,
      hex: true,
      cycles: 1,
    });
  }
});

it("needs a shared cycle across two rings, even in reversed traversal order", () => {
  const separate = snapshot([lower, 120], [upper, 0], [[first], 50]);
  expect(separate).toHaveLength(1);
  expect(separate[0]).toMatchObject({
    oldest: 120,
    youngest: 0,
    cycles: 2,
    integrated: false,
    hex: false,
  });
  for (const order of [lower.concat(upper), upper.concat(lower)]) {
    const [c] = snapshot([order, 60], [[first], 96], [[second], 47]);
    expect(c).toMatchObject({ cycles: 3, integrated: true, hex: false });
    expect(c.sites).toHaveLength(12);
    expect(c.edges).toHaveLength(14);
  }
});

it("rejects cycles sharing only a cut vertex and ignores young tails", () => {
  const triangle = (d: number) => {
    const a = shift(centre, d),
      b = shift(centre, d + 1);
    return [link(centre, a), link(a, b), link(b, centre)];
  };
  expect(snapshot([triangle(0), 100], [triangle(3), 30])[0]).toMatchObject({
    cycles: 2,
    integrated: false,
    hex: false,
  });
  const tail = [0, 1, 2].map((i) =>
    link(shift(centre, 3, i), shift(centre, 3, i + 1)),
  );
  const [c] = snapshot([triangle(0), 120], [tail, 0]);
  expect(c.edges).toHaveLength(6);
  expect(c.sites).toHaveLength(6);
  expect(c).toMatchObject({ cycles: 1, integrated: false, hex: false });
});
