import {
  DAY,
  buildDevGeometry,
  cloneDevGenome,
  devnet,
  homogenizeDevGenome,
  meanPairwiseModuleDiv,
  type DevGenome,
  type DevMode,
} from "../../../../apps/lab/src/devnet/model.ts";

const SEEDS = [1801, 1802, 1803, 1804, 1805, 1806, 1807, 1808];
const MODES: DevMode[] = ["evolve", "fixed_genome", "neutral_duplication", "uniform_world"];
const TICKS = 30 * DAY; // 28,800 ticks

interface RunSummary {
  seed: number;
  mode: DevMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  meanLen: number;
  meanExpr: number;
  exprDivL1: number;
  allModDivL1: number;
  morphDisparity: number;
  totalMeals: number;
  maxGeneration: number;
  genomesSample: DevGenome[];
}

function morphDisparity(bodies: ReturnType<typeof devnet>["bodies"]): number {
  const n = bodies.length;
  if (n < 4) return 0;
  const vecs = bodies.map((b) => [
    b.geom.photoAreaTop / 50,
    b.geom.thrustLever / 4,
    b.geom.jawCrushFactor / 2,
    b.geom.toughness / 15,
    b.geom.frontalDrag / 2,
    b.geom.netDensity / 200,
  ]);
  const mean = [0, 0, 0, 0, 0, 0];
  for (const v of vecs) for (let d = 0; d < 6; d++) mean[d] += v[d] / n;
  let vSum = 0;
  for (const v of vecs) for (let d = 0; d < 6; d++) vSum += (v[d] - mean[d]) ** 2;
  return Math.sqrt(vSum / n);
}

function runSingle(seed: number, mode: DevMode): RunSummary {
  const w = devnet(seed, { mode });
  let matterErrors = 0;
  for (let i = 0; i < TICKS; i++) {
    w.step();
    if ((i + 1) % 2400 === 0) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  try { w.check(); } catch { matterErrors++; }

  const pop = w.bodies.length;
  const denom = Math.max(1, pop);
  const maxSlots = mode === "neutral_duplication" ? 2 : 8;
  let lenS = 0, exprS = 0, exprDivS = 0, allDivS = 0;
  for (const b of w.bodies) {
    lenS += b.genome.modules.length;
    exprS += b.expressedCount;
    const built = buildDevGeometry(b.genome, b.mass, maxSlots);
    const exprMods = built.expressedIndices.map((idx) => b.genome.modules[idx]);
    exprDivS += meanPairwiseModuleDiv(exprMods);
    allDivS += meanPairwiseModuleDiv(b.genome.modules);
  }

  // Deterministic stride sample of up to 32 genomes for frozen competition & homogenization assays
  const genomesSample: DevGenome[] = [];
  if (pop > 0) {
    for (let k = 0; k < 32; k++) {
      genomesSample.push(cloneDevGenome(w.bodies[Math.floor((k * pop) / 32)].genome));
    }
  }

  return {
    seed, mode, survived: pop > 0, matterErrors, finalPop: pop,
    meanLen: pop > 0 ? lenS / denom : 0,
    meanExpr: pop > 0 ? exprS / denom : 0,
    exprDivL1: pop > 0 ? exprDivS / denom : 0,
    allModDivL1: pop > 0 ? allDivS / denom : 0,
    morphDisparity: morphDisparity(w.bodies),
    totalMeals: w.totalMeals,
    maxGeneration: w.maxGeneration,
    genomesSample,
  };
}

function runCompetition(seed: number, gA: DevGenome[], gB: DevGenome[]): number {
  if (gA.length === 0 || gB.length === 0) return 0.5;
  const founders: Array<{ genome: DevGenome; tag: number }> = [];
  for (let i = 0; i < 32; i++) {
    founders.push({ genome: cloneDevGenome(gA[i % gA.length]), tag: 1 });
    founders.push({ genome: cloneDevGenome(gB[i % gB.length]), tag: 0 });
  }
  const w = devnet(seed, { mode: "evolve", founderGenomes: founders, mutationOff: true });
  for (let i = 0; i < 4 * DAY; i++) w.step();
  w.check();
  const n = w.bodies.length;
  if (n === 0) return 0.5;
  return w.bodies.filter((b) => b.cohortTag === 1).length / n;
}

function pairedBootstrap(diffs: number[], nBoot = 2000): { mean: number; ci95: [number, number]; wins: number } {
  const n = diffs.length;
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const wins = diffs.filter((d) => d > 0).length;
  const samples: number[] = [];
  let s = 181818;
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
  const mode = Deno.args[2] as DevMode;
  console.log(JSON.stringify(runSingle(seed, mode)));
  Deno.exit(0);
}

const jobs: Array<{ seed: number; mode: DevMode }> = [];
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
      `  done ${job.mode.padEnd(19)} seed=${job.seed} pop=${parsed.finalPop} len=${parsed.meanLen.toFixed(2)} expr=${parsed.meanExpr.toFixed(2)} div=${parsed.exprDivL1.toFixed(2)} disp=${parsed.morphDisparity.toFixed(3)}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
results.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode) || a.seed - b.seed);

const get = (m: DevMode, s: number) => results.find((r) => r.mode === m && r.seed === s)!;

// Run frozen-genome assays: (1) evolve vs fixed_genome 50/50 competition, (2) evolve native vs homogenized falsifier!
const compEvVsFixed: number[] = [];
const compNatVsHom: number[] = [];
for (const s of SEEDS) {
  const ev = get("evolve", s);
  const fx = get("fixed_genome", s);
  const s1 = runCompetition(s + 81000, ev.genomesSample, fx.genomesSample);
  const homSample = ev.genomesSample.map((g) => homogenizeDevGenome(g));
  const s2 = runCompetition(s + 82000, ev.genomesSample, homSample);
  compEvVsFixed.push(s1);
  compNatVsHom.push(s2);
  console.log(`  assay seed=${s} evolve_vs_fixed=${(s1 * 100).toFixed(1)}% native_vs_homog=${(s2 * 100).toFixed(1)}%`);
}

const byMode: Record<string, Record<string, number>> = {};
for (const m of MODES) {
  const rs = results.filter((r) => r.mode === m);
  const avg = (fn: (r: RunSummary) => number) => rs.reduce((a, r) => a + fn(r), 0) / rs.length;
  byMode[m] = {
    survived: rs.filter((r) => r.survived).length,
    n: rs.length,
    finalPop: avg((r) => r.finalPop),
    meanLen: avg((r) => r.meanLen),
    meanExpr: avg((r) => r.meanExpr),
    exprDivL1: avg((r) => r.exprDivL1),
    allModDivL1: avg((r) => r.allModDivL1),
    morphDisparity: avg((r) => r.morphDisparity),
    totalMeals: avg((r) => r.totalMeals),
  };
}

const contrasts = {
  evolve_vs_neutral_len: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanLen - get("neutral_duplication", s).meanLen)),
  evolve_vs_neutral_expr: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanExpr - get("neutral_duplication", s).meanExpr)),
  evolve_vs_fixed_exprDiv: pairedBootstrap(SEEDS.map((s) => get("evolve", s).exprDivL1 - get("fixed_genome", s).exprDivL1)),
  evolve_vs_neutralAll_div: pairedBootstrap(SEEDS.map((s) => get("evolve", s).exprDivL1 - get("neutral_duplication", s).allModDivL1)),
  evolve_vs_uniform_disp: pairedBootstrap(SEEDS.map((s) => get("evolve", s).morphDisparity - get("uniform_world", s).morphDisparity)),
  assay_evolve_vs_fixed_share: pairedBootstrap(compEvVsFixed.map((v) => v - 0.5)),
  assay_native_vs_homog_share: pairedBootstrap(compNatVsHom.map((v) => v - 0.5)),
};

const outPath = new URL("./evidence/results.json", import.meta.url).pathname;
await Deno.mkdir(new URL("./evidence", import.meta.url).pathname, { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({
  seeds: SEEDS,
  ticks: TICKS,
  totalMatterErrors: results.reduce((a, r) => a + r.matterErrors, 0),
  byMode,
  contrasts,
  assays: SEEDS.map((s, i) => ({ seed: s, evolveVsFixedShare: compEvVsFixed[i], nativeVsHomogShare: compNatVsHom[i] })),
  runs: results.map(({ genomesSample: _gs, ...rest }) => rest),
}, null, 2));

console.log("\n=== ROUND 18 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
