import { it, expect } from "vitest";
import { spec } from "../src/programme/rounds/04";
it("freezes targets and opportunities before diverging, checks all ledgers", () => {
  const [intact, distal, outside] = spec.arms.map((arm) => {
    const s = spec.create(1, arm);
    for (let i = 1; i <= s.end; i++) {
      s.step();
      if (i === 5760) {
        expect(s.marks!().size).toBe(8);
        s.check();
      }
    }
    s.check();
    const m = s.extras!();
    expect(m.closed).toBeLessThanOrEqual(m.rebound);
    expect(m.rebound).toBeLessThanOrEqual(m.sampled);
    expect(m.sustained).toBeLessThanOrEqual(m.closed);
    return [[...s.marks!().keys()], m.gaps, m.sampled, m.early_extensions];
  });
  expect(distal).toEqual(intact);
  expect(outside).toEqual(intact);
}, 20000);
