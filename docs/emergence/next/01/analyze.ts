// The mirror arm's tables, from the panel file. Counts and names are
// PLAN.md's. Round 10's script, with this experiment's arms and names.
//   deno run --no-lock --allow-read docs/emergence/next/01/analyze.ts docs/emergence/next/01/panel.jsonl --source <commit> > docs/emergence/next/01/tables.md
//   deno run --no-lock --allow-read docs/emergence/next/01/analyze.ts out.jsonl --rehearsal
import { ARMS, DAY, END, FORK, JOBS, LARGE, WINDOW } from "./run.ts";

type Line = {
  arm: string;
  seed: number;
  copy: boolean;
  source: string;
  deno: string;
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
  strays: number[];
  unlike: number[];
  wander: number[];
};
// A panel is named only against the commit it is said to have run from:
//   analyze.ts panel.jsonl --source <the frozen commit's full hash>
const [file, ...flags] = Deno.args;
const REHEARSAL = flags.includes("--rehearsal");
const FROZEN = flags.includes("--source") ? flags[flags.indexOf("--source") + 1] : "";
// The days a line must cover: the plan's, or for a rehearsal the sizes in rehearsal.json.
const sizes: Record<string, number | number[]> = REHEARSAL ? JSON.parse(Deno.readTextFileSync(new URL("rehearsal.json", import.meta.url))) : {};
const DAYS = { end: (sizes.end as number) ?? END, fork: (sizes.fork as number) ?? FORK, window: (sizes.window as number) ?? WINDOW };
const PLANNED = REHEARSAL ? (sizes.seeds as number[]) : Array.from({ length: 8 }, (_, i) => 1101 + i);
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
// A batch that was stopped and started again could have run under two versions of deno.
const runtimes = [...new Set(lines.map((l) => l.deno))];
if (runtimes.length !== 1 || typeof runtimes[0] !== "string" || !runtimes[0]) problems.push("lines from " + runtimes.length + " versions of deno");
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
  ["strays", 0],
  ["unlike", 0],
  ["wander", 0],
];
// Counts are whole and not negative. A median may be a half, and is -1 where there was nobody.
const count = (x: unknown) => typeof x === "number" && Number.isInteger(x) && x >= 0;
const median = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= -1;
const numbers = (v: unknown, n: number, ok: (x: unknown) => boolean = count) => Array.isArray(v) && v.length === n && v.every(ok);
const HEX = /^[0-9a-f]{6,}$/;
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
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
    if (l.wander[i] > l.n[i]) return "more bodies with a mouth not the founders' than bodies, on a day";
  }
  // The last day's bodies, counted three ways, agree.
  const end = l.n.length - 1;
  if (sum(l.mouths) !== l.n[end]) return "its last day's mouths are not its last day's bodies";
  if (l.wander[end] !== l.n[end] - l.mouths[ARMS[l.arm].mouth - 1]) return "its last day's mouths do not agree with its count of mouths that are not the founders'";
  if (l.parents[1] > l.ways[end][0] || l.parents[3] > l.ways[end][1]) return "more hunters or sippers of known parentage than hunters or sippers, on the last day";
  if (l.hunters[0] < 0 !== (l.ways[end][0] === 0) || l.sippers[0] < 0 !== (l.ways[end][1] === 0)) return "a median for nobody, or nobody with a median, on the last day";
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
type Counts = {
  least: number[]; // the fewest hunters, sippers, mixed on any day of the window
  hunters: boolean; // ten hunters on every day
  sip: boolean; // ten sippers on every day
  wide: number[]; // over the window's body-days: hunters wide by inheritance, hunters, sippers wide by inheritance, sippers
  size: number[]; // hunters at LARGE oil or more, hunters, sippers under LARGE, sippers
  from: number[]; // where the oil kept in the window came from, in hundredths: particles, scraps, light, bodies not own young
  rate: number; // bodies swallowed that were not the eater's own young, per hundred body-days; not a number if the window had no body in it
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
    rate: sum(W(l.ticks)) ? (100 * l.day * sum(W(l.kills))) / sum(W(l.ticks)) : NaN,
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

say("# The mirror arm: tables");
say();
say("Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): " + lines.length + " lines, source " + sources.join(", ") + ". Every tank is Kin's world, starts from 160 founders with a mouth of 9, and runs to day " + DAYS.end + ". Every arm is copied on day " + DAYS.fork + " with mutation off. The window is the last " + DAYS.window + " days. A grown body is one that has divided; its way of living is read from what it has kept in its own life, with 8 units or more kept: a hunter has a fifth or more from bodies other than its own young, a sipper more than four fifths from particles and scraps. With no light in this world every such body is one or the other.");
say();
if (!whole) {
  say("**Not a whole panel, so nothing is named, no forecast is read and nothing is chosen for the page.**");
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
say("Each cell: the fewest hunters · sippers on any day of the window, in the tank, then the same in its copy with mutation off. **Bold** where count Q holds: ten hunters and ten sippers on every day, in the tank and in the copy. *Italic* where only H holds: ten hunters on every day in both.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
for (const seed of PLANNED) {
  const cells = JOBS.map((arm) => {
    const p = pair(arm, seed);
    if (!p) return "missing";
    const text = p.t.c.least.slice(0, 2).join(" · ") + " ; " + p.c.c.least.slice(0, 2).join(" · ");
    return p.Q ? "**" + text + "**" : p.H ? "*" + text + "*" : text;
  });
  say("| " + seed + " | " + cells.join(" | ") + " |");
}
say();

// What may change in an arm, in words.
const free = (arm: string) => (ARMS[arm].fixed.length === 0 ? "everything a body inherits" : ARMS[arm].fixed.length === 1 && ARMS[arm].fixed[0] === "mouth" ? "everything but the mouth" : !ARMS[arm].fixed.includes("mouth") ? "the mouth and nothing else" : "something this script has no words for");
// Bodies seen, at any day's end, with a held number that is not the founders'. Tank and copy.
const strayed = (arm: string, seed: number) => sum(got(arm, seed, false)?.l.strays ?? []) + sum(got(arm, seed, true)?.l.strays ?? []);
say("## The counts by arm");
say();
say("Every count but the first and the last two needs the tank and its copy. The last column counts, over every day's end in tank and copy, bodies carrying a number the arm holds still that is not the founders': it must be 0.");
say();
say("| Arm | What may change | Ten hunters all window in the living tank alone | H: hunters kept | Q: hunters and sippers kept | Tanks in which any body was ever swallowed | Empty by the end, tank or copy | Held numbers found moved |");
say("|---|---|---|---|---|---|---|---|");
for (const arm of JOBS) {
  const tanks = PLANNED.map((s) => got(arm, s, false)).filter((x) => x !== undefined);
  say("| `" + arm + "` | " + free(arm) + " | " + tanks.filter((x) => x.c.hunters).length + " of " + N + " | " + tally(arm, "H") + " of " + N + " | " + tally(arm, "Q") + " of " + N + " | " + tanks.filter((x) => sum(x.l.eaten) > 0).length + " of " + tanks.length + " | " + PLANNED.filter((s) => (got(arm, s, false)?.l.empty ?? 0) > 0 || (got(arm, s, true)?.l.empty ?? 0) > 0).length + " of " + tanks.length + " | " + sum(PLANNED.map((s) => strayed(arm, s))) + " |");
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
say("Tanks only. Each cell: the first day on which a body that was not the eater's young was swallowed · the first day with ten hunters (noisy early: a young body that swallows one starving neighbour counts) · the most hunters on any one day of the run · bodies swallowed over the whole run that were not the eater's young · every body swallowed over the whole run, a parent's own young included.");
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
        return (first < 0 ? "never" : "day " + (first + 1)) + " · " + (x.l.firstTen ? "day " + x.l.firstTen : "never") + " · " + Math.max(...x.l.ways.map((d) => d[0])) + " · " + sum(x.l.kills) + " · " + sum(x.l.eaten);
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

say("## The copies on the last day");
say();
say("Copies only, where nothing has mutated since day " + DAYS.fork + ". Each cell: bodies · bodies with a mouth of 7 or less, 8, 9, 10, 11, 12 · the hunters' median mouth and dividing size · the sippers' median mouth and dividing size.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
for (const seed of PLANNED)
  say(
    "| " +
      seed +
      " | " +
      JOBS.map((arm) => {
        const x = got(arm, seed, true);
        if (!x) return "missing";
        const l = x.l,
          m = l.mouths;
        return l.n[l.n.length - 1] + " · " + [sum(m.slice(0, 7)), m[7], m[8], m[9], m[10], m[11]].join(", ") + " · " + dash(l.hunters[0]) + " and " + dash(l.hunters[1]) + " · " + dash(l.sippers[0]) + " and " + dash(l.sippers[1]);
      }).join(" | ") +
      " |",
  );
say();

say("## Kind or stage: who a hunter's parent was");
say();
say("On the last day, of the hunters whose parent was a hunter or a sipper when it bore them, the share whose parent was a hunter (and how many hunters that is of) · the same share of sippers. First in the tank, then in its copy with mutation off, where every child born after day " + DAYS.fork + " is an exact copy of its parent (a body born before then and still alive is counted with the parent it had).");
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
          c = got(arm, seed, true);
        if (!t || !c) return "missing";
        return born(t.l) + " ; " + born(c.l);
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
        return pct(c.wide[0], c.wide[1]) + " · " + pct(c.wide[2], c.wide[3]) + " · " + pct(c.size[0], c.size[1]) + " · " + pct(c.size[2], c.size[3]) + " · " + c.from[3] + "% · " + (Number.isFinite(c.rate) ? c.rate.toFixed(2) : "–");
      }).join(" | ") +
      " |",
  );
say();

// ---- Coming and going: the living tank after its first SETTLE days.
const SETTLE = 100; // days left out, in which every tank is still starting
const MANY = 10, // hunters on a day that count as having them
  FEW = 2, // hunters on a day that count as having none to speak of
  SPELL = 30; // days of either that a tank needs
// The middle value, or the mean of the two middle values. -1 for none.
const mid = (v: number[]) => {
  if (!v.length) return -1;
  const o = [...v].sort((a, b) => a - b);
  return o.length % 2 ? o[o.length >> 1] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2;
};
const tide = (l: Line) => {
  // Only days on which the tank has a body in it: an empty tank has no
  // hunters, and that is not a day "with few".
  const days = l.ways
    .map((d, i) => ({ h: d[0], mouth: l.mouth[i], n: l.n[i] }))
    .slice(SETTLE - l.from)
    .filter((d) => d.n > 0);
  const ups = days.filter((d) => d.h >= MANY),
    downs = days.filter((d) => d.h <= FEW);
  let spells = 0;
  days.forEach((d, i) => d.h >= MANY && !(days[i - 1]?.h >= MANY) && spells++);
  // Came, went and came again: a day with few between two days with many.
  const first = days.findIndex((d) => d.h >= MANY);
  const gone = first < 0 ? -1 : days.findIndex((d, i) => i > first && d.h <= FEW);
  const back = gone >= 0 && days.some((d, i) => i > gone && d.h >= MANY);
  const mouths = days.map((d) => d.mouth);
  return { up: ups.length, down: downs.length, spells, back, low: mouths.length ? Math.min(...mouths) : -1, high: mouths.length ? Math.max(...mouths) : -1, wide: mid(ups.map((d) => d.mouth)), thin: mid(downs.map((d) => d.mouth)), days: days.length };
};
const tides = (arm: string) => PLANNED.map((s) => got(arm, s, false)).map((x) => (x ? tide(x.l) : undefined));
const makes = (arm: string) => PLANNED.filter((_, i) => (tides(arm)[i]?.up ?? 0) >= SPELL);
const waves = (arm: string) =>
  PLANNED.filter((_, i) => {
    const t = tides(arm)[i];
    return t && t.up >= SPELL && t.down >= SPELL && t.back;
  });
say("## Coming and going");
say();
say("Tanks only, over days " + (SETTLE + 1) + " to " + DAYS.end + (REHEARSAL ? " (in a rehearsal shorter than that, no days at all)" : "") + ". Days on which a tank has no body in it are left out. Each cell: days with " + MANY + " hunters or more · days with " + FEW + " or fewer · separate spells of " + MANY + " or more · whether a day of the second kind lies between two days of the first (came, went and came again) · the lowest and the highest daily median mouth · the middle daily median mouth over the days of the first kind, and over the days of the second. A tank **makes** hunters if it has " + SPELL + " days or more of the first kind. It has them **in waves** if it also has " + SPELL + " or more of the second and they came, went and came again.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
PLANNED.forEach((seed, i) =>
  say(
    "| " +
      seed +
      " | " +
      JOBS.map((arm) => {
        const t = tides(arm)[i];
        return !t ? "missing" : !t.days ? "–" : t.up + " · " + t.down + " · " + t.spells + " · " + (t.back ? "yes" : "no") + " · " + t.low + " to " + t.high + " · " + dash(t.wide) + " and " + dash(t.thin);
      }).join(" | ") +
      " |",
  ),
);
say();
say("| Arm | Tanks that make hunters | Tanks that have them in waves |");
say("|---|---|---|");
for (const arm of JOBS) say("| `" + arm + "` | " + makes(arm).length + " of " + N + " | " + waves(arm).length + " of " + N + " |");
say();

// ---- Names.
const Q = Object.fromEntries(JOBS.map((a) => [a, tally(a, "Q")]));
const H = Object.fromEntries(JOBS.map((a) => [a, tally(a, "H")]));
// The first gate: no held number moved, in any arm, tank or copy, and the
// mouth did move in `mirror` (so the arm was not `still` by another name).
const leaks = sum(JOBS.map((a) => sum(PLANNED.map((s) => strayed(a, s)))));
// Children that differ from their parent, born in a copy, where nothing mutates.
const bred = sum(JOBS.map((a) => sum(PLANNED.map((s) => sum(got(a, s, true)?.l.unlike ?? [])))));
// On some day of the run, a body whose mouth is not the founders'. Read over
// every day, so a tank that later emptied still counts.
const moved = PLANNED.filter((s) => got("mirror", s, false)?.l.wander.some((n) => n > 0));
const stops = leaks === 0 && bred === 0 && moved.length === N;
// The second gate, for anything said about the mouth: the tank where
// everything may change kept hunters and sippers, as it did in round 10.
const reference = Q.narrow >= 5;
// "A hunter is a kind" and "a stage" are read in the copies, where a child
// is an exact copy of its parent, of the seeds of an arm that have H.
const lineage = (arm: string) => {
  const withH = PLANNED.filter((s) => pair(arm, s)?.H);
  const parentsOf = (s: number) => got(arm, s, true)!.l.parents;
  // Kind needs hunters and sippers of known parentage; stage reads hunters only.
  const forKind = withH.filter((s) => parentsOf(s)[1] > 0 && parentsOf(s)[3] > 0),
    forStage = withH.filter((s) => parentsOf(s)[1] > 0);
  const kinds = forKind.filter((s) => 5 * parentsOf(s)[0] >= 4 * parentsOf(s)[1] && 5 * parentsOf(s)[2] <= parentsOf(s)[3]),
    stages = forStage.filter((s) => 2 * parentsOf(s)[0] < parentsOf(s)[1]);
  return { withH, forKind, forStage, kinds, stages };
};
const L = { mirror: lineage("mirror"), narrow: lineage("narrow") };
// Swallowing in `locked` under half of `narrow`'s, seed by seed, in the living tanks.
const quiet = PLANNED.filter((s) => {
  const a = got("narrow", s, false),
    b = got("locked", s, false);
  // A tank with no body in its window has no rate, and is not counted as quiet.
  return a && b && Number.isFinite(a.c.rate) && Number.isFinite(b.c.rate) && 2 * b.c.rate < a.c.rate;
});
const quieter = quiet.length;
// The most hunters on any one day of a `locked` tank's run.
const peaks = PLANNED.map((s) => {
  const x = got("locked", s, false);
  return x ? Math.max(...x.l.ways.map((d) => d[0])) : -1;
});
const made = makes("mirror").length >= 5,
  inWaves = waves("mirror").length >= 5 && waves("narrow").length <= 2,
  enough = reference && Q.mirror >= 5 && Q.narrow - Q.mirror <= 2,
  notEnough = reference && Q.mirror <= 2,
  against = H.locked >= 3,
  repeats = reference && !against && Q.locked <= 2 && quieter >= 6;
const gate = (b: boolean) => (!official ? unnamed : b ? "**yes**" : "**no**");
const yes = (b: boolean, needsReference = true) => (!official ? unnamed : !stops ? "not called: the stops did not hold" : needsReference && !reference ? "not called: the reference did not hold" : b ? "**yes**" : "no");
say("## What the plan calls it");
say();
say("| Name | Met | What it rests on |");
say("|---|---|---|");
say("| The stops held | " + gate(stops) + " | " + leaks + " bodies found with a held number moved, over every day's end and every birth of every tank and copy; " + bred + " children born in a copy that differ from their parent; on some day a mouth that is not the founders' in " + moved.length + " of " + N + " `mirror` tanks |");
say("| The reference holds | " + (!official ? unnamed : !stops ? "not called: the stops did not hold" : reference ? "**yes**" : "**no**") + " | Q in " + Q.narrow + " of " + N + " `narrow` |");
say("| The mouth alone makes hunters | " + yes(made, false) + " | " + makes("mirror").length + " of " + N + " `mirror` tanks with " + SPELL + " days or more of " + MANY + " hunters after day " + SETTLE + " (`locked`: " + makes("locked").length + ", `narrow`: " + makes("narrow").length + ") |");
say("| The mouth alone keeps both ways of living | " + yes(enough) + " | Q in " + Q.mirror + " of " + N + " `mirror`, " + Q.narrow + " of " + N + " `narrow` |");
say("| The mouth alone does not keep them | " + yes(notEnough) + " | Q in " + Q.mirror + " of " + N + " `mirror` (H in " + H.mirror + ") |");
say("| With only the mouth free, hunters come in waves | " + yes(inWaves, false) + " | waves in " + waves("mirror").length + " of " + N + " `mirror` tanks and " + waves("narrow").length + " of " + N + " `narrow` |");
say("| Round 10's \"the mouth is needed\" repeats | " + yes(repeats) + " | Q in " + Q.locked + " of " + N + " `locked` and H in " + H.locked + "; swallowing in `locked` under half of `narrow`'s on " + quieter + " of " + N + " seeds |");
say("| Counts against round 10's reading | " + yes(against, false) + " | H in " + H.locked + " of " + N + " `locked` (Q in " + Q.locked + "); the most hunters on any one day, tank by tank: " + peaks.join(", ") + " |");
// Kind and stage are read inside one arm, so they need the stops and not the reference.
const within = official && stops;
const short = (arm: string, v: number[], what: string) => "not called: " + v.length + " `" + arm + "` seeds with H and with " + what + " of known parentage in the copy, 6 needed";
for (const arm of ["mirror", "narrow"] as const) {
  const l = L[arm];
  say("| In `" + arm + "`, a hunter is a kind | " + (within && l.forKind.length < 6 ? short(arm, l.forKind, "hunters and sippers") : yes(l.kinds.length >= 6, false)) + " | in " + l.kinds.length + " of " + l.forKind.length + " such copies, four fifths of hunters and at most a fifth of sippers had a hunter for a parent |");
  say("| In `" + arm + "`, a hunter is a stage of life | " + (within && l.forStage.length < 6 ? short(arm, l.forStage, "hunters") : yes(l.stages.length >= 6, false)) + " | in " + l.stages.length + " of " + l.forStage.length + " such copies, fewer than half of hunters had a hunter for a parent |");
}
say();
say("The seeds behind those rows, worked out on the unrounded numbers:");
say();
for (const arm of ["mirror", "narrow"] as const) {
  say("- `" + arm + "` seeds with H: " + list(L[arm].withH) + ". Of those, copies that meet the lines for a kind: " + list(L[arm].kinds) + ". For a stage: " + list(L[arm].stages) + ".");
}
say("- Seeds on which swallowing in `locked` is under half of `narrow`'s: " + list(quiet) + ".");
say("- `mirror` tanks in which, on some day, a body's mouth is not the founders': " + list(moved) + ".");
say("- `mirror` tanks that make hunters: " + list(makes("mirror")) + ". In waves: " + list(waves("mirror")) + ". `narrow` tanks with hunters in waves: " + list(waves("narrow")) + ".");
say();
if (official && stops && !reference) {
  say("The reference did not hold on these seeds: Q in " + Q.narrow + " of " + N + " `narrow` tanks. Nothing that compares an arm's Q with `narrow`'s is named. The rows that do not need it stand.");
  say();
}
if (official && stops && reference && !enough && !notEnough) {
  say("Q in " + Q.mirror + " of " + N + " `mirror` tanks, against " + Q.narrow + " of " + N + " `narrow`: between the plan's two lines. Whether the mouth alone keeps both ways of living is not settled by eight tanks.");
  say();
}

// ---- The page.
say("## What the page says, by the plan's rule");
say();
if (!official) say(unnamed + ".");
else if (!stops) say("Nothing: the stops did not hold.");
else {
  const first = PLANNED.find((s) => pair("mirror", s)?.Q) ?? PLANNED[0];
  const words =
    (made ? "The mouth alone makes hunters" + (inWaves ? ", in waves. " : ". ") : "The mouth alone made hunters that lasted a month in " + makes("mirror").length + " of " + N + " tanks. ") +
    (!reference ? "Whether it keeps them is not said: the reference did not hold (Q in " + Q.narrow + " of " + N + " `narrow`)." : enough ? "It keeps both ways of living." : notEnough ? "It does not keep them." : "Whether it keeps them is not settled by eight tanks.") +
    (against ? " `locked` counts against round 10's reading." : "");
  say("**" + words + "** The mirror tank the page links to is seed " + first + (pair("mirror", first)?.Q ? ", the lowest-numbered `mirror` seed with Q" : ", the lowest-numbered seed: no `mirror` tank has Q") + ". The page still opens on Kin's own tank.");
}
say();
// ---- Forecasts.
say("## The forecasts");
say();
if (!official) say(unnamed + ".");
else {
  const gone = (a: string) => PLANNED.filter((s) => (got(a, s, false)?.l.empty ?? 0) > 0 || (got(a, s, true)?.l.empty ?? 0) > 0).length;
  const row = (n: string, f: string, p: string, ok: boolean) => say("| " + n + " | " + f + " | " + p + " | " + (ok ? "held" : "**failed**") + " |");
  // A tank with no day with a body in it after day SETTLE has no median mouth to swing.
  const swings = tides("mirror").filter((t) => t && t.days > 0 && t.low <= 9 && t.high >= 11).length;
  const copies = PLANNED.filter((s) => got("mirror", s, true)?.c.hunters).length;
  if (!stops) {
    say("The stops did not hold, so the arms are not what the plan says and forecasts 1 to 7 are not read. Forecast 8 does not depend on them.");
    say();
  }
  say("| | Forecast | Panel | |");
  say("|---|---|---|---|");
  if (stops) seven();
  row("8", "No tank and no copy is empty at day " + DAYS.end, JOBS.map((a) => gone(a) + " `" + a + "`").join(", "), JOBS.every((a) => gone(a) === 0));
  function seven() {
    row("1", "Q in at least 5 of 8 `narrow` tanks", Q.narrow + " of 8", Q.narrow >= 5);
    row("2", "At least 6 of 8 `mirror` tanks make hunters", makes("mirror").length + " of 8", makes("mirror").length >= 6);
    row("3", "Q in at most 2 of 8 `mirror` tanks", Q.mirror + " of 8", Q.mirror <= 2);
    row("4", "Hunters come in waves in at least 5 of 8 `mirror` tanks and at most 2 of 8 `narrow` tanks", waves("mirror").length + " of 8 `mirror`, " + waves("narrow").length + " of 8 `narrow`", waves("mirror").length >= 5 && waves("narrow").length <= 2);
    row("5", "Q in at most 2 of 8 `locked` tanks, swallowing there under half of `narrow`'s on at least 6 of 8 seeds, and no `locked` tank makes hunters", Q.locked + " of 8; " + quieter + " of 8 seeds; " + makes("locked").length + " make hunters", Q.locked <= 2 && quieter >= 6 && makes("locked").length === 0);
    row("6", "In at least 5 of 8 `mirror` tanks the daily median mouth is 9 or less on some day after day " + SETTLE + " and 11 or more on another", swings + " of 8", swings >= 5);
    row("7", "In at least 5 of 8 `mirror` copies, where nothing mutates, there are ten hunters on every day of the window", copies + " of 8", copies >= 5);
  }
}
console.log(out.join("\n"));
