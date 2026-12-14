// Round 4 tables, from the panel's lines.
//   deno run --no-lock --allow-read docs/emergence/rounds/04/analyze.ts docs/emergence/rounds/04/panel.jsonl > docs/emergence/rounds/04/tables.md
// Every rule here is PLAN.md's, written before the panel. The failure
// conditions are worked out first and printed before any other sentence.
// A file that is not a whole panel is refused: no table is printed from it.
// `--dropped remains` or `--dropped remains,plain` accepts a panel run
// without those arms, the only two the plan allows to be dropped.
import { FOODS, WEIGHTS } from "../../../../apps/lab/src/emergence/r04/model.ts";

const path = Deno.args[0];
if (!path) throw Error("Usage: analyze.ts panel.jsonl [--dropped remains[,plain]]");
const DROPPED = Deno.args[1] === "--dropped" ? (Deno.args[2] ?? "").split(",") : [];
if (DROPPED.some((a) => a !== "remains" && a !== "plain") || (DROPPED.includes("plain") && !DROPPED.includes("remains"))) throw Error("Only `remains`, then `plain`, may be dropped");
// deno-lint-ignore no-explicit-any
type Row = any;
const rows: Row[] = Deno.readTextFileSync(path).trim().split("\n").map((l) => JSON.parse(l));
const runs = rows.filter((r) => r.job === "run");
if (!runs.length) throw Error("No runs in " + path);
const REHEARSAL = rows.some((r) => r.rehearsal);
const ARMS = ["veer", "plain", "shadow", "scramble", "no-prey", "gape", "remains"].filter((a) => !DROPPED.includes(a));
// The panel is seeds 401 to 412, to day 400, copied at day 200. A rehearsal
// is checked against its own sizes, and is marked on every page.
const MID: number = REHEARSAL ? runs[0].mid : 200;
const DAYS: number = REHEARSAL ? Math.max(...runs.map((r) => r.days)) : 400;
const WINDOWS: [number, number][] = [
  [MID - 50, MID],
  [DAYS - 100, DAYS],
];
const seeds: number[] = REHEARSAL ? [...new Set(runs.map((r) => r.seed as number))].sort((a, b) => a - b) : Array.from({ length: 12 }, (_, i) => 401 + i);
const N = seeds.length;
const SALTS = [1, 2, 3];
const DEAF = ["none", "larger", "smaller", "smaller and food"];

// ---- Is this a whole panel? Every problem is listed and nothing is scored.
const problems: string[] = [];
{
  const failed = rows.filter((r) => r.job === "failed");
  if (failed.length) problems.push(failed.length + " jobs failed: " + failed.map((r) => r.args).join("; "));
  const live = rows.filter((r) => r.job !== "failed");
  if (live.some((r) => !!r.rehearsal !== REHEARSAL)) problems.push("rehearsal and panel lines are mixed");
  const odd = live.filter((r) => !["run", "tested", "garden", "deaf", "still"].includes(r.job) || !seeds.includes(r.seed));
  if (odd.length) problems.push(odd.length + " lines of an unknown job or seed (seeds " + [...new Set(odd.map((r) => r.seed))].join(", ") + ")");
  const want = (what: string, found: number, asked: number) => {
    if (found !== asked) problems.push(what + ": " + found + " lines, " + asked + " asked for");
  };
  for (const seed of seeds) {
    for (const arm of ARMS) {
      const mine = runs.filter((r) => r.arm === arm && r.seed === seed);
      want("run " + arm + " " + seed, mine.length, 1);
      const days = arm === "no-prey" ? MID : DAYS;
      for (const r of mine) {
        if (r.days !== days || r.daily.length !== days) problems.push("run " + arm + " " + seed + " ran " + r.days + " days, " + days + " asked for");
        if (r.mid !== MID || JSON.stringify(r.windows) !== JSON.stringify(WINDOWS)) problems.push("run " + arm + " " + seed + " used other windows");
      }
    }
    const t = rows.filter((r) => r.job === "tested" && r.seed === seed);
    want("tested " + seed, t.length, 1);
    const still = rows.filter((r) => r.job === "still" && r.seed === seed);
    want("still " + seed, still.length, 1);
    for (const r of still) if (r.from !== MID || r.days !== DAYS || r.daily.length !== DAYS - MID) problems.push("still " + seed + " is not days " + MID + " to " + DAYS);
    if (t.length !== 1) continue;
    const snap = t[0].veer[0] + t[0].veer[1] > 0;
    for (const kind of DEAF) for (const salt of SALTS) want("deaf " + kind + " " + seed + "/" + salt, rows.filter((r) => r.job === "deaf" && r.seed === seed && r.kind === kind && r.salt === salt).length, snap ? 1 : 0);
    const due: Record<string, boolean> = {
      hunters: t[0].testable,
      hunted: t[0].testable && t[0].unhunted[0] > 0,
      unhunted: t[0].testable && t[0].unhunted[0] >= t[0].enough,
      drifted: t[0].testable && t[0].shadow[0] > 0,
    };
    for (const kind of Object.keys(due)) for (const salt of SALTS) want("garden " + kind + " " + seed + "/" + salt, rows.filter((r) => r.job === "garden" && r.seed === seed && r.kind === kind && r.salt === salt).length, due[kind] ? 1 : 0);
  }
  want("runs", runs.filter((r) => seeds.includes(r.seed)).length, ARMS.length * N);
}
if (problems.length) {
  console.error("Not a whole panel. Nothing is scored.\n- " + problems.slice(0, 40).join("\n- ") + (problems.length > 40 ? "\n- and " + (problems.length - 40) + " more" : ""));
  Deno.exit(1);
}
const run = (arm: string, seed: number): Row | undefined => runs.find((r) => r.arm === arm && r.seed === seed);
const has = (arm: string) => runs.some((r) => r.arm === arm);
const out: string[] = [];
const say = (s = "") => out.push(s);
const median = (v: number[]) => {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const show = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : Number.isNaN(x) ? "none" : x > 0 ? "∞" : "−∞");
const pct = (x: number) => (Number.isFinite(x) ? (100 * x).toFixed(0) + "%" : "none");

// The bar: the smallest count a fair coin reaches with chance under 1 in 20,
// for the number of tanks scored. Fewer than 8 scored: no claim.
function bar(n: number) {
  if (n < 8) return Infinity;
  const choose = (a: number, b: number) => {
    let c = 1;
    for (let i = 0; i < b; i++) c = (c * (a - i)) / (i + 1);
    return c;
  };
  for (let k = 0; k <= n; k++) {
    let p = 0;
    for (let j = k; j <= n; j++) p += choose(n, j);
    if (p / 2 ** n <= 0.05) return k;
  }
  return Infinity;
}
const met = (count: number, scored: number) => count >= bar(scored);
const tally = (count: number, scored: number) => (bar(scored) === Infinity ? count + " of " + scored + " (too few scored for a bar)" : count + " of " + scored + ", bar " + bar(scored));
const verdict = (count: number, scored: number) => (bar(scored) === Infinity ? "no claim (" + scored + " scored)" : tally(count, scored) + (met(count, scored) ? ": met" : ": not met"));

// Columns of a listed body: type, adult, mouth, pace, the five weights,
// layer, mark, founder, generation.
const W_AT = 4;
const FEW = 10;
// A class's score on a weight: the share holding it above 0 less the share
// holding it below. NaN for a class of fewer than FEW bodies.
function score(r: Row | undefined, day: number, cls: number, weight: (typeof WEIGHTS)[number]) {
  const list: number[][] = (r?.lists?.[day] ?? []).filter((b: number[]) => +(b[0] > 0) === cls);
  if (list.length < FEW) return NaN;
  const k = W_AT + WEIGHTS.indexOf(weight);
  return (list.filter((b) => b[k] > 0).length - list.filter((b) => b[k] < 0).length) / list.length;
}
const classes = (types: number[]) => [types[0], types[1] + types[2]];
// Both forms on every day of the last window, at least FEW of each.
const lasted = (r: Row | undefined) => {
  if (!r || r.days < DAYS) return false;
  const [a, b] = WINDOWS[1];
  return r.daily.slice(Math.max(0, a - 1), b).every((d: number[]) => classes(d).every((n) => n >= FEW));
};
const empty = (r: Row | undefined) => !!r && r.extinct >= 0;

// ---- Claims 1 to 3, and the same count in every arm that carries weights.
// In `plain` one weight answers to every body, so both classes are read on it.
const hunterOn = (_arm: string) => "small" as (typeof WEIGHTS)[number];
const preyOn = (arm: string) => (arm === "plain" ? "small" : "large") as (typeof WEIGHTS)[number];
function directions(arm: string) {
  const h = seeds.map((s) => score(run(arm, s), MID, 1, hunterOn(arm)));
  const p = seeds.map((s) => score(run(arm, s), MID, 0, preyOn(arm)));
  const hs = h.filter(Number.isFinite),
    ps = p.filter(Number.isFinite);
  const both = seeds.map((_, i) => Number.isFinite(h[i]) && Number.isFinite(p[i]));
  return {
    h,
    p,
    seek: hs.filter((x) => x > 0).length,
    seekN: hs.length,
    flee: ps.filter((x) => x < 0).length,
    fleeN: ps.length,
    split: seeds.filter((_, i) => both[i] && h[i] > 0 && p[i] < 0).length,
    splitN: both.filter(Boolean).length,
  };
}
const D: Record<string, ReturnType<typeof directions>> = {};
for (const arm of ["veer", "shadow", "scramble", "plain", "no-prey"]) if (has(arm)) D[arm] = directions(arm);

// ---- Gardens (claims 4 and 5): per tank, the median over replicates of the
// change in the share of marked bodies that carry weights raised in veer.
const tested = rows.filter((r) => r.job === "tested");
const testable = seeds.filter((s) => tested.find((t) => t.seed === s)?.testable);
function gardenScore(kind: string, seed: number) {
  const v = rows
    .filter((r) => r.job === "garden" && r.kind === kind && r.seed === seed)
    .map((r) => {
      const a = r.track[0],
        b = r.track[r.track.length - 1];
      return a[1] + a[2] && b[1] + b[2] ? b[1] / (b[1] + b[2]) - a[1] / (a[1] + a[2]) : NaN;
    })
    .filter(Number.isFinite);
  return v.length ? median(v) : NaN;
}
const G: Record<string, number[]> = {};
for (const kind of ["hunted", "drifted", "unhunted", "hunters"]) G[kind] = seeds.map((s) => gardenScore(kind, s));
// A tank with no score is NaN. A ratio over a rate of zero is infinite and
// is scored.
const any = (x: number) => !Number.isNaN(x);
const count = (v: number[], f: (x: number) => boolean) => v.filter((x) => any(x) && f(x)).length;
const scored = (v: number[]) => v.filter(any).length;
const above = seeds.map((_, i) => (Number.isFinite(G.hunted[i]) && Number.isFinite(G.unhunted[i]) ? G.hunted[i] - G.unhunted[i] : NaN));

// ---- Deafened copies (claims 6 and 7): per tank, the median over
// replicates of the rate in the deafened copy over the rate in its pair.
// Rates are per body-day of the class, counted every tick. A replicate in
// which the class is absent from either copy is not scored. Nothing happening
// in either copy: not scored. Nothing in the untouched copy and something in
// the deafened one: scored as higher by any factor.
function deafRatio(kind: string, seed: number, what: "eaten" | "taken") {
  const v: number[] = [];
  for (const r of rows.filter((r) => r.job === "deaf" && r.kind === kind && r.seed === seed)) {
    const pair = rows.find((q) => q.job === "deaf" && q.kind === "none" && q.seed === seed && q.salt === r.salt);
    if (!pair) continue;
    const k = what === "eaten" ? 0 : 1;
    if (!(r.time[k] > 0 && pair.time[k] > 0)) continue;
    const a = r[what] / r.time[k],
      b = pair[what] / pair.time[k];
    if (b > 0) v.push(a / b);
    else if (a > 0) v.push(Infinity);
  }
  return v.length ? median(v) : NaN;
}
const eatenUp = seeds.map((s) => deafRatio("larger", s, "eaten"));
const takenDown = seeds.map((s) => deafRatio("smaller", s, "taken"));
const takenDown2 = seeds.map((s) => deafRatio("smaller and food", s, "taken"));

// ---- Lasting (claim 8).
const lasting: Record<string, number[]> = {};
const emptied: Record<string, number[]> = {};
for (const arm of ["veer", "scramble", "shadow", "plain", "gape", "remains"]) {
  lasting[arm] = seeds.filter((s) => lasted(run(arm, s)));
  emptied[arm] = seeds.filter((s) => empty(run(arm, s)));
}

// ---- Remains (claim 10).
const REMAINS = FOODS.indexOf("remains");
function onRemains(seed: number) {
  const r = run("remains", seed);
  if (!r || r.days < DAYS) return { met: false, lines: [] as string[] };
  const [a, b] = WINDOWS[1];
  const m: number[][] = r.matter[2];
  const all = m.flat().reduce((x, y) => x + y, 0),
    tank = all ? m.reduce((x, row) => x + row[REMAINS], 0) / all : NaN;
  let met = false;
  const lines: string[] = [];
  for (const k of [0, 1, 2]) {
    const days: number[][] = r.daily.slice(Math.max(0, a - 1), b);
    const size = days.reduce((x, d) => x + d[k], 0) / days.length;
    const sum = m[k].reduce((x, y) => x + y, 0);
    const share = sum ? m[k][REMAINS] / sum : NaN;
    const ok = size >= FEW && share >= 0.5 && share >= 2 * tank;
    met ||= ok;
    lines.push(show(size, 0) + " bodies, " + pct(share));
  }
  return { met, lines, tank };
}

// ---- Failure conditions, decided first.
const failures: string[] = [];
// Fewer than 8 of 12, in proportion where a rehearsal runs fewer seeds.
if (testable.length < Math.ceil((2 * N) / 3)) failures.push("only " + testable.length + " of " + N + " `veer` tanks could be tested at day " + MID);
if (seeds.every((s) => (run("veer", s)?.first.middle ?? -1) < 0 && (run("veer", s)?.first.large ?? -1) < 0)) failures.push("the large-mouthed form never arose in `veer`: the authored pursuit was doing the work in Gape");
// `shadow` reaching a bar voids every claim about weights: 1 to 5 and the
// reading in 9. Claims 6 to 8 and 10 do not rest on drift being a fair coin.
const reached: string[] = [];
if (D.shadow.seek >= bar(D.shadow.seekN)) reached.push("claim 1 (" + D.shadow.seek + " of " + D.shadow.seekN + ")");
if (D.shadow.flee >= bar(D.shadow.fleeN)) reached.push("claim 2 (" + D.shadow.flee + " of " + D.shadow.fleeN + ")");
if (D.shadow.split >= 7) reached.push("claim 3 (" + D.shadow.split + " tanks)");
if (reached.length) failures.push("`shadow` reached the bar on " + reached.join(" and on ") + ": drift here is not a fair coin, and no claim about weights stands");
const VOID = reached.length > 0;
const weak = [D.shadow.seekN, D.shadow.fleeN].some((n) => n < 8) ? " (the check on drift is missing: `shadow` could be scored in only " + Math.min(D.shadow.seekN, D.shadow.fleeN) + " tanks)" : "";
const weights = (text: string) => (VOID ? "void: `shadow` reached its bar" : text + weak);
if (emptied.veer.length > emptied.gape.length) failures.push("more `veer` tanks were empty at day " + DAYS + " (" + emptied.veer.length + ") than `gape` tanks (" + emptied.gape.length + ")");

// ---- One verdict a claim.
const claim3 = (d: (typeof D)[string]) => (d.splitN < 8 ? "no claim (" + d.splitN + " scored)" : d.split + " of " + d.splitN + ", asked for 7" + (d.split >= 7 ? ": met" : ": not met"));
const renamed = met(D["no-prey"].flee, D["no-prey"].fleeN);
const hunted = { n: count(G.hunted, (x) => x > 0), of: scored(G.hunted) },
  more = { n: count(above, (x) => x > 0), of: scored(above) };
const claim4 = bar(hunted.of) === Infinity || bar(more.of) === Infinity ? "no claim (" + Math.min(hunted.of, more.of) + " scored)" : met(hunted.n, hunted.of) && met(more.n, more.of) ? "met" : "not met";
const lastingMet = lasting.veer.length >= 10 && !emptied.veer.length;
const res = has("remains") ? seeds.map(onRemains) : [];
const stills = seeds.map((s) => rows.find((r) => r.job === "still" && r.seed === s));
const stillKept = stills.filter((r) => {
  const [a, b] = WINDOWS[1];
  return r.daily.slice(Math.max(0, a - 1 - MID), b - MID).every((d: number[]) => classes(d).every((n) => n >= FEW));
}).length;

say("# Round 4 · Veer · tables");
say();
say(failures.length ? "**A failure, by the conditions written first: " + failures.join("; ") + ".**" : "No failure condition written beforehand was met.");
say();
if (REHEARSAL) say("**A REHEARSAL on development seeds, at reduced size. Not the panel. No verdict below counts.**\n");
if (DROPPED.length) say("**Dropped before the panel was run, as the plan allows: " + DROPPED.map((a) => "`" + a + "`").join(", ") + ".**\n");
say("Seeds " + seeds[0] + " to " + seeds[N - 1] + ", " + N + " an arm. Tanks copied for tests at day " + MID + "; runs to day " + DAYS + ". Small-mouthed: feeding gape 32 or less. Large-mouthed: over 32 (middle, 33 to 40, and large, over 40, together). A class of fewer than " + FEW + " bodies is not scored. The bar is the smallest count a fair coin reaches with chance under 1 in 20.");
say();

say("## Verdicts");
say();
say("| # | Claim | Verdict |");
say("|---|---|---|");
say("| 1 | Hunters come to hunt | " + weights(verdict(D.veer.seek, D.veer.seekN)) + " |");
say("| 2 | " + (renamed ? "Bodies avoid larger bodies (renamed: `no-prey` cleared its bar too, " + D["no-prey"].flee + " of " + D["no-prey"].fleeN + ")" : "Prey come to flee") + " | " + weights(verdict(D.veer.flee, D.veer.fleeN)) + " |");
say("| 3 | The forms steer differently | " + weights(claim3(D.veer)) + " |");
say("| 4 | Weights raised among hunters protect among hunters | " + weights(claim4 + ": above 0 among hunters in " + tally(hunted.n, hunted.of) + "; higher there than with none in " + tally(more.n, more.of)) + " |");
say("| 5 | Hunting weights pay | " + weights(verdict(count(G.hunters, (x) => x > 0), scored(G.hunters))) + " |");
say("| 6 | Sensing larger bodies is what protects prey | " + verdict(count(eatenUp, (x) => x >= 1.25), scored(eatenUp)) + " |");
say("| 7 | Sensing smaller bodies is what feeds hunters | " + verdict(count(takenDown, (x) => x <= 0.75), scored(takenDown)) + " |");
say("| 8 | It lasts, and steering that runs in a line is why | lasted in " + lasting.veer.length + " of " + N + ", " + emptied.veer.length + " empty: " + (lastingMet ? "met" : "not met") + "; " + (lastingMet && lasting.veer.length - lasting.scramble.length >= 5 ? "credited" : "not credited") + " to steering inherited down a line (`scramble` lasted in " + lasting.scramble.length + ") |");
say("| 9 | Is a sense of size needed? (a reading) | " + (D.plain ? weights(D.plain.splitN >= 8 && D.plain.split >= 7 ? "not needed: `plain` met its own claim 3 in " + D.plain.split + " of " + D.plain.splitN : "not shown without one (" + D.plain.split + " of " + D.plain.splitN + "); twelve seeds cannot show that one is needed") : "`plain` was dropped") + " |");
say("| 10 | Remains become somebody's living | " + (has("remains") ? res.filter((r) => r.met).length + " of " + N + ", asked for 8: " + (res.filter((r) => r.met).length >= 8 ? "met" : "not met") : "`remains` was dropped") + " |");
say();

say("## Every arm");
say();
say("Medians over tanks. Lasted: at least " + FEW + " of each class on every day " + WINDOWS[1][0] + " to " + WINDOWS[1][1] + ".");
say();
say("| Arm | Day " + MID + ": small, middle, large | Day " + DAYS + ": small, middle, large | Empty by the end | Lasted | First middle mouth, day | First large mouth, day |");
say("|---|---|---|---|---|---|---|");
for (const arm of ["veer", "plain", "shadow", "scramble", "no-prey", "gape", "remains"]) {
  if (!has(arm)) continue;
  const rs = seeds.map((s) => run(arm, s)).filter(Boolean);
  const at = (day: number) => [0, 1, 2].map((k) => show(median(rs.filter((r) => r.days >= day).map((r) => r.daily[day - 1][k])), 0)).join(", ");
  const firsts = (k: "middle" | "large") => {
    const v = rs.map((r) => r.first[k]).filter((t: number) => t >= 0);
    return v.length ? show(median(v) / 960, 0) + " (" + v.length + " tanks)" : "never";
  };
  const long = rs.some((r) => r.days >= DAYS);
  say("| `" + arm + "` | " + at(MID) + " | " + (long ? at(DAYS) : "not run") + " | " + rs.filter(empty).length + " | " + (long ? rs.filter(lasted).length + " of " + rs.length : "not run") + " | " + firsts("middle") + " | " + firsts("large") + " |");
}
say();

say("## Claims 1 to 3: which way the weights point");
say();
say("A tank's score on a weight is the share of the class holding it above 0 less the share holding it below 0, at day " + MID + ". Hunters: large-mouthed bodies, weight on smaller bodies. Prey: small-mouthed bodies, weight on larger bodies. In `plain` both use the one weight on all bodies.");
say();
say("| Arm | Hunters' score above 0 | Prey's score below 0 | Both in one tank (asked for 7) |");
say("|---|---|---|---|");
for (const [arm, d] of Object.entries(D)) {
  if (arm === "veer") say("| `veer` | " + weights(verdict(d.seek, d.seekN)) + " | " + weights(verdict(d.flee, d.fleeN)) + " | " + weights(claim3(d)) + " |");
  else if (arm === "shadow") say("| `shadow` (must stay under) | " + tally(d.seek, d.seekN) + (met(d.seek, d.seekN) ? ": REACHED" : "") + " | " + tally(d.flee, d.fleeN) + (met(d.flee, d.fleeN) ? ": REACHED" : "") + " | " + d.split + " of " + d.splitN + (d.split >= 7 ? ": REACHED" : "") + " |");
  else say("| `" + arm + "` | " + tally(d.seek, d.seekN) + " | " + tally(d.flee, d.fleeN) + " | " + d.split + " of " + d.splitN + " |");
}
if (renamed) say("\n`no-prey` cleared its own bar on claim 2: avoiding larger bodies pays without hunters, and the claim is renamed.");
say();
if (D.veer && D.shadow) {
  const pairs = (a: number[], b: number[], f: (x: number, y: number) => boolean) => {
    const ok = a.map((x, i) => [x, b[i]]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
    return ok.filter(([x, y]) => f(x, y)).length + " of " + ok.length;
  };
  say("Seed by seed, `veer` against `shadow`: hunters' score higher in `veer` in " + pairs(D.veer.h, D.shadow.h, (x, y) => x > y) + " seeds; prey's score lower in `veer` in " + pairs(D.veer.p, D.shadow.p, (x, y) => x < y) + ".");
  say();
}
say("| Seed | " + Object.keys(D).map((a) => "`" + a + "` hunters, prey").join(" | ") + " |");
say("|---|" + Object.keys(D).map(() => "---").join("|") + "|");
seeds.forEach((s, i) => say("| " + s + " | " + Object.values(D).map((d) => show(d.h[i]) + ", " + show(d.p[i])).join(" | ") + " |"));
say();
say("Mean weights by class at day " + MID + " (median over tanks of the tank mean; food, smaller, larger, up, roam):");
say();
say("| Arm | Small-mouthed | Large-mouthed |");
say("|---|---|---|");
for (const arm of ["veer", "plain", "shadow", "scramble", "no-prey", "gape", "remains"]) {
  if (!has(arm)) continue;
  const at = seeds.map((s) => run(arm, s)?.series.find((x: Row) => x.day === MID)).filter(Boolean);
  const cell = (c: number) => WEIGHTS.map((_, k) => show(median(at.filter((x) => classes(x.types)[c] >= FEW).map((x) => x.weights[c][k])), 1)).join(", ");
  say("| `" + arm + "` | " + cell(0) + " | " + cell(1) + " |");
}
say();

say("## Claims 4 and 5: the common gardens");
say();
say(testable.length + " of " + N + " `veer` tanks could be tested (at least 20 of each class at day " + MID + "). A tank's score is the median over three replicates of the change, over the garden's days, in the share of marked bodies carrying weights raised in `veer`.");
say();
say("| Garden | Score above 0 | Median score |");
say("|---|---|---|");
const names: Record<string, string> = {
  hunted: "Prey among hunters, against weights raised with no hunters",
  drifted: "Prey among hunters, against weights nobody selected (reported)",
  unhunted: "Prey with no hunters, against weights raised there (reported)",
  hunters: "Hunters, against weights nobody selected",
};
for (const kind of Object.keys(G)) say("| " + names[kind] + " | " + tally(count(G[kind], (x) => x > 0), scored(G[kind])) + " | " + show(median(G[kind].filter(any)), 3) + " |");
say("| Prey: higher among hunters than without | " + tally(more.n, more.of) + " | " + show(median(above.filter(any)), 3) + " |");
say();
say("Claim 4 asks for both the first row and the last: " + weights(claim4) + ". Claim 5 is the hunters' row: " + weights(verdict(count(G.hunters, (x) => x > 0), scored(G.hunters))) + ".");
say();
const fallback = [...new Set(rows.filter((r) => r.job === "garden" && r.fallback).map((r) => r.seed))];
if (fallback.length) say("Founder weights stood in for drifted ones among hunters in seeds " + fallback.join(", ") + ".\n");
say("| Seed | " + Object.keys(G).join(" | ") + " | hunted less unhunted |");
say("|---|" + Object.keys(G).map(() => "---").join("|") + "|---|");
seeds.forEach((s, i) => say("| " + s + " | " + Object.values(G).map((v) => show(v[i], 3)).join(" | ") + " | " + show(above[i], 3) + " |"));
say();

say("## Claims 6 and 7: one class deafened");
say();
say("Each rate is over the body-days of the class, counted every tick, in the deafened copy over the untouched copy of the same luck. A tank's number is the median over its scored replicates. A replicate where nothing happened in either copy is not scored; one where something happened only in the deafened copy is scored as higher by any factor (∞).");
say();
say("| Claim | Asked for | Tanks |");
say("|---|---|---|");
say("| 6. Small bodies eaten per head, where they do not sense larger bodies | at least 1.25 times | " + verdict(count(eatenUp, (x) => x >= 1.25), scored(eatenUp)) + "; median " + show(median(eatenUp.filter(any))) + " |");
say("| 7. Matter swallowed per large body, where they do not sense smaller bodies | at most 0.75 times | " + verdict(count(takenDown, (x) => x <= 0.75), scored(takenDown)) + "; median " + show(median(takenDown.filter(any))) + " |");
say("| The same, with food unsensed too | reported | " + count(takenDown2, (x) => x <= 0.75) + " of " + scored(takenDown2) + "; median " + show(median(takenDown2.filter(any))) + " |");
say();

say("## Claim 8: lasting");
say();
say("| Arm | Lasted | Empty by day " + DAYS + " | Seeds that lasted |");
say("|---|---|---|---|");
for (const arm of Object.keys(lasting)) if (has(arm)) say("| `" + arm + "` | " + lasting[arm].length + " of " + N + " | " + emptied[arm].length + " | " + (lasting[arm].join(", ") || "none") + " |");
say();
say("`veer` lasted in " + lasting.veer.length + " and is empty in " + emptied.veer.length + ": " + (lastingMet ? "the bar for lasting is met" : "the bar for lasting (10 of 12, none empty) is not met") + ". Against `scramble` (" + lasting.scramble.length + "): " + (lastingMet && lasting.veer.length - lasting.scramble.length >= 5 ? "credited to steering inherited down a line." : "not credited to steering inherited down a line."));
say();
for (const other of ["scramble", "shadow", "gape"]) {
  const a = lasting.veer.filter((s) => !lasting[other].includes(s)),
    b = lasting[other].filter((s) => !lasting.veer.includes(s));
  say("- `veer` lasted and `" + other + "` did not: " + (a.join(", ") || "no seed") + ". The reverse: " + (b.join(", ") || "no seed") + ".");
}
say();
{
  const [a, b] = WINDOWS[1];
  const origin = lasting.veer.length;
  say("The still copy (mutation off from day " + MID + "): both forms on every day " + a + " to " + b + " in " + stillKept + " of " + N + " copies, against " + origin + " of " + N + " originals. " + (stillKept >= 10 && origin < 10 ? "Reading written beforehand: the forms are stable, and evolution is what undoes them." : "Reading written beforehand: cannot say."));
  say();
}

if (D.plain) {
  say("## Claim 9: is a sense of size needed?");
  say();
  say("`plain`, on its own version of claim 3: " + D.plain.split + " of " + D.plain.splitN + " tanks (asked for 7). " + weights(D.plain.splitN >= 8 && D.plain.split >= 7 ? "A sense of size is not needed." : "Not shown without a sense of size. Twelve seeds cannot show that one is needed."));
  say();
}

if (has("remains")) {
  say("## Claim 10: remains");
  say();
  say("Over days " + WINDOWS[1][0] + " to " + WINDOWS[1][1] + ": mean bodies of each class of mouth, and the share of the matter it swallowed that was remains. Met where a class of " + FEW + " or more took at least half from remains and at least twice the tank's share.");
  say();
  say("| Seed | Small | Middle | Large | Tank's share | Met |");
  say("|---|---|---|---|---|---|");
  seeds.forEach((s, i) => say("| " + s + " | " + (res[i].lines.join(" | ") || "not run | | ") + " | " + pct(res[i].tank ?? NaN) + " | " + (res[i].met ? "yes" : "no") + " |"));
  say();
  say("Met in " + res.filter((r) => r.met).length + " of " + N + " tanks (asked for 8).");
  say();
}

say("## Test 2b: where thrust points");
say();
say("Over days " + (MID - 10) + " to " + MID + ", every " + 96 + " ticks: the cosine between a body's chosen thrust and the direction of the nearest wider body, and of the nearest narrower one, within sensing range. 1 is straight at it, -1 straight away, and a body that chose no thrust counts as 0. The mean over bodies sampled in a tank, then the median over tanks. In `shadow` no thrust depends on any body.");
say();
say("| Arm | Small-mouthed, toward wider | Small-mouthed, toward narrower | Large-mouthed, toward wider | Large-mouthed, toward narrower |");
say("|---|---|---|---|---|");
for (const arm of ["veer", "plain", "shadow", "scramble", "no-prey", "gape", "remains"]) {
  if (!has(arm)) continue;
  const rs = seeds.map((s) => run(arm, s)).filter(Boolean);
  const cell = (c: number, k: number) => show(median(rs.filter((r) => r.aim.n[c][k] > 0).map((r) => r.aim.toward[c][k] / r.aim.n[c][k])), 3);
  say("| `" + arm + "` | " + cell(0, 0) + " | " + cell(0, 1) + " | " + cell(1, 0) + " | " + cell(1, 1) + " |");
}
say();

say("## Where the forms sit");
say();
say("Bodies at day " + MID + " in seven layers of the water, lowest first, summed over tanks; and bodies swallowed by layer over days " + WINDOWS[0][0] + " to " + WINDOWS[0][1] + ".");
say();
say("| Arm | Small-mouthed | Large-mouthed | Swallows |");
say("|---|---|---|---|");
for (const arm of ["veer", "plain", "shadow", "scramble", "no-prey", "gape", "remains"]) {
  if (!has(arm)) continue;
  const rs = seeds.map((s) => run(arm, s)).filter((r) => r?.layers?.[MID]);
  const sum = (f: (r: Row) => number[]) => rs.reduce((acc: number[], r) => acc.map((v, i) => v + f(r)[i]), [0, 0, 0, 0, 0, 0, 0]).join(" ");
  say("| `" + arm + "` | " + sum((r) => r.layers[MID][0]) + " | " + sum((r) => r.layers[MID][1].map((v: number, i: number) => v + r.layers[MID][2][i])) + " | " + sum((r) => r.swallowsAt[1]) + " |");
}
say();

say("## What each class swallowed");
say();
say("Share of matter swallowed that was other bodies, by class, over days " + WINDOWS[0][0] + " to " + WINDOWS[0][1] + " and " + WINDOWS[1][0] + " to " + WINDOWS[1][1] + ", pooled over tanks.");
say();
say("| Arm | Small-mouthed | Large-mouthed | Small-mouthed, late | Large-mouthed, late |");
say("|---|---|---|---|---|");
const FLESH = FOODS.indexOf("flesh");
for (const arm of ["veer", "plain", "shadow", "scramble", "gape", "remains"]) {
  if (!has(arm)) continue;
  const rs = seeds.map((s) => run(arm, s)).filter(Boolean);
  const share = (w: number, c: number) => {
    let flesh = 0,
      all = 0;
    for (const r of rs)
      for (const k of c ? [1, 2] : [0]) {
        flesh += r.matter[w][k][FLESH];
        all += r.matter[w][k].reduce((x: number, y: number) => x + y, 0);
      }
    return all ? pct(flesh / all) : "none";
  };
  say("| `" + arm + "` | " + share(1, 0) + " | " + share(1, 1) + " | " + share(2, 0) + " | " + share(2, 1) + " |");
}
console.log(out.join("\n"));
