// deno run -A --no-lock docs/ecology/rounds/06/experiment.ts
// Round 6 (Sense) held-out confirmation experiment:
// 5 modes (evolve, blind_random, memory_off, shuffled_wiring, omniscient_ref) x 8 unseen seeds (301..308), 30 days (28,800 ticks)
// + Causal stimulus probe assays (E1 mirror-flip chemotaxis, E2 light-gradient flip, E3 wake-pulse response)

import {
  DAY,
  evalController,
  sense,
  type SenseMode,
} from "../../../../apps/lab/src/sense/model.ts";

const SEEDS = Array.from({ length: 8 }, (_, i) => 301 + i);
const MODES: SenseMode[] = [
  "evolve",
  "blind_random",
  "memory_off",
  "shuffled_wiring",
  "omniscient_ref",
];
const TICKS = 30 * DAY; // 28,800 ticks

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

interface RunResult {
  mode: SenseMode;
  seed: number;
  survived: boolean;
  pop: number;
  maxGen: number;
  births: number;
  totalMeals: number;
  mealsPerBody: number;
  matterError: number;
  // Paid organ evolution (tests whether sensing pays its metabolic cost vs blind_random!)
  meanWhisker: number;
  meanEye: number;
  meanWakeSense: number;
  // E1: Bilateral chemical mirror-flip probe on frozen Day-30 populations
  mirrorReversalRate: number; // fraction with sign flip & |ΔyawCmd| > 0.15
  meanChemoGain: number; // mean signed (yaw(+LR) - yaw(-LR))/2 (positive = turns toward stronger plume!)
  meanAbsChemoGain: number;
  // E2: Light-gradient flip probe
  lightReversalRate: number;
  meanLightGain: number; // mean signed (pitch(+grad) - pitch(-grad))/2 (positive = pitches toward brighter top!)
  // E3: Wake-pulse response
  meanWakeDeltaThrottle: number;
  meanWakeAbsYaw: number;
  // Recurrent weight norm
  meanMemWeightNorm: number;
  elapsedMs: number;
}

function runOne(mode: SenseMode, seed: number): RunResult {
  const t0 = performance.now();
  const g = sense(seed, { mode });
  const initMatter = g.matter();
  let matterError = 0;

  for (let step = 1; step <= TICKS; step++) {
    g.step();
    if (step % 2400 === 0) {
      g.check();
      if (g.matter() !== initMatter) matterError++;
    }
  }
  g.check();
  if (g.matter() !== initMatter) matterError++;

  const bs = g.bodies;
  const pop = bs.length;
  const survived = pop >= 10;

  // Evaluate causal stimulus probes on EVERY living Day-30 body using its active control mode!
  let mirrorFlips = 0;
  let lightFlips = 0;
  const chemoGains: number[] = [];
  const lightGains: number[] = [];
  const wakeDThrot: number[] = [];
  const wakeYaw: number[] = [];
  const memNorms: number[] = [];

  const evalMode: SenseMode = mode === "omniscient_ref" ? "evolve" : mode;
  for (const b of bs) {
    const w = b.genome.weights;
    // E1: Mirror-flip bilateral plume (+0.8 left vs -0.8 right)
    const cPos = evalController(w, [0.8, 0, 0.2, 0, 0, 0], 0, 0, 0, 0, evalMode);
    const cNeg = evalController(w, [-0.8, 0, 0.2, 0, 0, 0], 0, 0, 0, 0, evalMode);
    const cg = (cPos.yawCmd - cNeg.yawCmd) * 0.5;
    chemoGains.push(cg);
    if (Math.abs(cPos.yawCmd - cNeg.yawCmd) > 0.15 && cPos.yawCmd * cNeg.yawCmd <= 0) {
      mirrorFlips++;
    }

    // E2: Light-gradient flip (+0.8 top-bright vs -0.8 inverted)
    const lPos = evalController(w, [0, 0, 0, 0.2, 0.8, 0], 0, 0, 0, 0, evalMode);
    const lNeg = evalController(w, [0, 0, 0, 0.2, -0.8, 0], 0, 0, 0, 0, evalMode);
    const lg = (lPos.pitchCmd - lNeg.pitchCmd) * 0.5;
    lightGains.push(lg);
    if (Math.abs(lPos.pitchCmd - lNeg.pitchCmd) > 0.15 && lPos.pitchCmd * lNeg.pitchCmd <= 0) {
      lightFlips++;
    }

    // E3: Synthetic wake pulse (0.9 vs 0.0)
    const wOn = evalController(w, [0, 0, 0, 0, 0, 0.9], 0, 0, 0, 0, evalMode);
    const wOff = evalController(w, [0, 0, 0, 0, 0, 0.0], 0, 0, 0, 0, evalMode);
    wakeDThrot.push(Math.abs(wOn.throttle - wOff.throttle));
    wakeYaw.push(Math.abs(wOn.yawCmd - wOff.yawCmd));

    // Memory readout weight magnitude (cols 8,9 across rows 0..2)
    let mn = 0;
    for (let r = 0; r < 3; r++) mn += Math.abs(w[r * 11 + 8]) + Math.abs(w[r * 11 + 9]);
    memNorms.push(mn / 6);
  }

  return {
    mode,
    seed,
    survived,
    pop,
    maxGen: g.maxGeneration,
    births: g.births,
    totalMeals: g.totalMeals,
    mealsPerBody: g.births > 0 ? g.totalMeals / (56 + g.births) : 0,
    matterError,
    meanWhisker: survived ? mean(bs.map((b) => b.genome.whiskerLen)) : 0,
    meanEye: survived ? mean(bs.map((b) => b.genome.eyeSize)) : 0,
    meanWakeSense: survived ? mean(bs.map((b) => b.genome.wakeSense)) : 0,
    mirrorReversalRate: survived ? mirrorFlips / pop : 0,
    meanChemoGain: survived ? mean(chemoGains) : 0,
    meanAbsChemoGain: survived ? mean(chemoGains.map((x) => Math.abs(x))) : 0,
    lightReversalRate: survived ? lightFlips / pop : 0,
    meanLightGain: survived ? mean(lightGains) : 0,
    meanWakeDeltaThrottle: survived ? mean(wakeDThrot) : 0,
    meanWakeAbsYaw: survived ? mean(wakeYaw) : 0,
    meanMemWeightNorm: survived ? mean(memNorms) : 0,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

function pairedBootCI(a: number[], b: number[]): { diff: number; lo: number; hi: number } {
  const diffs = a.map((v, i) => v - b[i]);
  const n = diffs.length;
  if (n === 0) return { diff: 0, lo: 0, hi: 0 };
  const obs = mean(diffs);
  const samples: number[] = [];
  let s = 1234567;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let k = 0; k < 2000; k++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += diffs[Math.floor(rnd() * n)];
    samples.push(sum / n);
  }
  samples.sort((x, y) => x - y);
  return {
    diff: obs,
    lo: samples[Math.floor(0.025 * samples.length)],
    hi: samples[Math.floor(0.975 * samples.length)],
  };
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as SenseMode;
  const seed = Number(Deno.args[2]);
  console.log(JSON.stringify(runOne(mode, seed)));
  Deno.exit(0);
}

const tStart = performance.now();
const jobs: Array<{ mode: SenseMode; seed: number }> = [];
for (const seed of SEEDS) for (const mode of MODES) jobs.push({ mode, seed });

const results: RunResult[] = [];
let nextIdx = 0;
async function workerLoop() {
  while (nextIdx < jobs.length) {
    const job = jobs[nextIdx++];
    const cmd = new Deno.Command(Deno.execPath(), {
      args: ["run", "-A", "--no-lock", import.meta.url, "--worker", job.mode, String(job.seed)],
      stdout: "piped",
      stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
    const r = JSON.parse(new TextDecoder().decode(out.stdout).trim().split("\n").pop()!) as RunResult;
    results.push(r);
    console.error(
      `[${results.length}/${jobs.length}] ${r.mode.padEnd(15)} seed=${r.seed} pop=${String(r.pop).padStart(3)} meals=${String(r.totalMeals).padStart(5)} W=${r.meanWhisker.toFixed(2)} E=${r.meanEye.toFixed(2)} mir=${r.mirrorReversalRate.toFixed(2)} lFlip=${r.lightReversalRate.toFixed(2)} lGain=${r.meanLightGain.toFixed(2)} (${(r.elapsedMs / 1000).toFixed(1)}s)`,
    );
  }
}

await Promise.all(Array.from({ length: 4 }, () => workerLoop()));

const byMode = Object.fromEntries(
  MODES.map((m) => [m, results.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed)]),
) as Record<SenseMode, RunResult[]>;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode[m];
  const surv = rs.filter((r) => r.survived);
  summary[m] = {
    survived: `${surv.length}/${rs.length}`,
    meanPop: Number(mean(rs.map((r) => r.pop)).toFixed(1)),
    meanMaxGen: Number(mean(rs.map((r) => r.maxGen)).toFixed(1)),
    meanMeals: Number(mean(rs.map((r) => r.totalMeals)).toFixed(0)),
    meanMealsPerBody: Number(mean(surv.map((r) => r.mealsPerBody)).toFixed(2)),
    matterErrors: rs.reduce((a, r) => a + r.matterError, 0),
    meanWhisker: Number(mean(surv.map((r) => r.meanWhisker)).toFixed(2)),
    meanEye: Number(mean(surv.map((r) => r.meanEye)).toFixed(2)),
    meanWakeSense: Number(mean(surv.map((r) => r.meanWakeSense)).toFixed(2)),
    meanMirrorReversal: Number(mean(surv.map((r) => r.mirrorReversalRate)).toFixed(3)),
    meanChemoGain: Number(mean(surv.map((r) => r.meanChemoGain)).toFixed(3)),
    meanAbsChemoGain: Number(mean(surv.map((r) => r.meanAbsChemoGain)).toFixed(3)),
    meanLightReversal: Number(mean(surv.map((r) => r.lightReversalRate)).toFixed(3)),
    meanLightGain: Number(mean(surv.map((r) => r.meanLightGain)).toFixed(3)),
    meanWakeDeltaThrottle: Number(mean(surv.map((r) => r.meanWakeDeltaThrottle)).toFixed(3)),
    meanWakeAbsYaw: Number(mean(surv.map((r) => r.meanWakeAbsYaw)).toFixed(3)),
    meanMemWeightNorm: Number(mean(surv.map((r) => r.meanMemWeightNorm)).toFixed(2)),
  };
}

const comparisons: Record<string, unknown> = {};
for (const ctrl of ["blind_random", "memory_off", "shuffled_wiring", "omniscient_ref"] as SenseMode[]) {
  const ev = byMode.evolve;
  const ct = byMode[ctrl];
  const pi = ev.map((r, i) => (r.survived && ct[i].survived ? i : -1)).filter((i) => i >= 0);
  comparisons[`evolve_vs_${ctrl}`] = {
    pairedSurviving: pi.length,
    deltaPop: pairedBootCI(ev.map((r) => r.pop), ct.map((r) => r.pop)),
    deltaMeals: pairedBootCI(ev.map((r) => r.totalMeals), ct.map((r) => r.totalMeals)),
    deltaMealsPerBody: pairedBootCI(pi.map((i) => ev[i].mealsPerBody), pi.map((i) => ct[i].mealsPerBody)),
    deltaWhisker: pairedBootCI(pi.map((i) => ev[i].meanWhisker), pi.map((i) => ct[i].meanWhisker)),
    deltaEye: pairedBootCI(pi.map((i) => ev[i].meanEye), pi.map((i) => ct[i].meanEye)),
    deltaMirrorReversal: pairedBootCI(pi.map((i) => ev[i].mirrorReversalRate), pi.map((i) => ct[i].mirrorReversalRate)),
    deltaLightReversal: pairedBootCI(pi.map((i) => ev[i].lightReversalRate), pi.map((i) => ct[i].lightReversalRate)),
    deltaLightGain: pairedBootCI(pi.map((i) => ev[i].meanLightGain), pi.map((i) => ct[i].meanLightGain)),
  };
}

const payload = {
  round: 6,
  slug: "sense",
  seeds: SEEDS,
  ticks: TICKS,
  wallSeconds: Number(((performance.now() - tStart) / 1000).toFixed(1)),
  summary,
  comparisons,
  runs: results,
};

await Deno.mkdir("docs/ecology/rounds/06/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/06/evidence/results.json", JSON.stringify(payload, null, 2));
console.log(JSON.stringify({ wallSeconds: payload.wallSeconds, summary, comparisons }, null, 2));
