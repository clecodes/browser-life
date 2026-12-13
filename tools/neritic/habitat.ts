// Descriptive follow-up to the overnight view, reusing the original runs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tank, type Mode } from "../../apps/lab/src/neritic/model.ts";
import { DAY, H } from "../../apps/lab/src/tidepool/water.ts";
const seed = Number(process.argv[2]);
const archive = seed === 1 ? "overnight" : "10";
const rows = readFileSync(`docs/neritic/data/${archive}.jsonl`, "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));
const band = (y: number) => Math.floor((4 * y) / H);
function study(arm: Mode) {
  const ref = rows.find((x) => x.seed === seed && x.arm === arm);
  const quarter = Array.from({ length: 4 }, () => ({
    occupancy: [0, 0, 0, 0],
    meals: [0, 0, 0, 0],
    births: [0, 0, 0, 0],
  }));
  const census = (t: number) =>
    quarter[Math.floor((4 * (t - 1)) / (ref.days * DAY))];
  const g = tank(10, seed, arm, {
    meal(m, t) {
      census(t).meals[band(m.y)]++;
    },
    birth(_, m) {
      census(m.born).births[band(m.y)]++;
    },
  });
  for (let t = 1; t <= ref.days * DAY; t++) {
    g.step();
    g.check();
    if (t % 40 === 0)
      for (const m of g.movers) census(t).occupancy[band(m.y)]++;
    if (t % DAY === 0)
      assert.deepEqual(
        [g.movers.length, g.births, g.deaths],
        [
          ref.census[t / DAY - 1][1],
          ref.census[t / DAY - 1][3],
          ref.census[t / DAY - 1][4],
        ],
      );
  }
  for (const [i, q] of quarter.entries()) {
    assert.equal(
      q.meals.reduce((a, b) => a + b),
      ref.quarter[i].food,
    );
    assert.equal(
      q.births.reduce((a, b) => a + b),
      ref.quarter[i].births,
    );
  }
  console.log(JSON.stringify({ seed, arm, quarter }));
}
study("live");
if (seed !== 1) {
  study("off");
  study("clone");
}
