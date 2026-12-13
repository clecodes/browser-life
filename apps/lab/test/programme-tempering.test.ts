import { expect, it } from "vitest";
import { schedule } from "../src/programme/rounds/07";
it("matches imposed dose even under per-period schedule scrambling", () => {
  for (const arm of ["periodic", "constant", "blocks", "scrambled"]) {
    const r = schedule(180, arm, 9600);
    for (let t = 1; t <= 9600; t += 192)
      expect(r.slice(t, t + 192).reduce((x, y) => x + y, 0)).toBe(19200);
  }
});
