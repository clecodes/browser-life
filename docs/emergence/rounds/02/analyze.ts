// Round 2 analysis: reads the panel output, applies the criteria written in
// PLAN.md and writes tables.md beside it.
//   deno run --no-lock -A docs/emergence/rounds/02/analyze.ts [panel.jsonl]
import { ARMS, SALTS, SEEDS, TESTED } from "./run.ts";
import { bootstrap, fix, mean, median, span } from "../../tools/stats.ts";

const here = new URL(".", import.meta.url).pathname;
const file = Deno.args[0] ?? here + "panel.jsonl";
// deno-lint-ignore no-explicit-any
type Row = any;
const rows: Row[] = Deno.readTextFileSync(file).trim().split("\n").map((l) => JSON.parse(l));

// A missing, failed or repeated job stops the analysis.
const failed = rows.filter((r) => r.job === "failed");
if (failed.length) throw Error(failed.length + " failed jobs: " + failed.map((r) => r.args).join(", "));
const tanks = new Map<string, Row>();
for (const r of rows.filter((r) => r.job === "panel")) {
  const k = r.arm + " " + r.seed;
  if (tanks.has(k)) throw Error("Repeated tank " + k);
  tanks.set(k, r);
}
for (const arm of ARMS) for (const seed of SEEDS) if (!tanks.has(arm + " " + seed)) throw Error("Missing tank " + arm + " " + seed);
if (tanks.size !== ARMS.length * SEEDS.length) throw Error("Unexpected tanks");
const forks = new Map<string, Row>();
for (const r of rows.filter((r) => r.job === "fork")) {
  const k = [r.arm, r.seed, r.focal, r.kind, r.salt].join(" ");
  if (forks.has(k)) throw Error("Repeated fork " + k);
  if (!tanks.get(r.arm + " " + r.seed)?.testable) throw Error("Fork of an untestable tank " + k);
  forks.set(k, r);
}
const tested = [...tanks.values()].filter((r) => r.testable);
for (const r of tested)
  for (const focal of ["light", "heavy"])
    for (const kind of ["rare", "sham"])
      for (const salt of SALTS) if (!forks.has([r.arm, r.seed, focal, kind, salt].join(" "))) throw Error("Missing fork " + [r.arm, r.seed, focal, kind, salt].join(" "));
if (forks.size !== tested.length * 12) throw Error("Unexpected forks");

const of = (arm: string) => SEEDS.map((seed) => tanks.get(arm + " " + seed));
const count = (arm: string, f: (r: Row) => boolean) => of(arm).filter(f).length;
const persistent = (arm: string) => count(arm, (r) => r.persistent);
const lines: string[] = [];
const say = (s = "") => lines.push(s);

say("# Round 2 · Lime · tables");
say();
say("Written by `analyze.ts` from `" + file.split("/").pop() + "`. Twelve seeds an arm, 200 tank days. A type is what a body's recipe calls for: light needs no bone, heavy needs some.");
say();
say("## Every arm at day 200");
say();
say("| Arm | Both types on days 150, 175, 200 | Died out | Bodies | Light | Heavy | Adult size | Bone gene | Height, light | Height, heavy | Lime in bone | Full and waiting | Diet by type, above shuffled |");
say("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const all = of(arm),
    live = all.filter((r) => r.extinct < 0);
  const m = (f: (r: Row) => number) => fix(mean(live.map(f)), 1);
  const h = (f: (r: Row) => number, need: (r: Row) => boolean) => {
    const v = live.filter(need).map(f);
    return v.length ? fix(mean(v), 2) : "none";
  };
  const diet = bootstrap(all.map((r) => (r.diet?.scored ? r.diet.excess : 0)));
  say(
    "| `" + arm + "` | " + persistent(arm) + " of 12 | " + (12 - live.length) + " | " +
      [
        fix(median(live.map((r) => r.last.bodies)), 0),
        m((r) => r.last.light),
        m((r) => r.last.heavy),
        m((r) => r.last.adult),
        m((r) => r.last.frame),
        h((r) => r.last.heightLight, (r) => r.last.light > 0),
        h((r) => r.last.heightHeavy, (r) => r.last.heavy > 0),
        fix(mean(live.map((r) => r.last.inBone)), 2),
        fix(mean(live.map((r) => r.last.waiting / r.last.bodies)), 2),
        span(diet),
      ].join(" | ") + " |",
  );
}
say();
say("## Bone gene at day 200, bodies summed over the twelve seeds");
say();
say("| Arm | " + Array.from({ length: 11 }, (_, i) => (i < 10 ? i : "10+")).join(" | ") + " |");
say("|---|" + "---|".repeat(11));
for (const arm of ARMS) {
  const sum = new Array(11).fill(0);
  for (const r of of(arm)) if (r.last) r.last.frames.forEach((n: number, i: number) => (sum[Math.min(10, i)] += n));
  say("| `" + arm + "` | " + sum.join(" | ") + " |");
}
say();
say("Share of bodies that are heavy at day 200, mean over tanks: " + ["lime-1", "lime-3", "lime-9", "lime-27"].map((arm) => arm + " " + fix(mean(of(arm).filter((r) => r.last).map((r) => r.last.heavy / r.last.bodies)), 2)).join(", ") + ". Reported only: conservation alone makes this rise with lime.");
say();
say("## What each type ate, last 28 days (share of units: bloom, scrap, leaf, flesh)");
say();
say("| Arm | Seeds scored | Light | Heavy | Tanks where each has a food of its own |");
say("|---|---|---|---|---|");
const shares = (list: Row[], pick: (r: Row) => Row, g: number) => {
  const sum = [0, 0, 0, 0];
  let all = 0;
  for (const r of list) {
    const d = pick(r);
    d.share[g].forEach((s: number, i: number) => (sum[i] += s * d.units[g]));
    all += d.units[g];
  }
  return all ? sum.map((v) => Math.round((100 * v) / all) + "%").join(" / ") : "none";
};
for (const arm of ARMS) {
  const scored = of(arm).filter((r) => r.diet?.scored);
  say("| `" + arm + "` | " + scored.length + " | " + shares(scored, (r) => r.diet, 0) + " | " + shares(scored, (r) => r.diet, 1) + " | " + scored.filter((r) => r.diet.distinct).length + " |");
}
say();
say("Inside the heavy type, by state (short of half its recipe, or not):");
say();
say("| Arm | Seeds scored | Short | Whole | Diet by state, above shuffled |");
say("|---|---|---|---|---|");
for (const arm of ARMS) {
  const scored = of(arm).filter((r) => r.state?.scored);
  say("| `" + arm + "` | " + scored.length + " | " + shares(scored, (r) => r.state, 0) + " | " + shares(scored, (r) => r.state, 1) + " | " + span(bootstrap(of(arm).map((r) => (r.state?.scored ? r.state.excess : 0)))) + " |");
}

// Mutual recovery.
say();
say("## Mutual recovery");
say();
say("Each tested tank was forked twelve times at day 200 with mutation off. Growth is per head over 60 days. A replicate recovers when the eight survivors' line grows, outgrows the marked line of the other type in the same fork, outgrows its own type in the matched sham, and reaches two generations.");
say();
say("| Arm | Seed | Light, heavy at day 200 | Light made rare: survivors' line / marked / sham | Recovers | Heavy made rare: survivors' line / marked / sham | Recovers | Passes |");
say("|---|---|---|---|---|---|---|---|");
let passes = 0;
const sides = { light: 0, heavy: 0 };
for (const r of tested.sort((a, b) => ARMS.indexOf(a.arm) - ARMS.indexOf(b.arm) || a.seed - b.seed)) {
  const cells: string[] = [];
  let both = true;
  for (const focal of ["light", "heavy"] as const) {
    let n = 0;
    const text = SALTS.map((salt) => {
      const rare = forks.get([r.arm, r.seed, focal, "rare", salt].join(" ")),
        sham = forks.get([r.arm, r.seed, focal, "sham", salt].join(" "));
      const ok = rare.focalGrowth > 1 && rare.focalGrowth > rare.otherGrowth && rare.focalGrowth > sham.focalGrowth && rare.generations >= 2;
      if (ok) n++;
      return fix(rare.focalGrowth, 1) + " / " + fix(rare.otherGrowth, 1) + " / " + fix(sham.focalGrowth, 1);
    }).join("; ");
    cells.push(text, n + " of 3");
    if (n >= 2) sides[focal]++;
    else both = false;
  }
  if (both) passes++;
  say("| `" + r.arm + "` | " + r.seed + " | " + r.last.light + ", " + r.last.heavy + " | " + cells.join(" | ") + " | " + (both ? "yes" : "no") + " |");
}
if (!tested.length) say("| none | | | | | | | |");
say();
say("Tanks tested: " + tested.length + ". Light recovers in " + sides.light + ", heavy in " + sides.heavy + ", both in " + passes + ".");
say();
say("The +0.5 in per-head growth pulls a small group toward 1 more than a large one, so it counts slightly against the eight survivors when they are compared with the sham.");
say();
say("What each removal freed, mean of three forks (oil to the sediment, bone to the sand as grit):");
say();
say("| Arm | Seed | Light made rare: bodies removed, oil, bone | Its sham: oil, bone | Heavy made rare: bodies removed, oil, bone | Its sham: oil, bone |");
say("|---|---|---|---|---|---|");
for (const r of tested) {
  const cell = (focal: string, kind: string, withCount: boolean) => {
    const list = SALTS.map((salt) => forks.get([r.arm, r.seed, focal, kind, salt].join(" ")));
    return (withCount ? list[0].removed + ", " : "") + fix(mean(list.map((f) => f.freed.oil)), 0) + ", " + fix(mean(list.map((f) => f.freed.bone)), 0);
  };
  say("| `" + r.arm + "` | " + r.seed + " | " + cell("light", "rare", true) + " | " + cell("light", "sham", false) + " | " + cell("heavy", "rare", true) + " | " + cell("heavy", "sham", false) + " |");
}
if (!tested.length) say("| none | | | | | |");

// Criteria, as written before the panel.
say();
say("## Criteria");
say();
const best = Math.max(persistent("lime-1"), persistent("lime-3"));
const pairs = (a: (r: Row) => number, armA: string, b: (r: Row) => number, armB: string) =>
  bootstrap(SEEDS.map((seed) => a(tanks.get(armA + " " + seed)) - b(tanks.get(armB + " " + seed))));
const dietOf = (r: Row) => (r.diet?.scored ? r.diet.excess : 0),
  stateOf = (r: Row) => (r.state?.scored ? r.state.excess : 0);
const diet3 = bootstrap(of("lime-3").map(dietOf));
const against = pairs(dietOf, "lime-3", stateOf, "clone-k");
const stateScored = count("clone-k", (r) => r.state?.scored);
const extinct = (arm: string) => count(arm, (r) => r.extinct >= 0);
const verdicts: [string, string, boolean | null][] = [
  ["Two types persist", "lime-1 " + persistent("lime-1") + ", lime-3 " + persistent("lime-3") + " of 12 (at least 8 in one)", best >= 8],
  ["Not by mutation alone", "idle " + persistent("idle") + " of 12 (at most 2)", persistent("idle") <= 2],
  ["Only in between", "lime-27 " + persistent("lime-27") + " of 12, against " + best + " (at least four fewer)", best - persistent("lime-27") >= 4],
  [
    "Mutual recovery",
    tested.length < 6 ? "could not be tested: " + tested.length + " tanks (at least 6)" : passes + " of " + tested.length + " tanks (at least two thirds)",
    tested.length >= 6 && passes * 3 >= tested.length * 2,
  ],
  ["Types differ in what they do", "lime-3 diet by type " + span(diet3) + " (at least 0.25, interval above zero)", diet3.mean >= 0.25 && diet3.lo > 0],
  [
    "Not one kind in two states",
    stateScored < 6
      ? "could not be compared: the state split could be scored in only " + stateScored + " of 12 clone-k tanks (too few short bodies fed)"
      : "lime-3 diet by type minus clone-k diet by state " + span(against) + " (interval above zero); state scored in " + stateScored + " of 12 clone-k tanks",
    stateScored < 6 ? null : against.lo > 0,
  ],
];
const [persist, notMutation, between, recover, differ, notState] = verdicts.map((v) => v[2]);
say("| Criterion | Measured | Met |");
say("|---|---|---|");
for (const [name, text, ok] of verdicts) say("| " + name + " | " + text + " | " + (ok === null ? "not decided" : ok ? "yes" : "no") + " |");
say();
const failure = [
  ["Both types persistent in fewer than 4 seeds of every lime arm", ["lime-1", "lime-3", "lime-9", "lime-27"].every((a) => persistent(a) < 4)],
  ["Mutual recovery in fewer than a third of tested tanks", tested.length > 0 && passes * 3 < tested.length],
  ["Extinction in more than 3 seeds of a lime arm", ["lime-1", "lime-3", "lime-9", "lime-27"].some((a) => extinct(a) > 3)],
] as [string, boolean][];
say("Failure conditions: " + failure.map(([name, hit]) => name + ": " + (hit ? "**triggered**" : "no")).join(". ") + ".");
say();
// One reading, by the rules written before the panel. A failure condition
// or the state override comes first; a positive reading needs every
// criterion; anything less is named for what is missing.
const met = failure.filter(([, hit]) => hit).map(([name]) => name);
const missing = [
  [notMutation, "the heavy type is as common where bone only costs (idle)"],
  [between, "two types are as common with lime to spare (lime-27)"],
  [differ, "the types' diets do not differ by the stated margin"],
  [notState !== false, ""],
].filter(([ok, text]) => !ok && text).map(([, text]) => text);
let reading =
  notState === false
    ? "One kind in two states: the difference between types in lime-3 is no larger than the difference between states of one genotype in clone-k."
    : !persist
      ? "Two inherited types do not persist in enough tanks."
      : !recover
        ? tested.length < 6
          ? "Two inherited types persist, but mutual recovery could not be tested in enough tanks. Coexistence is not shown."
          : "Slow replacement again: two inherited types are present, but they do not both recover when made rare. This is a failure of coexistence."
        : missing.length
          ? "Two inherited types persist and each recovers when made rare, but " + missing.join(", and ") + ". The hypothesis is supported only in part."
          : "Two inherited types persist only where lime is short, each recovers when made rare, and they eat differently.";
if (notState === null) reading += " Whether this is one kind in two states could not be compared.";
if (met.length) reading = "A failure condition was met (" + met.join("; ") + "). " + reading;
say("**Reading by the written rules:** " + reading);
say();
say("Other arms, for the record: lime-9 " + persistent("lime-9") + " of 12, clone " + persistent("clone") + ", clone-k " + persistent("clone-k") + ", shuffle " + persistent("shuffle") + ". Tested tanks by arm: " + TESTED.map((a) => a + " " + tested.filter((r) => r.arm === a).length).join(", ") + ".");

// The tables are written beside the panel file they were made from.
Deno.writeTextFileSync(file.replace(/[^/]*$/, "") + "tables.md", lines.join("\n") + "\n");
console.log(lines.join("\n"));
