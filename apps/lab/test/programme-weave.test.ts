import { expect, it } from "vitest";
import { cohort } from "../src/programme/rounds/09";
import type { Frame } from "../src/programme/rounds/06";
it("follows the same released parent through a bounded interval", () => {
  const c = cohort(),
    p = {
      ids: [1, 2, 3, 4, 5, 6],
      depth: 1,
      sequences: ["ABA", "BAB"],
      previous: 0,
      formed: 3800,
      released: 3841,
    };
  c.track(p);
  expect(() => c.track(p)).toThrow("Duplicate");
  const f = {
    t: 3841,
    birth: new Int32Array(7),
    east: new Int32Array([0, 0, 0, 0, 5, 6, 0]),
  } as Frame;
  c.inspect(f);
  c.inspect({ ...f, t: 3842 });
  f.birth[5] = 3843;
  c.inspect({ ...f, t: 3843 });
  const child = {
    ids: [...p.ids, 7, 8, 9],
    depth: 2,
    sequences: [...p.sequences, "ABA"],
    formed: 3842,
    released: 5377,
    previous: 3841,
  };
  c.track(child);
  c.track({ ...child, ids: [...p.ids, 10, 11, 12], released: 5378 });
  expect(c.metrics().altKids).toBe(1);
  expect(c.metrics().altTicks).toBe(2);
  expect(c.metrics().support).toBe(0);
  expect(() => c.track({ ...child, sequences: ["ABA", "BAB", "ABB"] })).toThrow(
    "Class changed",
  );
});
