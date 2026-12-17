// Independent CPU path for a selected fork. Recreate the edits directly in
// the signed byte view, then check both remnant histories and final state.
import {
  canonicalObserverJSON,
  cellCount,
  decodeCheckpoint,
  G,
  isLiving,
  ledgerResidual,
  stateHash,
  totalsOf,
} from "@bl/schema";
import { RefSim } from "@bl/sim-ref";
import { census } from "@bl/metrics";
import { RemnantTrack } from "../recovery-accessibility/observer.ts";
import { keys, quartets } from "../plateau-access/protocol.ts";
import type { assay } from "./assay.ts";
const [dir, seed, path] = Deno.args;
const lane = quartets[Number(path) - 1][3];
const [cluster, ...edits] = keys[lane];
const { state: s } = decodeCheckpoint(
  await Deno.readFile(dir + "/" + seed + "-" + cluster + ".blck"),
);
const run: Awaited<ReturnType<typeof assay>> = JSON.parse(
  await Deno.readTextFile(dir + "/" + seed + ".json"),
);
const o = run.cases[lane].o;
const n = cellCount(s.cfg),
  view = new DataView(s.genome.buffer, s.genome.byteOffset);
for (let i = 0; i < n; i++) {
  if (isLiving(s, i)) {
    for (let j = 0; j < edits.length; j += 2) {
      const slot = edits[j],
        pos = 4 * ((G.W0 + Math.floor(slot / 4)) * n + i) + slot % 4;
      view.setInt8(pos, view.getInt8(pos) + edits[j + 1]);
    }
  }
}
if (stateHash(s) !== o.states["regen-start"].hash) throw Error("fork mismatch");
const sim = new RefSim(s);
function snap() {
  return census({
    cfg: s.cfg,
    step: s.step,
    cells: s.cells,
    genomeHead: s.genome.subarray(0, n * 4),
  });
}
const start = snap();
const tracks = ["normal", "fast"].map((name) =>
  new RemnantTrack(
    start,
    o.tracks[name].initialLabel ?? undefined,
    o.target?.mass ?? 0,
  )
);
const base = totalsOf(s.cfg, s.cells),
  energy = base.energy + s.heatOut - s.lightIn;
for (let i = 1; i <= 2000; i++) {
  sim.step();
  if (
    totalsOf(s.cfg, s.cells).matter !== base.matter ||
    ledgerResidual({ energy }, s) !== 0n
  ) throw Error("conservation");
  if (i % 25 === 0) {
    const c = snap();
    tracks[1].update(c);
    if (i % 50 === 0) tracks[0].update(c);
  }
}
if (stateHash(s) !== o.states["regen-end"].hash) {
  throw Error("endpoint mismatch");
}
for (const [i, name] of ["normal", "fast"].entries()) {
  if (
    canonicalObserverJSON(tracks[i].result()) !==
      canonicalObserverJSON(o.tracks[name])
  ) throw Error("track mismatch");
}
console.log("CPU matched", seed, path, stateHash(s));
