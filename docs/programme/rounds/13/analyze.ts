// deno run --allow-read --no-lock docs/programme/rounds/13/analyze.ts docs/programme/rounds/13/panel.jsonl
import {
  deadlines,
  policies,
} from "../../../../apps/lab/src/programme/fledge-types.ts";
import { calibration as pilot } from "../../../../apps/lab/src/programme/fledge-hazards.ts";
import { END } from "../../../../apps/lab/src/programme/rhythm-types.ts";
import {
  bootstrap,
  loadSpec,
  type Plan,
  report,
  type Row,
} from "../../stats.ts";

const controls = ["immediate", "timer"];
const primary = ["local", ...controls];
const bins = Array.from({ length: 8 }, (_, i) => i);
const counts = [
  "guided",
  "matches",
  "mutations",
  "proposals",
  "discarded",
  "open",
  "writes",
  "delaySum",
  "pendingDonations",
  "backDonations",
  "earlyPairs",
  "committedPairs",
  "continued",
  "exact",
  "serial",
  "early_exact",
  "early_serial",
  "again",
  "cohort",
  "depth",
  "repeatSource",
  "dose",
  "lateDose",
  "stored",
  "lostCharge",
  "spent",
  "heldTicks",
  "repairPaid",
  "repairs",
  "cuts",
  "timingCost",
  ...deadlines.map((d) => "by" + d),
  ...bins.flatMap((i) => ["offers" + i, "kept" + i, "phase" + i]),
];

function verify(rows: Row[]) {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  for (const { arms, seed } of rows) {
    for (const arm of policies) {
      const m = arms[arm];
      const check = (ok: boolean, reason: string) => {
        if (!ok) throw Error(reason + " in " + arm + " at " + seed);
      };
      for (const k of counts) {
        check(Number.isSafeInteger(m[k]) && m[k] >= 0, "Invalid " + k);
      }
      check(
        m.residual === 0 && m.dose === m.stored + m.lostCharge &&
          m.spent <= m.lostCharge && m.timingCost <= m.spent &&
          m.lateDose > 0 && m.lateDose <= m.dose &&
          m.timingCost === m.heldTicks + 32 * m.repairPaid + 8 * m.cuts &&
          m.repairs <= m.repairPaid,
        "Charge ledger",
      );
      check(
        m.proposals === m.guided && m.matches + m.mutations === m.writes &&
          m.proposals === m.writes + m.discarded + m.open && m.open <= 384 &&
          m.backDonations <= m.pendingDonations &&
          m.pendingDonations <= m.proposals,
        "Proposal ledger",
      );
      const total = (k: string) => bins.reduce((n, i) => n + m[k + i], 0);
      check(
        total("offers") === m.proposals && total("kept") === m.writes &&
          total("phase") === m.writes &&
          bins.every((i) => m["kept" + i] <= m["offers" + i]),
        "Retention ledger",
      );
      // Bound total delay from the number of commits in each age band.
      let earliest = arm === "immediate" ? 0 : 1,
        previous = 0,
        min = 0,
        max = 0;
      for (const d of [...deadlines, END - 1]) {
        const n = d === END - 1 ? m.writes : m["by" + d];
        check(n >= previous, "Cumulative ages");
        min += (n - previous) * earliest;
        max += (n - previous) * d;
        earliest = d + 1;
        previous = n;
      }
      check(
        m.delaySum >= min && m.delaySum <= max &&
          (arm !== "immediate" ||
            (m.writes === m.proposals && !m.delaySum && !m.pendingDonations)),
        "Commit timing",
      );
      check(
        m.again <= m.cohort && m.cohort <= m.exact && m.again <= m.serial &&
          m.continued <= m.serial && m.serial <= m.exact &&
          m.early_serial <= m.early_exact &&
          m.repeatSource <= m.exact && m.earlyPairs <= m.committedPairs &&
          m.committedPairs <= m.exact &&
          (arm === "timer" ||
            (m.committedPairs === m.exact && m.continued === m.serial)),
        "Release counts",
      );
      check(
        near(m.chance, m.cohort ? m.again / m.cohort : 0) &&
          near(m.efficiency, 1e6 * m.serial / m.lateDose),
        "Outcome rates",
      );
      for (const b of ["H", "R", "L"]) {
        const value = m["long" + b];
        check(
          value >= 0 && value <= 1 &&
            near(value * 384, Math.round(value * 384)) &&
            near(value, .5 + m["selection" + b] + m["mutation" + b]),
          "Register " + b,
        );
      }
    }
  }
}

// Reuse stats.ts's seed sequence. The common bootstrap only exposes ordinary
// limits. Here the four planned comparisons share exactly the same seed draws.
function primaryEffects(rows: Row[]) {
  const n = rows.length, draws = 10_000;
  const contrasts = ["chance", "again"].flatMap((metric) =>
    controls.map((control) => ({
      control,
      metric,
      deltas: rows.map(({ arms: a }) => a.local[metric] - a[control][metric]),
      samples: new Float64Array(draws),
    }))
  );
  let state = 1909;
  for (let k = 0; k < draws; k++) {
    for (let j = 0; j < n; j++) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      const i = Math.floor((state >>> 0) * n / 2 ** 32);
      for (const c of contrasts) c.samples[k] += c.deltas[i];
    }
  }
  return contrasts.map(({ metric, control, deltas, samples }) => {
    samples.sort();
    const rank = (p: number) => samples[Math.ceil(draws * p) - 1] / n;
    const tail = .025 / contrasts.length;
    return {
      control,
      metric,
      mean: deltas.reduce((a, b) => a + b, 0) / n,
      low: rank(.025),
      high: rank(.975),
      jointLow: rank(tail),
      jointHigh: rank(1 - tail),
    };
  });
}

const ratio = (n: number, d: number) => d ? n / d : null;

export function analyze(spec: Plan, rows: Row[]) {
  if (
    spec.arms.length !== policies.length ||
    policies.some((a) => !spec.arms.includes(a)) ||
    rows.length !== spec.n || rows[0]?.seed !== spec.first
  ) throw Error("Incomplete Fledge panel");
  const summary = report(spec, rows);
  verify(rows);
  const support = Object.fromEntries(policies.map((arm) => {
    const worlds = rows.map((r) => r.arms[arm]);
    const sum = (k: string) => worlds.reduce((s, m) => s + m[k], 0);
    const share = (k: string, d: string) => ratio(sum(k), sum(d));
    return [arm, {
      sum,
      share,
      empty: worlds.filter((m) => !m.cohort).length,
      active: worlds.filter((m) => m.again > 0).length,
      maxDepth: Math.max(...worlds.map((m) => m.depth)),
    }];
  }));
  const gate = (label: string, k: string, d: string, limit: number) => {
    const local = support.local.share(k, d), timer = support.timer.share(k, d);
    const difference = local === null || timer === null ? null : local - timer;
    // Inclusive cutoffs. The inputs are exact counts on this panel.
    const cross = support.local.sum(k) * support.timer.sum(d) -
      support.timer.sum(k) * support.local.sum(d);
    const matched = difference !== null &&
      Math.abs(cross) * 100 <=
        limit * support.local.sum(d) * support.timer.sum(d);
    return { label, local, timer, difference, limit: limit / 100, matched };
  };
  const calibration = [
    gate("Committed / proposed", "writes", "proposals", 3),
    ...deadlines.map((d) => gate("By age " + d, "by" + d, "writes", 5)),
  ];
  const matched = calibration.every((g) => g.matched);
  const sparse = primary.filter((a) => support[a].active < 32);
  const empty = primary.filter((a) => support[a].empty > 0);
  const effects = primaryEffects(rows);
  const positive = effects.every((e) => e.jointLow > 0);
  const passed = matched && !sparse.length && !empty.length && positive;
  const paired = bootstrap(rows.length);
  const exploratory = policies.filter((a) => a !== "local").map((control) => {
    const effect = (metric: string) =>
      summary.effects["local-" + control]?.[metric] ??
        paired(rows.map(({ arms: a }) => a.local[metric] - a[control][metric]));
    return { control, effect };
  });
  return {
    summary,
    support,
    calibration,
    matched,
    sparse,
    empty,
    effects,
    positive,
    passed,
    exploratory,
  };
}

type Cell = string | number;
function table(headers: string[], rows: Cell[][]) {
  const line = (cells: Cell[]) => "| " + cells.join(" | ") + " |";
  return [
    line(headers),
    line(headers.map((_, i) => i ? "---:" : "---")),
    ...rows.map(line),
  ].join("\n");
}

export function markdown(r: ReturnType<typeof analyze>) {
  const {
    summary: s,
    support,
    calibration,
    matched,
    sparse,
    empty,
    effects,
    positive,
    passed,
    exploratory,
  } = r;
  const fmt = (x: number | null, digits = 5) =>
    x === null
      ? "—"
      : x !== 0 && Math.abs(x) < 10 ** (-digits)
      ? x.toExponential(3)
      : x.toFixed(digits);
  const percent = (x: number | null) =>
    x === null ? "—" : (100 * x).toFixed(3) + "%";
  const ci = (low: number, high: number) =>
    "[" + fmt(low) + ", " + fmt(high) + "]";
  const armTable = (headers: string[], cells: (arm: string) => Cell[]) =>
    table(["Policy", ...headers], policies.map((a) => [a, ...cells(a)]));
  const profile = (headers: string[], keys: string[], digits = 3) =>
    armTable(headers, (a) => keys.map((k) => fmt(s.arms[a][k], digits)));
  const failures = [
    ...(!positive
      ? ["At least one simultaneous lower limit was zero or negative."]
      : []),
    ...(!matched
      ? [
        "The timer fell outside the matching limits. This prevents attributing changes to the contact cue.",
      ]
      : []),
    ...(sparse.length
      ? ["Fewer than 32 worlds had a success in " + sparse.join(", ") + "."]
      : []),
    ...(empty.length
      ? ["Empty cohorts in " + empty.join(", ") + " prevent a chance claim."]
      : []),
  ];
  const target = effects.filter((e) => e.metric === "again").map((e) =>
    "Against " + e.control + " the upper limit of " + fmt(e.jointHigh) + " " +
    (e.jointHigh < .5 ? "excludes" : "leaves open") +
    " a gain of at least half a success per world."
  );
  return [
    "# Fledge · Can a released product build again?",
    passed
      ? "**Local commitment passed the planned test.**"
      : "**The planned test did not establish a benefit of local commitment.** " +
        failures.join(" "),
    s.n + " matched seeds (" + s.first + "–" + s.last +
    "), five policies and 38,400 ticks per world. Local waits for both original facing contacts to be absent while the new bond survives. Immediate commits at formation. Timer uses age and bath phase. Mature waits for all connecting paths to the original pair to vanish. Silent uses the local cue and lets the old rule set construction deadlines.",
    "## Products followed for 384 ticks",
    "Each distinct verified product released in ticks 19,201–38,016 enters once. It succeeds once if its own two continuous bonds guide a new disjoint product that is released within 384 ticks. Both new bonds must form after the first release. The criterion is independent of commitment.",
    "The first five numeric columns are totals. **Active** counts worlds with a success. **Empty** counts worlds without eligible products. **Chance** averages each world’s success fraction with zeros for empty cohorts. **Again** averages its success count over every world. The policies can change which products qualify, so this comparison cannot establish an effect on the same individual.",
    armTable([
      "Late releases",
      "Cohort",
      "Successes",
      "Active",
      "Empty",
      "Chance",
      "Again per world",
    ], (a) => {
      const t = support[a];
      return [
        t.sum("exact"),
        t.sum("cohort"),
        t.sum("again"),
        t.active,
        t.empty,
        percent(s.arms[a].chance),
        fmt(s.arms[a].again, 3),
      ];
    }),
    "## Four planned comparisons",
    "Local minus each control. Chance uses differences of fractions. Again uses successes per world. We resampled the same whole matched seeds 10,000 times, retaining zeros. The simultaneous 95% intervals use Bonferroni nearest ranks 63 and 9,938. The ordinary 95% intervals are descriptive.",
    table(
      ["Control", "Measure", "Difference", "Paired 95%", "Simultaneous 95%"],
      effects.map(
        (e) => [
          e.control,
          e.metric,
          fmt(e.mean),
          ci(e.low, e.high),
          ci(e.jointLow, e.jointHigh),
        ],
      ),
    ),
    "A benefit requires all four simultaneous lower limits above zero, successful timer matching, no empty cohorts and at least 32 worlds with a success under each of local, immediate and timer. " +
    target.join(" ") +
    " Rhythm’s variance suggested that individual contrasts could resolve roughly 40–50% relative gains. Smaller effects can remain unresolved.",
    "## Does the timer match?",
    (matched
      ? "The timer passed all nine limits."
      : "The timer failed one or more limits.") +
    " Acceptance pools commitments over proposals. Each age row pools commitments up to and including that age over all commitments. Differences are local minus timer. Limits apply to absolute differences, including equality. A dash marks an undefined ratio.",
    table(
      ["Measure", "Local", "Timer", "Difference", "Limit", "Match"],
      calibration.map(
        (g) => [
          g.label,
          fmt(g.local),
          fmt(g.timer),
          fmt(g.difference),
          fmt(g.limit, 2),
          g.matched ? "Yes" : "No",
        ],
      ),
    ),
    "The timer was calibrated on separate development worlds. Matching marginal rates and delays leaves possible differences by proposed code, topology, donor, bath phase and survival.",
    "### Development worlds",
    "The following local runs supplied the age and phase hazards. Their spread shows the variation across the 12 training seeds. The paired intervals above hold this fitted timer fixed.",
    table(
      [
        "Seed",
        "Proposed",
        "Committed",
        "Committed share",
        "Mean wait in ticks",
      ],
      pilot.map((
        { seed, proposals, writes, delaySum },
      ) => [
        seed,
        proposals,
        writes,
        percent(ratio(writes, proposals)),
        fmt(ratio(delaySum, writes), 2),
      ]),
    ),
    "## Which proposals survived?",
    "Panel totals. A commitment is a write. Loss means that the new bond broke first. Open proposals remained undecided at the end. The lost share uses all proposals. Mean wait uses only commitments. All proposal and charge ledgers balanced.",
    armTable([
      "Proposed",
      "Committed",
      "Lost",
      "Open",
      "Committed share",
      "Lost share",
      "Mean wait",
    ], (a) => {
      const t = support[a];
      return [
        t.sum("proposals"),
        t.sum("writes"),
        t.sum("discarded"),
        t.sum("open"),
        percent(t.share("writes", "proposals")),
        percent(t.share("discarded", "proposals")),
        fmt(t.share("delaySum", "writes"), 2),
      ];
    }),
    "Each cell below gives commitments over proposals for the proposed code, then its retention rate. The code number is H + 2R + 4L. These bits stand for hold, retry and release. One selects the longer setting.",
    table(
      ["Code", ...policies],
      bins.map((i) => [
        i,
        ...policies.map((a) => {
          const t = support[a],
            kept = t.sum("kept" + i),
            offered = t.sum("offers" + i);
          return kept + "/" + offered + " (" + percent(ratio(kept, offered)) +
            ")";
        }),
      ]),
    ),
    "Commitments by phase of the 192-tick bath cycle. Each phase spans 24 ticks.",
    armTable(
      bins.map((i) => "Phase " + i),
      (a) => bins.map((i) => support[a].sum("phase" + i)),
    ),
    "## Transmission and release",
    "Pending donations count occasions when a provisional port supplied its resident rule. Back donations went to the original template grains. **Both committed** counts late verified releases with both proposals committed by release. **Both earlier** requires both commitments strictly before release. **Continued** counts late serial releases whose source donated both committed proposals, even if the receiving codes mutated. Matching values alone would not establish that history.",
    armTable(
      [
        "Pending donations",
        "Back donations",
        "Late releases",
        "Both committed",
        "Both earlier",
        "Late serial",
        "Continued",
        "Source reuse",
      ],
      (a) =>
        [
          "pendingDonations",
          "backDonations",
          "exact",
          "committedPairs",
          "earlyPairs",
          "serial",
          "continued",
          "repeatSource",
        ].map((k) => support[a].sum(k)),
    ),
    "## Exploratory outcomes",
    "Means per world except maximum depth. Early and late cover equal 19,200-tick halves. Serial counts all verified repeat releases, including multiple products per source and lines started before the midpoint. Efficiency divides the late serial count by late absorbed sunlight in millions. Source reuse counts a source building a separate product again.",
    armTable(
      [
        "Early releases",
        "Late releases",
        "Early serial",
        "Late serial",
        "Efficiency",
        "Mean depth",
        "Max depth",
      ],
      (a) => [
        ...[
          "early_exact",
          "exact",
          "early_serial",
          "serial",
          "efficiency",
          "depth",
        ].map((k) => fmt(s.arms[a][k], 3)),
        support[a].maxDepth,
      ],
    ),
    "Mean terminal shares of long holds (H), late retries (R) and late loosening (L), alongside cumulative construction spending and late absorbed sunlight.",
    profile(["Long H", "Long R", "Long L", "Timing cost", "Late dose"], [
      "longH",
      "longR",
      "longL",
      "timingCost",
      "lateDose",
    ], 4),
    "Local minus each policy, with ordinary paired 95% intervals. These additional comparisons are exploratory.",
    table(
      ["Control", "Measure", "Difference", "Paired 95%"],
      exploratory.flatMap(({ control, effect }) => {
        const metrics = ["serial", "efficiency", "exact", "depth"];
        if (!controls.includes(control)) metrics.unshift("chance", "again");
        return metrics.map((k) => {
          const e = effect(k);
          return [control, k, fmt(e.mean), ci(e.low, e.high)];
        });
      }),
    ),
  ].join("\n\n");
}

if (import.meta.main) {
  if (Deno.args.length !== 1) throw Error("Expected panel.jsonl");
  const spec = await loadSpec("13");
  const rows = Deno.readTextFileSync(Deno.args[0]).trim().split("\n").map(
    (line) => JSON.parse(line) as Row,
  );
  console.log(markdown(analyze(spec, rows)));
}
