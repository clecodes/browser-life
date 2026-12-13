import { it, expect } from "vitest";
import { words } from "../src/programme/rounds/08";
import type { Frame } from "../src/programme/rounds/06";

function support() {
  const arr = () => new Int32Array(13);
  const f: Frame = {
    t: 6,
    east: arr(),
    west: arr(),
    birth: arr(),
    pair: arr(),
    via: arr(),
    sourceBorn: arr(),
    recent: [],
    apart: () => false,
    types: new Uint8Array(13),
  };
  function lay(a: number, t: number) {
    for (let i = a; i < a + 4; i++) {
      f.types[i] = (i + ((i - 1) >> 2)) % 2;
      if (i < a + 3) {
        f.east[i] = i + 1;
        f.west[i + 1] = i;
        f.birth[i] = t;
        if (a > 1) {
          f.via[i] = i - 4;
          f.sourceBorn[i] = f.birth[i - 4];
        }
      }
      if (a > 1) {
        f.pair[i] = i - 4;
        f.pair[i - 4] = i;
      }
    }
    f.t = t;
    f.recent = [a, a + 1, a + 2];
  }
  lay(1, 1);
  lay(5, 2);
  return { f, lay };
}
it("waits for full separation and rejects docking or replacement", () => {
  for (const mode of ["success", "docked", "broken", "sameTick"]) {
    const obs = words(4, 10),
      { f, lay } = support();
    if (mode === "docked") f.via[6] = 0;
    if (mode === "sameTick") f.birth[1] = f.sourceBorn[5] = 2;
    obs.inspect(f);
    expect(obs.metrics().early_exact4).toBe(0);
    f.recent = [];
    f.t = 3;
    if (mode === "broken") f.birth[6] = 3;
    f.apart = () => true;
    obs.inspect(f);
    expect(obs.metrics().early_exact4).toBe(+(mode === "success"));
    lay(9, 7);
    obs.inspect(f);
    expect(obs.metrics().disjoint4).toBe(+(mode === "success"));
  }
});
