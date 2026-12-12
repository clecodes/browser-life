import { openWater, lift, compare } from "../../apps/lab/src/nacre/water.ts";
import { passage } from "../../apps/lab/src/nacre/protocol.ts";
import { pairsOf } from "../../apps/lab/src/nacre/graph.ts";

for (let seed = 11; seed <= 74; seed++) {
  const donor = openWater(seed, 400);
  for (const mode of ["stay", "scramble"] as const) {
    const t = lift(donor, seed, mode);
    t.glass = true;
    const overlap = Array.from({ length: 2 }, () => {
      passage(t);
      return [
        ...compare(donor.bonds, t.bed.bonds),
        t.clipped,
        pairsOf(t.bed.bonds),
      ];
    });
    console.log(
      JSON.stringify({
        seed,
        arm: "water",
        mode,
        start: pairsOf(donor.bonds),
        overlap,
      }),
    );
  }
}
