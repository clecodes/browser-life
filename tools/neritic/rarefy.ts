// Exploratory response to review. node tools/neritic/rarefy.ts 701
import { tank, type Mode } from "../../apps/lab/src/neritic/model.ts";
import { key, DAY } from "../../apps/lab/src/tidepool/water.ts";
const seed = Number(process.argv[2]);
type Edge = [number, number];
function edges(mode: Mode) {
  const wins: Edge[][] = [[], []];
  const g = tank(7, seed, mode, {
    graze(m, q, t) {
      if (t > 12 * DAY) wins[+(t > 18 * DAY)].push([m.id, q.id]);
    },
  });
  while (g.t < 24 * DAY) {
    g.step();
    g.check();
  }
  return wins;
}
const arms = [edges("live"), edges("clone"), edges("redraw")];
const count = [0, 1].map((w) => Math.min(...arms.map((a) => a[w].length)));
const rows = arms.map((wins) => {
  let sum = 0,
    strict = 0;
  for (let j = 0; j < 64; j++) {
    const balance = new Map<number, number[]>();
    for (const [w, list] of wins.entries()) {
      const order = list
        .map((_, i) => [key(seed, j + w * 64, i), i])
        .sort((a, b) => a[0] - b[0]);
      for (const [, index] of order.slice(0, count[w])) {
        const [x, y] = list[index];
        for (const id of [x, y]) {
          const a = balance.get(id) ?? [0, 0];
          a[w] += id === x ? 1 : -1;
          balance.set(id, a);
        }
      }
    }
    for (const [x, y] of balance.values())
      if (x * y > 0) {
        sum++;
        if (Math.abs(x + y) >= 4) strict++;
      }
  }
  return {
    raw: wins.map((w) => w.length),
    stable: sum / 64,
    strict: strict / 64,
  };
});
console.log(JSON.stringify({ seed, count, rows }));
