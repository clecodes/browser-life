// Fold world: the registered phase-2 bars (BARS Amendments 8 to 10), applied to an evo.ts JSON. evo.ts prints the
// S5-style bars for stages s6 to s9 as well; those are NOT the registered bars for those stages. This is.
//
//   deno run -A --no-lock tools/fold/verdict.ts --json <evo json> --bar selection --byte 2 --sign neg
//   deno run -A --no-lock tools/fold/verdict.ts --json <evo json> --bar mixing
//
// selection (Amendments 9, 10; live against the neutral twin, no control arm): pooled paired-founder correlation for
// the byte has the predicted sign, magnitude >= 0.30, p <= 0.01; the sign holds on >= 3 of 4 seeds; the twin alone is
// under half the size or not significant at 0.05; neither marker byte (6, 7) reaches 0.30 with p <= 0.01. The
// wall-bead version is reported with the 0.15 wording rule. Stage s9 only, seeds exactly 1,2,3,4 or 21,22,23,24.
// mixing (Amendment 8, S6): mixing index at the end, live minus still, > 0 on every seed and >= 0.10 on the mean.
// Stage s6 only, seeds exactly 1,2,3,4. Note: evo-stats computes the index over non-empty bodies only.
// Both refuse a file with duplicate or incomplete runs, a failed ledger, the wrong length (100,000 steps), or a
// step-0 genotype mismatch between the arms. Amendment 8's selection bar for s6 to s8 is not scored here.
import { parseArgs } from "jsr:@std/cli@1/parse-args";
const a = parseArgs(Deno.args, { string: ["json", "bar", "byte", "sign"] });
const d = JSON.parse(Deno.readTextFileSync(a.json!));
const fail = (m: string): never => { console.error(m + "; nothing scored"); Deno.exit(3); };
const cohort = (ok: number[][]) => ok.some((c) => c.length === d.seeds.length && c.every((s, i) => d.seeds[i] === s));
if (!Array.isArray(d.seeds) || d.duplicates?.length || d.incomplete?.length) fail("duplicate or incomplete runs");
if (d.steps !== 100000) fail("registered length is 100,000 steps");
if (d.bars?.ledger?.verdict !== "PASS") fail("the ledger requirement did not pass");
const same = (x: number[], y: number[]) => x.length === y.length && x.every((v, i) => v === y[i]);
const f = (x: number) => x.toFixed(3);
if (a.bar === "selection") {
  if (d.stage !== "s9" || !cohort([[1, 2, 3, 4], [21, 22, 23, 24]])) fail("selection is registered for stage s9 on seeds 1-4 or 21-24");
  if (d.missing?.length) fail("missing runs");
  if (a.sign !== "neg" && a.sign !== "pos") fail("--sign neg|pos");
  const k = Number(a.byte), sgn = a.sign === "neg" ? -1 : 1;
  if (!Number.isInteger(k) || k < 0 || k > 5) fail("--byte 0..5");
  const pf = d.pairedFounders.find((p: { a: string; b: string }) => p.a === "live" && p.b === "neutral");
  if (!pf || !pf.complete || pf.skipped.length || pf.notes.length || !same(pf.seeds, d.seeds) || pf.bodies.perSeed.length !== 4) fail("live-vs-neutral paired founders missing, incomplete, mismatched at step 0 or with skipped seeds");
  const B = pf.bodies, W = pf.beads, rho = B.pooled.diff[k], p = B.p.diff[k];
  const perSeed = B.perSeed.map((s: { diff: number[] }) => s.diff[k] * sgn > 0);
  const twin = B.pooled.b[k], twinP = B.p.b[k];
  const parts = {
    pooled: rho * sgn >= 0.30 && p <= 0.01,
    seeds: perSeed.filter(Boolean).length >= 3,
    twinQuiet: Math.abs(twin) < Math.abs(rho) / 2 || twinP > 0.05,
    markersQuiet: [6, 7].every((m) => !(Math.abs(B.pooled.diff[m]) >= 0.30 && B.p.diff[m] <= 0.01)),
  };
  const pass = Object.values(parts).every(Boolean), beads = W.pooled.diff[k];
  console.log(`byte ${k}, predicted ${a.sign}: pooled ${f(rho)} (p ${f(p)}); by seed ${B.perSeed.map((s: { diff: number[] }) => f(s.diff[k])).join(" ")}; twin alone ${f(twin)} (p ${f(twinP)}); markers ${f(B.pooled.diff[6])} (p ${f(B.p.diff[6])}), ${f(B.pooled.diff[7])} (p ${f(B.p.diff[7])}); wall beads ${f(beads)}`);
  console.log(`parts ${JSON.stringify(parts)}`);
  console.log(`selection  ${pass ? "PASS" : "FAIL"}   wording: ${beads * sgn >= 0.15 ? "holds on wall beads too" : "bodies only (more, smaller bodies)"}`);
} else if (a.bar === "mixing") {
  if (d.stage !== "s6" || !cohort([[1, 2, 3, 4]])) fail("mixing is registered for stage s6 on seeds 1-4");
  if (d.mixing?.mechanism !== "live" || d.mixing?.control !== "still") fail("mixing compares live with still");
  if ((d.missing ?? []).some((m: string) => !m.startsWith("neutral "))) fail("missing live or still runs");
  const c = d.mixing.compare;
  if (!c || c.length !== 4 || !same(c.map((x: { seed: number }) => x.seed), d.seeds) || c.some((x: { complete: boolean; end: { mixing: number } | null }) => !x.complete || !Number.isFinite(x.end?.mixing))) fail("mixing comparison missing or incomplete");
  const diffs = c.map((x: { end: { mixing: number } }) => x.end.mixing), mean = diffs.reduce((s: number, x: number) => s + x, 0) / diffs.length;
  const pass = diffs.every((x: number) => x > 0) && mean >= 0.10;
  console.log(`mixing at the end, ${d.mixing.mechanism} minus ${d.mixing.control}: ${diffs.map(f).join(" ")}; mean ${f(mean)}`);
  console.log(`mixing  ${pass ? "PASS" : "FAIL"}`);
} else fail("--bar selection|mixing");
