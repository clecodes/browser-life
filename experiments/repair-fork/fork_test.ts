import {
  cellCount,
  decodeGenome,
  G,
  GENOME_CHANNELS,
  isLiving,
  stateHash,
} from "@bl/schema";
import { applyLesion, RefSim } from "@bl/sim-ref";
import { genome, initial, keys } from "../plateau-access/protocol.ts";
import { clusters, rewrite } from "./fork.ts";

Deno.test("post-injury switch preserves the exact world and edits each live controller", () => {
  for (const cluster of clusters) {
    const s = initial(73001, genome([cluster]));
    // Synthetic boundary for the memory-layout test only.
    s.step = 3000;
    applyLesion(new RefSim(s), 32, 32, 4);
    const hash = stateHash(s), n = cellCount(s.cfg);
    for (const key of keys.filter((k) => k[0] === cluster)) {
      const { state: t, living } = rewrite(s, key);
      if (
        living === 0 || t === s || t.cells === s.cells ||
        t.genome === s.genome || t.flux === s.flux
      ) throw Error("aliased");
      const expected = genome(key);
      for (let i = 0; i < n; i++) {
        const words = Array.from(
          { length: GENOME_CHANNELS },
          (_, j) => t.genome[n * j + i],
        );
        if (isLiving(s, i)) {
          if (
            words[G.LIN_LO] !== 1 || words[G.LIN_HI] !== 0 ||
            JSON.stringify(decodeGenome(words)) !== JSON.stringify(expected)
          ) throw Error("wrong live genome");
        } else if (words.some((v, j) => v !== s.genome[n * j + i])) {
          throw Error("changed inactive cell");
        }
      }
      if (
        stateHash(s) !== hash || (stateHash(t) === hash) !== (key.length === 1)
      ) throw Error("sham or parent mismatch");
    }
  }
});
Deno.test("rejects a non-parent genome at the boundary", () => {
  const s = initial(73001, genome([4]));
  s.step = 3000;
  try {
    rewrite(s, [10, 145, 12]);
  } catch (e) {
    if (String(e).includes("unexpected source genome")) return;
    throw e;
  }
  throw Error("accepted unrelated founder");
});
