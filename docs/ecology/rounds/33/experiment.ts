import { DAY, signaling, type SignalingMode } from "../../../../apps/lab/src/signaling/model.ts";

const SEEDS = [3301, 3302, 3303, 3304, 3305, 3306, 3307, 3308];
const MODES: SignalingMode[] = ["evolve", "signal_off", "deception_blocked", "predator_blind"];
const TICKS = 30 * DAY;

interface RunRec {
  mode: SignalingMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  spearmanSigToxin: number;
  meanSigAmp: number;
  meanToxinLoad: number;
  meanDetoxLoad: number;
  defendedHueEntropy: number;
  batesianMimicCount: number;
  batesianMimicFrac: number;
  mimicBitePerContact: number;
  undefSilentBitePerContact: number;
  lurePredCount: number;
  lurePredFrac: number;
  deltaBiteRate: number;
  deltaBiteRateAblated: number;
  meanW16: number;
  biteGateAbstentions: number;
  biteGateAttempts: number;
  venomRejects: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as SignalingMode;
  const seed = Number(Deno.args[2]);
  const w = signaling(seed, { mode });
  let errors = 0;
  for (let i = 0; i < TICKS; i++) {
    w.step();
    if (i > 0 && i % 2400 === 0) {
      try { w.check(); } catch { errors++; }
    }
  }
  try { w.check(); } catch { errors++; }
  const pop = w.getPopSummary();
  const swap = w.getCueSwapAssay();
  const swapAbl = w.getCueSwapAblated();
  const rec: RunRec = {
    mode, seed,
    survived: w.bodies.length > 0,
    matterErrors: errors,
    finalPop: w.bodies.length,
    maxGeneration: w.maxGeneration,
    spearmanSigToxin: pop.spearmanSigToxin,
    meanSigAmp: pop.meanSigAmp,
    meanToxinLoad: pop.meanToxinLoad,
    meanDetoxLoad: pop.meanDetoxLoad,
    defendedHueEntropy: pop.defendedHueEntropy,
    batesianMimicCount: pop.batesianMimicCount,
    batesianMimicFrac: pop.batesianMimicFrac,
    mimicBitePerContact: pop.mimicBitePerContact,
    undefSilentBitePerContact: pop.undefSilentBitePerContact,
    lurePredCount: pop.lurePredCount,
    lurePredFrac: pop.lurePredFrac,
    deltaBiteRate: swap.deltaBiteRate,
    deltaBiteRateAblated: swapAbl.deltaBiteRate,
    meanW16: swap.meanW16,
    biteGateAbstentions: w.biteGateAbstentions,
    biteGateAttempts: w.biteGateAttempts,
    venomRejects: w.venomRejects,
  };
  console.log("RESULT_JSON:" + JSON.stringify(rec));
  Deno.exit(0);
}

function pairedBoot(a: number[], b: number[], seed: number) {
  const diffs = a.map((v, i) => v - b[i]);
  let s = seed >>> 0;
  const rng = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const means: number[] = [];
  for (let k = 0; k < 2000; k++) {
    let sum = 0;
    for (let i = 0; i < diffs.length; i++) sum += diffs[Math.floor(rng() * diffs.length)];
    means.push(sum / diffs.length);
  }
  means.sort((x, y) => x - y);
  return {
    mean: diffs.reduce((x, y) => x + y, 0) / diffs.length,
    ci95: [means[50], means[1950]],
    wins: diffs.filter((x) => x > 0).length,
  };
}

const jobs: Array<{ mode: SignalingMode; seed: number }> = [];
for (const mode of MODES) for (const seed of SEEDS) jobs.push({ mode, seed });

const rows: RunRec[] = [];
const CONC = 8;
let cursor = 0;
async function workerLoop() {
  while (cursor < jobs.length) {
    const job = jobs[cursor++];
    const cmd = new Deno.Command("deno", {
      args: ["run", "-A", "--no-lock", import.meta.url, "--worker", job.mode, String(job.seed)],
      stdout: "piped", stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
    const line = new TextDecoder().decode(out.stdout).split("\n").find((l) => l.startsWith("RESULT_JSON:"));
    if (!line) throw new Error("Missing RESULT_JSON");
    const rec = JSON.parse(line.slice("RESULT_JSON:".length)) as RunRec;
    rows.push(rec);
    console.log(`  done ${rec.mode.padEnd(18)} seed=${rec.seed} pop=${rec.finalPop} rho=${rec.spearmanSigToxin.toFixed(2)} sig=${rec.meanSigAmp.toFixed(2)} H=${rec.defendedHueEntropy.toFixed(2)} dBite=${rec.deltaBiteRate.toFixed(2)} abst=${rec.biteGateAbstentions} err=${rec.matterErrors}`);
  }
}
await Promise.all(Array.from({ length: CONC }, () => workerLoop()));

const byMode = (m: SignalingMode) => rows.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed);
const meanOf = (arr: RunRec[], fn: (r: RunRec) => number) => arr.reduce((s, r) => s + fn(r), 0) / arr.length;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode(m);
  summary[m] = {
    survived: rs.filter((r) => r.survived).length,
    n: rs.length,
    matterErrors: rs.reduce((s, r) => s + r.matterErrors, 0),
    finalPop: meanOf(rs, (r) => r.finalPop),
    maxGeneration: meanOf(rs, (r) => r.maxGeneration),
    spearmanSigToxin: meanOf(rs, (r) => r.spearmanSigToxin),
    meanSigAmp: meanOf(rs, (r) => r.meanSigAmp),
    meanToxinLoad: meanOf(rs, (r) => r.meanToxinLoad),
    defendedHueEntropy: meanOf(rs, (r) => r.defendedHueEntropy),
    batesianMimicCount: meanOf(rs, (r) => r.batesianMimicCount),
    batesianMimicFrac: meanOf(rs, (r) => r.batesianMimicFrac),
    lurePredCount: meanOf(rs, (r) => r.lurePredCount),
    lurePredFrac: meanOf(rs, (r) => r.lurePredFrac),
    deltaBiteRate: meanOf(rs, (r) => r.deltaBiteRate),
    meanW16: meanOf(rs, (r) => r.meanW16),
    biteGateAbstentions: meanOf(rs, (r) => r.biteGateAbstentions),
    venomRejects: meanOf(rs, (r) => r.venomRejects),
  };
}

const ev = byMode("evolve"), off = byMode("signal_off"), hon = byMode("deception_blocked"), bl = byMode("predator_blind");
const contrasts = {
  P1_rho_ev_vs_off: pairedBoot(ev.map((r) => r.spearmanSigToxin), off.map((r) => r.spearmanSigToxin), 3311),
  P1_rho_ev_vs_blind: pairedBoot(ev.map((r) => r.spearmanSigToxin), bl.map((r) => r.spearmanSigToxin), 3312),
  P1_deltaBite_ev_vs_off: pairedBoot(ev.map((r) => r.deltaBiteRate), off.map((r) => r.deltaBiteRate), 3313),
  P1_deltaBite_ev_vs_blind: pairedBoot(ev.map((r) => r.deltaBiteRate), bl.map((r) => r.deltaBiteRate), 3314),
  P2_hueH_ev_vs_off: pairedBoot(ev.map((r) => r.defendedHueEntropy), off.map((r) => r.defendedHueEntropy), 3315),
  P2_sigAmp_ev_vs_off: pairedBoot(ev.map((r) => r.meanSigAmp), off.map((r) => r.meanSigAmp), 3316),
  P2_mimicFrac_ev_vs_honest: pairedBoot(ev.map((r) => r.batesianMimicFrac), hon.map((r) => r.batesianMimicFrac), 3317),
  P2_mimicFrac_ev_vs_blind: pairedBoot(ev.map((r) => r.batesianMimicFrac), bl.map((r) => r.batesianMimicFrac), 3318),
  P2_lureFrac_ev_vs_off: pairedBoot(ev.map((r) => r.lurePredFrac), off.map((r) => r.lurePredFrac), 3319),
};

await Deno.mkdir("docs/ecology/rounds/33/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/33/evidence/results.json", JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 33 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
