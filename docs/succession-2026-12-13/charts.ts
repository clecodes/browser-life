import { report } from "./report.ts";
function read(name: string) {
  return report(
    Deno.readTextFileSync(new URL(name + ".jsonl", import.meta.url))
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l)),
  );
}
const main = read("main"),
  context = read("context"),
  shared = read("shared");
const counts = main.totals.inherit.sums;
const bands = (r: typeof main) =>
  r.selection.map((b) => [
    +(b.inherit[0] * 100).toFixed(1),
    +(b.blocked[0] * 100).toFixed(1),
  ]);
const data = {
  building: [
    counts.repairs,
    counts.rediscovered,
    counts.survived,
    counts.repeats,
    counts.extensions,
    counts.extended,
  ],
  yield: [
    "inherit",
    "blocked",
    "transient",
    "revert",
    "freeze",
    "shuffle",
    "redraw",
    "fixed",
  ].map((k) => main.totals[k].sums.rims),
  genes: [...bands(main), ...bands(shared)],
  conditions: ["inherit", "fast", "calm", "full", "unsplit"].map((k) => [
    context.totals[k].sums.rims,
    context.totals[k === "inherit" ? "blocked" : k + "Off"].sums.rims,
  ]),
};
console.log(JSON.stringify(data, null, 2));
