// What round 7's panel already says about how Bask loses its eaters.
//   node docs/emergence/rounds/08/observe.mjs docs/emergence/rounds/07/panel.jsonl > docs/emergence/rounds/08/observe-table.md
// Reads the hundred-day censuses (`held`) and the daily classes (`ways`) of `half` and its copies.
import { readFileSync } from "node:fs";
const rows = readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => JSON.parse(l));
const out = [];
for (const arm of ["half", "half-frozen"]) {
  out.push("", "### `" + arm + "`", "", "Each cell: median adult size · bodies with an inherited mouth of 11 or 12 sixteenths · bodies with 9 or 10 · wide eaters (grown, by diet).", "");
  const days = arm === "half" ? [100, 200, 300, 400, 500, 600, 700, 800] : [200, 300, 400, 500, 550];
  out.push("| Seed | " + days.map((d) => "Day " + d).join(" | ") + " |", "|---|" + days.map(() => "---|").join(""));
  for (const r of rows.filter((r) => r.arm === arm)) {
    const cells = days.map((d) => {
      const h = r.held[d];
      const w = r.ways[d - r.from - 1];
      return h.adults[2] + " · " + (h.mouths[10] + h.mouths[11]) + " · " + (h.mouths[8] + h.mouths[9]) + " · " + w[2];
    });
    out.push("| " + r.seed + " | " + cells.join(" | ") + " |");
  }
}
console.log(out.join("\n"));
