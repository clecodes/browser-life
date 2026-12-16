// deno run --no-lock --allow-read=. report.ts archive.jsonl
// The same draw always selects whole worlds, preserving all paired comparisons.
const contrasts = {
  main: [
    "copy-erase",
    "copy-negate",
    "copy-blank",
    "erase-blank",
    "evolve-neutral",
    "freeCopy-freeErase",
  ],
  fork: ["stable-stableErase", "reverse-reverseErase", "noise-noiseErase"],
  relearn: [
    "copy-erase",
    "copy-frozen",
    "erase-frozenErase",
    "frozen-frozenErase",
  ],
  sensitivity: ["fast-fastErase", "phase-phaseErase"],
};
const outcomes = [
  "rims",
  "strict",
  "events",
  "joint",
  "founders",
  "paid",
  "spent",
  "lost",
];
const ratios = {
  firstAccuracy: ["correct", "first"],
  zeroAccuracy: ["zero", "first"],
  retention: ["carriers", "first"],
  dueAccuracy: ["dueCorrect", "due"],
  before: ["before", "pairs"],
  after: ["after", "pairs"],
  afterZero: ["afterZero", "pairs"],
  early: ["earlyCorrect", "early"],
  late: ["lateCorrect", "late"],
  changed: ["changed", "pivotal"],
  oneUpdate: ["oneUpdate", "first"],
  threeUpdates: ["threeUpdates", "first"],
  youngSent: ["youngSent", "sent"],
};
type Score = { [key: string]: number | number[][]; depth: number[][] };
type Row = {
  series: keyof typeof contrasts;
  seed: number;
  arms: Record<string, Score>;
};
const round = (x: number) => Number.isFinite(x) ? +x.toFixed(7) : null;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// Index zero holds the observed statistic. The remaining 10,000 entries are
// deterministic percentile draws following the Undertow convention.
function resamples(n: number) {
  let state = 1909;
  const draws = [Uint32Array.from({ length: n }, (_, i) => i)];
  for (let j = 0; j < 10000; j++) {
    const draw = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      draw[i] = Math.floor((state >>> 0) * n / 4294967296);
    }
    draws.push(draw);
  }
  return draws;
}
type Metric = Float64Array;
const diff = (a: Metric, b: Metric) => a.map((x, i) => x - b[i]);
function interval(values: Metric) {
  // Never discard a draw with no eligible observations.
  const ok = values.every(Number.isFinite);
  const ordered = ok ? values.slice(1).sort() : null;
  return {
    mean: round(values[0]),
    low: ordered ? round(ordered[249]) : null,
    high: ordered ? round(ordered[9749]) : null,
  };
}

export function report(rows: Row[]) {
  const n = rows.length;
  if (!n || !Object.hasOwn(contrasts, rows[0].series)) {
    throw Error("Need a known nonempty series");
  }
  const { series, seed: start } = rows[0];
  const comparisons = contrasts[series];
  const names = Array.from(new Set(comparisons.flatMap((x) => x.split("-"))))
    .sort();
  const needed = [...outcomes, ...Object.values(ratios).flat()];
  for (const [i, r] of rows.entries()) {
    if (
      !Number.isSafeInteger(r.seed) || r.seed !== start + i ||
      r.series !== series ||
      Object.keys(r.arms).sort().join() !== names.join()
    ) throw Error("Expect one series with consecutive seeds and complete arms");
    for (const [name, s] of Object.entries(r.arms)) {
      const count = (v: unknown) =>
        typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
      if (
        !needed.every((k) => count(s[k])) ||
        Object.values(ratios).some(([a, b]) => s[a] > s[b]) ||
        s.strict > s.rims || s.joint > s.events || s.founders > s.rims ||
        !Array.isArray(s.depth) || s.depth.length !== 10 ||
        s.depth.some((d) =>
          d.length !== 2 || !d.every(count) || d[1] > 6 * d[0]
        )
      ) throw Error("Invalid score at seed " + r.seed + " in " + name);
    }
  }

  const draws = resamples(n);
  // Pooled ratios use the sum of exposure counts in each draw. Returns
  // always use n as denominator, including worlds with no late discharges.
  function estimate(values: number[], counts?: number[]): Metric {
    const out = new Float64Array(draws.length);
    for (let j = 0; j < draws.length; j++) {
      const draw = draws[j];
      let total = 0, denom = 0;
      for (let k = 0; k < n; k++) {
        const i = draw[k];
        total += values[i];
        if (counts) denom += counts[i];
      }
      out[j] = total / (counts ? denom : n);
    }
    return out;
  }
  const totals: Record<string, Score> = {};
  const rates: Record<string, Record<string, number | null>> = {};
  const within: Record<string, Record<string, ReturnType<typeof interval>>> =
    {};
  const stats: Record<string, Record<string, Metric>> = {};
  for (const name of names) {
    const arm = rows.map((r) => r.arms[name]);
    const field = (k: string) => arm.map((s) => s[k] as number);
    const total: Score = {
      depth: Array.from(
        { length: 10 },
        (_, d) => [0, 1].map((j) => sum(arm.map((s) => s.depth[d][j]))),
      ),
    };
    for (const s of arm) {
      for (const [k, v] of Object.entries(s)) {
        if (typeof v === "number") total[k] = Number(total[k] ?? 0) + v;
      }
    }
    total.zeroWorlds = arm.filter((s) => !s.rims).length;
    total.per100 = Number(total.rims) * 100 / (n * 48);
    totals[name] = total;
    const m: Record<string, Metric> = {};
    for (const k of outcomes) m[k] = estimate(field(k));
    for (const [key, [a, b]] of Object.entries(ratios)) {
      m[key] = estimate(field(a), field(b));
    }
    rates[name] = Object.fromEntries(
      Object.keys(ratios).map((k) => [k, round(m[k][0])]),
    );
    // Same observation, same link. These comparisons never substitute the
    // potentially different population in another arm.
    m.firstGain = diff(m.firstAccuracy, m.zeroAccuracy);
    m.lifeGain = diff(m.after, m.before);
    m.secondGain = diff(m.after, m.afterZero);
    m.recovery = diff(m.late, m.early);
    within[name] = Object.fromEntries(
      ["firstGain", "lifeGain", "secondGain", "recovery"].map(
        (k) => [k, interval(m[k])],
      ),
    );
    stats[name] = m;
  }
  const effects = Object.fromEntries(comparisons.map((c) => {
    const [a, b] = c.split("-");
    const delta = rows.map((r) =>
      Number(r.arms[a].rims) - Number(r.arms[b].rims)
    );
    const win = delta.filter((d) => d > 0).length,
      loss = delta.filter((d) => d < 0).length;
    const fields = [...outcomes, "firstAccuracy", "firstGain", "recovery"];
    return [
      c,
      Object.fromEntries(fields.map((k) => {
        const value = interval(diff(stats[a][k], stats[b][k]));
        return [
          k,
          k === "rims" ? { ...value, win, tie: n - win - loss, loss } : value,
        ];
      })),
    ];
  }));
  function selection(first: number) {
    // Each depth contributes 1/3 regardless of surviving population size.
    const fraction = (arm: string) => {
      const out = new Float64Array(draws.length);
      for (let i = first; i < first + 3; i++) {
        const depth = rows.map((r) => r.arms[arm].depth[i]);
        const rate = estimate(
          depth.map((d) => d[1]),
          depth.map((d) => d[0] * 6),
        );
        for (let j = 0; j < out.length; j++) out[j] += rate[j] / 3;
      }
      return out;
    };
    const x = fraction("evolve"), y = fraction("neutral");
    return {
      first,
      evolve: round(x[0]),
      neutral: round(y[0]),
      ...interval(diff(x, y)),
    };
  }
  const interaction = (k: string) =>
    interval(diff(
      diff(stats.stable[k], stats.stableErase[k]),
      diff(stats.reverse[k], stats.reverseErase[k]),
    ));
  return {
    series,
    n,
    start,
    last: rows[n - 1].seed,
    totals,
    rates,
    within,
    effects,
    selection: series === "main" ? [selection(4), selection(7)] : undefined,
    information: series === "fork"
      ? interval(diff(stats.stable.firstGain, stats.reverse.firstGain))
      : undefined,
    forkInteraction: series === "fork"
      ? {
        firstAccuracy: interaction("firstAccuracy"),
        rims: interaction("rims"),
      }
      : undefined,
  };
}
if (import.meta.main) {
  if (Deno.args.length !== 1) throw Error("Supply one archive path");
  const rows = Deno.readTextFileSync(Deno.args[0]).trim().split("\n").filter(
    Boolean,
  ).map((s) => JSON.parse(s) as Row);
  console.log(JSON.stringify(report(rows)));
}
