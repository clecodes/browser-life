// Check whether both rims were already complete before the physical break.
// This is stricter than replacing the same edge on the very same grains.
import { Study } from "../../apps/lab/src/succession/study.ts";
const [lo, hi] = Deno.args.map(Number);
let paid = 0,
  mature = 0,
  afterStorm = 0,
  differentPort = 0;
for (let seed = lo; seed <= hi; seed++) {
  const r = new Study({ seed }).run();
  r.tank.check();
  for (const b of r.history.repairs) {
    paid++;
    if (b.matureRepair) mature++;
    if (b.shear === b.lost && b.shearEdge === b.edge) afterStorm++;
  }
  differentPort += r.history.rediscoveries.filter(
    (b) => b.shear && b.shearEdge !== b.edge,
  ).length;
}
console.log({ lo, hi, paid, mature, afterStorm, differentPort });
