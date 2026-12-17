// Direct CPU audit of one P/A pair. Run the five phases independently.
import { decodeCheckpoint, stateHash, type WorldState } from "@bl/schema";
import { applyLesion, RefSim } from "@bl/sim-ref";
import { genome, initial, keys, pairs } from "./protocol.ts";
import type { assay } from "./assay.ts";
const [dir, phase] = Deno.args;
const run: Awaited<ReturnType<typeof assay>> = JSON.parse(
  await Deno.readTextFile(dir + "/74101.json"),
);
const ids = [8, 9];
const sims = ids.map((i) => {
  const s = phase === "grown"
    ? initial(74101, genome(keys[i]))
    : decodeCheckpoint(Deno.readFileSync(dir + "/lane-" + i + ".blck")).state;
  const o = run.cases[i].o;
  if (stateHash(s) !== o.states[phase === "grown" ? "initial" : "grown"].hash) {
    throw Error("bad input");
  }
  if (phase === "dark-end") {
    s.cfg = { ...s.cfg, lightBase: 0, lightAmp: 0, seasonAmp: 0 };
  }
  const sim = new RefSim(s);
  if (phase === "tile-lesion-end") applyLesion(sim, 32, 32, 19);
  if (phase === "regen-end") {
    const l = o.target!.lesion!;
    applyLesion(sim, l.center % 64, Math.floor(l.center / 64), l.radius);
    if (stateHash(s) !== o.states["regen-start"].hash) {
      throw Error("bad lesion");
    }
  }
  return sim;
});
function equal(a: WorldState, b: WorldState) {
  if (
    a.lightIn !== b.lightIn || a.heatOut !== b.heatOut ||
    a.flux.some((v, i) => v !== b.flux[i])
  ) return false;
  for (let i = 0; i < a.cells.length; i++) {
    if (a.cells[i] !== b.cells[i]) return false;
  }
  return true;
}
let first: number | null = null;
for (;;) {
  const [a, b] = sims;
  if (first === null && !equal(a.state, b.state)) first = a.state.step;
  if (a.state.step === (phase === "grown" ? 3000 : 5000)) break;
  a.step();
  b.step();
}
for (const [j, i] of ids.entries()) {
  if (stateHash(sims[j].state) !== run.cases[i].o.states[phase].hash) {
    throw Error("endpoint mismatch");
  }
}
if (first !== run.divergence[phase][pairs.findIndex((p) => p[1] === 9)]) {
  throw Error("divergence mismatch");
}
console.log("matched pair CPU", phase, first);
