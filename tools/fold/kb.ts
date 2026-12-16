// Fold world, the causal step of BARS Amendment 9: single founders that differ only in the stiffness byte.
//
//   deno run -A --no-lock tools/fold/kb.ts --dir runs/fold/s4/gate-kb --seeds 1,2,3,4 [--steps 60000] [--json out.json]
//
// --arms A,B --by confirmed|wallBeads|wallBeads,confirmed generalises it (Amendment 10: lowB,highB). A comma list is
// the joint bar: arm A must win on every listed measure on the same seed. Needs exactly four seeds.
// Bar: the soft founder (stiffness byte 32) ends with more confirmed divisions (the evaluator's rule: both daughters
// present 2,000 steps on) than the stiff one (224) on at least three of four seeds. A run counts only if complete.
import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { formStats, limits, scanRun, type Reader } from "./lib/evo-stats.ts";
limits.maxEvery = 2000;
const a = parseArgs(Deno.args, { string: ["dir", "seeds", "steps", "json", "arms", "by"], default: { steps: "60000", arms: "soft,stiff", by: "confirmed" } });
const seeds = a.seeds!.split(",").map(Number), steps = Number(a.steps);
if (new Set(seeds).size !== seeds.length || seeds.length !== 4) { console.error("needs exactly four distinct seeds; nothing scored"); Deno.exit(3); }
function* lines(path: string): Generator<string> {
  const f = Deno.openSync(path), buf = new Uint8Array(1 << 20), dec = new TextDecoder(); let rest = "";
  try { for (let n = f.readSync(buf); n !== null; n = f.readSync(buf)) { const parts = (rest + dec.decode(buf.subarray(0, n), { stream: true })).split("\n"); rest = parts.pop()!; yield* parts; } rest += dec.decode(); if (rest) yield rest; } finally { f.close(); }
}
const read: Reader = (arm, seed, file) => { const p = `${a.dir}/${arm}-s${seed}/${file}`; try { Deno.statSync(p); } catch { return null; } return lines(p); };
const [ARM_A, ARM_B] = a.arms!.split(","), BY = a.by!, BYS = BY.split(",");
if (!BYS.every((b) => b === "confirmed" || b === "wallBeads")) { console.error("--by confirmed|wallBeads (comma list for the joint bar); nothing scored"); Deno.exit(3); }
const out: Record<string, unknown>[] = []; const per: boolean[] = [];
for (const s of seeds) {
  const row: Record<string, unknown> = { seed: s };
  for (const arm of [ARM_A, ARM_B]) {
    const r = scanRun(read, arm, s, null, steps);
    if (!r || !r.complete) { console.error(`${arm} s${s} missing or incomplete${r ? ": " + r.incomplete.join("; ") : ""}; nothing scored`); Deno.exit(3); }
    const f = formStats(r.last), beads = r.last.bodies.reduce((t, b) => t + b.beads, 0);
    row[arm] = { bodies: r.last.bodies.length, divisions: r.divisions, confirmed: r.confirmed, wallBeads: beads, beadsPerBody: beads / r.last.bodies.length, medianEraw: f.Eraw, residualMax: r.residualMax };
    console.log(`s${s} ${arm.padEnd(5)} bodies ${r.last.bodies.length}  confirmed divisions ${r.confirmed} (of ${r.divisions})  wall beads ${beads}  beads/body ${(beads / r.last.bodies.length).toFixed(1)}  median Eraw ${f.Eraw?.toFixed(2)}  residual ${r.residualMax}`);
  }
  per.push(BYS.every((b) => (row[ARM_A] as Record<string, number>)[b] > (row[ARM_B] as Record<string, number>)[b])); out.push(row);
}
const pass = per.filter(Boolean).length >= 3;
console.log(`${ARM_A} > ${ARM_B} on ${BY}  ${pass ? "PASS" : "FAIL"}  [${per.map((x) => x ? "y" : "n").join(" ")}]`);
if (a.json) Deno.writeTextFileSync(a.json, JSON.stringify({ arms: [ARM_A, ARM_B], by: BY, bar: `${ARM_A} > ${ARM_B} on ${BY}, at least three of four seeds`, seeds, steps, rows: out, perSeed: per, verdict: pass ? "PASS" : "FAIL" }, null, 1));
