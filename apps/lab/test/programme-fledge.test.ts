import { expect, it } from "vitest";
import { fledge } from "../src/programme/rounds/13";
import { rhythm } from "../src/programme/rounds/12";
import { policies } from "../src/programme/fledge-types";

it("immediate commitment matches Rhythm transfer for transfer", () => {
  const a = rhythm(1, "evolve", 48),
    b = fledge(1, "immediate", 48);
  for (let t = 1; t <= 1920; t++) {
    a.step();
    b.step();
  }
  a.check();
  b.check();
  expect(b.codes).toEqual(a.codes);
  expect(b.charge).toEqual(a.charge);
  expect(b.w.bonds).toEqual(a.w.bonds);
  expect(b.history.map(({ offers, sourceReady, ...x }) => x)).toEqual(
    a.history,
  );
  const r = a.extras(),
    f = b.extras();
  for (const k of Object.keys(r))
    if (!k.startsWith("mid")) expect(f[k], k).toBe(r[k]);
}, 20000);

it("counts every attempt and snapshots proposals at actual release", () => {
  for (const arm of policies) {
    const a = fledge(1, arm, 48, { trace: true }),
      b = fledge(1, arm);
    for (let t = 1; t <= 768; t++) {
      a.step();
      b.step();
      if (t % 48 === 0) expect(a.w.bonds).toEqual(b.w.bonds);
    }
    a.check();
    b.check();
    expect(a.history).toEqual(b.history);
    expect(a.extras()).toEqual(b.extras());
    expect(a.codes).toEqual(b.codes);
    const m = a.extras();
    expect(a.events.length).toBe(m.proposals);
    expect(a.events.filter((p) => p.committed).length).toBe(m.writes);
    expect(a.events.filter((p) => p.discarded).length).toBe(m.discarded);
    expect(a.events.every((p) => !(p.committed && p.discarded))).toBe(true);
    for (const h of a.history)
      for (const p of h.offers) {
        expect(p.born).toBeLessThanOrEqual(h.formed);
        expect(p.committed).toBeLessThanOrEqual(h.released);
        expect(p.discarded).toBe(0);
      }
    if (arm === "local") {
      expect(
        a.events
          .filter((p) => p.u === 229 && p.v === 168)
          .slice(0, 2)
          .map((p) => [p.born, p.discarded, p.committed]),
      ).toEqual([
        [14, 45, 0],
        [45, 0, 106],
      ]);
      const line = a.history.find((x) => x.depth === 2 && x.released === 727)!;
      expect(line.previous).toBe(538);
      expect(line.offers.map((p) => p.committed)).toEqual([706, 727]);
      expect(line.sourceReady).toEqual([true, true]);
      expect(new Set(line.ids).size).toBe(9);
    }
  }
}, 45000);
