// Round 7 tables, from the panel file. Every count the plan names is worked
// out here and nowhere else.
//   deno run --no-lock --allow-read docs/emergence/rounds/07/analyze.ts docs/emergence/rounds/07/panel.jsonl > docs/emergence/rounds/07/tables.md
type Line = {
  arm: string; seed: number; rehearsal: boolean; from: number; to: number; window: number; empty: number; hash: string; source: string;
  n: number[]; grown: number[]; ways: number[][]; share: number[][]; gshare: number[][]; mock: number[][]; own: number[]; fate: number[][][]; age: number[][][]; waiting: number[][]; born: number[][]; ate: number[][][]; starved: number[][]; kept: number[][];
  top: number[]; mouth: number[][]; adult: number[][]; oil: number[]; loose: number[];
  held: Record<string, { mouths: number[]; adults: number[]; ups: number[] }>; meals: Record<string, number[][]>;
};
const lines: Line[] = Deno.readTextFileSync(Deno.args[0]).trim().split("\n").map((l) => JSON.parse(l));
const TANKS = ["bud", "half", "low", "narrow"];
const arms = [...TANKS, ...TANKS.map((a) => a + "-frozen")].filter((a) => lines.some((l) => l.arm === a));
const of = (arm: string) => lines.filter((l) => l.arm === arm).sort((a, b) => a.seed - b.seed);
const W = lines[0].window;
// The index, in a line's daily rows, of a tank day.
const at = (l: Line, day: number) => day - l.from - 1;
// The days of the window that ends on `end`.
const days = (l: Line, end: number) => Array.from({ length: W }, (_, i) => at(l, end - W + 1 + i));
// The median of a histogram whose index is the value: the middle value, or
// the mean of the two middle values. NaN for an empty histogram.
const hmed = (h: number[], first = 0) => {
  const all = h.reduce((a, b) => a + b, 0);
  if (!all) return NaN;
  const rank = (r: number) => {
    let run = 0;
    for (let i = 0; i < h.length; i++) if ((run += h[i]) > r) return i + first;
    return NaN;
  };
  return all % 2 ? rank(all >> 1) : (rank(all / 2 - 1) + rank(all / 2)) / 2;
};
const show = (v: number) => (Number.isNaN(v) ? "–" : String(v));
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + "%" : "–");
const NAME: Record<string, string> = {
  bud: "`bud`: the split is inherited, round 6's founders",
  half: "`half`: the control for `bud`, the split stays even (round 6's `bask`)",
  low: "`low`: the split is inherited, founders with a mouth of 6 and a share of 2",
  narrow: "`narrow`: the control for `low`, founders with a mouth of 6, the split stays even",
  "bud-frozen": "`bud-frozen`: copies of `bud` from the fork day, mutation off",
  "half-frozen": "`half-frozen`: copies of `half` from the fork day, mutation off",
  "low-frozen": "`low-frozen`: copies of `low` from the fork day, mutation off",
  "narrow-frozen": "`narrow-frozen`: copies of `narrow` from the fork day, mutation off",
};
const FATES = ["swallowed by its parent", "swallowed by another", "starved", "divided"];
const SIZES = ["1 unit", "2 to 3", "4 to 7", "8 to 15", "16 or more"];
// Bodies born at 1 to 3 units in a set of tanks over every day they ran, and
// what became of them. A copy's count leaves out young born before the fork.
const whole = (L: Line[]) => ({
  born: sum(L.map((l) => sum(l.born.map((d) => d[0] + d[1])))),
  fate: [0, 1, 2, 3].map((x) => sum(L.map((l) => sum(l.fate.map((d) => d[0][x] + d[1][x]))))),
  waiting: sum(L.map((l) => l.waiting[l.waiting.length - 1][0] + l.waiting[l.waiting.length - 1][1])),
});

// The plan's counts for one tank over the window that ends on `end`.
function counts(l: Line, end: number) {
  const d = days(l, end);
  const last = at(l, end);
  const least = (k: number) => Math.min(...d.map((i) => l.ways[i][k]));
  const small = Math.min(...d.map((i) => l.gshare[i][0] + l.gshare[i][1] + l.gshare[i][2] + l.gshare[i][3]));
  const m = l.meals[end];
  // Check 1: the median body swallowed by grown mouths of 32 or less is under half the median swallowed by wider ones.
  const narrowMeal = hmed(m[0]), wideMeal = hmed(m[1]);
  const check1 = sum(m[0]) > 0 && sum(m[1]) > 0 && 2 * narrowMeal < wideMeal; // false when either is NaN
  // Check 2: middle eaters and light-catchers differ by 2 sixteenths or more in median mouth on the last day.
  const check2 = l.ways[last][0] > 0 && l.ways[last][1] > 0 && Math.abs(l.mouth[last][1] - l.mouth[last][0]) >= 2;
  const present = [0, 1, 2].map((k) => least(k) >= 10);
  return {
    alive: l.n[last] > 0, bodies: l.n[last], grown: l.grown[last],
    share: hmed(l.share[last], 1), shares: l.share[last], mock: hmed(l.mock[last], 1), small, c3: small >= 10,
    fate: [0, 1, 2, 3, 4].map((k) => [0, 1, 2, 3].map((f) => sum(d.map((i) => l.fate[i][k][f])))),
    age: [0, 1, 2, 3, 4].map((k) => [0, 1, 2, 3].map((f) => sum(d.map((i) => l.age[i][k][f])))),
    waiting: l.waiting[last], own: sum(d.map((i) => l.own[i])),
    least: [least(0), least(1), least(2)], c4: present[2],
    three: present[0] && present[1] && present[2], check1, check2, narrowMeal, wideMeal, meals: [sum(m[0]), sum(m[1])],
    c5: present[0] && present[1] && present[2] && check1 && check2,
    mouths: l.mouth[last], adults: l.adult[last],
    born: [0, 1, 2, 3, 4].map((k) => sum(d.map((i) => l.born[i][k]))),
    ate: [0, 1].map((w) => [0, 1, 2, 3, 4].map((k) => sum(d.map((i) => l.ate[i][w][k])))),
    starved: [0, 1, 2, 3, 4].map((k) => sum(d.map((i) => l.starved[i][k]))),
    kept: [0, 1, 2, 3].map((k) => sum(d.map((i) => l.kept[i][k]))),
    below: d.filter((i) => 2 * l.top[i] < l.n[i]).length,
    inBodies: pct(l.oil[last], l.oil[last] + l.loose[last]),
  };
}
// First and last tank day with ten grown wide eaters.
const span = (l: Line) => {
  const on = l.ways.map((w, i) => (w[2] >= 10 ? i + l.from + 1 : 0)).filter(Boolean);
  return on.length ? on[0] + " to " + on[on.length - 1] : "never";
};

const out: string[] = [];
const say = (s = "") => out.push(s);
say("# Round 7 · Bud: tables");
say();
say(`Worked out by [analyze.ts](analyze.ts) from [panel.jsonl](panel.jsonl): ${lines.length} tanks${lines.some((l) => l.rehearsal) ? ", A REHEARSAL ON DEVELOPMENT SEEDS" : ""}, source ${[...new Set(lines.map((l) => l.source))].join(", ")}. A window is ${W} days. A grown body is one that has divided. Classes are of grown bodies with 8 units kept: light-catcher (over four fifths from light), middle eater and wide eater (a fifth or more from bodies; grown gape 32 or less, or more).`);
for (const arm of arms) {
  const L = of(arm);
  const end = L[0].to;
  say();
  say(`## ${NAME[arm]} (window: days ${end - W + 1} to ${end})`);
  say();
  say("| Seed | Bodies at the end (grown) | Median share at the end, and of the number that does nothing | Bodies holding each share, 1 to 8 | Fewest grown bodies with share 4 or less in the window | Fewest light-catchers, middle eaters, wide eaters in the window | Days with ten wide eaters | Median body swallowed by grown mouths of 32 or less, and wider (meals) | Median mouth: light-catchers, middle eaters, wide eaters | Three ways with both checks |");
  say("|---|---|---|---|---|---|---|---|---|---|");
  for (const l of L) {
    const c = counts(l, end);
    say(`| ${l.seed} | ${c.bodies} (${c.grown})${l.empty ? ", empty from day " + l.empty : ""} | ${show(c.share)}, ${show(c.mock)} | ${c.shares.join(" ")} | ${c.small} | ${c.least.join(", ")} | ${span(l)} | ${show(c.narrowMeal)}, ${show(c.wideMeal)} (${c.meals.join(", ")}) | ${c.mouths.join(", ")} | ${c.c5 ? "yes" : c.three ? "all three present; check " + (c.check1 ? "" : "1 ") + (c.check2 ? "" : "2 ") + "failed" : "no"} |`);
  }
  say();
  say("| Seed | Born in the window, by size (1, 2–3, 4–7, 8–15, 16+ units) | Swallowed by mouths of 32 or less, by size | Swallowed by wider mouths, by size | Starved, by size | Oil kept: light, scraps, bodies not the eater's own newborns, own newborns | Days with under half the bodies in the top tenth of the water | Matter in bodies at the end | Median adult size: light-catchers, middle eaters, wide eaters |");
  say("|---|---|---|---|---|---|---|---|---|");
  for (const l of L) {
    const c = counts(l, end);
    const all = sum(c.kept);
    say(`| ${l.seed} | ${c.born.join(", ")} | ${c.ate[0].join(", ")} | ${c.ate[1].join(", ")} | ${c.starved.join(", ")} | ${pct(c.kept[2], all)}, ${pct(c.kept[0] + c.kept[1], all)}, ${pct(c.kept[3] - c.own, all)}, ${pct(c.own, all)} | ${c.below} of ${W} | ${c.inBodies} | ${c.adults.join(", ")} |`);
  }
  // What became, in the window, of bodies that had never divided, by size at birth, summed over the arm's tanks.
  say();
  say("What became of bodies that had never divided, counted on the day it happened, in the window, all tanks of the arm together. Ages are means.");
  say();
  say("| Size at birth | " + FATES.map((f) => f[0].toUpperCase() + f.slice(1)).join(" | ") + " | Mean age in days: " + FATES.join(", ") + " | Still waiting at the end |");
  say("|---|---|---|---|---|---|---|");
  for (let k = 0; k < 5; k++) {
    const f = [0, 1, 2, 3].map((x) => sum(L.map((l) => counts(l, end).fate[k][x])));
    const a = [0, 1, 2, 3].map((x) => sum(L.map((l) => counts(l, end).age[k][x])));
    say(`| ${SIZES[k]} | ${f.join(" | ")} | ${[0, 1, 2, 3].map((x) => (f[x] ? (a[x] / f[x] / 960).toFixed(2) : "–")).join(", ")} | ${sum(L.map((l) => counts(l, end).waiting[k]))} |`);
  }
  // Every body born in these tanks at 1 to 3 units, over every day of the run.
  const w = whole(L);
  say();
  say(`Every body born at 1 to 3 units in these tanks, over all their days: ${w.born} born; ${w.fate.map((v, x) => v + " " + FATES[x]).join(", ")}; ${w.waiting} had done none of these on the last day. Of those born, ${pct(w.fate[3], w.born)} divided.`);
}

// The plan's counts.
const tally = (arm: string, end: number, f: (c: ReturnType<typeof counts>) => boolean) => of(arm).filter((l) => l.to >= end && f(counts(l, end))).length;
const N = (arm: string) => of(arm).length;
const END = Math.max(...lines.map((l) => l.to)), MID = Math.min(...lines.map((l) => l.to));
say();
say("## The plan's counts");
say();
say(`| Count | ${arms.map((a) => "`" + a + "`").join(" | ")} |`);
say(`|---|${arms.map(() => "---").join("|")}|`);
const row = (name: string, f: (c: ReturnType<typeof counts>) => boolean) =>
  say(`| ${name} | ${arms.map((a) => tally(a, of(a)[0].to, f) + " of " + N(a)).join(" | ")} |`);
row("1. Alive at the end", (c) => c.alive);
row("2. Median share at the end at or above that of the number that does nothing (an empty tank counts for nothing in these four rows)", (c) => c.share >= c.mock);
row("2. Median share 2 or more above it", (c) => c.share >= c.mock + 2);
row("2. Median share 2 or more below it", (c) => c.share <= c.mock - 2);
row("2. Median share within 1 of it or below", (c) => c.share <= c.mock + 1);
row("3. Ten grown bodies with a share of 4 or less on every day of the window", (c) => c.c3);
row("4. Ten wide eaters on every day of the window", (c) => c.c4);
row("All three classes present on every day of the window (before the checks)", (c) => c.three);
row("5. Three ways, both checks passed", (c) => c.c5);
say();
say(`Each copy beside its own tank, days ${MID - W + 1} to ${MID}. Fewest light-catchers, middle eaters, wide eaters; in brackets, wide eaters on the fork day (day ${of(arms.find((a) => a.endsWith("-frozen")) ?? arms[0])[0].from}).`);
say();
const copied = TANKS.filter((a) => N(a) && N(a + "-frozen"));
say(`| Seed | ${copied.map((a) => "`" + a + "` | `" + a + "-frozen`").join(" | ")} |`);
say(`|---|${copied.map(() => "---|---").join("|")}|`);
const tankOf = (arm: string, seed: number) => of(arm).find((x) => x.seed === seed);
for (const seed of [...new Set(lines.map((l) => l.seed))].sort((a, b) => a - b)) {
  const cells: string[] = [];
  for (const a of copied) {
    const m = tankOf(a, seed), f = tankOf(a + "-frozen", seed);
    cells.push(m ? counts(m, MID).least.join(", ") + (f ? " [" + m.ways[at(m, f.from)][2] + "]" : "") : "–", f ? counts(f, MID).least.join(", ") : "–");
  }
  say(`| ${seed} | ${cells.join(" | ")} |`);
}
say();
say(`| Days ${MID - W + 1} to ${MID} | ${copied.map((a) => "`" + a + "` | `" + a + "-frozen`").join(" | ")} |`);
say(`|---|${copied.map(() => "---|---").join("|")}|`);
type C = ReturnType<typeof counts>;
for (const [name, f] of [["Ten wide eaters every day", (c: C) => c.c4], ["Three ways, both checks passed", (c: C) => c.c5]] as const)
  say(`| ${name} | ${copied.flatMap((a) => [a, a + "-frozen"]).map((a) => tally(a, MID, f) + " of " + N(a)).join(" | ")} |`);

// What the plan calls it. Only a whole panel is named: every arm and every
// copy, the same seeds in each, one row a seed, the same days within an
// arm, and one source.
const want = [...TANKS, ...TANKS.map((a) => a + "-frozen")];
const seeds = JSON.stringify(of("bud").map((l) => l.seed));
const faults: string[] = [];
for (const a of want) {
  const L = of(a);
  if (!L.length) { faults.push("`" + a + "` is missing"); continue; }
  if (JSON.stringify(L.map((l) => l.seed)) !== seeds) faults.push("`" + a + "` does not have one row for each seed of `bud`");
  if (new Set(L.map((l) => l.from + ":" + l.to)).size !== 1) faults.push("`" + a + "` has rows of different lengths");
  if (L[0].from !== (a.endsWith("-frozen") ? of("bud-frozen")[0]?.from : 0)) faults.push("`" + a + "` starts on the wrong day");
}
if (new Set(lines.map((l) => l.source)).size !== 1) faults.push("rows come from more than one source");
if (lines.length !== want.length * of("bud").length) faults.push("there are " + lines.length + " rows, not " + want.length * of("bud").length);
say();
say("## What the plan calls it");
say();
if (faults.length) {
  say("**Not a whole panel, so nothing is named:** " + faults.join("; ") + ".");
  console.log(out.join("\n"));
  Deno.exit(0);
}
const t = (arm: string, end: number, f: (c: C) => boolean) => tally(arm, end, f);
// Seeds where the tank has three ways in its last window and its copy has them in the copy's.
const both = (arm: string) => of(arm).filter((l) => counts(l, END).c5 && (() => { const f = tankOf(arm + "-frozen", l.seed); return !!f && counts(f, MID).c5; })()).length;
const names: [string, boolean, string][] = [];
for (const [arm, control] of [["bud", "half"], ["low", "narrow"]] as const) {
  names.push([`Three ways of living, in \`${arm}\``, both(arm) >= 4 && t(control, END, (c) => c.c5) <= 1,
    `count 5 in the tank and in its copy: ${both(arm)} seeds; in \`${control}\`: ${t(control, END, (c) => c.c5)}`]);
}
names.push(
  ["Eaters kept", t("bud", END, (c) => c.c4) - t("half", END, (c) => c.c4) >= 3, `count 4: \`bud\` ${t("bud", END, (c) => c.c4)}, \`half\` ${t("half", END, (c) => c.c4)}`],
  ["The tank keeps the even split", t("bud", END, (c) => c.share >= c.mock) >= 6 && t("low", END, (c) => c.share >= c.mock + 2) >= 6,
    `median share at or above the number that does nothing in \`bud\`: ${t("bud", END, (c) => c.share >= c.mock)}; 2 or more above it in \`low\`: ${t("low", END, (c) => c.share >= c.mock + 2)}`],
  ["Small young take over", t("bud", END, (c) => c.share <= c.mock - 2) >= 6, `median share 2 or more below the number that does nothing in \`bud\`: ${t("bud", END, (c) => c.share <= c.mock - 2)}`],
  ["Small young last where a parent cannot swallow them", t("low", END, (c) => c.share <= c.mock + 1) >= 6 && t("low", END, (c) => c.c3) >= 6,
    `in \`low\`: median share within 1 of the number that does nothing or below, ${t("low", END, (c) => c.share <= c.mock + 1)}; count 3, ${t("low", END, (c) => c.c3)}`],
  ["Bask loses its eaters by evolving", t("half-frozen", MID, (c) => c.c4) >= 6 && t("half", MID, (c) => c.c4) <= 2,
    `wide eaters through the window: \`half-frozen\` ${t("half-frozen", MID, (c) => c.c4)}, \`half\` on the same days ${t("half", MID, (c) => c.c4)}`],
  ["Bask loses its eaters without evolving", t("half-frozen", MID, (c) => c.c4) <= 2, `wide eaters through the window: \`half-frozen\` ${t("half-frozen", MID, (c) => c.c4)}`],
);
say("| Name | Met | The counts it rests on (tanks of " + N("bud") + ") |");
say("|---|---|---|");
for (const [name, met, why] of names) say(`| ${name} | ${met ? "**yes**" : "no"} | ${why} |`);
const w8 = whole(of("low"));
say();
say(`Forecast 8, bodies born at 1 to 3 units in \`low\` over all 800 days: ${w8.born} born, ${w8.fate[3]} divided (${pct(w8.fate[3], w8.born)}), ${w8.fate[0]} swallowed by their parent, ${w8.fate[1]} swallowed by another, ${w8.fate[2]} starved, ${w8.waiting} had done none of these on the last day.`);
console.log(out.join("\n"));
