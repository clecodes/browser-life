// Round 10 tables, from the panel file. Counts and names are PLAN.md's.
//   deno run --no-lock --allow-read docs/emergence/rounds/10/analyze.ts docs/emergence/rounds/10/panel.jsonl > docs/emergence/rounds/10/tables.md
//   deno run --no-lock --allow-read docs/emergence/rounds/10/analyze.ts out.jsonl --rehearsal
import { ARMS, DAY, END, FORK, JOBS, LARGE, WINDOW } from "./run.ts";

type Line = {
  arm: string;
  seed: number;
  copy: boolean;
  source: string;
  rehearsal: boolean;
  from: number;
  to: number;
  fork: number;
  window: number;
  day: number;
  large: number;
  empty: number;
  firstTen: number;
  hash: string;
  forkHash?: string;
  mouths: number[];
  hunters: number[];
  sippers: number[];
  lines: number[];
  parents: number[];
  n: number[];
  ways: number[][];
  wide: number[][];
  size: number[][];
  kills: number[];
  eaten: number[];
  ticks: number[];
  kept: number[][];
  own: number[];
  mouth: number[];
  adult: number[];
};
// A panel is named only against the commit it is said to have run from:
//   analyze.ts panel.jsonl --source <the frozen commit's full hash>
const [file, ...flags] = Deno.args;
const REHEARSAL = flags.includes("--rehearsal");
const FROZEN = flags.includes("--source") ? flags[flags.indexOf("--source") + 1] : "";
// The days a line must cover: the plan's, or for a rehearsal the sizes in rehearsal.json.
const sizes: Record<string, number | number[]> = REHEARSAL ? JSON.parse(Deno.readTextFileSync(new URL("rehearsal.json", import.meta.url))) : {};
const DAYS = { end: (sizes.end as number) ?? END, fork: (sizes.fork as number) ?? FORK, window: (sizes.window as number) ?? WINDOW };
const PLANNED = REHEARSAL ? (sizes.seeds as number[]) : Array.from({ length: 8 }, (_, i) => 1001 + i);
const text = Deno.readTextFileSync(file).trim();
const all = (text ? text.split("\n") : []).map((l) => JSON.parse(l));
// A failed job leaves a record and not a tank. Such lines are set aside and named.
const failed = all.filter((l) => l.failed || l.error || !Array.isArray(l.n));
const lines: Line[] = all.filter((l) => !failed.includes(l));
const out: string[] = [];
const say = (s = "") => out.push(s);

// ---- Is this a whole panel?
const seeds = [...new Set(lines.map((l) => l.seed))].sort((a, b) => a - b);
const sources = [...new Set(lines.map((l) => l.source))];
const at = (arm: string, seed: number, copy: boolean) => lines.filter((l) => l.arm === arm && l.seed === seed && l.copy === copy);
const problems: string[] = [];
if (failed.length) problems.push(failed.length + " failed job record(s)");
if (sources.length !== 1) problems.push("lines from " + sources.length + " sources");
if (sources.some((s) => typeof s !== "string" || !/^[0-9a-f]{40}$/.test(s))) problems.push("source is not a clean commit");
if (!REHEARSAL && !/^[0-9a-f]{40}$/.test(FROZEN)) problems.push("the frozen commit was not given (--source)");
else if (!REHEARSAL && sources.some((s) => s !== FROZEN)) problems.push("the lines are not from the frozen commit " + FROZEN);
// Exactly the planned lines and no others: a tank for every arm and seed, and a copy where the arm has one.
const EXPECTED = PLANNED.length * JOBS.reduce((n, a) => n + (ARMS[a].copy ? 2 : 1), 0);
if (all.length !== EXPECTED) problems.push(all.length + " lines where the plan has " + EXPECTED);
if (lines.some((l) => typeof l.copy !== "boolean" || typeof l.seed !== "number" || typeof l.arm !== "string")) problems.push("a line whose arm, seed or copy is not of the right kind");
if (lines.some((l) => l.rehearsal !== REHEARSAL)) problems.push(REHEARSAL ? "lines that are not a rehearsal's" : "rehearsal lines in a panel");
if (seeds.length !== PLANNED.length || seeds.some((s, i) => s !== PLANNED[i])) problems.push("seeds are not " + PLANNED[0] + " to " + PLANNED[PLANNED.length - 1]);
if (lines.some((l) => !JOBS.includes(l.arm))) problems.push("an arm the plan does not have");
// Every daily array a line must carry, and how many numbers each day holds (0: one number).
const DAILY: [keyof Line, number][] = [
  ["n", 0],
  ["ways", 3],
  ["wide", 2],
  ["size", 2],
  ["kills", 0],
  ["eaten", 0],
  ["ticks", 0],
  ["kept", 4],
  ["own", 0],
  ["mouth", 0],
  ["adult", 0],
];
// Counts are whole and not negative. A median may be a half, and is -1 where there was nobody.
const count = (x: unknown) => typeof x === "number" && Number.isInteger(x) && x >= 0;
const median = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= -1;
const numbers = (v: unknown, n: number, ok: (x: unknown) => boolean = count) => Array.isArray(v) && v.length === n && v.every(ok);
const HEX = /^[0-9a-f]{6,}$/;
const sound = (l: Line) => {
  if (!ARMS[l.arm]) return "an arm the plan does not have";
  if (l.copy && !ARMS[l.arm].copy) return "a copy of an arm that has none";
  if (l.to !== DAYS.end || l.fork !== DAYS.fork || l.window !== DAYS.window || l.from !== (l.copy ? DAYS.fork : 0)) return "its days are not the plan's";
  if (typeof l.copy !== "boolean") return "copy is not yes or no";
  if (l.day !== DAY || l.large !== LARGE) return "another day length, or another line for large";
  if (typeof l.hash !== "string" || !HEX.test(l.hash)) return "no hash";
  if (ARMS[l.arm].copy && (typeof l.forkHash !== "string" || !HEX.test(l.forkHash))) return "no hash of the day the copy was taken";
  if (!count(l.empty) || !count(l.firstTen)) return "no day of emptying or of ten hunters";
  if (!numbers(l.mouths, 12) || !numbers(l.hunters, 2, median) || !numbers(l.sippers, 2, median) || !numbers(l.lines, 2) || !numbers(l.parents, 4)) return "its last day is not whole";
  if (l.parents[0] > l.parents[1] || l.parents[2] > l.parents[3]) return "its parentage does not add up";
  for (const [name, width] of DAILY) {
    const v = l[name] as unknown;
    const ok = name === "mouth" || name === "adult" ? median : count;
    if (!Array.isArray(v) || v.length !== l.to - l.from) return name + " does not cover its days";
    for (const d of v) if (width ? !numbers(d, width, ok) : !ok(d)) return name + " is not whole";
  }
  // The parts of a day cannot be more than the day's whole.
  for (let i = 0; i < l.n.length; i++) {
    if (l.kills[i] > l.eaten[i]) return "more bodies swallowed that were not young than bodies swallowed, on a day";
    if (l.wide[i][0] > l.ways[i][0] || l.wide[i][1] > l.ways[i][1] || l.size[i][0] > l.ways[i][0] || l.size[i][1] > l.ways[i][1]) return "more hunters or sippers of one sort than there were, on a day";
    if (l.ways[i][0] + l.ways[i][1] + l.ways[i][2] > l.n[i]) return "more grown bodies than bodies, on a day";
  }
  return "";
};
// A line that is not sound is set aside before anything is counted.
for (const l of lines) if (sound(l)) problems.push(l.arm + " " + l.seed + (l.copy ? " copy" : "") + ": " + sound(l));
for (const arm of JOBS)
  for (const seed of PLANNED) {
    for (const copy of ARMS[arm].copy ? [false, true] : [false]) {
      const v = at(arm, seed, copy);
      if (v.length !== 1) problems.push(arm + " " + seed + (copy ? " copy" : "") + ": " + v.length + " lines");
    }
    if (!ARMS[arm].copy) {
      if (at(arm, seed, true).length) problems.push(arm + " " + seed + ": a copy where the plan has none");
      continue;
    }
    const [t] = at(arm, seed, false),
      [c] = at(arm, seed, true);
    if (t && c && !(t.forkHash && t.forkHash === c.forkHash)) problems.push(arm + " " + seed + ": the copy is not of this tank");
    // A copy with mutation off cannot share its last state with a tank that went on mutating, unless both are empty.
    if (t && c && t.hash === c.hash && !(t.empty && c.empty)) problems.push(arm + " " + seed + ": the copy ended exactly as its tank did");
  }
const whole = problems.length === 0;
// Names, forecasts and the page's opening tank are given only on a whole panel, and never on a rehearsal.
const official = whole && !REHEARSAL;
const unnamed = REHEARSAL ? "not called: a rehearsal" : "not called: the panel is not whole";

// ---- Counts for one tank or copy, over the window.
const TEN = 10;
const N = PLANNED.length;
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
type Counts = {
  least: number[]; // the fewest hunters, sippers, mixed on any day of the window
  hunters: boolean; // ten hunters on every day
  sip: boolean; // ten sippers on every day
  wide: number[]; // over the window's body-days: hunters wide by inheritance, hunters, sippers wide by inheritance, sippers
  size: number[]; // hunters at LARGE oil or more, hunters, sippers under LARGE, sippers
  from: number[]; // where the oil kept in the window came from, in hundredths: particles, scraps, light, bodies not own young
  rate: number; // bodies swallowed that were not the eater's own young, per hundred body-days
};
function counts(l: Line): Counts {
  const k = l.to - l.from - DAYS.window;
  const W = <T>(v: T[]) => v.slice(k);
  const ways = W(l.ways);
  const least = [0, 1, 2].map((i) => Math.min(...ways.map((d) => d[i])));
  const kept = [0, 1, 2, 3].map((i) => sum(W(l.kept).map((d) => d[i])));
  kept[3] -= sum(W(l.own));
  const total = sum(kept) || 1;
  return {
    least,
    hunters: least[0] >= TEN,
    sip: least[1] >= TEN,
    wide: [sum(W(l.wide).map((d) => d[0])), sum(ways.map((d) => d[0])), sum(W(l.wide).map((d) => d[1])), sum(ways.map((d) => d[1]))],
    size: [sum(W(l.size).map((d) => d[0])), sum(ways.map((d) => d[0])), sum(W(l.size).map((d) => d[1])), sum(ways.map((d) => d[1]))],
    from: kept.map((v) => Math.round((100 * v) / total)),
    rate: (100 * l.day * sum(W(l.kills))) / (sum(W(l.ticks)) || 1),
  };
}
const got = (arm: string, seed: number, copy: boolean) => {
  const [l] = at(arm, seed, copy);
  return l && !sound(l) ? { l, c: counts(l) } : undefined;
};
// H and Q for a seed of an arm: the tank and, where the arm has one, its copy.
const pair = (arm: string, seed: number) => {
  const t = got(arm, seed, false),
    c = ARMS[arm].copy ? got(arm, seed, true) : t;
  if (!t || !c) return undefined;
  return { t, c, H: t.c.hunters && c.c.hunters, Q: t.c.hunters && c.c.hunters && t.c.sip && c.c.sip };
};
const tally = (arm: string, pick: "H" | "Q") => PLANNED.filter((s) => pair(arm, s)?.[pick]).length;
// To one decimal, so that a share just under a line is not printed as on it.
const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) + "%" : "–");
const list = (v: number[]) => v.join(", ") || "none";
const dash = (v: number) => (v < 0 ? "–" : String(v));

say("# Round 10 · Kin: tables");
say();
say("Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): " + lines.length + " lines, source " + sources.join(", ") + ". Every tank is Veer's world and runs to day " + DAYS.end + ". Three arms are copied on day " + DAYS.fork + " with mutation off; `still` has mutation off from the first tick. The window is the last " + DAYS.window + " days. A grown body is one that has divided; its way of living is read from what it has kept in its own life, with 8 units or more kept: a hunter has a fifth or more from bodies other than its own young, a sipper more than four fifths from particles and scraps. With no light in this world every such body is one or the other.");
say();
if (!whole) {
  say("**Not a whole panel, so nothing is named, no forecast is read and no tank is chosen for the page.**");
  say();
  for (const p of problems) say("- " + p);
  say();
}
if (REHEARSAL) {
  say("**A rehearsal of the pipeline on development seeds. Nothing here is a result.**");
  say();
}

say("## Ways of living, tank by tank");
say();
say("Each cell: the fewest hunters · sippers on any day of the window, in the tank, then the same in its copy with mutation off. **Bold** where count Q holds: ten hunters and ten sippers on every day, in the tank and in the copy. *Italic* where only H holds: ten hunters on every day in both. `still` has no copy.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
for (const seed of PLANNED) {
  const cells = JOBS.map((arm) => {
    const p = pair(arm, seed);
    if (!p) return "missing";
    const text = p.t.c.least.slice(0, 2).join(" · ") + (ARMS[arm].copy ? " ; " + p.c.c.least.slice(0, 2).join(" · ") : "");
    return p.Q ? "**" + text + "**" : p.H ? "*" + text + "*" : text;
  });
  say("| " + seed + " | " + cells.join(" | ") + " |");
}
say();

say("## The counts by arm");
say();
say("Every count but the first needs the tank and, where the arm has one, its copy.");
say();
say("| Arm | Founders' mouth | Mutation | Ten hunters all window in the living tank alone | H: hunters kept | Q: hunters and sippers kept | Tanks in which any body was ever swallowed | Empty by the end, tank or copy |");
say("|---|---|---|---|---|---|---|---|");
for (const arm of JOBS) {
  const A = ARMS[arm];
  const tanks = PLANNED.map((s) => got(arm, s, false)).filter((x) => x !== undefined);
  say("| `" + arm + "` | " + A.mouth + " | " + (!A.mutate ? "off from the first tick" : A.fixed.length ? "on, the mouth held still" : "on") + " | " + tanks.filter((x) => x.c.hunters).length + " of " + N + " | " + tally(arm, "H") + " of " + N + " | " + tally(arm, "Q") + " of " + N + " | " + tanks.filter((x) => sum(x.l.eaten) > 0).length + " of " + tanks.length + " | " + PLANNED.filter((s) => (got(arm, s, false)?.l.empty ?? 0) > 0 || (got(arm, s, true)?.l.empty ?? 0) > 0).length + " of " + tanks.length + " |");
}
say();
say("Seeds where one arm has Q and the other does not:");
say();
for (let i = 0; i < JOBS.length; i++)
  for (let j = i + 1; j < JOBS.length; j++) {
    const [a, b] = [JOBS[i], JOBS[j]];
    // Only seeds on which both arms have their lines: a missing line is not a loss.
    const only = (x: string, y: string) => list(PLANNED.filter((s) => pair(x, s) && pair(y, s) && pair(x, s)!.Q && !pair(y, s)!.Q));
    say("- `" + a + "` and not `" + b + "`: " + only(a, b) + ". `" + b + "` and not `" + a + "`: " + only(b, a) + ".");
  }
say();

say("## How the hunters came");
say();
say("Tanks only. Each cell: the first day on which a body that was not the eater's young was swallowed · the first day with ten hunters (noisy early: a young body that swallows one starving neighbour counts) · bodies swallowed over the whole run that were not the eater's young · every body swallowed over the whole run, a parent's own young included.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
for (const seed of PLANNED)
  say(
    "| " +
      seed +
      " | " +
      JOBS.map((arm) => {
        const x = got(arm, seed, false);
        if (!x) return "missing";
        const first = x.l.kills.findIndex((v) => v > 0);
        return (first < 0 ? "never" : "day " + (first + 1)) + " · " + (x.l.firstTen ? "day " + x.l.firstTen : "never") + " · " + sum(x.l.kills) + " · " + sum(x.l.eaten);
      }).join(" | ") +
      " |",
  );
say();

say("## Who is in the tanks on the last day");
say();
say("Tanks only. Each cell: bodies · median mouth · bodies with a mouth of 7 or less, 8, 9, 10, 11, 12 · the hunters' median mouth and dividing size · the sippers' median mouth and dividing size · the founders with a living descendant, and with a living hunter descendant.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
for (const seed of PLANNED)
  say(
    "| " +
      seed +
      " | " +
      JOBS.map((arm) => {
        const x = got(arm, seed, false);
        if (!x) return "missing";
        const l = x.l,
          m = l.mouths;
        return l.n[l.n.length - 1] + " · " + dash(l.mouth[l.mouth.length - 1]) + " · " + [sum(m.slice(0, 7)), m[7], m[8], m[9], m[10], m[11]].join(", ") + " · " + dash(l.hunters[0]) + " and " + dash(l.hunters[1]) + " · " + dash(l.sippers[0]) + " and " + dash(l.sippers[1]) + " · " + l.lines.join(" and ");
      }).join(" | ") +
      " |",
  );
say();

say("## Kind or stage: who a hunter's parent was");
say();
say("On the last day, of the hunters whose parent was a hunter or a sipper when it bore them, the share whose parent was a hunter (and how many hunters that is of) · the same share of sippers. First in the tank, then in its copy with mutation off, where every child born after day " + DAYS.fork + " is an exact copy of its parent (a body born before then and still alive is counted with the parent it had). `still` has no copy.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
const born = (l: Line) => pct(l.parents[0], l.parents[1]) + " of " + l.parents[1] + " · " + pct(l.parents[2], l.parents[3]) + " of " + l.parents[3];
for (const seed of PLANNED)
  say(
    "| " +
      seed +
      " | " +
      JOBS.map((arm) => {
        const t = got(arm, seed, false),
          c = ARMS[arm].copy ? got(arm, seed, true) : undefined;
        if (!t || (ARMS[arm].copy && !c)) return "missing";
        return born(t.l) + (c ? " ; " + born(c.l) : "");
      }).join(" | ") +
      " |",
  );
say();

say("## Wide by inheritance, and what a viewer could sort by size");
say();
say("Tanks only, over the body-days of the window. Not counts and not named. Each cell: the share of hunters whose inherited mouth and dividing size leave them a gape too wide for a particle when grown · the same share of sippers · the share of hunters holding " + LARGE + " units of oil or more · the share of sippers holding less · the share of kept oil that came from bodies not the eater's young, with what parents kept from their own young left out of both the part and the whole · such bodies swallowed per hundred body-days.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
for (const seed of PLANNED)
  say(
    "| " +
      seed +
      " | " +
      JOBS.map((arm) => {
        const x = got(arm, seed, false);
        if (!x) return "missing";
        const c = x.c;
        return pct(c.wide[0], c.wide[1]) + " · " + pct(c.wide[2], c.wide[3]) + " · " + pct(c.size[0], c.size[1]) + " · " + pct(c.size[2], c.size[3]) + " · " + c.from[3] + "% · " + c.rate.toFixed(2);
      }).join(" | ") +
      " |",
  );
say();

// ---- Names.
const Q = Object.fromEntries(JOBS.map((a) => [a, tally(a, "Q")]));
const H = Object.fromEntries(JOBS.map((a) => [a, tally(a, "H")]));
const stills = PLANNED.map((s) => got("still", s, false));
// The gate counts every swallow, a parent's of its own young included.
const instrument = stills.every((x) => x && sum(x.l.eaten) === 0 && x.c.sip);
// "A hunter is a kind" and "a stage" are read in the copies, where a child
// is an exact copy of its parent, of the `narrow` seeds that have H.
const withH = PLANNED.filter((s) => pair("narrow", s)?.H);
const parentsOf = (s: number) => got("narrow", s, true)!.l.parents;
// Kind needs hunters and sippers of known parentage; stage reads hunters only.
const forKind = withH.filter((s) => parentsOf(s)[1] > 0 && parentsOf(s)[3] > 0),
  forStage = withH.filter((s) => parentsOf(s)[1] > 0);
const kinds = forKind.filter((s) => 5 * parentsOf(s)[0] >= 4 * parentsOf(s)[1] && 5 * parentsOf(s)[2] <= parentsOf(s)[3]),
  stages = forStage.filter((s) => 2 * parentsOf(s)[0] < parentsOf(s)[1]);
const kind = kinds.length,
  stage = stages.length;
// Swallowing in `locked` under half of `narrow`'s, seed by seed, in the living tanks.
const quiet = PLANNED.filter((s) => {
  const a = got("narrow", s, false),
    b = got("locked", s, false);
  return a && b && 2 * b.c.rate < a.c.rate;
});
const quieter = quiet.length;
// Size alone, in `narrow` tanks with H: four fifths of hunters large and four fifths of sippers small.
const sortedSeeds = withH.filter((s) => {
  const c = got("narrow", s, false)!.c;
  return c.size[1] > 0 && c.size[3] > 0 && 5 * c.size[0] >= 4 * c.size[1] && 5 * c.size[2] >= 4 * c.size[3];
});
const made = Q.narrow >= 5 && Q.usual - Q.narrow <= 2,
  without = Q.locked >= 5,
  needed = made && Q.locked <= 2 && quieter >= 6,
  given = Q.narrow <= 2 && Q.locked <= 2 && Q.usual >= 5,
  cost = Q.usual - Q.narrow >= 3;
const yes = (b: boolean) => (!official ? unnamed : !instrument ? "not called: the instrument did not hold" : b ? "**yes**" : "no");
say("## What the plan calls it");
say();
say("| Name | Met | What it rests on |");
say("|---|---|---|");
say("| The instrument holds | " + (!official ? unnamed : instrument ? "**yes**" : "**no**") + " | `still`: " + stills.filter((x) => x && sum(x.l.eaten) === 0).length + " of " + N + " tanks in which no body was ever swallowed; " + stills.filter((x) => x && x.c.sip).length + " of " + N + " with ten sippers on every day of the window |");
say("| Made | " + yes(made) + " | Q in " + Q.narrow + " of " + N + " `narrow`, " + Q.usual + " of " + N + " `usual` |");
say("| Made without the mouth | " + yes(without) + " | Q in " + Q.locked + " of " + N + " `locked` |");
say("| The mouth is needed | " + yes(needed) + " | Q in " + Q.narrow + " of " + N + " `narrow`, " + Q.locked + " of " + N + " `locked`; swallowing in `locked` under half of `narrow`'s on " + quieter + " of " + N + " seeds |");
say("| Given, not made | " + yes(given) + " | Q in " + Q.narrow + " of " + N + " `narrow`, " + Q.locked + " of " + N + " `locked`, " + Q.usual + " of " + N + " `usual` |");
say("| The founders cost the tank its hunters | " + yes(cost) + " | Q in " + Q.narrow + " of " + N + " `narrow`, " + Q.usual + " of " + N + " `usual` |");
const called = official && instrument;
const short = (v: number[], what: string) => "not called: " + v.length + " `narrow` seeds with H and with " + what + " of known parentage in the copy, 6 needed";
say("| A hunter is a kind | " + (called && forKind.length < 6 ? short(forKind, "hunters and sippers") : yes(kind >= 6)) + " | in " + kind + " of " + forKind.length + " such copies, four fifths of hunters and at most a fifth of sippers had a hunter for a parent |");
say("| A hunter is a stage of life | " + (called && forStage.length < 6 ? short(forStage, "hunters") : yes(stage >= 6)) + " | in " + stage + " of " + forStage.length + " such copies, fewer than half of hunters had a hunter for a parent |");
say();
say("The seeds behind those rows, worked out on the unrounded numbers:");
say();
say("- `narrow` seeds with H: " + list(withH) + ".");
say("- Of those, copies that meet the lines for a kind: " + list(kinds) + ". For a stage: " + list(stages) + ".");
say("- Seeds on which swallowing in `locked` is under half of `narrow`'s: " + list(quiet) + ".");
say("- `narrow` seeds with H in which size alone sorts four fifths of hunters and four fifths of sippers: " + list(sortedSeeds) + ".");
if (called && forKind.length >= 6 && kind < 6 && stage < 6) {
  say();
  say("Neither a kind nor a stage reaches six copies: unsettled.");
}
say();
if (official && Q.usual < 5) {
  say("The reference did not hold on these seeds: Q in " + Q.usual + " of " + N + " `usual` tanks. \"Given\" cannot be named.");
  say();
}

// ---- The page.
say("## What the page says and where it opens, by the plan's rule");
say();
if (!official) say(unnamed + ".");
else if (!instrument) say("Nothing: the instrument did not hold.");
else {
  const arm = made ? "narrow" : "usual";
  const first = PLANNED.find((s) => pair(arm, s)?.Q) ?? PLANNED[0];
  const words = made && needed ? "Made, and the mouth is needed." : made && without ? "Made, and made without the mouth." : made ? "Made. Whether the mouth is needed is not settled by eight tanks (Q in " + Q.locked + " of 8 `locked`; swallowing under half on " + quieter + " of 8 seeds)." : given ? "Given, not made." : "Not settled by eight tanks.";
  say("**" + words + "** The page opens on `" + arm + "`, seed " + first + (pair(arm, first)?.Q ? ", the lowest-numbered seed of that arm with Q" : ", the lowest-numbered seed: none of that arm has Q") + ".");
}
say();

// ---- Forecasts.
say("## The forecasts");
say();
if (!official) say(unnamed + ".");
else if (!instrument) say("Not read: the instrument did not hold.");
else {
  const narrowTanks = PLANNED.map((s) => got("narrow", s, false)!);
  const mouthBack = narrowTanks.filter((x) => x.l.mouth[x.l.mouth.length - 1] >= 11).length;
  const sorted = sortedSeeds.length;
  const stillSip = stills.filter((x) => x && x.c.least[1] >= 100).length;
  const gone = (a: string) => PLANNED.filter((s) => (got(a, s, false)?.l.empty ?? 0) > 0 || (got(a, s, true)?.l.empty ?? 0) > 0).length;
  const empties = JOBS.map((a) => gone(a) + " `" + a + "`").join(", ");
  const none = JOBS.every((a) => gone(a) === 0);
  const row = (n: string, f: string, p: string, ok: boolean) => say("| " + n + " | " + f + " | " + p + " | " + (ok ? "held" : "**failed**") + " |");
  say("| | Forecast | Panel | |");
  say("|---|---|---|---|");
  row("1", "Q in at least 5 of 8 `usual` tanks", Q.usual + " of 8", Q.usual >= 5);
  row("2", "Q in at least 5 of 8 `narrow` tanks, and no more than 2 below `usual`", Q.narrow + " of 8, `usual` " + Q.usual, Q.narrow >= 5 && Q.usual - Q.narrow <= 2);
  row("3", "Q in at most 2 of 8 `locked` tanks, and swallowing there under half of `narrow`'s on at least 6 of 8 seeds", Q.locked + " of 8 (H in " + H.locked + "); " + quieter + " of 8 seeds", Q.locked <= 2 && quieter >= 6);
  row("4", "\"A hunter is a kind\" is met", kind + " of " + forKind.length + " copies", forKind.length >= 6 && kind >= 6);
  row("5", "Size alone sorts four fifths of hunters and four fifths of sippers in at least 6 of 8 `narrow` tanks with H", sorted + " of " + withH.length, sorted >= 6);
  say();
  say("Expected from the development seeds, so checks and not forecasts:");
  say();
  say("| | Check | Panel | |");
  say("|---|---|---|---|");
  row("a", "`still`: at least 100 sippers on every day of the window in every tank", stillSip + " of 8", stillSip === 8);
  row("b", "In `narrow`, the median mouth on the last day is 11 or more in at least 6 of 8 tanks", mouthBack + " of 8", mouthBack >= 6);
  row("c", "No tank and no copy is empty at day " + DAYS.end, empties, none);
}
console.log(out.join("\n"));
