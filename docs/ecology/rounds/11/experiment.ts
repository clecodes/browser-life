/**
 * Round 11 (`plume`) — Calibration Gate & Held-Out 30-Day Sensory Evolution Experiment
 *
 * Usage:
 *   deno run -A --no-lock docs/ecology/rounds/11/experiment.ts --calibrate
 *   deno run -A --no-lock docs/ecology/rounds/11/experiment.ts
 */
import {
  DAY,
  plume,
  assaySignedOrientation,
  makeGradientFollowerGenome,
  type PlumeMode,
} from "../../../../apps/lab/src/plume/model.ts";

const SEEDS = [1101, 1102, 1103, 1104, 1105, 1106, 1107, 1108];
const MODES: PlumeMode[] = ["evolve", "blind_random", "replay_shuffled", "uniform_world"];
const TICKS = 30 * DAY; // 28,800 ticks
const WORKERS = 4;

interface RunResult {
  seed: number;
  mode: PlumeMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  totalMeals: number;
  mealsPerBodyTick: number;
  predationBites: number;
  maxGeneration: number;
  meanWhiskerLen: number;
  meanEyeSize: number;
  meanWChemoLR: number;
  meanWLightLR: number;
  chemoApproach: number;
  chemoApproachCrossed: number;
  chemoContactRate: number;
  lightApproach: number;
  lightApproachCrossed: number;
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function runSingle(seed: number, mode: PlumeMode): RunResult {
  const g = plume(seed, { mode });
  let matterErrors = 0;
  let bodyTicks = 0;

  for (let tick = 1; tick <= TICKS; tick++) {
    g.step();
    bodyTicks += g.bodies.length;
    if (tick % 2400 === 0) {
      try { g.check(); } catch { matterErrors++; }
    }
  }
  try { g.check(); } catch { matterErrors++; }

  const n = g.bodies.length;
  // Assay up to 24 evenly spaced Day-30 genomes in isolated signed chemo & light trials + crossed-wire checks
  const sampleN = Math.min(24, n);
  const cApp: number[] = [], cCross: number[] = [], cCont: number[] = [];
  const lApp: number[] = [], lCross: number[] = [];
  for (let k = 0; k < sampleN; k++) {
    const b = g.bodies[Math.floor((k * n) / sampleN)];
    const ac = assaySignedOrientation(b.genome, "chemo", false, seed * 100 + k);
    const acc = assaySignedOrientation(b.genome, "chemo", true, seed * 100 + k);
    const al = assaySignedOrientation(b.genome, "light", false, seed * 100 + k);
    const alc = assaySignedOrientation(b.genome, "light", true, seed * 100 + k);
    cApp.push(ac.approach);
    cCross.push(acc.approach);
    cCont.push(ac.contactRate);
    lApp.push(al.approach);
    lCross.push(alc.approach);
  }

  return {
    seed,
    mode,
    survived: n >= 10,
    matterErrors,
    finalPop: n,
    totalMeals: g.totalMeals,
    mealsPerBodyTick: bodyTicks > 0 ? (g.totalMeals * 1000) / bodyTicks : 0,
    predationBites: g.predationBites,
    maxGeneration: g.maxGeneration,
    meanWhiskerLen: n ? mean(g.bodies.map((b) => b.genome.whiskerLen)) : 0,
    meanEyeSize: n ? mean(g.bodies.map((b) => b.genome.eyeSize)) : 0,
    meanWChemoLR: n ? mean(g.bodies.map((b) => b.genome.w[0])) : 0,
    meanWLightLR: n ? mean(g.bodies.map((b) => b.genome.w[1])) : 0,
    chemoApproach: mean(cApp),
    chemoApproachCrossed: mean(cCross),
    chemoContactRate: mean(cCont),
    lightApproach: mean(lApp),
    lightApproachCrossed: mean(lCross),
  };
}

if (Deno.args[0] === "--calibrate") {
  const calSeed = 1099;
  const gBlind = plume(calSeed, { mode: "blind_random", noMutation: true });
  const gFollow = plume(calSeed, { mode: "evolve", noMutation: true, founderGenome: makeGradientFollowerGenome() });
  const gUnifFollow = plume(calSeed, { mode: "uniform_world", noMutation: true, founderGenome: makeGradientFollowerGenome() });
  const gUnifBlind = plume(calSeed, { mode: "uniform_world", noMutation: true });
  for (let tk = 0; tk < 12 * DAY; tk++) {
    gBlind.step();
    gFollow.step();
    gUnifFollow.step();
    gUnifBlind.step();
  }
  gBlind.check();
  gFollow.check();
  console.log("CALIBRATION (seed 1099, 12 days, mutation off):");
  console.log(`  patchy blind_random : pop=${gBlind.bodies.length} meals=${gBlind.totalMeals}`);
  console.log(`  patchy follower     : pop=${gFollow.bodies.length} meals=${gFollow.totalMeals} (meal ratio=${(gFollow.totalMeals / Math.max(1, gBlind.totalMeals)).toFixed(2)}x, pop ratio=${(gFollow.bodies.length / Math.max(1, gBlind.bodies.length)).toFixed(2)}x)`);
  console.log(`  uniform zero-wt     : pop=${gUnifBlind.bodies.length} meals=${gUnifBlind.totalMeals}`);
  console.log(`  uniform follower    : pop=${gUnifFollow.bodies.length} meals=${gUnifFollow.totalMeals} (meal ratio=${(gUnifFollow.totalMeals / Math.max(1, gUnifBlind.totalMeals)).toFixed(2)}x)`);
  Deno.exit(0);
}

if (Deno.args[0] === "--worker") {
  const seed = Number(Deno.args[1]);
  const mode = Deno.args[2] as PlumeMode;
  const res = runSingle(seed, mode);
  console.log("RESULT_JSON:" + JSON.stringify(res));
  Deno.exit(0);
}

function pairedBootstrapCI(diffs: number[], reps = 2000): [number, number] {
  let st = 0x11c0de;
  const next = () => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
    return st / 4294967296;
  };
  const n = diffs.length;
  const vals: number[] = [];
  for (let r = 0; r < reps; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += diffs[Math.floor(next() * n)];
    vals.push(s / n);
  }
  vals.sort((a, b) => a - b);
  return [vals[Math.floor(0.025 * reps)], vals[Math.floor(0.975 * reps)]];
}

async function runAll() {
  const jobs: Array<{ seed: number; mode: PlumeMode }> = [];
  for (const mode of MODES) for (const seed of SEEDS) jobs.push({ seed, mode });
  const results: RunResult[] = [];
  let cursor = 0;
  const selfUrl = new URL(import.meta.url).pathname;

  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const cmd = new Deno.Command(Deno.execPath(), {
        args: ["run", "-A", "--no-lock", selfUrl, "--worker", String(job.seed), job.mode],
        stdout: "piped",
        stderr: "piped",
      });
      const out = await cmd.output();
      const text = new TextDecoder().decode(out.stdout);
      const line = text.split("\n").find((l) => l.startsWith("RESULT_JSON:"));
      if (!line) throw new Error(`Worker failed for ${job.seed}/${job.mode}: ${new TextDecoder().decode(out.stderr)}`);
      const r = JSON.parse(line.slice("RESULT_JSON:".length)) as RunResult;
      results.push(r);
      console.log(
        `  done ${r.mode.padEnd(15)} seed=${r.seed} pop=${r.finalPop} meals=${r.totalMeals} A_c=${r.chemoApproach.toFixed(3)}/${r.chemoApproachCrossed.toFixed(3)} A_l=${r.lightApproach.toFixed(3)}/${r.lightApproachCrossed.toFixed(3)} w0=${r.meanWChemoLR.toFixed(1)} w1=${r.meanWLightLR.toFixed(1)}`,
      );
    }
  }

  await Promise.all(Array.from({ length: WORKERS }, () => worker()));
  results.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode) || a.seed - b.seed);

  const byMode = (m: PlumeMode) => results.filter((r) => r.mode === m);
  const ev = byMode("evolve");
  const bl = byMode("blind_random");
  const rs = byMode("replay_shuffled");
  const uw = byMode("uniform_world");

  const summary = {
    seeds: SEEDS,
    ticks: TICKS,
    totalMatterErrors: results.reduce((a, r) => a + r.matterErrors, 0),
    byMode: Object.fromEntries(
      MODES.map((m) => {
        const arr = byMode(m);
        return [
          m,
          {
            survived: arr.filter((r) => r.survived).length,
            n: arr.length,
            finalPop: mean(arr.map((r) => r.finalPop)),
            totalMeals: mean(arr.map((r) => r.totalMeals)),
            mealsPerBodyTick: mean(arr.map((r) => r.mealsPerBodyTick)),
            predationBites: mean(arr.map((r) => r.predationBites)),
            meanWhiskerLen: mean(arr.map((r) => r.meanWhiskerLen)),
            meanEyeSize: mean(arr.map((r) => r.meanEyeSize)),
            meanWChemoLR: mean(arr.map((r) => r.meanWChemoLR)),
            meanWLightLR: mean(arr.map((r) => r.meanWLightLR)),
            chemoApproach: mean(arr.map((r) => r.chemoApproach)),
            chemoApproachCrossed: mean(arr.map((r) => r.chemoApproachCrossed)),
            chemoContactRate: mean(arr.map((r) => r.chemoContactRate)),
            lightApproach: mean(arr.map((r) => r.lightApproach)),
            lightApproachCrossed: mean(arr.map((r) => r.lightApproachCrossed)),
          },
        ];
      }),
    ),
    contrasts: {
      evolve_vs_blind_chemoApproach: {
        mean: mean(ev.map((r, i) => r.chemoApproach - bl[i].chemoApproach)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.chemoApproach - bl[i].chemoApproach)),
        wins: ev.filter((r, i) => r.chemoApproach > bl[i].chemoApproach).length,
      },
      evolve_vs_replay_chemoApproach: {
        mean: mean(ev.map((r, i) => r.chemoApproach - rs[i].chemoApproach)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.chemoApproach - rs[i].chemoApproach)),
      },
      evolve_vs_blind_lightApproach: {
        mean: mean(ev.map((r, i) => r.lightApproach - bl[i].lightApproach)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.lightApproach - bl[i].lightApproach)),
        wins: ev.filter((r, i) => r.lightApproach > bl[i].lightApproach).length,
      },
      evolve_vs_replay_lightApproach: {
        mean: mean(ev.map((r, i) => r.lightApproach - rs[i].lightApproach)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.lightApproach - rs[i].lightApproach)),
      },
      evolve_vs_uniform_lightApproach: {
        mean: mean(ev.map((r, i) => r.lightApproach - uw[i].lightApproach)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.lightApproach - uw[i].lightApproach)),
      },
      evolve_vs_blind_meals: {
        mean: mean(ev.map((r, i) => r.totalMeals - bl[i].totalMeals)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.totalMeals - bl[i].totalMeals)),
      },
      evolve_vs_replay_meals: {
        mean: mean(ev.map((r, i) => r.totalMeals - rs[i].totalMeals)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.totalMeals - rs[i].totalMeals)),
      },
      evolve_vs_blind_pop: {
        mean: mean(ev.map((r, i) => r.finalPop - bl[i].finalPop)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.finalPop - bl[i].finalPop)),
      },
    },
    runs: results,
  };

  await Deno.mkdir("docs/ecology/rounds/11/evidence", { recursive: true });
  await Deno.writeTextFile("docs/ecology/rounds/11/evidence/results.json", JSON.stringify(summary, null, 2));
  console.log("\n=== ROUND 11 SUMMARY ===");
  console.log(JSON.stringify(summary.byMode, null, 2));
  console.log(JSON.stringify(summary.contrasts, null, 2));
}

await runAll();
