// Round 5 tables, from the panel's lines.
//   deno run --no-lock --allow-read docs/emergence/rounds/05/analyze.ts docs/emergence/rounds/05/panel.jsonl > docs/emergence/rounds/05/tables.md
//   deno run --no-lock --allow-read docs/emergence/rounds/05/analyze.ts --planted planted.jsonl      the measure's own check (gate 3)
// Every rule here is PLAN.md's, written before the panel. The failure
// conditions are worked out first and printed before any other sentence.
// A file that is not a whole panel is refused: no table is printed from it.
// `--dropped any` or `--dropped any,weed` accepts a panel run without those
// arms, the only two the plan allows to be dropped, in that order.
import { FOODS } from "../../../../apps/lab/src/emergence/r05/model.ts";

// deno-lint-ignore no-explicit-any
type Row = any;
type Win = [number, number];
const BITER = 0,
  NON = 1,
  MIXED = 2;
const ENDS = ["let go", "holder died", "host starved", "host swallowed", "host drained", "host gone"];
const out: string[] = [];
const say = (s = "") => out.push(s);
const show = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "none");
const pct = (x: number) => (Number.isFinite(x) ? (100 * x).toFixed(0) + "%" : "none");
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const median = (v: number[]) => {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
};

// ---- Rules on one tank. Days are counted from 1; row `day - 1` is that day.
const days = (w: Win) => Array.from({ length: w[1] - w[0] + 1 }, (_, i) => w[0] + i);
const inside = (r: Row, w: Win | null): w is Win => !!w && w[0] >= 1 && w[1] <= r.days && w[0] <= w[1];
const over = (r: Row, w: Win, name: string): number[] => {
  const width = r.daily[name][0].length;
  const total = new Array<number>(width).fill(0);
  for (const d of days(w)) for (let i = 0; i < width; i++) total[i] += r.daily[name][d - 1][i];
  return total;
};
// The late window: from the first day the median generation is nine tenths
// of the way to the target, to the first day it reaches the target.
const late = (r: Row | undefined): Win | null => {
  if (!r || r.reached < 0) return null;
  const from = r.daily.gen.findIndex((g: number) => g >= Math.floor(0.9 * r.target)) + 1;
  return [from, r.reached];
};
// The early window, on the calendar: days 300 to 400.
const early = (r: Row | undefined): Win | null => (r && r.days >= r.short ? [r.short - (r.short >> 2), r.short] : null);
// P's daily count: within the small-mouthed form, 10 biters and 10
// non-biters on every day of the window.
const FEW = 10;
const dailyCount = (r: Row, w: Win | null) => inside(r, w) && days(w).every((d) => r.daily.diet[d - 1][BITER] >= FEW && r.daily.diet[d - 1][NON] >= FEW);
// Of the children classed in the window whose parent was of one class, how
// many, and how many took that class. Small-mouthed child of small-mouthed
// parent unless `all`.
const children = (r: Row, w: Win, cls: number, all = false) => {
  const k = over(r, w, all ? "kidsAll" : "kids");
  const classed = k[cls * 4 + BITER] + k[cls * 4 + NON] + k[cls * 4 + MIXED];
  return { classed, same: k[cls * 4 + cls], share: classed ? k[cls * 4 + cls] / classed : NaN };
};
const ENOUGH = 20;
const bredTrue = (r: Row, w: Win | null) =>
  inside(r, w) &&
  [BITER, NON].every((c) => {
    const k = children(r, w, c);
    return k.classed >= ENOUGH && 4 * k.same >= 3 * k.classed;
  });
const pMet = (r: Row | undefined, w: Win | null) => !!r && dailyCount(r, w) && bredTrue(r, w);
const bodies = (r: Row, d: number) => sum(r.daily.forms[d - 1]);
const forms = (r: Row, d: number) => [r.daily.forms[d - 1][0], r.daily.forms[d - 1][1] + r.daily.forms[d - 1][2]];
// Means are kept as exact fractions, so that two tanks with the same mean
// are a tie whatever order their days were added in.
type Q = { n: bigint; d: bigint };
const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a);
const q = (n: number | bigint, d: number | bigint = 1): Q => {
  const N = BigInt(n),
    D = BigInt(d),
    g = gcd(N, D) || 1n;
  return { n: N / g, d: D / g };
};
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const float = (a: Q | null) => (a ? Number((a.n * 1000000000n) / a.d) / 1e9 : NaN);
// 1 if a is above b, -1 if below, 0 if level or if either is missing.
const cmp = (a: Q | null, b: Q | null) => (a && b ? (a.n * b.d > b.n * a.d ? 1 : a.n * b.d < b.n * a.d ? -1 : 0) : 0);
const meanOf = (parts: (Q | null)[]): Q | null => {
  if (!parts.length || parts.some((x) => !x)) return null;
  const total = (parts as Q[]).reduce(add);
  return q(total.n, total.d * BigInt(parts.length));
};
// The tank's mean `hold` on one day, and over a window as the mean of days.
// A day with no bodies has no mean, and neither has a window that holds one.
const holdOn = (r: Row | undefined, d: number): Q | null => (r && d <= r.days && bodies(r, d) ? q(sum(r.daily.hold[d - 1]), bodies(r, d)) : null);
const holdOver = (r: Row | undefined, w: Win | null): Q | null => (r && inside(r, w) ? meanOf(days(w).map((d) => holdOn(r, d))) : null);
const holdOfForm = (r: Row, w: Win, c: number): Q | null => meanOf(days(w).map((d) => (forms(r, d)[c] ? q(r.daily.hold[d - 1][c], forms(r, d)[c]) : null)));

if (Deno.args[0] === "--planted") {
  // The measure on tanks known to do the thing, and on the same tanks with
  // every `hold` at 0. Scored from day 11 to the end.
  const rows: Row[] = Deno.readTextFileSync(Deno.args[1]).trim().split("\n").map((l) => JSON.parse(l));
  say("| Arm | Seed | Planted hold | Planted mouth | Days | Small-mouthed biters, fewest on a day | Non-biters, fewest | Classed children of biters: took the class | Of non-biters | P's two conditions |");
  say("|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) {
    const w: Win = [11, r.days];
    const least = (c: number) => Math.min(...days(w).map((d) => r.daily.diet[d - 1][c]));
    const kid = (c: number) => {
      const k = children(r, w, c);
      return k.same + " of " + k.classed + (k.classed ? " (" + pct(k.share) + ")" : "");
    };
    say(`| \`${r.arm}\` | ${r.seed} | ${r.planted.hold} | ${r.planted.mouth} | ${r.days} | ${least(BITER)} | ${least(NON)} | ${kid(BITER)} | ${kid(NON)} | ${pMet(r, w) ? "met" : "not met"} |`);
  }
  console.log(out.join("\n"));
  Deno.exit(0);
}

const path = Deno.args[0];
if (!path) throw Error("Usage: analyze.ts panel.jsonl [--dropped any[,weed]]");
const DROPPED = Deno.args[1] === "--dropped" ? (Deno.args[2] ?? "").split(",") : [];
if (DROPPED.some((a) => a !== "any" && a !== "weed") || (DROPPED.includes("weed") && !DROPPED.includes("any"))) throw Error("Only `any`, then `weed`, may be dropped");
const rows: Row[] = Deno.readTextFileSync(path).trim().split("\n").map((l) => JSON.parse(l));
const runs = rows.filter((r) => r.job === "run");
if (!runs.length) throw Error("No runs in " + path);
const REHEARSAL = rows.some((r) => r.rehearsal);
const LONG = ["cling", "shadow", "nip", "ride"];
const ARMS = [...LONG, "scramble", "any", "weed"].filter((a) => !DROPPED.includes(a));
// What is owed never comes from the file being checked. The panel's sizes
// are written here; a rehearsal's are read from rehearsal.json beside this
// file, or from the file named after `--sizes` (the analysis's own check).
const sizesAt = Deno.args.indexOf("--sizes");
const SIZES: { seeds: number[]; target: number; cap: number; short: number } = REHEARSAL
  ? JSON.parse(Deno.readTextFileSync(sizesAt > 0 ? Deno.args[sizesAt + 1] : new URL("rehearsal.json", import.meta.url)))
  : { seeds: Array.from({ length: 12 }, (_, i) => 501 + i), target: 500, cap: 2400, short: 400 };
if (!REHEARSAL && sizesAt > 0) throw Error("`--sizes` is for rehearsals");
const seeds: number[] = SIZES.seeds;
const N = seeds.length;
const TARGET = SIZES.target,
  CAP = SIZES.cap,
  SHORT = SIZES.short;
const MID = SHORT >> 1;
// Every tally a tank owes, and how many numbers a day's row holds (0: one number). The
// number for up is signed, so its sums may be below 0; nothing else may.
const COLUMNS: Record<string, number> = { forms: 3, gen: 0, diet: 4, dietAll: 4, graze: 4, hold: 2, up: 2, clump: 3, ticks: 2, matter: 2 * FOODS.length, nips: 4, prey: 16, preyAll: 16, kids: 16, kidsAll: 16, kidsGraze: 16, first: 12, holds: 20, ends: ENDS.length, leafHolds: 8, pairs: 14, lost: 0, deaths: 6, births: 4 };

// ---- Is this a whole panel? Every problem is listed and nothing is scored.
const problems: string[] = [];
{
  const failed = rows.filter((r) => r.job === "failed");
  if (failed.length) problems.push(failed.length + " jobs failed: " + failed.map((r) => r.args).join("; "));
  const live = rows.filter((r) => r.job !== "failed");
  if (live.some((r) => r.rehearsal !== REHEARSAL)) problems.push("rehearsal and panel lines are mixed, or a line does not say which it is");
  if (live.some((r) => r.job !== "run")) problems.push("lines that are not runs");
  const whole = (x: unknown) => typeof x === "number" && Number.isInteger(x) && x >= 0;
  if (runs.some((r) => !whole(r.seed) || typeof r.arm !== "string")) problems.push("lines with a seed or arm of the wrong type");
  const found = new Map<string, number>();
  for (const r of runs) found.set(r.arm + " " + r.seed, (found.get(r.arm + " " + r.seed) ?? 0) + 1);
  // One checkout made every line. A panel's must be a clean commit.
  const sources = [...new Set(runs.map((r) => String(r.source)))];
  if (runs.some((r) => typeof r.source !== "string" || !r.source)) problems.push("lines that do not say what source made them");
  else if (sources.length !== 1) problems.push("lines from " + sources.length + " different sources: " + sources.join(", "));
  else if (!REHEARSAL && !/^[0-9a-f]{40}$/.test(sources[0])) problems.push("the panel was not run from a clean commit through panel.mjs: source is " + sources[0]);
  for (const arm of ARMS) for (const seed of seeds) if (!found.has(arm + " " + seed)) problems.push("missing: " + arm + " " + seed);
  for (const [k, n] of found) {
    const [arm, seed] = k.split(" ");
    if (!ARMS.includes(arm) || !seeds.includes(+seed)) problems.push("not owed: " + k);
    if (n > 1) problems.push(n + " copies of " + k);
  }
  for (const r of runs) {
    const name = r.arm + " " + r.seed;
    const long = LONG.includes(r.arm);
    if (r.long !== long) problems.push(name + ": run with a fixed number of days where the panel does not");
    if (r.target !== TARGET || r.short !== SHORT || r.cap !== (long ? CAP : SHORT)) problems.push(name + ": not the panel's sizes");
    // A long tank stops on the day it reaches the target, never before day
    // SHORT, and at the cap otherwise. A short one stops at day SHORT.
    const due = long ? (r.reached > 0 ? Math.max(r.reached, SHORT) : CAP) : SHORT;
    if (r.days !== due) problems.push(name + ": ran " + r.days + " days where " + due + " were owed");
    // The day it reached the target is -1 (never) or a day it ran; the tick it
    // emptied is -1 (never) or a tick.
    if (!whole(r.days) || !Number.isInteger(r.reached) || r.reached === 0 || r.reached < -1 || r.reached > r.days || !Number.isInteger(r.extinct) || r.extinct < -1 || typeof r.daily !== "object" || r.daily === null) {
      problems.push(name + ": days, the day it reached the target, the tick it emptied, or its daily tallies are not what a run writes");
      continue;
    }
    let broken = false;
    for (const [k, width] of Object.entries(COLUMNS)) {
      const v = r.daily[k];
      if (!Array.isArray(v) || v.length !== r.days) problems.push(name + ": daily." + k + " does not have one row per day"), (broken = true);
      // Every tally is a whole number. A median generation may end in a half.
      else if (!v.every((x: unknown) => (width ? Array.isArray(x) && x.length === width && x.every((y) => Number.isSafeInteger(y) && (y >= 0 || k === "up")) : typeof x === "number" && x >= 0 && Number.isSafeInteger(k === "gen" ? 2 * x : x)))) problems.push(name + ": daily." + k + " has a row of the wrong shape"), (broken = true);
    }
    for (const k of Object.keys(r.daily)) if (!(k in COLUMNS)) problems.push(name + ": daily." + k + " is not a tally this analysis knows");
    if (broken) continue;
    if (r.reached > 0 && r.daily.gen[r.reached - 1] < TARGET) problems.push(name + ": the day it says it reached the target, it had not");
    if (r.reached > 0 && r.daily.gen.slice(0, r.reached - 1).some((g: number) => g >= TARGET)) problems.push(name + ": it reached the target before the day it says");
    if (r.reached < 0 && r.daily.gen.some((g: number) => g >= TARGET)) problems.push(name + ": it reached the target and does not say so");
  }
}
if (problems.length) {
  console.log("# Round 5 · not a whole panel\n\nNothing is scored from this file.\n\n" + problems.map((p) => "- " + p).join("\n"));
  Deno.exit(1);
}

const run = (arm: string, seed: number): Row | undefined => runs.find((r) => r.arm === arm && r.seed === seed);
const has = (arm: string) => ARMS.includes(arm);
const of = (arm: string) => seeds.map((s) => run(arm, s)!);

// The bar: the smallest count a fair coin reaches with chance under 1 in 20.
function bar(n: number) {
  return n >= 12 ? 10 : n === 11 ? 9 : n === 10 ? 9 : n === 9 ? 8 : n === 8 ? 7 : Infinity;
}
const tally = (count: number, scored: number) => (bar(scored) === Infinity ? count + " of " + scored + " (fewer than 8 scored: no claim)" : count + " of " + scored + ", bar " + bar(scored));
const met = (count: number, scored: number) => count >= bar(scored);
// Between two arms on the same seeds: scored on the seeds where they disagree.
const NEED: Record<number, number> = { 5: 5, 6: 6, 7: 7, 8: 7, 9: 8, 10: 9, 11: 9, 12: 10 };
function between(a: boolean[], b: boolean[]) {
  let forA = 0,
    forB = 0;
  a.forEach((x, i) => {
    if (x && !b[i]) forA++;
    if (!x && b[i]) forB++;
  });
  const n = forA + forB;
  const text = sum(a.map(Number)) + " of " + N + " against " + sum(b.map(Number)) + " of " + N + "; they disagree on " + n + " seeds, " + forA + " to " + forB;
  if (n < 5) return { met: false, text: text + " (fewer than 5 disagree: no claim)" };
  return { met: forA >= NEED[n], text: text + ", " + NEED[n] + " needed" };
}
// A comparison of two means on the same seed. Anything missing on either
// side, and a tie, is "not above" and "not below". A tank that never reached
// the target is "not above" in every comparison, so `f` gives it no mean.
function versus(armA: string, armB: string, f: (r: Row | undefined) => Q | null) {
  const a = seeds.map((s) => f(run(armA, s))),
    b = seeds.map((s) => f(run(armB, s)));
  const up = a.filter((x, i) => cmp(x, b[i]) > 0).length,
    down = a.filter((x, i) => cmp(x, b[i]) < 0).length;
  return { a, b, up, down, text: "above in " + tally(up, N) + "; below in " + down, met: met(up, N), against: met(down, N) };
}

// ---- Failure conditions, decided first.
const reachedIn = (arm: string) => of(arm).filter((r) => r.reached > 0).length;
const emptyBy = (arm: string, day: number) => of(arm).filter((r) => r.extinct >= 0 && r.extinct <= day * 960).length;
const failures: string[] = [];
if (reachedIn("cling") < Math.min(8, N)) failures.push("Only " + reachedIn("cling") + " of " + N + " `cling` tanks reached generation " + TARGET + " by day " + CAP + " (8 asked).");
if (emptyBy("cling", SHORT) > emptyBy("shadow", SHORT)) failures.push("More `cling` tanks were empty at day " + SHORT + " (" + emptyBy("cling", SHORT) + ") than `shadow` tanks (" + emptyBy("shadow", SHORT) + ").");
// In `shadow` the number does nothing. If descent alone sorts it by form,
// every claim about the number is void.
const sorted = (() => {
  const v = of("shadow").map((r) => {
    const w = late(r);
    if (!inside(r, w)) return [null, null];
    return [holdOfForm(r, w, 0), holdOfForm(r, w, 1)];
  });
  const scored = v.filter(([a, b]) => a && b);
  const up = scored.filter(([a, b]) => cmp(b, a) > 0).length,
    down = scored.filter(([a, b]) => cmp(a, b) > 0).length;
  return { v, scored: scored.length, up, down, void: met(up, scored.length) || met(down, scored.length) };
})();
if (sorted.void) failures.push("In `shadow`, where the number does nothing, one form's mean `hold` was above the other's in " + Math.max(sorted.up, sorted.down) + " of " + sorted.scored + " tanks over the late window. Descent alone sorts the number by form, so S1, S1b and S4 are void.");

// ---- The claims.
const P = (() => {
  const lateMet = of("cling").map((r) => pMet(r, late(r)));
  const count = lateMet.map((_, i) => dailyCount(of("cling")[i], late(of("cling")[i])));
  const bred = lateMet.map((_, i) => bredTrue(of("cling")[i], late(of("cling")[i])));
  const e = (arm: string) => of(arm).map((r) => pMet(r, early(r)));
  const vs = between(e("cling"), e("scramble"));
  const n = sum(lateMet.map(Number));
  return { lateMet, count, bred, n, enough: n >= Math.min(8, N), vs, met: n >= Math.min(8, N) && vs.met, early: { cling: e("cling"), scramble: e("scramble") } };
})();
const voided = (v: { met: boolean; against: boolean }) => (sorted.void ? "void" : v.met ? "met" : v.against ? "the other way" : "not met");
const S1 = { at: versus("cling", "shadow", (r) => (r && r.reached > 0 ? holdOn(r, SHORT) : null)), late: versus("cling", "shadow", (r) => holdOver(r, late(r))) };
const S1b = versus("cling", "ride", (r) => holdOver(r, late(r)));
const S4 = versus("ride", "shadow", (r) => holdOver(r, late(r)));
const PAIRS = 30;
const fate = (r: Row, w: Win | null) => {
  if (!inside(r, w)) return { n: 0, host: NaN, other: NaN, hostLived: 0, otherLived: 0 };
  const p = over(r, w, "pairs");
  const n = p[0] + p[7],
    hostLived = p[1] + p[2] + p[8] + p[9],
    otherLived = p[4] + p[5] + p[11] + p[12];
  return { n, host: n ? hostLived / n : NaN, other: n ? otherLived / n : NaN, hostLived, otherLived };
};
// Three quarters of the pairs' share, in whole bodies: both shares are out
// of the same number of pairs.
const spared = (x: { n: number; hostLived: number; otherLived: number }) => x.n >= PAIRS && 4 * x.hostLived >= 3 * x.otherLived;
const S2 = (() => {
  const rs = of("cling");
  const v = rs.map((r) => fate(r, late(r)));
  // A tank that never reached the target fails, and stays in the count. A
  // tank that reached it with fewer than 30 followed hosts is not scored.
  const out = v.filter((x, i) => rs[i].reached > 0 && x.n < PAIRS).length;
  const ok = v.filter(spared).length;
  return { v, scored: N - out, ok, met: met(ok, N - out) };
})();
const S3 = between(
  of("cling").map((r) => dailyCount(r, late(r))),
  of("nip").map((r) => dailyCount(r, late(r))),
);
const Dv = (() => {
  const v = of("shadow").map((r) => {
    if (r.days < MID) return [NaN, NaN, 0, 0, 0];
    const f = forms(r, MID),
      u = r.daily.up[MID - 1];
    // Whole numbers decide it: the sums cross-multiplied by the counts.
    return [f[0] ? u[0] / f[0] : NaN, f[1] ? u[1] / f[1] : NaN, f[0], f[1], f[0] && f[1] ? Math.sign(u[1] * f[0] - u[0] * f[1]) : 0];
  });
  const scored = v.filter((x) => x[2] >= FEW && x[3] >= FEW);
  const up = scored.filter((x) => x[4] > 0).length;
  return { v, scored: scored.length, up, met: met(up, scored.length) };
})();
// Clumps: the share of bodies holding or held, over the late window.
const clumped = (r: Row, w: Win | null) => {
  if (!inside(r, w)) return { share: NaN, three: NaN };
  let stuck = 0,
    three = 0,
    all = 0;
  for (const d of days(w)) {
    stuck += r.daily.clump[d - 1][0] + r.daily.clump[d - 1][1];
    three += r.daily.clump[d - 1][2];
    all += bodies(r, d);
  }
  return { share: all ? stuck / all : NaN, three: all ? three / all : NaN };
};
const clumps = of("cling").filter((r) => clumped(r, late(r)).share > 0.5).length;
// Who is bitten: of the oil that small-mouthed biters tore from any body, the
// share torn from bodies that were biters themselves.
const fromBiters = (r: Row, w: Win | null, all = false) => {
  if (!inside(r, w)) return NaN;
  const p = over(r, w, all ? "preyAll" : "prey");
  const torn = p[BITER * 4] + p[BITER * 4 + 1] + p[BITER * 4 + 2] + p[BITER * 4 + 3];
  return torn ? p[BITER * 4 + BITER] / torn : NaN;
};
const closed = of("cling").filter((r) => fromBiters(r, late(r)) > 0.5).length;

// ---- The page.
say("# Round 5 · Cling · tables" + (REHEARSAL ? " · REHEARSAL on development seeds, not the panel" : ""));
say();
say("## Failure conditions");
say();
if (failures.length) for (const f of failures) say("- **" + f + "**");
else say("None met. " + reachedIn("cling") + " of " + N + " `cling` tanks reached generation " + TARGET + ". Empty at day " + SHORT + ": `cling` " + emptyBy("cling", SHORT) + ", `shadow` " + emptyBy("shadow", SHORT) + ". In `shadow`, large mouths' mean `hold` was above small mouths' in " + sorted.up + " and below in " + sorted.down + " of " + sorted.scored + " tanks scored" + (bar(sorted.scored) === Infinity ? " (fewer than 8: no bar)." : " (bar " + bar(sorted.scored) + ")."));
say();
say("Made by `analyze.ts` from `" + path.split("/").pop() + "`. Seeds " + seeds[0] + " to " + seeds[N - 1] + ". Long arms run to median generation " + TARGET + " (limit day " + CAP + ", and never less than day " + SHORT + "); short arms to day " + SHORT + ". The late window is each tank's own days from median generation " + Math.floor(0.9 * TARGET) + " to " + TARGET + ". The early window is days " + (SHORT - (SHORT >> 2)) + " to " + SHORT + "." + (DROPPED.length ? " Dropped, as the plan allows: " + DROPPED.join(", ") + "." : "") + " Source: `" + runs[0].source + "`.");
say();
say("## Verdicts");
say();
if (closed >= Math.min(8, N)) say("**Biters feed mostly on each other.** In " + closed + " of " + N + " `cling` tanks, over the late window, more than half of the oil that small-mouthed biters tore came from bodies that were biters themselves. A biter here is not shown to live off the bodies that do not bite.");
if (clumps >= Math.min(8, N)) say("**A tank of clumps.** In " + clumps + " of " + N + " `cling` tanks more than half of all bodies were holding or held over the late window.");
say("| # | Claim | Result | Verdict |");
say("|---|---|---|---|");
say("| **P** | Within the small-mouthed form, a lineage comes to live by holding beside one that does not | Late window: both conditions in " + P.n + " of " + N + " `cling` tanks (8 asked; the daily count alone in " + sum(P.count.map(Number)) + ", children taking the parent's class alone in " + sum(P.bred.map(Number)) + "). Early window against `scramble`: " + P.vs.text + " | **" + (P.met ? "met" : "not met") + "** |");
say("| S1 | Attachment is selected: mean `hold` in `cling` above `shadow` | Day " + SHORT + ": " + S1.at.text + ". Late window: " + S1.late.text + " | " + (sorted.void ? "void" : S1.at.met && S1.late.met ? "met" : S1.at.against && S1.late.against ? "selected against" : S1.at.met || S1.late.met ? "not shown (met on one of the two readings)" : "not shown") + " |");
say("| S1b | Biting is selected beyond riding: `cling` above `ride` | Late window: " + S1b.text + " | " + voided(S1b) + " |");
say("| S2 | Holds spare the host | In " + S2.ok + " of " + S2.scored + " tanks scored (those that reached the late window with fewer than " + PAIRS + " followed hosts are left out), the hosts' share alive a day on was at least three quarters of their pairs'" + (bar(S2.scored) === Infinity ? " (fewer than 8 scored: no claim)" : ", bar " + bar(S2.scored)) + " | " + (bar(S2.scored) === Infinity ? "no claim" : S2.met ? "met" : "not met") + " |");
say("| S3 | Holding, not biting alone, makes the class: P's daily count in `cling` against `nip` | " + S3.text + " | " + (S3.text.includes("no claim") ? "no claim" : S3.met ? "met" : "not met") + " |");
say("| S4 | Riding pays with nothing taken: `ride` above `shadow` | Late window: " + S4.text + " | " + voided(S4) + " |");
say("| D | In `shadow` at day " + MID + ", large mouths' number for *up* is above small mouths' | " + tally(Dv.up, Dv.scored) + " of the tanks with " + FEW + " of each | " + (bar(Dv.scored) === Infinity ? "no claim" : Dv.met ? "met" : "not met") + " |");
say();
if (S1.at.met && S1.late.met && !S1b.met && !sorted.void) say("S1 is met and S1b is not: holding pays, and a holder that does not swim saves oil. Biting is not shown to be why.");
if (S4.met && !sorted.void) say("S4 is met. It reads \"holding pays\": a holder does not swim and so saves oil. It does not read \"being carried somewhere pays\".");
say(P.met ? "On the premise that one supplied food gives at most two ways of living: wrong for this world." : "On the premise that one supplied food gives at most two ways of living: not contradicted here, which is less than confirmed. Round 6 goes to foods.");
say();

say("## P, tank by tank");
say();
say("Small-mouthed bodies only. A body's class is set once, when it first divides or when it dies: biter if half or more of what it had kept came from mouthfuls off bodies, non-biter if under a tenth, mixed between, unclassed under 8 units.");
say();
say("| Seed | Late window (days) | Fewest biters on a day | Fewest non-biters | Classed children of biters: took the class | Of non-biters | Both conditions | Early window: `cling` | `scramble` |");
say("|---|---|---|---|---|---|---|---|---|");
const least = (r: Row, w: Win, c: number) => Math.min(...days(w).map((d) => r.daily.diet[d - 1][c]));
const kid = (r: Row, w: Win, c: number, all = false) => {
  const k = children(r, w, c, all);
  return k.same + " of " + k.classed + (k.classed ? " (" + pct(k.share) + ")" : "");
};
seeds.forEach((s, i) => {
  const r = run("cling", s)!,
    w = late(r);
  const cells = inside(r, w) ? [w[0] + " to " + w[1], least(r, w, BITER), least(r, w, NON), kid(r, w, BITER), kid(r, w, NON)] : ["not reached", "", "", "", ""];
  say("| " + [s, ...cells, P.lateMet[i] ? "yes" : "no", P.early.cling[i] ? "yes" : "no", P.early.scramble[i] ? "yes" : "no"].join(" | ") + " |");
});
say();
say("The same two conditions in every arm, and what the classes looked like on the last day of each window (small mouths: biters / non-biters / mixed / unclassed; medians over tanks).");
say();
say("| Arm | Early window: tanks meeting the daily count | Meeting both | Day " + SHORT + " census | Late window: daily count | Both | Census at its end |");
say("|---|---|---|---|---|---|---|");
const census = (rs: Row[], day: (r: Row) => number) => [0, 1, 2, 3].map((c) => show(median(rs.filter((r) => day(r) > 0).map((r) => r.daily.diet[day(r) - 1][c])), 0)).join(" / ");
for (const arm of ARMS) {
  const rs = of(arm);
  const e = rs.filter((r) => dailyCount(r, early(r))).length,
    eb = rs.filter((r) => pMet(r, early(r))).length;
  const longArm = LONG.includes(arm);
  say("| `" + arm + "` | " + e + " | " + eb + " | " + census(rs, (r) => (r.days >= SHORT ? SHORT : 0)) + " | " + (longArm ? rs.filter((r) => dailyCount(r, late(r))).length + " | " + rs.filter((r) => pMet(r, late(r))).length + " | " + census(rs, (r) => r.reached) : "not run | | ") + " |");
}
say();
say("Children over every form, pooled over tanks: of the classed children of biters, how many were biters; of non-biters, non-biters. Not scored.");
say();
say("| Arm | Early window: children of biters | Of non-biters | Late window: children of biters | Of non-biters |");
say("|---|---|---|---|---|");
for (const arm of ARMS) {
  const pooled = (win: (r: Row) => Win | null, c: number) => {
    let classed = 0,
      same = 0;
    for (const r of of(arm)) {
      const w = win(r);
      if (!inside(r, w)) continue;
      const x = children(r, w, c, true);
      classed += x.classed;
      same += x.same;
    }
    return same + " of " + classed + (classed ? " (" + pct(same / classed) + ")" : "");
  };
  say("| `" + arm + "` | " + pooled(early, BITER) + " | " + pooled(early, NON) + " | " + (LONG.includes(arm) ? pooled(late, BITER) + " | " + pooled(late, NON) : "not run | ") + " |");
}
say();
say("Where a body's first hold was, by the class that body came to have (pooled over tanks, holds begun in the window; a body whose class was never set is left out). Diet can pass down by place: a child is born beside what its parent holds. Every arm is read over the early window, the days P's comparison with `scramble` uses; the long arms are read again over the late window.");
say();
say("| Window | Arm | Biters: first holds | On what the parent held at its birth | On the parent | Non-biters: first holds | On what the parent held | On the parent |");
say("|---|---|---|---|---|---|---|---|");
for (const [name, win, arms] of [
  ["Early", early, ARMS],
  ["Late", late, LONG],
] as const)
  for (const arm of arms) {
    const f = new Array<number>(12).fill(0);
    for (const r of of(arm)) {
      const w = win(r);
      if (inside(r, w)) over(r, w, "first").forEach((v, i) => (f[i] += v));
    }
    const part = (c: number, j: number) => (f[c * 3] ? f[c * 3 + j] + " (" + pct(f[c * 3 + j] / f[c * 3]) + ")" : "none");
    say("| " + name + " | `" + arm + "` | " + f[BITER * 3] + " | " + part(BITER, 2) + " | " + part(BITER, 1) + " | " + f[NON * 3] + " | " + part(NON, 2) + " | " + part(NON, 1) + " |");
  }
say();

say("## The inherited number");
say();
say("Mean `hold` over all bodies of a tank (0 to 8; founders 0). Each row is one seed.");
say();
say("| Seed | Day " + SHORT + ": `cling` | `shadow` | `nip` | `ride` | `scramble` | `any` | `weed` | Late window: `cling` | `shadow` | `nip` | `ride` |");
say("|---|---|---|---|---|---|---|---|---|---|---|---|");
const cell = (arm: string, s: number, f: (r: Row | undefined) => Q | null) => (has(arm) ? show(float(f(run(arm, s)))) : "dropped");
for (const s of seeds) say("| " + [s, ...["cling", "shadow", "nip", "ride", "scramble", "any", "weed"].map((a) => cell(a, s, (r) => holdOn(r, SHORT))), ...LONG.map((a) => cell(a, s, (r) => holdOver(r, late(r))))].join(" | ") + " |");
say("| median | " + [...["cling", "shadow", "nip", "ride", "scramble", "any", "weed"].map((a) => (has(a) ? show(median(of(a).map((r) => float(holdOn(r, SHORT))))) : "dropped")), ...LONG.map((a) => show(median(of(a).map((r) => float(holdOver(r, late(r)))))))].join(" | ") + " |");
say();
say("By form, over the late window (medians over the tanks that have both forms on every day of it):");
say();
say("| Arm | Small mouths | Large mouths | Tanks |");
say("|---|---|---|---|");
for (const arm of LONG) {
  const v = of(arm)
    .filter((r) => inside(r, late(r)))
    .map((r) => [holdOfForm(r, late(r)!, 0), holdOfForm(r, late(r)!, 1)])
    .filter(([a, b]) => a && b);
  say("| `" + arm + "` | " + show(median(v.map((x) => float(x[0])))) + " | " + show(median(v.map((x) => float(x[1])))) + " | " + v.length + " |");
}
say();

say("## When each tank got there");
say();
say("The day the median generation first reached " + TARGET + " (limit day " + CAP + "), and the day a tank emptied.");
say();
say("| Seed | " + LONG.map((a) => "`" + a + "`").join(" | ") + " |");
say("|---|---|---|---|---|");
for (const s of seeds) say("| " + [s, ...LONG.map((a) => { const r = run(a, s)!; return (r.reached > 0 ? "day " + r.reached : "not reached (generation " + r.daily.gen[r.days - 1] + ")") + (r.extinct >= 0 ? ", empty on day " + Math.ceil(r.extinct / 960) : ""); })].join(" | ") + " |");
say();
say("| Arm | Reached generation " + TARGET + " | Empty by day " + SHORT + " | Empty by the end | Lasting: 10 of each of Veer's forms on every day of the late window | The same over the early window |");
say("|---|---|---|---|---|---|");
const lasting = (r: Row, w: Win | null) => inside(r, w) && days(w).every((d) => forms(r, d)[0] >= FEW && forms(r, d)[1] >= FEW);
for (const arm of ARMS) {
  const rs = of(arm);
  const longArm = LONG.includes(arm);
  say("| `" + arm + "` | " + (longArm ? reachedIn(arm) + " of " + N : "not run") + " | " + emptyBy(arm, SHORT) + " | " + rs.filter((r) => r.extinct >= 0).length + " | " + (longArm ? rs.filter((r) => lasting(r, late(r))).length + " of " + N : "not run") + " | " + rs.filter((r) => lasting(r, early(r))).length + " of " + N + " |");
}
say();

say("## Holds");
say();
say("Holds on bodies, pooled over tanks, in each arm's scored window (late for the long arms, early for the others). Oil saved is what a holder's own steering would have cost it while it held, in expectation.");
say();
say("| Arm | Holds ended | Median hold of the tank means (ticks) | Mouthfuls per hold | Oil torn per hold | Oil saved per hold | Ended: let go | Holder died | Host starved | Host swallowed | Host drained | Host gone, unnamed |");
say("|---|---|---|---|---|---|---|---|---|---|---|---|");
const scoredWin = (arm: string, r: Row) => (LONG.includes(arm) ? late(r) : early(r));
for (const arm of ARMS) {
  const rs = of(arm).filter((r) => inside(r, scoredWin(arm, r)));
  const h = new Array<number>(20).fill(0),
    e = new Array<number>(ENDS.length).fill(0);
  const ticks: number[] = [];
  for (const r of rs) {
    const x = over(r, scoredWin(arm, r)!, "holds");
    x.forEach((v, i) => (h[i] += v));
    over(r, scoredWin(arm, r)!, "ends").forEach((v, i) => (e[i] += v));
    const n = x[0] + x[5] + x[10] + x[15];
    if (n) ticks.push((x[1] + x[6] + x[11] + x[16]) / n);
  }
  const n = h[0] + h[5] + h[10] + h[15];
  const per = (j: number, scale = 1) => (n ? show((h[j] + h[5 + j] + h[10 + j] + h[15 + j]) / n / scale) : "none");
  const ended = sum(e);
  say("| `" + arm + "` | " + n + " | " + show(median(ticks), 0) + " | " + per(2) + " | " + per(3) + " | " + per(4, 65536) + " | " + e.map((v) => (ended ? pct(v / ended) : "none")).join(" | ") + " |");
}
say();
if (has("weed")) {
  const l = new Array<number>(8).fill(0);
  for (const r of of("weed")) if (inside(r, early(r))) over(r, early(r)!, "leafHolds").forEach((v, i) => (l[i] += v));
  const per = (j: number, scale = 1) => (l[0] ? show(l[j] / l[0] / scale) : "none");
  say("Holds on leaves in `weed`, early window, pooled, kept apart from the holds on bodies above: " + l[0] + " ended; " + per(1) + " ticks each on average; " + per(2) + " mouthfuls, " + per(3) + " oil torn and " + per(4, 65536) + " oil saved per hold; ended by letting go " + (l[0] ? pct(l[5] / l[0]) : "none") + ", by the holder dying " + (l[0] ? pct(l[6] / l[0]) : "none") + ", otherwise " + (l[0] ? pct(l[7] / l[0]) : "none") + ".");
  say();
}
say("Which form holds which (holds ended in the scored window, pooled): holder → host.");
say();
say("| Arm | Small → small | Small → large | Large → small | Large → large | Share of bodies that are large-mouthed |");
say("|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const rs = of(arm).filter((r) => inside(r, scoredWin(arm, r)));
  const h = [0, 0, 0, 0];
  let big = 0,
    all = 0;
  for (const r of rs) {
    const w = scoredWin(arm, r)!;
    const x = over(r, w, "holds");
    [0, 1, 2, 3].forEach((j) => (h[j] += x[j * 5]));
    for (const d of days(w)) {
      big += forms(r, d)[1];
      all += bodies(r, d);
    }
  }
  say("| `" + arm + "` | " + h.join(" | ") + " | " + (all ? pct(big / all) : "none") + " |");
}
say();
say("Mouthfuls off bodies per body-day, and the share of all oil swallowed that was mouthfuls off bodies, in the scored window (median over tanks).");
say();
say("| Arm | Mouthfuls per body-day | Share of oil swallowed: mouthfuls off bodies | Bodies swallowed whole | Leaf |");
say("|---|---|---|---|---|");
const F = FOODS.length;
for (const arm of ARMS) {
  const rs = of(arm).filter((r) => inside(r, scoredWin(arm, r)));
  const rate: number[] = [],
    share: number[][] = [[], [], []];
  for (const r of rs) {
    const w = scoredWin(arm, r)!;
    // Body-days lived, counted tick by tick: a body that bit and died before
    // the day's census still lived the ticks it lived.
    const bodyDays = sum(over(r, w, "ticks")) / 960;
    rate.push(bodyDays ? sum(over(r, w, "nips")) / bodyDays : NaN);
    const m = over(r, w, "matter");
    const total = sum(m);
    ["bite", "flesh", "leaf"].forEach((f, j) => share[j].push(total ? (m[FOODS.indexOf(f as (typeof FOODS)[number])] + m[F + FOODS.indexOf(f as (typeof FOODS)[number])]) / total : NaN));
  }
  say("| `" + arm + "` | " + show(median(rate)) + " | " + share.map((v) => pct(median(v))).join(" | ") + " |");
}
say();

say("Who is bitten. Of the oil small-mouthed biters tore from bodies of any form in the scored window, the share from each class of body (classes by what a body has kept so far), pooled over tanks; and the number of tanks where more than half came from biters.");
say();
say("| Arm | From biters | From non-biters | From mixed | From unclassed | Tanks over half from biters |");
say("|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const rs = of(arm).filter((r) => inside(r, scoredWin(arm, r)));
  const p = [0, 0, 0, 0];
  for (const r of rs) over(r, scoredWin(arm, r)!, "prey").slice(0, 4).forEach((v, i) => (p[i] += v));
  const torn = sum(p);
  say("| `" + arm + "` | " + p.map((v) => (torn ? pct(v / torn) : "none")).join(" | ") + " | " + rs.filter((r) => fromBiters(r, scoredWin(arm, r)) > 0.5).length + " |");
}
say();

say("## S2: what became of a host");
say();
say("One hold in 16 had its host followed for a day beside the unheld body of the same form whose oil was nearest. `cling`, late window.");
say();
say("| Seed | Hosts followed | Host alive or divided a day on | Its pair | Three quarters of the pair's share reached |");
say("|---|---|---|---|---|");
seeds.forEach((s, i) => {
  const x = S2.v[i];
  say("| " + [s, x.n, pct(x.host), pct(x.other), run("cling", s)!.reached < 0 ? "no (generation " + TARGET + " not reached)" : x.n >= PAIRS ? (spared(x) ? "yes" : "no") : "not scored (fewer than " + PAIRS + ")"].join(" | ") + " |");
});
say();
if (has("any")) {
  const v = of("any").map((r) => fate(r, early(r)));
  const n = sum(v.map((x) => x.n));
  say("`any`, early window, pooled: " + n + " hosts followed; " + pct(sum(v.map((x) => (x.n ? x.host * x.n : 0))) / n) + " alive or divided a day on, against " + pct(sum(v.map((x) => (x.n ? x.other * x.n : 0))) / n) + " of their pairs.");
  say();
}

say("## Clumps");
say();
say("Share of bodies holding or held, and holding on to a host that has three or more holders, over the scored window (median over tanks; and the number of tanks where more than half were holding or held).");
say();
say("| Arm | Holding or held | On a host with three or more holders | Tanks over half |");
say("|---|---|---|---|");
for (const arm of ARMS) {
  const v = of(arm).map((r) => clumped(r, scoredWin(arm, r)));
  say("| `" + arm + "` | " + pct(median(v.map((x) => x.share))) + " | " + pct(median(v.map((x) => x.three))) + " | " + v.filter((x) => x.share > 0.5).length + " |");
}
say();

say("## D: the dive, owed from round 4");
say();
say("`shadow` at day " + MID + ": mean inherited number for *up* in each form, and how many bodies of each.");
say();
say("| Seed | Small mouths | Large mouths | Bodies | Large above small |");
say("|---|---|---|---|---|");
seeds.forEach((s, i) => {
  const x = Dv.v[i];
  say("| " + [s, show(x[0]), show(x[1]), x[2] + " / " + x[3], x[2] >= FEW && x[3] >= FEW ? (x[4] > 0 ? "yes" : "no") : "not scored"].join(" | ") + " |");
});
say();
say("Median height of each form at day " + MID + " (0 the sand, 1 the surface; median over tanks; not claimed):");
say();
say("| Arm | Small mouths | Large mouths |");
say("|---|---|---|");
for (const arm of ARMS) {
  const v = of(arm)
    .map((r) => r.series.find((x: Row) => x.day === MID - (MID % 10))?.height)
    .filter(Boolean);
  const mid = (c: number) => show(median(v.map((x: (number | null)[]) => x[c] ?? NaN)));
  say("| `" + arm + "` | " + mid(0) + " | " + mid(1) + " |");
}
say();

say("## Read, not claimed");
say();
if (has("any")) {
  const rs = of("any");
  const count = rs.filter((r) => dailyCount(r, early(r))).length;
  // The mixed class is the largest of the three classes, among small
  // mouths, summed over the days of the window.
  const mixedMost = rs.filter((r) => {
    const w = early(r);
    if (!inside(r, w)) return false;
    const d = over(r, w, "diet");
    return d[MIXED] > d[BITER] && d[MIXED] > d[NON];
  }).length;
  const line = count === 0 && mixedMost >= Math.min(8, N) ? "with the line out of the way, everybody bites a little" : count >= Math.min(8, N) ? "the line at twice the gape is not what makes the class" : "inconclusive";
  say("- **`any`** (early window): P's daily count met in " + count + " of " + N + " tanks; the mixed class the largest in " + mixedMost + ". Reading: **" + line + "**.");
} else say("- **`any`**: dropped.");
if (has("weed")) {
  const rs = of("weed");
  const grazers = rs.filter((r) => {
    const w = early(r);
    return inside(r, w) && days(w).every((d) => r.daily.graze[d - 1][0] >= FEW);
  }).length;
  say("- **`weed`** (early window): at least " + FEW + " grazers on every day in " + grazers + " of " + N + " tanks. Reading: **" + (grazers >= Math.min(8, N) ? "grazing arises where leaves can be held" : "grazing is not shown") + "**. Holds on leaves ended in the window, pooled: " + sum(rs.filter((r) => inside(r, early(r))).map((r) => over(r, early(r)!, "leafHolds")[0])) + ". Whether grazers are a class apart, by the three-quarters rule and not claimed: " + (() => {
    const k = new Array<number>(16).fill(0);
    for (const r of rs) if (inside(r, early(r))) over(r, early(r)!, "kidsGraze").forEach((v, i) => (k[i] += v));
    const line = (c: number, name: string) => {
      const classed = k[c * 4] + k[c * 4 + 1] + k[c * 4 + 2];
      return "of " + classed + " classed children of " + name + ", " + k[c * 4 + c] + (classed ? " (" + pct(k[c * 4 + c] / classed) + ")" : "") + " took the class";
    };
    // The rule is a tank's: 20 classed children of each parent class, and
    // three quarters of each taking the parent's class.
    const tanks = rs.filter((r) => {
      const w = early(r);
      if (!inside(r, w)) return false;
      const x = over(r, w, "kidsGraze");
      return [0, 1].every((c) => {
        const classed = x[c * 4] + x[c * 4 + 1] + x[c * 4 + 2];
        return classed >= ENOUGH && 4 * x[c * 4 + c] >= 3 * classed;
      });
    }).length;
    return "met for both parent classes in " + tanks + " of " + N + " tanks; pooled over tanks, " + line(0, "grazers") + "; " + line(1, "non-grazers");
  })() + ".");
} else say("- **`weed`**: dropped.");
say("- **Clumps**: more than half of all bodies holding or held over the late window in " + clumps + " of " + N + " `cling` tanks.");
{
  const keep = (arm: string) => of(arm).map((r) => lasting(r, late(r)));
  const vs = between(keep("shadow"), keep("cling"));
  const supply = (arm: string) => sum(of(arm).map((r) => sum(r.daily.births.slice(0, SHORT).map((b: number[]) => b[1]))));
  say("- **Lasting**: 10 of each of Veer's forms on every day of the late window, `shadow` against `cling`: " + vs.text + ". Reading: **" + (vs.met ? "holding cost the tank its large-mouthed form" : "not shown to cost the tank a form") + "**. Large-mouthed children born to small-mouthed parents by day " + SHORT + ", all tanks: `cling` " + supply("cling") + ", `shadow` " + supply("shadow") + ". Round 4's `veer` kept 10 of each form in 11 of 12 tanks.");
}
say("- **Which form is held**: table above.");
console.log(out.join("\n"));
