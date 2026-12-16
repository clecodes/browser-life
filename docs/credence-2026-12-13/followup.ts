import { deepStrictEqual, strictEqual } from "node:assert/strict";
import {
  regimes,
  ROUNDS,
  train,
} from "../../apps/lab/src/credence/population.ts";
import { report } from "./report.ts";

function read(path: string): Parameters<typeof report>[0] {
  return Deno.readTextFileSync(path).trim().split("\n").map((line) =>
    JSON.parse(line)
  );
}

function compare(primary: string, restricted: string) {
  const all = read(primary), founders = read(restricted);
  const paired = report(all, founders), second = report(founders);
  // The estimator's second slot takes a matched archive without a transplant.
  // Here it is another active training run, so relabel it and reverse the
  // direction of the paired interval for restricted minus original.
  const { active, drift, difference } = paired.recheck!;
  deepStrictEqual(active, paired.functional.net.interaction);
  deepStrictEqual(drift, second.functional.net.interaction);
  const negate = (x: number | null) => x === null ? null : -x;
  const counts = (summary: typeof paired, env: typeof regimes[number]) => ({
    migrants: summary.exposure[env].migrants,
    rescues: summary.passages[env].reduce((n, p) => n + p.rescues, 0),
  });
  const eligibility = Object.fromEntries(regimes.map((env) => {
    for (const [i, row] of founders.entries()) {
      strictEqual(row.id, all[i].id);
      strictEqual(row[env].length, ROUNDS);
      for (const p of row[env]) {
        strictEqual(
          p.sourced,
          p.rescued ? 0 : p.pool.active.reduce((a, b) => a + b, 0),
        );
        strictEqual(p.rescued, p.sourced === 0);
      }
      // The first tank must have identical behaviour before bank sampling.
      const first = (r: typeof row) => ({
        ...r[env][0],
        pool: undefined,
        rescued: undefined,
      });
      deepStrictEqual(first(row), first(all[i]));
    }
    return [env, {
      original: counts(paired, env),
      restricted: counts(second, env),
    }];
  }));
  return {
    n: paired.n,
    start: paired.start,
    last: paired.last,
    eligibility,
    original: active,
    restricted: drift,
    change: {
      mean: negate(difference.mean),
      low: negate(difference.high),
      high: negate(difference.low),
    },
  };
}

const [first, last, restricted] = Deno.args,
  lo = Number(first),
  hi = Number(last);
if (first === "compare" && Deno.args.length === 3) {
  console.log(JSON.stringify(compare(last, restricted), null, 2));
} else {
  if (
    Deno.args.length !== 2 || !Number.isSafeInteger(lo) ||
    !Number.isSafeInteger(hi) || lo < 1 || hi < lo || hi > 99999
  ) {
    throw Error(
      "followup.ts firstPopulation lastPopulation | compare populations.jsonl followup.jsonl",
    );
  }
  for (let id = lo; id <= hi; id++) {
    const steady = train(id, "steady", false, true).rows;
    const shifting = train(id, "shifting", false, true).rows;
    console.log(JSON.stringify({ id, steady, shifting }));
  }
}
