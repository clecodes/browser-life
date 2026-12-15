// Read after the mirror arm's panel, from its file. Nothing here was fixed
// before the panel and nothing here is a count the plan names.
//   deno run --no-lock --allow-read docs/emergence/next/01/checks/after.ts > docs/emergence/next/01/checks/after.md
type Line = { arm: string; seed: number; copy: boolean; from: number; n: number[]; ways: number[][]; mouth: number[]; mouths: number[]; unlike: number[]; kills: number[]; ticks: number[] };
const lines: Line[] = Deno.readTextFileSync(new URL("../panel.jsonl", import.meta.url)).trim().split("\n").map((l) => JSON.parse(l));
const SEEDS = Array.from({ length: 8 }, (_, i) => 1101 + i);
const get = (arm: string, seed: number, copy: boolean) => lines.find((l) => l.arm === arm && l.seed === seed && l.copy === copy)!;
const mid = (v: number[]) => {
  if (!v.length) return NaN;
  const o = [...v].sort((a, b) => a - b);
  return o.length % 2 ? o[o.length >> 1] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2;
};
const show = (x: number) => (Number.isNaN(x) ? "–" : String(x));
const out: string[] = [];
const say = (s = "") => out.push(s);

say("# The mirror arm: read after the panel");
say();
say("Worked out by [after.ts](after.ts) from [the panel file](../panel.jsonl). None of this was fixed before the panel, and none of it is a count the plan names.");
say();

say("## The `mirror` tanks every 25 days");
say();
say("Hunters, then the tank's median mouth, at the end of days 25, 50, … 550.");
say();
say("| Seed | | |");
say("|---|---|---|");
const marks = Array.from({ length: 22 }, (_, i) => 25 * (i + 1));
for (const seed of SEEDS) {
  const l = get("mirror", seed, false);
  say("| " + seed + " | hunters | " + marks.map((d) => l.ways[d - 1][0]).join(", ") + " |");
  say("| " + seed + " | median mouth | " + marks.map((d) => l.mouth[d - 1]).join(", ") + " |");
}
say();

say("## Bodies after day 100");
say();
say("The fewest and the most bodies on any day from 101 to 550, in the living tank.");
say();
say("| Seed | `mirror` | `narrow` | `locked` |");
say("|---|---|---|---|");
for (const seed of SEEDS) say("| " + seed + " | " + ["mirror", "narrow", "locked"].map((a) => Math.min(...get(a, seed, false).n.slice(100)) + " to " + Math.max(...get(a, seed, false).n.slice(100))).join(" | ") + " |");
say();

say("## The `mirror` copies, and the day they were taken");
say();
say("A copy is taken at the end of day 300, and nothing mutates in it after that. Columns: the tank's hunters and median mouth on that day · the mouths left in the copy on day 550 · the fewest and the most hunters in the copy over days 451 to 550 · days of 301 to 550 with ten hunters or more, and with two or fewer · whether a day with two or fewer lies between two days with ten or more.");
say();
say("| Seed | Tank on day 300 | Mouths in the copy on day 550 | Hunters in the copy's window | Days with many, with few | Came, went and came again |");
say("|---|---|---|---|---|---|");
for (const seed of SEEDS) {
  const t = get("mirror", seed, false),
    c = get("mirror", seed, true);
  const h = c.ways.map((d) => d[0]);
  const first = h.findIndex((x) => x >= 10);
  const gone = first < 0 ? -1 : h.findIndex((x, i) => i > first && x <= 2);
  const back = gone >= 0 && h.some((x, i) => i > gone && x >= 10);
  const kinds = c.mouths.map((n, i) => (n ? n + " of " + (i + 1) : "")).filter(Boolean);
  say("| " + seed + " | " + t.ways[299][0] + " hunters, mouth " + t.mouth[299] + " | " + kinds.join(", ") + " | " + Math.min(...h.slice(-100)) + " to " + Math.max(...h.slice(-100)) + " | " + h.filter((x) => x >= 10).length + ", " + h.filter((x) => x <= 2).length + " | " + (back ? "yes" : "no") + " |");
}
say();

say("## Which moves first, the mouth or the hunters");
say();
say("In the `mirror` tanks, after day 100. An arrival is the first day of a spell of ten hunters or more that lasts at least ten days. A departure is the first day with two hunters or fewer after such a spell. For each, the tank's median mouth twenty days before, ten days before, on the day, and ten days after. Each cell is the middle value over the events of that tank, and the last row over all events.");
say();
say("| Seed | Arrivals | Mouth at −20, −10, 0, +10 | Departures | Mouth at −20, −10, 0, +10 |");
say("|---|---|---|---|---|");
const OFF = [-20, -10, 0, 10];
const all = { come: OFF.map(() => [] as number[]), go: OFF.map(() => [] as number[]) };
let comes = 0,
  goes = 0;
for (const seed of SEEDS) {
  const l = get("mirror", seed, false);
  const h = l.ways.map((d) => d[0]);
  const come: number[] = [],
    go: number[] = [];
  for (let i = 100; i < h.length; i++) {
    if (h[i] >= 10 && !(h[i - 1] >= 10)) {
      let end = i;
      while (end < h.length && h[end] >= 10) end++;
      if (end - i < 10) continue;
      come.push(i);
      const out = h.findIndex((x, k) => k >= end && x <= 2);
      if (out >= 0 && !go.includes(out)) go.push(out);
    }
  }
  const at = (events: number[], key: "come" | "go") =>
    OFF.map((o, k) => {
      const v = events.map((i) => l.mouth[i + o]).filter((x) => x !== undefined && x >= 0);
      all[key][k].push(...v);
      return show(mid(v));
    }).join(", ");
  comes += come.length;
  goes += go.length;
  say("| " + seed + " | " + come.length + " | " + at(come, "come") + " | " + go.length + " | " + at(go, "go") + " |");
}
say("| all | " + comes + " | " + all.come.map((v) => show(mid(v))).join(", ") + " | " + goes + " | " + all.go.map((v) => show(mid(v))).join(", ") + " |");
say();

say("## Children that differ from their parent");
say();
say("Births over the whole run at which the child differs from its parent in any inherited number, in the living tank. In `mirror` these are changes of the mouth and nothing else.");
say();
say("| Seed | `mirror` | `narrow` | `locked` |");
say("|---|---|---|---|");
for (const seed of SEEDS) say("| " + seed + " | " + ["mirror", "narrow", "locked"].map((a) => get(a, seed, false).unlike.reduce((x, y) => x + y, 0)).join(" | ") + " |");
console.log(out.join("\n"));
