/// <reference lib="dom" />
// Repeat the development seed beyond the tick of the earlier Resonance screenshot.
import { create, EMPTY, SLOTS, step } from "../../apps/lab/src/loom/kernel.ts";
import { census } from "../../apps/lab/src/loom/observe.ts";

const w = create(1);
const mode = Deno.args.includes("--lateral") ? "lateral" : "live";
for (let tick = 1; tick <= 600000; tick++) {
  step(w,mode);
  if ((tick & (tick-1)) !== 0 && tick % 50000 !== 0 && tick !== 594372) continue;
  if (tick < 512) continue;
  const spans = [], depths = [];
  for (let s = 0; s < SLOTS; s++) {
    if (w.wires.to[s] === EMPTY || !w.wires.uses[s]) continue;
    spans.push(w.wires.length[s]);
    depths.push(w.wires.depth[s]);
  }
  function quantiles(values: number[]) {
    values.sort((a,b) => a-b);
    return [0.5,0.9,0.99,1].map(p => values[Math.ceil(p*values.length)-1] ?? null);
  }
  console.log(JSON.stringify({
    seed: 1, ...census(w), spanQuantiles: quantiles(spans),
    depthQuantiles: quantiles(depths), totals: w.totals,
  }));
}
