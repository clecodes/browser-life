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
// deno-lint-ignore-file no-explicit-any
type Row = any;
import { FOODS } from "../../../../../apps/lab/src/emergence/r05/model.ts";
const path = Deno.args[0];
if (!path) throw Error("Usage: after.ts panel.jsonl");
const rows: Row[] = Deno.readTextFileSync(path).trim().split("\n").map((l) => JSON.parse(l));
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
console.log(out.join("\n"));
