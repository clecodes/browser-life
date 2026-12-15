// Round 9 tables, from the panel file. Counts and names are PLAN.md's.
//   deno run --no-lock --allow-read docs/emergence/rounds/09/analyze.ts docs/emergence/rounds/09/panel.jsonl > docs/emergence/rounds/09/tables.md
//   deno run --no-lock --allow-read docs/emergence/rounds/09/analyze.ts out.jsonl --rehearsal
import { ARMS, JOBS, mid } from "./run.ts";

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
  height: number;
  empty: number;
  hash: string;
  forkHash: string;
  n: number[];
  ways: number[][];
  wideHunters: number[];
  thirds: number[][];
  oils: number[][];
  adults: number[][];
  up: number[][];
  kills: number[];
  heights: number[][];
  kept: number[][];
  own: number[];
  mouth: number[];
  adult: number[];
};
const [file, flag] = Deno.args;
const REHEARSAL = flag === "--rehearsal";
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
if (sources.some((s) => s.includes("+changed") || s === "unknown")) problems.push("source is not a clean commit");
if (lines.some((l) => l.rehearsal !== REHEARSAL)) problems.push(REHEARSAL ? "lines that are not a rehearsal's" : "rehearsal lines in a panel");
if (!REHEARSAL && (seeds.length !== 8 || seeds.some((s, i) => s !== 901 + i))) problems.push("seeds are not 901 to 908");
for (const arm of JOBS)
  for (const seed of seeds)
    for (const copy of [false, true]) {
      const v = at(arm, seed, copy);
      if (v.length !== 1) problems.push(arm + " " + seed + (copy ? " copy" : "") + ": " + v.length + " lines");
    }
for (const arm of JOBS)
  for (const seed of seeds) {
    const [t] = at(arm, seed, false),
      [c] = at(arm, seed, true);
    if (t && c && t.forkHash !== c.forkHash) problems.push(arm + " " + seed + ": the copy is not of this tank");
    for (const l of [t, c]) if (l && l.n.length !== l.to - l.from) problems.push(arm + " " + seed + ": days missing");
  }
if (lines.some((l) => !JOBS.includes(l.arm))) problems.push("an arm the plan does not have");
const whole = problems.length === 0;

// ---- Counts for one tank or copy, over the window.
const TEN = 10;
type Counts = {
  least: number[]; // the fewest hunters, light-catchers, sippers, mixed on any day of the window
  hunters: boolean; // ten hunters on every day
  light: boolean; // ten light-catchers on every day
  sip: boolean; // ten sippers on every day
  shares: number[]; // median share of bodies in the top, middle and bottom third
  oilRatio: number; // median over days of (median oil in the bottom third) / (median oil in the top third); a day with an empty third counts as 0
  adultRatio: number; // the same for inherited adult size
  heights: number[]; // median over days of each way's median height, as a share of the water's height; -1 where it never had a body
  from: number[]; // where the oil kept in the window came from, in hundredths: particles, scraps, light, bodies not own young
  kills: number; // bodies swallowed that were not the eater's own young, per hundred body-days of the window
  up: number[]; // median inherited weight on up on the last day: hunters, everyone else; -99 for none
  wideShare: number; // of hunters on the last day, the share with a gape too wide for a particle; -1 for none
  n: number;
  mouth: number;
  adult: number;
  empty: number;
};
function counts(l: Line): Counts {
  const days = l.n.length,
    w = Math.min(l.window, days),
    lo = days - w;
  const span = <V>(v: V[]) => v.slice(lo);
  const ways = span(l.ways),
    n = span(l.n);
  const least = [0, 1, 2, 3].map((k) => Math.min(...ways.map((d) => d[k])));
  const shares = [0, 1, 2].map((k) => mid(span(l.thirds).map((d, i) => (n[i] ? d[k] / n[i] : 0))));
  const ratio = (v: number[][]) => mid(span(v).map(([top, bottom]) => (top > 0 && bottom > 0 ? bottom / top : 0)));
  const heights = [0, 1, 2, 3].map((k) => {
    const v = span(l.heights)
      .map((d) => d[k])
      .filter((y) => y >= 0);
    return v.length ? mid(v) / l.height : -1;
  });
  const sum = [0, 1, 2, 3].map((k) => span(l.kept).reduce((a, d) => a + d[k], 0));
  sum[3] -= span(l.own).reduce((a, b) => a + b, 0);
  const total = sum.reduce((a, b) => a + b, 0);
  const bodyDays = n.reduce((a, b) => a + b, 0);
  const last = l.ways[days - 1][0];
  return {
    least,
    hunters: least[0] >= TEN,
    light: least[1] >= TEN,
    sip: least[2] >= TEN,
    shares,
    oilRatio: ratio(l.oils),
    adultRatio: ratio(l.adults),
    heights,
    from: sum.map((v) => (total ? Math.round((100 * v) / total) : 0)),
    kills: bodyDays ? (100 * span(l.kills).reduce((a, b) => a + b, 0)) / bodyDays : 0,
    up: l.up[days - 1],
    wideShare: last ? l.wideHunters[days - 1] / last : -1,
    n: l.n[days - 1],
    mouth: l.mouth[days - 1],
    adult: l.adult[days - 1],
    empty: l.empty,
  };
}
const C = new Map<string, Counts>();
for (const l of lines) C.set(l.arm + " " + l.seed + " " + l.copy, counts(l));
const get = (arm: string, seed: number, copy: boolean) => C.get(arm + " " + seed + " " + copy);
const pct = (x: number) => (x < 0 ? "–" : Math.round(100 * x) + "%");
// The plan's counts for one seed of an arm: each needs the tank and its copy.
const both = (arm: string, seed: number, f: (c: Counts) => boolean) => {
  const t = get(arm, seed, false),
    c = get(arm, seed, true);
  return !!t && !!c && f(t) && f(c);
};
const hasH = (arm: string, seed: number) => both(arm, seed, (c) => c.hunters);
// Two ways kept: the hunters, and one specialist way that is the same in the tank and in the copy.
const hasQ = (arm: string, seed: number) => both(arm, seed, (c) => c.hunters && c.light) || both(arm, seed, (c) => c.hunters && c.sip);
const hasL = (arm: string, seed: number) => both(arm, seed, (c) => c.hunters && c.light);
const hasT = (arm: string, seed: number) => both(arm, seed, (c) => c.hunters && c.light && c.sip);
const count = (arm: string, f: (arm: string, seed: number) => boolean) => seeds.filter((s) => f(arm, s)).length;
const H_ = (arm: string) => count(arm, hasH);
const Q = (arm: string) => count(arm, hasQ);
const L_ = (arm: string) => count(arm, hasL);
const T3 = (arm: string) => count(arm, hasT);
const emptyN = (arm: string) => seeds.filter((s) => (get(arm, s, false)?.empty ?? 0) > 0).length;
// The hunters moved down on a seed: their height in the deep tank is lower
// than in the plain tank by a quarter of the water's height or more. A seed
// where either tank had no hunters in the window is not counted as moved.
const moved = (deep: string, plain: string, seed: number) => {
  const d = get(deep, seed, false)?.heights[0] ?? -1,
    p = get(plain, seed, false)?.heights[0] ?? -1;
  return d >= 0 && p >= 0 && p - d >= 0.25;
};
const movedN = (deep: string, plain: string) => seeds.filter((s) => moved(deep, plain, s)).length;
const N = seeds.length;
const pairs: [string, string, string][] = [
  ["veer-deep", "veer", "Veer's world"],
  ["sun-deep", "sun", "plants and light"],
];

say("# Round 9 · Deep: tables");
say();
say(
  `Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): ${lines.length} lines, source ${sources.join(", ") || "none"}. Each tank runs to day ${lines[0]?.to ?? "?"} and is copied on day ${lines[0]?.fork ?? "?"} with mutation off. The window is the last ${lines[0]?.window ?? "?"} days. A grown body is one that has divided; its way of living is read from what it has kept in its own life, with 8 units or more kept: a hunter has a fifth or more from bodies other than its own young, a light-catcher more than four fifths from light, a sipper more than four fifths from particles and scraps, and any other is mixed.`,
);
say();
if (!whole) {
  say("**Not a whole panel, so nothing is named.** " + problems.slice(0, 12).join("; ") + (problems.length > 12 ? "; and " + (problems.length - 12) + " more" : "") + ".");
  say();
}
if (failed.length) {
  say("Failed jobs set aside: " + failed.map((f) => JSON.stringify(f).slice(0, 120)).join("; "));
  say();
}

say("## Ways of living, tank by tank");
say();
say("Each cell: the fewest hunters · light-catchers · sippers · mixed on any day of the window, in the tank, then the same in its copy with mutation off. **Bold** where count Q holds: ten hunters, and ten of the same one specialist way, on every day in the tank and in the copy. *Italic* where only H holds: ten hunters on every day in both.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
for (const s of seeds)
  say(
    "| " +
      s +
      " | " +
      JOBS.map((a) => {
        const t = get(a, s, false),
          c = get(a, s, true);
        if (!t || !c) return "missing";
        const cell = t.least.join(" · ") + " ; " + c.least.join(" · ");
        return hasQ(a, s) ? "**" + cell + "**" : hasH(a, s) ? "*" + cell + "*" : cell;
      }).join(" | ") +
      " |",
  );
say();

say("## The counts by arm");
say();
say("Every count needs the tank and its copy.");
say();
say("| Arm | Light | Lift | H: hunters kept | Q: two ways kept | L: hunters beside light-catchers | T: three ways | Empty by the end |");
say("|---|---|---|---|---|---|---|---|");
for (const a of JOBS) say(`| \`${a}\` | ${ARMS[a].arm === "both" ? "yes" : "no"} | ${ARMS[a].sink ? "falls with size" : "16 for all"} | ${H_(a)} of ${N} | ${Q(a)} of ${N} | ${L_(a)} of ${N} | ${T3(a)} of ${N} | ${emptyN(a)} of ${N} |`);
say();
say("Seeds where one arm of a pair has H and the other does not:");
say();
for (const [x, y] of [...pairs.map(([d, p]) => [d, p]), ["sun", "veer"], ["sun-deep", "veer-deep"]]) {
  const only = (a: string, b: string) => seeds.filter((s) => hasH(a, s) && !hasH(b, s));
  say(`- \`${x}\` and not \`${y}\`: ${only(x, y).join(", ") || "none"}. \`${y}\` and not \`${x}\`: ${only(y, x).join(", ") || "none"}.`);
}
say();

say("## Where the hunters are");
say();
say("Tanks only. Each cell: the median over the window of the median height of hunters, light-catchers and sippers, as a share of the water's height, 0% the sand and 100% the surface (– where there were none) · the share of bodies in the top, middle and bottom third of the water. The last columns say whether the hunters moved down by a quarter of the height or more.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " | Moved down, Veer's world | Moved down, plants and light |");
say("|---|" + JOBS.map(() => "---").join("|") + "|---|---|");
for (const s of seeds)
  say(
    "| " +
      s +
      " | " +
      JOBS.map((a) => {
        const t = get(a, s, false);
        if (!t) return "missing";
        return t.heights.slice(0, 3).map(pct).join(", ") + " · " + t.shares.map(pct).join(", ");
      }).join(" | ") +
      " | " +
      pairs.map(([d, p]) => (moved(d, p, s) ? "yes" : "no")).join(" | ") +
      " |",
  );
say();

say("## Checks that the rule acts");
say();
say("Tanks only. Not counts and not named. Each cell: the bottom third's median oil over the top third's (median over the window) · the same for inherited adult size · the median inherited weight on up on the last day, of hunters and of everyone else (– where there were none).");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
const upOf = (v: number) => (v === -99 ? "–" : String(v));
for (const s of seeds)
  say(
    "| " +
      s +
      " | " +
      JOBS.map((a) => {
        const t = get(a, s, false);
        if (!t) return "missing";
        return t.oilRatio.toFixed(2) + " · " + t.adultRatio.toFixed(2) + " · " + t.up.map(upOf).join(", ");
      }).join(" | ") +
      " |",
  );
say();

say("## What the tanks live on, and who is in them on the last day");
say();
say("Tanks only. Each cell: the oil kept over the window from particles, scraps, light and bodies not a body's own young · bodies swallowed that were not the eater's own young, per hundred body-days · bodies on the last day · median mouth · median adult size · the share of the last day's hunters whose gape is too wide for a particle.");
say();
say("| Seed | " + JOBS.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|" + JOBS.map(() => "---").join("|") + "|");
for (const s of seeds)
  say(
    "| " +
      s +
      " | " +
      JOBS.map((a) => {
        const t = get(a, s, false);
        if (!t) return "missing";
        return t.from.map((v) => v + "%").join(", ") + " · " + t.kills.toFixed(1) + " · " + t.n + " · " + t.mouth + " · " + t.adult + " · " + pct(t.wideShare);
      }).join(" | ") +
      " |",
  );
say();

// ---- Names. Given only on a whole panel.
const name = (met: boolean) => (whole ? (met ? "**yes**" : "no") : "not called: the panel is not whole");
const h = Object.fromEntries(JOBS.map((a) => [a, H_(a)]));
say("## What the plan calls it");
say();
say("| Name | Met | What it rests on |");
say("|---|---|---|");
say(`| Veer holds | ${name(Q("veer") >= 6)} | Q in ${Q("veer")} of ${N} \`veer\` |`);
say(`| Light erodes the hunters | ${name(h.sun <= 2 && h.veer >= 5)} | H in ${h.sun} of ${N} \`sun\`, ${h.veer} of ${N} \`veer\` |`);
say(`| Light joins without loss | ${name(h.sun >= 5 && h.veer - h.sun <= 2)} | H in ${h.sun} of ${N} \`sun\`, ${h.veer} of ${N} \`veer\` |`);
say(`| The falling lift raises the tanks that keep hunters, in the light | ${name(h["sun-deep"] >= 5 && h["sun-deep"] - h.sun >= 3)} | H in ${h["sun-deep"]} of ${N} \`sun-deep\`, ${h.sun} of ${N} \`sun\` |`);
for (const [deep, plain, label] of pairs) say(`| The falling lift costs hunters, in ${label} | ${name(h[plain] - h[deep] >= 3)} | H in ${h[deep]} of ${N} \`${deep}\`, ${h[plain]} of ${N} \`${plain}\` |`);
for (const [deep, plain, label] of pairs) say(`| The falling lift moves the hunters down, in ${label} | ${name(movedN(deep, plain) >= 6)} | moved down on ${movedN(deep, plain)} of ${N} seeds |`);
say(`| Hunters beside light-catchers | ${name(L_("sun") >= 5 || L_("sun-deep") >= 5)} | L in ${L_("sun")} of ${N} \`sun\`, ${L_("sun-deep")} of ${N} \`sun-deep\` |`);
say(`| Three ways of living | ${name(JOBS.some((a) => T3(a) >= 5))} | T in ${JOBS.map((a) => T3(a) + " `" + a + "`").join(", ")} |`);
for (const [deep, , label] of pairs) say(`| Sinking kills, in ${label} | ${name(emptyN(deep) >= 3)} | ${emptyN(deep)} of ${N} \`${deep}\` tanks empty |`);
say();

// ---- The base for round 10, by the plan's three rules.
say("## The base for round 10, by the plan's rule");
say();
const earns = (a: string) => h[a] >= 5 && h.veer - h[a] <= 2 && L_(a) >= 3;
let base = "";
const why: string[] = [];
if (h.veer < 5) {
  const best = Math.max(...JOBS.map((a) => h[a]));
  base = ["veer", "veer-deep", "sun", "sun-deep"].find((a) => h[a] === best) ?? "veer";
  why.push(`Rule 3: \`veer\` has H in ${h.veer} of ${N}, under 5. The arm with the highest H is \`${base}\` (${best}), ties to the arm with fewer rules. The tank every seat staked on did not hold.`);
} else {
  const sun = earns("sun"),
    deep = earns("sun-deep");
  why.push(
    `Rule 1: \`sun\` ${sun ? "earns" : "does not earn"} light its place (H ${h.sun}, L ${L_("sun")}); \`sun-deep\` ${deep ? "earns" : "does not earn"} it (H ${h["sun-deep"]}, L ${L_("sun-deep")}). \`veer\` has H ${h.veer}. A sun arm needs H of at least 5, no more than 2 below \`veer\`, and L of at least 3.`,
  );
  if (sun || deep) {
    // Both: the higher L, a tie to the arm with one rule fewer.
    base = sun && deep ? (L_("sun-deep") > L_("sun") ? "sun-deep" : "sun") : sun ? "sun" : "sun-deep";
  } else {
    const harmless = h.veer - h["veer-deep"] <= 2,
      seen = movedN("veer-deep", "veer") >= 6,
      better = h["veer-deep"] - h.veer >= 3;
    const joins = (harmless && seen) || better;
    why.push(
      `Rule 2: the falling lift ${joins ? "joins" : "does not join"} Veer's world. H in \`veer-deep\` ${h["veer-deep"]} against \`veer\` ${h.veer}; the hunters moved down on ${movedN("veer-deep", "veer")} of ${N} seeds (6 needed).`,
    );
    base = joins ? "veer-deep" : "veer";
  }
}
say(whole ? `**\`${base}\`.**` : `Not chosen: the panel is not whole. On these lines the rule would give \`${base}\`.`);
say();
for (const w of why) say("- " + w);
say();

// ---- Forecasts.
say("## The forecasts");
say();
say("| | Forecast | Panel | |");
say("|---|---|---|---|");
const held = (b: boolean) => (whole ? (b ? "held" : "**failed**") : "not called");
say(`| 1 | Q in at least 6 of 8 \`veer\` tanks | ${Q("veer")} of ${N} | ${held(Q("veer") >= 6)} |`);
say(`| 2 | H in at most 2 of 8 \`sun\` tanks | ${h.sun} of ${N} | ${held(h.sun <= 2)} |`);
say(`| 3 | H in \`sun-deep\` no more than 2 above \`sun\` | ${h["sun-deep"]} and ${h.sun} | ${held(h["sun-deep"] - h.sun <= 2)} |`);
say(`| 4 | H in \`veer-deep\` within 2 of \`veer\` | ${h["veer-deep"]} and ${h.veer} | ${held(Math.abs(h["veer-deep"] - h.veer) <= 2)} |`);
say(`| 5 | The hunters moved down on at least 6 of 8 seeds in Veer's world | ${movedN("veer-deep", "veer")} of ${N} | ${held(movedN("veer-deep", "veer") >= 6)} |`);
say(`| 6 | No tank empty at the end | ${JOBS.map((a) => emptyN(a)).reduce((a, b) => a + b, 0)} empty | ${held(JOBS.every((a) => emptyN(a) === 0))} |`);
say(`| 7 | T in no tank, and L in at most 2 tanks of either sun arm | T: ${JOBS.map((a) => T3(a) + " \`" + a + "\`").join(", ")}; L: ${L_("sun")} \`sun\`, ${L_("sun-deep")} \`sun-deep\` | ${held(JOBS.every((a) => T3(a) === 0) && L_("sun") <= 2 && L_("sun-deep") <= 2)} |`);
console.log(out.join("\n"));
