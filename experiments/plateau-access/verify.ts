import { canonicalObserverJSON, encodeCheckpoint } from "@bl/schema";
import { requestDevice } from "@bl/sim-gpu";
import { DEFAULT_EVAL, evaluateBatch } from "@bl/search";
import {
  RecoveryObserver,
  validateObservation,
} from "../recovery-accessibility/observer.ts";
import { genome, keys } from "./protocol.ts";
const d = await requestDevice(navigator.gpu);
const seed = 74101;
const actual = JSON.parse(
  await Deno.readTextFile(Deno.args[0] + "/" + seed + ".json"),
);
for (const id of [8, 9, 3, 22]) {
  const obs = new RecoveryObserver(async (name, s) => {
    if ((id === 8 || id === 9) && name === "grown") {
      await Deno.writeFile(
        Deno.args[0] + "/lane-" + id + ".blck",
        encodeCheckpoint(s),
      );
    }
  });
  const [ev] = await evaluateBatch(
    d,
    [genome(keys[id])],
    { ...DEFAULT_EVAL, side: 1, reps: 1, seed },
    (e) => obs.observe(e),
    25,
  );
  const o = obs.finish(ev);
  validateObservation(o);
  if (
    canonicalObserverJSON({ o, ev }) !== canonicalObserverJSON(actual.cases[id])
  ) throw Error("case mismatch " + id);
  console.log("standard evaluator matched", seed, id, keys[id]);
}
d.destroy();
