// Round 22 endo pre-registered 4-arm confirmation (8 unseen seeds 2201..2208, 30 days = 28,800 ticks)
// Run: deno run -A --no-lock docs/ecology/rounds/22/experiment.ts
import { endo, photoTotal, DAY, type EndoMode } from "../../../../apps/lab/src/endo/model.ts";

const SEEDS = [2201, 2202, 2203, 2204, 2205, 2206, 2207, 2208];
const MODES: EndoMode[] = ["evolve", "exchange_off", "equal_mass_only", "solitary_only"];
const TICKS = 30 * DAY;
const CONCURRENCY = 8;

interface RunRec {
  seed: number;
  mode: EndoMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanDockAff: number;
  meanExportE: number;
  meanExportN: number;
  meanMass: number;
  massStd: number;
  smallFrac: number;
  carriedFracLate: number;
  horizontalAcq: number;
  verticalAcq: number;
  energyExchanged: number;
  nutrientExchanged: number;
  recipFracLate: number;
  compSignedExcess: number; // mean(photo_sym - photo_host) - within-census same-size shuffle
  compAbsExcess: number; // mean(|photo_sym - photo_host|) - within-census same-size shuffle
  rawPhotoDiff: number;
}

if (Deno.args.includes("--worker")) {
  const seed = Number(Deno.args[Deno.args.indexOf("--seed") + 1]);
  const mode = Deno.args[Deno.args.indexOf("--mode") + 1] as EndoMode;
  const w = endo(seed, { mode });
  let matterErrors = 0;

  let compSignedSum = 0, compAbsSum = 0, rawDiffSum = 0, compN = 0;

  for (let tk = 1; tk <= TICKS; tk++) {
    w.step();
    if (tk % 2400 === 0) {
      try { w.check(); } catch { matterErrors++; }
    }
    // Sample late complementarity against within-census same-size shuffled pairs
    if (tk >= 20 * DAY && tk % 480 === 0) {
      const byId = new Map(w.bodies.map((b) => [b.id, b]));
      const pairs: Array<{ hPhoto: number; sPhoto: number; hMass: number; sMass: number }> = [];
      for (const h of w.bodies) {
        for (const rid of h.residents) {
          const s = byId.get(rid);
          if (s) pairs.push({ hPhoto: photoTotal(h.genome), sPhoto: photoTotal(s.genome), hMass: h.mass, sMass: s.mass });
        }
      }
      if (pairs.length >= 2) {
        let obsSigned = 0, obsAbs = 0;
        for (const p of pairs) { obsSigned += p.sPhoto - p.hPhoto; obsAbs += Math.abs(p.sPhoto - p.hPhoto); }
        obsSigned /= pairs.length;
        obsAbs /= pairs.length;
        // Same-size population baseline: mean photo of all census bodies within ±1 of sMass minus ±2 of hMass
        let baseSigned = 0, shufAbs = 0;
        for (let k = 0; k < pairs.length; k++) {
          const p = pairs[k];
          let sSum = 0, sCnt = 0, hSum = 0, hCnt = 0;
          for (const b of w.bodies) {
            const ph = photoTotal(b.genome);
            if (Math.abs(b.mass - p.sMass) <= 1) { sSum += ph; sCnt++; }
            if (Math.abs(b.mass - p.hMass) <= 2) { hSum += ph; hCnt++; }
          }
          const expS = sCnt > 0 ? sSum / sCnt : p.sPhoto;
          const expH = hCnt > 0 ? hSum / hCnt : p.hPhoto;
          baseSigned += expS - expH;
          const q = pairs[(k + 1) % pairs.length];
          shufAbs += Math.abs(q.sPhoto - p.hPhoto);
        }
        baseSigned /= pairs.length;
        shufAbs /= pairs.length;
        compSignedSum += obsSigned - baseSigned;
        compAbsSum += obsAbs - shufAbs;
        rawDiffSum += obsSigned;
        compN++;
      }
    }
  }
  try { w.check(); } catch { matterErrors++; }

  const n = w.bodies.length;
  const survived = n >= 10;
  let sumDock = 0, sumExpE = 0, sumExpN = 0, sumMass = 0, smallCnt = 0;
  for (const b of w.bodies) {
    sumDock += b.genome.dockAff;
    sumExpE += b.genome.exportE;
    sumExpN += b.genome.exportN;
    sumMass += b.mass;
    if (b.mass <= 3) smallCnt++;
  }
  const meanMass = n > 0 ? sumMass / n : 0;
  let varMass = 0;
  for (const b of w.bodies) varMass += (b.mass - meanMass) ** 2;
  const massStd = n > 1 ? Math.sqrt(varMass / n) : 0;

  const rec: RunRec = {
    seed,
    mode,
    survived,
    matterErrors,
    finalPop: n,
    maxGeneration: w.maxGeneration,
    meanDockAff: n > 0 ? sumDock / n : 0,
    meanExportE: n > 0 ? sumExpE / n : 0,
    meanExportN: n > 0 ? sumExpN / n : 0,
    meanMass,
    massStd,
    smallFrac: n > 0 ? smallCnt / n : 0,
    carriedFracLate: w.lateBodyTicks > 0 ? w.lateCarriedTicks / w.lateBodyTicks : 0,
    horizontalAcq: w.horizontalAcquisitions,
    verticalAcq: w.verticalAcquisitions,
    energyExchanged: w.energyExchanged,
    nutrientExchanged: w.nutrientExchanged,
    recipFracLate: w.recipWindowTotal > 0 ? w.recipWindowHits / w.recipWindowTotal : 0,
    compSignedExcess: compN > 0 ? compSignedSum / compN : 0,
    compAbsExcess: compN > 0 ? compAbsSum / compN : 0,
    rawPhotoDiff: compN > 0 ? rawDiffSum / compN : 0,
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

const jobs: Array<{ seed: number; mode: EndoMode }> = [];
for (const mode of MODES) for (const seed of SEEDS) jobs.push({ seed, mode });

const results: RunRec[] = [];
let idx = 0;
async function workerLoop() {
  while (idx < jobs.length) {
    const job = jobs[idx++];
    const cmd = new Deno.Command(Deno.execPath(), {
      args: ["run", "-A", "--no-lock", new URL(import.meta.url).pathname, "--worker", "--seed", String(job.seed), "--mode", job.mode],
      stdout: "piped",
      stderr: "piped",
    });
    const out = await cmd.output();
    const txt = new TextDecoder().decode(out.stdout);
    const line = txt.split("\n").find((l) => l.startsWith("REC_JSON:"));
    if (!line) {
      console.error("Worker failed:", job, new TextDecoder().decode(out.stderr));
      Deno.exit(1);
    }
    const rec: RunRec = JSON.parse(line.slice("REC_JSON:".length));
    results.push(rec);
    console.log(
      `  done ${rec.mode.padEnd(15)} seed=${rec.seed} pop=${rec.finalPop} dock=${rec.meanDockAff.toFixed(2)} car=${(rec.carriedFracLate * 100).toFixed(1)}% E=${rec.energyExchanged} N=${rec.nutrientExchanged} recip=${(rec.recipFracLate * 100).toFixed(1)}% dPh=${rec.rawPhotoDiff.toFixed(2)}`,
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
    meanDockAff: avg((r) => r.meanDockAff),
    meanExportE: avg((r) => r.meanExportE),
    meanExportN: avg((r) => r.meanExportN),
    meanMass: avg((r) => r.meanMass),
    massStd: avg((r) => r.massStd),
    smallFrac: avg((r) => r.smallFrac),
    carriedFracLate: avg((r) => r.carriedFracLate),
    horizontalAcq: avg((r) => r.horizontalAcq),
    verticalAcq: avg((r) => r.verticalAcq),
    energyExchanged: avg((r) => r.energyExchanged),
    nutrientExchanged: avg((r) => r.nutrientExchanged),
    recipFracLate: avg((r) => r.recipFracLate),
    compSignedExcess: avg((r) => r.compSignedExcess),
    compAbsExcess: avg((r) => r.compAbsExcess),
    rawPhotoDiff: avg((r) => r.rawPhotoDiff),
  };
}

const getRec = (mode: EndoMode, seed: number) => results.find((r) => r.mode === mode && r.seed === seed)!;
const contrasts = {
  P1_dock_evolve_vs_solitary: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanDockAff - getRec("solitary_only", s).meanDockAff), 2201),
  P1_dock_evolve_vs_exchOff: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanDockAff - getRec("exchange_off", s).meanDockAff), 2202),
  P1b_carried_evolve_vs_exchOff: pairedBoot(SEEDS.map((s) => getRec("evolve", s).carriedFracLate - getRec("exchange_off", s).carriedFracLate), 2203),
  P2_rawPhotoDiff_evolve: pairedBoot(SEEDS.map((s) => getRec("evolve", s).rawPhotoDiff), 2204),
  P2_compAbs_evolve_vs_equal: pairedBoot(SEEDS.map((s) => getRec("evolve", s).compAbsExcess - getRec("equal_mass_only", s).compAbsExcess), 2205),
  P3_recip_evolve_vs_equal: pairedBoot(SEEDS.map((s) => getRec("evolve", s).recipFracLate - getRec("equal_mass_only", s).recipFracLate), 2206),
  heldout_massStd_evolve_vs_solitary: pairedBoot(SEEDS.map((s) => getRec("evolve", s).massStd - getRec("solitary_only", s).massStd), 2207),
};

const totalMatterErrors = results.reduce((a, r) => a + r.matterErrors, 0);
const outObj = { seeds: SEEDS, ticks: TICKS, totalMatterErrors, byMode, contrasts, runs: results };
await Deno.mkdir("docs/ecology/rounds/22/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/22/evidence/results.json", JSON.stringify(outObj, null, 2));
console.log("\n=== ROUND 22 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
