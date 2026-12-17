// Independent engineering seed. Compare all seven boundaries with the reference.
import {
  decodeCheckpoint,
  encodeCheckpoint,
  founderGenome,
  M3_FOUNDERS,
  stateHash,
} from "@bl/schema";
import { applyLesion, RefSim } from "@bl/sim-ref";
import { DEFAULT_EVAL, evaluateBatch } from "@bl/search";
import { requestDevice } from "@bl/sim-gpu";
import {
  type RecoveryObservation,
  RecoveryObserver,
  validateObservation,
} from "../recovery-accessibility/observer.ts";
const [dir, phase] = Deno.args;
const seed = 73001;
if (!phase) {
  const dev = await requestDevice(navigator.gpu);
  const obs = new RecoveryObserver((name, s) =>
    Deno.writeFile(dir + "/" + name + ".blck", encodeCheckpoint(s))
  );
  const [ev] = await evaluateBatch(
    dev,
    [founderGenome(M3_FOUNDERS.find((f) => f.cluster === 4)!)],
    { ...DEFAULT_EVAL, side: 1, reps: 1, seed },
    (e) => obs.observe(e),
    25,
  );
  const o = obs.finish(ev);
  validateObservation(o);
  await Deno.writeTextFile(dir + "/standard.json", JSON.stringify({ o, ev }));
  dev.destroy();
} else {
  const { o }: { o: RecoveryObservation } = JSON.parse(
    await Deno.readTextFile(dir + "/standard.json"),
  );
  const start = phase === "grown" ? "initial" : "grown";
  const { state } = decodeCheckpoint(
    await Deno.readFile(dir + "/" + start + ".blck"),
  );
  if (stateHash(state) !== o.states[start].hash) throw Error(start);
  if (phase === "dark-end") {
    state.cfg = { ...state.cfg, lightBase: 0, lightAmp: 0, seasonAmp: 0 };
  }
  const sim = new RefSim(state);
  if (phase === "tile-lesion-end") applyLesion(sim, 32, 32, 19);
  if (phase === "regen-end") {
    const l = o.target!.lesion!;
    applyLesion(sim, l.center % 64, Math.floor(l.center / 64), l.radius);
    if (stateHash(sim.state) !== o.states["regen-start"].hash) {
      throw Error("regen-start");
    }
  }
  sim.run(phase === "grown" ? 3000 : 2000);
  const hash = stateHash(sim.state);
  if (hash !== o.states[phase].hash) throw Error(phase + " " + hash);
  console.log("matched", phase, hash);
}
