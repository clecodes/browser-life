// Round 21 holdfast pre-registered 4-arm confirmation (8 unseen seeds 2101..2108, 30 days = 28,800 ticks)
// Run: deno run -A --no-lock docs/ecology/rounds/21/experiment.ts
import { holdfast, DAY, type HoldfastMode } from "../../../../apps/lab/src/holdfast/model.ts";

const SEEDS = [2101, 2102, 2103, 2104, 2105, 2106, 2107, 2108];
const MODES: HoldfastMode[] = ["evolve", "ghost_reef", "mobile_only", "static_reef"];
const TICKS = 30 * DAY; // 28,800 ticks
const CONCURRENCY = 8;

interface RunRec {
  seed: number;
  mode: HoldfastMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanSecrete: number;
  meanAnchor: number;
  covAnchorSecrete: number;
  anchoredFrac: number;
  tuckedFrac: number;
  endpointReefMass: number;
  moundsGe8: number;
  moundDeposited: number;
  moundEroded: number;
  blockedAttacks: number;
  predationBites: number;
  stormAnchoredFrac: number;
  holdfastDetachments: number;
}

if (Deno.args.includes("--worker")) {
  const seed = Number(Deno.args[Deno.args.indexOf("--seed") + 1]);
  const mode = Deno.args[Deno.args.indexOf("--mode") + 1] as HoldfastMode;
  const w = holdfast(seed, { mode });
  let matterErrors = 0;
  for (let tk = 1; tk <= TICKS; tk++) {
    w.step();
    if (tk % 2400 === 0) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  try { w.check(); } catch { matterErrors++; }

  const n = w.bodies.length;
  const survived = n >= 10;
  let sumSec = 0, sumAnc = 0;
  for (const b of w.bodies) { sumSec += b.genome.secrete; sumAnc += b.genome.anchor; }
  const meanSecrete = n > 0 ? sumSec / n : 0;
  const meanAnchor = n > 0 ? sumAnc / n : 0;
  let cov = 0;
  if (n > 1) {
    for (const b of w.bodies) cov += (b.genome.anchor - meanAnchor) * (b.genome.secrete - meanSecrete);
    cov /= n;
  }
  let moundsGe8 = 0;
  for (const m of w.mounds) if (m.mass >= 8) moundsGe8++;

  const rec: RunRec = {
    seed,
    mode,
    survived,
    matterErrors,
    finalPop: n,
    maxGeneration: w.maxGeneration,
    meanSecrete,
    meanAnchor,
    covAnchorSecrete: cov,
    anchoredFrac: w.totalBodyTicks > 0 ? w.anchoredBodyTicks / w.totalBodyTicks : 0,
    tuckedFrac: w.totalBodyTicks > 0 ? w.tuckedBodyTicks / w.totalBodyTicks : 0,
    endpointReefMass: w.moundMassTotal(),
    moundsGe8,
    moundDeposited: w.moundDeposited,
    moundEroded: w.moundEroded,
    blockedAttacks: w.blockedAttacks,
    predationBites: w.predationBites,
    stormAnchoredFrac: w.stormBedTicks > 0 ? w.stormAnchoredTicks / w.stormBedTicks : 0,
    holdfastDetachments: w.holdfastDetachments,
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

const jobs: Array<{ seed: number; mode: HoldfastMode }> = [];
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
      `  done ${rec.mode.padEnd(12)} seed=${rec.seed} pop=${rec.finalPop} sec=${rec.meanSecrete.toFixed(2)} anc=${rec.meanAnchor.toFixed(2)} cov=${rec.covAnchorSecrete.toFixed(3)} m>=8=${rec.moundsGe8} reefM=${rec.endpointReefMass} blk=${rec.blockedAttacks} stAnc=${(rec.stormAnchoredFrac * 100).toFixed(1)}%`,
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
    meanSecrete: avg((r) => r.meanSecrete),
    meanAnchor: avg((r) => r.meanAnchor),
    covAnchorSecrete: avg((r) => r.covAnchorSecrete),
    anchoredFrac: avg((r) => r.anchoredFrac),
    tuckedFrac: avg((r) => r.tuckedFrac),
    endpointReefMass: avg((r) => r.endpointReefMass),
    moundsGe8: avg((r) => r.moundsGe8),
    moundDeposited: avg((r) => r.moundDeposited),
    blockedAttacks: avg((r) => r.blockedAttacks),
    predationBites: avg((r) => r.predationBites),
    stormAnchoredFrac: avg((r) => r.stormAnchoredFrac),
  };
}

const getRec = (mode: HoldfastMode, seed: number) => results.find((r) => r.mode === mode && r.seed === seed)!;
const contrasts = {
  M_moundsGe8_evolve_vs_mobile: pairedBoot(SEEDS.map((s) => getRec("evolve", s).moundsGe8 - getRec("mobile_only", s).moundsGe8), 2101),
  P1_secrete_evolve_vs_ghost: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanSecrete - getRec("ghost_reef", s).meanSecrete), 2102),
  P1b_secrete_evolve_vs_static: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanSecrete - getRec("static_reef", s).meanSecrete), 2103),
  P2_cov_evolve_vs_ghost: pairedBoot(SEEDS.map((s) => getRec("evolve", s).covAnchorSecrete - getRec("ghost_reef", s).covAnchorSecrete), 2104),
  P2b_anchor_evolve_vs_ghost: pairedBoot(SEEDS.map((s) => getRec("evolve", s).meanAnchor - getRec("ghost_reef", s).meanAnchor), 2105),
  P3_blocked_evolve_vs_mobile: pairedBoot(SEEDS.map((s) => getRec("evolve", s).blockedAttacks - getRec("mobile_only", s).blockedAttacks), 2106),
  P3_stormAnc_evolve_vs_mobile: pairedBoot(SEEDS.map((s) => getRec("evolve", s).stormAnchoredFrac - getRec("mobile_only", s).stormAnchoredFrac), 2107),
};

const totalMatterErrors = results.reduce((a, r) => a + r.matterErrors, 0);
const outObj = { seeds: SEEDS, ticks: TICKS, totalMatterErrors, byMode, contrasts, runs: results };
await Deno.mkdir("docs/ecology/rounds/21/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/21/evidence/results.json", JSON.stringify(outObj, null, 2));
console.log("\n=== ROUND 21 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
