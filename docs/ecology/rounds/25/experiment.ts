// Round 25 holobiont pre-registered 2x2 factorial confirmation (8 unseen seeds 2501..2508, 30 days = 28,800 ticks)
// Run: deno run -A --no-lock docs/ecology/rounds/25/experiment.ts
import { holobiont, DAY, FLOOR_Y, type HolobiontMode } from "../../../../apps/lab/src/holobiont/model.ts";

const SEEDS = [2501, 2502, 2503, 2504, 2505, 2506, 2507, 2508];
const MODES: HolobiontMode[] = ["evolve", "no_symbiosis", "no_engineering", "solitary_only"];
const TICKS = 30 * DAY;
const CONCURRENCY = 8;

interface RunRec {
  seed: number;
  mode: HolobiontMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  livingMatterShare: number;
  benthicBiomass: number;
  pelagicBiomass: number;
  bothGuildsCoexist: boolean;
  meanPackBias: number;
  meanEcmSecrete: number;
  energyPerHostLate: number;
  energyExchanged: number;
  nutrientExchanged: number;
  carriedFracLate: number;
  verticalAcq: number;
  totalEcm: number;
  endpointReefMass: number;
}

if (Deno.args.includes("--worker")) {
  const seed = Number(Deno.args[Deno.args.indexOf("--seed") + 1]);
  const mode = Deno.args[Deno.args.indexOf("--mode") + 1] as HolobiontMode;
  const w = holobiont(seed, { mode });
  let matterErrors = 0;
  for (let tk = 1; tk <= TICKS; tk++) {
    w.step();
    if (tk % 2400 === 0) { try { w.check(); } catch { matterErrors++; } }
  }
  try { w.check(); } catch { matterErrors++; }

  const n = w.bodies.length;
  let benBio = 0, pelBio = 0, packS = 0, ecmS = 0;
  for (const b of w.bodies) {
    if (b.y <= FLOOR_Y + 240) benBio += b.mass;
    else pelBio += b.mass;
    packS += b.genome.packBias;
    ecmS += b.genome.ecmSecrete;
  }

  const rec: RunRec = {
    seed, mode, survived: n >= 10, matterErrors, finalPop: n, maxGeneration: w.maxGeneration,
    livingMatterShare: w.livingMatterTotal() / w.totalMatter,
    benthicBiomass: benBio,
    pelagicBiomass: pelBio,
    bothGuildsCoexist: benBio >= 200 && pelBio >= 200,
    meanPackBias: n > 0 ? packS / n : 0,
    meanEcmSecrete: n > 0 ? ecmS / n : 0,
    energyPerHostLate: w.lateHostTicks > 0 ? (w.lateEnergyExchanged * 1000) / w.lateHostTicks : 0,
    energyExchanged: w.energyExchanged,
    nutrientExchanged: w.nutrientExchanged,
    carriedFracLate: w.lateBodyTicks > 0 ? w.lateCarriedTicks / w.lateBodyTicks : 0,
    verticalAcq: w.verticalAcquisitions,
    totalEcm: w.ecmTotal(),
    endpointReefMass: w.moundMassTotal(),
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

const jobs: Array<{ seed: number; mode: HolobiontMode }> = [];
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
      `  done ${rec.mode.padEnd(14)} seed=${rec.seed} pop=${rec.finalPop} livN=${(rec.livingMatterShare * 100).toFixed(1)}% ben=${rec.benthicBiomass} pel=${rec.pelagicBiomass} E/h=${rec.energyPerHostLate.toFixed(1)}`,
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
    coexistCount: rs.filter((r) => r.bothGuildsCoexist).length,
    finalPop: avg((r) => r.finalPop),
    maxGeneration: avg((r) => r.maxGeneration),
    livingMatterShare: avg((r) => r.livingMatterShare),
    benthicBiomass: avg((r) => r.benthicBiomass),
    pelagicBiomass: avg((r) => r.pelagicBiomass),
    meanPackBias: avg((r) => r.meanPackBias),
    meanEcmSecrete: avg((r) => r.meanEcmSecrete),
    energyPerHostLate: avg((r) => r.energyPerHostLate),
    energyExchanged: avg((r) => r.energyExchanged),
    nutrientExchanged: avg((r) => r.nutrientExchanged),
    carriedFracLate: avg((r) => r.carriedFracLate),
    verticalAcq: avg((r) => r.verticalAcq),
    totalEcm: avg((r) => r.totalEcm),
  };
}

const getRec = (mode: HolobiontMode, seed: number) => results.find((r) => r.mode === mode && r.seed === seed)!;
const contrasts = {
  P1_synergy_livingShare: pairedBoot(
    SEEDS.map((s) => (getRec("evolve", s).livingMatterShare - getRec("no_symbiosis", s).livingMatterShare) - (getRec("no_engineering", s).livingMatterShare - getRec("solitary_only", s).livingMatterShare)),
    2501,
  ),
  P1b_livingShare_evolve_vs_solitary: pairedBoot(SEEDS.map((s) => getRec("evolve", s).livingMatterShare - getRec("solitary_only", s).livingMatterShare), 2502),
  P3_EperHost_evolve_vs_noEng: pairedBoot(SEEDS.map((s) => getRec("evolve", s).energyPerHostLate - getRec("no_engineering", s).energyPerHostLate), 2503),
  P4_pack_evolve_vs_solitary: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanPackBias - getRec("solitary_only", s).meanPackBias), 2504),
  P4_ecmSec_evolve_vs_solitary: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanEcmSecrete - getRec("solitary_only", s).meanEcmSecrete), 2505),
};

const totalMatterErrors = results.reduce((a, r) => a + r.matterErrors, 0);
const outObj = { seeds: SEEDS, ticks: TICKS, totalMatterErrors, byMode, contrasts, runs: results };
await Deno.mkdir("docs/ecology/rounds/25/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/25/evidence/results.json", JSON.stringify(outObj, null, 2));
console.log("\n=== ROUND 25 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
