// deno run --allow-read --no-lock docs/programme/run-panel.ts 02 [first last] > panel.jsonl
import { observe } from "../../apps/lab/src/programme/measure.ts";
import { checkRow, loadSpec } from "./stats.ts";

if (Deno.args.length !== 1 && Deno.args.length !== 3) {
  throw Error("Expected a round number and optional inclusive seed range");
}
const [round, a, b] = Deno.args;
const spec = await loadSpec<Parameters<typeof observe>[0]>(round);
const first = Number(a ?? spec.first),
  last = Number(b ?? (spec.first + spec.n - 1));
if (
  !Number.isSafeInteger(first) || first < 1 || !Number.isSafeInteger(last) ||
  last < first
) {
  throw Error("Invalid seed range");
}

let metrics: string[] | undefined;
for (let seed = first; seed <= last; seed++) {
  const arms = Object.fromEntries(
    spec.arms.map((arm) => [arm, observe(spec, seed, arm)]),
  );
  const row = { seed, arms };
  metrics = checkRow(spec, row, seed, metrics);
  console.log(JSON.stringify(row));
}
