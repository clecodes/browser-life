// Print a short deterministic trace for verifying that an observed item moved.
import { tank } from "../../apps/lab/src/neritic/model.ts";
const [r, s, t, id] = process.argv.slice(2).map(Number);
const g = tank(r, s, "live", {
  meal(m, tick) {
    if (m.id === id && Math.abs(tick - t) < 16)
      console.log("meal", tick, m.id, m.lastFood);
  },
  birth(p, m) {
    if (Math.abs(m.born - t) < 16) console.log("bud", m.born, p.id, m.id);
  },
});
for (let j = 1; j <= t + 12; j++) {
  g.step();
  if (j === t - 12 || j === t || j === t + 12) {
    const m = g.movers.find((q) => q.id === id);
    console.log(j, m?.mass, m?.energy, m?.y, m?.lobes);
  }
}
