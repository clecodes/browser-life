// deno run --no-lock docs/shallows/observe.ts
import { shallows } from "../../apps/lab/src/shallows/model.ts";

const g = shallows(1);
const totals: Record<string, number> = {};
let feeding = 0;
const start = g.matter();
for (let t = 0; t < 40320; t++) {
  if (t % 300 === 133) feeding += g.scatter(3200, 2500, 1750);
  g.step();
  g.check();
  for (const m of g.movers) {
    if (m.lastMeal !== g.t) continue;
    const item = m.lastFood!.source;
    totals[item] = (totals[item] || 0) + 1;
  }
}
console.log(JSON.stringify({
  start,
  end: g.matter(),
  growth: g.growth,
  residents: g.movers.length,
  leastMeals: Math.min(...g.movers.map((m) => m.meals)),
  feeding,
  totals,
}));
