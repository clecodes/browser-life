// Fold world, S2 finger count (BARS Amendments 4 and 7): fingers on the last snapshot of each S2 run, and the bar.
//
//   deno run -A --no-lock tools/fold/fingers.ts --dir runs/fold/s2/confirm --seeds 21,22,23 [--json out.json]
//
// Bars (Amendment 7): folds: base Emin >= 0.35 on every seed; stiffness: fingers(base) > fingers(stiff) on every seed;
// no growth: nogrow E < 0.05 and 0 fingers on every seed. A run must have reached its growth target and kept every grain.
import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { decodeSnapshot } from "../../apps/lab/src/fold/snapshot-io.ts";
import { excursions, findLoops, grainGrid, grainsOf } from "../../apps/lab/src/fold/measure.ts";
const a = parseArgs(Deno.args, { string: ["dir", "seeds", "json"] });
const seeds = a.seeds!.split(",").map(Number), ARMS = ["base", "stiff", "nogrow", "loose"];
if (seeds.length < 3) { console.error("needs at least three seeds; nothing scored"); Deno.exit(3); }
if (new Set(seeds).size !== seeds.length) { console.error("duplicate seeds; nothing scored"); Deno.exit(3); }
const rows: Record<string, Record<number, { fingers: number; Emin: number; E: number }>> = {};
for (const arm of ARMS) { rows[arm] = {}; for (const s of seeds) {
  const d = `${a.dir}/${arm}-s${s}`; let sum;
  try { sum = JSON.parse(Deno.readTextFileSync(`${d}/summary.json`)); } catch { console.error(`missing ${arm} s${s}; nothing scored`); Deno.exit(3); }
  if (arm !== "nogrow" && !sum.reached) { console.error(`${arm} s${s} did not reach its growth target; nothing scored`); Deno.exit(3); }
  if (sum.insideEnd !== sum.grains || sum.residualMax !== 0) { console.error(`${arm} s${s} lost grains or matter; nothing scored`); Deno.exit(3); }
  const last = [...Deno.readDirSync(d)].map((e) => e.name).filter((n) => n.endsWith(".fsnap")).sort().pop()!;
  const lastStep = JSON.parse(Deno.readTextFileSync(`${d}/census.jsonl`).trimEnd().split("\n").pop()!).step;
  if (Number(last.slice(1, -6)) !== lastStep) { console.error(`${arm} s${s}: the last snapshot (${last}) is not the final step ${lastStep}; nothing scored`); Deno.exit(3); }
  const snap = decodeSnapshot(Deno.readFileSync(`${d}/${last}`)), L = findLoops(snap)[0];
  const e = excursions(snap, L, grainsOf(snap, L, grainGrid(snap)));
  rows[arm][s] = { fingers: e.fingers as number, Emin: sum.Emin, E: sum.E };
  console.log(`${arm.padEnd(7)} s${s}  fingers ${e.fingers}  E ${sum.E.toFixed(3)}  Emin ${sum.Emin.toFixed(3)}`);
} }
const bars = {
  folds: seeds.every((s) => rows.base[s].Emin >= 0.35),
  stiffnessSetsFingers: seeds.every((s) => rows.base[s].fingers > rows.stiff[s].fingers),
  noGrowthNoFolds: seeds.every((s) => rows.nogrow[s].E < 0.05 && rows.nogrow[s].fingers === 0),
};
for (const [k, v] of Object.entries(bars)) console.log(k.padEnd(22), v ? "PASS" : "FAIL");
console.log("reported, not a bar: loose (non-sticky) E", seeds.map((s) => rows.loose[s].E.toFixed(2)).join(" "), "fingers", seeds.map((s) => rows.loose[s].fingers).join(" "));
if (a.json) Deno.writeTextFileSync(a.json, JSON.stringify({ seeds, rows, bars }, null, 1));
