import {
  DAY,
  assayReciprocalHabitatCOT,
  gait,
  type GaitBody,
  type GaitMode,
} from "../../../../apps/lab/src/gait/model.ts";

const SEEDS = [1701, 1702, 1703, 1704, 1705, 1706, 1707, 1708];
const MODES: GaitMode[] = ["evolve", "single_actuator", "no_bed_traction", "free_thrust"];
const TICKS = 30 * DAY; // 28,800 ticks

interface RunSummary {
  seed: number;
  mode: GaitMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  meanFin: number;
  meanJet: number;
  meanLeg: number;
  meanDuty: number;
  meanBedFrac: number;
  spearmanLegBed: number;
  bestSilhouette: number;
  legVar: number;
  finVar: number;
  jetVar: number;
  cotCrossover: number; // (finBedCOT - legBedCOT) + (legWaterCOT - finWaterCOT) capped
  legTopBedCOT: number;
  finTopBedCOT: number;
  legTopWaterCOT: number;
  finTopWaterCOT: number;
  totalMeals: number;
  maxGeneration: number;
}

function spearman(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 6) return 0;
  const rank = (arr: number[]) => {
    const idx = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
    const out = new Float64Array(n);
    for (let i = 0; i < n;) {
      let j = i;
      while (j + 1 < n && idx[j + 1].v === idx[i].v) j++;
      const r = (i + j) * 0.5;
      for (let k = i; k <= j; k++) out[idx[k].i] = r;
      i = j + 1;
    }
    return out;
  };
  const rx = rank(xs), ry = rank(ys);
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += rx[i]; my += ry[i]; }
  mx /= n; my /= n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const a = rx[i] - mx, b = ry[i] - my;
    num += a * b; dx += a * a; dy += b * b;
  }
  return dx > 1e-9 && dy > 1e-9 ? num / Math.sqrt(dx * dy) : 0;
}

function bestSimplexSilhouette(bodies: GaitBody[]): number {
  const n = bodies.length;
  if (n < 12) return 0;
  // Normalized actuator simplex + duty feature vectors
  const pts = bodies.map((b) => [b.genome.act.fin / 6, b.genome.act.jet / 6, b.genome.act.leg / 6, b.genome.duty / 8]);
  const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2], (a[3] - b[3]) * 0.5);
  let best = 0;
  for (const k of [2, 3]) {
    const ctrs: number[][] = [];
    for (let c = 0; c < k; c++) ctrs.push([...pts[Math.floor((c * n) / k)]]);
    const assign = new Int32Array(n);
    for (let it = 0; it < 12; it++) {
      for (let i = 0; i < n; i++) {
        let bi = 0, bd = Infinity;
        for (let c = 0; c < k; c++) { const d = dist(pts[i], ctrs[c]); if (d < bd) { bd = d; bi = c; } }
        assign[i] = bi;
      }
      for (let c = 0; c < k; c++) {
        const sum = [0, 0, 0, 0];
        let cnt = 0;
        for (let i = 0; i < n; i++) if (assign[i] === c) { for (let d = 0; d < 4; d++) sum[d] += pts[i][d]; cnt++; }
        if (cnt > 0) for (let d = 0; d < 4; d++) ctrs[c][d] = sum[d] / cnt;
      }
    }
    const counts = new Int32Array(k);
    for (let i = 0; i < n; i++) counts[assign[i]]++;
    if (Math.min(...counts) < Math.max(4, n * 0.10)) continue;
    let silSum = 0;
    for (let i = 0; i < n; i++) {
      const ci = assign[i];
      let aSum = 0, aCnt = 0;
      const bSums = new Float64Array(k), bCnts = new Int32Array(k);
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const d = dist(pts[i], pts[j]);
        if (assign[j] === ci) { aSum += d; aCnt++; }
        else { bSums[assign[j]] += d; bCnts[assign[j]]++; }
      }
      const a = aCnt > 0 ? aSum / aCnt : 0;
      let b = Infinity;
      for (let c = 0; c < k; c++) if (c !== ci && bCnts[c] > 0) b = Math.min(b, bSums[c] / bCnts[c]);
      silSum += Math.max(a, b) > 1e-9 ? (b - a) / Math.max(a, b) : 0;
    }
    best = Math.max(best, silSum / n);
  }
  return best;
}

function runSingle(seed: number, mode: GaitMode): RunSummary {
  const w = gait(seed, { mode });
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
  const meanFin = w.bodies.reduce((a, b) => a + b.genome.act.fin, 0) / denom;
  const meanJet = w.bodies.reduce((a, b) => a + b.genome.act.jet, 0) / denom;
  const meanLeg = w.bodies.reduce((a, b) => a + b.genome.act.leg, 0) / denom;
  const meanDuty = w.bodies.reduce((a, b) => a + b.genome.duty, 0) / denom;
  const bedFracs = w.bodies.map((b) => (b.totalTicks > 0 ? b.bedTicks / b.totalTicks : 0));
  const meanBedFrac = bedFracs.reduce((a, x) => a + x, 0) / denom;
  const legVar = w.bodies.reduce((a, b) => a + (b.genome.act.leg - meanLeg) ** 2, 0) / denom;
  const finVar = w.bodies.reduce((a, b) => a + (b.genome.act.fin - meanFin) ** 2, 0) / denom;
  const jetVar = w.bodies.reduce((a, b) => a + (b.genome.act.jet - meanJet) ** 2, 0) / denom;
  const spearmanLegBed = spearman(w.bodies.map((b) => b.genome.act.leg), bedFracs);
  const bestSilhouette = bestSimplexSilhouette(w.bodies);

  // Reciprocal frozen-genome habitat assay: top-quartile leg vs bottom-quartile leg (top fin+jet)
  let legTopBedCOT = 0, finTopBedCOT = 0, legTopWaterCOT = 0, finTopWaterCOT = 0;
  if (pop >= 16) {
    const byLeg = [...w.bodies].sort((a, b) => b.genome.act.leg - a.genome.act.leg);
    const q = Math.max(4, Math.min(16, Math.floor(pop / 4)));
    const highLeg = byLeg.slice(0, q);
    const highSwm = byLeg.slice(pop - q);
    const avgCOT = (arr: GaitBody[], onBed: boolean) =>
      arr.reduce((acc, b) => acc + Math.min(2.0, assayReciprocalHabitatCOT(b.genome, onBed).cot), 0) / arr.length;
    legTopBedCOT = avgCOT(highLeg, true);
    finTopBedCOT = avgCOT(highSwm, true);
    legTopWaterCOT = avgCOT(highLeg, false);
    finTopWaterCOT = avgCOT(highSwm, false);
  }
  const cotCrossover = (finTopBedCOT - legTopBedCOT) + (legTopWaterCOT - finTopWaterCOT);

  return {
    seed, mode, survived: pop > 0, matterErrors, finalPop: pop,
    meanFin, meanJet, meanLeg, meanDuty, meanBedFrac,
    spearmanLegBed, bestSilhouette, legVar, finVar, jetVar,
    cotCrossover, legTopBedCOT, finTopBedCOT, legTopWaterCOT, finTopWaterCOT,
    totalMeals: w.totalMeals, maxGeneration: w.maxGeneration,
  };
}

function pairedBootstrap(diffs: number[], nBoot = 2000): { mean: number; ci95: [number, number]; wins: number } {
  const n = diffs.length;
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const wins = diffs.filter((d) => d > 0).length;
  const samples: number[] = [];
  let s = 171717;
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
  const mode = Deno.args[2] as GaitMode;
  console.log(JSON.stringify(runSingle(seed, mode)));
  Deno.exit(0);
}

const jobs: Array<{ seed: number; mode: GaitMode }> = [];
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
      `  done ${job.mode.padEnd(15)} seed=${job.seed} pop=${parsed.finalPop} [f=${parsed.meanFin.toFixed(2)} j=${parsed.meanJet.toFixed(2)} l=${parsed.meanLeg.toFixed(2)}] ρ=${parsed.spearmanLegBed.toFixed(3)} sil=${parsed.bestSilhouette.toFixed(3)} xover=${parsed.cotCrossover.toFixed(4)}`,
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
    meanFin: avg((r) => r.meanFin),
    meanJet: avg((r) => r.meanJet),
    meanLeg: avg((r) => r.meanLeg),
    meanDuty: avg((r) => r.meanDuty),
    meanBedFrac: avg((r) => r.meanBedFrac),
    spearmanLegBed: avg((r) => r.spearmanLegBed),
    bestSilhouette: avg((r) => r.bestSilhouette),
    legVar: avg((r) => r.legVar),
    cotCrossover: avg((r) => r.cotCrossover),
    totalMeals: avg((r) => r.totalMeals),
  };
}

const get = (m: GaitMode, s: number) => results.find((r) => r.mode === m && r.seed === s)!;
const contrasts = {
  evolve_vs_single_spearman: pairedBootstrap(SEEDS.map((s) => get("evolve", s).spearmanLegBed - get("single_actuator", s).spearmanLegBed)),
  evolve_vs_noTrac_spearman: pairedBootstrap(SEEDS.map((s) => get("evolve", s).spearmanLegBed - get("no_bed_traction", s).spearmanLegBed)),
  evolve_vs_noTrac_leg: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanLeg - get("no_bed_traction", s).meanLeg)),
  evolve_vs_single_sil: pairedBootstrap(SEEDS.map((s) => get("evolve", s).bestSilhouette - get("single_actuator", s).bestSilhouette)),
  evolve_vs_single_xover: pairedBootstrap(SEEDS.map((s) => get("evolve", s).cotCrossover - get("single_actuator", s).cotCrossover)),
  evolve_vs_free_pop: pairedBootstrap(SEEDS.map((s) => get("evolve", s).finalPop - get("free_thrust", s).finalPop)),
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

console.log("\n=== ROUND 17 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
