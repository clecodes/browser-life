// deno test --no-lock docs/programme/rounds/13/analyze_test.ts
import { ok, strictEqual as eq, throws } from "node:assert/strict";
import {
  deadlines,
  policies,
} from "../../../../apps/lab/src/programme/fledge-types.ts";
import type { Plan, Row } from "../../stats.ts";
import { analyze, markdown } from "./analyze.ts";

type Metrics = Row["arms"][string];
const spec: Plan = {
  name: "Synthetic Fledge",
  arms: policies,
  first: 33001,
  n: 40,
  contrasts: [["local", "immediate"]],
};

// Commit at ages 8 and 16, or at formation in the immediate arm.
function ledger(
  m: Metrics,
  writes: number,
  by8: number,
  immediate = false,
  proposals = 2000,
) {
  Object.assign(m, {
    guided: proposals,
    proposals,
    writes,
    discarded: proposals - writes,
    open: 0,
    mutations: 0,
    matches: writes,
    pendingDonations: immediate ? 0 : 20,
    backDonations: immediate ? 0 : 3,
    delaySum: immediate ? 0 : 8 * by8 + 16 * (writes - by8),
  });
  deadlines.forEach((d, i) => {
    m["by" + d] = d === 8 ? by8 : writes;
    m["offers" + i] = i ? 0 : proposals;
    m["kept" + i] = m["phase" + i] = i ? 0 : writes;
  });
}

function successes(m: Metrics, n: number, cohort = 128) {
  Object.assign(m, {
    again: n,
    serial: n,
    continued: n,
    chance: cohort ? n / cohort : 0,
    cohort,
    efficiency: n / 2,
  });
}

function panel(): Row[] {
  return Array.from({ length: spec.n }, (_, i) => {
    const arms: Row["arms"] = {};
    for (const arm of policies) {
      const m: Metrics = {
        residual: 0,
        dose: 4e6,
        lateDose: 2e6,
        lostCharge: 3e6,
        stored: 1e6,
        spent: 1e6,
        timingCost: 80,
        heldTicks: 8,
        repairPaid: 2,
        cuts: 1,
        repairs: 1,
        depth: 2,
        early_exact: 140,
        early_serial: 1,
        exact: 160,
        repeatSource: 2,
        committedPairs: 160,
        earlyPairs: arm === "immediate" ? 160 : 80,
        longH: .5,
        longR: .5,
        longL: .5,
        selectionH: 0,
        selectionR: 0,
        selectionL: 0,
        mutationH: 0,
        mutationR: 0,
        mutationL: 0,
      };
      if (arm === "immediate") ledger(m, 2000, 2000, true);
      else ledger(m, 1600, 800);
      // Variation cancels only under matched resampling.
      successes(m, 1 + i % 3 + Number(arm === "local"));
      arms[arm] = m;
    }
    return { seed: spec.first + i, arms };
  });
}

Deno.test("four paired bounds, local primary, zero support for a rare proposed code", () => {
  const panelResult = analyze(spec, panel());
  eq(panelResult.passed, true);
  eq(panelResult.effects.length, 4);
  for (const e of panelResult.effects) {
    ok(["immediate", "timer"].includes(e.control));
    eq(e.jointLow, e.metric === "chance" ? 1 / 128 : 1);
    eq(e.jointLow, e.jointHigh);
  }
  eq(panelResult.support.local.share("kept1", "offers1"), null);
  const text = markdown(panelResult);
  ok(text.includes("0/0 (—)"));
  ok(text.includes("leaves open a gain"));
  ok(text.includes("19,201–38,016"));
});

Deno.test("a gain in four worlds clears ordinary limits and fails simultaneous limits", () => {
  const rows = panel();
  for (const { arms: a } of rows.slice(4)) {
    successes(a.immediate, a.local.again);
  }
  const r = analyze(spec, rows);
  const e = r.effects.find((x) =>
    x.control === "immediate" && x.metric === "again"
  )!;
  eq(e.mean, 4 / 40);
  eq(e.low, r.summary.effects["local-immediate"].again.low);
  ok(e.low > 0);
  eq(e.jointLow, 0);
  eq(r.passed, false);
  ok(markdown(r).includes("excludes a gain"));
});

Deno.test("timer gates pool commitments, include both boundaries and reject a one-count excess", () => {
  const rows = panel();
  for (const { arms: a } of rows) ledger(a.timer, 1660, 913); // .83 retained, .55 of those by age 8
  const r = analyze(spec, rows);
  eq(r.calibration.length, 9);
  eq(r.passed, true);
  ledger(rows[0].arms.timer, 1660, 914);
  const age = analyze(spec, rows);
  eq(age.positive, true);
  eq(age.calibration[0].matched, true);
  eq(age.calibration[1].matched, false);
  eq(age.passed, false);
  ledger(rows[0].arms.timer, 1661, 913);
  const retention = analyze(spec, rows);
  eq(retention.calibration[0].matched, false);
  eq(retention.calibration[1].matched, true);
  eq(retention.passed, false);
});

Deno.test("equal-world chance can increase when unconditional success does not", () => {
  const rows = panel();
  for (const [i, { arms: a }] of rows.entries()) {
    successes(a.local, a.timer.again, i % 2 ? 64 : 32);
  }
  const r = analyze(spec, rows);
  ok(
    r.effects.filter((e) => e.metric === "chance").every((e) => e.jointLow > 0),
  );
  eq(r.positive, false);
  eq(r.passed, false);
  const t = r.support.local;
  ok(
    Math.abs(t.sum("again") / t.sum("cohort") - r.summary.arms.local.chance) >
      .001,
  );
});

Deno.test("zeros stay in the denominator and inadequate support blocks a claim", () => {
  const rows = panel();
  for (const { arms: a } of rows.slice(32)) successes(a.timer, 0);
  const full = analyze(spec, rows);
  eq(full.support.timer.active, 32);
  eq(full.passed, true);
  successes(rows[32].arms.timer, 0, 0);
  const empty = analyze(spec, rows);
  eq(empty.summary.arms.timer.chance, full.summary.arms.timer.chance);
  eq(empty.empty.join(), "timer");
  eq(empty.passed, false);
  successes(rows[32].arms.timer, 0);
  successes(rows[31].arms.timer, 0);
  const sparse = analyze(spec, rows);
  eq(sparse.positive, true);
  eq(sparse.sparse.join(), "timer");
  eq(sparse.passed, false);
});

Deno.test("reject missing seeds, damaged ledgers and impossible rates or event order", () => {
  throws(() => analyze(spec, panel().slice(1)), /Incomplete/);
  for (
    const bad of [
      { residual: 1 },
      { spent: 4e6 },
      { open: 1 },
      { kept0: 1599 },
      { phase1: 1 },
      { by16: 799 },
      { delaySum: 1 },
      { earlyPairs: 161 },
      { backDonations: 21 },
      { continued: 5 },
      { chance: 1 },
      { longR: .7 },
    ]
  ) {
    const rows = panel();
    Object.assign(rows[0].arms.local, bad);
    throws(() => analyze(spec, rows), /in local at 33001/);
  }
});

Deno.test("timer checks use pooled counts when opportunities differ by world", () => {
  const rows = panel();
  for (const [i, { arms: a }] of rows.entries()) {
    if (i % 2) ledger(a.timer, 600, 600, false, 600);
    else ledger(a.timer, 2600, 1000, false, 3400);
  }
  const r = analyze(spec, rows);
  // The unweighted world means would exceed both permitted differences.
  eq(r.calibration[0].timer, .8);
  eq(r.calibration[1].timer, .5);
  eq(r.matched, true);
});
