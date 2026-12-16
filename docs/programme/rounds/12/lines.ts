// Supplemental audit. Replay the two donor treatments, retaining only late
// multi-generation records. Count identical schedules separately from
// the inherited three-grain word, which is the primary construction test.
import { rhythm, spec } from "../../../../apps/lab/src/programme/rounds/12.ts";
import {
  END,
  type Transfer,
} from "../../../../apps/lab/src/programme/rhythm-types.ts";
import { deepStrictEqual, strictEqual } from "node:assert/strict";
const first = Number(Deno.args[0] ?? spec.first),
  last = Number(Deno.args[1] ?? spec.first + spec.n - 1);
function trace(seed: number, arm: string) {
  const g = rhythm(seed, arm, 48);
  const lines = [];
  const parents = new Map<string, Transfer>();
  const key = (grains: number[], births: number[]) =>
    grains.join() + "@" + births.join();
  let i = 0;
  const c = g.contacts;
  for (let tick = 1; tick <= END; tick++) {
    g.step();
    while (i < g.history.length) {
      const x = g.history[i++];
      const child = x.ids.slice(-3), mom = x.ids.slice(-6, -3);
      strictEqual(tick, x.released);
      strictEqual(new Set(x.ids).size, x.ids.length);
      deepStrictEqual(child.slice(0, 2).map((u) => c.east[u]), child.slice(1));
      deepStrictEqual(child.slice(0, 2).map((u) => c.birth[u]), x.births);
      deepStrictEqual(child.slice(0, 2).map((u) => g.codes[u]), x.childCodes);
      for (let j = 0; j < 3; j++) {
        strictEqual(g.types[mom[j]] + g.types[child[j]], 1);
      }
      // Independent separation audit over the current contact graph.
      const group = new Set(child);
      for (const u of group) {
        for (const v of [c.east[u], c.west[u], c.pair[u]]) {
          if (v) group.add(v);
        }
      }
      if (mom.some((u) => group.has(u))) throw Error("Connected product");
      if (x.depth >= 2) {
        const prev = parents.get(key(mom, x.parentBirths))!;
        strictEqual(prev.released, x.previous);
        deepStrictEqual(prev.childCodes, x.parentCodes);
        if (!x.births.every((t) => t > x.previous)) {
          throw Error("Overlapping generations");
        }
        if (tick > END / 2) {
          const codes = [prev.parentCodes, prev.childCodes, x.childCodes];
          const retained = codes.every((pair) =>
            pair.join() === codes[0].join()
          );
          lines.push({
            ids: x.ids,
            previous: x.previous,
            released: tick,
            codes,
            retained,
            depth: x.depth,
          });
        }
      }
      parents.set(key(child, x.births), x);
    }
  }
  g.check();
  strictEqual(g.extras().serial, lines.length);
  return lines;
}
for (let seed = first; seed <= last; seed++) {
  console.log(
    JSON.stringify({
      seed,
      evolve: trace(seed, "evolve"),
      random: trace(seed, "random"),
    }),
  );
}
