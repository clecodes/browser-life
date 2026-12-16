// Fold world: evaluate the S4 (heredity and division) and S5 (evolution) bars (docs/fold-2026-12-15/BARS.md, as
// amended) from the run directories tools/fold/run.ts writes (<dir>/<arm>-s<seed>/census.jsonl, events.jsonl).
//   deno run -A --no-lock tools/fold/evo.ts --stage s4 --dir runs/fold/s4/gate --seeds 1,2,3,4 --steps 60000 [--json out.json]
//   deno run -A --no-lock tools/fold/evo.ts --stage s5 --dir runs/fold/s5/gate --seeds 1,2,3,4 --steps 100000 [--json out.json]
//   deno run -A --no-lock tools/fold/evo.ts --stage s6 --dir runs/fold/s6/gate --seeds 1,2,3,4 --steps 100000 [--json out.json]
//   (s7 the same; S6 and S7 are evaluated as S5 on live and neutral, with the control arm "still" / "noshade" beside)
// --steps is the final step every run must reach. Without it each run's own summary.json `steps` is used (self-
// certified: a run launched short reads complete by it), and a run without summary.json is incomplete. Gate
// evaluations pass --steps. An incomplete run (no row at 0, last row not at the final step, uneven census cadence,
// unparseable lines) or a seed given twice turns every bar that reads it into "INCOMPLETE", listed with the reasons.
// S4 arms: "folder" (division, resemblance, form; "live" is used per seed when "folder" is missing) and "rounder".
// S5 arms: "live" and "neutral". Bytes 1 to 5 are the read bytes that can count; 6 and 7 are the neutral markers
// (c0Max = 0 in these runs, so byte 6 is read by nothing); byte 0 (wall growth) is reported, never counted.
// Files are streamed line by line; a missing arm or seed is named and its bar reads "not evaluable".
//
// How each bar is computed where BARS left room (the rest is in lib/evo-stats.ts's header):
// - Division: confirmed = every daughter present as a body (by lineage id) at the first census at or after
//   step + 2000; a daughter that divided or merged before then is absent and its descendants do not stand in for it
//   (BARS "Divisions", literally). Divisions within 2000 steps of the last census are "pending" and do not count.
//   At least 6 on 3 of 4 seeds. The runner's summary.json count (another rule) is printed beside it when it differs.
// - Resemblance: parent bytes from the division event's parentCensus, daughter bytes from the first census at or
//   after step + 2000 (daughters absent there are dropped), all divisions of the folder arm pooled over seeds; bytes 0
//   to 5; at least 3 bytes with Spearman >= 0.5. Not evaluable unless all 4 seeds are present.
// - Form follows bytes: the census at exactly step 40000 (a run without it makes the bar INCOMPLETE, never an earlier
//   row); median Eraw over non-empty bodies, folder > rounder strictly.
// - S5 shifts: founder = mean of body means at the first census; end = the same at the last census (between-body)
//   and the bead-weighted mean; within = weighted minus between. Byte means include empty rings.
// - Empty rings: share at the last census per seed; the "stripped" flag is on the share pooled over the live arm's
//   seeds, with the per-seed over-half booleans printed beside it.
// - Persistence: each arm on 3 of 4 seeds, both arms (not the same seeds in both).
// - Turnover windows are (k·10000, (k+1)·10000]; lineage depth is given counting divisions only and every parent link.
// - S5 reported (not gating): per byte at the first and last census, the between-body mean (mean of body means) and
//   the bead-weighted mean, so bead-level drive (weighted moves, between does not) can be told from body-level
//   selection; and founder survivorship: founders with living descendants (by division and fragment links, merges
//   not followed), and the largest founder's share of last-census bodies and of wall beads.
// - S5 to S7 reported (no bars; lib/evo-stats.ts header): paired founders (each founder's step-0 byte against its
//   live-minus-neutral count of living descendant bodies, per seed and pooled by within-seed ranks, with a permutation
//   p; for S6/S7 also live against the control arm) and the mixing measures (mixing, spread, reach) at the first,
//   middle and last census of every run, with live minus control for S6/S7. Their blocks carry "INCOMPLETE" when a
//   run they read is incomplete.
import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { evaluateS4, evaluateS5, limits, type MixRow, type Reader, type Rhos } from "./lib/evo-stats.ts";
limits.maxEvery = 2000; // a census coarser than the confirmation window cannot count (final review)

const a = parseArgs(Deno.args, { string: ["stage", "dir", "seeds", "json", "steps"], default: { stage: "s4" } });
if (!a.dir || !a.seeds) throw new Error("usage: evo.ts --stage s4|s5|s6|s7 --dir <runs dir> --seeds 1,2,3,4 [--steps N] [--json out.json]");
const seeds = a.seeds.split(",").map(Number);
const steps = a.steps == null ? null : Number(a.steps);
if (steps != null && !(Number.isInteger(steps) && steps >= 0)) throw new Error(`--steps must be a whole number, got ${a.steps}`);

/** Streams a file's lines in 1 MiB chunks; null if it does not exist. */
function* lines(path: string): Generator<string> {
  const f = Deno.openSync(path), buf = new Uint8Array(1 << 20), dec = new TextDecoder();
  let rest = "";
  try {
    for (let n = f.readSync(buf); n !== null; n = f.readSync(buf)) {
      const parts = (rest + dec.decode(buf.subarray(0, n), { stream: true })).split("\n");
      rest = parts.pop()!;
      yield* parts;
    }
    rest += dec.decode();
    if (rest) yield rest;
  } finally { f.close(); }
}
const read: Reader = (arm, seed, file) => {
  const path = `${a.dir}/${arm}-s${seed}/${file}`;
  try { Deno.statSync(path); } catch { return null; }
  return lines(path);
};

const f3 = (v: number | null | undefined) => v == null ? "-" : Number.isInteger(v) ? String(v) : v.toFixed(3);
const f2 = (v: number | null | undefined) => v == null ? "-" : v.toFixed(2);
const bools = (v: (boolean | null | undefined)[]) => "[" + v.map((x) => x == null ? "?" : x ? "y" : "n").join(" ") + "]";
type Founders = { founders: number; withLiving: number; withNonEmpty: number; bodies: number; beads: number; unattributedBodies: number; unattributedBeads: number; topByBodies: { founder: number; share: number } | null; topByBeads: { founder: number; share: number } | null; perFounder: { founder: number; startBeads: number; bodies: number; beads: number }[] };
type Run = { arm: string; complete: boolean; expectedSteps: number | null; expectedFrom: string | null; every: number | null; incomplete: string[]; runnerConfirmed: number | null; rows: number; badLines: number; lastStep: number; residualMax: number; birthsRefused: number | null; timeline: { step: number; bodies: number; nonEmpty: number }[]; divisions: number; confirmed: number; unconfirmed: number; pending: number; deaths: number; merges: number; fragments: number; divisionDepth: number; linkDepth: number; turnover: { window: string; divisions: number; deaths: number }[]; summary: Record<string, number | undefined> | null };
function runLine(label: string, r: Run | null) {
  if (!r) return console.log(`  ${label.padEnd(8)} missing`);
  const sum = r.summary ? ` (summary.json: ${r.summary.divisions} div, ${r.summary.confirmedDivisions} confirmed)` : " (no summary.json: run may be incomplete)";
  const runner = r.runnerConfirmed != null && r.runnerConfirmed !== r.confirmed ? `, runner's count ${r.runnerConfirmed} differs` : "";
  console.log(`  ${label.padEnd(8)} ${r.complete ? "complete" : "INCOMPLETE"}: expected final step ${r.expectedSteps ?? "?"} (${r.expectedFrom ?? "unknown"}), census every ${r.every ?? "?"}${r.complete ? "" : ` -- ${r.incomplete.join("; ")}`}`);
  console.log(`  ${"".padEnd(8)} ${r.arm}: ${r.rows} rows to step ${r.lastStep}${r.badLines ? `, ${r.badLines} bad lines skipped` : ""}; divisions ${r.divisions} (confirmed ${r.confirmed}${runner}, unconfirmed ${r.unconfirmed}, pending ${r.pending})${sum}; deaths ${r.deaths}; merges ${r.merges}; fragments ${r.fragments}; residual max ${r.residualMax}; birthsRefused ${r.birthsRefused ?? "-"}; depth ${r.divisionDepth} div / ${r.linkDepth} links`);
  console.log(`  ${"".padEnd(8)} bodies over time: ${r.timeline.map((t) => `${t.step / 1000}k:${t.bodies}(${t.nonEmpty})`).join(" ")}`);
}

/** S6 and S7 control arms: the mechanism switched off in a live world. */
const CONTROL: Record<string, string | null> = { s5: null, s6: "still", s7: "noshade", s8: "flat", s9: null };
const row8 = (v: Rhos, f = f2) => v.map((x) => f(x).padStart(7)).join("");
const fp = (x: number | null | undefined) => x != null && x < 0.001 ? "<0.001" : f3(x); // the floor is 1 / (1 + shuffles)
type Paired = ReturnType<typeof evaluateS5>["pairedFounders"][number];
function pairedBlock(pf: Paired) {
  const d = `${pf.a}-${pf.b}`, r = pf.bodies;
  console.log(`paired founders, ${pf.a} vs ${pf.b}${pf.complete ? "" : "  INCOMPLETE"} (reported, no bar): Spearman over founders between the founder's step-0 byte and its living descendant bodies at the end; pooled = within-seed ranks over seeds ${JSON.stringify(pf.seeds)} (${pf.founders.join("+") || 0} founders); p two-sided, ${r.nPerm} within-seed shuffles`);
  console.log("  byte                         " + [0, 1, 2, 3, 4, 5, 6, 7].map((k) => String(k).padStart(7)).join(""));
  for (const x of r.perSeed) console.log(`  seed ${String(x.seed).padEnd(3)} ${d.padEnd(20)}` + row8(x.diff));
  for (const x of r.perSeed) console.log(`  seed ${String(x.seed).padEnd(3)} ${pf.b.padEnd(20)}` + row8(x.b));
  console.log(`  pooled   ${d.padEnd(20)}` + row8(r.pooled.diff));
  if (r.p) console.log(`    p      ${"".padEnd(20)}` + row8(r.p.diff, fp));
  console.log(`  pooled   ${pf.b.padEnd(20)}` + row8(r.pooled.b));
  if (r.p) console.log(`    p      ${"".padEnd(20)}` + row8(r.p.b, fp));
  console.log(`  pooled   ${pf.a.padEnd(20)}` + row8(r.pooled.a));
  console.log(`  pooled   ${(d + " beads").padEnd(20)}` + row8(pf.beads.pooled.diff));
  for (const x of pf.skipped) console.log(`  skipped ${x}`);
  for (const x of pf.notes) console.log(`  note ${x}`);
}
function mixingBlock(m: ReturnType<typeof evaluateS5>["mixing"]) {
  const cell = (x: MixRow) => `${String(x.step / 1000).padStart(5)}k mix ${f2(x.mixing)} spread ${x.spread == null ? "-" : x.spread.toFixed(1).padStart(5)} reach ${String(x.reach).padStart(2)}/${String(x.lines).padEnd(2)}`;
  console.log(`mixing measures${m.complete ? "" : "  INCOMPLETE"} (reported, no bar): mix = share of each non-empty body's ${m.k} nearest non-empty bodies from another founder line (1.00 at step 0 by construction); spread = median over lines of the rms distance of the line's bodies from its founder's start; reach = lines with a body farther than ${m.reachR} from its founder's start / lines present`);
  console.log(`  ${"".padEnd(17)}${["first", "middle", "end"].map((w) => w.padEnd(38)).join("")}`);
  for (const [s, arms] of Object.entries(m.perSeed)) for (const k of m.arms) {
    const r = arms[k];
    console.log(`  seed ${s.padEnd(3)} ${k.padEnd(8)}` + (r ? `${cell(r.first)} | ${cell(r.middle)} | ${cell(r.end)}${r.complete ? "" : "  INCOMPLETE"}` : "missing"));
  }
  if (m.compare) {
    console.log(`  ${m.mechanism} minus ${m.control}, per seed (middle; end):`);
    for (const c of m.compare) console.log(`  seed ${String(c.seed).padEnd(3)} ` + (c.middle && c.end ? `mix ${f2(c.middle.mixing)}; ${f2(c.end.mixing)}   spread ${f2(c.middle.spread)}; ${f2(c.end.spread)}   reach ${c.middle.reach}; ${c.end.reach}${c.complete ? "" : "  INCOMPLETE"}` : "missing"));
  }
}

let out: Record<string, unknown>;
if (a.stage === "s4") {
  const o = evaluateS4(read, seeds, steps);
  out = o;
  for (const s of seeds) {
    const p = o.perSeed[s] as Record<string, (Run & { form: Record<string, number | null>; formExact: boolean }) | null>;
    console.log(`seed ${s}`);
    runLine("folder", p.folder); runLine("rounder", p.rounder);
    for (const k of ["folder", "rounder"]) {
      const r = p[k];
      if (r) console.log(`  ${k.padEnd(8)} form at step ${r.form.step ?? "-"}${r.formExact ? "" : " (no census at 40000: form bar INCOMPLETE)"}: bodies ${r.form.bodies} (non-empty ${r.form.nonEmpty}), median Eraw ${f3(r.form.Eraw)}, beads ${f3(r.form.beads)}, grains ${f3(r.form.grains)}`);
    }
  }
  const d = o.resemblanceDetail;
  console.log(`resemblance: ${d.nPairs} pairs (${d.pairsMissed} daughters absent at step + 2000, ${d.pairsUnresolved} past the last census)`);
  console.log("  byte      " + [0, 1, 2, 3, 4, 5].map((k) => String(k).padStart(7)).join(""));
  console.log("  spearman  " + d.rho.map((x) => f3(x).padStart(7)).join(""));
  console.log("  null p95  " + d.nullP95.map((x) => f3(x).padStart(7)).join(""));
  const b = o.bars;
  console.log(`division          ${b.division.verdict}  ${bools(b.division.perSeed)} confirmed ${JSON.stringify(b.division.confirmed)} (need >= 6 on 3 of 4)`);
  console.log(`resemblance       ${b.resemblance.verdict}  ${b.resemblance.bytesMeeting} of bytes 0-5 at >= 0.5 (need 3; pooled over all 4 seeds)`);
  console.log(`formFollowsBytes  ${b.formFollowsBytes.verdict}  ${bools(b.formFollowsBytes.perSeed)} (folder median Eraw > rounder, 3 of 4)`);
  console.log(`ledger            ${b.ledger.verdict}  ${bools(b.ledger.perSeed)}`);
} else if (a.stage === "s5" || a.stage === "s6" || a.stage === "s7" || a.stage === "s8" || a.stage === "s9") {
  if (a.stage !== "s5") console.log(`NOTE: for stage ${a.stage} the S5-style bars below (selectionOnBytes, selectionOnForm) are not the registered bars. tools/fold/verdict.ts applies the registered selection bar for s9 and the mixing bar for s6 to this command's --json output; the Amendment 8 selection bar for s6 to s8 has no script (no such prediction reached a gate).`);
  const control = CONTROL[a.stage] ?? undefined;
  const o = evaluateS5(read, seeds, steps, { stage: a.stage, control });
  out = o;
  for (const s of seeds) {
    const p = o.perSeed[s] as Record<string, (Run & { end: Record<string, number | null>; distinct: number; bytes: Record<string, number[] | null>; founders: Founders }) | null>;
    console.log(`seed ${s}`);
    for (const k of ["live", "neutral", ...(control ? [control] : [])]) {
      runLine(k, p[k]);
      const r = p[k];
      if (!r) continue;
      console.log(`  ${"".padEnd(8)} end: bodies ${r.end.bodies} (non-empty ${r.end.nonEmpty}), empty share ${f2(r.end.emptyShare)}, median Eraw ${f3(r.end.Eraw)} hairs ${f3(r.end.hairs)} D ${f3(r.end.D)}; distinct byte vectors (16 levels) ${r.distinct}; turnover ${r.turnover.map((t) => `${t.divisions}/${t.deaths}`).join(" ")} (div/deaths per 10k)`);
      console.log(`  ${"".padEnd(8)} byte means       ` + [0, 1, 2, 3, 4, 5, 6, 7].map((b) => String(b).padStart(8)).join(""));
      for (const [lab, v] of [["first between", r.bytes.founder], ["first weighted", r.bytes.firstWeighted], ["last between", r.bytes.endBetween], ["last weighted", r.bytes.endWeighted]] as const) console.log(`  ${"".padEnd(8)}   ${lab.padEnd(15)}` + (v ? v.map((x) => x.toFixed(2).padStart(8)).join("") : "   -"));
      const fo = r.founders, pc = (x: { founder: number; share: number } | null) => x ? `${(100 * x.share).toFixed(1)}% (founder ${x.founder})` : "-";
      console.log(`  ${"".padEnd(8)} founders: ${fo.withLiving} of ${fo.founders} have living descendants (${fo.withNonEmpty} non-empty); largest founder's share of ${fo.bodies} bodies ${pc(fo.topByBodies)}, of ${fo.beads} wall beads ${pc(fo.topByBeads)}; unattributed ${fo.unattributedBodies} bodies / ${fo.unattributedBeads} beads; merges ${r.merges} (not followed)`);
      console.log(`  ${"".padEnd(8)} per founder (start beads: living bodies/beads): ${fo.perFounder.map((f) => `${f.founder}(${f.startBeads}): ${f.bodies}/${f.beads}`).join(" ")}`);
    }
  }
  console.log("byte shifts (between-body, end minus founder), per seed: live | neutral | max |marker| (live); verdict");
  for (const r of o.byteRows) {
    const cells = r.table.map((t) => `${f2(t.live as number | null)}|${f2(t.neutral as number | null)}|${t.markers.some((m) => m == null) ? "-" : f2(Math.max(...t.markers.map((m) => Math.abs(m as number))))}`);
    const role = r.counts ? "read" : r.byte === 0 ? "wall, never counts" : "marker";
    console.log(`  byte ${r.byte} (${role})`.padEnd(30) + cells.map((c) => c.padEnd(22)).join("") + `${r.counts ? r.verdict : "-"}${r.sign ? ` sign ${r.sign > 0 ? "+" : "-"}` : ""} ${bools(r.perSeed)}`);
  }
  for (const r of o.formRows) console.log(`  form ${r.measure.padEnd(6)} live - neutral ${r.diffs.map((x) => f3(x)).join(" ")}  ${r.verdict}${r.sign ? ` sign ${r.sign > 0 ? "+" : "-"}` : ""} ${bools(r.perSeed)}`);
  const e = o.emptyRings;
  console.log(`empty rings at the end: live ${e.live.map(f2).join(" ")} | neutral ${e.neutral.map(f2).join(" ")}; live pooled ${f2(e.livePooled)}${e.stripped ? "  SELECTION STRIPPED THE BODIES" : ""}; over half per live seed ${bools(e.strippedPerSeed)}`);
  const b = o.bars;
  console.log(`persistence       ${b.persistence.verdict}  live ${b.persistence.live.verdict} ${bools(b.persistence.live.perSeed)} neutral ${b.persistence.neutral.verdict} ${bools(b.persistence.neutral.perSeed)} (non-empty body at the end, 3 of 4, each arm)`);
  console.log(`selectionOnBytes  ${b.selectionOnBytes.verdict}  bytes ${JSON.stringify(b.selectionOnBytes.bytes)} (need 2 of bytes 1-5)`);
  console.log(`selectionOnForm   ${b.selectionOnForm.verdict}  ${JSON.stringify(b.selectionOnForm.measures)} (need 1 of Eraw, hairs, D)`);
  console.log(`ledger            ${b.ledger.verdict}`);
  for (const pf of o.pairedFounders) pairedBlock(pf);
  mixingBlock(o.mixing);
} else throw new Error(`unknown stage ${a.stage} (s4, s5, s6 or s7)`);
if ((out.missing as string[]).length) console.log(`missing: ${(out.missing as string[]).join(", ")}`);
if ((out.duplicates as number[]).length) console.log(`duplicate seeds: ${(out.duplicates as number[]).join(", ")} (every bar INCOMPLETE)`);
for (const x of out.incomplete as string[]) console.log(`incomplete: ${x}`);
for (const x of (out.formIncomplete as string[] | undefined) ?? []) console.log(`incomplete for form: ${x}`);
if (a.json) Deno.writeTextFileSync(a.json, JSON.stringify(out, null, 1));
