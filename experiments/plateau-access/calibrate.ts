import { requestDevice } from "@bl/sim-gpu";
import { canonicalObserverJSON } from "@bl/schema";
import { batch } from "./batch.ts";
import { genome, initial } from "./protocol.ts";
import { assay } from "./assay.ts";
const d = await requestDevice(navigator.gpu);
const check = await batch(
  d,
  [[10], [10, 147, 12], [10]].map((k) => initial(73102, genome(k), 32)),
  [[0, 1], [0, 2]],
);
await check.run(100);
const delta = await check.finish();
console.log("step-86 fixture and duplicate", delta);
if (delta[0] !== 86 || delta[1] !== null) throw Error("comparator");
const expected = JSON.parse(
  await Deno.readTextFile(Deno.args[0] + "/standard.json"),
);
const run = await assay(d, 73001);
const observed = run.cases[0];
if (canonicalObserverJSON(expected) !== canonicalObserverJSON(observed)) {
  console.log(expected.ev, observed.ev, expected.o.states, observed.o.states);
  throw Error("calibration mismatch");
}
console.log(
  "All seven states, evaluation and full observer trace matched evaluateBatch",
);
d.destroy();
