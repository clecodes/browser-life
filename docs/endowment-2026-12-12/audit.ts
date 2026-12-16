// Independently compare pruned observation against full 3,000-tick runs.
import { measure } from "./survey.ts";
import type { Trial } from "../../apps/lab/src/endowment/tank.ts";
let n = 0;
for (let seed = 1001; seed <= 1024; seed++) {
  for (const q of [45, 72]) {
    const trial: Trial = {
      seed,
      q,
      swap: seed % 2 === 0,
      stack: q === 45 ? 2 : 3,
      loop: seed % 5,
      mutate: seed % 3 === 0,
    };
    const result = measure(trial);
    if (JSON.stringify(result) !== JSON.stringify(measure(trial, false)))
      throw Error(JSON.stringify(trial));
    for (const s of result) {
      if (
        s.grains !== 24 ||
        s.c > s.coveredC ||
        s.coveredC > s.physicalC ||
        s.b > s.coveredB ||
        s.coveredB > s.physicalB
      )
        throw Error("Inconsistent scoring");
    }
    n++;
  }
}
console.log(n + " full-length score and bill comparisons passed");
