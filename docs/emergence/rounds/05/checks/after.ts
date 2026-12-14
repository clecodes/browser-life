// Looks made AFTER the tables were read. Nothing here was planned, nothing
// here is a claim, and every number comes from the panel file as it stands.
// Written and committed before it was run.
//   deno run --no-lock --allow-read docs/emergence/rounds/05/checks/after.ts docs/emergence/rounds/05/panel.jsonl > docs/emergence/rounds/05/checks/after.md
// What is asked, each because of something in tables.md:
//   A. When the large-mouthed form went, arm by arm (the tables say `cling` lost it in 12 of 12).
//   B. How large-mouthed bodies died and how often they were bitten, to day 400.
//   C. How many large-mouthed children small-mouthed parents had, by 100 days.
//   D. The inherited number `hold` over time in every arm.
//   E. How many bodies of each form a tank held over time.
//   F. `weed`: bodies holding on, grazers, leaf in the diet, and who the bodies holding a leaf at day 400 were.
//   G. `any`: the same course of forms, holding and diet.
//   H. `hold` body by body on the last day of `cling`, and what those bodies had kept.
//   I. Founders with living descendants at day 400 and at the end.
//   J. What the small-mouthed form's other inherited numbers were, arm by arm.
// Added after the first run, because J showed the small-mouthed form's adult
// size and its weight on larger bodies differing between arms:
//   K. Those two numbers over time in every arm, and in `cling` tank by tank
//      beside the day the large-mouthed form went.
// Added after the second run, because two `nip` tanks and one `shadow` tank
// never reached generation 500:
//   L. Every tank that lost its small-mouthed form, or had no birth in its
//      last 400 days.
// Added after the science and code reviews of the results, because they asked
// (review-science.md, review-code.md):
//   M. The large-mouthed form on the same calendar days in the four long arms,
//      and which form a long tank was short of when it did not "last".
//   N. In `cling` beside `shadow`, the first 400 days by fifties; and in each
//      `cling` tank the order of three days: the large-mouthed form below ten
//      for good, mean `hold` first at 4, the small-mouthed form's adult size
//      first at 15 or under.
//   O. Tanks with more than one founder's descendants at day 400, by arm.
//   P. The first hold and the first mouthful in each `cling` tank.
//   Q. Both forms' weights on smaller and on larger bodies at day 400, by arm.
// Added after M and N were read, because they showed the large-mouthed form
// failing in `cling` from about day 100, when few bodies yet held on:
//   R. The large-mouthed form's births and deaths per body-day, by stretch
//      and arm: does it fail by dying more or by breeding less?
// The first run of M, N and Q counted only the middle mouths as the
// large-mouthed form (the tables count middle and large together). Its
// output was not kept. Corrected and committed before the second run.
// Added after a reviewer of the closing records pointed out that M counts the
// large-mouthed form alone, so a tank whose small-mouthed form has gone and
// whose remaining bodies have stopped breeding (two `nip` tanks) is counted
// as keeping its hunters; and that R's shortfall of births is what arrivals
// imply at a steady number:
//   S. Tanks with ten of EACH form on every day of the same calendar
//      stretches; and R's books: arrivals + own births - deaths beside the
//      change in the count, and the shortfall beside arrivals per body-day.
// Changed after a code read of looks M to S (rounds/05/review-code-2.md),
// committed before the rerun: (1) rates in R and S divide by body-days lived
// (the runner's `daily.ticks`), not by end-of-day headcounts; (2) a form with
// no bodies on a sampled day no longer enters a median as a size of zero
// (it did in J, K, N wherever the small-mouthed form had gone: `nip` 504);
// (3) N's "adult size then" is labelled as the tenth day at or before.
// Not changed: Q takes medians of tank means the runner had already rounded
// to two places, which can move a cell by 0.01.
// deno-lint-ignore-file no-explicit-any
type Row = any;
import { FOODS } from "../../../../../apps/lab/src/emergence/r05/model.ts";
const path = Deno.args[0];
if (!path) throw Error("Usage: after.ts panel.jsonl");
const rows: Row[] = Deno.readTextFileSync(path).trim().split("\n").map((l) => JSON.parse(l));
// A form with no bodies on a sampled day has no mean: the runner wrote zero.
for (const r of rows)
  for (const s of r.series)
    for (const f of [0, 1])
      if (s.height[f] === null) {
        for (const k of ["adult", "mouth", "pace", "hold"]) s[k][f] = NaN;
        s.weights[f] = s.weights[f].map(() => NaN);
      }
// Body-days a form lived over a stretch (960 ticks a day).
const lived = (r: Row, form: number, a: number, b: number) => {
  let t = 0;
  for (let d = a; d <= b; d++) t += r.daily.ticks[d - 1][form];
  return t / 960;
};
const ARMS = ["cling", "shadow", "nip", "ride", "scramble", "any", "weed"];
const LONG = ["cling", "shadow", "nip", "ride"];
const of = (arm: string): Row[] => rows.filter((r) => r.arm === arm).sort((a, b) => a.seed - b.seed);
const out: string[] = [];
const say = (s = "") => out.push(s);
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const median = (v: number[]) => {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
};
const show = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "none");
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + "%" : "none");
const small = (r: Row, d: number) => r.daily.forms[d - 1][0];
const big = (r: Row, d: number) => r.daily.forms[d - 1][1] + r.daily.forms[d - 1][2];
const all = (r: Row, d: number) => small(r, d) + big(r, d);
const total = (r: Row, name: string, from: number, to: number) => {
  const w = r.daily[name][0].length;
  const t = new Array<number>(w).fill(0);
  for (let d = from; d <= Math.min(to, r.days); d++) for (let i = 0; i < w; i++) t[i] += r.daily[name][d - 1][i];
  return t;
};
const DAYS = [50, 100, 200, 300, 400, 800, 1200];
// A day every tank of the arm has, or the tank's own last day ("end").
const at = (r: Row, d: number | "end") => (d === "end" ? r.days : d);
const cols = (arm: string): (number | "end")[] => (LONG.includes(arm) ? [...DAYS, "end"] : DAYS.filter((d) => d <= 400));

say("# Round 5 · looks made after the tables were read");
say();
say("Made by `checks/after.ts` from `panel.jsonl`. Not planned, not claims. Twelve tanks an arm unless a cell says otherwise; a tank that had stopped before a day is left out of that day.");
say();

say("## A. When the large-mouthed form went");
say();
say("Tanks (of 12) with at least 10 large-mouthed bodies, and with at least 1, on the day.");
say();
say("| Arm | " + [...DAYS, "end"].map((d) => (d === "end" ? "last day" : "day " + d)).join(" | ") + " |");
say("|---|" + [...DAYS, "end"].map(() => "---").join("|") + "|");
for (const arm of ARMS) {
  const c = cols(arm);
  say("| `" + arm + "` | " + [...DAYS, "end"].map((d) => {
    if (!c.includes(d as number)) return "";
    const rs = of(arm).filter((r) => at(r, d as number | "end") <= r.days);
    return rs.filter((r) => big(r, at(r, d as number | "end")) >= 10).length + " / " + rs.filter((r) => big(r, at(r, d as number | "end")) >= 1).length + (rs.length < 12 ? " (of " + rs.length + ")" : "");
  }).join(" | ") + " |");
}
say();
say("The last day each tank had 10 large-mouthed bodies, and the last day it had one (`cling`, `shadow`, `nip`, `ride`; \"end\" if it still had them on its last day; \"never\" if it never did).");
say();
say("| Seed | " + LONG.map((a) => "`" + a + "`: 10 / 1").join(" | ") + " |");
say("|---|---|---|---|---|");
const lastWith = (r: Row, n: number) => {
  let last = 0;
  for (let d = 1; d <= r.days; d++) if (big(r, d) >= n) last = d;
  return last === 0 ? "never" : last === r.days ? "end" : String(last);
};
for (const seed of of("cling").map((r) => r.seed)) say("| " + seed + " | " + LONG.map((a) => { const r = of(a).find((x) => x.seed === seed)!; return lastWith(r, 10) + " / " + lastWith(r, 1); }).join(" | ") + " |");
say();

say("## B. How large-mouthed bodies died, and how often they were bitten (days 1 to 400, pooled over tanks)");
say();
say("| Arm | Large-mouthed deaths | Starved | Swallowed | Bitten to death | Large-mouthed body-days | Mouthfuls taken off large-mouthed bodies, per body-day | Off small-mouthed bodies, per body-day | Holds ended with a small-mouthed holder on a large-mouthed host |");
say("|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  let dead = [0, 0, 0],
    daysBig = 0,
    daysSmall = 0,
    onBig = 0,
    onSmall = 0,
    holds = 0;
  for (const r of of(arm)) {
    const d = total(r, "deaths", 1, 400);
    dead = dead.map((v, i) => v + d[3 + i]);
    const t = total(r, "ticks", 1, 400);
    daysSmall += t[0] / 960;
    daysBig += t[1] / 960;
    const n = total(r, "nips", 1, 400);
    onSmall += n[0] + n[2];
    onBig += n[1] + n[3];
    holds += total(r, "holds", 1, 400)[5];
  }
  say("| `" + arm + "` | " + sum(dead) + " | " + pct(dead[0], sum(dead)) + " | " + pct(dead[1], sum(dead)) + " | " + pct(dead[2], sum(dead)) + " | " + Math.round(daysBig) + " | " + show(daysBig ? onBig / daysBig : NaN) + " | " + show(daysSmall ? onSmall / daysSmall : NaN) + " | " + holds + " |");
}
say();

say("## C. Large-mouthed children born to small-mouthed parents (all 12 tanks together)");
say();
const SPANS: [number, number][] = [[1, 100], [101, 200], [201, 300], [301, 400]];
say("| Arm | " + SPANS.map(([a, b]) => "days " + a + " to " + b).join(" | ") + " | Small-mouthed births, days 1 to 400 | Large-mouthed children per 1,000 of them |");
say("|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const per = SPANS.map(([a, b]) => sum(of(arm).map((r) => total(r, "births", a, b)[1])));
  const births = sum(of(arm).map((r) => { const b = total(r, "births", 1, 400); return b[0] + b[1]; }));
  say("| `" + arm + "` | " + per.join(" | ") + " | " + births + " | " + show(births ? (1000 * sum(per)) / births : NaN, 1) + " |");
}
say();

say("## D. The inherited number `hold` over time (mean over a tank's bodies; median, lowest and highest tank)");
say();
say("| Arm | " + [...DAYS, "end"].map((d) => (d === "end" ? "last day" : "day " + d)).join(" | ") + " |");
say("|---|" + [...DAYS, "end"].map(() => "---").join("|") + "|");
for (const arm of ARMS) {
  const c = cols(arm);
  say("| `" + arm + "` | " + [...DAYS, "end"].map((d) => {
    if (!c.includes(d as number)) return "";
    const v = of(arm).filter((r) => at(r, d as number | "end") <= r.days && all(r, at(r, d as number | "end"))).map((r) => sum(r.daily.hold[at(r, d as number | "end") - 1]) / all(r, at(r, d as number | "end")));
    return show(median(v)) + " (" + show(Math.min(...v)) + " to " + show(Math.max(...v)) + ")";
  }).join(" | ") + " |");
}
say();

say("## E. Bodies of each form over time (median over tanks: small-mouthed / large-mouthed)");
say();
say("| Arm | " + [...DAYS, "end"].map((d) => (d === "end" ? "last day" : "day " + d)).join(" | ") + " |");
say("|---|" + [...DAYS, "end"].map(() => "---").join("|") + "|");
for (const arm of ARMS) {
  const c = cols(arm);
  say("| `" + arm + "` | " + [...DAYS, "end"].map((d) => {
    if (!c.includes(d as number)) return "";
    const rs = of(arm).filter((r) => at(r, d as number | "end") <= r.days);
    return show(median(rs.map((r) => small(r, at(r, d as number | "end")))), 0) + " / " + show(median(rs.map((r) => big(r, at(r, d as number | "end")))), 0);
  }).join(" | ") + " |");
}
say();

// The lists: one row a body. Columns as run.ts writes them.
const L = { form: 0, adult: 1, mouth: 2, pace: 3, food: 4, small: 5, large: 6, up: 7, roam: 8, hold: 9, layer: 10, gen: 11, oil: 12, grip: 13, riders: 14, kept: 15, founder: 19 };
const classOf = (b: number[], source = 2) => {
  const k = b.slice(L.kept, L.kept + 4);
  const t = sum(k);
  return t < 8 ? 3 : 2 * k[source] >= t ? 0 : 10 * k[source] < t ? 1 : 2;
};
const mean = (v: number[]) => (v.length ? sum(v) / v.length : NaN);

for (const arm of ["weed", "any"]) {
  say("## " + (arm === "weed" ? "F" : "G") + ". `" + arm + "` over time (median over tanks)");
  say();
  say("| Day | Bodies | Holding on to something | Held by something | " + (arm === "weed" ? "Grazers (half or more of what they kept was leaf)" : "Biters / non-biters / mixed / unclassed, all bodies") + " | Mean `hold` | Of the oil swallowed in the 50 days before: leaf | mouthfuls off bodies | bodies swallowed whole |");
  say("|---|---|---|---|---|---|---|---|---|");
  for (const d of [50, 100, 150, 200, 300, 400]) {
    const rs = of(arm);
    const share = (food: number) => median(rs.map((r) => { const m = total(r, "matter", d - 49, d); const w = m.length / 2; return sum(m) ? (m[food] + m[w + food]) / sum(m) : NaN; }));
    // FOODS in the model: bloom, scrap, leaf, flesh, bite. (The first run of
    // this script had these three columns under each other's headings.)
    say("| " + d + " | " + show(median(rs.map((r) => all(r, d))), 0) + " | " + show(median(rs.map((r) => r.daily.clump[d - 1][0])), 0) + " | " + show(median(rs.map((r) => r.daily.clump[d - 1][1])), 0) + " | " + (arm === "weed" ? show(median(rs.map((r) => r.daily.graze[d - 1][0])), 0) : [0, 1, 2, 3].map((c) => show(median(rs.map((r) => r.daily.dietAll[d - 1][c])), 0)).join(" / ")) + " | " + show(median(rs.map((r) => sum(r.daily.hold[d - 1]) / all(r, d)))) + " | " + pct(share(FOODS.indexOf("leaf")), 1) + " | " + pct(share(FOODS.indexOf("bite")), 1) + " | " + pct(share(FOODS.indexOf("flesh")), 1) + " |");
  }
  say();
  say("The bodies alive at day 400, pooled over the 12 tanks, by what they were holding.");
  say();
  say("| Holding | Bodies | Mean `hold` | Mean oil | Mean generation | Share large-mouthed | Of what they had kept: particles | bodies swallowed | mouthfuls off bodies | leaf |");
  say("|---|---|---|---|---|---|---|---|---|---|");
  for (const [name, grip] of [["nothing", 0], ["a body", 1], ["a leaf", 2]] as const) {
    const b: number[][] = of(arm).flatMap((r) => r.lists["400"].filter((x: number[]) => x[L.grip] === grip));
    const kept = [0, 1, 2, 3].map((i) => sum(b.map((x) => x[L.kept + i])));
    say("| " + name + " | " + b.length + " | " + show(mean(b.map((x) => x[L.hold]))) + " | " + show(mean(b.map((x) => x[L.oil])), 1) + " | " + show(mean(b.map((x) => x[L.gen])), 0) + " | " + pct(b.filter((x) => x[L.form] > 0).length, b.length) + " | " + kept.map((k) => pct(k, sum(kept))).join(" | ") + " |");
  }
  say();
  if (arm === "weed") {
    const rs = of("weed");
    say("Holds on leaves still going when the tanks stopped at day 400: " + sum(rs.map((r) => r.lists["400"].filter((x: number[]) => x[L.grip] === 2).length)) + " over the 12 tanks (the tables count only holds that ended). Tanks with at least 10 bodies on a leaf at day 400: " + rs.filter((r) => r.lists["400"].filter((x: number[]) => x[L.grip] === 2).length >= 10).length + " of 12.");
    say();
  }
}

say("## H. `hold` body by body on the last day");
say();
say("Every body alive on the last day, pooled over the 12 tanks of the arm: how many carried each value.");
say();
say("| Arm | " + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((h) => "`hold` " + h).join(" | ") + " |");
say("|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const b: number[][] = of(arm).flatMap((r) => r.lists[String(r.days)]);
  say("| `" + arm + "` | " + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((h) => pct(b.filter((x) => x[L.hold] === h).length, b.length)).join(" | ") + " |");
}
say();
say("`cling`, last day, pooled: bodies by `hold`, and the share of what they had kept in their lives that was mouthfuls off bodies.");
say();
say("| `hold` | Bodies | Biters | Mixed | Non-biters | Unclassed | Of everything those bodies kept: mouthfuls off bodies |");
say("|---|---|---|---|---|---|---|");
{
  const b: number[][] = of("cling").flatMap((r) => r.lists[String(r.days)]);
  for (const [name, lo, hi] of [["0 to 2", 0, 2], ["3 to 5", 3, 5], ["6 to 8", 6, 8]] as const) {
    const g = b.filter((x) => x[L.hold] >= lo && x[L.hold] <= hi);
    const kept = [0, 1, 2, 3].map((i) => sum(g.map((x) => x[L.kept + i])));
    const cls = [0, 1, 2, 3].map((c) => g.filter((x) => classOf(x) === c).length);
    say("| " + name + " | " + g.length + " | " + cls[0] + " | " + cls[2] + " | " + cls[1] + " | " + cls[3] + " | " + pct(kept[2], sum(kept)) + " |");
  }
}
say();

say("## I. Founders with living descendants (of 160; median over tanks, lowest to highest)");
say();
say("| Arm | Day 400 | Last day |");
say("|---|---|---|");
for (const arm of ARMS) {
  const count = (day: (r: Row) => string) => {
    const v = of(arm).map((r) => new Set(r.lists[day(r)].map((x: number[]) => x[L.founder])).size);
    return show(median(v), 0) + " (" + Math.min(...v) + " to " + Math.max(...v) + ")";
  };
  say("| `" + arm + "` | " + count(() => "400") + " | " + (LONG.includes(arm) ? count((r) => String(r.days)) : "") + " |");
}
say();

say("## J. The small-mouthed form's other inherited numbers (mean over a tank's small-mouthed bodies; median over tanks)");
say();
const WEIGHTS = ["food", "smaller", "larger", "up", "roam"];
say("| Arm | Day | Adult size | Mouth share | Pace | " + WEIGHTS.map((w) => "Weight on " + w).join(" | ") + " |");
say("|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS)
  for (const d of LONG.includes(arm) ? [400, "end" as const] : [400]) {
    const pick = (r: Row) => (d === "end" ? r.series[r.series.length - 1] : r.series.find((s: Row) => s.day === d));
    const v = (f: (s: Row) => number) => show(median(of(arm).map((r) => f(pick(r)))));
    say("| `" + arm + "` | " + (d === "end" ? "last tenth day" : d) + " | " + v((s) => s.adult[0]) + " | " + v((s) => s.mouth[0]) + " | " + v((s) => s.pace[0]) + " | " + WEIGHTS.map((_, i) => v((s) => s.weights[0][i])).join(" | ") + " |");
  }
say();
say("## K. The small-mouthed form's adult size, and its weight on larger bodies, over time (median over tanks)");
say();
const seriesAt = (r: Row, d: number | "end") => (d === "end" ? r.series[r.series.length - 1] : r.series.find((s: Row) => s.day === d));
for (const [title, f] of [
  ["Adult size (the oil at which a body divides; founders 16)", (s: Row) => s.adult[0]],
  ["Weight on larger bodies (-8 flees, 8 follows; founders 0)", (s: Row) => s.weights[0][2]],
  ["Large-mouthed form's adult size, in the tanks that have the form", (s: Row) => (s.height[1] === null ? NaN : s.adult[1])],
] as const) {
  say(title + ":");
  say();
  say("| Arm | " + [...DAYS, "end"].map((d) => (d === "end" ? "last tenth day" : "day " + d)).join(" | ") + " |");
  say("|---|" + [...DAYS, "end"].map(() => "---").join("|") + "|");
  for (const arm of ARMS) {
    const c = cols(arm);
    say("| `" + arm + "` | " + [...DAYS, "end"].map((d) => (c.includes(d as number) ? show(median(of(arm).filter((r) => d === "end" || (d as number) <= r.days).map((r) => f(seriesAt(r, d as number | "end"))))) : "")).join(" | ") + " |");
  }
  say();
}
say("`cling`, tank by tank: the small-mouthed form's adult size at day 400, on the last tenth day the tank had 10 large-mouthed bodies, and at the end.");
say();
say("| Seed | Last day with 10 large-mouthed bodies | Small-mouthed adult size at day 400 | On that last day (nearest tenth day before) | At the end |");
say("|---|---|---|---|---|");
for (const r of of("cling")) {
  const last = lastWith(r, 10);
  const day = last === "end" ? r.days : last === "never" ? 0 : +last;
  const s = day >= 10 ? r.series.find((x: Row) => x.day === day - (day % 10)) : undefined;
  say("| " + r.seed + " | " + last + " | " + show(seriesAt(r, 400).adult[0]) + " | " + (s ? show(s.adult[0]) : "none") + " | " + show(seriesAt(r, "end").adult[0]) + " |");
}
say();
say("## L. Tanks that lost the small-mouthed form, or stopped breeding");
say();
say("Every tank of the panel with no small-mouthed body on its last day, or with no birth in its last 400 days.");
say();
say("| Arm | Seed | Days run | Last day with a small-mouthed body | Bodies on the last day (small / large-mouthed) | Median generation at day 400 | On the last day | Births in the last 400 days | Deaths in the last 400 days |");
say("|---|---|---|---|---|---|---|---|---|");
let stalled = 0;
for (const arm of ARMS)
  for (const r of of(arm)) {
    const births = sum(total(r, "births", r.days - 399, r.days)),
      deaths = sum(total(r, "deaths", r.days - 399, r.days));
    if (small(r, r.days) > 0 && births > 0) continue;
    stalled++;
    let last = 0;
    for (let d = 1; d <= r.days; d++) if (small(r, d) > 0) last = d;
    say("| `" + arm + "` | " + r.seed + " | " + r.days + " | " + (last === r.days ? "end" : last) + " | " + small(r, r.days) + " / " + big(r, r.days) + " | " + r.daily.gen[399] + " | " + r.daily.gen[r.days - 1] + " | " + births + " | " + deaths + " |");
  }
if (!stalled) say("| none | | | | | | | | |");
say();

// The late window as analyze.ts has it: from the first day the median
// generation is nine tenths of the target to the day the target is reached.
const lateOf = (r: Row): [number, number] | null => {
  if (!(r.reached > 0)) return null;
  const from = r.daily.gen.findIndex((g: number) => g >= 0.9 * r.target) + 1;
  return from > 0 ? [from, r.reached] : null;
};
const every = (r: Row, from: number, to: number, f: (d: number) => boolean) => {
  if (to > r.days) return false;
  for (let d = from; d <= to; d++) if (!f(d)) return false;
  return true;
};
say("## M. The large-mouthed form on the same calendar days");
say();
say("Tanks with at least 10 large-mouthed bodies (middle and large mouths together, as the tables count the form) on every day of a stretch, of the tanks that ran that far; and the same for the small-mouthed form.");
say();
const STRETCHES: [number, number][] = [[1, 100], [101, 200], [201, 300], [301, 400], [701, 800], [1101, 1200]];
say("| Arm | " + STRETCHES.map(([a, b]) => "Days " + a + " to " + b + ": large / small (of)").join(" | ") + " |");
say("|---|" + STRETCHES.map(() => "---").join("|") + "|");
for (const arm of ARMS)
  say("| `" + arm + "` | " + STRETCHES.map(([a, b]) => {
    const rs = of(arm).filter((r) => r.days >= b);
    if (!rs.length) return "";
    const first = a === 1 ? 20 : a; // founders have no large-mouthed form; start the first stretch at day 20
    return rs.filter((r) => every(r, first, b, (d) => big(r, d) >= 10)).length + " / " + rs.filter((r) => every(r, a, b, (d) => small(r, d) >= 10)).length + " (" + rs.length + ")";
  }).join(" | ") + " |");
say();
say("The first stretch is read from day 20, since founders are all small-mouthed.");
say();
say("Long arms, each tank's own late window: why a tank did not have 10 of each form on every day of it.");
say();
say("| Arm | Lasting | Never reached generation 500 | Short of large-mouthed bodies only | Short of small-mouthed only | Short of both | Tanks with 10 large-mouthed on the last day |");
say("|---|---|---|---|---|---|---|");
for (const arm of LONG) {
  let ok = 0, un = 0, L = 0, S = 0, B = 0;
  for (const r of of(arm)) {
    const w = lateOf(r);
    if (!w) { un++; continue; }
    const l = every(r, w[0], w[1], (d) => big(r, d) >= 10), sm = every(r, w[0], w[1], (d) => small(r, d) >= 10);
    if (l && sm) ok++; else if (!l && !sm) B++; else if (!l) L++; else S++;
  }
  say("| `" + arm + "` | " + ok + " | " + un + " | " + L + " | " + S + " | " + B + " | " + of(arm).filter((r) => big(r, r.days) >= 10).length + " |");
}
say();

say("## N. The first 400 days of `cling` beside `shadow`, and the order of three days in each `cling` tank");
say();
const meanHold = (r: Row, d: number) => { const n = all(r, d); return n ? sum(r.daily.hold[d - 1]) / n : NaN; };
say("Medians over the twelve tanks.");
say();
say("| Day | Large-mouthed bodies: `cling` | `shadow` | `nip` | `ride` | Mean `hold`: `cling` | `nip` | Small-mouthed adult size: `cling` | `shadow` | `nip` | `ride` | Bodies: `cling` | `shadow` |");
say("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const d of [50, 100, 150, 200, 250, 300, 350, 400]) {
  const m = (arm: string, f: (r: Row) => number) => show(median(of(arm).map(f)), 1);
  say("| " + d + " | " + LONG.map((a) => m(a, (r) => big(r, d))).join(" | ") + " | " + m("cling", (r) => meanHold(r, d)) + " | " + m("nip", (r) => meanHold(r, d)) + " | " + LONG.map((a) => m(a, (r) => seriesAt(r, d).adult[0])).join(" | ") + " | " + m("cling", (r) => all(r, d)) + " | " + m("shadow", (r) => all(r, d)) + " |");
}
say();
say("Each `cling` tank: the day after the last day with 10 large-mouthed bodies; the first day the tank's mean `hold` was 4 or more; the first tenth day the small-mouthed form's adult size was 15 or under; and which came first.");
say();
say("| Seed | Large-mouthed form below ten for good | Mean `hold` first at 4 | Small-mouthed adult size first at 15 or under | Mean `hold` on the day the form went below ten | Small-mouthed adult size on the tenth day at or before | First of the three |");
say("|---|---|---|---|---|---|---|");
for (const r of of("cling")) {
  let last = 0;
  for (let d = 1; d <= r.days; d++) if (big(r, d) >= 10) last = d;
  const gone = last === r.days ? Infinity : last + 1;
  let h4 = Infinity;
  for (let d = 1; d <= r.days; d++) if (meanHold(r, d) >= 4) { h4 = d; break; }
  const sz = r.series.find((x: Row) => x.adult[0] <= 15)?.day ?? Infinity;
  const day = (x: number) => (Number.isFinite(x) ? String(x) : "never");
  const then = Number.isFinite(gone) ? r.series.find((x: Row) => x.day === gone - (gone % 10)) : undefined;
  const first = Math.min(gone, h4, sz);
  say("| " + r.seed + " | " + day(gone) + " | " + day(h4) + " | " + day(sz) + " | " + (Number.isFinite(gone) ? show(meanHold(r, gone)) : "") + " | " + (then ? show(then.adult[0]) : "") + " | " + (first === gone ? "the form went" : first === h4 ? "`hold` at 4" : "size at 15") + " |");
}
say();

say("## O. Tanks with more than one founder's descendants");
say();
say("| Arm | At day 400 | On the last day |");
say("|---|---|---|");
{
  const F = 19; // the founder column of `lists`
  for (const arm of ARMS) {
    const n = (key: (r: Row) => string) => of(arm).filter((r) => new Set((r.lists[key(r)] ?? []).map((b: number[]) => b[F])).size > 1).length;
    say("| `" + arm + "` | " + n(() => "400") + " | " + (LONG.includes(arm) ? n((r) => String(Math.max(...Object.keys(r.lists).map(Number)))) : "") + " |");
  }
}
say();
say("The last list of a long tank is the one with the greatest day, whatever day that is.");
say();

say("## P. The first hold and the first mouthful in each `cling` tank (days from the start; a day is 960 ticks)");
say();
say("| Seed | First hold | First mouthful | First body drained to death |");
say("|---|---|---|---|");
for (const r of of("cling")) say("| " + r.seed + " | " + ["hold", "bite", "drained"].map((k) => (r.first[k] >= 0 ? show(r.first[k] / 960) : "never")).join(" | ") + " |");
say();

say("## Q. Weights on smaller and on larger bodies at day 400 (-8 flees, 8 follows; founders 0; median over tanks)");
say();
say("| Arm | Small-mouthed: on smaller | On larger | On food | Large-mouthed: on smaller | On larger | On food |");
say("|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const m = (form: number, w: number) => show(median(of(arm).filter((r) => (form ? big(r, 400) : small(r, 400)) >= 10).map((r) => seriesAt(r, 400).weights[form][w])));
  say("| `" + arm + "` | " + m(0, 1) + " | " + m(0, 2) + " | " + m(0, 0) + " | " + m(1, 1) + " | " + m(1, 2) + " | " + m(1, 0) + " |");
}
say();
say("A form is read only in tanks that had 10 of it at day 400.");
say();

say("## R. The large-mouthed form's births and deaths (pooled over an arm's tanks; rates per large-mouthed body-day)");
say();
say("| Arm | Days | Large-mouthed body-days | Large-mouthed children of large-mouthed parents | Small-mouthed children of large-mouthed parents | Large-mouthed children of small-mouthed parents (a day, all tanks) | Starved | Swallowed | Bitten to death | Births less deaths | Mouthfuls taken off them | Median adult size of the form at the end of the stretch |");
say("|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS)
  for (const [a, b] of [[21, 100], [101, 200], [201, 400]] as [number, number][]) {
    let days = 0;
    for (const r of of(arm)) days += lived(r, 1, a, b);
    const births = of(arm).map((r) => total(r, "births", a, b)).reduce((x, y) => x.map((v, i) => v + y[i]));
    const deaths = of(arm).map((r) => total(r, "deaths", a, b)).reduce((x, y) => x.map((v, i) => v + y[i]));
    const nips = of(arm).map((r) => total(r, "nips", a, b)).reduce((x, y) => x.map((v, i) => v + y[i]));
    const per = (n: number) => (days ? (n / days).toFixed(3) : "none");
    const size = median(of(arm).filter((r) => big(r, b) >= 10).map((r) => seriesAt(r, b).adult[1]));
    say("| `" + arm + "` | " + a + " to " + b + " | " + Math.round(days) + " | " + per(births[3]) + " | " + per(births[2]) + " | " + (births[1] / (b - a + 1)).toFixed(1) + " | " + per(deaths[3]) + " | " + per(deaths[4]) + " | " + per(deaths[5]) + " | " + per(births[3] - deaths[3] - deaths[4] - deaths[5]) + " | " + per(nips[1] + nips[3]) + " | " + show(size, 1) + " |");
  }
say();
say("A division is counted as one birth: the parent lives on as one of the two. The adult size is the median over the tanks that had 10 large-mouthed bodies on the stretch's last day.");
say();
say("## S. Ten of each form on the same calendar days, and R's books");
say();
say("Tanks with at least 10 small-mouthed AND at least 10 large-mouthed bodies on every day of a stretch, of the tanks that ran that far. M counted the large-mouthed form alone. The first stretch is read from day 20.");
say();
say("| Arm | " + STRETCHES.map(([a, b]) => "Days " + a + " to " + b + " (of)").join(" | ") + " | Ten of each on the tank's last day (of 12) |");
say("|---|" + STRETCHES.map(() => "---").join("|") + "|---|");
for (const arm of ARMS)
  say("| `" + arm + "` | " + STRETCHES.map(([a, b]) => {
    const rs = of(arm).filter((r) => r.days >= b);
    if (!rs.length) return "";
    const first = a === 1 ? 20 : a;
    return rs.filter((r) => every(r, first, b, (d) => big(r, d) >= 10 && small(r, d) >= 10)).length + " (" + rs.length + ")";
  }).join(" | ") + " | " + of(arm).filter((r) => big(r, r.days) >= 10 && small(r, r.days) >= 10).length + " |");
say();
say("Tanks M counted as keeping ten large-mouthed bodies through a stretch though the small-mouthed form was short of ten on some day of it:");
say();
{
  const found: string[] = [];
  for (const arm of ARMS)
    for (const [a, b] of STRETCHES)
      for (const r of of(arm)) {
        const first = a === 1 ? 20 : a;
        if (r.days >= b && every(r, first, b, (d) => big(r, d) >= 10) && !every(r, first, b, (d) => small(r, d) >= 10)) found.push("`" + arm + "` " + r.seed + " (days " + a + " to " + b + ")");
      }
  say(found.length ? found.join("; ") + "." : "None.");
}
say();
say("R's books, pooled over an arm's tanks. Arrivals are large-mouthed children of small-mouthed parents. A body's form is fixed at birth, so arrivals + own births - deaths must equal the change in the number of large-mouthed bodies over the stretch. At a steady number the shortfall of own births against deaths is therefore arrivals per body-day, whether or not the form would last without them.");
say();
say("| Arm | Days | Large-mouthed bodies at the start | At the end | Change | Arrivals + own births - deaths | Own births less deaths, per body-day | Arrivals per body-day | Sum (the change, per body-day) |");
say("|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS)
  for (const [a, b] of [[21, 100], [101, 200], [201, 400]] as [number, number][]) {
    let days = 0, start = 0, end = 0;
    for (const r of of(arm)) {
      days += lived(r, 1, a, b);
      start += big(r, a - 1);
      end += big(r, b);
    }
    const births = of(arm).map((r) => total(r, "births", a, b)).reduce((x, y) => x.map((v, i) => v + y[i]));
    const deaths = of(arm).map((r) => total(r, "deaths", a, b)).reduce((x, y) => x.map((v, i) => v + y[i]));
    const own = births[3] - deaths[3] - deaths[4] - deaths[5];
    const per = (n: number) => (days ? (n / days).toFixed(4) : "none");
    say("| `" + arm + "` | " + a + " to " + b + " | " + start + " | " + end + " | " + (end - start) + " | " + (births[1] + own) + " | " + per(own) + " | " + per(births[1]) + " | " + per(births[1] + own) + " |");
  }
say();
console.log(out.join("\n"));
