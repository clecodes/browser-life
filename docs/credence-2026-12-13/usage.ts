// deno run --no-lock --allow-read=. docs/credence-2026-12-13/usage.ts
// Retrospective diagnostics on active training passages only. Compare each
// realized local update to suppressing that mechanism on the SAME input.
import { ok, strictEqual as eq } from "node:assert/strict";
import {
  type passage,
  type Regime,
  regimes,
  ROUNDS,
  score,
} from "../../apps/lab/src/credence/population.ts";
import { cap, trustStudy, update } from "../../apps/lab/src/credence/trust.ts";
import { FORK, PERIOD, SWITCH } from "../../apps/lab/src/imprint/memory.ts";
import { id } from "../../apps/lab/src/imprint/study.ts";

type Pass = ReturnType<typeof passage>["row"];
type Population = Record<Regime, Pass[]> & { id: number };
const counter = () => ({
  opportunities: 0,
  enabled: 0,
  changed: 0,
  signChanged: 0,
  opposite: 0,
});
type Count = ReturnType<typeof counter>;

// A change of sign includes reaching or leaving zero. Opposite requires
// two nonzero predictions with conflicting signs.
function compare(n: Count, enabled: boolean, actual: number, without: number) {
  n.opportunities++;
  n.enabled += +enabled;
  n.changed += +(actual !== without);
  n.signChanged += +(Math.sign(actual) !== Math.sign(without));
  n.opposite += +(actual * without < 0);
}

function check(regime: Regime, row: Pass) {
  const { seed, genes, shadows } = row;
  const run = trustStudy({ seed, genes, shadows, regime }).run();
  const physical = score(run);
  for (const key of Object.keys(physical) as (keyof typeof physical)[]) {
    eq(physical[key], row[key], regime + " seed " + seed + " " + key);
  }
  const capUse = counter(), fading = counter(), contradiction = counter();
  const contacts = new Map<number, number>();
  let sourced = 0, migrants = 0, observers = 0, twice = 0, six = 0;
  for (const b of run.tide.transfers) {
    if (b.tick <= SWITCH) continue;
    const k = id(b.edge, b.tick);
    ok(!contacts.has(k));
    contacts.set(k, b.gene);
    if (b.tick > FORK) {
      migrants++;
      sourced += +b.founder;
    }
    eq(b.received, cap(b.gene, b.weight));
    // Zero carries nothing to attenuate. A rule with cap 3 passes all
    // possible values unchanged. A smaller cap need not bind.
    if (b.weight !== 0) compare(capUse, (b.gene & 3) < 3, b.received, b.weight);
  }
  let observations = 0;
  for (const p of run.tide.lessons) {
    if (!p.learned) continue;
    const code = contacts.get(id(p.edge, p.born));
    if (code === undefined) continue;
    eq(p.gene, code);
    const sample = p.age / PERIOD;
    ok(Number.isInteger(sample));
    observations++;
    observers += +(sample === 1);
    twice += +(sample === 2);
    six += +(sample === 6);
    const d = p.rough === p.colour ? 1 : -1;
    const local = (g: number) => update(g, p.weight, d, sample);
    eq(p.after, local(code));
    if (sample % 2 === 0 && p.weight !== 0) {
      compare(fading, !!(code & 4), p.after, local(code & ~4));
    }
    if (p.weight * d < 0) {
      compare(contradiction, !!(code & 8), p.after, local(code & ~8));
    }
  }
  const exposure = {
    sourced,
    observers,
    twice,
    six,
    fading: fading.opportunities,
    conflicts: contradiction.opportunities,
  };
  for (const k of Object.keys(exposure) as (keyof typeof exposure)[]) {
    eq(exposure[k], row[k]);
  }
  eq(migrants, row.rescued ? 0 : row.pool.active.reduce((a, b) => a + b, 0));
  return {
    regime,
    contacts: contacts.size,
    observations,
    exposure: { ...exposure, migrants },
    cap: capUse,
    fading,
    contradiction,
  };
}

type Result = ReturnType<typeof check>;
const read = (name: string) =>
  Deno.readTextFileSync(new URL(name, import.meta.url));
const workers = 4;
const shard = new URL(import.meta.url).searchParams.get("shard");
if (shard !== null) {
  const results: Result[] = [];
  const lines = read("populations.jsonl").trim().split("\n");
  eq(lines.length, 128);
  for (let i = Number(shard); i < lines.length; i += workers) {
    const p: Population = JSON.parse(lines[i]);
    eq(p.id, 11001 + i);
    for (const env of regimes) {
      eq(p[env].length, ROUNDS);
      for (const [j, row] of p[env].entries()) {
        eq(row.seed, p.id * 10 + j + 1);
        results.push(check(env, row));
      }
    }
  }
  (globalThis as unknown as { postMessage: (m: Result[]) => void }).postMessage(
    results,
  );
} else {
  const report = JSON.parse(read("summary.json"));
  const results = (await Promise.all(Array.from({ length: workers }, (_, j) =>
    new Promise<Result[]>((resolve, reject) => {
      const worker = new Worker(import.meta.url + "?shard=" + j, {
        type: "module",
      });
      worker.onmessage = (e) => {
        worker.terminate();
        resolve(e.data);
      };
      worker.onerror = (e) =>
        reject(Error(e.message));
    })))).flat();
  const out = Object.fromEntries(regimes.map((env) => {
    const rows = results.filter((r) =>
      r.regime === env
    );
    eq(rows.length, 128 * ROUNDS);
    const sum = (f: (r: Result) => number) =>
      rows.reduce((n, r) =>
        n + f(r), 0);
    for (
      const key of Object.keys(rows[0].exposure) as (keyof Result["exposure"])[]
    ) {
      eq(sum((r) => r.exposure[key]), report.exposure[env][key]);
    }
    const totals = (trait: "cap" | "fading" | "contradiction") => {
      const n = counter();
      for (const key of Object.keys(n) as (keyof Count)[]) {
        n[key] = sum((r) => r[trait][key]);
      }
      return n;
    };
    return [env, {
      passages: rows.length,
      signalBirths: sum((r) => r.contacts),
      personalObservations: sum((r) => r.observations),
      cap: totals("cap"),
      fading: totals("fading"),
      contradiction: totals("contradiction"),
    }];
  }));
  console.log(JSON.stringify(out, null, 2));
}
