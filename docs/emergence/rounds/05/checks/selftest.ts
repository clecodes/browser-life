// The analysis, made to say each thing it can say. A rehearsal file (four
// development seeds) is copied out to twelve seeds, and rows are then
// overwritten to force each verdict. Nothing here is evidence about the
// world: it checks that `analyze.ts` scores a file the way PLAN.md says.
//   deno run -A --no-lock docs/emergence/rounds/05/checks/selftest.ts <rehearsal.jsonl>
// deno-lint-ignore-file no-explicit-any
const src = Deno.args[0];
if (!src) throw Error("Usage: selftest.ts rehearsal.jsonl");
const base: any[] = Deno.readTextFileSync(src).trim().split("\n").map((l) => JSON.parse(l));
const analyze = new URL("../analyze.ts", import.meta.url).pathname;
const dir = Deno.makeTempDirSync();
// The copied file is checked against twelve seeds, at the rehearsal's sizes.
const sizes = JSON.parse(Deno.readTextFileSync(new URL("../rehearsal.json", import.meta.url)));
Deno.writeTextFileSync(dir + "/sizes.json", JSON.stringify({ ...sizes, seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }));

// Twelve seeds: each of seeds 5 to 12 is a copy of one of seeds 1 to 4.
const twelve = (): any[] => {
  const out: any[] = [];
  for (let seed = 1; seed <= 12; seed++) for (const r of base) if (r.seed === ((seed - 1) % 4) + 1) out.push({ ...structuredClone(r), seed });
  return out;
};
async function page(rows: any[], name: string) {
  const path = dir + "/" + name + ".jsonl";
  Deno.writeTextFileSync(path, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const p = await new Deno.Command("deno", { args: ["run", "--no-lock", "--allow-read", analyze, path, "--sizes", dir + "/sizes.json"], stdout: "piped", stderr: "piped" }).output();
  return { code: p.code, text: new TextDecoder().decode(p.stdout), err: new TextDecoder().decode(p.stderr) };
}
let failed = 0;
const row = (text: string, start: string) => text.split("\n").find((l) => l.startsWith(start)) ?? "";
function expect(name: string, got: string, ...wanted: string[]) {
  const ok = wanted.every((w) => got.includes(w));
  if (!ok) failed++;
  console.log((ok ? "ok    " : "WRONG ") + name + (ok ? "" : "\n      wanted: " + wanted.join(" · ") + "\n      got:    " + got.slice(0, 600)));
}
const each = (rows: any[], arm: string, f: (r: any) => void, seeds?: number[]) => rows.filter((r) => r.arm === arm && (!seeds || seeds.includes(r.seed))).forEach(f);
// A tank with a class of biters beside non-biters, breeding true.
const classy = (r: any) => {
  r.daily.diet = r.daily.diet.map(() => [20, 50, 0, 0]);
  r.daily.kids = r.daily.kids.map(() => {
    const k = new Array(16).fill(0);
    k[0] = 30; // biter parent, biter child
    k[5] = 30; // non-biter parent, non-biter child
    return k;
  });
};
const holding = (n: number) => (r: any) => (r.daily.hold = r.daily.forms.map((f: number[]) => [n * f[0], n * (f[1] + f[2])]));
const fated = (host: number[], other: number[]) => (r: any) => (r.daily.pairs = r.daily.pairs.map(() => [host[0] + host[1] + host[2], ...host, ...other, 0, 0, 0, 0, 0, 0, 0]));
// A tank that never reached the target: it ran to the cap, a generation short.
const timedOut = (r: any) => {
  for (const k of Object.keys(r.daily)) while (r.daily[k].length < r.cap) r.daily[k].push(structuredClone(r.daily[k][r.daily[k].length - 1]));
  r.daily.gen = r.daily.gen.map(() => r.target - 1);
  r.days = r.cap;
  r.reached = -1;
};

// 1. Twelve seeds as they are: a whole panel, scored against a bar of 12.
{
  const { code, text } = await page(twelve(), "plain");
  expect("twelve seeds are a whole panel", String(code) + text.slice(0, 60), "0# Round 5");
  expect("S1 is scored against the bar for 12", row(text, "| S1 |"), "of 12, bar 10");
  expect("D is scored on the tanks with 10 of each", row(text, "| D |"), "bar");
  expect("P is not met when no tank has the class", row(text, "| **P** |"), "0 of 12", "**not met**");
}
// 2. P met: the class in every `cling` tank and in no `scramble` tank.
{
  const rows = twelve();
  each(rows, "cling", classy);
  each(rows, "nip", (r) => (r.daily.diet = r.daily.diet.map(() => [0, 50, 0, 0])));
  const { text } = await page(rows, "p-met");
  expect("P met: 12 of 12, and 12 to 0 against scramble", row(text, "| **P** |"), "both conditions in 12 of 12", "12 of 12 against 0 of 12", "disagree on 12 seeds, 12 to 0, 10 needed", "**met**");
  expect("S3 met against nip", row(text, "| S3 |"), "12 of 12 against 0 of 12", "| met |");
}
// 3. P not met when `scramble` has the class as often: too few seeds disagree.
{
  const rows = twelve();
  each(rows, "cling", classy);
  each(rows, "scramble", classy, [1, 2, 3, 4, 5, 6, 7, 8]);
  const { text } = await page(rows, "p-null");
  expect("P not met: scramble meets it on 8, so only 4 disagree", row(text, "| **P** |"), "disagree on 4 seeds", "no claim", "**not met**");
}
// 4. P not met when the class is there on 7 tanks only, or does not breed true.
{
  const rows = twelve();
  each(rows, "cling", classy, [1, 2, 3, 4, 5, 6, 7]);
  const { text } = await page(rows, "p-seven");
  expect("P not met at 7 of 12", row(text, "| **P** |"), "both conditions in 7 of 12", "**not met**");
  const again = twelve();
  each(again, "cling", (r) => {
    classy(r);
    r.daily.kids = r.daily.kids.map(() => {
      const k = new Array(16).fill(0);
      k[0] = 20;
      k[1] = 10; // a third of biters' children are non-biters
      k[5] = 30;
      return k;
    });
  });
  const b = await page(again, "p-unbred");
  expect("P not met when biters' children take the class only two times in three", row(b.text, "| **P** |"), "both conditions in 0 of 12", "the daily count alone in 12", "**not met**");
}
// 5. S1, S1b, S4: the number above, below, and level.
{
  const rows = twelve();
  each(rows, "cling", holding(6));
  each(rows, "shadow", holding(1));
  each(rows, "ride", holding(3));
  const { text } = await page(rows, "s1");
  expect("S1 met when cling is above shadow on both readings", row(text, "| S1 |"), "above in 12 of 12, bar 10", "| met |");
  expect("S1b met when cling is above ride", row(text, "| S1b |"), "above in 12 of 12", "| met |");
  expect("S4 met when ride is above shadow", row(text, "| S4 |"), "above in 12 of 12", "| met |");
  const down = twelve();
  each(down, "cling", holding(1));
  each(down, "shadow", holding(6));
  each(down, "ride", holding(1));
  const d = await page(down, "s1-down");
  expect("S1 reads selected against when cling is below shadow", row(d.text, "| S1 |"), "below in 12", "selected against");
  expect("S1b not met on a tie", row(d.text, "| S1b |"), "above in 0 of 12", "not met");
}
// 6. S2: hosts that live as often as their pairs, and hosts that mostly die.
{
  const rows = twelve();
  each(rows, "cling", fated([32, 4, 4], [36, 4, 0]));
  const { text } = await page(rows, "s2");
  expect("S2 met when nine hosts in ten are alive a day on (40 followed a day, so every window has 30)", row(text, "| S2 |"), "In 12 of 12", "| met |");
  const dead = twelve();
  each(dead, "cling", fated([16, 4, 20], [36, 4, 0]));
  const d = await page(dead, "s2-dead");
  expect("S2 not met when half the hosts die", row(d.text, "| S2 |"), "In 0 of 12", "| not met |");
}
// 6b. Ties and timeouts.
{
  // Nine of thirty hosts alive against twelve of thirty pairs is exactly
  // three quarters, and counts.
  const rows = twelve();
  each(rows, "cling", (r) => {
    r.daily.pairs = r.daily.pairs.map(() => new Array(14).fill(0));
    const w = r.daily.gen.findIndex((g: number) => g >= Math.floor(0.9 * r.target));
    r.daily.pairs[w] = [30, 9, 0, 21, 12, 0, 18, 0, 0, 0, 0, 0, 0, 0];
  });
  const { text } = await page(rows, "s2-tie");
  expect("S2 counts a host share of exactly three quarters of the pairs'", row(text, "| S2 |"), "In 12 of 12", "| met |");
  // The same mean `hold`, with the days in another order, is a tie.
  const level = twelve();
  for (const arm of ["cling", "shadow", "ride"])
    each(level, arm, (r) => {
      r.daily.forms = r.daily.forms.map(() => [10, 0, 0]);
      r.daily.hold = r.daily.hold.map((_: unknown, i: number) => [arm === "cling" ? [1, 2, 3][i % 3] : [3, 2, 1][i % 3], 0]);
      // Three days of window, whatever the tank did.
      r.daily.gen = r.daily.gen.map((_: unknown, i: number) => (i < r.reached - 3 ? 0 : i < r.reached - 1 ? r.target - 1 : r.target));
    });
  const l = await page(level, "tie");
  expect("a mean that is level is neither above nor below", row(l.text, "| S1 |"), "Late window: above in 0 of 12", "below in 0");
  // Tanks that never reached the target are not above at day 400 either,
  // and fail S2 without leaving its count.
  const late = twelve();
  each(late, "cling", holding(6));
  each(late, "shadow", holding(1));
  each(late, "cling", fated([32, 4, 4], [36, 4, 0]));
  each(late, "cling", timedOut, [1, 2, 3]);
  const t = await page(late, "timeout");
  expect("a tank that timed out is not above at the early day", row(t.text, "| S1 |"), "above in 9 of 12, bar 10", "not shown");
  expect("a tank that timed out fails S2 and stays in its count", row(t.text, "| S2 |"), "In 9 of 12", "| not met |");
  each(late, "cling", timedOut, [4, 5]);
  const f = await page(late, "reach");
  expect("fewer than 8 tanks reaching the target is a failure, printed first", f.text.split("\n").slice(0, 6).join(" "), "## Failure conditions", "Only 7 of 12");
}
// 7. Files that are not a whole panel are refused.
{
  const rows = twelve();
  const short = await page(rows.slice(1), "missing");
  expect("a missing tank is refused", short.code + short.text, "1# Round 5 · not a whole panel", "missing:");
  const twice = await page([...rows, rows[0]], "twice");
  expect("a tank given twice is refused", twice.code + twice.text, "1# Round 5 · not a whole panel", "2 copies");
  const mixed = twelve();
  mixed[3].rehearsal = false;
  const m = await page(mixed, "mixed");
  expect("panel and rehearsal lines together are refused", m.code + m.text, "not a whole panel");
  const cut = twelve();
  cut[0].daily.diet.pop();
  const c = await page(cut, "cut");
  expect("a tank with a day missing from one tally is refused", c.code + c.text, "not a whole panel", "one row per day");
  // All seven arms of one seed is not a rehearsal: the seeds owed are not
  // read from the file.
  const one = await page(twelve().filter((r) => r.seed === 1), "one-seed");
  expect("one seed of twelve is refused", one.code + one.text, "not a whole panel", "missing: cling 2");
  const other = twelve();
  other[5].source = "elsewhere";
  const o = await page(other, "sources");
  expect("lines from two sources are refused", o.code + o.text, "not a whole panel", "different sources");
  const gone = twelve();
  delete gone[2].daily.prey;
  const g = await page(gone, "no-column");
  expect("a tank without one of the tallies is refused", g.code + g.text, "not a whole panel", "daily.prey");
  const nameless = twelve();
  for (const r of nameless) delete r.source;
  const n = await page(nameless, "no-source");
  expect("lines that do not say their source are refused", n.code + n.text, "not a whole panel", "do not say what source");
  const never = twelve();
  each(never, "cling", (r) => ((r.reached = -2), (r.days = sizes.cap)), [1]);
  const nv = await page(never, "reached");
  expect("a day reached that is not -1 or a day is refused", nv.code + nv.text, "not a whole panel", "not what a run writes");
  const half = twelve();
  half[1].daily.hold[3][0] += 0.5;
  const hf = await page(half, "fraction");
  expect("a tally that is not a whole number is refused", hf.code + hf.text, "not a whole panel", "daily.hold has a row of the wrong shape");
  const mid = twelve();
  mid[1].daily.gen[0] = 0.5;
  mid[1].daily.gen[1] = 0.25;
  const md = await page(mid, "generation");
  expect("a median generation may end in a half and in nothing else", md.code + md.text, "not a whole panel", "daily.gen has a row of the wrong shape");
}
// 8. Sentences that are counted, not rounded.
{
  const rows = twelve();
  // Two leaf holds in each `weed` tank's early window, of one and two ticks.
  each(rows, "weed", (r) => {
    r.daily.leafHolds = r.daily.leafHolds.map(() => new Array(8).fill(0));
    r.daily.leafHolds[r.short - 1] = [2, 3, 0, 0, 0, 2, 0, 0];
  });
  // Grazers breed true in one tank, 80 of 100; three more have 1 child each.
  each(rows, "weed", (r) => {
    r.daily.kidsGraze = r.daily.kidsGraze.map(() => new Array(16).fill(0));
    const k = r.daily.kidsGraze[r.short - 1];
    if (r.seed === 1) (k[0] = 80), (k[1] = 20), (k[5] = 100);
    else if (r.seed <= 4) k[1] = 1;
  });
  const { text } = await page(rows, "counted");
  expect("the mean length of a leaf hold is not cut to a whole tick", row(text, "Holds on leaves"), "24 ended; 1.50 ticks each");
  expect("grazers are a class apart by the tank, with the pooled count beside it", row(text, "- **`weed`**"), "met for both parent classes in 1 of 12 tanks", "of 103 classed children of grazers, 80");
  expect("first holds are read over the early window in every arm", text, "| Early | `cling` |", "| Early | `scramble` |", "| Late | `cling` |");
}
console.log(failed ? failed + " WRONG" : "all as the plan says");
Deno.removeSync(dir, { recursive: true });
if (failed) Deno.exit(1);
