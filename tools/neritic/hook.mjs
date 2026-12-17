import { tank, angles } from "../../apps/lab/src/neritic/model.ts";
const ids = [87, 89, 90, 91, 95, 96],
  prior = new Map();
const g = tank(30, 3003, "live", {
  meal(m, t) {
    if (ids.includes(m.id))
      console.log("meal", t, m.id, m.lastFood?.source, m.energy, m.mass);
  },
  death(m, t) {
    if (ids.includes(m.id)) console.log("death", t, m.id);
  },
  strip(m, c, t) {
    if (ids.includes(m.id) || ids.includes(c.id))
      console.log(
        "cut",
        t,
        m.id,
        c.id,
        c.y,
        c.energy,
        c.mass,
        c.fabric,
        c.lobes,
        g.sky().sun,
      );
  },
});
for (let t = 1; t <= 46080; ++t) {
  g.step();
  g.check();
  if (t < 16465) continue;
  for (let m of g.movers)
    if (ids.includes(m.id)) {
      const state = JSON.stringify([m.fabric, m.lobes]);
      if (state !== prior.get(m.id)) {
        console.log(
          t,
          m.id,
          state,
          angles(m),
          m.energy,
          m.mass,
          m.y,
          m.cargo,
          m.meals,
        );
        prior.set(m.id, state);
      }
    }
  if (t % 960 === 0)
    console.log(
      "day",
      t / 960,
      g.movers
        .filter((m) => m.family === 2)
        .map((m) => m.id)
        .join(","),
    );
}
