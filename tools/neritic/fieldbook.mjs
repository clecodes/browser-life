// Refresh the offline field book's embedded data. No fetch on file://.
// A round appears once its guide, notebook, film, plate and panel are present.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { worlds } from "../../apps/lab/src/neritic/catalogue.ts";
import { episodes } from "../../apps/lab/src/neritic/episodes.ts";
import { variants } from "../../apps/lab/src/neritic/variants.ts";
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
function panel(id, round, records = read(id).flat()) {
  const seen = new Set();
  return records.map(({ seed, arm, days, round: source, census }) => {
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
    if (round >= 31) {
      const arms = ["live", "off", "clone", "redraw"];
      const seeds = new Set(rows.map((row) => row.seed));
      const days = rows[0].census.length;
      // panel() checks uniqueness. Every comparison needs a complete
      // reference series with the same duration on the same seed.
      if (
        seeds.size !== 4 ||
        !seeds.has(episode.seed) ||
        rows.length !== seeds.size * arms.length ||
        rows.some((r) => !arms.includes(r.arm) || r.census.length !== days) ||
        arms.some((arm) => !variants[round]?.[arm]?.trim())
      )
        throw Error("Incomplete paired panel or condition labels in " + id);
    }
    panels[id] = rows;
  }
  const closeups = [];
  const add = (file, name, body, tick, caption) => {
    if (has("plates/" + file + ".mp4") && has("plates/" + file + ".jpg"))
      closeups.push({ file, name, body, tick, caption });
  };
  if (episode.follow)
    add(
      "lens" + id,
      round === 24 ? "First split · 68" : "Field lens · " + episode.follow,
      episode.follow,
      episode.tick,
      episode.caption,
    );
  if (round === 24)
    add(
      "edge24",
      "Second split · 89",
      89,
      1968,
      "After losing and rebuilding an end plate, 89 separates. Three matching turns travel together in 102.",
    );
  if (round === 30)
    add(
      "edge30",
      "Second split · 90",
      90,
      18784,
      "At night the three-plate hook separates again. The new piece, 91, assembles a fourth plate two ticks later. The family disappears by day 26.",
    );
  if (round === 40)
    add(
      "curl40",
      "Second split · 425",
      425,
      38430,
      "Follow 425 as it sheds a five-plate hook. Some of its plates came directly from 414. The new chain loses a plate 63 ticks later.",
    );
  studies.push({
    closeups,
    id,
    round,
    title: world.name,
    question: world.question,
    result: world.result,
    control: world.control,
    variants: variants[round],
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
  const watchId = { 20: "second-watch", 30: "third-watch", 40: "fourth-watch" }[
    round
  ];
  if (watchId && available(watchId, round)) {
    const records = read(watchId).flat();
    if (!records.length) continue;
    if (records.length !== 1 || records[0].arm !== "live")
      throw Error("Expected one live run in " + watchId);
    const rows = panel(watchId, round, records);
    panels[watchId] = rows;
    const { seed, census } = rows[0],
      [n, f, b, d, g] = census.at(-1);
    const watch = records[0];
    if (round === 40 && (seed !== 1 || !Number.isInteger(watch.filmTick)))
      throw Error("Expected seed 1 and a filmTick in " + watchId);
    // A watch's end tick belongs to the simulation. The selected clip may
    // centre on an earlier event, including the original Lacewing record.
    const tick =
      watch.filmTick ??
      (round === 20 ? watch.quarters?.at(-1)?.last?.[0] : undefined) ??
      watch.tick;
    if (!Number.isInteger(tick) || tick < 0 || tick > watch.tick)
      throw Error("Invalid recording tick in " + watchId);
    studies.push({
      id: watchId,
      round,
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
        round === 20 && tick === 160376
          ? "On the last day at tick 160376, 4,211 releases a chain of four as 4,243. The daily chart continues through the end of the day. This single run has no paired control."
          : "An observation from " +
            world.name +
            " at tick " +
            tick +
            ". The chart covers the full run. This single run has no paired control.",
      seed,
      tick,
      variants: variants[round],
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
  ["SYNTHESIS-III.md", "III · Findings and next experiments"],
  ["README-III.md", "III · Journal and sources"],
  ["REPLAY-III.md", "III · Replay guide"],
  ["Descent.html", "IV · Trace a fragment through its family"],
  ["SYNTHESIS-IV.md", "IV · Findings and next experiments"],
  ["README-IV.md", "IV · Journal and sources"],
  ["REPLAY-IV.md", "IV · Replay guide"],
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
