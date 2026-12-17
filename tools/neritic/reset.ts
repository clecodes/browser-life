// node tools/neritic/reset.ts 1001 [path to 10.jsonl]
import { readFileSync } from "node:fs";
import { tank, genes, type Genes } from "../../apps/lab/src/neritic/model.ts";
import { DAY } from "../../apps/lab/src/tidepool/water.ts";
const seed = Number(process.argv[2]);
const pool: Genes[] = readFileSync(
  process.argv[3] ?? "docs/neritic/data/10.jsonl",
  "utf8",
)
  .trim()
  .split("\n")
  .map((x) => JSON.parse(x))
  .find((r) => r.seed === seed && r.arm === "live").sampled;
if (pool.length !== 18) throw Error("Missing sample");
const original = genes(tank(10, seed).movers[0]);
const comparisons = [];
const sensory = process.argv[4] === "sensory";
const arms = sensory
  ? (["instant", "scramble", "reverse"] as const)
  : (Object.keys(original) as (keyof Genes)[]);
for (const trait of arms) {
  const pairs = [];
  for (const side of [0, 1]) {
    const founders = Array.from({ length: 36 }, (_, i) => {
      const g = genes(pool[i >> 1]);
      if (i % 2 !== side && !sensory) {
        const k = trait as keyof Genes;
        g[k] = original[k];
      }
      return g;
    });
    const g = tank(10, seed + (sensory ? 3000 : 2000), "clone", {
      founders,
      garden:
        trait === "instant" || trait === "scramble" || trait === "reverse"
          ? { referenceSide: side, other: trait }
          : undefined,
    });
    for (let i = 0; i < 7 * DAY; i++) {
      g.step();
      g.check();
    }
    const totals = [0, 0];
    for (const m of g.movers) totals[+((m.family - 1) % 2 !== side)] += m.mass;
    pairs.push({
      intact: totals[0],
      reset: totals[1],
      share: totals[0] / Math.max(1, totals[0] + totals[1]),
    });
  }
  comparisons.push({
    trait,
    pairs,
    share: (pairs[0].share + pairs[1].share) / 2,
  });
}
console.log(JSON.stringify({ seed, comparisons }));
