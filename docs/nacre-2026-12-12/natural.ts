import { openWater } from "../../apps/lab/src/nacre/water.ts";
import {
  replacement,
  update,
  recovered,
  END,
} from "../../apps/lab/src/nacre/after.ts";
for (let seed = 101; seed <= 164; seed++) {
  const old = openWater(seed, 400);
  for (const mode of ["intact", "shuffled", "none"] as const) {
    let next = replacement(old, mode);
    for (let t = 1; t <= END; t++) next = update(next, seed, t);
    console.log(JSON.stringify({ seed, mode, ...recovered(old, next) }));
  }
}
