// Round 23 brood pre-registered 4-arm confirmation (8 unseen seeds 2301..2308, 30 days = 28,800 ticks)
// Run: deno run -A --no-lock docs/ecology/rounds/23/experiment.ts
import { brood, DAY, type BroodMode } from "../../../../apps/lab/src/brood/model.ts";

const SEEDS = [2301, 2302, 2303, 2304, 2305, 2306, 2307, 2308];
const MODES: BroodMode[] = ["evolve", "horizontal_only", "exchange_off", "solitary_only"];
const TICKS = 30 * DAY;
const CONCURRENCY = 8;

interface RunRec {
  seed: number;
  mode: BroodMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanPackBias: number;
  meanNestBias: number;
  meanDockAff: number;
  meanExportE: number;
  meanExportN: number;
  carriedFracLate: number;
  energyPerHostLate: number;
  energyExchanged: number;
  nutrientExchanged: number;
  recipFracLate: number;
  occupiedMoundTicks: number;
  moundsGe8: number;
  verticalAcq: number;
  natalRetentions: number;
}

if (Deno.args.includes("--worker")) {
  const seed = Number(Deno.args[Deno.args.indexOf("--seed") + 1]);
  const mode = Deno.args[Deno.args.indexOf("--mode") + 1] as BroodMode;
  const w = brood(seed, { mode });
  let matterErrors = 0;
  for (let tk = 1; tk <= TICKS; tk++) {
    w.step();
    if (tk % 2400 === 0) { try { w.check(); } catch { matterErrors++; } }
  }
  try { w.check(); } catch { matterErrors++; }

  const n = w.bodies.length;
  let sumPack = 0, sumNest = 0, sumDock = 0, sumExpE = 0, sumExpN = 0;
  for (const b of w.bodies) {
    sumPack += b.genome.packBias; sumNest += b.genome.nestBias;
    sumDock += b.genome.dockAff; sumExpE += b.genome.exportE; sumExpN += b.genome.exportN;
  }
  let moundsGe8 = 0;
  for (const m of w.mounds) if (m.mass >= 8) moundsGe8++;

  const rec: RunRec = {
    seed, mode, survived: n >= 10, matterErrors, finalPop: n, maxGeneration: w.maxGeneration,
    meanPackBias: n > 0 ? sumPack / n : 0,
    meanNestBias: n > 0 ? sumNest / n : 0,
    meanDockAff: n > 0 ? sumDock / n : 0,
    meanExportE: n > 0 ? sumExpE / n : 0,
    meanExportN: n > 0 ? sumExpN / n : 0,
    carriedFracLate: w.lateBodyTicks > 0 ? w.lateCarriedTicks / w.lateBodyTicks : 0,
    energyPerHostLate: w.lateHostTicks > 0 ? (w.lateEnergyExchanged * 1000) / w.lateHostTicks : 0,
    energyExchanged: w.energyExchanged,
    nutrientExchanged: w.nutrientExchanged,
    recipFracLate: w.recipWindowTotal > 0 ? w.recipWindowHits / w.recipWindowTotal : 0,
    occupiedMoundTicks: w.occupiedMoundTicks,
    moundsGe8,
    verticalAcq: w.verticalAcquisitions,
    natalRetentions: w.natalRetentions,
  };
  console.log("REC_JSON:" + JSON.stringify(rec));
  Deno.exit(0);
}

function pairedBoot(vals: number[], seedBase: number) {
  const n = vals.length;
  const mean = vals.reduce((a, b) => a + b, 0) / n;
  const wins = vals.filter((v) => v > 0).length;
  let s = seedBase >>> 0;
  const nextU = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const samples: number[] = [];
  for (let b = 0; b < 2000; b++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += vals[Math.floor(nextU() * n)];
    samples.push(sum / n);
  }
  samples.sort((a, b) => a - b);
  return { mean, ci95: [samples[50], samples[1950]], wins };
}

const jobs: Array<{ seed: number; mode: BroodMode }> = [];
for (const mode of MODES) for (const seed of SEEDS) jobs.push({ seed, mode });

const results: RunRec[] = [];
let idx = 0;
async function workerLoop() {
  while (idx < jobs.length) {
    const job = jobs[idx++];
    const cmd = new Deno.Command(Deno.execPath(), {
      args: ["run", "-A", "--no-lock", new URL(import.meta.url).pathname, "--worker", "--seed", String(job.seed), "--mode", job.mode],
      stdout: "piped", stderr: "piped",
    });
    const out = await cmd.output();
    const txt = new TextDecoder().decode(out.stdout);
    const line = txt.split("\n").find((l) => l.startsWith("REC_JSON:"));
    if (!line) { console.error("Worker failed:", job, new TextDecoder().decode(out.stderr)); Deno.exit(1); }
    const rec: RunRec = JSON.parse(line.slice("REC_JSON:".length));
    results.push(rec);
    console.log(
      `  done ${rec.mode.padEnd(15)} seed=${rec.seed} pop=${rec.finalPop} pack=${rec.meanPackBias.toFixed(2)} nest=${rec.meanNestBias.toFixed(2)} expE=${rec.meanExportE.toFixed(2)} E/h=${rec.energyPerHostLate.toFixed(1)} occM=${rec.occupiedMoundTicks}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => workerLoop()));

const byMode: Record<string, Record<string, number>> = {};
for (const mode of MODES) {
  const rs = results.filter((r) => r.mode === mode);
  const avg = (fn: (r: RunRec) => number) => rs.reduce((a, r) => a + fn(r), 0) / rs.length;
  byMode[mode] = {
    survived: rs.filter((r) => r.survived).length,
    n: rs.length,
    finalPop: avg((r) => r.finalPop),
    maxGeneration: avg((r) => r.maxGeneration),
    meanPackBias: avg((r) => r.meanPackBias),
    meanNestBias: avg((r) => r.meanNestBias),
    meanDockAff: avg((r) => r.meanDockAff),
    meanExportE: avg((r) => r.meanExportE),
    meanExportN: avg((r) => r.meanExportN),
    carriedFracLate: avg((r) => r.carriedFracLate),
    energyPerHostLate: avg((r) => r.energyPerHostLate),
    energyExchanged: avg((r) => r.energyExchanged),
    nutrientExchanged: avg((r) => r.nutrientExchanged),
    recipFracLate: avg((r) => r.recipFracLate),
    occupiedMoundTicks: avg((r) => r.occupiedMoundTicks),
    moundsGe8: avg((r) => r.moundsGe8),
    verticalAcq: avg((r) => r.verticalAcq),
    natalRetentions: avg((r) => r.natalRetentions),
  };
}

const getRec = (mode: BroodMode, seed: number) => results.find((r) => r.mode === mode && r.seed === seed)!;
const contrasts = {
  F1_pack_evolve_vs_solitary: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanPackBias - getRec("solitary_only", s).meanPackBias), 2301),
  F1_nest_evolve_vs_solitary: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanNestBias - getRec("solitary_only", s).meanNestBias), 2302),
  F2_pack_evolve_vs_exchOff: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanPackBias - getRec("exchange_off", s).meanPackBias), 2303),
  F3_expE_evolve_vs_horiz: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanExportE - getRec("horizontal_only", s).meanExportE), 2304),
  F3_EperHost_evolve_vs_horiz: pairedBoot(SEEDS.map((s) => getRec("evolve", s).energyPerHostLate - getRec("horizontal_only", s).energyPerHostLate), 2305),
  F4_occMounds_evolve_vs_horiz: pairedBoot(SEEDS.map((s) => getRec("evolve", s).occupiedMoundTicks - getRec("horizontal_only", s).occupiedMoundTicks), 2306),
  recip_evolve_vs_horiz: pairedBoot(SEEDS.map((s) => getRec("evolve", s).recipFracLate - getRec("horizontal_only", s).recipFracLate), 2307),
};

const totalMatterErrors = results.reduce((a, r) => a + r.matterErrors, 0);
const outObj = { seeds: SEEDS, ticks: TICKS, totalMatterErrors, byMode, contrasts, runs: results };
await Deno.mkdir("docs/ecology/rounds/23/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/23/evidence/results.json", JSON.stringify(outObj, null, 2));
console.log("\n=== ROUND 23 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
