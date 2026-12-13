// deno test --no-lock docs/programme/rounds/11/analyze_test.ts
import { ok, strictEqual as eq, throws } from "node:assert/strict";
import { arms } from "../../../../apps/lab/src/programme/relay-types.ts";
import type { Plan, Row } from "../../stats.ts";
import { analyze, markdown } from "./analyze.ts";

const spec: Plan = {
  name: "Synthetic Relay",
  arms,
  first: 31001,
  n: 48,
  contrasts: [["intact", "moveLeft"]],
};

function panel(): Row[] {
  return Array.from({ length: spec.n }, (_, i) => {
    // Shared environmental variation across all nine policies.
    const base = i % 3,
      common = {
        targets: 8,
        forkHash: 500 + i,
        early_births: 100 + i,
        early_groups: 0.25,
        spent: 32,
        paid: 1,
        dose: 100,
        rails: 6,
        hard: 2,
        residual: 0,
        serial: 1,
        spans: 6,
        departed: base + 1,
        assisted: 0,
        copied: 0,
        reused: 0,
      };
    const worlds = Object.fromEntries(arms.map((a) => [a, { ...common }]));
    Object.assign(worlds.intact, {
      departed: base + 4,
      assisted: 1,
      copied: 2,
      reused: +(i % 2 === 0),
    });
    worlds.moveLeft.departed++;
    worlds.muteBoth.departed += 2;
    return { seed: spec.first + i, arms: worlds };
  });
}

Deno.test("paired comparisons cancel shared variation and preserve interaction signs", () => {
  const r = analyze(spec, panel());
  eq(r.passed, true);
  eq(r.departures.estimates.length, 6);
  eq(r.departures.estimates[0].jointLow, 2);
  eq(r.departures.estimates[0].jointHigh, 2);
  eq(r.copies.estimates[5].jointLow, 2);
  eq(r.departures.secondary[0].mean, 2); // 4 − 2 − 1 + 1
  eq(r.departures.secondary[1].mean, 5); // 4 − 1 − 1 + 3
  eq(r.departures.secondary[2].mean, -3);
  eq(r.departures.secondary[3].mean, -3);
  eq(r.copiedWorlds, 48);
  ok(markdown(r).includes("24 (24)"));
});

Deno.test("a positive ordinary lower limit can fail the six-comparison screen", () => {
  const rows = panel();
  // Only four out of 48 show the gain relative to one treatment.
  for (const row of rows.slice(4)) {
    row.arms.moveLeft.departed = row.arms.intact.departed;
  }
  const r = analyze(spec, rows), effect = r.departures.estimates[0];
  eq(effect.mean, 8 / 48);
  eq(+effect.low.toFixed(9), r.summary.effects["intact-moveLeft"].departed.low);
  ok(effect.low > 0);
  eq(effect.jointLow, 0);
  eq(r.departures.positive, false);
  eq(r.copies.positive, true);
  eq(r.passed, false);
});

Deno.test("zero-opportunity seeds stay in the paired denominator", () => {
  const rows = panel();
  for (const m of Object.values(rows[0].arms)) {
    Object.assign(m, {
      targets: 0,
      departed: 0,
      assisted: 0,
      copied: 0,
      spans: 0,
      reused: 0,
    });
  }
  for (const r of rows.slice(2)) r.arms.intact.copied = 0;
  const a = analyze(spec, rows);
  eq(a.departures.estimates[0].mean, 2 * 47 / 48);
  eq(a.departures.positive, true);
  eq(a.copiedWorlds, 1);
  eq(a.passed, false);
});

Deno.test("reject partial panels, damaged forks, ledgers and impossible outcomes", () => {
  throws(() => analyze(spec, panel().slice(1)), /Incomplete/);
  for (
    const key of [
      "targets",
      "forkHash",
      "early_births",
      "early_groups",
      "residual",
      "copied",
    ]
  ) {
    const rows = panel();
    rows[2].arms.muteRight[key] += 10;
    throws(
      () => analyze(spec, rows),
      /Fork mismatch|Ledger mismatch|Invalid Relay counts/,
    );
  }
});
