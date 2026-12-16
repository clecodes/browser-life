// Extract a selected body's course, including meals. Rows are pre-movement,
// except reserve and mass in the meal event, which are after intake.
import { tank } from "../../apps/lab/src/neritic/model.ts";
const [seed, id, end] = process.argv.slice(2).map(Number);
let relative = 0;
const g = tank(18, seed, "live", {
  sample(m, t) {
    if (m.id === id && (t % 20 === 0 || t === m.born + 1))
      console.log(
        JSON.stringify([
          t,
          m.x,
          m.y,
          m.z,
          m.b,
          m.energy,
          m.lift,
          Math.round(relative),
          m.mass,
          "course",
        ]),
      );
  },
  moved(m, dy) {
    if (m.id === id) relative += dy;
  },
  meal(m, t) {
    if (m.id === id)
      console.log(
        JSON.stringify([
          t,
          m.x,
          m.y,
          m.z,
          m.b,
          m.energy,
          m.lift,
          Math.round(relative),
          m.mass,
          m.lastFood?.source,
        ]),
      );
  },
});
while (g.t < end) {
  g.step();
  g.check();
}
