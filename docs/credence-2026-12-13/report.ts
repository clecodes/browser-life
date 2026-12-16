// deno run --no-lock --allow-read=. report.ts populations.jsonl [null.jsonl] > summary.json
import { assays } from "../../apps/lab/src/credence/assay.ts";

const waters = ["steady", "shifting"] as const;
type Water = typeof waters[number];
const arms = [
  ...waters,
  "steadySilent",
  "shiftingSilent",
  "copy",
  "local",
  "swift",
] as const;
type Arm = typeof arms[number];
const scores = [
  "rims",
  "strict",
  "events",
  "joint",
  "founders",
  "predictions",
  "correct",
  "missed",
  "paid",
  "mutations",
  "births",
] as const;
type Score = Record<typeof scores[number], number>;
type Source = "active" | "silent";
type Hist = Record<Source, number[]>;
const opportunities = [
  "sourced",
  "observers",
  "twice",
  "six",
  "fading",
  "conflicts",
] as const;
type Exposure = Record<typeof opportunities[number], number>;
type Pass = Score & Exposure & {
  pool: Hist;
  depth: Hist[];
  rescued: boolean;
  seed: number;
  genes: number[];
  shadows: number[];
};
type Population = Record<Water, Pass[]> & {
  id: number;
  garden?: Record<Water, Record<Arm, Score>>;
};
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const round = (n: number) => Number.isFinite(n) ? +n.toFixed(9) : null;
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const scoreOK = (s: Score) =>
  s && scores.every((k) => count(s[k])) &&
  s.correct <= s.predictions && s.strict <= s.rims && s.joint <= s.events &&
  s.events <= s.rims && s.founders <= s.rims;
function histOK(h: Hist) {
  return [h.active, h.silent].every((xs) =>
    xs.length === 16 && xs.every(count)
  ) &&
    sum(h.active) === sum(h.silent);
}
const migrants = (p: Pass) => p.rescued ? 0 : sum(p.pool.active);
function validate(rows: Population[]) {
  const size = rows[0]?.steady.length;
  if (!size) throw Error("No passages");
  for (const [i, r] of rows.entries()) {
    if (!count(r.id) || r.id !== rows[0].id + i) {
      throw Error("Expected consecutive population IDs");
    }
    for (const env of waters) {
      if (
        r[env].length !== size ||
        (r.garden === undefined) !== (rows[0].garden === undefined) ||
        (r.garden !== undefined &&
          !arms.every((k) => scoreOK(r.garden![env][k])))
      ) throw Error("Incomplete treatment panel " + r.id);
      for (const p of r[env]) {
        if (
          !scoreOK(p) || !count(p.seed) || typeof p.rescued !== "boolean" ||
          !histOK(p.pool) || !sum(p.pool.active) || p.depth.length !== 3 ||
          !p.depth.every(histOK) ||
          !opportunities.every((k) => count(p[k])) || p.sourced > migrants(p) ||
          p.twice > p.observers || p.six > p.twice ||
          ![p.genes, p.shadows].every((a) =>
            a.length === 8 && a.every((g) => count(g) && g < 16)
          )
        ) {
          throw Error("Invalid passage " + env + " " + r.id);
        }
      }
    }
  }
  for (const [k, a] of Object.entries(assays)) {
    if (a.length !== 16 || !a.every(Number.isFinite)) {
      throw Error("Invalid assay " + k);
    }
  }
}

function totals(rows: Score[]) {
  const total = Object.fromEntries(
    scores.map((k) => [k, sum(rows.map((r) => r[k]))]),
  ) as Score;
  return {
    ...total,
    zeroWorlds: rows.filter((r) => !r.rims).length,
    per100: round(100 * total.rims / (48 * rows.length)),
    accuracy: round(total.correct / total.predictions),
  };
}

// Entry zero is the observed sample. Every summary sees the same 10,000
// paired whole-population draws, preserving treatments, depths and passages.
function resampling(n: number) {
  let state = 1909;
  const draws = Array.from(
    { length: 10001 },
    (_, j) =>
      Uint32Array.from({ length: n }, (_, i) => {
        if (!j) return i;
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return Math.floor((state >>> 0) * n / 4294967296);
      }),
  );
  return (values: number[], counts?: number[]) =>
    Float64Array.from(draws, (draw) => {
      let num = 0, denom = 0;
      for (let j = 0; j < n; j++) {
        const i = draw[j];
        num += values[i];
        if (counts) denom += counts[i];
      }
      return num / (counts ? denom : n);
    });
}
type Vector = Float64Array;
const subtract = (a: Vector, b: Vector) => a.map((v, i) => v - b[i]);
function interval(v: Vector) {
  const sorted = v.every(Number.isFinite) ? v.slice(1).sort() : null;
  return {
    mean: round(v[0]),
    low: sorted ? round(sorted[249]) : null,
    high: sorted ? round(sorted[9749]) : null,
  };
}

// Each home effect points in favour of the locally trained origin.
function contrast(
  read: (test: Water, origin: Water, source: Source) => Vector,
) {
  function effects(source: Source) {
    return {
      steady: subtract(
        read("steady", "steady", source),
        read("steady", "shifting", source),
      ),
      shifting: subtract(
        read("shifting", "shifting", source),
        read("shifting", "steady", source),
      ),
    };
  }
  const active = effects("active"), silent = effects("silent");
  function summarize({ steady, shifting }: typeof active) {
    return {
      steady: interval(steady),
      shifting: interval(shifting),
      interaction: interval(steady.map((v, i) => v + shifting[i])),
    };
  }
  return {
    active: summarize(active),
    silent: summarize(silent),
    net: summarize({
      steady: subtract(active.steady, silent.steady),
      shifting: subtract(active.shifting, silent.shifting),
    }),
  };
}

// These are opportunities across all training passages. A retained bank
// contributes to assay scoring but has no migrants to attribute to founders.
function exposures(passes: Pass[]) {
  const total = Object.fromEntries(
    opportunities.map((k) => [k, sum(passes.map((p) => p[k]))]),
  ) as Exposure;
  const size = sum(passes.map(migrants));
  return {
    ...total,
    migrants: size,
    founderFraction: round(total.sourced / size),
    fadingMet: total.fading >= 100,
    conflictsMet: total.conflicts >= 100,
  };
}
function passages(rows: Pass[]) {
  const freq = (source: Source) =>
    Array.from(
      { length: 16 },
      (_, k) =>
        round(
          sum(rows.map((p) => p.pool[source][k] / sum(p.pool[source]))) /
            rows.length,
        ),
    );
  return {
    ...totals(rows),
    rescues: rows.filter((p) => p.rescued).length,
    migrants: sum(rows.map(migrants)),
    active: freq("active"),
    silent: freq("silent"),
  };
}
const both = <T>(f: (env: Water) => T) => ({
  steady: f("steady"),
  shifting: f("shifting"),
});
const dot = (counts: number[], scores: number[]) =>
  counts.reduce((n, v, i) => n + v * scores[i], 0);
const poolMean = (p: Pass, source: Source, scores: number[]) =>
  dot(p.pool[source], scores) / sum(p.pool[source]);
export function report(rows: Population[], controls?: Population[]) {
  validate(rows);
  const n = rows.length, estimate = resampling(n);
  const last = both((env) => rows.map((r) => r[env].at(-1)!));
  const exposure = both((env) => exposures(rows.flatMap((r) => r[env])));
  // Use the same paired draws as the primary test. Subtract the two
  // diagnostic histories within each policy before contrasting origins.
  function paired(nulls: Population[]) {
    const ordered = nulls.slice().sort((a, b) => a.id - b.id);
    validate(ordered);
    if (
      !rows[0].garden || ordered[0].garden || ordered.length !== n ||
      ordered.some((r, i) =>
        r.id !== rows[i].id ||
        waters.some((w) =>
          r[w].length !== rows[i][w].length ||
          r[w].some((p, j) => p.seed !== rows[i][w][j].seed)
        )
      )
    ) {
      throw Error("Expected matching active and drift-only populations");
    }
    const delta = assays.steady.map((v, i) => v - assays.shifting[i]);
    const net = (p: Pass) =>
      poolMean(p, "active", delta) - poolMean(p, "silent", delta);
    const interaction = (r: Population) =>
      net(r.steady.at(-1)!) - net(r.shifting.at(-1)!);
    const active = estimate(rows.map(interaction)),
      drift = estimate(ordered.map(interaction));
    return {
      active: interval(active),
      drift: interval(drift),
      difference: interval(subtract(active, drift)),
    };
  }
  const recheck = controls && paired(controls);
  // One mean per final pool, including each replacement bank on rescue.
  const metrics = Object.fromEntries(
    Object.entries(assays).map(([name, scores]) => {
      const stats = both((env) => {
        const measure = (source: Source) =>
          estimate(last[env].map((p) => poolMean(p, source, scores)));
        const active = measure("active"), silent = measure("silent");
        return { active, silent, net: subtract(active, silent) };
      });
      return [name, stats];
    }),
  );
  const traits = Object.fromEntries(
    Object.entries(metrics).map(([key, stats]) => [key, {
      ...both((env) => {
        const { active, silent, net } = stats[env];
        return {
          active: interval(active),
          silent: interval(silent),
          net: interval(net),
        };
      }),
      difference: interval(subtract(stats.steady.net, stats.shifting.net)),
    }]),
  );

  // The depth sensitivity instead pools contacts across populations within
  // each depth, then weights depths equally. A missing depth invalidates the draw.
  const depthExposure = both((env) =>
    [0, 1, 2].map((j) => {
      const sizes = last[env].map((p) => sum(p.depth[j].active));
      return {
        depth: 4 + j,
        contacts: sum(sizes),
        empty: sizes.filter((x) => x === 0).length,
      };
    })
  );
  const depth = contrast((test, origin, source) => {
    const out = new Float64Array(10001);
    for (let j = 0; j < 3; j++) {
      const counts = last[origin].map((p) => p.depth[j][source]);
      const rates = estimate(
        counts.map((h) => dot(h, assays[test])),
        counts.map(sum),
      );
      for (let i = 0; i < rates.length; i++) out[i] += rates[i] / 3;
    }
    return out;
  });
  const garden = rows[0].garden && both((test) =>
    Object.fromEntries(
      arms.map((arm) => [arm, totals(rows.map((r) => r.garden![test][arm]))]),
    )
  );
  // Additional descriptive contrasts requested at review. Keep each matched
  // population equally weighted for these per-world estimates.
  function swiftMinusCopy(test: Water) {
    function diff(f: (s: Score) => number) {
      return interval(estimate(rows.map((r) => {
        const g = r.garden![test];
        return f(g.swift) - f(g.copy);
      })));
    }
    return {
      accuracy: diff((s) => s.correct / s.predictions),
      rims: diff((s) => s.rims),
      paid: diff((s) => s.paid),
    };
  }
  function physical(key: "rims" | "accuracy" | "perWorld") {
    return contrast((test, origin, source) => {
      const arm: Arm = source === "active"
        ? origin
        : origin === "steady"
        ? "steadySilent"
        : "shiftingSilent";
      const runs = rows.map((r) => r.garden![test][arm]);
      if (key === "perWorld") {
        return estimate(runs.map((s) => s.correct / s.predictions));
      }
      return key === "rims"
        ? estimate(runs.map((s) => s.rims))
        : estimate(runs.map((s) => s.correct), runs.map((s) => s.predictions));
    });
  }
  return {
    n,
    start: rows[0].id,
    last: rows[n - 1].id,
    passages: both((env) =>
      rows[0][env].map((_, j) => passages(rows.map((r) => r[env][j])))
    ),
    functional: contrast((test, origin, source) =>
      metrics[test][origin][source]
    ),
    depth,
    depthExposure,
    exposure,
    exposureMet: waters.every((w) =>
      exposure[w].fadingMet && exposure[w].conflictsMet
    ),
    recheck,
    traits,
    garden,
    transplant: garden &&
      {
        rims: physical("rims"),
        accuracy: physical("accuracy"),
        perWorld: physical("perWorld"),
        swiftMinusCopy: both(swiftMinusCopy),
      },
  };
}
if (import.meta.main) {
  if (Deno.args.length < 1 || Deno.args.length > 2) {
    throw Error("Expected populations.jsonl and optional null.jsonl paths");
  }
  const read = (path: string) => {
    return Deno.readTextFileSync(path).trim().split("\n").map(
      (line) => JSON.parse(line) as Population,
    );
  };
  const [primary, control] = Deno.args;
  console.log(
    JSON.stringify(report(read(primary), control ? read(control) : undefined)),
  );
}
