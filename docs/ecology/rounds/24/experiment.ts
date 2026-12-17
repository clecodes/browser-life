// Round 24 biofilm pre-registered 4-arm confirmation (8 unseen seeds 2401..2408, 30 days = 28,800 ticks)
// Run: deno run -A --no-lock docs/ecology/rounds/24/experiment.ts
import { biofilm, DAY, FLOOR_Y, type BiofilmMode } from "../../../../apps/lab/src/biofilm/model.ts";

const SEEDS = [2401, 2402, 2403, 2404, 2405, 2406, 2407, 2408];
const MODES: BiofilmMode[] = ["evolve", "matrix_ghost", "well_mixed_N", "static_mat"];
const TICKS = 30 * DAY;
const CONCURRENCY = 8;

interface RunRec {
  seed: number;
  mode: BiofilmMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanEcmSecrete: number;
  benthicEcmSecrete: number;
  benthicBiomass: number;
  totalEcm: number;
  medianEcm: number;
  ecmDeposited: number;
  bedNTotal: number;
  corrEcmBedN: number;
  matVsBareNRatio: number;
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
  mx /= n; my /= n;
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
  }
  return dx2 > 1e-12 && dy2 > 1e-12 ? num / Math.sqrt(dx2 * dy2) : 0;
}

if (Deno.args.includes("--worker")) {
  const seed = Number(Deno.args[Deno.args.indexOf("--seed") + 1]);
  const mode = Deno.args[Deno.args.indexOf("--mode") + 1] as BiofilmMode;
  const w = biofilm(seed, { mode });
  let matterErrors = 0;
  let corrSum = 0, ratioSum = 0, sampN = 0;

  for (let tk = 1; tk <= TICKS; tk++) {
    w.step();
    if (tk % 2400 === 0) { try { w.check(); } catch { matterErrors++; } }
    if (tk >= 20 * DAY && tk % 480 === 0) {
      const xs: number[] = [], ys: number[] = [];
      let matN = 0, matC = 0, bareN = 0, bareC = 0;
      for (let c = 0; c < w.ecmMass.length; c++) {
        const em = w.ecmMass[c], bn = w.nutrient[c];
        xs.push(em); ys.push(bn);
        if (em >= 2) { matN += bn; matC++; } else { bareN += bn; bareC++; }
      }
      corrSum += pearson(xs, ys);
      const r = matC > 0 && bareC > 0 && bareN > 0 ? (matN / matC) / (bareN / bareC) : 1;
      ratioSum += r;
      sampN++;
    }
  }
  try { w.check(); } catch { matterErrors++; }

  const n = w.bodies.length;
  let allSec = 0, benSec = 0, benCnt = 0, benBio = 0;
  for (const b of w.bodies) {
    allSec += b.genome.ecmSecrete;
    if (b.y <= FLOOR_Y + 200) { benSec += b.genome.ecmSecrete; benCnt++; benBio += b.mass; }
  }
  const sortedEcm = Array.from(w.ecmMass).sort((a, b) => a - b);
  const medianEcm = sortedEcm[sortedEcm.length >> 1];
  let bedNTotal = 0;
  for (let c = 0; c < w.ecmMass.length; c++) bedNTotal += w.nutrient[c];

  const rec: RunRec = {
    seed, mode, survived: n >= 10, matterErrors, finalPop: n, maxGeneration: w.maxGeneration,
    meanEcmSecrete: n > 0 ? allSec / n : 0,
    benthicEcmSecrete: benCnt > 0 ? benSec / benCnt : (n > 0 ? allSec / n : 0),
    benthicBiomass: benBio,
    totalEcm: w.ecmTotal(),
    medianEcm,
    ecmDeposited: w.ecmDeposited,
    bedNTotal,
    corrEcmBedN: sampN > 0 ? corrSum / sampN : 0,
    matVsBareNRatio: sampN > 0 ? ratioSum / sampN : 1,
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

const jobs: Array<{ seed: number; mode: BiofilmMode }> = [];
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
      `  done ${rec.mode.padEnd(13)} seed=${rec.seed} pop=${rec.finalPop} bSec=${rec.benthicEcmSecrete.toFixed(2)} ecmM=${rec.totalEcm} med=${rec.medianEcm} corrN=${rec.corrEcmBedN.toFixed(2)} ratN=${rec.matVsBareNRatio.toFixed(2)}`,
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
    meanEcmSecrete: avg((r) => r.meanEcmSecrete),
    benthicEcmSecrete: avg((r) => r.benthicEcmSecrete),
    benthicBiomass: avg((r) => r.benthicBiomass),
    totalEcm: avg((r) => r.totalEcm),
    medianEcm: avg((r) => r.medianEcm),
    ecmDeposited: avg((r) => r.ecmDeposited),
    bedNTotal: avg((r) => r.bedNTotal),
    corrEcmBedN: avg((r) => r.corrEcmBedN),
    matVsBareNRatio: avg((r) => r.matVsBareNRatio),
  };
}

const getRec = (mode: BiofilmMode, seed: number) => results.find((r) => r.mode === mode && r.seed === seed)!;
const contrasts = {
  F1_benSec_evolve_vs_ghost: pairedBoot(SEEDS.map((s) => getRec("evolve", s).benthicEcmSecrete - getRec("matrix_ghost", s).benthicEcmSecrete), 2401),
  F2_benSec_evolve_vs_static: pairedBoot(SEEDS.map((s) => getRec("evolve", s).benthicEcmSecrete - getRec("static_mat", s).benthicEcmSecrete), 2402),
  F3_benSec_evolve_vs_wellMixed: pairedBoot(SEEDS.map((s) => getRec("evolve", s).benthicEcmSecrete - getRec("well_mixed_N", s).benthicEcmSecrete), 2403),
  F4_corrN_evolve_vs_ghost: pairedBoot(SEEDS.map((s) => getRec("evolve", s).corrEcmBedN - getRec("matrix_ghost", s).corrEcmBedN), 2404),
  F5_benBio_evolve_vs_ghost: pairedBoot(SEEDS.map((s) => getRec("evolve", s).benthicBiomass - getRec("matrix_ghost", s).benthicBiomass), 2405),
};

const totalMatterErrors = results.reduce((a, r) => a + r.matterErrors, 0);
const outObj = { seeds: SEEDS, ticks: TICKS, totalMatterErrors, byMode, contrasts, runs: results };
await Deno.mkdir("docs/ecology/rounds/24/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/24/evidence/results.json", JSON.stringify(outObj, null, 2));
console.log("\n=== ROUND 24 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
