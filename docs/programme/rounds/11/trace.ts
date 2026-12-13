// Selected history only. Suppress one fixed deposit's assistance for one tick.
// The dissipated amount and the ordinary draw remain identical on that tick.
import {
  missPayment,
  outcomes,
  relay,
} from "../../../../apps/lab/src/programme/rounds/11.ts";
import { EAST, FORK } from "../../../../apps/lab/src/programme/surface.ts";
import { key } from "../../../../apps/lab/src/wake/water.ts";

const seed = 31044, site = 1059;
const changes = [{ t: 0, i: site }, { t: 6631, i: site }, {
  t: 6653,
  i: EAST[site],
}, { t: 6668, i: site }];
for (const { t: mask, i } of changes) {
  const g = relay(seed, "intact");
  const births = [6631, 6653, 6668, 6845, 6851];
  const events = [], deposits = [];
  const pos = (u: number) => g.w.sea.grain.indexOf(u);
  let before = 0, after = 0;
  for (let t = 1; t <= g.end; t++) {
    const rail = t === mask ? g.rails.get(i) : undefined;
    if (rail) {
      const j = g.targets.find((x) => x.site === site)!;
      if (rail.source.id !== (i === site ? j.left : j.right).id) {
        throw Error("Wrong deposit");
      }
      ({ before, after } = missPayment(g, i));
    } else if (t === mask) throw Error("Missing deposit");
    else g.step();
    if (mask === 0 && t === FORK) {
      const j = g.targets.find((x) => x.site === site)!;
      for (const d of [j.left, j.right]) {
        deposits.push({ site: d.site, born: d.born, grains: d.grains });
      }
    }
    if (!mask && (births.includes(t) || t === 6722 || t === 6868)) {
      const joined = [...g.w.bonds.values()].filter((b) =>
        b.born === t && [74, 228, 123, 167].includes(b.u) &&
        pos(b.v) === EAST[pos(b.u)]
      ).map((b) => [b.u, b.v, pos(b.u), key(seed, t, 14 * 4096 + b.u) & 1023]);
      events.push({
        t,
        joined,
        span: [74, 228, 327].map(pos),
        child: [123, 167, 114].map(pos),
      });
    }
  }
  g.check();
  const job = g.targets.find((x) => x.site === site)!;
  console.log(
    JSON.stringify({
      seed,
      site,
      mask,
      i,
      before,
      after,
      deposits,
      events,
      spans: job.spans,
      totals: outcomes([job]),
    }),
  );
}
