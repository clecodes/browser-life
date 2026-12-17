// Replay a chosen training route without using the GPU switch helper.
import {
  cellCount,
  decodeCheckpoint,
  G,
  genomeFromHex,
  isLiving,
  ledgerResidual,
  stateHash,
  totalsOf,
} from "@bl/schema";
import { RefSim } from "@bl/sim-ref";
import { RemnantTrack } from "../recovery-accessibility/observer.ts";
import { labelAt, type Meta } from "./core.ts";
import type { Training } from "./routes.ts";
const [dir, id, index, seedarg] = Deno.args;
const train: Training = JSON.parse(
  await Deno.readTextFile(dir + "/routes-" + id + ".json"),
);
const { state } = decodeCheckpoint(
  await Deno.readFile(dir + "/cal/" + id + "-" + seedarg + ".blck"),
);
const j = train.seeds.indexOf(+seedarg);
const meta: Meta = JSON.parse(
  await Deno.readTextFile(dir + "/cal/" + seedarg + ".json"),
).find((x: { id: number }) => x.id === +id);
if (stateHash(state) !== meta.hash || j === -1) throw Error("source mismatch");
const q = train.routes[+index - 1].q!;
const n = cellCount(state.cfg), baseline = totalsOf(state.cfg, state.cells);
baseline.energy += state.heatOut - state.lightIn;
const models = q.map((i) => {
  const s = {
    ...state,
    cells: state.cells.slice(),
    genome: state.genome.slice(),
    flux: state.flux.slice(),
  };
  const g = genomeFromHex(train.base);
  const { edit } = train.assays.trials[i];
  for (let e = 0; e < edit.length; e += 2) g.weights[edit[e]] += edit[e + 1];
  const view = new DataView(s.genome.buffer, s.genome.byteOffset);
  for (let k = 0; k < n; k++) {
    if (isLiving(s, k)) {
      for (let z = 0; z < 160; z++) {
        view.setInt8(
          4 * ((G.W0 + Math.floor(z / 4)) * n + k) + z % 4,
          g.weights[z],
        );
      }
    }
  }
  const { c, label } = labelAt(s, meta.target);
  return {
    sim: new RefSim(s),
    track: [0, 1].map(() => new RemnantTrack(c, label, meta.target!.mass)),
  };
});
let first: number | null = null;
for (let t = 1; t <= 2000; t++) {
  for (const { sim, track } of models) {
    sim.step();
    if (t % 25 === 0) {
      const c = labelAt(sim.state, meta.target).c;
      track[0].update(c);
      if (t % 50 === 0) track[1].update(c);
      if (
        totalsOf(sim.cfg, sim.state.cells).matter !== baseline.matter ||
        ledgerResidual(baseline, sim.state) !== 0n
      ) throw Error("balance");
    }
  }
  if (first === null) {
    const [a, b] = models.map((m) => m.sim.state);
    if (
      a.lightIn !== b.lightIn || a.heatOut !== b.heatOut ||
      a.flux.some((v, k) => v !== b.flux[k]) || a.cells.some((v, k) =>
        v !== b.cells[k]
      )
    ) first = a.step;
  }
}
const cmp = [...new Set(train.routes.flatMap((r) => r.q ? [r.q[1]] : []))]
  .indexOf(q[1]);
if (first !== train.assays.physical[j][cmp]) throw Error("physical mismatch");
for (const [k, { sim, track }] of models.entries()) {
  const expected = train.assays.trials[q[k]].results[j];
  const [fast, normal] = track.map((t) => t.result());
  const time = normal.recovered && fast.recovered
    ? 50 *
      (2 +
        normal.history.findLastIndex((h) =>
          10 * h.mass < 9 * meta.target!.mass
        ))
    : 2050;
  if (stateHash(sim.state) !== expected.hash || time !== expected.time) {
    throw Error("result mismatch");
  }
  console.log(id, index, seedarg, k, time, expected.hash, first);
}
