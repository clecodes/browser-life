/**
 * Round 12 (`drift`) — Held-Out 30-Day Wake Drafting & Lateral-Line Experiment
 *
 * Usage:
 *   deno run -A --no-lock docs/ecology/rounds/12/experiment.ts
 */
import {
  DAY,
  drift,
  assaySyntheticWake,
  type DriftMode,
} from "../../../../apps/lab/src/drift/model.ts";

const SEEDS = [1201, 1202, 1203, 1204, 1205, 1206, 1207, 1208];
const MODES: DriftMode[] = ["evolve", "social_sensors_off", "drafting_off", "no_wakes"];
const TICKS = 30 * DAY; // 28,800 ticks
const WORKERS = 4;

interface RunResult {
  seed: number;
  mode: DriftMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  totalMeals: number;
  draftFrac: number;
  workPerDist: number;
  polExcessLate: number;
  meanLineLen: number;
  meanWWakeLR: number;
  meanWWakeAlign: number;
  synthTurnNormal: number;
  synthTurnCrossed: number;
  synthTurnSham: number;
  synthTrailCoupled: number;
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function runSingle(seed: number, mode: DriftMode): RunResult {
  const g = drift(seed, { mode });
  let matterErrors = 0;
  const polSamples: number[] = [];

  for (let tick = 1; tick <= TICKS; tick++) {
    g.step();
    if (tick % 2400 === 0) {
      try { g.check(); } catch { matterErrors++; }
    }
    if (tick >= 20 * DAY && tick % 480 === 0) {
      polSamples.push(g.measurePolarizationExcess());
    }
  }
  try { g.check(); } catch { matterErrors++; }

  const n = g.bodies.length;
  const sampleN = Math.min(24, n);
  const tNorm: number[] = [], tCross: number[] = [], tSham: number[] = [], tTrail: number[] = [];
  for (let k = 0; k < sampleN; k++) {
    const b = g.bodies[Math.floor((k * n) / sampleN)];
    const rN = assaySyntheticWake(b.genome, false, false, false, seed * 100 + k);
    const rC = assaySyntheticWake(b.genome, true, false, false, seed * 100 + k);
    const rS = assaySyntheticWake(b.genome, false, false, true, seed * 100 + k);
    const rM = assaySyntheticWake(b.genome, false, true, false, seed * 100 + k);
    tNorm.push(rN.turnIdx);
    tCross.push(rC.turnIdx);
    tSham.push(rS.turnIdx);
    tTrail.push(rM.trailFrac);
  }

  return {
    seed,
    mode,
    survived: n >= 10,
    matterErrors,
    finalPop: n,
    totalMeals: g.totalMeals,
    draftFrac: g.draftFrac,
    workPerDist: g.workPerDist,
    polExcessLate: mean(polSamples),
    meanLineLen: n ? mean(g.bodies.map((b) => b.genome.lineLen)) : 0,
    meanWWakeLR: n ? mean(g.bodies.map((b) => b.genome.w[14])) : 0,
    meanWWakeAlign: n ? mean(g.bodies.map((b) => b.genome.w[15])) : 0,
    synthTurnNormal: mean(tNorm),
    synthTurnCrossed: mean(tCross),
    synthTurnSham: mean(tSham),
    synthTrailCoupled: mean(tTrail),
  };
}

if (Deno.args[0] === "--worker") {
  const seed = Number(Deno.args[1]);
  const mode = Deno.args[2] as DriftMode;
  console.log("RESULT_JSON:" + JSON.stringify(runSingle(seed, mode)));
  Deno.exit(0);
}

function pairedBootstrapCI(diffs: number[], reps = 2000): [number, number] {
  let st = 0x12d01f;
  const next = () => { st = (Math.imul(st, 1664525) + 1013904223) >>> 0; return st / 4294967296; };
  const n = diffs.length, vals: number[] = [];
  for (let r = 0; r < reps; r++) {
    let s = 0; for (let i = 0; i < n; i++) s += diffs[Math.floor(next() * n)];
    vals.push(s / n);
  }
  vals.sort((a, b) => a - b);
  return [vals[Math.floor(0.025 * reps)], vals[Math.floor(0.975 * reps)]];
}

async function runAll() {
  const jobs: Array<{ seed: number; mode: DriftMode }> = [];
  for (const mode of MODES) for (const seed of SEEDS) jobs.push({ seed, mode });
  const results: RunResult[] = [];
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
      const text = new TextDecoder().decode(out.stdout);
      const line = text.split("\n").find((l) => l.startsWith("RESULT_JSON:"));
      if (!line) throw new Error(`Worker failed for ${job.seed}/${job.mode}: ${new TextDecoder().decode(out.stderr)}`);
      const r = JSON.parse(line.slice("RESULT_JSON:".length)) as RunResult;
      results.push(r);
      console.log(
        `  done ${r.mode.padEnd(18)} seed=${r.seed} pop=${r.finalPop} draft=${(r.draftFrac * 100).toFixed(1)}% work=${r.workPerDist.toFixed(2)} pol=${r.polExcessLate.toFixed(3)} turn=${r.synthTurnNormal.toFixed(3)}/${r.synthTurnCrossed.toFixed(3)} w14=${r.meanWWakeLR.toFixed(1)}`,
      );
    }
  }

  await Promise.all(Array.from({ length: WORKERS }, () => worker()));
  results.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode) || a.seed - b.seed);

  const byMode = (m: DriftMode) => results.filter((r) => r.mode === m);
  const ev = byMode("evolve"), so = byMode("social_sensors_off"), df = byMode("drafting_off"), nw = byMode("no_wakes");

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
            draftFrac: mean(arr.map((r) => r.draftFrac)),
            workPerDist: mean(arr.map((r) => r.workPerDist)),
            polExcessLate: mean(arr.map((r) => r.polExcessLate)),
            meanLineLen: mean(arr.map((r) => r.meanLineLen)),
            meanWWakeLR: mean(arr.map((r) => r.meanWWakeLR)),
            meanWWakeAlign: mean(arr.map((r) => r.meanWWakeAlign)),
            synthTurnNormal: mean(arr.map((r) => r.synthTurnNormal)),
            synthTurnCrossed: mean(arr.map((r) => r.synthTurnCrossed)),
            synthTurnSham: mean(arr.map((r) => r.synthTurnSham)),
            synthTrailCoupled: mean(arr.map((r) => r.synthTrailCoupled)),
          },
        ];
      }),
    ),
    contrasts: {
      evolve_vs_socialOff_draftFrac: {
        mean: mean(ev.map((r, i) => r.draftFrac - so[i].draftFrac)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.draftFrac - so[i].draftFrac)),
      },
      evolve_vs_socialOff_workPerDist: {
        mean: mean(ev.map((r, i) => r.workPerDist - so[i].workPerDist)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.workPerDist - so[i].workPerDist)),
      },
      evolve_vs_draftOff_workPerDist: {
        mean: mean(ev.map((r, i) => r.workPerDist - df[i].workPerDist)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.workPerDist - df[i].workPerDist)),
      },
      evolve_vs_noWakes_workPerDist: {
        mean: mean(ev.map((r, i) => r.workPerDist - nw[i].workPerDist)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.workPerDist - nw[i].workPerDist)),
      },
      evolve_vs_socialOff_polExcess: {
        mean: mean(ev.map((r, i) => r.polExcessLate - so[i].polExcessLate)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.polExcessLate - so[i].polExcessLate)),
      },
      evolve_vs_socialOff_synthTurn: {
        mean: mean(ev.map((r, i) => r.synthTurnNormal - so[i].synthTurnNormal)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.synthTurnNormal - so[i].synthTurnNormal)),
      },
      evolve_synthTurn_normal: {
        mean: mean(ev.map((r) => r.synthTurnNormal)),
        ci95: pairedBootstrapCI(ev.map((r) => r.synthTurnNormal)),
        posSeeds: ev.filter((r) => r.synthTurnNormal > 0).length,
      },
    },
    runs: results,
  };

  await Deno.mkdir("docs/ecology/rounds/12/evidence", { recursive: true });
  await Deno.writeTextFile("docs/ecology/rounds/12/evidence/results.json", JSON.stringify(summary, null, 2));
  console.log("\n=== ROUND 12 SUMMARY ===");
  console.log(JSON.stringify(summary.byMode, null, 2));
  console.log(JSON.stringify(summary.contrasts, null, 2));
}

await runAll();
