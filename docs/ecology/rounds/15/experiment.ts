import {
  DAY,
  cloneLarvaGenome,
  dispersalShift,
  larva,
  metaDistance,
  productionShift,
  type LarvaGenome,
  type LarvaMode,
} from "../../../../apps/lab/src/larva/model.ts";

const SEEDS = [1501, 1502, 1503, 1504, 1505, 1506, 1507, 1508];
const MODES: LarvaMode[] = ["evolve", "uniform_world", "no_ontogeny", "age_only"];
const TICKS = 30 * DAY; // 28,800 ticks

interface RunSummary {
  seed: number;
  mode: LarvaMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  larvaPop: number;
  adultPop: number;
  meanMetaDist: number;
  meanDispersalShift: number;
  meanProductionShift: number;
  meanCueThr: number;
  meanMinAge: number;
  metaCompleted: number;
  metaEnergySpent: number;
  meanSettledLight: number;
  stormDeaths: number;
  larvaTimeouts: number;
  maxGeneration: number;
  assayNormalPop: number;
  assaySwappedPop: number;
  assayAdultOnlyPop: number;
}

function assayBiphasic(seed: number, genomes: LarvaGenome[]): { normal: number; swapped: number; adultOnly: number } {
  if (genomes.length === 0) return { normal: 0, swapped: 0, adultOnly: 0 };
  const sample: LarvaGenome[] = [];
  for (let i = 0; i < 48; i++) sample.push(cloneLarvaGenome(genomes[i % genomes.length]));
  const runPlan = (plan: "normal" | "swapped" | "adult_only") => {
    const w = larva(seed + 50000, { mode: "evolve", founderGenomes: sample, mutationOff: true, forcedPlan: plan });
    for (let i = 0; i < 4 * DAY; i++) w.step();
    return w.births;
  };
  return {
    normal: runPlan("normal"),
    swapped: runPlan("swapped"),
    adultOnly: runPlan("adult_only"),
  };
}

function runSingle(seed: number, mode: LarvaMode): RunSummary {
  const w = larva(seed, { mode });
  let matterErrors = 0;
  for (let i = 0; i < TICKS; i++) {
    w.step();
    if ((i + 1) % 2400 === 0) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  try { w.check(); } catch { matterErrors++; }

  const pop = w.bodies.length;
  let larvaPop = 0, adultPop = 0;
  let dSum = 0, dispSum = 0, prodSum = 0, cueSum = 0, ageSum = 0;
  for (const b of w.bodies) {
    if (b.stage === "larva") larvaPop++;
    else if (b.stage === "adult") adultPop++;
    dSum += metaDistance(b.genome);
    dispSum += dispersalShift(b.genome);
    prodSum += productionShift(b.genome);
    cueSum += b.genome.cueThr;
    ageSum += b.genome.minAge;
  }
  const denom = Math.max(1, pop);
  const assay = mode === "evolve" ? assayBiphasic(seed, w.bodies.map((b) => b.genome)) : { normal: 0, swapped: 0, adultOnly: 0 };

  return {
    seed, mode, survived: pop > 0, matterErrors, finalPop: pop, larvaPop, adultPop,
    meanMetaDist: pop > 0 ? dSum / denom : 0,
    meanDispersalShift: pop > 0 ? dispSum / denom : 0,
    meanProductionShift: pop > 0 ? prodSum / denom : 0,
    meanCueThr: pop > 0 ? cueSum / denom : 0,
    meanMinAge: pop > 0 ? ageSum / denom : 0,
    metaCompleted: w.metaCompleted,
    metaEnergySpent: w.metaEnergySpent,
    meanSettledLight: w.meanSettledLight,
    stormDeaths: w.stormDeaths,
    larvaTimeouts: w.larvaTimeoutDeaths,
    maxGeneration: w.maxGeneration,
    assayNormalPop: assay.normal,
    assaySwappedPop: assay.swapped,
    assayAdultOnlyPop: assay.adultOnly,
  };
}

function pairedBootstrap(diffs: number[], nBoot = 2000): { mean: number; ci95: [number, number]; wins: number } {
  const n = diffs.length;
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const wins = diffs.filter((d) => d > 0).length;
  const samples: number[] = [];
  let s = 151515;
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
  const mode = Deno.args[2] as LarvaMode;
  console.log(JSON.stringify(runSingle(seed, mode)));
  Deno.exit(0);
}

const jobs: Array<{ seed: number; mode: LarvaMode }> = [];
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
      `  done ${job.mode.padEnd(13)} seed=${job.seed} pop=${parsed.finalPop} ΔL1=${parsed.meanMetaDist.toFixed(2)} disp=${parsed.meanDispersalShift.toFixed(2)} prod=${parsed.meanProductionShift.toFixed(2)} cue=${parsed.meanCueThr.toFixed(2)} setI=${parsed.meanSettledLight.toFixed(1)} meta=${parsed.metaCompleted}`,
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
    larvaPop: avg((r) => r.larvaPop),
    adultPop: avg((r) => r.adultPop),
    meanMetaDist: avg((r) => r.meanMetaDist),
    meanDispersalShift: avg((r) => r.meanDispersalShift),
    meanProductionShift: avg((r) => r.meanProductionShift),
    meanCueThr: avg((r) => r.meanCueThr),
    metaCompleted: avg((r) => r.metaCompleted),
    meanSettledLight: avg((r) => r.meanSettledLight),
    stormDeaths: avg((r) => r.stormDeaths),
    assayNormalPop: avg((r) => r.assayNormalPop),
    assaySwappedPop: avg((r) => r.assaySwappedPop),
    assayAdultOnlyPop: avg((r) => r.assayAdultOnlyPop),
  };
}

const get = (m: LarvaMode, s: number) => results.find((r) => r.mode === m && r.seed === s)!;
const contrasts = {
  evolve_vs_noOnt_metaDist: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanMetaDist - get("no_ontogeny", s).meanMetaDist)),
  evolve_vs_uniform_metaDist: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanMetaDist - get("uniform_world", s).meanMetaDist)),
  evolve_vs_noOnt_dispShift: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanDispersalShift - get("no_ontogeny", s).meanDispersalShift)),
  evolve_vs_noOnt_prodShift: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanProductionShift - get("no_ontogeny", s).meanProductionShift)),
  evolve_vs_ageOnly_settleLight: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanSettledLight - get("age_only", s).meanSettledLight)),
  evolve_assay_normal_vs_swapped: pairedBootstrap(SEEDS.map((s) => get("evolve", s).assayNormalPop - get("evolve", s).assaySwappedPop)),
  evolve_assay_normal_vs_adultOnly: pairedBootstrap(SEEDS.map((s) => get("evolve", s).assayNormalPop - get("evolve", s).assayAdultOnlyPop)),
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

console.log("\n=== ROUND 15 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
