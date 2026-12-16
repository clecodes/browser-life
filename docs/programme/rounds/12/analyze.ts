// deno run --no-lock --allow-read docs/programme/rounds/12/analyze.ts docs/programme/rounds/12/panel.jsonl
import {
  arms,
  END,
  gardens,
} from "../../../../apps/lab/src/programme/rhythm-types.ts";
import { loadSpec, type Plan, report, type Row } from "../../stats.ts";

const policies = [...arms, ...gardens];
const controls = ["random", "shuffle", "frozen"];
const fixed = arms.filter((a) => a.startsWith("fixed"));
const bits = ["H", "R", "L"];
const counts = [
  "writes",
  "matches",
  "variants",
  "labels",
  "mutations",
  "heldTicks",
  "repairPaid",
  "repairs",
  "cuts",
  "lateDose",
  "cohort",
  "again",
  "exact",
  "serial",
  "early_serial",
  "early_exact",
  "repeatSource",
];
const repetitions = 10_000;
const minimum = 8;

function verify(rows: Row[]) {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  for (const row of rows) {
    for (const arm of policies) {
      const m = row.arms[arm], context = arm + " at seed " + row.seed;
      if (m.residual !== 0) throw Error("Ledger mismatch in " + context);
      if (
        counts.some((k) => !Number.isSafeInteger(m[k]) || m[k] < 0) ||
        m.matches > m.writes || m.mutations > m.writes || m.variants > 8 ||
        m.labels > 384 || m.repeatSource > m.exact ||
        m.repairs > m.repairPaid || m.serial > m.exact ||
        m.early_serial > m.early_exact ||
        m.cohort > m.exact || m.again > m.cohort || m.again > m.serial ||
        (arm === "clone" && m.mutations !== 0)
      ) throw Error("Invalid counts in " + context);
      if (
        !near(m.chance, m.cohort ? m.again / m.cohort : 0) || !m.lateDose ||
        !near(m.efficiency, m.serial * 1e6 / m.lateDose)
      ) throw Error("Invalid rate in " + context);
      if (
        "timingCost" in m &&
        (m.timingCost !== m.heldTicks + 32 * m.repairPaid + 8 * m.cuts ||
          m.timingCost > m.spent)
      ) {
        throw Error("Invalid timing cost in " + context);
      }
      if ("code0" in m) {
        const freq = fixed.map((_, i) => m["code" + i]);
        const source = arm === "gardenEvolved"
          ? "evolve"
          : arm === "gardenRandom"
          ? "random"
          : arm === "gardenFounder"
          ? "frozen"
          : arm;
        if (
          freq.some((v, i) =>
            !Number.isSafeInteger(v) || v < 0 ||
            v !== row.arms[source]["code" + i]
          ) ||
          freq.reduce((a, b) => a + b, 0) !== 384 ||
          freq.filter(Boolean).length !== m.variants ||
          bits.some((bit, i) =>
            !near(
              freq.reduce((n, v, j) => n + ((j >> i) & 1) * v, 0) / 384,
              m["long" + bit],
            )
          )
        ) {
          throw Error("Invalid register histogram in " + context);
        }
      }
      for (const bit of bits) {
        const long = m["long" + bit],
          pick = m["selection" + bit],
          mutation = m["mutation" + bit];
        if (
          !(long >= 0 && long <= 1) ||
          [long, pick, mutation].some((v) =>
            !near(v * 384, Math.round(v * 384))
          ) ||
          !(Math.abs(pick) <= m.writes / 384) ||
          !(Math.abs(mutation) <= m.mutations / 384) ||
          (["evolve", "random", "shuffle", "clone"].includes(arm) &&
            !near(long - .5, pick + mutation))
        ) {
          throw Error("Invalid " + bit + " register accounting in " + context);
        }
      }
    }
  }
}

// Match stats.ts's xorshift sequence and nearest-rank percentiles. Its helper
// exposes only the ordinary limits, so keep the full draws for wider intervals.
function resample(rows: Row[]) {
  let state = 1909;
  const n = rows.length;
  const draws = Uint32Array.from({ length: n * repetitions }, () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return Math.floor((state >>> 0) * n / 2 ** 32);
  });
  return (score: (a: Row["arms"]) => number, family: number, scale = 1) => {
    const deltas = rows.map((r) => score(r.arms)),
      samples = new Float64Array(repetitions);
    for (let i = 0, k = 0; i < repetitions; i++) {
      let sum = 0;
      for (let j = 0; j < n; j++) sum += deltas[draws[k++]];
      samples[i] = sum / n / scale;
    }
    samples.sort();
    const rank = (p: number) => samples[Math.ceil(p * repetitions) - 1];
    const tail = .025 / family;
    return {
      mean: deltas.reduce((s, v) => s + v, 0) / n / scale,
      low: rank(.025),
      high: rank(.975),
      jointLow: rank(tail),
      jointHigh: rank(1 - tail),
    };
  };
}

export function analyze(spec: Plan, rows: Row[]) {
  const summary = report(spec, rows);
  if (
    !summary.complete || spec.arms.length !== policies.length ||
    policies.some((a) => !spec.arms.includes(a))
  ) throw Error("Incomplete Rhythm panel");
  verify(rows);
  const support = Object.fromEntries(policies.map((arm) => {
    const worlds = rows.map((r) => r.arms[arm]);
    const total = (k: string) => worlds.reduce((sum, m) => sum + m[k], 0);
    return [arm, {
      active: worlds.filter((m) => m.serial > 0).length,
      empty: worlds.filter((m) => !m.cohort).length,
      total,
    }];
  }));
  const sample = resample(rows);
  const direction = bits.map((bit) => {
    // Sum integer changes before dividing, so cancellation gives exactly zero.
    const k = "long" + bit;
    const fraction = (f: (a: Row["arms"]) => number) =>
      sample((a) => Math.round(384 * f(a)), 9, 384);
    const effects = [
      { label: "Evolve − ½", ...fraction((a) => a.evolve[k] - .5) },
      {
        label: "Evolve − random",
        ...fraction((a) => a.evolve[k] - a.random[k]),
      },
      {
        label: "Pre-mutation change",
        ...fraction((a) => a.evolve["selection" + bit]),
      },
    ];
    const result = effects.every((e) => e.jointLow > 0)
      ? "longer"
      : effects.every((e) => e.jointHigh < 0)
      ? "shorter"
      : "unresolved";
    return { bit, effects, result };
  });
  function compare(left: string, others: string[], keys: string[]) {
    const family = others.length * keys.length;
    const effects = keys.flatMap((metric) =>
      others.map((control) => ({
        control,
        metric,
        ...sample((a) => a[left][metric] - a[control][metric], family),
      }))
    );
    const sparse = [left, ...others].filter((a) => support[a].active < minimum);
    const empty = [left, ...others].filter((a) => support[a].empty);
    const passed = (metric?: string) =>
      (!metric || keys.includes(metric)) && !sparse.length &&
      effects.every((e) =>
        (metric && e.metric !== metric) ||
        (e.jointLow > 0 && (e.metric !== "chance" || !empty.length))
      );
    return { left, effects, sparse, empty, passed };
  }
  const primary = compare("evolve", controls, ["serial"]);
  const secondary = compare("evolve", controls, ["efficiency", "chance"]);
  const timing = compare("evolve", fixed, ["efficiency"]);
  const transplant = compare(
    "gardenEvolved",
    ["gardenRandom", "gardenFounder"],
    ["serial", "efficiency"],
  );
  const benchmarks = ["clone", "relay"].map((c) =>
    compare("evolve", [c], ["serial"])
  );
  return {
    summary,
    support,
    direction,
    primary,
    secondary,
    timing,
    transplant,
    benchmarks,
  };
}

export function markdown(r: ReturnType<typeof analyze>) {
  const {
    summary: s,
    support,
    direction,
    primary,
    secondary,
    timing,
    transplant,
    benchmarks,
  } = r;
  const format = (x: number) =>
    x !== 0 && Math.abs(x) < .00001 ? x.toExponential(3) : x.toFixed(5);
  const interval = (lo: number, hi: number) =>
    "[" + format(lo) + ", " + format(hi) + "]";
  const row = (...cells: (string | number)[]) =>
    "| " + cells.join(" | ") + " |";
  const status = (pass: boolean) => pass ? "passed" : "did not pass";
  const effectRow = (
    label: string,
    e:
      | typeof primary.effects[number]
      | typeof direction[number]["effects"][number],
  ) =>
    row(
      label,
      format(e.mean),
      interval(e.low, e.high),
      interval(e.jointLow, e.jointHigh),
    );
  const header = [
    "| Comparison | Mean | Paired 95% | Simultaneous 95% |",
    "|---|---:|---:|---:|",
  ];
  const tick = (n: number) => n.toLocaleString("en-US");
  const text = [
    "# Rhythm · Inheritance and further construction",
    "",
    s.n + " matched seeds (" + s.first + "–" + s.last + ") with " +
    policies.length + " policies per seed. All ledger residuals were zero.",
    "",
    "The joint test of the three primary comparisons " +
    status(primary.passed()) + ". " +
    direction.map((d) => d.bit + " " + d.result).join(", ") + ". " +
    (primary.passed() && direction.some((d) => d.result !== "unresolved")
      ? "Both directional transmission and improved repeat construction passed their screens."
      : "The joint requirement of directional transmission and improved repeat construction was unmet."),
    "",
    "## Verified releases",
    "",
    "Early and late counts cover ticks 1–" + tick(END / 2) + " and " +
    tick(END / 2 + 1) + "–" + tick(END) +
    ". A serial release occurs when a previously released product itself guides a new release. Counts are panel totals. Active counts worlds with a late serial release. Empty counts worlds without eligible products.",
    "",
    "Chance is the mean within-world share of distinct products released in ticks " +
    tick(END / 2 + 1) + "–" + tick(END - 384) +
    " that guided another release within 384 ticks. Each contributes at most one success. Empty cohorts contribute zero and preclude a chance claim. Efficiency averages late serial releases per million late solar units absorbed. Both denominators can change with treatment.",
    "",
    "| Policy | Early releases | Early serial | Late releases | Late serial | Active | Cohort | Successes | Empty | Chance | Efficiency |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...policies.map((a) => {
      const t = support[a], m = s.arms[a];
      return row(
        a,
        t.total("early_exact"),
        t.total("early_serial"),
        t.total("exact"),
        t.total("serial"),
        t.active,
        t.total("cohort"),
        t.total("again"),
        t.empty,
        format(m.chance),
        format(m.efficiency),
      );
    }),
    "",
    "## Paired differences",
    "",
    "Each world contributes once, including zeros. All comparisons use the same 10,000 bootstrap draws of whole matched seeds. Within each family of m comparisons the simultaneous limits use the nearest ranks at 0.025/m and 1 − 0.025/m. Signs must be strict. These screens do not adjust across families or rounds. Fewer than eight active worlds in any arm limits the corresponding repeat comparison to description.",
  ];
  const section = (title: string, group: typeof primary, note: string) => {
    const { left, effects, sparse } = group;
    text.push(
      "",
      "### " + title,
      "",
      (sparse.length
        ? "Descriptive only due to sparse repeats in " + sparse.join(", ") +
          ". "
        : "") + note,
      "",
      ...header,
      ...effects.map((e) =>
        effectRow(left + " − " + e.control + " · " + e.metric, e)
      ),
    );
  };
  section(
    "Primary · Late serial releases per world",
    primary,
    "The screen requires all three simultaneous lower limits above zero.",
  );
  section(
    "Secondary · Efficiency and chance",
    secondary,
    "The efficiency screen " + status(secondary.passed("efficiency")) +
      ". The chance screen " + status(secondary.passed("chance")) + "." +
      (secondary.empty.length
        ? " Empty cohorts occurred in " + secondary.empty.join(", ") + "."
        : ""),
  );
  section(
    "Fixed schedules",
    timing,
    "Superiority to all eight supplied timings on efficiency " +
      status(timing.passed()) + ".",
  );
  section(
    "Transplant to fresh water",
    transplant,
    "The transfer screen " + status(transplant.passed()) +
      ". It requires both higher late counts and higher efficiency against both comparison distributions.",
  );
  text.push(
    "",
    "### Exploratory benchmarks",
    "",
    "Ordinary paired intervals on late serial counts. The clone comparison isolates the presence of mutation in the simulated policy.",
    "",
    "| Comparison | Mean | Paired 95% | Support |",
    "|---|---:|---:|---|",
    ...benchmarks.map((g) => {
      const e = g.effects[0];
      return row(
        "evolve − " + e.control,
        format(e.mean),
        interval(e.low, e.high),
        g.sparse.length ? "Sparse" : "Sufficient",
      );
    }),
    "",
    "### Directional transmission",
    "",
    "The long-setting fractions for pin duration (H), repair delay (R) and release delay (L) start at ½ in the mixed tanks. A direction requires all three simultaneous intervals for the bit to exclude zero on the same side. Pre-mutation change sums incoming minus overwritten bits across writes, divided by 384. A port can retain its setting without producing any release.",
    "",
    ...header,
    ...[0, 1, 2].flatMap((i) =>
      direction.map((d) =>
        effectRow(d.bit + " · " + d.effects[i].label, d.effects[i])
      )
    ),
    "",
    "## Register and physical census",
    "",
    "Means per world. Matches compare the true template to the receiving port after mutation. Codes and neutral founder labels count terminal diversity. Labels travel with the code. Holds count paid movement phases, reservations count prepaid attempts and repairs count converted misses. Source reuse counts late releases from a source that had already guided a separate product.",
    "",
    "| Policy | Writes | Matches | Mutations | Codes | Labels | Holds | Reservations | Repairs | Cuts | Late dose | Source reuse |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...policies.map((a) =>
      row(
        a,
        ...[
          "writes",
          "matches",
          "mutations",
          "variants",
          "labels",
          "heldTicks",
          "repairPaid",
          "repairs",
          "cuts",
          "lateDose",
          "repeatSource",
        ].map((k) => s.arms[a][k].toFixed(2)),
      )
    ),
    "",
    "In these three policies the terminal fraction equals ½ plus pre-mutation and mutation changes. The identity was checked for every seed.",
    "",
    "| Policy | Bit | Long fraction | Pre-mutation | Mutation |",
    "|---|---|---:|---:|---:|",
    ...["evolve", "random", "clone"].flatMap((a) =>
      bits.map((bit) =>
        row(
          a,
          bit,
          ...["long", "selection", "mutation"].map((k) =>
            format(s.arms[a][k + bit])
          ),
        )
      )
    ),
  );
  return text.join("\n");
}

if (import.meta.main) {
  if (Deno.args.length !== 1) throw Error("Expected panel.jsonl");
  const spec = await loadSpec("12");
  const rows = Deno.readTextFileSync(Deno.args[0]).trim().split("\n").map(
    (line) => JSON.parse(line) as Row,
  );
  console.log(markdown(analyze(spec, rows)));
}
