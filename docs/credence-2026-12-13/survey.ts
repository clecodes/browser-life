import { population } from "../../apps/lab/src/credence/population.ts";
const [kind, first, last] = Deno.args, lo = Number(first), hi = Number(last);
if (
  !["active", "null"].includes(kind) || !Number.isSafeInteger(lo) ||
  !Number.isSafeInteger(hi) || lo < 1 || hi < lo || hi > 99999
) throw Error("survey.ts active|null firstPopulation lastPopulation");
for (let id = lo; id <= hi; id++) {
  console.log(JSON.stringify(population(id, kind === "null")));
}
