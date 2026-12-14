import {
  DAY,
  cloneSymbioGenome,
  photoTotal,
  symbio,
  type SymbioBody,
  type SymbioGenome,
  type SymbioMode,
} from "../../../../apps/lab/src/symbio/model.ts";
import { dist2 } from "../../../../apps/lab/src/tidepool/matter.ts";

const SEEDS = [1901, 1902, 1903, 1904, 1905, 1906, 1907, 1908];
const MODES: SymbioMode[] = ["evolve", "partner_shuffle", "exchange_off", "solitary_only"];
const TICKS = 30 * DAY; // 28,800 ticks

interface RunSummary {
  seed: number;
  mode: SymbioMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  meanDockAff: number;
  meanExportE: number;
  meanExportN: number;
  meanSanction: number;
  tetheredFracLate: number;
  docksFormed: number;
  energyExchanged: number;
  nutrientExchanged: number;
  sanctionsFired: number;
  recipFracLate: number;
  photoToHetFlowSign: number;
  partnerPhotoDiff: number;
  matchedContactPhotoDiff: number;
  compDeltaPhotoDiff: number;
  partnerPhotoCorr: number;
  matchedContactPhotoCorr: number;
  sameFounderFrac: number;
  assayNativePop: number;
  assayDissocPop: number;
  maxGeneration: number;
}

function pairStats(pairs: Array<[SymbioBody, SymbioBody]>): { diff: number; corr: number; sameFounder: number } {
  const n = pairs.length;
  if (n < 3) return { diff: 0, corr: 0, sameFounder: 0 };
  let diffS = 0, mA = 0, mB = 0, same = 0;
  for (const [a, b] of pairs) {
    const pA = photoTotal(a.genome), pB = photoTotal(b.genome);
    diffS += Math.abs(pA - pB);
    mA += pA; mB += pB;
    if (a.founderId === b.founderId) same++;
  }
  mA /= n; mB /= n;
  let num = 0, dA = 0, dB = 0;
  for (const [a, b] of pairs) {
    const x = photoTotal(a.genome) - mA, y = photoTotal(b.genome) - mB;
    num += x * y; dA += x * x; dB += y * y;
  }
  return {
    diff: diffS / n,
    corr: dA > 1e-9 && dB > 1e-9 ? num / Math.sqrt(dA * dB) : 0,
    sameFounder: same / n,
  };
}

function assayDissociation(seed: number, genomes: SymbioGenome[]): { nativePop: number; dissocPop: number } {
  if (genomes.length === 0) return { nativePop: 0, dissocPop: 0 };
  const sample: SymbioGenome[] = [];
  for (let i = 0; i < 64; i++) sample.push(cloneSymbioGenome(genomes[Math.floor((i * genomes.length) / 64)]));
  const runArm = (m: SymbioMode) => {
    const w = symbio(seed + 91000, { mode: m, founderGenomes: sample, mutationOff: true });
    for (let i = 0; i < 4 * DAY; i++) w.step();
    w.check();
    return w.bodies.length;
  };
  return { nativePop: runArm("evolve"), dissocPop: runArm("solitary_only") };
}

function runSingle(seed: number, mode: SymbioMode): RunSummary {
  const w = symbio(seed, { mode });
  let matterErrors = 0;
  const partPairs: Array<[SymbioBody, SymbioBody]> = [];
  const contactPairs: Array<[SymbioBody, SymbioBody]> = [];

  for (let i = 0; i < TICKS; i++) {
    w.step();
    if ((i + 1) >= 24 * DAY && (i + 1) % 960 === 0) {
      const byId = new Map<number, SymbioBody>();
      for (const b of w.bodies) byId.set(b.id, b);
      for (const lk of w.partners) {
        const a = byId.get(lk.aId), b = byId.get(lk.bId);
        if (a && b) partPairs.push([a, b]);
      }
      // Spatially matched untethered contact-distance (<= 110u) neighbor pairs (Opus 5.5 + Sol 6.1 null!)
      for (let a = 0; a < w.bodies.length; a++) {
        const ba = w.bodies[a];
        for (let b = a + 1; b < w.bodies.length; b++) {
          const bb = w.bodies[b];
          if (ba.partnerId === bb.id) continue;
          if (dist2(ba, bb) <= 110 * 110) contactPairs.push([ba, bb]);
        }
      }
    }
    if ((i + 1) % 2400 === 0) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  try { w.check(); } catch { matterErrors++; }

  const pop = w.bodies.length;
  const denom = Math.max(1, pop);
  const pStats = pairStats(partPairs);
  const cStats = pairStats(contactPairs);
  const dissoc = mode === "evolve" ? assayDissociation(seed, w.bodies.map((b) => b.genome)) : { nativePop: 0, dissocPop: 0 };

  return {
    seed, mode, survived: pop > 0, matterErrors, finalPop: pop,
    meanDockAff: w.bodies.reduce((a, b) => a + b.genome.dockAff, 0) / denom,
    meanExportE: w.bodies.reduce((a, b) => a + b.genome.exportE, 0) / denom,
    meanExportN: w.bodies.reduce((a, b) => a + b.genome.exportN, 0) / denom,
    meanSanction: w.bodies.reduce((a, b) => a + b.genome.sanction, 0) / denom,
    tetheredFracLate: w.tetheredFracLate,
    docksFormed: w.docksFormed,
    energyExchanged: w.energyExchanged,
    nutrientExchanged: w.nutrientExchanged,
    sanctionsFired: w.sanctionsFired,
    recipFracLate: w.recipFracLate,
    photoToHetFlowSign: w.photoToHetFlowSign,
    partnerPhotoDiff: pStats.diff,
    matchedContactPhotoDiff: cStats.diff,
    compDeltaPhotoDiff: pStats.diff - cStats.diff,
    partnerPhotoCorr: pStats.corr,
    matchedContactPhotoCorr: cStats.corr,
    sameFounderFrac: pStats.sameFounder,
    assayNativePop: dissoc.nativePop,
    assayDissocPop: dissoc.dissocPop,
    maxGeneration: w.maxGeneration,
  };
}

function pairedBootstrap(diffs: number[], nBoot = 2000): { mean: number; ci95: [number, number]; wins: number } {
  const n = diffs.length;
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const wins = diffs.filter((d) => d > 0).length;
  const samples: number[] = [];
  let s = 191919;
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
  const mode = Deno.args[2] as SymbioMode;
  console.log(JSON.stringify(runSingle(seed, mode)));
  Deno.exit(0);
}

const jobs: Array<{ seed: number; mode: SymbioMode }> = [];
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
      `  done ${job.mode.padEnd(15)} seed=${job.seed} pop=${parsed.finalPop} dock=${parsed.meanDockAff.toFixed(2)} teth=${(parsed.tetheredFracLate * 100).toFixed(1)}% E=${parsed.energyExchanged} N=${parsed.nutrientExchanged} Δdiff=${parsed.compDeltaPhotoDiff.toFixed(2)} recip=${(parsed.recipFracLate * 100).toFixed(1)}%`,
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
    meanDockAff: avg((r) => r.meanDockAff),
    meanExportE: avg((r) => r.meanExportE),
    meanExportN: avg((r) => r.meanExportN),
    meanSanction: avg((r) => r.meanSanction),
    tetheredFracLate: avg((r) => r.tetheredFracLate),
    energyExchanged: avg((r) => r.energyExchanged),
    nutrientExchanged: avg((r) => r.nutrientExchanged),
    recipFracLate: avg((r) => r.recipFracLate),
    photoToHetFlowSign: avg((r) => r.photoToHetFlowSign),
    compDeltaPhotoDiff: avg((r) => r.compDeltaPhotoDiff),
    partnerPhotoCorr: avg((r) => r.partnerPhotoCorr),
    matchedContactPhotoCorr: avg((r) => r.matchedContactPhotoCorr),
    sameFounderFrac: avg((r) => r.sameFounderFrac),
    assayNativePop: avg((r) => r.assayNativePop),
    assayDissocPop: avg((r) => r.assayDissocPop),
  };
}

const get = (m: SymbioMode, s: number) => results.find((r) => r.mode === m && r.seed === s)!;
const contrasts = {
  evolve_vs_solitary_dock: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanDockAff - get("solitary_only", s).meanDockAff)),
  evolve_vs_exchOff_dock: pairedBootstrap(SEEDS.map((s) => get("evolve", s).meanDockAff - get("exchange_off", s).meanDockAff)),
  evolve_vs_exchOff_teth: pairedBootstrap(SEEDS.map((s) => get("evolve", s).tetheredFracLate - get("exchange_off", s).tetheredFracLate)),
  evolve_vs_exchOff_recip: pairedBootstrap(SEEDS.map((s) => get("evolve", s).recipFracLate - get("exchange_off", s).recipFracLate)),
  evolve_compDelta: pairedBootstrap(SEEDS.map((s) => get("evolve", s).compDeltaPhotoDiff)),
  evolve_vs_shuffle_comp: pairedBootstrap(SEEDS.map((s) => get("evolve", s).compDeltaPhotoDiff - get("partner_shuffle", s).compDeltaPhotoDiff)),
  assay_native_vs_dissoc: pairedBootstrap(SEEDS.map((s) => get("evolve", s).assayNativePop - get("evolve", s).assayDissocPop)),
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

console.log("\n=== ROUND 19 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
