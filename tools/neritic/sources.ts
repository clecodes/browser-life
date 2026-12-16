// Rebuild the transplant sources from all living bodies in each original tank.
import { tank, genes } from "../../apps/lab/src/neritic/model.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
const g = tank(18, Number(process.argv[2]));
while (g.t < 16 * DAY) {
  g.step();
  g.check();
}
console.log(
  JSON.stringify(
    g.movers.map((m) => ({
      id: m.id,
      family: m.family,
      height: m.y,
      genes: genes(m),
    })),
  ),
);
