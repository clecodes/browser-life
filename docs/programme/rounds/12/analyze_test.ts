// deno test --no-lock docs/programme/rounds/12/analyze_test.ts
import { ok, strictEqual as eq, throws } from "node:assert/strict";
import {
  arms,
  gardens,
} from "../../../../apps/lab/src/programme/rhythm-types.ts";
import type { Plan, Row } from "../../stats.ts";
import { analyze, markdown } from "./analyze.ts";

const spec: Plan = {
  name: "Synthetic Rhythm",
  arms: [...arms, ...gardens],
  first: 32001,
  n: 32,
  contrasts: [["evolve", "random"]],
};

function panel(): Row[] {
  return Array.from({ length: spec.n }, (_, i) => {
    const worlds: Row["arms"] = {};
    for (const arm of spec.arms) {
      // Environmental variation that cancels only with matched seeds.
      const serial = 1 + (i % 5) +
        Number(arm === "evolve" || arm === "gardenEvolved");
      worlds[arm] = {
        residual: 0,
        lateDose: 2e6,
        efficiency: serial / 2,
        serial,
        again: serial,
        chance: serial / 16,
        cohort: 16,
        exact: 20,
        early_exact: 8,
        early_serial: 1,
        repeatSource: 2,
        writes: 256,
        matches: 240,
        variants: 8,
        labels: 160,
        mutations: 0,
        heldTicks: 30,
        repairPaid: 6,
        repairs: 2,
        cuts: 5,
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
    }
    Object.assign(worlds.evolve, {
      mutations: 16,
      longH: .75,
      selectionH: .25,
      longR: .25,
      selectionR: -.25,
      longL: .5 + 8 / 384,
      mutationL: 8 / 384,
    });
    return { seed: spec.first + i, arms: worlds };
  });
}

Deno.test("paired worlds, signed transmission and distinct gates", () => {
  const r = analyze(spec, panel());
  eq(r.primary.effects.length, 3);
  eq(r.secondary.effects.length, 6);
  eq(r.transplant.effects.length, 4);
  eq(r.timing.effects.length, 8);
  eq(r.direction.flatMap((b) => b.effects).length, 9);
  eq(r.primary.effects[0].jointLow, 1);
  eq(r.primary.effects[0].jointHigh, 1);
  eq(r.secondary.effects[0].jointLow, .5);
  eq(r.secondary.effects[3].jointHigh, 1 / 16);
  eq(r.benchmarks[0].effects[0].mean, 1);
  for (const group of [r.primary, r.secondary, r.transplant, r.timing]) {
    ok(group.passed());
  }
  eq(r.direction.map((d) => d.result).join(), "longer,shorter,unresolved");
  ok(markdown(r).includes("gardenEvolved − gardenFounder · serial"));
});

Deno.test("four seed gains clear ordinary limits but fail the primary simultaneous screen", () => {
  const rows = panel();
  for (const { arms: a } of rows.slice(4)) {
    a.random.serial++;
    a.random.efficiency += .5;
  }
  const r = analyze(spec, rows), e = r.primary.effects[0];
  eq(e.mean, 4 / 32);
  eq(e.low, r.summary.effects["evolve-random"].serial.low);
  ok(e.low > 0);
  eq(e.jointLow, 0);
  eq(r.primary.passed(), false);
  eq(r.secondary.passed("chance"), true);
  eq(r.secondary.passed("efficiency"), false);
});

Deno.test("retain zeros, enforce eight worlds and withhold chance claims on empty cohorts", () => {
  const rows = panel();
  const empty = (m: Record<string, number>) =>
    Object.assign(m, { serial: 0, efficiency: 0, again: 0, chance: 0 });
  for (const { arms: a } of rows.slice(8)) empty(a.shuffle);
  rows[8].arms.shuffle.cohort = 0;
  const r = analyze(spec, rows);
  eq(r.support.shuffle.active, 8);
  eq(r.support.shuffle.empty, 1);
  eq(r.primary.passed(), true);
  eq(r.secondary.passed("chance"), false);
  eq(r.secondary.passed("efficiency"), true);
  eq(
    r.primary.effects[1].mean,
    (r.support.evolve.total("serial") - r.support.shuffle.total("serial")) / 32,
  );
  empty(rows[7].arms.shuffle);
  const sparse = analyze(spec, rows);
  ok(sparse.primary.effects.every((e) => e.jointLow > 0));
  eq(sparse.primary.passed(), false);
  ok(markdown(sparse).includes("sparse repeats in shuffle"));
});

Deno.test("gate fixed, transplant and selection independently", () => {
  const rows = panel();
  for (const { arms: a } of rows) {
    a.fixed6.lateDose = 1e6;
    a.fixed6.efficiency = a.fixed6.serial;
    a.gardenEvolved.lateDose = 4e6;
    a.gardenEvolved.efficiency /= 2;
    a.random.longH = .875;
    a.random.selectionH = .375;
  }
  const r = analyze(spec, rows);
  ok(r.primary.passed());
  eq(r.timing.passed(), false);
  eq(r.transplant.passed("serial"), true);
  eq(r.transplant.passed(), false);
  eq(r.direction[0].result, "unresolved");
});

Deno.test("reject incomplete panels, impossible counts, failed balances and bad rates", () => {
  throws(() => analyze(spec, panel().slice(1)), /Incomplete/);
  for (
    const bad of [
      { matches: 257 },
      { variants: 9 },
      { residual: 1 },
      { chance: 1 },
      { efficiency: -1 },
      { cohort: 0 },
      { selectionH: 0 },
      { mutationL: .5 },
      { early_serial: 9 },
    ]
  ) {
    const rows = panel();
    Object.assign(rows[0].arms.evolve, bad);
    throws(() => analyze(spec, rows), /Invalid|Ledger/);
  }
});

Deno.test("garden identity requires the full register distribution even when every bit fraction agrees", () => {
  const rows = panel();
  for (const { arms: a } of rows) {
    for (const m of Object.values(a)) {
      for (let i = 0; i < 8; i++) m["code" + i] = 48;
      m.spent = m.timingCost = m.heldTicks + 32 * m.repairPaid + 8 * m.cuts;
    }
    Object.assign(a.evolve, {
      longH: .5,
      longR: .5,
      longL: .5,
      selectionH: 0,
      selectionR: 0,
      mutationL: 0,
    });
  }
  const result = analyze(spec, rows);
  ok(markdown(result).includes("19,201–38,016"));
  const m = rows[0].arms.gardenEvolved;
  m.timingCost--;
  throws(() => analyze(spec, rows), /timing cost/);
  m.timingCost++;
  m.code0++;
  m.code1--;
  m.code2--;
  m.code3++;
  throws(() => analyze(spec, rows), /register histogram/);
});
