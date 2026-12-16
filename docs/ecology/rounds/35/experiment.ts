import { DAY, brain, type BrainMode } from "../../../../apps/lab/src/brain/model.ts";

const SEEDS = [3501, 3502, 3503, 3504, 3505, 3506, 3507, 3508];
const MODES: BrainMode[] = ["evolve", "plasticity_off", "reward_scrambled", "reactive_linear"];
const TICKS = 30 * DAY;
const ASSAY_TICK = 20 * DAY; // tick 19,200

interface RunRec {
  mode: BrainMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanEta: number;
  meanAbsRho: number;
  meanAbsF: number;
  nutritiousFrac: number;
  medLatencyExp: number;
  medLatencyNaive: number;
  medLatencySynReset: number;
  medLatencyLesion: number;
  meanAIPostExp: number;
  meanAIPostNaive: number;
  meanAIPostSynReset: number;
  meanAIPostLesion: number;
  meanAIPostNoFlip: number;
  epochFlips: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as BrainMode;
  const seed = Number(Deno.args[2]);
  const w = brain(seed, { mode });
  let errors = 0;
  let assay = {
    tested: 0,
    medLatencyExp: 1200, medLatencyNaive: 1200, medLatencySynReset: 1200, medLatencyLesion: 1200,
    meanAIPostExp: 0, meanAIPostNaive: 0, meanAIPostSynReset: 0, meanAIPostLesion: 0, meanAIPostNoFlip: 0,
  };
  for (let i = 1; i <= TICKS; i++) {
    w.step();
    if (i === ASSAY_TICK) assay = w.runReversalAssay();
    if (i % 2400 === 0) {
      try { w.check(); } catch { errors++; }
    }
  }
  try { w.check(); } catch { errors++; }
  const pop = w.summarizePop();
  const rec: RunRec = {
    mode, seed,
    survived: w.bodies.length > 0,
    matterErrors: errors,
    finalPop: w.bodies.length,
    maxGeneration: w.maxGeneration,
    meanEta: pop.meanEta,
    meanAbsRho: pop.meanAbsRho,
    meanAbsF: pop.meanAbsF,
    nutritiousFrac: pop.nutritiousFrac,
    medLatencyExp: assay.medLatencyExp,
    medLatencyNaive: assay.medLatencyNaive,
    medLatencySynReset: assay.medLatencySynReset,
    medLatencyLesion: assay.medLatencyLesion,
    meanAIPostExp: assay.meanAIPostExp,
    meanAIPostNaive: assay.meanAIPostNaive,
    meanAIPostSynReset: assay.meanAIPostSynReset,
    meanAIPostLesion: assay.meanAIPostLesion,
    meanAIPostNoFlip: assay.meanAIPostNoFlip,
    epochFlips: w.epochFlips,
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

const jobs: Array<{ mode: BrainMode; seed: number }> = [];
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
    console.log(`  done ${rec.mode.padEnd(18)} seed=${rec.seed} pop=${rec.finalPop} eta=${rec.meanEta.toFixed(2)} |F|=${rec.meanAbsF.toFixed(2)} nutr=${(rec.nutritiousFrac*100).toFixed(1)}% L=${rec.medLatencyExp} AI=${rec.meanAIPostExp.toFixed(3)} err=${rec.matterErrors}`);
  }
}
await Promise.all(Array.from({ length: CONC }, () => workerLoop()));

const byMode = (m: BrainMode) => rows.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed);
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
    meanEta: meanOf(rs, (r) => r.meanEta),
    meanAbsRho: meanOf(rs, (r) => r.meanAbsRho),
    meanAbsF: meanOf(rs, (r) => r.meanAbsF),
    nutritiousFrac: meanOf(rs, (r) => r.nutritiousFrac),
    medLatencyExp: meanOf(rs, (r) => r.medLatencyExp),
    medLatencyNaive: meanOf(rs, (r) => r.medLatencyNaive),
    medLatencySynReset: meanOf(rs, (r) => r.medLatencySynReset),
    medLatencyLesion: meanOf(rs, (r) => r.medLatencyLesion),
    meanAIPostExp: meanOf(rs, (r) => r.meanAIPostExp),
    meanAIPostNaive: meanOf(rs, (r) => r.meanAIPostNaive),
    meanAIPostSynReset: meanOf(rs, (r) => r.meanAIPostSynReset),
    meanAIPostLesion: meanOf(rs, (r) => r.meanAIPostLesion),
    meanAIPostNoFlip: meanOf(rs, (r) => r.meanAIPostNoFlip),
  };
}

const ev = byMode("evolve"), po = byMode("plasticity_off"), rs = byMode("reward_scrambled"), rl = byMode("reactive_linear");
const contrasts = {
  P1_lat_ev_vs_plastOff: pairedBoot(ev.map((r) => r.medLatencyExp), po.map((r) => r.medLatencyExp), 3511),
  P1_lat_ev_vs_scram: pairedBoot(ev.map((r) => r.medLatencyExp), rs.map((r) => r.medLatencyExp), 3512),
  P1_lat_ev_vs_reactive: pairedBoot(ev.map((r) => r.medLatencyExp), rl.map((r) => r.medLatencyExp), 3513),
  P1_AI_ev_vs_plastOff: pairedBoot(ev.map((r) => r.meanAIPostExp), po.map((r) => r.meanAIPostExp), 3514),
  P1_AI_ev_vs_scram: pairedBoot(ev.map((r) => r.meanAIPostExp), rs.map((r) => r.meanAIPostExp), 3515),
  P1_AI_exp_vs_naive: pairedBoot(ev.map((r) => r.meanAIPostExp), ev.map((r) => r.meanAIPostNaive), 3516),
  P1_AI_exp_vs_synReset: pairedBoot(ev.map((r) => r.meanAIPostExp), ev.map((r) => r.meanAIPostSynReset), 3517),
  P1_AI_exp_vs_lesion: pairedBoot(ev.map((r) => r.meanAIPostExp), ev.map((r) => r.meanAIPostLesion), 3518),
  P2_eta_ev_vs_plastOff: pairedBoot(ev.map((r) => r.meanEta), po.map((r) => r.meanEta), 3519),
  P2_nutr_ev_vs_plastOff: pairedBoot(ev.map((r) => r.nutritiousFrac), po.map((r) => r.nutritiousFrac), 3520),
  P2_pop_ev_vs_reactive: pairedBoot(ev.map((r) => r.finalPop), rl.map((r) => r.finalPop), 3521),
};

await Deno.mkdir("docs/ecology/rounds/35/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/35/evidence/results.json", JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 35 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
