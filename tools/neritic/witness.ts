// Trace an exact *first appearance* through two more parent-child cuts.
// Track the physical suffix separately from a reconstructed match.
import { tank, instruction } from "../../apps/lab/src/neritic/model.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
const seed = Number(process.argv[2]);
const seen = new Set<string>();
const found = new Map<string, number[][]>();
const origins = new Map<number, { pattern: string; history: number[][] }>();
const births = [0, 0, 0, 0],
  vacant: number[] = [];
const g = tank(20, seed, "live", {
  cut(m, n, i, t, c) {
    if (!m.parent || !c) return;
    const pattern = Array.from(
      { length: n },
      (_, j) => instruction(m, j) + 2,
    ).join("");
    const event = [t, m.id, c.id, i, m.gen];
    if (!seen.has(pattern)) {
      seen.add(pattern);
      births[Math.floor((t - 1) / (14 * DAY))]++;
      origins.set(c.id, { pattern, history: [event] });
    } else {
      const prior = origins.get(m.id);
      if (prior?.pattern === pattern) {
        const history = [...prior.history, event];
        if (history.length === 3) {
          if (!found.has(pattern)) found.set(pattern, history);
        } else origins.set(c.id, { pattern, history });
      }
    }
  },
});
for (let day = 1; day <= 56; day++) {
  const start = g.births;
  while (g.t < day * DAY) {
    g.step();
    g.check();
  }
  if (g.births === start) vacant.push(day);
}
console.log(
  JSON.stringify({
    seed,
    births,
    vacant,
    count: g.movers.length,
    total: g.births,
    found: [...found],
  }),
);
