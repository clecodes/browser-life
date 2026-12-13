import { trialRow } from "./survey.ts";
type Row = ReturnType<typeof trialRow>;
type Run = Row["runs"][string];
type Field = Exclude<keyof Run, "depth">;
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const round = (x: number) => +x.toFixed(6);
const nboot = 10000;

// Same integer draw indices for both sides of each seed comparison.
// The fixed xorshift stream here has no role in physical trajectories.
function draws(n: number) {
  let seed = 1909;
  return Array.from({ length: nboot }, () =>
    Uint32Array.from({ length: n }, () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return Math.floor(((seed >>> 0) / 4294967296) * n);
    }),
  );
}

function summary(mean: number, v: number[]) {
  v.sort((a, b) => a - b);
  return { mean: round(mean), low: round(v[249]), high: round(v[9749]) };
}
function signs(won: number, lost: number) {
  const n = won + lost,
    mid = Math.floor(n / 2),
    tail = Math.min(won, lost);
  if (tail === mid) return 1;
  // Relative masses from the mode keep the sum stable for large ensembles.
  let total = 0,
    prob = 0,
    weight = 1;
  for (let k = mid; k >= 0; k--) {
    const mass = (2 * k === n ? 1 : 2) * weight;
    total += mass;
    if (k <= tail) prob += mass;
    weight *= k / (n - k + 1);
  }
  return prob / total;
}

export function report(rows: Row[]) {
  const n = rows.length;
  const seeds = rows.map((r) => r.seed);
  if (
    !n ||
    new Set(seeds).size !== n ||
    seeds.some((s, i) => s !== seeds[0] + i)
  )
    throw Error("Expected consecutive seeds");
  const names = Object.keys(rows[0].runs);
  const groups = Object.fromEntries(
    names.map((k) => [k, rows.map((r) => r.runs[k])]),
  );
  for (const r of rows) {
    if (Object.keys(r.runs).join() !== names.join())
      throw Error("Arm mismatch");
    for (const m of Object.values(r.runs)) {
      if (
        m.rims < m.events ||
        m.rims < m.strict ||
        m.events < m.joint ||
        m.joins < m.repairs ||
        m.rediscovered < m.survived ||
        m.survived < m.repeats ||
        m.extended > m.extensions ||
        m.cost !== 32 * m.offers ||
        m.exposure < m.broken ||
        m.depth.some(
          ([r, a, p, b, k, c]) => a > 6 * r || b > 6 * p || c > 6 * k,
        )
      )
        throw Error("Invalid counts at " + r.seed);
    }
  }
  const totals = Object.fromEntries(
    names.map((k) => {
      const ms = groups[k];
      const sums = Object.fromEntries(
        (Object.keys(ms[0]) as (keyof Run)[])
          .filter((f): f is Field => f !== "depth")
          .map((f) => [f, sum(ms.map((m) => m[f]))]),
      );
      const present = Object.fromEntries(
        [
          "rims",
          "joint",
          "joins",
          "rediscovered",
          "repairs",
          "survived",
          "repeats",
          "extensions",
          "extended",
          "transmitted",
        ].map((f) => [f, ms.filter((m) => m[f as Field] > 0).length]),
      );
      const depth = ms[0].depth.map((line, i) =>
        line.map((_, j) => sum(ms.map((m) => m.depth[i][j]))),
      );
      return [
        k,
        {
          sums,
          present,
          depth,
          maxDepth: Math.max(...ms.map((m) => m.deepest)),
        },
      ];
    }),
  );
  const samples = draws(n);
  const compare = (a: string, b: string, key: Field) => {
    const delta = groups[a].map((x, i) => x[key] - groups[b][i][key]);
    const win = delta.filter((x) => x > 0).length,
      loss = delta.filter((x) => x < 0).length;
    const means = samples.map(
      (indices) => indices.reduce((s, j) => s + delta[j], 0) / n,
    );
    return {
      ...summary(sum(delta) / n, means),
      win,
      tie: n - win - loss,
      loss,
      sign: signs(win, loss),
    };
  };
  const effects: Record<
    string,
    Record<string, ReturnType<typeof compare>>
  > = {};
  for (const k of names) {
    if (k === "inherit") continue;
    const a = k.endsWith("Off") ? k.slice(0, -3) : "inherit";
    if (
      !groups[a] ||
      (groups[k + "Off"] && a === "inherit" && k !== "independent")
    )
      continue;
    const fields: Field[] = [
      "rims",
      "joint",
      "strict",
      "events",
      "founders",
      "immediate",
    ];
    effects[a + "-" + k] = Object.fromEntries(
      fields.map((key) => [key, compare(a, k, key)]),
    );
  }

  // Equal weight to each generation. Extinct tanks stay in each draw.
  // A missing denominator makes the whole interval unavailable.
  function selection(first: number) {
    function levels(indices: Uint32Array, arm: string) {
      const pop = groups[arm];
      let frequency = 0,
        differential = 0,
        balanced = 0;
      for (let stage = first; stage < first + 3; stage++) {
        let rims = 0,
          bits = 0,
          parents = 0,
          before = 0,
          kids = 0,
          after = 0,
          founders = 0,
          votes = 0;
        for (const i of indices) {
          const d = pop[i].depth[stage];
          rims += d[0];
          bits += d[1];
          parents += d[2];
          before += d[3];
          kids += d[4];
          after += d[5];
          founders += d[6] ?? 0;
          votes += d[7] ?? 0;
        }
        frequency += bits / (6 * rims);
        if (groups.independent) balanced += votes / (6 * founders);
        differential += (after / kids - before / parents) / 6;
      }
      return groups.independent
        ? [frequency / 3, differential / 3, balanced / 3]
        : [frequency / 3, differential / 3];
    }
    function contrast(indices: Uint32Array) {
      const a = levels(indices, "inherit"),
        b = levels(indices, "blocked");
      const basic = [a[0] - b[0], a[1] - b[1]];
      if (!groups.independent) return basic;
      const c = levels(indices, "independent"),
        d = levels(indices, "independentOff");
      return [
        ...basic,
        basic[0] - (c[0] - d[0]),
        a[2] - b[2],
        a[2] - b[2] - (c[2] - d[2]),
      ];
    }
    const all = Uint32Array.from(rows.keys());
    const means = contrast(all),
      boot = samples.map(contrast);
    const interval = (i: number) =>
      boot.every((x) => Number.isFinite(x[i]))
        ? summary(
            means[i],
            boot.map((x) => x[i]),
          )
        : null;
    return {
      first,
      inherit: levels(all, "inherit").map(round),
      blocked: levels(all, "blocked").map(round),
      enrichment: interval(0),
      differential: interval(1),
      ...(groups.independent
        ? {
            interaction: interval(2),
            balanced: interval(3),
            balancedInteraction: interval(4),
          }
        : {}),
    };
  }
  return {
    n,
    start: seeds[0],
    last: seeds.at(-1),
    totals,
    effects,
    selection:
      groups.blocked && groups.inherit ? [selection(4), selection(7)] : [],
  };
}

if (import.meta.main) {
  const rows = Deno.readTextFileSync(Deno.args[0])
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x) as Row);
  console.log(JSON.stringify(report(rows), null, 2));
}
