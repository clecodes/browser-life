// The panel's tanks run on to day 900, scored by checks/long-criteria.md,
// which was committed before any of them ran.
//   node docs/emergence/rounds/04/checks/long.mjs docs/emergence/rounds/04/panel.jsonl docs/emergence/rounds/04/long.jsonl
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const panel = read(process.argv[2]).filter((r) => r.job === "run"),
  long = read(process.argv[3]);
const seeds = Array.from({ length: 12 }, (_, i) => 401 + i);
const ARMS = ["veer", "shadow", "scramble", "gape"];
const DAYS = 900;
const med = (v) => {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN;
};
const f = (x, d = 0) => (Number.isFinite(x) ? x.toFixed(d) : "none");
const cls = (d) => [d[0], d[1] + d[2]];
const run = (arm, seed) => {
  const mine = long.filter((r) => r.job === "run" && r.arm === arm && r.seed === seed);
  if (mine.length !== 1) throw Error("Not one long run for " + arm + " " + seed);
  return mine[0];
};
// Each long run must be its panel tank, day for day, to day 400.
for (const arm of ARMS)
  for (const s of seeds) {
    const a = panel.find((r) => r.arm === arm && r.seed === s),
      b = run(arm, s);
    if (b.days !== DAYS || b.daily.length !== DAYS || b.rehearsal) throw Error(arm + " " + s + " is not a 900-day run");
    if (JSON.stringify(b.daily.slice(0, 400)) !== JSON.stringify(a.daily) || b.snapshot !== a.snapshot) throw Error(arm + " " + s + " is not the panel's tank");
  }
console.log("All 48 long runs repeat their panel tank's daily counts to day 400 and its hash at day 200.\n");

const lasted = (r, least) => r.daily.slice(DAYS - 100, DAYS).every((d) => cls(d).every((n) => n >= least));
console.log("| Arm | Lasted (10 of each, days 801 to 900) | Both present every day 801 to 900 | Empty by day 900 | Generations at day 900 | Seeds that lasted |");
console.log("|---|---|---|---|---|---|");
const L = {};
for (const arm of ARMS) {
  const rs = seeds.map((s) => run(arm, s));
  L[arm] = seeds.filter((s) => lasted(run(arm, s), 10));
  console.log(`| \`${arm}\` | ${L[arm].length} of 12 | ${rs.filter((r) => lasted(r, 1)).length} of 12 | ${rs.filter((r) => r.extinct >= 0).length} | ${f(med(rs.filter((r) => r.extinct < 0).map((r) => r.generation)))} | ${L[arm].join(", ") || "none"} |`);
}
const at = (r, day) => r.series.find((x) => x.day === day);
console.log("\nMedian over tanks, every 100 days: small-mouthed, in-between, over-40 bodies; adult size of the small-mouthed and of the large-mouthed form (tanks with 10 or more of the form).\n");
console.log("| Arm | Day | Bodies | Adult size |");
console.log("|---|---|---|---|");
for (const arm of ARMS)
  for (let day = 100; day <= DAYS; day += 100) {
    const rs = seeds.map((s) => run(arm, s));
    const n = [0, 1, 2].map((k) => f(med(rs.map((r) => r.daily[day - 1][k]))));
    const size = [0, 1].map((c) => f(med(rs.map((r) => (cls(at(r, day).types)[c] >= 10 ? at(r, day).adult[c] : NaN))), 1));
    console.log(`| \`${arm}\` | ${day} | ${n.join(", ")} | ${size.join(", ")} |`);
  }
const growing = (arm) => {
  const ok = seeds.map((s) => run(arm, s)).filter((r) => cls(at(r, 800).types)[1] >= 10 && cls(at(r, 900).types)[1] >= 10);
  return ok.filter((r) => at(r, 900).adult[1] > at(r, 800).adult[1]).length + " of " + ok.length;
};
console.log("\nLarge-mouthed adult size larger at day 900 than at day 800: " + ARMS.map((a) => "`" + a + "` " + growing(a)).join("; ") + ".");

console.log("\n`veer`, seed by seed: day 400, day 900 (small, in-between, over 40), least of each form over days 801 to 900:");
for (const s of seeds) {
  const r = run("veer", s);
  const w = r.daily.slice(DAYS - 100).map(cls);
  console.log(`- ${s}: ${r.daily[399].join(", ")} · ${r.daily[899].join(", ")} · least ${Math.min(...w.map((d) => d[0]))}, ${Math.min(...w.map((d) => d[1]))}${r.extinct >= 0 ? " · EMPTY at day " + Math.ceil(r.extinct / 960) : ""}`);
}
for (const arm of ["shadow", "scramble", "gape"]) {
  console.log("\n`" + arm + "`, tanks that did not last: " + (seeds.filter((s) => !L[arm].includes(s)).map((s) => { const r = run(arm, s); const w = r.daily.slice(DAYS - 100).map(cls); return s + " (least " + Math.min(...w.map((d) => d[0])) + ", " + Math.min(...w.map((d) => d[1])) + (r.extinct >= 0 ? "; empty at day " + Math.ceil(r.extinct / 960) : "") + ")"; }).join("; ") || "none"));
}

const v = L.veer.length,
  empty = seeds.filter((s) => run("veer", s).extinct >= 0).length;
const [g, of] = growing("veer").split(" of ").map(Number);
console.log("\n## Reading, by the sentences fixed beforehand\n");
if (v >= 10 && !empty) console.log("The two forms lasted through as many generations as round 3's world had at day 400" + (g >= 9 ? ", and the race was still running (" + g + " of " + of + ")." : ". The race was not shown to be still running (" + g + " of " + of + ")."));
else if (v <= 7 || empty) console.log("The day-400 result was delay (" + v + " of 12 lasted, " + empty + " empty). Claim 8 stands by its written rule and is not believed.");
else console.log("Unclear (" + v + " of 12 lasted).");
if (v >= 10 && !empty) {
  console.log(v - L.scramble.length >= 5 ? "Against `scramble` (" + L.scramble.length + "): credited to steering inherited down a line, as in claim 8." : "Against `scramble` (" + L.scramble.length + "): not credited to steering inherited down a line.");
  if (L.shadow.length >= 10) console.log("`shadow` lasted in " + L.shadow.length + ": lasting does not need evolved steering.");
  else console.log("`shadow` lasted in " + L.shadow.length + ".");
}
