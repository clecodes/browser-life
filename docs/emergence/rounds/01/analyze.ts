// Round 1 analysis. Reads panel.jsonl, prints the tables and verdicts that
// PLAN.md fixed before the panel ran.
//   deno run --no-lock --allow-read docs/emergence/rounds/01/analyze.ts
import { bootstrap, fix, mean, median, span } from "../../tools/stats.ts";
import { ARMS, SEEDS } from "./run.ts";

type Score = { observed: number; null: number; excess: number; eaters: number };
type Row = {
  job: string; arm: string; seed: number; extinct: number; people: number; plants: number;
  height: number; mass: number; generation: number;
  frame: { mean: number; scaled: number }; adult: { mean: number; scaled: number };
  pace: { mean: number; scaled: number }; mark: { mean: number; scaled: number };
  coexist: number; top: number; meals: number[];
  guilds: Score; diet: Score; heritable: Score; clusters: number; distinct: number; differ: number;
  diets: { k: number; units: number; share: number[] }[];
  firstLeaf: number; firstFlesh: number; leafLineKept: number; fleshLineKept: number;
  markDrift3: number; frameRise3: number; scramble?: { before: number; after: number; meals: number };
  tested?: boolean; result?: { resident: string; invader?: string; residents: number; placed?: number; invaders?: number[]; valid: boolean; grew: boolean }[];
  shares?: number[]; error?: string; args?: string;
};
const here = new URL(".", import.meta.url).pathname;
const rows: Row[] = Deno.readTextFileSync(here + "panel.jsonl").trim().split("\n").map((l) => JSON.parse(l));
const failed = rows.filter((r) => r.job === "failed");
const missing = ARMS.flatMap((arm) => SEEDS.filter((s) => !rows.some((r) => r.job === "panel" && r.arm === arm && r.seed === s)).map((s) => arm + " " + s));
if (failed.length || missing.length) {
  console.error("Incomplete panel. Failed: " + failed.map((f) => f.args + " :: " + f.error).join("\n") + "\nMissing: " + missing.join(", "));
  Deno.exit(1);
}
const of = (arm: string) => SEEDS.map((s) => rows.find((r) => r.job === "panel" && r.arm === arm && r.seed === s)!);
const count = (list: Row[], f: (r: Row) => boolean) => list.filter(f).length;
const out: string[] = [];
const say = (s = "") => out.push(s);

say("### Each arm, 16 seeds, last 28 tank days\n");
say("| Arm | Died out | Bodies | Plant mass | Bone gene | Adult gene | Pace | Height | Bloom | Scrap | Leaf | Flesh |");
say("|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const r = of(arm);
  const alive = r.filter((x) => x.extinct < 0);
  const meals = [0, 1, 2, 3].map((i) => alive.reduce((s, x) => s + x.meals[i], 0));
  const all = meals.reduce((a, b) => a + b, 0) || 1;
  say("| `" + arm + "` | " + count(r, (x) => x.extinct >= 0) + " | " + fix(mean(alive.map((x) => x.people)), 0) + " | " +
    fix(mean(alive.map((x) => x.plants)), 0) + " | " + fix(mean(alive.map((x) => x.frame.mean)), 1) + " | " +
    fix(mean(alive.map((x) => x.adult.mean)), 1) + " | " + fix(mean(alive.map((x) => x.pace.mean)), 1) + " | " +
    fix(mean(alive.map((x) => x.height)), 2) + " | " + meals.map((m) => fix((100 * m) / all, 0) + "%").join(" | ") + " |");
}

say("\n### Differentiation scores (excess over the shuffled baseline; 0 means one guild)\n");
say("| Arm | Type and depth | Diet only | Diet by genotype cluster | Seeds with 2+ distinct clusters | Looser count | 2+ clusters coexist | One cluster above 90% |");
say("|---|---|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const r = of(arm);
  say("| `" + arm + "` | " + span(bootstrap(r.map((x) => x.guilds.excess))) + " | " + span(bootstrap(r.map((x) => x.diet.excess))) + " | " +
    span(bootstrap(r.map((x) => x.heritable.excess)), 3) + " | " + count(r, (x) => x.distinct >= 2) + " | " + count(r, (x) => x.differ >= 2) + " | " +
    count(r, (x) => x.coexist >= 2) + " | " + count(r, (x) => x.top > 0.9) + " |");
}

say("\n### `evolve` minus each control, paired by seed (mean and 95% interval)\n");
say("| Control | Type and depth | Diet only | Diet by genotype cluster |");
say("|---|---|---|---|");
const e = of("evolve");
const paired: Record<string, Record<string, ReturnType<typeof bootstrap>>> = {};
for (const arm of ARMS.slice(1)) {
  const c = of(arm);
  const d = (f: (r: Row) => number) => bootstrap(e.map((x, i) => f(x) - f(c[i])));
  paired[arm] = { guilds: d((r) => r.guilds.excess), diet: d((r) => r.diet.excess), heritable: d((r) => r.heritable.excess) };
  say("| `" + arm + "` | " + span(paired[arm].guilds) + " | " + span(paired[arm].diet) + " | " + span(paired[arm].heritable, 3) + " |");
}

say("\n### Selection and firsts in `evolve`\n");
const day = (t: number) => t / 960;
const sooner = count(e, (x) => x.frameRise3 >= 0 && (x.markDrift3 < 0 || x.frameRise3 < x.markDrift3));
say("- Bone gene rose three steps before the unread gene drifted three steps in **" + sooner + " of 16** seeds (median day " +
  fix(median(e.filter((x) => x.frameRise3 >= 0).map((x) => day(x.frameRise3))), 1) + " against " +
  fix(median(e.filter((x) => x.markDrift3 >= 0).map((x) => day(x.markDrift3))), 1) + ").");
for (const [name, at, kept] of [["body bite", "firstFlesh", "fleshLineKept"], ["leaf bite", "firstLeaf", "leafLineKept"]] as const) {
  const got = e.filter((x) => x[at] >= 0);
  say("- First " + name + ": in " + got.length + " of 16 seeds, median day " + fix(median(got.map((x) => day(x[at]))), 1) +
    " (range " + fix(Math.min(...got.map((x) => day(x[at]))), 1) + " to " + fix(Math.max(...got.map((x) => day(x[at]))), 1) +
    "). The biter's line was alive a season later in " + count(got, (x) => x[kept] > 0) + " of them.");
}
say("- Spread of each gene among the living at the end, in mutation steps squared: bone " + fix(mean(e.map((x) => x.frame.scaled)), 2) +
  ", adult size " + fix(mean(e.map((x) => x.adult.scaled)), 2) + ", pace " + fix(mean(e.map((x) => x.pace.scaled)), 2) +
  ", unread mark " + fix(mean(e.map((x) => x.mark.scaled)), 2) + ".");
say("- Not a criterion, added after seeing the result: the bone gene's mean moved from 0 to between " + fix(Math.min(...e.map((x) => x.frame.mean)), 1) + " and " +
  fix(Math.max(...e.map((x) => x.frame.mean)), 1) + " across the 16 seeds, while the unread mark's mean stayed between " +
  fix(Math.min(...e.map((x) => x.mark.mean)), 1) + " and " + fix(Math.max(...e.map((x) => x.mark.mean)), 1) + " (it started at 32).");
const sc = e.filter((x) => x.scramble);
say("- Scramble: information between cluster and feeding depth was " + fix(mean(sc.map((x) => x.scramble!.before)), 3) +
  " nats before and " + fix(mean(sc.map((x) => x.scramble!.after)), 3) + " after.");

say("\n### Mutual invasion (seeds 101 to 104)\n");
const inv = rows.filter((r) => r.job === "invade");
say("| Seed | Resident (bone/adult/pace) | Invader | Residents | Placed | Invaders at days 5, 10, 15, 20 | Grew |");
say("|---|---|---|---|---|---|---|");
let both = 0;
// The plan asks for at least four invaders and at least 20 residents.
const counted = (x: { valid: boolean; placed?: number }) => x.valid && (x.placed ?? 0) >= 4;
for (const r of inv) {
  if (!r.tested) { say("| " + r.seed + " | one cluster only | | | | | not tested |"); continue; }
  for (const x of r.result!)
    say("| " + r.seed + " | " + x.resident + " | " + (x.invader ?? "") + " | " + x.residents + " | " + (x.placed ?? "") + " | " +
      (x.invaders ?? []).join(", ") + " | " + (!counted(x) ? "not counted" : x.grew ? "yes" : "no") + " |");
  if (r.result!.every((x) => counted(x) && x.grew)) both++;
}

say("\n### Verdicts against the plan\n");
const diet = bootstrap(e.map((x) => x.diet.excess));
const above = (arm: string, k: string) => paired[arm][k].lo > 0;
const verdict = (ok: boolean) => (ok ? "**met**" : "**not met**");
const two = count(e, (x) => x.distinct >= 2), co = count(e, (x) => x.coexist >= 2);
say("- Differentiation (diet excess at least 0.5 and above `clone`, `standing` and `free`): " +
  verdict(diet.mean >= 0.5 && above("clone", "diet") && above("standing", "diet") && above("free", "diet")) +
  ". Mean " + fix(diet.mean) + "; above clone " + above("clone", "diet") + ", standing " + above("standing", "diet") + ", free " + above("free", "diet") + ".");
say("- Heredity (cluster diet excess above `shuffle`, and 2+ distinct clusters in 10 seeds): " +
  verdict(above("shuffle", "heritable") && two >= 10) + ". Above shuffle " + above("shuffle", "heritable") + "; " + two + " seeds.");
say("- Coexistence (2+ clusters in 10 seeds and both directions grow in 3 of 4): " + verdict(co >= 10 && both >= 3) + ". " + co + " seeds; " + both + " of " + inv.length + " invasions both ways.");
say("- Selection exists (13 of 16): " + verdict(sooner >= 13) + ". " + sooner + " seeds.");
const cl = paired.clone.diet;
const fails = [
  cl.lo > -0.15 && cl.hi < 0.15 ? "evolve is equivalent to clone on diet excess" : "",
  count(e, (x) => x.top > 0.9) > 8 ? "one cluster above 90% in more than 8 seeds" : "",
  count(e, (x) => x.firstLeaf >= 0) === 0 || count(e, (x) => x.firstFlesh >= 0) === 0 ? "a diet never appeared" : "",
  count(e, (x) => x.extinct >= 0) > 4 ? "extinction in more than 4 seeds" : "",
].filter(Boolean);
say("- Failure conditions: " + (fails.length ? "**" + fails.join("; ") + "**" : "none triggered") + ".");
console.log(out.join("\n"));
