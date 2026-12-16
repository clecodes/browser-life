import { it, expect } from "vitest";
import { water, join, propagate } from "../src/wake/physics";
import { site, link } from "../src/wake/water";
import { short, shuffled, spec } from "../src/programme/rounds/02";
import { observe } from "../src/programme/measure";

it("limits reach and matches counts on identical water", () => {
  const s = water(33);
  const ids = Array.from({ length: 12 }, (_, i) =>
    link(site(i, 0, 0), site(i + 1, 0, 0)),
  );
  for (const e of ids) expect(join(s, e)).toBe(true);
  const spark = () => new Map([[ids[0], { d: 0, priority: 9, split: false }]]);
  const a = spark(),
    b = spark(),
    c = spark();
  short(s, a);
  shuffled(s, b);
  propagate(s, c);
  expect([...a.keys()]).toEqual(ids.slice(0, 2));
  expect(b.size).toBe(a.size);
  expect(b.has(ids[0])).toBe(true);
  expect(c.size).toBe(ids.length);
});
it("replays the panel from the same seed", () => {
  const small = {
    ...spec,
    create(seed: number, arm: string) {
      return { ...spec.create(seed, arm), end: 576 };
    },
  };
  expect(observe(small, 1, "wildFull")).toEqual(observe(small, 1, "wildFull"));
});
