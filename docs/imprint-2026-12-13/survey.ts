import { measure, Study } from "../../apps/lab/src/imprint/study.ts";
import {
  type Series,
  series,
  settings,
} from "../../apps/lab/src/imprint/series.ts";
const [arg, start, end] = Deno.args, lo = Number(start), hi = Number(end);
if (
  !Object.hasOwn(series, arg) || !Number.isSafeInteger(lo) ||
  !Number.isSafeInteger(hi) || lo < 1 || hi < lo
) {
  throw Error("survey.ts main|fork|relearn|sensitivity firstSeed lastSeed");
}
const group = arg as Series;
for (let seed = lo; seed <= hi; seed++) {
  const arms = Object.fromEntries(
    series[group].map(
      (name) => [name, measure(new Study(settings(group, name, seed)).run())],
    ),
  );
  console.log(JSON.stringify({ series: group, seed, arms }));
}
