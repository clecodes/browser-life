import { it, expect } from "vitest";
import { follow, change, span } from "../src/programme/rounds/10";
import type { Copy } from "../src/programme/rounds/06";
it("separates inherited from newly sorted lines at the switch and last eligible tick", () => {
  const c = follow();
  const p: Copy = {
    depth: 1,
    ids: [1, 2, 3, 4, 5, 6],
    sequences: ["ABA", "BAB"],
    first: change - 4,
    formed: change - 2,
    released: change,
    previous: 0,
  };
  const kid: Copy = {
    depth: 2,
    ids: p.ids.concat([7, 8, 9]),
    sequences: p.sequences.concat("ABA"),
    first: change + 1,
    formed: change + 2,
    released: change + span,
    previous: change,
  };
  const g: Copy = {
    depth: 3,
    ids: kid.ids.concat([10, 11, 12]),
    sequences: kid.sequences.concat("BAB"),
    first: kid.released + 2,
    formed: kid.released + 3,
    released: kid.released + span,
    previous: kid.released,
  };
  c.track(p);
  c.track(kid);
  c.track(g);
  expect(c.report()).toMatchObject({
    before: 1,
    linked: 2,
    bridged: 2,
    preParentsAlt: 1,
    preKidsAlt: 1,
    preGrandAlt: 1,
    postParentsAlt: 2,
    postKidsAlt: 1,
  });
  expect(c.crossing()).toBe(kid);
  for (const k of [
    { ...kid, first: change },
    { ...kid, released: kid.released + 1 },
  ]) {
    const alt = follow();
    alt.track(p);
    alt.track(k);
    expect(alt.report()).toMatchObject({ preKidsAlt: 0 });
  }
});
import type { Frame } from "../src/programme/rounds/06";
it("charges time at risk at the opening of ticks 7681–9216 inclusive and stops at first broken contact", () => {
  for (const broken of [
    change + 1,
    change + 50,
    change + span,
    change + span + 1,
  ]) {
    const c = follow();
    const f = {
      birth: new Int32Array(7),
      east: new Int32Array([0, 0, 0, 0, 5, 6, 0]),
    } as Frame;
    c.track({
      depth: 1,
      ids: [1, 2, 3, 4, 5, 6],
      sequences: ["ABA", "BAB"],
      first: change - 10,
      formed: change - 9,
      released: change - 1,
      previous: 0,
    });
    for (let t = change - 1; t <= change + span + 2; t++) {
      if (t === broken) f.birth[4] = t;
      c.inspect({ ...f, t });
    }
    expect(c.report().preTicksAlt).toBe(Math.min(span, broken - change));
  }
});
