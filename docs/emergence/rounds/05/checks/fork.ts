// The reading of the fork made after the panel (rounds/05/FORK.md), written
// and committed before either fork arm's output was looked at.
//   deno run --no-lock --allow-read docs/emergence/rounds/05/checks/fork.ts docs/emergence/rounds/05/panel.jsonl docs/emergence/rounds/05/fork.jsonl > docs/emergence/rounds/05/checks/fork.md
// deno-lint-ignore-file no-explicit-any
type Row = any;
const [panelPath, forkPath] = Deno.args;
if (!panelPath || !forkPath) throw Error("Usage: fork.ts panel.jsonl fork.jsonl");
const read = (p: string): Row[] => Deno.readTextFileSync(p).trim().split("\n").map((l) => JSON.parse(l));
const panel = read(panelPath).filter((r) => ["cling", "shadow", "nip", "ride", "scramble"].includes(r.arm));
const fork = read(forkPath);
const SEEDS = Array.from({ length: 12 }, (_, i) => 501 + i);
const out: string[] = [];
const say = (s = "") => out.push(s);

// Whole and as planned, or nothing is read.
const sources = new Set(fork.map((r) => r.source));
if (sources.size !== 1) throw Error("The fork's lines come from more than one source");
for (const arm of ["spare", "shield"])
  for (const seed of SEEDS) {
    const rs = fork.filter((r) => r.arm === arm && r.seed === seed);
    if (rs.length !== 1) throw Error("Expected one line for " + arm + " " + seed + ", found " + rs.length);
    if (rs[0].days !== 400 || rs[0].rehearsal) throw Error(arm + " " + seed + " is not a 400-day run");
  }
const again = fork.filter((r) => r.arm === "scramble");
const was = panel.find((r) => r.arm === "scramble" && r.seed === 501);
if (again.length !== 1 || again[0].seed !== 501) throw Error("Expected the one rerun of scramble 501");
const same = again[0].hash === was.hash && again[0].totalBirths === was.totalBirths && again[0].totalDeaths === was.totalDeaths && JSON.stringify(again[0].daily) === JSON.stringify(was.daily);

// After a code read (rounds/05/review-code-2.md), committed before the rerun:
// a line that is not one of the 25 planned is an error, not an extra tank;
// rates divide by body-days lived (`daily.ticks`), not end-of-day headcounts;
// and a tank with no small-mouthed body at day 400 gives no adult size.
if (fork.length !== 25) throw Error("Expected 25 lines in the fork, found " + fork.length);
for (const arm of ["cling", "shadow", "nip", "ride", "scramble"])
  for (const seed of SEEDS) if (panel.filter((r) => r.arm === arm && r.seed === seed).length !== 1) throw Error("Expected one panel line for " + arm + " " + seed);
const rows = [...panel, ...fork.filter((r) => r.arm !== "scramble")];
const of = (arm: string): Row[] => rows.filter((r) => r.arm === arm).sort((a, b) => a.seed - b.seed);
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const median = (v: number[]) => {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
};
const show = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "none");
const small = (r: Row, d: number) => r.daily.forms[d - 1][0];
const big = (r: Row, d: number) => r.daily.forms[d - 1][1] + r.daily.forms[d - 1][2];
const every = (r: Row, a: number, b: number, f: (d: number) => boolean) => {
  for (let d = a; d <= b; d++) if (!f(d)) return false;
  return true;
};
const total = (r: Row, name: string, a: number, b: number) => {
  const t = new Array<number>(r.daily[name][0].length).fill(0);
  for (let d = a; d <= b; d++) r.daily[name][d - 1].forEach((v: number, i: number) => (t[i] += v));
  return t;
};
const kept = (arm: string, a = 301, b = 400) => of(arm).filter((r) => every(r, a, b, (d) => big(r, d) >= 10)).length;
const verdict = (n: number) => (n >= 10 ? "kept" : n <= 3 ? "lost" : "between");
const ARMS = ["shadow", "ride", "nip", "cling", "scramble", "spare", "shield"];

say("# Round 5 · the fork made after the panel");
say();
say("Made by `checks/fork.ts` from `panel.jsonl` and `fork.jsonl`. [What was asked and how it would be read](../FORK.md), written first. The fork ran from `" + [...sources][0] + "`; the panel's arms are as the panel ran them.");
say();
say("The rerun of `scramble` seed 501 from the fork's commit " + (same ? "gives the panel's hash, births, deaths and every daily count: the change leaves the panel's arms as they were." : "**does NOT give the panel's result. Nothing below can be set beside the panel.**"));
say();
const spare = kept("spare"),
  shield = kept("shield");
const READING: Record<string, string> = {
  "lost kept": "It runs through the small-mouthed form: the hunters go though no hunter is ever held",
  "kept lost": "It is what is done to the hunters themselves",
  "lost lost": "Either is enough",
  "kept kept": "It takes both together",
};
say("## The reading");
say();
say("Tanks of twelve with at least ten large-mouthed bodies on every day from 301 to 400: `spare` " + spare + " (" + verdict(spare) + "), `shield` " + shield + " (" + verdict(shield) + "). Beside them, from the panel: `shadow` " + kept("shadow") + ", `cling` " + kept("cling") + ".");
say();
say("By the table fixed beforehand: **" + (READING[verdict(spare) + " " + verdict(shield)] ?? "no reading") + "**.");
say();
say("## The counts");
say();
say("| Arm | Who can be held | Ten large-mouthed on every day, 101 to 200 | 201 to 300 | 301 to 400 | Median large-mouthed bodies at day 100 | 200 | 300 | 400 | Tanks with none at day 400 |");
say("|---|---|---|---|---|---|---|---|---|---|");
const WHO: Record<string, string> = { shadow: "nobody (the number does nothing)", ride: "wide bodies; nothing is taken", nip: "nobody; wide bodies are bitten once", cling: "wide bodies of either form", scramble: "as `cling`; `hold` not handed down", spare: "small-mouthed bodies only", shield: "large-mouthed bodies only" };
for (const arm of ARMS) say("| `" + arm + "` | " + WHO[arm] + " | " + kept(arm, 101, 200) + " | " + kept(arm, 201, 300) + " | " + kept(arm) + " | " + [100, 200, 300, 400].map((d) => show(median(of(arm).map((r) => big(r, d))))).join(" | ") + " | " + of(arm).filter((r) => big(r, 400) === 0).length + " |");
say();
// Added after a reviewer of the closing records pointed out that the count
// above reads the large-mouthed form alone. Committed before it was run.
const both = (arm: string, a: number, b: number) => of(arm).filter((r) => every(r, a, b, (d) => big(r, d) >= 10 && small(r, d) >= 10)).length;
say("Counted as ten of EACH form on every day (added afterwards; the reading above is the planned one):");
say();
say("| Arm | Days 101 to 200 | 201 to 300 | 301 to 400 | Fewest small-mouthed bodies in any tank on any day, 301 to 400 |");
say("|---|---|---|---|---|");
for (const arm of ARMS) {
  let low = Infinity;
  for (const r of of(arm)) for (let d = 301; d <= 400; d++) low = Math.min(low, small(r, d));
  say("| `" + arm + "` | " + both(arm, 101, 200) + " | " + both(arm, 201, 300) + " | " + both(arm, 301, 400) + " | " + low + " |");
}
say();
say("Seed by seed, large-mouthed bodies at day 400 and the fewest on any day from 301 to 400 (`spare`, `shield`, and the panel's `cling` and `shadow`).");
say();
say("| Seed | `spare`: day 400 / fewest | `shield` | `cling` | `shadow` |");
say("|---|---|---|---|---|");
for (const seed of SEEDS) {
  const cell = (arm: string) => {
    const r = of(arm).find((x) => x.seed === seed);
    let low = Infinity;
    for (let d = 301; d <= 400; d++) low = Math.min(low, big(r, d));
    return big(r, 400) + " / " + low;
  };
  say("| " + seed + " | " + ["spare", "shield", "cling", "shadow"].map(cell).join(" | ") + " |");
}
say();
say("## What else differed (days 1 to 400; pooled over an arm's twelve tanks unless a median is named)");
say();
say("| Arm | Mean `hold` at day 400 (median tank) | Small-mouthed adult size at day 400 (median) | Bodies at day 400 (median) | Large-mouthed children of small-mouthed parents | Per 1,000 small-mouthed births | Mouthfuls off large-mouthed bodies, per large-mouthed body-day | Off small-mouthed, per small-mouthed body-day | Large-mouthed deaths: starved | Swallowed | Bitten to death |");
say("|---|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const rs = of(arm);
  const births = rs.map((r) => total(r, "births", 1, 400)).reduce((x, y) => x.map((v, i) => v + y[i]));
  const deaths = rs.map((r) => total(r, "deaths", 1, 400)).reduce((x, y) => x.map((v, i) => v + y[i]));
  const nips = rs.map((r) => total(r, "nips", 1, 400)).reduce((x, y) => x.map((v, i) => v + y[i]));
  let bigDays = 0,
    smallDays = 0;
  for (const r of rs) for (let d = 1; d <= 400; d++) (bigDays += r.daily.ticks[d - 1][1] / 960), (smallDays += r.daily.ticks[d - 1][0] / 960);
  const hold = median(rs.map((r) => sum(r.daily.hold[399]) / Math.max(1, small(r, 400) + big(r, 400))));
  const size = median(rs.map((r) => (small(r, 400) ? r.series.find((s: Row) => s.day === 400).adult[0] : NaN)));
  const dead = deaths[3] + deaths[4] + deaths[5];
  const pct = (n: number) => (dead ? Math.round((100 * n) / dead) + "%" : "none");
  say("| `" + arm + "` | " + show(hold, 2) + " | " + show(size) + " | " + show(median(rs.map((r) => small(r, 400) + big(r, 400))), 0) + " | " + births[1] + " | " + show((1000 * births[1]) / (births[0] + births[1])) + " | " + (bigDays ? ((nips[1] + nips[3]) / bigDays).toFixed(2) : "none") + " | " + ((nips[0] + nips[2]) / smallDays).toFixed(2) + " | " + pct(deaths[3]) + " | " + pct(deaths[4]) + " | " + pct(deaths[5]) + " |");
}
say();
console.log(out.join("\n"));
