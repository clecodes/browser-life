import { it, expect } from "vitest";
import { mobile, type Copy } from "../src/programme/rounds/06";
it("separates before reuse and hands the sequence on through nine distinct grains", () => {
  const events: Copy[] = [];
  const s = mobile(26001, { onCopy: (r) => events.push(r) });
  for (let i = 0; i < s.end; i++) {
    s.step();
    if (i % 96 === 0) s.check();
  }
  const child = events.find((x) => x.depth === 2)!;
  expect(child).toBeDefined();
  const parent = events.find(
    (x) =>
      x.released === child.previous &&
      x.ids.join() === child.ids.slice(0, 6).join(),
  )!;
  expect(parent.released).toBeLessThan(child.formed);
  expect(child.formed).toBeLessThan(child.released);
  expect(new Set(child.ids).size).toBe(9);
  expect(child.sequences[0]).toBe(child.sequences[2]);
  expect(child.sequences[0]).not.toBe(child.sequences[1]);
}, 15000);
