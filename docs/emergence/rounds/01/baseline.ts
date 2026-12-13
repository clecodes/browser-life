// How separated are the authored niches in Shallows?
// deno run --no-lock docs/emergence/rounds/01/baseline.ts
import { shallows } from "../../../../apps/lab/src/shallows/model.ts";
import { H } from "../../../../apps/lab/src/tidepool/water.ts";
import { BANDS, grouped, partition, record, type Use } from "../../tools/niche.ts";

const sources = ["bloom", "waste", "leaf", "scale", "feed"];
const kinds = ["shoal", "grazer", "shrimp", "jelly", "hunter"];
const rows = [];
for (const seed of [1, 2, 3, 4]) {
  const g = shallows(seed);
  const use: Use = new Map();
  const depth = new Map<number, number>();
  const ticks = 40320;
  for (let t = 0; t < ticks; t++) {
    g.step();
    for (const m of g.movers) {
      depth.set(m.id, (depth.get(m.id) ?? 0) + m.y / H / ticks);
      if (m.lastMeal !== g.t || !m.lastFood) continue;
      const band = Math.min(BANDS - 1, Math.floor((m.lastFood.y / H) * BANDS));
      record(
        use,
        m.id,
        sources.indexOf(m.lastFood.source) * BANDS + band,
        sources.length * BANDS,
        m.lastFood.amount,
      );
    }
  }
  const kindOf = new Map(g.movers.map((m) => [m.id, kinds.indexOf(m.kind)]));
  const byKind = Object.fromEntries(
    kinds.map((k) => {
      const list = g.movers.filter((m) => m.kind === k);
      const mean = list.reduce((s, m) => s + depth.get(m.id)!, 0) / list.length;
      return [k, Number(mean.toFixed(3))];
    }),
  );
  const one = partition(use),
    kind = grouped(use, (id) => kindOf.get(id)!);
  rows.push({
    seed,
    eaters: one.n,
    width: +one.width.toFixed(3),
    between: +one.between.toFixed(3),
    guilds: +one.guilds.toFixed(2),
    guildsByKind: +kind.guilds.toFixed(2),
    meanHeightByKind: byKind,
  });
}
for (const r of rows) console.log(JSON.stringify(r));
