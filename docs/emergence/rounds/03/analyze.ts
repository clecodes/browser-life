// Round 3 analysis: reads the panel output, applies the criteria written in
// PLAN.md and writes tables.md beside it. Failure conditions are decided
// first and override every other sentence.
//   deno run --no-lock -A docs/emergence/rounds/03/analyze.ts [panel.jsonl] [--rehearsal]
import { ARMS, DAYS, ENOUGH, FORK_DAYS, FROM, KEEP, LIME_ENOUGH, LIME_SEEDS, REHEARSAL, SALTS, SEEDS, typeOf } from "./run.ts";
import { feeding, type Arm, type Genome } from "../../../../apps/lab/src/emergence/r03/model.ts";

const here = new URL(".", import.meta.url).pathname;
const rehearsing = Deno.args.includes("--rehearsal");
const file = Deno.args.find((a) => !a.startsWith("--")) ?? here + "panel.jsonl";
// deno-lint-ignore no-explicit-any
type Row = any;
const rows: Row[] = Deno.readTextFileSync(file).trim().split("\n").map((l) => JSON.parse(l));
const median = (v: number[]) => {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + "%" : "none");

// The panel is scored only at the plan's sizes. A rehearsal has to be asked
// for by name, and a rehearsal file left beside run.ts stops a real analysis.
if (REHEARSAL !== rehearsing) throw Error(REHEARSAL ? "rehearsal.json is present: remove it, or pass --rehearsal" : "--rehearsal was passed but there is no rehearsal.json");
if (!rehearsing) {
  const plan = [SEEDS.join() === "301,302,303,304,305,306,307,308,309,310,311,312", LIME_SEEDS.join() === "321,322,323,324,325,326,327,328,329,330,331,332", DAYS === 200, FROM === 150, FORK_DAYS === 60, ENOUGH === 20, LIME_ENOUGH === 40, KEEP === 8, SALTS.join() === "1,2,3"];
  if (!plan.every(Boolean)) throw Error("Sizes differ from the plan: " + plan);
}
for (const r of rows) {
  if (r.job === "failed") continue;
  const bad =
    r.job === "fork"
      ? r.rehearsal !== rehearsing || r.days !== FORK_DAYS || r.track.length !== Math.floor(FORK_DAYS / 10) + 1 + +(FORK_DAYS % 10 > 0)
      : r.rehearsal !== rehearsing || r.days !== DAYS || (r.job === "panel" && (r.from !== FROM || r.enough !== ENOUGH || r.daily.length !== DAYS)) || (r.job === "lime" && r.enough !== LIME_ENOUGH);
  if (bad) throw Error("A row was not run at the sizes being scored: " + [r.job, r.arm, r.seed, r.kind ?? ""].join(" "));
}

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
const limes = new Map<number, Row>();
for (const r of rows.filter((r) => r.job === "lime")) {
  if (limes.has(r.seed)) throw Error("Repeated Lime tank " + r.seed);
  limes.set(r.seed, r);
}
for (const seed of LIME_SEEDS) if (!limes.has(seed)) throw Error("Missing Lime tank " + seed);
const forks = new Map<string, Row>();
for (const r of rows.filter((r) => r.job === "fork")) {
  const k = [r.world, r.arm ?? "lime-1", r.seed, r.focal, r.kind, r.salt].join(" ");
  if (forks.has(k)) throw Error("Repeated fork " + k);
  const parent = r.world === "gape" ? tanks.get(r.arm + " " + r.seed) : limes.get(r.seed);
  if (!parent?.testable) throw Error("Fork of an untestable tank " + k);
  // Every fork names the tank it was copied from, by that tank's hash.
  if (typeof parent.hash !== "string" || r.parent !== parent.hash) throw Error("A fork was not made from the tank it is filed under " + k);
  forks.set(k, r);
}
const fork = (...k: (string | number)[]) => {
  const f = forks.get(k.join(" "));
  if (!f) throw Error("Missing fork " + k.join(" "));
  return f;
};
const tested = [...tanks.values()].filter((r) => r.testable);
const limeTested = [...limes.values()].filter((r) => r.testable);
for (const r of tested) for (const focal of ["sipper", "gulper"]) for (const kind of ["rare", "sham"]) for (const salt of SALTS) fork("gape", r.arm, r.seed, focal, kind, salt);
for (const r of limeTested)
  for (const salt of SALTS) {
    for (const kind of ["in place", "on sand", "sham"]) fork("lime", "lime-1", r.seed, "bony", kind, salt);
    for (const kind of ["in place", "sham"]) fork("lime", "lime-1", r.seed, "boneless", kind, salt);
  }
if (forks.size !== tested.length * 12 + limeTested.length * 15) throw Error("Unexpected forks");

const of = (arm: string): Row[] => SEEDS.map((seed) => tanks.get(arm + " " + seed));
const count = (arm: string, f: (r: Row) => boolean) => of(arm).filter(f).length;
// The census of day d: [sippers, marginal gulpers, clear gulpers].
const day = (r: Row, d: number): number[] => r.daily[d - 1] ?? [0, 0, 0];
const gulpers = (c: number[]) => c[1] + c[2];
const window = (r: Row) => Array.from({ length: DAYS - FROM + 1 }, (_, i) => day(r, FROM + i));
const alive = (r: Row) => r.extinct < 0;

// The criteria, each for one tank.
// A tank that died out is censused as empty on every later day, so it fails
// these by its counts.
const twoForms = (r: Row) => window(r).every((c) => c[0] >= 10 && gulpers(c) >= 10);
const twoHumps = (r: Row) => day(r, DAYS)[2] >= 10 && day(r, DAYS)[1] < day(r, DAYS)[2];
// The most gulpers mutation alone kept in any tank where a body is never food.
const level = Math.max(...of("no-prey").flatMap((r) => window(r).map(gulpers)));
const aboveMutation = (r: Row) => window(r).every((c) => gulpers(c) > level);
const bred = (r: Row) => {
  const b = r.births.window;
  // Births of each type, and those whose parent was of the same type.
  const gulp = b[0][1] + b[0][2] + b[1][1] + b[1][2] + b[2][1] + b[2][2],
    gulpTrue = b[1][1] + b[1][2] + b[2][1] + b[2][2],
    sip = b[0][0] + b[1][0] + b[2][0],
    sipTrue = b[0][0];
  return { gulp, gulpTrue, sip, sipTrue, ok: gulp >= 50 && sip >= 50 && gulpTrue * 10 >= gulp * 9 && sipTrue * 10 >= sip * 9 };
};
// A replicate recovers if the focal line at the last day is at least 17, its
// per-head growth is above the same type's line in the paired sham, and the
// other type has at least 10 bodies.
const recovery = (world: string, arm: string, seed: number, focal: string, salt: number, rareKind = "rare", shamKind = "sham") => {
  const g = focal === "gulper" || focal === "bony" ? 1 : 0;
  const rare = fork(world, arm, seed, focal, rareKind, salt),
    sham = fork(world, arm, seed, focal, shamKind, salt);
  const first = rare.track[0],
    last = rare.track[rare.track.length - 1],
    s0 = sham.track[0],
    s1 = sham.track[sham.track.length - 1];
  const line = last[1][g],
    start = first[1][g],
    other = last[0][1 - g] + last[1][1 - g] + last[2][1 - g],
    outside = last[0][g] + last[2][g],
    growth = line / start,
    shamGrowth = s0[1][g] ? s1[1][g] / s0[1][g] : NaN;
  if (start !== KEEP) throw Error("A rare fork did not start from " + KEEP + ": " + [arm, seed, focal, salt]);
  if (sham.released < rare.released) throw Error("A sham released less oil than its pair: " + [arm, seed, focal, salt]);
  return { line, other, outside, growth, shamGrowth, removed: rare.removed, released: rare.released, shamRemoved: sham.removed, shamReleased: sham.released, ok: line >= 17 && growth > shamGrowth && other >= 10 };
};
const direction = (r: Row, focal: string) => SALTS.map((salt) => recovery("gape", r.arm, r.seed, focal, salt));
const passes = (r: Row) => ["sipper", "gulper"].every((focal) => direction(r, focal).filter((x) => x.ok).length >= 2);

const N = SEEDS.length;
const lines: string[] = [];
const say = (s = "") => lines.push(s);
const one = (x: number) => (Number.isNaN(x) ? "none" : x.toFixed(1));
const two = (x: number) => (Number.isNaN(x) ? "none" : x.toFixed(2));

say("# Round 3 · Gape · tables");
say();
if (rehearsing) {
  say("**A REHEARSAL ON DEVELOPMENT SEEDS, NOT THE PANEL.** Seeds " + SEEDS.join(", ") + ". No number below is a result.");
  say();
}
say("Written by `analyze.ts` from `" + file.split("/").pop() + "`. " + SEEDS.length + " seeds an arm, " + DAYS + " tank days. A type is read from two inherited numbers: a sipper's widest feeding gape is at most the line (32; 48 in slip-3), a gulper's is over it, and a clear gulper's is a quarter beyond it.");
say();
say("## Every arm");
say();
say("| Arm | Two forms every day " + FROM + " to " + DAYS + " | Two humps at day " + DAYS + " | Both | Died out | Bodies | Sippers | Marginal | Clear | Adult size | Mouth share | Most gulpers on any day " + FROM + " to " + DAYS + " |");
say("|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const t = of(arm);
  const last = (f: (r: Row) => number) => one(median(t.filter(alive).map(f)));
  const end = (r: Row) => r.series[r.series.length - 1];
  say(
    "| " +
      [
        arm,
        count(arm, twoForms),
        count(arm, twoHumps),
        count(arm, (r) => twoForms(r) && twoHumps(r)),
        count(arm, (r) => !alive(r)),
        last((r) => sum(day(r, DAYS))),
        last((r) => day(r, DAYS)[0]),
        last((r) => day(r, DAYS)[1]),
        last((r) => day(r, DAYS)[2]),
        last((r) => end(r).adult),
        last((r) => end(r).mouth),
        Math.max(...t.flatMap((r) => window(r).map(gulpers))),
      ].join(" | ") +
      " |",
  );
}
say();
say("The first four columns count seeds out of " + N + ". The next six are medians over living tanks at day " + DAYS + ". The last is the largest count in any tank of the arm. In no-slip the labels are only a way to compare shapes: nothing slips there.");
say();

say("## Every gape tank");
say();
say("| Seed | Fewest sippers, days " + FROM + " to " + DAYS + " | Fewest gulpers | Day " + DAYS + ": sippers, marginal, clear | Gulper births from gulpers | Sipper births from sippers | First gulper, day | First clear gulper, day | Days with no gulper, after the first | Gulpers born into a tank with none, after the first | Sipper median adult size | Same seed, no-prey | Same seed, no-slip at day " + DAYS + " | Same seed, slip-3 at day " + DAYS + " |");
say("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
const when = (t: number) => (t < 0 ? "never" : Math.ceil(t / 960)); // 960 ticks a tank day
for (const r of of("gape")) {
  const b = bred(r),
    w = window(r);
  const pair = (arm: string) => tanks.get(arm + " " + r.seed);
  say(
    "| " +
      [
        r.seed,
        alive(r) ? Math.min(...w.map((c) => c[0])) : "died out",
        alive(r) ? Math.min(...w.map(gulpers)) : "",
        day(r, DAYS).join(", "),
        b.gulpTrue + " of " + b.gulp + " (" + pct(b.gulpTrue, b.gulp) + ")",
        b.sipTrue + " of " + b.sip + " (" + pct(b.sipTrue, b.sip) + ")",
        when(r.first.gulper),
        when(r.first.clear),
        r.first.gulper < 0 ? "" : r.daily.filter((c: number[], i: number) => i + 1 >= Math.ceil(r.first.gulper / 960) && gulpers(c) === 0).length,
        Math.max(0, r.founded - 1),
        r.medians[DAYS]?.[0] ?? "",
        pair("no-prey").medians[DAYS]?.[0] ?? "",
        day(pair("no-slip"), DAYS).join(", "),
        day(pair("slip-3"), DAYS).join(", "),
      ].join(" | ") +
      " |",
  );
}
say();

say("## Who swallows whom, days " + FROM + " to " + DAYS);
say();
say("| Arm | Eater | Sippers swallowed | Marginal swallowed | Clear swallowed | Particles taken | Starved | Eaten |");
say("|---|---|---|---|---|---|---|---|");
for (const arm of ARMS)
  for (const k of [0, 1, 2]) {
    const t = of(arm);
    const s = (f: (r: Row) => number) => sum(t.map(f));
    say("| " + [arm, ["sipper", "marginal gulper", "clear gulper"][k], s((r) => r.swallows.window[k][0]), s((r) => r.swallows.window[k][1]), s((r) => r.swallows.window[k][2]), s((r) => r.particles.window[k]), s((r) => r.deaths.window[k][0]), s((r) => r.deaths.window[k][1])].join(" | ") + " |");
  }
say();
say("Summed over the " + N + " tanks of each arm. The last two columns are deaths of bodies of that type.");
say();

say("## Where they are, sand to surface");
say();
say("Bodies at day " + DAYS + " in seven layers of the water, lowest first, summed over the " + N + " tanks of each arm; and where swallows happened over days " + FROM + " to " + DAYS + ". Recorded after the first look through the glass, before the panel.");
say();
say("| Arm | Sippers | Marginal gulpers | Clear gulpers | Swallows |");
say("|---|---|---|---|---|");
for (const arm of ARMS) {
  const t = of(arm);
  const add = (f: (r: Row) => number[]) => [0, 1, 2, 3, 4, 5, 6].map((i) => sum(t.map((r) => f(r)[i]))).join(" ");
  say("| " + [arm, add((r) => r.layers[DAYS][0]), add((r) => r.layers[DAYS][1]), add((r) => r.layers[DAYS][2]), add((r) => r.swallowsAt)].join(" | ") + " |");
}
say();

say("## The rarity test");
say();
say("Eligible: " + ["gape", "slip-3"].map((a) => a + " " + tested.filter((r) => r.arm === a).length + " of " + N + "").join(", ") + ". All but " + KEEP + " of one type die where they are; the sham kills at random until at least as much oil is released. Each cell: the line at day " + FORK_DAYS + " (from " + KEEP + "), its growth against the same type's growth in the sham, and the other type's count. **Bold** recovers.");
say();
say("| Arm | Seed | Sipper rare, three replicates | Gulper rare, three replicates | Passes |");
say("|---|---|---|---|---|");
const cell = (x: ReturnType<typeof recovery>) => {
  const s = x.line + " (×" + two(x.growth) + " against ×" + two(x.shamGrowth) + "; other " + x.other + (x.outside ? "; " + x.outside + " more of that type alive outside the line" : "") + ")";
  return x.ok ? "**" + s + "**" : s;
};
for (const r of tested) say("| " + [r.arm, r.seed, direction(r, "sipper").map(cell).join(" · "), direction(r, "gulper").map(cell).join(" · "), passes(r) ? "yes" : "no"].join(" | ") + " |");
say();
const gapeTested = tested.filter((r) => r.arm === "gape"),
  gapePass = gapeTested.filter(passes).length,
  slipTested = tested.filter((r) => r.arm === "slip-3"),
  slipPass = slipTested.filter(passes).length;
const dir = (list: Row[], focal: string) => list.filter((r) => direction(r, focal).filter((x) => x.ok).length >= 2).length;
say("By direction, gape: sipper recovers in " + dir(gapeTested, "sipper") + " of " + gapeTested.length + " tanks, gulper in " + dir(gapeTested, "gulper") + ". slip-3: sipper " + dir(slipTested, "sipper") + " of " + slipTested.length + ", gulper " + dir(slipTested, "gulper") + "; both directions in " + slipPass + ".");
say();

say("## The fair test on Lime");
say();
say("Frozen Lime, lime-1, seeds " + LIME_SEEDS[0] + " to " + LIME_SEEDS[LIME_SEEDS.length - 1] + ". Eligible (at least " + LIME_ENOUGH + " of each type at day " + DAYS + "): " + limeTested.length + " of " + N + ".");
say();
say("| Seed | Boneless, bony at the fork day | Bony rare, bone left in place | Bony rare, bone moved to the sand | Boneless rare, in place |");
say("|---|---|---|---|---|");
const limeDir = (r: Row, focal: string, kind: string) => SALTS.map((salt) => recovery("lime", "lime-1", r.seed, focal, salt, kind, "sham"));
const limeOk = (r: Row, focal: string, kind: string) => limeDir(r, focal, kind).filter((x) => x.ok).length >= 2;
for (const r of [...limes.values()].sort((a, b) => a.seed - b.seed))
  say("| " + [r.seed, r.count.join(", "), ...(r.testable ? [limeDir(r, "bony", "in place"), limeDir(r, "bony", "on sand"), limeDir(r, "boneless", "in place")].map((d) => d.map(cell).join(" · ")) : ["not eligible", "", ""])].join(" | ") + " |");
say();
const inPlace = limeTested.filter((r) => limeOk(r, "bony", "in place")).length,
  onSand = limeTested.filter((r) => limeOk(r, "bony", "on sand")).length,
  boneless = limeTested.filter((r) => limeOk(r, "boneless", "in place")).length,
  n = limeTested.length;
const limeReading =
  n < 6
    ? "Unclear: fewer than six tanks could be tested."
    : inPlace * 3 >= n * 2 && onSand * 2 < n
      ? "At least two thirds in place and fewer than half on the sand: by the sentence written before the panel, lime access explains round 2's failure, and Lime passes a fair test in that direction."
      : inPlace * 2 < n
        ? "Fewer than half in place: by the sentence written before the panel, round 2's failure stands and was not made by the test."
        : "Unclear: neither written reading applies.";
say("Bony type recovers in " + inPlace + " of " + n + " tanks with bone in place and " + onSand + " of " + n + " with bone on the sand. Boneless type recovers in " + boneless + " of " + n + ". **Reading by the written rule:** " + limeReading);
say();

// Traits by type, read from the full lists of adult size and mouth share.
const medianOf = (pairs: [number, number][]) => {
  // pairs of [value, count]
  const n = sum(pairs.map((p) => p[1]));
  if (!n) return NaN;
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
  const at = (k: number) => {
    let seen = 0;
    for (const [v, c] of sorted) if ((seen += c) > k) return v;
    return NaN;
  };
  return (at((n - 1) >> 1) + at(n >> 1)) / 2;
};
// The median of one trait (0 adult size, 1 mouth share) among bodies of the
// given types in one tank on one day.
const trait = (r: Row, d: number, which: 0 | 1, types: number[]) =>
  medianOf(
    Object.entries(r.lists[d] ?? {})
      .map(([k, c]) => [k.split(",").map(Number), c as number] as [number[], number])
      .filter(([g]) => types.includes(typeOf({ adult: g[0], mouth: g[1] } as Genome, r.arm as Arm)))
      .map(([g, c]) => [g[which], c]),
  );
const across = (arm: string, f: (r: Row) => number) => median(of(arm).map(f).filter((x) => !Number.isNaN(x)));

say("## Traits by type");
say();
say("The median over tanks of each tank's median, at days " + FROM + " and " + DAYS + ", to show what each type is and whether it is still moving. Mouth share is in sixteenths of the body's width.");
say();
say("| Arm | Sippers: adult size, day " + FROM + " → " + DAYS + " | Sippers: mouth share | Gulpers: adult size | Gulpers: mouth share |");
say("|---|---|---|---|---|");
for (const arm of ARMS) {
  const move = (which: 0 | 1, types: number[]) => one(across(arm, (r) => trait(r, FROM, which, types))) + " → " + one(across(arm, (r) => trait(r, DAYS, which, types)));
  say("| " + [arm, move(0, [0]), move(1, [0]), move(0, [1, 2]), move(1, [1, 2])].join(" | ") + " |");
}
say();
say("In slip-3 no clear gulper can exist: the widest feeding gape any genome allows is 58, and clear there means over 60.");
say();

say("## Every seed across arms");
say();
say("Day " + DAYS + " counts of sippers, marginal and clear gulpers. **Bold** meets both two forms and two humps.");
say();
say("| Seed | " + ARMS.join(" | ") + " | slip-3: widest feeding gape ever alive, and whether a particle could ever slip | slip-3 census, births, deaths and listed genomes equal to no-slip |");
say("|---|" + ARMS.map(() => "---|").join("") + "---|---|");
// Direct evidence that the slip ratio never acted: a hungry body's mouth is
// never wider than its feeding gape, so in a slip-3 tank where no body that
// ever lived had a feeding gape over 48, no particle ever slipped from a
// mouth. Such a tank must then match no-slip, which is checked by the census.
for (const r of tanks.values()) if (typeof r.widest !== "number" || typeof r.hash !== "string") throw Error("A tank row lacks its widest gape or its hash: " + r.arm + " " + r.seed);
const neverSlipped = (seed: number) => tanks.get("slip-3 " + seed).widest <= 48;
const sameAsNoSlip = (seed: number) => {
  const a = tanks.get("slip-3 " + seed),
    b = tanks.get("no-slip " + seed);
  return a.daily.every((c: number[], i: number) => sum(c) === sum(b.daily[i])) && a.totalBirths === b.totalBirths && a.totalDeaths === b.totalDeaths && JSON.stringify(a.lists) === JSON.stringify(b.lists);
};
for (const seed of SEEDS)
  say(
    "| " +
      [
        seed,
        ...ARMS.map((arm) => {
          const r = tanks.get(arm + " " + seed);
          const text = alive(r) ? day(r, DAYS).join(", ") : "died out";
          return twoForms(r) && twoHumps(r) ? "**" + text + "**" : text;
        }),
        tanks.get("slip-3 " + seed).widest + (neverSlipped(seed) ? ", never" : ", could"),
        sameAsNoSlip(seed) ? "yes" : "no",
      ].join(" | ") +
      " |",
  );
say();
const never = SEEDS.filter(neverSlipped),
  mismatch = never.filter((seed) => !sameAsNoSlip(seed));
if (mismatch.length) throw Error("A slip-3 tank where nothing could slip differs from no-slip: " + mismatch);
say("In " + never.length + " of " + N + " slip-3 tanks no body that ever lived had a feeding gape over 48, the width a particle slips from at ratio 3, so the lower bound never acted there. Each of those tanks has the same daily census, births, deaths and listed genomes as its no-slip twin, as it must. The widest feeding gape ever alive, by arm (median over tanks): " + ARMS.map((arm) => arm + " " + one(median(of(arm).map((r) => r.widest)))).join(", ") + ".");
say();

say("## Criteria");
say();
const g = {
  forms: count("gape", twoForms),
  above: count("gape", aboveMutation),
  bred: count("gape", (r) => bred(r).ok),
  humps: count("gape", twoHumps),
  both: count("gape", (r) => twoForms(r) && twoHumps(r)),
};
const noSlip = {
  forms: count("no-slip", twoForms),
  humps: count("no-slip", twoHumps),
  both: count("no-slip", (r) => twoForms(r) && twoHumps(r)),
};
// The unhunted level: the median, over no-prey tanks, of the sipper median.
const unhunted = median(of("no-prey").map((r) => r.medians[DAYS][0]).filter((x: number) => x >= 0));
const sizes = of("gape").map((r) => r.medians[DAYS][0]).filter((x: number) => x >= 0);
const larger = sizes.filter((x: number) => x > unhunted).length,
  smaller = sizes.filter((x: number) => x < unhunted).length;
const verdicts: [string, string, boolean][] = [
  ["Two forms arise and persist", g.forms + " of " + N + " gape seeds (at least 8)", g.forms >= 8],
  ["Not mutation alone", g.above + " of " + N + " gape seeds stay above " + level + ", the most gulpers in any no-prey tank on those days (at least 8)", g.above >= 8],
  ["Each breeds true", g.bred + " of " + N + " gape seeds (at least 8)", g.bred >= 8],
  ["Two humps, not one cloud", g.humps + " of " + N + " gape seeds have at least 10 clear gulpers and fewer marginal than clear at day " + DAYS + " (at least 8). A count rule: a miss does not show one cloud", g.humps >= 8],
  ["The lower bound is why", "two forms and two humps together: gape " + g.both + ", no-slip " + noSlip.both + " of " + N + " (at least four fewer)", g.both - noSlip.both >= 4],
  ["Each recovers when rare", gapeTested.length < 6 ? "could not be tested: " + gapeTested.length + " gape tanks eligible (at least 6)" : gapePass + " of " + gapeTested.length + " tested gape tanks pass both directions (at least two thirds)", gapeTested.length >= 6 && gapePass * 3 >= gapeTested.length * 2],
  ["A response no rule states", "sipper median adult size against the no-prey median of " + one(unhunted) + ": larger in " + larger + ", smaller in " + smaller + " of " + N + " gape seeds (at least 10 on one side)", Math.max(larger, smaller) >= 10],
  ["A check on me", "two forms in " + count("clone", twoForms) + " of " + N + " clone seeds (none)", count("clone", twoForms) === 0],
];
const [forms, notMutation, breeds, humps, bound, recover, response, clone] = verdicts.map((v) => v[2]);
say("| Criterion | Measured | Met |");
say("|---|---|---|");
for (const [name, text, ok] of verdicts) say("| " + name + " | " + text + " | " + (ok ? "yes" : "no") + " |");
say();
// Written before the panel, after the rehearsal showed sippers already
// larger than unhunted ones while sippers swallowed sippers: size helps a
// hunter in any arm where bodies are food, so the criterion above cannot
// tell being hunted from hunting. Nothing below is read as either.
const gapeOf = (r: Row, d: number) =>
  medianOf(
    Object.entries(r.lists[d] ?? {})
      .map(([k, c]) => [k.split(",").map(Number), c as number] as [number[], number])
      .filter(([q]) => typeOf({ adult: q[0], mouth: q[1] } as Genome, r.arm as Arm) === 0)
      .map(([q, c]) => [feeding({ adult: q[0], mouth: q[1] } as Genome), c]),
  );
say("This criterion cannot tell being hunted from hunting: size helps any body that swallows bodies, and sippers swallow sippers. For the record, with no reading attached, sippers at day " + DAYS + " (median over tanks of the tank median; adult size, mouth share, feeding gape): " + ARMS.map((arm) => arm + " " + [across(arm, (r) => trait(r, DAYS, 0, [0])), across(arm, (r) => trait(r, DAYS, 1, [0])), across(arm, (r) => gapeOf(r, DAYS))].map(one).join(", ")).join("; ") + ".");
say();
const few = count("gape", (r) => gulpers(day(r, DAYS)) >= 10),
  dead = count("gape", (r) => !alive(r));
const failure: [string, boolean][] = [
  ["At least 10 gulpers at day " + DAYS + " in fewer than 4 gape seeds (" + few + ")", few < 4],
  ["Mutual recovery in fewer than a third of tested gape tanks, or none eligible (" + gapePass + " of " + gapeTested.length + ")", gapeTested.length === 0 || gapePass * 3 < gapeTested.length],
  ["Every body dead in more than 3 gape seeds (" + dead + ")", dead > 3],
];
say("Failure conditions: " + failure.map(([name, hit]) => name + ": " + (hit ? "**triggered**" : "no")).join(". ") + ".");
say();
// One reading, by the rules written before the panel. A failure condition
// is the whole reading. Otherwise a positive reading needs every criterion,
// and anything less is named by the criterion missed and its count.
const met = failure.filter(([, hit]) => hit).map(([name]) => name);
const missed = verdicts.filter((v) => !v[2] && v[0] !== "Two forms arise and persist" && v[0] !== "Each recovers when rare").map((v) => "\"" + v[0] + "\" is not met (" + v[1] + ")");
let reading = met.length
  ? "A failure, by the conditions written first: " + met.join("; ") + "."
  : !forms
    ? "Two inherited forms do not persist in enough tanks (" + g.forms + " of " + N + ", 8 needed)."
    : !recover
      ? gapeTested.length < 6
        ? "Two inherited forms persist, but mutual recovery could not be tested in enough tanks. Coexistence is not shown."
        : "Two inherited forms are present, but they do not both recover when made rare in enough tanks. Coexistence is not shown."
      : missed.length
        ? "Two inherited forms persist and each recovers when made rare, but " + missed.join("; ") + ". The hypothesis is supported only in part."
        : "Every criterion is met: from identical founders the tanks come to hold two inherited forms that persist, stand above what mutation alone keeps, breed true, pass the two-humps count, each recover when made rare, and do so in at least four more seeds than without the lower bound.";
say("**Reading by the written rules:** " + reading);
say();
// The wildcard's premise has its own sentence in the plan, read from the
// same counts whatever the reading above is. no-slip was not given a rarity
// test, so where it meets both bars that can be seen its recovery is unknown.
const noSlipSeen = noSlip.forms >= 8 && noSlip.humps >= 8;
const wildcard = failure[2][1]
  ? "not read. More than three gape tanks died out, and a tank that dies out misses two forms for a reason that says nothing about the premise."
  : forms && humps && recover
    ? noSlipSeen
      ? "gape meets two forms, two humps and recovery, but no-slip also meets the two that were measured there (" + noSlip.forms + " and " + noSlip.humps + " of " + N + ") and its recovery was not tested. Unresolved."
      : "gape meets two forms, two humps and recovery and no-slip does not (" + noSlip.forms + " and " + noSlip.humps + " of " + N + "). By the plan's sentence the premise is wrong for a trait with a window."
    : !forms || !recover
      ? "gape misses " + [!forms && "two forms", !recover && "recovery"].filter(Boolean).join(" and ") + ". By the plan's sentence the premise is supported for this world, and round 4 takes an unordered interaction."
      : "neither written sentence applies.";
say("**The wildcard's premise, a separate written rule:** " + wildcard);
say();
say("For the record: slip-3 two forms " + count("slip-3", twoForms) + ", two humps " + count("slip-3", twoHumps) + " of " + N + "; no-slip two forms " + noSlip.forms + ", two humps " + noSlip.humps + "; no-prey two forms " + count("no-prey", twoForms) + ". The three criteria of the prediction (two forms, not mutation alone, two humps) hold together in " + count("gape", (r) => twoForms(r) && aboveMutation(r) && twoHumps(r)) + " of " + N + " gape seeds.");

// The tables are written beside the panel file they were made from.
Deno.writeTextFileSync(file.replace(/[^/]*$/, "") + (rehearsing ? "tables-rehearsal.md" : "tables.md"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
