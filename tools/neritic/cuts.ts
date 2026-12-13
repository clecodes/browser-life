// Are all cut locations actually the first bond?
import { tank } from "../../apps/lab/src/neritic/model.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
import type { CutLog } from "../../apps/lab/src/neritic/strain.ts";
for (const seed of [1501, 1502, 1503, 1504]) {
  const recordCuts: CutLog = new Map();
  const g = tank(15, seed, "live", { recordCuts });
  let whole = 0;
  for (let j = 0; j < 16 * DAY; j++) {
    g.step();
    g.check();
  }
  const indices = [0, 0, 0, 0, 0];
  const lengths = [0, 0, 0, 0, 0, 0, 0];
  for (const entries of recordCuts.values())
    for (const [, n, i] of entries) {
      indices[i]++;
      lengths[n]++;
      whole += +(i === 0);
    }
  console.log(
    JSON.stringify({ seed, indices, lengths, whole, total: g.stats.breaks }),
  );
}
