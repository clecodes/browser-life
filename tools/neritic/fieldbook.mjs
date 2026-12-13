// Refresh the offline field book's embedded data. No fetch on file://.
import { readFileSync, writeFileSync } from "node:fs";
import { worlds } from "../../apps/lab/src/neritic/catalogue.ts";
import { episodes } from "../../apps/lab/src/neritic/episodes.ts";
const root = new URL("../../docs/neritic/", import.meta.url);
const read = (name) =>
  readFileSync(new URL("data/" + name + ".jsonl", root), "utf8")
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));
const all = [...read("overnight"), ...read("10")];
const byBand = read("habitat");
const studies = worlds.map((world, i) => ({
  id: String(i + 1).padStart(2, "0"),
  title: world.name,
  question: world.question,
  result: world.result,
  ...episodes[i + 1],
}));
studies.push({
  id: "overnight",
  title: "After 364 days",
  question: "What was still changing after eight hours of simulated time?",
  result:
    "Births continued. The first carriers of previously unseen trait combinations that budded within four days fell from 340 to 55 per quarter. One founding family remained.",
  caption:
    "The last moments of the long run. Most swimmers are near the roots. This recording comes from an accelerated replay.",
  seed: 1,
  tick: 349405,
});
const tanks = all.map(({ seed, arm, quarter, census }) => ({
  seed,
  arm,
  census: census.map(
    ([_, count, families, births, deaths, gen, seen, forms]) => [
      count,
      families,
      births,
      deaths,
      gen,
      seen,
      forms,
    ],
  ),
  quarters: quarter.map((q) => q.productive),
  bands: byBand
    .find((r) => r.seed === seed && r.arm === arm)
    ?.quarter.map((q) => q.occupancy),
}));
const file = new URL("Fieldbook.html", root);
const html = readFileSync(file, "utf8");
const start = '<script id="data" type="application/json">';
const i = html.indexOf(start),
  end = html.indexOf("</script>", i);
if (i < 0 || end < 0) throw Error("Missing data element");
writeFileSync(
  file,
  html.slice(0, i + start.length) +
    JSON.stringify({ studies, tanks }).replaceAll("<", "\\u003c") +
    html.slice(end),
);
