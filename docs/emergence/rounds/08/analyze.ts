// Round 8 tables, from the panel's lines.
//   deno run --no-lock --allow-read docs/emergence/rounds/08/analyze.ts docs/emergence/rounds/08/panel.jsonl > docs/emergence/rounds/08/tables.md
// Counts and names are the plan's (PLAN.md). No name is given unless the
// panel is whole: every arm on every seed, one source, and the same tank on
// the fork day in every arm of a seed.
import { ARMS, JOBS, SEEDS, mid } from "./run.ts";

type Row = {
  arm: string;
  seed: number;
  source: string;
  rehearsal: boolean;
  from: number;
  to: number;
  window: number;
  forkHash: string;
  marked: number[];
  cross: { mouth11: number; classes: number[] }[];
  yard: number;
  empty: number;
  held: Record<string, { mouths: number[][]; adults: number[][] }>;
  n: number[][];
  inherit: number[][];
  ways: number[][][];
  born: number[][];
  kept: number[][][];
  own: number[][];
  flesh: number[][];
  mouth: number[][];
  adult: number[][];
  prey: number[][];
  oil: number[];
  loose: number[];
};
// A job that failed leaves a record of its own, which is not a tank.
const records: (Row & { job?: string })[] = Deno.readTextFileSync(Deno.args[0])
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l));
const failed = records.filter((r) => r.job === "failed" || !r.arm || !r.n);
const rows: Row[] = records.filter((r) => !failed.includes(r));
if (!rows.length) throw Error("No tank in " + Deno.args[0]);
const seeds = [...new Set(rows.map((r) => r.seed))].sort((a, b) => a - b);
const at = (arm: string, seed: number) => rows.find((r) => r.arm === arm && r.seed === seed);
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + "%" : "–");
const show = (v: number) => (v < 0 ? "–" : String(v));
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

// Is the panel whole?
const faults: string[] = [];
if (failed.length) faults.push(failed.length + " failed job" + (failed.length > 1 ? "s" : ""));
if (rows.length !== new Set(rows.map((r) => r.arm + " " + r.seed)).size) faults.push("a job appears twice");
for (const arm of JOBS) for (const seed of seeds) if (!at(arm, seed)) faults.push("no line for " + arm + " " + seed);
if (new Set(rows.map((r) => r.source)).size > 1) faults.push("more than one source");
if (rows.some((r) => r.source === "unknown")) faults.push("a line with no source");
for (const seed of seeds) if (new Set(rows.filter((r) => r.seed === seed).map((r) => r.forkHash)).size > 1) faults.push("seed " + seed + " is not one tank on the fork day");
const rehearsal = rows.some((r) => r.rehearsal);
if (rows.some((r) => r.rehearsal) !== rows.every((r) => r.rehearsal)) faults.push("rehearsal and panel lines together");
if (!rehearsal && (seeds.length !== SEEDS.length || seeds.some((s, i) => s !== SEEDS[i]))) faults.push("not the panel's seeds (" + SEEDS.join(", ") + ")");
if (rows.some((r) => !JOBS.includes(r.arm))) faults.push("an arm the plan does not have");
const whole = faults.length === 0;

// A tank's last window, as days from the end.
const W = rows[0].window;
const last = <T>(v: T[]) => v.slice(-W);
// A seed with no body wide by inheritance on the fork day has no eaters' line and is left out of every count.
const usable = seeds.filter((s) => (at("live", s)?.marked[0] ?? 0) > 0);
const left = seeds.filter((s) => !usable.includes(s));

// Count A and what goes beside it.
const fewestWide = (r: Row) => Math.min(...last(r.ways).map((d) => d[0][2] + d[1][2]));
const fewestEither = (r: Row) => Math.min(...last(r.ways).map((d) => d[0][1] + d[1][1] + d[0][2] + d[1][2]));
const A = (r: Row) => fewestWide(r) >= 10;
// Count B: of all oil kept in the window, leaving out what parents kept from
// their own newborns, the share from other bodies; and the part of that kept by eaters wide by inheritance.
const B = (r: Row) => {
  const all = sum(last(r.kept).map((d) => sum(d[0]) + sum(d[1]))) - sum(last(r.own).map(sum));
  const flesh = last(r.flesh);
  const wide = sum(flesh.map((d) => d[0])),
    other = sum(flesh.map((d) => d[1]));
  // An empty tank has a B of zero, whatever was kept before it emptied.
  if (r.empty || !all) return { share: 0, text: "0%", byWide: "–" };
  return { share: (wide + other) / all, text: pct(wide + other, all), byWide: pct(wide, wide + other) };
};
// Count C, on the last day and over the window.
const C = (r: Row) => {
  const n = r.n[r.n.length - 1],
    inh = r.inherit[r.inherit.length - 1];
  const k = [0, 1].map((l) => {
    const by = [0, 1, 2, 3].map((f) => sum(last(r.kept).map((d) => d[l][f])));
    const own = sum(last(r.own).map((d) => d[l]));
    return { all: sum(by) - own, light: by[2] };
  });
  return { n, share: n[0] + n[1] ? n[0] / (n[0] + n[1]) : 0, wide: n[0] ? inh[0] / n[0] : 0, kept: k[0].all, light: k[0].all ? k[0].light / k[0].all : 0, restWide: inh[1] };
};
// Count D: the median over the window.
const D = (r: Row) => [0, 1, 2].map((i) => mid(last(r.prey).map((d) => d[i])));

const out: string[] = [];
const say = (...l: string[]) => out.push(...l);
say(
  "# Round 8 · Stay: tables",
  "",
  "Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): " + rows.length + " tanks, source " + [...new Set(rows.map((r) => r.source))].join(", ") + (rehearsal ? " (**a rehearsal on development seeds, not the panel**)" : "") + ". Each tank is a copy of its seed's Bask tank from day " + rows[0].from + ", run to day " + rows[0].to + ". The window is the last " + W + " days. A grown body is one that has divided; classes are of grown bodies with 8 units kept, as in round 7.",
  "",
);
if (!whole) say("**Not a whole panel, so nothing is named:** " + faults.join("; ") + ".", "");
if (left.length) say("Left out of every count, for having no body wide by inheritance on the fork day: seed " + left.join(", ") + ".", "");

say("## The fork day", "", "| Seed | Bodies marked: eaters' line, the rest | Of each line, with an inherited mouth of 11 or 12 | Eaters' line by diet: none, light-catcher, middle eater, wide eater | The rest by diet | Yardstick mouth |", "|---|---|---|---|---|---|");
for (const s of seeds) {
  const r = at("live", s) ?? rows.find((x) => x.seed === s)!;
  say("| " + s + " | " + r.marked.join(", ") + " | " + r.cross.map((c) => c.mouth11).join(", ") + " | " + r.cross[0].classes.join(", ") + " | " + r.cross[1].classes.join(", ") + " | " + show(r.yard) + " |");
}

say("", "## Counts A and B, tank by tank", "", "Each cell: the fewest wide eaters on any day of the window · the fewest middle and wide eaters together · the share of oil kept that came from other bodies (count B) · the part of that oil kept by eaters wide by inheritance. **Bold** where A holds (ten wide eaters every day).", "", "| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |", "|---|" + JOBS.map(() => "---|").join(""));
for (const s of usable) {
  say(
    "| " +
      s +
      " | " +
      JOBS.map((a) => {
        const r = at(a, s);
        if (!r) return "missing";
        const cell = fewestWide(r) + " · " + fewestEither(r) + " · " + B(r).text + " · " + B(r).byWide;
        return A(r) ? "**" + cell + "**" : cell;
      }).join(" | ") +
      " |",
  );
}

// Standing seeds, and keeps and loses.
const holds = (arm: string, s: number) => {
  const r = at(arm, s);
  return !!r && A(r);
};
const standing = usable.filter((s) => holds("stop", s));
const k = standing.length;
const among = (arm: string) => standing.filter((s) => holds(arm, s)).length;
const verdict = (arm: string) => (!whole ? "not called: the panel is not whole" : k < 5 ? "not called" : among(arm) >= k - 1 ? "keeps" : among(arm) <= Math.floor(k / 3) ? "loses" : "neither");
say("", "## Keeps and loses", "", "Standing seeds, where A holds in `stop`: " + (k ? standing.join(", ") : "none") + " (" + k + " of " + usable.length + "). An arm keeps eaters with A in at least " + Math.max(0, k - 1) + " of them and loses them with A in at most " + Math.floor(k / 3) + ".", "", "| Arm | Stops | A in all seeds | A among the standing seeds | B at 5% or more | Called |", "|---|---|---|---|---|---|");
const stops = (a: string) => {
  const x = ARMS[a];
  if (!x.mutate) return "every number, in everyone";
  if (!x.fixed.length) return "nothing";
  return x.fixed.map((f) => (f === "adult" ? "adult size" : f)).join(" and ") + (x.within === 1 ? ", in the eaters' line" : x.within === 2 ? ", in the rest" : ", in everyone");
};
for (const a of JOBS) {
  const mine = usable.map((s) => at(a, s)).filter((r): r is Row => !!r);
  say("| `" + a + "` | " + stops(a) + " | " + mine.filter(A).length + " of " + mine.length + " | " + among(a) + " of " + k + " | " + mine.filter((r) => B(r).share >= 0.05).length + " of " + mine.length + " | " + verdict(a) + " |");
}

say("", "## Count C: what became of the eaters' line", "", "Each cell: bodies of the eaters' line and of the rest on the last day · the eaters' line as a share of all bodies · the share of that line still wide by inheritance · the share of the oil that line kept in the window that came from light (– if it kept none) · bodies of the rest that are wide by inheritance on the last day.", "", "| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |", "|---|" + JOBS.map(() => "---|").join(""));
for (const s of usable) {
  say(
    "| " +
      s +
      " | " +
      JOBS.map((a) => {
        const r = at(a, s);
        if (!r) return "missing";
        const c = C(r);
        return c.n.join(", ") + " · " + Math.round(100 * c.share) + "% · " + Math.round(100 * c.wide) + "% · " + (c.kept ? Math.round(100 * c.light) + "%" : "–") + " · " + c.restWide;
      }).join(" | ") +
      " |",
  );
}

say("", "## Mouths and adult sizes on the last day", "", "Each cell: median inherited mouth of the eaters' line and of the rest · median adult size of each.", "", "| Seed | Day 151 in `stop` | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |", "|---|---|" + JOBS.map(() => "---|").join(""));
for (const s of seeds) {
  const first = at("stop", s);
  const f = first ? first.mouth[0].map(show).join(", ") + " · " + first.adult[0].map(show).join(", ") : "missing";
  say(
    "| " +
      s +
      " | " +
      f +
      " | " +
      JOBS.map((a) => {
        const r = at(a, s);
        return r ? r.mouth[r.mouth.length - 1].map(show).join(", ") + " · " + r.adult[r.adult.length - 1].map(show).join(", ") : "missing";
      }).join(" | ") +
      " |",
  );
}

say("", "## Count D: living bodies against the yardstick mouth", "", "Bodies not wide by inheritance, as they are on the day: too narrow for the yardstick mouth, fitting it, too wide for it. The median over the window.", "", "| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |", "|---|" + JOBS.map(() => "---|").join(""));
for (const s of usable)
  say(
    "| " +
      s +
      " | " +
      JOBS.map((a) => {
        const r = at(a, s);
        return r ? D(r).map(show).join(", ") : "missing";
      }).join(" | ") +
      " |",
  );

// Names.
say("", "## What the plan calls it", "");
if (!whole) say("Nothing: the panel is not whole.");
else {
  const v = Object.fromEntries(JOBS.map((a) => [a, verdict(a)]));
  const yes = (b: boolean) => (b ? "**yes**" : "no");
  const repeats = k >= 5 && v.live === "loses";
  // Every name but the first needs the contrast to repeat.
  const name = (label: string, met: boolean, rests: string, needs = true) => say("| " + label + " | " + (needs && !repeats ? "not given" : yes(met)) + " | " + rests + " |");
  say("| Name | Met | What it rests on |", "|---|---|---|");
  name("The contrast repeats", repeats, k + " standing seeds; `live` " + v.live + " (A in " + among("live") + " of them)", false);
  const two = (a: string, b: string) => "`" + a + "` " + v[a] + ", `" + b + "` " + v[b];
  name("Size is what moves", v.size === "keeps" && v.mouth === "loses", two("size", "mouth"));
  name("Mouth is what moves", v.mouth === "keeps" && v.size === "loses", two("size", "mouth"));
  name("Either stop is enough", v.size === "keeps" && v.mouth === "keeps", two("size", "mouth"));
  name("Neither alone", v.size === "loses" && v.mouth === "loses", two("size", "mouth"));
  name("The two together", v.size === "loses" && v.mouth === "loses" && v.both === "keeps", "`both` " + v.both);
  name("Something else moves", v.size === "loses" && v.mouth === "loses" && v.both === "loses", "`both` " + v.both);
  name("The rest outgrow the eaters", v.size === "keeps" && v["size-rest"] === "keeps" && v["size-eaters"] === "loses", "`size` " + v.size + "; " + two("size-rest", "size-eaters"));
  name("The eaters' own growth costs them", v.size === "keeps" && v["size-eaters"] === "keeps" && v["size-rest"] === "loses", "`size` " + v.size + "; " + two("size-rest", "size-eaters"));
  name("The eaters' line narrows its own mouths", v.mouth === "keeps" && v["mouth-eaters"] === "keeps" && v["mouth-rest"] === "loses", "`mouth` " + v.mouth + "; " + two("mouth-eaters", "mouth-rest"));
  name("The rest's mouths cost the eaters", v.mouth === "keeps" && v["mouth-rest"] === "keeps" && v["mouth-eaters"] === "loses", "`mouth` " + v.mouth + "; " + two("mouth-eaters", "mouth-rest"));
  const lives = usable.map((s) => C(at("live", s)!));
  const turned = lives.filter((c) => c.share >= 0.1 && c.wide < 0.1 && c.light >= 0.8).length,
    died = lives.filter((c) => c.n[0] === 0).length;
  name("The eaters' line turns to light", turned >= 6, "in `live`: " + turned + " of " + lives.length + " tanks");
  name("The eaters' line dies out", died >= 6, "in `live`: " + died + " of " + lives.length + " tanks");
  const tenth = lives.filter((c) => c.share >= 0.1).length;
  const n = (a: string) => usable.filter((s) => holds(a, s)).length;
  say(
    "",
    "## The forecasts",
    "",
    "| | Forecast | Panel |",
    "|---|---|---|",
    "| 1 | `stop` has A in at least 5 of 8 and `live` in at most 2 | " + n("stop") + " and " + n("live") + " |",
    "| 2 | `mouth` keeps eaters | " + v.mouth + " |",
    "| 3 | `mouth` has A in at least as many tanks as `size` | " + n("mouth") + " and " + n("size") + " |",
    "| 4 | `both` keeps eaters | " + v.both + " |",
    "| 5 | In `live` the eaters' line is a tenth or more of all bodies on the last day in at least 5 of 8 | " + tenth + " of " + lives.length + " |",
    "| 6 | `mouth-eaters` has A in more tanks than `mouth-rest` | " + n("mouth-eaters") + " and " + n("mouth-rest") + " |",
    "| 7 | `size-rest` has A in no more tanks than `size-eaters` | " + n("size-rest") + " and " + n("size-eaters") + " |",
  );
}
console.log(out.join("\n"));
