// node tools/neritic/material.ts SEED
import { tank, genes, turn } from "../../apps/lab/src/neritic/model.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
const seed = Number(process.argv[2]),
  environment = seed + 2200;
const original = tank(20, seed);
while (original.t < 56 * DAY) {
  original.step();
  original.check();
}
const pool = original.movers.filter(
  (m) => m.word!.some((x) => x > 2) && m.word!.some((x) => x <= 2),
);
const donors = pool.map((m) => ({
  id: m.id,
  family: m.family,
  genes: genes(m),
}));
const trials = [];
if (pool.length)
  for (const side of [0, 1]) {
    const founders = Array.from({ length: 36 }, (_, j) => {
      const g = genes(pool[(j >> 1) % pool.length]);
      if (j % 2 !== side)
        g.word = g.word!.map(
          (x, k, w) => turn(x) + (w[(k + 1) % w.length] > 2 ? 5 : 0),
        );
      return g;
    });
    const g = tank(20, environment, "clone", { founders });
    const days = [];
    for (let d = 1; d <= 12; d++) {
      while (g.t < d * DAY) {
        g.step();
        g.check();
      }
      days.push(
        [0, 1].map((i) => {
          const a = g.movers.filter(
            (m) => +((m.family - 1) % 2 !== side) === i,
          );
          return [
            a.reduce((x, m) => x + m.mass, 0),
            a.filter((m) => m.parent).length,
          ];
        }),
      );
    }
    trials.push({
      side,
      days,
      win:
        days.slice(-3).every((a) => a[0][0] > a[1][0]) &&
        days[11][0][1] > days[11][1][1],
    });
  }
console.log(
  JSON.stringify({
    seed,
    environment,
    donors,
    trials,
    pass: pool.length >= 4 && trials.every((t) => t.win),
  }),
);
