// deno run --allow-read --no-lock docs/programme/rounds/10/pooled.ts
import { report, type Row } from "../../stats.ts";
import { spec } from "../../../../apps/lab/src/programme/rounds/10.ts";
const rows: Row[] = Deno.readTextFileSync(
  new URL("./panel.jsonl", import.meta.url),
).trim().split("\n").map((x) => JSON.parse(x));
const sums = report(spec, rows);
if (!sums.complete) throw Error("incomplete panel");
// Histories and release cohort sizes must be identical before the intervention.
for (const { arms } of rows) {
  for (const start of [0, 4]) {
    const base = arms[spec.arms[start]];
    for (const k in base) {
      if (
        k.startsWith("early_") || k === "before" || k.startsWith("preParents")
      ) {
        for (
          const arm of spec.arms.slice(start + 1, start + 4)
        ) if (arms[arm][k] !== base[k]) throw Error("Fork mismatch " + k);
      }
    }
  }
}
let state = 1909;
function draw() {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return Math.floor((state >>> 0) * rows.length / 2 ** 32);
}
const pulls = Array.from(
  { length: 10000 },
  () => Array.from({ length: rows.length }, draw),
);
function summary(reps: number[]) {
  if (!reps.every(Number.isFinite)) return "unsupported";
  const value = reps[0], samples = reps.slice(1).sort((a, b) => a - b);
  return [value, samples[249], samples[9749]].map((v) =>
    Number(v.toPrecision(5))
  ).join(" ");
}
for (const cohort of ["pre", "post"]) {
  console.log("\n## " + cohort + " cohort\n");
  const estimates = new Map<string, number[][]>();
  console.log(
    "|Water|Alt, repeat parents|Worlds with each|Kids|Grandchildren|Intact ticks|Worlds with kids, grandkids|",
  );
  console.log("|---|---|---|---|---|---|---|");
  for (const arm of spec.arms) {
    const bank = rows.map((r) =>
      ["Parents", "Kids", "Grand", "Ticks"].flatMap((m) =>
        ["Alt", "Rep"].map((c) => r.arms[arm][cohort + m + c])
      )
    );
    const values = [rows.map((_, i) => i), ...pulls].map((indices, run) => {
      const totals = new Float64Array(8);
      for (const i of indices) {
        for (let j = 0; j < 8; j++) totals[j] += bank[i][j];
      }
      const [a, b, c, d, e, f, g, h] = totals;
      if (!run) {
        const count = (j: number) => bank.filter((row) => row[j] > 0).length;
        console.log(
          "|" +
            [
              arm,
              [a, b],
              [count(0), count(1)],
              [c, d],
              [e, f],
              [g, h],
              [2, 4].map((j) => bank.filter((r) => r[j] + r[j + 1] > 0).length),
            ].join("|") + "|",
        );
      }
      return [
        c / a - d / b,
        e / a - f / b,
        1000 * (c / g - d / h),
        (c + d) / rows.length,
      ];
    });
    estimates.set(arm, values);
  }
  console.log(
    "\nEach cell gives the point estimate followed by the lower and upper paired 95% limits. Rates are pooled alternating minus repeat. Final column is direct children per world across classes.\n",
  );
  console.log(
    "|Water or contrast|Child gap|Grandchild gap|Child gap per 1,000 ticks|All children|\n|---|---|---|---|---|",
  );
  for (const [a, b] of [...spec.arms.map((a) => [a]), ...spec.contrasts]) {
    const x = estimates.get(a)!, y = estimates.get(b);
    console.log(
      "|" + [
        b ? a + " minus " + b : a,
        ...[0, 1, 2, 3].map((k) =>
          summary(x.map((row, i) => row[k] - (y ? y[i][k] : 0)))
        ),
      ].join("|") + "|",
    );
  }
}
