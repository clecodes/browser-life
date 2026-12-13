// Refresh the offline field book's embedded data. No fetch on file://.
// A round appears once its guide, notebook, film, plate and panel are present.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { worlds } from "../../apps/lab/src/neritic/catalogue.ts";
import { episodes } from "../../apps/lab/src/neritic/episodes.ts";
const root = new URL("../../docs/neritic/", import.meta.url);
const has = (name) => existsSync(new URL(name, root));
const read = (name) =>
  readFileSync(new URL("data/" + name + ".jsonl", root), "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
const available = (id, round) =>
  has("data/" + id + ".jsonl") &&
  has("plates/" + id + ".mp4") &&
  has("plates/" + id + ".jpg") &&
  has("rounds/" + String(round).padStart(2, "0") + ".md");

const studies = [],
  panels = {};
function panel(id, round) {
  const seen = new Set();
  return read(id)
    .flat()
    .map(({ seed, arm, days, round: source, census }) => {
      const key = seed + "/" + arm;
      if (
        source !== round ||
        seen.has(key) ||
        !Number.isInteger(seed) ||
        !arm ||
        !census?.length ||
        census.length !== days ||
        census.some((row, i) => row[0] !== i + 1 || row.length < 8)
      )
        throw Error("Invalid daily census " + id + " " + key);
      seen.add(key);
      // Match the first programme's chart columns. No cumulative trait-set
      // measure in these studies. Height is a fraction, including 0 when valid.
      return {
        seed,
        arm,
        census: census.map(([_, n, f, b, d, g, forms, bed]) => [
          n,
          f,
          b,
          d,
          g,
          null,
          forms,
          bed,
        ]),
      };
    });
}
for (const [i, world] of worlds.entries()) {
  const round = i + 1,
    id = String(round).padStart(2, "0"),
    episode = episodes[round];
  if (!episode || !available(id, round)) continue;
  if (round > 10) {
    const rows = panel(id, round);
    if (!rows.length) continue;
    panels[id] = rows;
  }
  studies.push({
    id,
    round,
    title: world.name,
    question: world.question,
    result: world.result,
    control: world.control,
    ...episode,
  });
  if (round === 10 && available("overnight", 10))
    studies.push({
      id: "overnight",
      round: 10,
      title: "After 364 days",
      question: "What was still changing after eight hours of simulated time?",
      result:
        "Births continued. The number of new trait combinations whose first carrier budded within four days fell from 340 to 55 per quarter. One founding family remained.",
      caption:
        "The last moments of the long run. Most swimmers are near the roots. This recording comes from an accelerated replay.",
      seed: 1,
      tick: 349405,
      extended: true,
    });
  if (round === 20 && available("second-watch", 20)) {
    const rows = panel("second-watch", 20);
    if (!rows.length) continue;
    panels["second-watch"] = rows;
    const { seed, census } = rows[0],
      [n, f, b, d, g] = census.at(-1);
    const watch = read("second-watch").flat()[0];
    const tick = watch.quarters.at(-1).last[0] ?? watch.tick;
    studies.push({
      id: "second-watch",
      round: 20,
      title: "After " + census.length + " days",
      question: "What persisted in the longest run of " + world.name + "?",
      result:
        "Across " +
        census.length +
        " days the tank recorded " +
        b +
        " births and " +
        d +
        " deaths. At the final census, " +
        n +
        " swimmers remained from " +
        f +
        " founding " +
        (f === 1 ? "family" : "families") +
        ". The highest generation reached was " +
        g +
        ".",
      caption:
        "On the last day at tick " +
        tick +
        ", 4,211 releases a chain of four as 4,243. The daily chart continues through the end of the day. This single run has no paired control.",
      seed,
      tick,
      extended: true,
    });
  }
}
const all = [...read("overnight"), ...read("10")];
const byBand = read("habitat");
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
const notes = [
  ["SYNTHESIS.md", "I · Findings and next experiments"],
  ["README.md", "I · Replay guide"],
  ["SYNTHESIS-II.md", "II · Findings and next experiments"],
  ["README-II.md", "II · Replay guide"],
].filter(([path]) => has(path));
const file = new URL("Fieldbook.html", root);
const html = readFileSync(file, "utf8");
const start = '<script id="data" type="application/json">';
const i = html.indexOf(start),
  end = html.indexOf("</script>", i);
if (i < 0 || end < 0) throw Error("Missing data element");
writeFileSync(
  file,
  html.slice(0, i + start.length) +
    JSON.stringify({ studies, tanks, panels, notes }).replaceAll(
      "<",
      "\\u003c",
    ) +
    html.slice(end),
);
