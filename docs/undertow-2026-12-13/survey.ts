import { measure, Study } from "../../apps/lab/src/undertow/study.ts";
import {
  type Series,
  series,
  settings,
} from "../../apps/lab/src/undertow/series.ts";
const [arg, start, end] = Deno.args, lo = Number(start), hi = Number(end);
if (
  !Object.hasOwn(series, arg) || !Number.isSafeInteger(lo) ||
  !Number.isSafeInteger(hi) || lo < 1 || lo > hi
) throw Error("survey.ts main|fork|transfer firstSeed lastSeed");
const group = arg as Series;
for (let seed = lo; seed <= hi; seed++) {
  const arms = Object.fromEntries(
    series[group].map(
      (name) => [name, measure(new Study(settings(group, name, seed)).run())],
    ),
  );
  console.log(JSON.stringify({ seed, arms }));
}
