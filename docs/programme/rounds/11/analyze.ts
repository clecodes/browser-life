// deno run --no-lock --allow-read docs/programme/rounds/11/analyze.ts docs/programme/rounds/11/panel.jsonl
import { arms } from "../../../../apps/lab/src/programme/relay-types.ts";
import { loadSpec, type Plan, report, type Row } from "../../stats.ts";

const controls = [
  "moveLeft",
  "moveRight",
  "moveBoth",
  "muteLeft",
  "muteRight",
  "muteBoth",
];
const counts = [
  "targets",
  "departed",
  "assisted",
  "copied",
  "reused",
  "spans",
  "rails",
  "hard",
  "paid",
  "spent",
  "dose",
  "serial",
];
const repetitions = 10_000;

function verify(rows: Row[]) {
  const early = Object.keys(rows[0].arms.intact).filter((k) =>
    k.startsWith("early_")
  );
  if (!early.length) throw Error("Missing early observables");
  for (const r of rows) {
    const base = r.arms.intact;
    if (!Number.isSafeInteger(base.forkHash)) {
      throw Error("Missing fork hash at " + r.seed);
    }
    for (const arm of arms) {
      const m = r.arms[arm];
      for (const key of ["forkHash", "targets", ...early]) {
        if (m[key] !== base[key]) {
          throw Error("Fork mismatch in " + arm + " " + key + " at " + r.seed);
        }
      }
      if (m.residual !== 0) {
        throw Error("Ledger mismatch in " + arm + " at " + r.seed);
      }
      if (
        counts.some((k) => !Number.isSafeInteger(m[k]) || m[k] < 0) ||
        m.departed > m.targets ||
        m.copied > m.departed || m.assisted > m.departed || m.hard > m.rails
      ) {
        throw Error("Invalid Relay counts in " + arm + " at " + r.seed);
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
  return (score: (a: Row["arms"]) => number) => {
    const deltas = rows.map((r) => score(r.arms)),
      samples = new Float64Array(repetitions);
    for (let i = 0, k = 0; i < repetitions; i++) {
      let sum = 0;
      for (let j = 0; j < n; j++) sum += deltas[draws[k++]];
      samples[i] = sum / n;
    }
    samples.sort();
    const rank = (p: number) => samples[Math.ceil(p * repetitions) - 1];
    const tail = .025 / controls.length;
    return {
      mean: deltas.reduce((s, v) => s + v, 0) / n,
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
    !summary.complete || spec.arms.length !== arms.length ||
    arms.some((a) => !spec.arms.includes(a))
  ) {
    throw Error("Incomplete Relay panel");
  }
  verify(rows);
  const sample = resample(rows);
  const totals = arms.map((arm) => {
    const worlds = rows.map((r) => r.arms[arm]);
    const total = (k: string) => worlds.reduce((s, m) => s + m[k], 0);
    const any = (k: string) => worlds.filter((m) => m[k] > 0).length;
    return { arm, total, any };
  });
  const treatment = (metric: string) => {
    const estimates = controls.map((control) => ({
      control,
      ...sample((a) => a.intact[metric] - a[control][metric]),
    }));
    const interaction = (kind: string) =>
      sample((a) =>
        a.intact[metric] - a[kind + "Left"][metric] -
        a[kind + "Right"][metric] + a[kind + "Both"][metric]
      );
    const secondary = [
      { label: "Move interaction", ...interaction("move") },
      { label: "Mute interaction", ...interaction("mute") },
      ...["noHold", "invert"].map((policy) => ({
        label: policy + " − intact",
        ...sample((a) => a[policy][metric] - a.intact[metric]),
      })),
    ];
    return {
      estimates,
      secondary,
      positive: estimates.every((e) => e.jointLow > 0),
    };
  };
  const departures = treatment("departed"), copies = treatment("copied");
  const copiedWorlds = totals.find((t) => t.arm === "intact")!.any("copied");
  return {
    summary,
    totals,
    departures,
    copies,
    copiedWorlds,
    passed: departures.positive && copies.positive && copiedWorlds >= 2,
  };
}

export function markdown(r: ReturnType<typeof analyze>) {
  const { summary: s, totals, departures, copies, copiedWorlds, passed } = r;
  const intact = totals.find((t) => t.arm === "intact")!;
  const interval = (lo: number, hi: number) =>
    "[" + lo.toFixed(4) + ", " + hi.toFixed(4) + "]";
  const text = [
    "# Relay · Paired site outcomes",
    "",
    s.n + " matched seeds (" + s.first + "–" + s.last + "), " + arms.length +
    " policies per seed. Every policy matched the intact fork hash and target count at tick 5,760 and every early measure through tick 4,800. All ledger residuals were zero.",
    "",
    "There were " + intact.total("targets") + " eligible sites in " +
    intact.any("targets") +
    " worlds. Every world contributes once per policy, including those without a target. Counts in the table are panel totals. Each value in parentheses is the number of worlds with at least one such outcome.",
    "",
    "| Policy | Spans | Departures | Assisted departures | Copies | Reuse |",
    "|---|---:|---:|---:|---:|---:|",
    ...totals.map((t) =>
      "| " +
      [
        t.arm,
        ...["spans", "departed", "assisted", "copied", "reused"].map((k) =>
          t.total(k) + " (" + t.any(k) + ")"
        ),
      ].join(" | ") + " |"
    ),
    "",
    "## Sequential tests",
    "",
    "The departure screen " +
    (departures.positive ? "passed." : "did not pass.") + " " +
    (passed
      ? "The copy screen also passed."
      : departures.positive
      ? "The copy screen did not pass."
      : "Copy contrasts are descriptive because the first screen failed.") +
    " Intact deposits yielded a qualifying copy in " + copiedWorlds +
    " worlds.",
    "",
    "Each effect is the intact count minus the comparison count, in successful sites per world. The same 10,000 paired bootstrap samples resample whole worlds with all policies together. Each screen requires all six lower simultaneous limits above zero. The second also requires copies in at least two intact worlds. Bonferroni limits use the 0.4167th and 99.5833rd percentiles within each screen (sorted ranks 42 and 9,959).",
  ];
  for (
    const [label, group] of [["Departures through tick 7,680", departures], [
      "Released copies through tick 9,600",
      copies,
    ]] as const
  ) {
    text.push(
      "",
      "### " + label,
      "",
      "| Comparison | Mean difference | Paired 95% | Simultaneous 95% |",
      "|---|---:|---:|---:|",
      ...group.estimates.map((e) =>
        "| " +
        [
          e.control,
          e.mean.toFixed(4),
          interval(e.low, e.high),
          interval(e.jointLow, e.jointHigh),
        ].join(" | ") + " |"
      ),
    );
  }
  text.push(
    "",
    "## Secondary comparisons",
    "",
    "Interactions measure intact − left − right + both within a world. A positive lower bound supports superadditivity for the policy contrast. These unadjusted 95% intervals do not establish necessity at an individual site.",
    "",
    "| Contrast | Departures per world [95%] | Copies per world [95%] |",
    "|---|---:|---:|",
    ...departures.secondary.map((d, i) =>
      "| " + d.label + " | " + [d, copies.secondary[i]].map((e) =>
        e.mean.toFixed(4) + " " + interval(e.low, e.high)
      ).join(" | ") + " |"
    ),
    "",
    "## Physical census",
    "",
    "Means per world. Rails and hard rails are terminal counts. Serial is measured in the second half. Paid, spent and dose are cumulative. Spending includes catalytic draws dissipated at muted contacts. Dose is total solar input.",
    "",
    "| Policy | Rails | Hard rails | Paid | Spent | Dose | Serial |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...arms.map((arm) =>
      "| " +
      [
        arm,
        ...["rails", "hard", "paid", "spent", "dose", "serial"].map((k) =>
          s.arms[arm][k].toFixed(3)
        ),
      ].join(" | ") + " |"
    ),
  );
  return text.join("\n");
}

if (import.meta.main) {
  if (Deno.args.length !== 1) throw Error("Expected panel.jsonl");
  const spec = await loadSpec("11");
  const rows = Deno.readTextFileSync(Deno.args[0]).trim().split("\n").map(
    (line) => JSON.parse(line) as Row,
  );
  console.log(markdown(analyze(spec, rows)));
}
