import { DAY, assayPlasticityPays, reggraph, type RegGraphMode } from "../../../../apps/lab/src/reggraph/model.ts";

const SEEDS = [3401, 3402, 3403, 3404, 3405, 3406, 3407, 3408];
const MODES: RegGraphMode[] = ["evolve", "cue_scrambled", "constitutive_only", "neutral_edges"];
const TICKS = 30 * DAY;

interface RunRec {
  mode: RegGraphMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanL: number;
  meanA: number;
  meanF: number;
  meanPi: number;
  meanDeltaPLight: number;
  meanP: number;
  meanM: number;
  meanG: number;
  edgedWinShare: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as RegGraphMode;
  const seed = Number(Deno.args[2]);
  const w = reggraph(seed, { mode });
  let errors = 0;
  for (let i = 0; i < TICKS; i++) {
    w.step();
    if (i > 0 && i % 2400 === 0) {
      try { w.check(); } catch { errors++; }
    }
  }
  try { w.check(); } catch { errors++; }
  const pop = w.summarizePop();
  const comp = mode === "evolve" ? assayPlasticityPays(w.bodies, seed) : { edgedWinShare: 0.5, tested: 0 };
  const rec: RunRec = {
    mode, seed,
    survived: w.bodies.length > 0,
    matterErrors: errors,
    finalPop: w.bodies.length,
    maxGeneration: w.maxGeneration,
    meanL: pop.meanL,
    meanA: pop.meanA,
    meanF: pop.meanF,
    meanPi: pop.meanPi,
    meanDeltaPLight: pop.meanDeltaPLight,
    meanP: pop.meanP,
    meanM: pop.meanM,
    meanG: pop.meanG,
    edgedWinShare: comp.edgedWinShare,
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

const jobs: Array<{ mode: RegGraphMode; seed: number }> = [];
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
    console.log(`  done ${rec.mode.padEnd(18)} seed=${rec.seed} pop=${rec.finalPop} L=${rec.meanL.toFixed(2)} A=${rec.meanA.toFixed(2)} F=${rec.meanF.toFixed(2)} Pi=${rec.meanPi.toFixed(2)} win=${(rec.edgedWinShare*100).toFixed(1)}% err=${rec.matterErrors}`);
  }
}
await Promise.all(Array.from({ length: CONC }, () => workerLoop()));

const byMode = (m: RegGraphMode) => rows.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed);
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
    meanL: meanOf(rs, (r) => r.meanL),
    meanA: meanOf(rs, (r) => r.meanA),
    meanF: meanOf(rs, (r) => r.meanF),
    meanPi: meanOf(rs, (r) => r.meanPi),
    meanDeltaPLight: meanOf(rs, (r) => r.meanDeltaPLight),
    meanP: meanOf(rs, (r) => r.meanP),
    meanM: meanOf(rs, (r) => r.meanM),
    meanG: meanOf(rs, (r) => r.meanG),
    edgedWinShare: meanOf(rs, (r) => r.edgedWinShare),
  };
}

const ev = byMode("evolve"), sc = byMode("cue_scrambled"), co = byMode("constitutive_only"), ne = byMode("neutral_edges");
const contrasts = {
  P1_A_ev_vs_scram: pairedBoot(ev.map((r) => r.meanA), sc.map((r) => r.meanA), 3411),
  P1_F_ev_vs_scram: pairedBoot(ev.map((r) => r.meanF), sc.map((r) => r.meanF), 3412),
  P1_Pi_ev_vs_scram: pairedBoot(ev.map((r) => r.meanPi), sc.map((r) => r.meanPi), 3413),
  P1_dPLight_ev_vs_scram: pairedBoot(ev.map((r) => r.meanDeltaPLight), sc.map((r) => r.meanDeltaPLight), 3414),
  P2_L_ev_vs_neutral: pairedBoot(ev.map((r) => r.meanL), ne.map((r) => r.meanL), 3415),
  P2_pop_ev_vs_const: pairedBoot(ev.map((r) => r.finalPop), co.map((r) => r.finalPop), 3416),
  P2_edgedWin_vs_half: pairedBoot(ev.map((r) => r.edgedWinShare), ev.map(() => 0.5), 3417),
};

await Deno.mkdir("docs/ecology/rounds/34/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/34/evidence/results.json", JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 34 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
