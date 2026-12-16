// Read after the panel, not in the plan: two tables from the panel's lines.
//   node docs/emergence/rounds/08/after.mjs docs/emergence/rounds/08/panel.jsonl > docs/emergence/rounds/08/after.md
import { readFileSync } from "node:fs";
const rows = readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => JSON.parse(l));
const arms = [...new Set(rows.map((r) => r.arm))];
const seeds = [...new Set(rows.map((r) => r.seed))].sort((a, b) => a - b);
const at = (a, s) => rows.find((r) => r.arm === a && r.seed === s);
const out = ["# Round 8 · Stay: read after the panel", "", "Neither table is one of the plan's counts. Both were made after the panel had been seen, by [after.mjs](after.mjs).", ""];
out.push("## The last day with ten wide eaters", "", "From day 151 to day 550. 550 means they were there on the last day; a tank can still fail count A by dipping under ten on one day of the window.", "", "| Seed | " + arms.map((a) => "`" + a + "`").join(" | ") + " |", "|---|" + arms.map(() => "---|").join(""));
for (const s of seeds)
  out.push("| " + s + " | " + arms.map((a) => {
    const r = at(a, s);
    let last = 0;
    r.ways.forEach((d, i) => { if (d[0][2] + d[1][2] >= 10) last = r.from + i + 1; });
    return last || "never";
  }).join(" | ") + " |");
out.push("", "## The two lines in `live`", "", "Bodies of the eaters' line and of the rest, and in brackets those of the eaters' line still wide by inheritance.", "", "| Seed | Day 250 | Day 350 | Day 450 | Day 550 | A line's last body died on day |", "|---|---|---|---|---|---|");
for (const s of seeds) {
  const r = at("live", s);
  const cell = (day) => { const i = day - r.from - 1; return r.n[i].join(", ") + " (" + r.inherit[i][0] + ")"; };
  const gone = [0, 1].map((l) => { const i = r.n.findIndex((d) => d[l] === 0); return i < 0 ? null : r.from + i + 1; });
  out.push("| " + s + " | " + [250, 350, 450, 550].map(cell).join(" | ") + " | " + (gone[0] ? "eaters' line, " + gone[0] : gone[1] ? "the rest, " + gone[1] : "neither") + " |");
}
console.log(out.join("\n"));
