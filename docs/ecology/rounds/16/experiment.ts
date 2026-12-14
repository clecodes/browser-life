import {
  DAY,
  expectedBiteYield,
  popcount8,
  venom,
  type EpochCohortEntry,
  type VenomMode,
} from "../../../../apps/lab/src/venom/model.ts";

const SEEDS = [1601, 1602, 1603, 1604, 1605, 1606, 1607, 1608];
const MODES: VenomMode[] = ["evolve", "neutral_tags", "static_chemistry", "predation_off"];
const TICKS = 30 * DAY; // 28,800 ticks

interface RunSummary {
  seed: number;
  mode: VenomMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  meanToxinLoad: number;
  meanDetoxLoad: number;
  predationBites: number;
  chemicalSpits: number;
  meanNonKinContactH: number;
  shuffledH: number;
  alignDeltaH: number;
  top5Turnover: number;
  nativeDiagExcess: number;
  stdDiagExcess: number;
  stdPastAdv: number;
  stdMatrix: number[][];
  maxGeneration: number;
}

function evalMatrix(epochs: EpochCohortEntry[][], standardizeLoads: boolean): { matrix: number[][]; diagExcess: number; pastAdv: number } {
  const m = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    const predsAll = epochs[i].filter((e) => e.jawForce >= 12);
    const preds = predsAll.length >= 6 ? predsAll : epochs[i];
    for (let j = 0; j < 3; j++) {
      const preys = epochs[j];
      if (preds.length === 0 || preys.length === 0) { m[i][j] = 0; continue; }
      let sum = 0, cnt = 0;
      for (let a = 0; a < preds.length; a++) {
        const p = preds[a];
        for (let b = 0; b < preys.length; b++) {
          const q = preys[b];
          if (p.founderId === q.founderId) continue;
          const tLoad = standardizeLoads ? 3 : q.toxinLoad;
          const dLoad = standardizeLoads ? 3 : p.detoxLoad;
          sum += expectedBiteYield(q.toxinKey, tLoad, p.detoxKey, dLoad);
          cnt++;
        }
      }
      m[i][j] = cnt > 0 ? sum / cnt : 0;
    }
  }
  // Double-center to remove predator-row and prey-column main effects (Sol 6.1 council requirement)
  const rowM = [0, 0, 0], colM = [0, 0, 0];
  let grand = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) { rowM[i] += m[i][j] / 3; colM[j] += m[i][j] / 3; grand += m[i][j] / 9; }
  }
  const tilde = m.map((row, i) => row.map((v, j) => v - rowM[i] - colM[j] + grand));
  const diag = (tilde[0][0] + tilde[1][1] + tilde[2][2]) / 3;
  const off = (tilde[0][1] + tilde[0][2] + tilde[1][0] + tilde[1][2] + tilde[2][0] + tilde[2][1]) / 6;
  const past = (tilde[1][0] + tilde[2][1]) / 2;
  const future = (tilde[0][1] + tilde[1][2]) / 2;
  return { matrix: m, diagExcess: diag - off, pastAdv: past - future };
}

function top5TurnoverFrac(day10: EpochCohortEntry[], day30: EpochCohortEntry[]): number {
  const c10 = new Map<number, number>();
  for (const e of day10) c10.set(e.toxinKey, (c10.get(e.toxinKey) ?? 0) + 1);
  const top5 = [...c10.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k);
  if (top5.length === 0) return 0;
  const present30 = new Set(day30.map((e) => e.toxinKey));
  let gone = 0;
  for (const k of top5) if (!present30.has(k)) gone++;
  return gone / top5.length;
}

function meanShuffledNonKinH(cohort: EpochCohortEntry[]): number {
  const preds = cohort.filter((e) => e.jawForce >= 12);
  if (preds.length === 0 || cohort.length === 0) return 4.0;
  let sum = 0, cnt = 0;
  for (const p of preds) {
    for (const q of cohort) {
      if (p.founderId === q.founderId) continue;
      sum += popcount8(q.toxinKey ^ p.detoxKey);
      cnt++;
    }
  }
  return cnt > 0 ? sum / cnt : 4.0;
}

function runSingle(seed: number, mode: VenomMode): RunSummary {
  const w = venom(seed, { mode });
  let matterErrors = 0;
  const epochs: EpochCohortEntry[][] = [];
  for (let i = 0; i < TICKS; i++) {
    w.step();
    if ((i + 1) === 10 * DAY || (i + 1) === 20 * DAY || (i + 1) === 30 * DAY) {
      epochs.push(w.snapshotCohort());
    }
    if ((i + 1) % 2400 === 0) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  try { w.check(); } catch { matterErrors++; }

  const pop = w.bodies.length;
  const denom = Math.max(1, pop);
  const meanToxinLoad = w.bodies.reduce((a, b) => a + b.genome.toxinLoad, 0) / denom;
  const meanDetoxLoad = w.bodies.reduce((a, b) => a + b.genome.detoxLoad, 0) / denom;
  const nat = evalMatrix(epochs, false);
  const std = evalMatrix(epochs, true);
  const shufH = meanShuffledNonKinH(epochs[2] ?? []);
  const contactH = w.meanNonKinContactH;

  return {
    seed, mode, survived: pop > 0, matterErrors, finalPop: pop,
    meanToxinLoad, meanDetoxLoad,
    predationBites: w.predationBites,
    chemicalSpits: w.chemicalSpits,
    meanNonKinContactH: contactH,
    shuffledH: shufH,
    alignDeltaH: shufH - contactH,
    top5Turnover: top5TurnoverFrac(epochs[0] ?? [], epochs[2] ?? []),
    nativeDiagExcess: nat.diagExcess,
    stdDiagExcess: std.diagExcess,
    stdPastAdv: std.pastAdv,
    stdMatrix: std.matrix,
    maxGeneration: w.maxGeneration,
  };
}

function pairedBootstrap(diffs: number[], nBoot = 2000): { mean: number; ci95: [number, number]; wins: number } {
  const n = diffs.length;
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const wins = diffs.filter((d) => d > 0).length;
  const samples: number[] = [];
  let s = 161616;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let b = 0; b < nBoot; b++) {
    let acc = 0;
    for (let i = 0; i < n; i++) acc += diffs[Math.floor(rand() * n)];
    samples.push(acc / n);
  }
  samples.sort((a, b) => a - b);
  return { mean, ci95: [samples[Math.floor(0.025 * nBoot)], samples[Math.floor(0.975 * nBoot)]], wins };
}

if (Deno.args[0] === "--worker") {
  const seed = Number(Deno.args[1]);
  const mode = Deno.args[2] as VenomMode;
  console.log(JSON.stringify(runSingle(seed, mode)));
  Deno.exit(0);
}

const jobs: Array<{ seed: number; mode: VenomMode }> = [];
for (const mode of MODES) for (const seed of SEEDS) jobs.push({ seed, mode });

const results: RunSummary[] = [];
const CONCURRENCY = 4;
let cursor = 0;
const selfUrl = new URL(import.meta.url).pathname;

async function worker() {
  while (cursor < jobs.length) {
    const job = jobs[cursor++];
    const cmd = new Deno.Command(Deno.execPath(), {
      args: ["run", "-A", "--no-lock", selfUrl, "--worker", String(job.seed), job.mode],
      stdout: "piped", stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
    const parsed = JSON.parse(new TextDecoder().decode(out.stdout).trim()) as RunSummary;
    results.push(parsed);
    console.log(
      `  done ${job.mode.padEnd(16)} seed=${job.seed} pop=${parsed.finalPop} tL=${parsed.meanToxinLoad.toFixed(2)} dL=${parsed.meanDetoxLoad.toFixed(2)} spits=${parsed.chemicalSpits} diagStd=${parsed.stdDiagExcess.toFixed(3)} turn=${(parsed.top5Turnover * 100).toFixed(0)}%`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
results.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode) || a.seed - b.seed);

const byMode: Record<string, Record<string, number>> = {};
for (const m of MODES) {
  const rs = results.filter((r) => r.mode === m);
  const avg = (fn: (r: RunSummary) => number) => rs.reduce((a, r) => a + fn(r), 0) / rs.length;
  byMode[m] = {
    survived: rs.filter((r) => r.survived).length,
    n: rs.length,
    finalPop: avg((r) => r.finalPop),
    meanToxinLoad: avg((r) => r.meanToxinLoad),
    meanDetoxLoad: avg((r) => r.meanDetoxLoad),
    predationBites: avg((r) => r.predationBites),
    chemicalSpits: avg((r) => r.chemicalSpits),
    meanNonKinContactH: avg((r) => r.meanNonKinContactH),
    alignDeltaH: avg((r) => r.alignDeltaH),
    top5Turnover: avg((r) => r.top5Turnover),
    nativeDiagExcess: avg((r) => r.nativeDiagExcess),
    stdDiagExcess: avg((r) => r.stdDiagExcess),
    stdPastAdv: avg((r) => r.stdPastAdv),
  };
}

const get = (m: VenomMode, s: number) => results.find((r) => r.mode === m && r.seed === s)!;
const contrasts = {
  evolve_vs_neutral_stdDiag: pairedBootstrap(SEEDS.map((s) => get("evolve", s).stdDiagExcess - get("neutral_tags", s).stdDiagExcess)),
  evolve_vs_neutral_natDiag: pairedBootstrap(SEEDS.map((s) => get("evolve", s).nativeDiagExcess - get("neutral_tags", s).nativeDiagExcess)),
  static_vs_neutral_stdDiag: pairedBootstrap(SEEDS.map((s) => get("static_chemistry", s).stdDiagExcess - get("neutral_tags", s).stdDiagExcess)),
  evolve_vs_neutral_toxinLoad: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanToxinLoad - get("neutral_tags", s).meanToxinLoad)),
  evolve_vs_predOff_toxinLoad: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanToxinLoad - get("predation_off", s).meanToxinLoad)),
  evolve_vs_neutral_detoxLoad: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanDetoxLoad - get("neutral_tags", s).meanDetoxLoad)),
  evolve_vs_neutral_alignH: pairedBootstrap(SEEDS.map((s) => get("evolve", s).alignDeltaH - get("neutral_tags", s).alignDeltaH)),
};

const outPath = new URL("./evidence/results.json", import.meta.url).pathname;
await Deno.mkdir(new URL("./evidence", import.meta.url).pathname, { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({
  seeds: SEEDS,
  ticks: TICKS,
  totalMatterErrors: results.reduce((a, r) => a + r.matterErrors, 0),
  byMode,
  contrasts,
  runs: results,
}, null, 2));

console.log("\n=== ROUND 16 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
