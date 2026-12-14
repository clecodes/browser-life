// Does the analysis refuse what is not a whole panel, and does `shadow`
// reaching its bar void the verdicts? Run on a rehearsal's lines:
//   node docs/emergence/rounds/04/checks/analyzer.mjs rehearsal.jsonl
// Each case writes a changed copy beside the file and runs analyze.ts on it.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync } from "node:fs";

const file = process.argv[2];
if (!file) throw Error("Usage: analyzer.mjs rehearsal.jsonl");
const rows = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const seeds = [...new Set(rows.map((r) => r.seed))].sort((a, b) => a - b);
const analyze = (lines) => {
  const tmp = file + ".case";
  writeFileSync(tmp, lines.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const p = spawnSync("deno", ["run", "--no-lock", "--allow-read", "docs/emergence/rounds/04/analyze.ts", tmp], { encoding: "utf8", maxBuffer: 1 << 28 });
  rmSync(tmp);
  return { code: p.status, out: p.stdout, err: p.stderr };
};
// Three copies of every tank under new seed numbers: twelve or more seeds,
// so the bars apply.
const copy = (r) => JSON.parse(JSON.stringify(r));
const wide = [0, 1, 2].flatMap((k) => rows.map((r) => ({ ...copy(r), seed: r.seed + k * 100 })));
const SMALL = 4 + 1; // the column of the weight on smaller bodies in a listed body
const drifted = wide.map((x) => {
  if (x.job !== "run" || x.arm !== "shadow") return x;
  const r = copy(x);
  for (const b of r.lists[r.mid]) if (b[0] > 0) b[SMALL] = 3;
  return r;
});
const row = (out, n) => out.split("\n").find((l) => l.startsWith("| " + n + " |")) ?? "";
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log((ok ? "ok   " : "FAIL ") + name + (ok ? "" : "\n" + detail.slice(0, 600)));
};

let r = analyze(rows);
check("a whole rehearsal is scored and marked as one", r.code === 0 && r.out.includes("A REHEARSAL"), r.err);
r = analyze(rows.filter((x, i) => i !== rows.findIndex((y) => y.job === "run" && y.arm === "scramble")));
check("a missing `scramble` tank is refused", r.code === 1 && !r.out && r.err.includes("run scramble"), r.out + r.err);
r = analyze(rows.map((x) => ({ ...x, rehearsal: false })));
check("rehearsal seeds passed off as the panel are refused", r.code === 1 && !r.out, r.out + r.err);
r = analyze([...rows, { job: "failed", args: "solo gape " + seeds[0], error: "x" }]);
check("a failed job is refused", r.code === 1 && !r.out && r.err.includes("failed"), r.out + r.err);
r = analyze([...rows, rows.find((x) => x.job === "still")]);
check("a line given twice is refused", r.code === 1 && !r.out, r.out + r.err);
r = analyze([...rows, { ...copy(rows.find((x) => x.job === "run")), rehearsal: false }]);
check("rehearsal and panel lines mixed are refused", r.code === 1 && !r.out, r.out + r.err);
r = analyze(rows.filter((x) => !(x.job === "deaf" && x.kind === "none" && x.salt === 2 && x.seed === seeds[0])));
check("a missing untouched copy is refused", r.code === 1 && !r.out, r.out + r.err);
// A living tank whose assays are missing, with its `tested` line changed to
// say it was empty.
r = analyze(rows.filter((x) => !(x.seed === seeds[0] && (x.job === "deaf" || x.job === "garden"))).map((x) => (x.job === "tested" && x.seed === seeds[0] ? { ...x, testable: false, veer: [0, 0] } : x)));
check("a living tank with no assays is refused, whatever its `tested` line says", r.code === 1 && !r.out && r.err.includes("missing: deaf"), r.out + r.err);
r = analyze(rows.map((x) => (x.job === "deaf" && x.seed === seeds[0] && x.salt === 1 ? { ...x, days: 1 } : x)));
check("a deafened copy run for one day is refused", r.code === 1 && !r.out, r.out + r.err);
r = analyze([...rows, ...rows.filter((x) => x.job === "deaf" && x.seed === seeds[0] && x.salt === 1).map((x) => ({ ...x, salt: 4 }))]);
check("a fourth replicate is refused", r.code === 1 && !r.out && r.err.includes("not owed"), r.out + r.err);
r = analyze(wide);
check("three copies of the rehearsal, as " + seeds.length * 3 + " seeds, are scored", r.code === 0, r.err);
const before = [1, 2, 3, 4, 5, 9].map((n) => row(r.out, n));
r = analyze(drifted);
const after = [1, 2, 3, 4, 5, 9].map((n) => row(r.out, n));
check(
  "`shadow` reaching its bar is the first sentence and voids claims 1 to 5 and 9",
  r.code === 0 && r.out.split("\n")[2].includes("`shadow` reached the bar") && after.every((l) => l.includes("void") && !l.includes(": met")) && before.every((l) => l && !l.includes("void")),
  r.out.split("\n").slice(0, 20).join("\n") + r.err,
);
process.exitCode = failed ? 1 : 0;
