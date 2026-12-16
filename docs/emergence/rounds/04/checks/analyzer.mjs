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
// Sol's third pass: a seed written as text, and lines that lack what they owe.
const one = (f) => rows.findIndex(f);
const change = (i, f) => rows.map((x, j) => (j === i ? f(copy(x)) : x));
r = analyze(change(one((x) => x.job === "run" && x.arm === "scramble"), (x) => ({ ...x, seed: String(x.seed) })));
check("a seed written as text is refused", r.code === 1 && !r.out && r.err.includes("wrong type"), r.out + r.err);
r = analyze(change(one((x) => x.job === "run" && x.arm === "veer"), (x) => ({ ...x, lists: {} })));
check("a run without its lists of bodies is refused", r.code === 1 && !r.out && r.err.includes("lists other bodies"), r.out + r.err);
r = analyze(change(one((x) => x.job === "garden"), (x) => ({ ...x, track: [x.track[0], x.track[x.track.length - 1]] })));
check("a garden with two counts where more are owed is refused", r.code === 1 && !r.out && r.err.includes("does not hold"), r.out + r.err);
r = analyze(change(one((x) => x.job === "deaf"), (x) => ({ ...x, parent: undefined })));
check("a copy that names no parent is refused", r.code === 1 && !r.out && r.err.includes("was not copied"), r.out + r.err);
r = analyze(change(one((x) => x.job === "garden" && x.kind === "hunters"), (x) => ({ ...x, parent: "00000000" })));
check("a garden from another tank is refused", r.code === 1 && !r.out && r.err.includes("was not copied"), r.out + r.err);
// Whole panels of an unusual shape must be accepted. None of these arose in
// a rehearsal, so each is made here from one seed's lines.
const S0 = seeds[0];
const mid = rows.find((x) => x.job === "run").mid;
const klass = (b) => +(b[0] > 0);
// The `veer` tank died out before the copy day: no copies but an empty still one.
r = analyze(
  rows
    .filter((x) => !(x.seed === S0 && (x.job === "deaf" || x.job === "garden")))
    .map((x) => {
      if (x.seed !== S0) return x;
      const y = copy(x);
      if (y.job === "run" && y.arm === "veer") {
        y.extinct = 960 * 10;
        y.daily = y.daily.map((d, i) => (i >= 10 ? [0, 0, 0] : d));
        for (const day of Object.keys(y.lists)) y.lists[day] = [];
      }
      if (y.job === "tested") Object.assign(y, { testable: false, veer: [0, 0] });
      if (y.job === "still") Object.assign(y, { parent: "", daily: y.daily.map(() => [0, 0, 0]) });
      return y;
    }),
);
check("a panel with a `veer` tank empty before the copy day is scored", r.code === 0, r.err);
// A living tank short of 20 large-mouthed bodies: deafened copies, no gardens.
r = analyze(
  rows
    .filter((x) => !(x.seed === S0 && x.job === "garden"))
    .map((x) => {
      if (x.seed !== S0) return x;
      const y = copy(x);
      let now;
      if (y.job === "run" && y.arm === "veer") {
        let kept = 0;
        y.lists[mid] = y.lists[mid].filter((b) => klass(b) === 0 || kept++ < 5);
        y.daily[mid - 1] = [0, 1, 2].map((t) => y.lists[mid].filter((b) => b[0] === t).length);
      }
      const veer = rows.find((q) => q.job === "run" && q.arm === "veer" && q.seed === S0);
      let large = 0;
      now = [veer.lists[mid].filter((b) => klass(b) === 0).length, veer.lists[mid].filter((b) => klass(b) === 1 && large++ < 5).length];
      if (y.job === "tested") Object.assign(y, { testable: false, veer: now });
      if (y.job === "deaf") y.start = now;
      return y;
    }),
);
check("a panel with a tank too thin for gardens is scored", r.code === 0, r.err);
// A `no-prey` tank holding one small-mouthed body: no unhunted garden.
r = analyze(
  rows
    .filter((x) => !(x.seed === S0 && x.job === "garden" && x.kind === "unhunted"))
    .map((x) => {
      if (x.seed !== S0) return x;
      const y = copy(x);
      if (y.job === "run" && y.arm === "no-prey") {
        y.lists[mid] = [y.lists[mid].find((b) => b[0] === 0)];
        y.daily[mid - 1] = [1, 0, 0];
      }
      if (y.job === "tested") y.unhunted = [1, 0];
      return y;
    }),
);
check("a panel with a `no-prey` tank of one body is scored", r.code === 0, r.err);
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
