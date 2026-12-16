/** Pack actual founder rules into a compact offline replay catalogue. */
import { report } from "./report.ts";
const rows = Deno.readTextFileSync(
  new URL("populations.jsonl", import.meta.url),
).trim().split("\n").map((line) => JSON.parse(line));
const { n, start, last } = report(rows);
if (n !== 128 || start !== 11001 || last !== 11128) {
  throw Error("Incomplete population bank");
}
type Pass = {
  genes: number[];
  shadows: number[];
  rims: number;
  correct: number;
  predictions: number;
  paid: number;
};
function pack(rounds: Pass[]) {
  return rounds.map((p) => ({
    rules: [...p.genes, ...p.shadows].map((g) => g.toString(16)).join(""),
    rims: p.rims,
    correct: p.correct,
    predictions: p.predictions,
    paid: p.paid,
  }));
}
console.log(
  JSON.stringify(
    rows.map((p) => ({
      id: p.id,
      steady: pack(p.steady),
      shifting: pack(p.shifting),
    })),
  ),
);
