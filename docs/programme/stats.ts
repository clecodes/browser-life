// deno run --allow-read --no-lock docs/programme/stats.ts 02 panel.jsonl
export type Plan = {
  name: string;
  first: number;
  n: number;
  arms: readonly string[];
  contrasts: readonly (readonly [string, string])[];
};
export type Row = {
  seed: number;
  arms: Record<string, Record<string, number>>;
};

function validatePlan(s: Plan) {
  const arms = new Set(s.arms);
  if (
    !s.name || !Number.isSafeInteger(s.first) || s.first < 1 ||
    !Number.isSafeInteger(s.n) ||
    s.n < 1 || !Number.isSafeInteger(s.first + s.n - 1) ||
    arms.size !== s.arms.length ||
    arms.size < 2 || s.arms.some((a) => typeof a !== "string" || !a.length)
  ) throw Error("Invalid round definition");
  const labels = new Set<string>();
  for (const pair of s.contrasts) {
    const [a, b] = pair;
    if (
      pair.length !== 2 || !arms.has(a) || !arms.has(b) || a === b ||
      labels.has(a + "-" + b)
    ) {
      throw Error("Unknown or ambiguous contrast: " + pair);
    }
    labels.add(a + "-" + b);
  }
  if (!labels.size) throw Error("No comparisons specified");
}

// The simulation also needs its round-specific setup. Analysis reads only the
// design fields above and never calls the simulation or changes a seed bank.
export async function loadSpec<T extends Plan = Plan>(round: string) {
  if (!/^\d{1,2}$/.test(round)) throw Error("Expected a round number");
  const url = new URL(
    "../../apps/lab/src/programme/rounds/" + round.padStart(2, "0") + ".ts",
    import.meta.url,
  );
  const { spec } = await import(url.href) as { spec: T };
  validatePlan(spec);
  return spec;
}

export function checkRow(s: Plan, row: Row, expected: number, keys?: string[]) {
  if (
    row.seed !== expected || !Number.isSafeInteger(row.seed) || row.seed < 1
  ) {
    throw Error("Expected consecutive seed " + expected);
  }
  if (Object.keys(row.arms).length !== s.arms.length) {
    throw Error("Incomplete panel at seed " + row.seed);
  }
  const metrics = keys ?? Object.keys(row.arms[s.arms[0]]).sort();
  if (!metrics.length) throw Error("No observables");
  for (const arm of s.arms) {
    const m = row.arms[arm];
    if (
      !Object.hasOwn(row.arms, arm) ||
      Object.keys(m).length !== metrics.length ||
      metrics.some((k) => !Object.hasOwn(m, k) || !Number.isFinite(m[k]))
    ) {
      throw Error("Invalid observables in " + arm + " at seed " + row.seed);
    }
  }
  return metrics;
}

// Reuse the exact same paired seed draws for every contrast and metric.
// Never resample events or individual observations inside a world.
export function bootstrap(n: number) {
  let state = 1909;
  const draws = Uint32Array.from({ length: 10_000 * n }, () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return Math.floor((state >>> 0) * n / 2 ** 32);
  });
  return (delta: number[]) => {
    const sample = new Float64Array(10_000);
    for (let j = 0, k = 0; j < sample.length; j++) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += delta[draws[k++]];
      sample[j] = sum / n;
    }
    sample.sort();
    return {
      mean: mean(delta),
      low: round(sample[249]),
      high: round(sample[9749]),
    };
  };
}

function round(n: number) {
  if (!Number.isFinite(n)) throw Error("Nonfinite estimate");
  return +n.toFixed(9);
}
const mean = (xs: number[]) => round(xs.reduce((s, v) => s + v, 0) / xs.length);
export function report(spec: Plan, rows: Row[]) {
  validatePlan(spec);
  const n = rows.length;
  if (!n) throw Error("No seed rows");
  const first = rows[0].seed, last = rows[n - 1].seed;
  const metrics = checkRow(spec, rows[0], first);
  for (let i = 1; i < n; i++) checkRow(spec, rows[i], first + i, metrics);
  const interval = bootstrap(n);
  const columns = <T>(compute: (metric: string) => T) =>
    Object.fromEntries(metrics.map((k) => [k, compute(k)]));
  const arms = Object.fromEntries(
    spec.arms.map((arm) => [
      arm,
      columns((k) => mean(rows.map((r) => r.arms[arm][k]))),
    ]),
  );
  const effects = Object.fromEntries(
    spec.contrasts.map(([a, b]) => [
      a + "-" + b,
      columns((k) => interval(rows.map((r) => r.arms[a][k] - r.arms[b][k]))),
    ]),
  );
  return {
    n,
    first,
    last,
    complete: first === spec.first && n === spec.n,
    arms,
    effects,
  };
}

if (import.meta.main) {
  if (Deno.args.length !== 2) {
    throw Error("Expected round and panel.jsonl path");
  }
  const [round, file] = Deno.args;
  const spec = await loadSpec(round);
  const lines = Deno.readTextFileSync(file).trim();
  if (!lines) throw Error("Empty panel");
  console.log(
    JSON.stringify(report(
      spec,
      lines.split("\n").map((l) => JSON.parse(l) as Row),
    )),
  );
}
