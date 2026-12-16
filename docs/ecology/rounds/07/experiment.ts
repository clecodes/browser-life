// deno run -A --no-lock docs/ecology/rounds/07/experiment.ts
// Round 7 (Web) held-out confirmation experiment:
// 4 modes (evolve, social_sensors_off, exchange_off, predation_off) x 8 unseen seeds (401..408), 30 days (28,800 ticks)

import { cell, H } from "../../../../apps/lab/src/tidepool/water.ts";
import {
  DAY,
  evalWebPolicy,
  web,
  type WebMode,
} from "../../../../apps/lab/src/web/model.ts";

const SEEDS = Array.from({ length: 8 }, (_, i) => 401 + i);
const MODES: WebMode[] = ["evolve", "social_sensors_off", "exchange_off", "predation_off"];
const TICKS = 30 * DAY;

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

interface RunResult {
  mode: WebMode;
  seed: number;
  survived: boolean;
  pop: number;
  maxGen: number;
  births: number;
  predationBites: number;
  exudateShared: number;
  matterError: number;
  // Flow-relative shoaling polarization MINUS depth-matched spatial null!
  polRaw: number;
  polNull: number;
  polExcess: number;
  meanNNDist: number;
  meanSlip: number;
  // Causal synthetic wake-probe responses
  wakeTurnResp: number;
  wakeThrotResp: number;
  // Cross-trophic spatial proximity excess over depth-matched null
  autoHeteroProxExcess: number;
  autoFrac: number;
  heteroFrac: number;
  elapsedMs: number;
}

function runOne(mode: WebMode, seed: number): RunResult {
  const t0 = performance.now();
  const g = web(seed, { mode });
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

  // Flow-relative velocity vectors (v - u_ambient)
  const vRel = bs.map((b) => {
    const ci = cell(b);
    const fs = b.y < 140 ? 0.16 : 0.42;
    const rx = b.vx - g.field.u[ci] * fs;
    const ry = b.vy - g.field.v[ci] * fs;
    const rz = b.vz - g.field.w[ci] * fs;
    const m = Math.hypot(rx, ry, rz);
    return m > 1e-4 ? [rx / m, ry / m, rz / m] : [0, 0, 0];
  });

  // Real nearest-neighbor distance & flow-relative cosine alignment within 420u
  const nnDists: number[] = [];
  const polPairs: number[] = [];
  const polNullPairs: number[] = [];

  for (let i = 0; i < pop; i++) {
    let bestD = Infinity;
    let bestJ = -1;
    for (let j = 0; j < pop; j++) {
      if (i === j) continue;
      const d = Math.hypot(bs[i].x - bs[j].x, bs[i].y - bs[j].y, bs[i].z - bs[j].z);
      if (d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    if (bestJ >= 0) {
      nnDists.push(bestD);
      if (bestD <= 420) {
        const dot = vRel[i][0] * vRel[bestJ][0] + vRel[i][1] * vRel[bestJ][1] + vRel[i][2] * vRel[bestJ][2];
        polPairs.push(dot);
        // Depth-matched spatially distant partner (same 400u y-band, > 900u away)
        for (let k = (i + 7) % pop, checked = 0; checked < pop; k = (k + 1) % pop, checked++) {
          if (k === i) continue;
          if (Math.abs(bs[i].y - bs[k].y) <= 400 && Math.hypot(bs[i].x - bs[k].x, bs[i].z - bs[k].z) >= 900) {
            polNullPairs.push(vRel[i][0] * vRel[k][0] + vRel[i][1] * vRel[k][1] + vRel[i][2] * vRel[k][2]);
            break;
          }
        }
      }
    }
  }

  // Synthetic moving-wake causal probe on frozen Day-30 bodies
  const wakeTurns: number[] = [];
  const wakeThrots: number[] = [];
  for (const b of bs) {
    const p1 = evalWebPolicy(
      b.genome.w,
      { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightGrad: 0, wakeLR: 0.8, wakeAlign: 0.8, wakeMag: 0.8, energyNorm: 0, gutNorm: 0 },
      mode,
    );
    const p2 = evalWebPolicy(
      b.genome.w,
      { chemoLR: 0, chemoUD: 0, chemoSum: 0, lightGrad: 0, wakeLR: -0.8, wakeAlign: -0.8, wakeMag: 0.0, energyNorm: 0, gutNorm: 0 },
      mode,
    );
    wakeTurns.push(Math.abs(p1.yawCmd - p2.yawCmd) * 0.5);
    wakeThrots.push(Math.abs(p1.throttle - p2.throttle));
  }

  // Cross-trophic spatial proximity excess (phototrophs near heterotrophs minus depth-matched null)
  const autos = bs.filter((b) => b.tp < 1.35);
  const heteros = bs.filter((b) => b.tp >= 1.65);
  let proxReal = 0;
  let proxNull = 0;
  if (autos.length >= 4 && heteros.length >= 4) {
    for (const a of autos) {
      if (heteros.some((h) => Math.hypot(a.x - h.x, a.y - h.y, a.z - h.z) <= 512)) proxReal++;
      // Depth-matched null: shift a.x by W/2 wrapped
      const sx = (a.x + 3328) % 6656;
      if (heteros.some((h) => Math.hypot(sx - h.x, a.y - h.y, a.z - h.z) <= 512)) proxNull++;
    }
    proxReal /= autos.length;
    proxNull /= autos.length;
  }

  const polRaw = mean(polPairs);
  const polNull = mean(polNullPairs);

  return {
    mode,
    seed,
    survived,
    pop,
    maxGen: g.maxGeneration,
    births: g.births,
    predationBites: g.predationBites,
    exudateShared: Math.round(g.exudateShared),
    matterError,
    polRaw,
    polNull,
    polExcess: polRaw - polNull,
    meanNNDist: survived ? mean(nnDists) : 0,
    meanSlip: survived ? mean(bs.map((b) => b.lastSlip)) : 0,
    wakeTurnResp: survived ? mean(wakeTurns) : 0,
    wakeThrotResp: survived ? mean(wakeThrots) : 0,
    autoHeteroProxExcess: proxReal - proxNull,
    autoFrac: pop ? autos.length / pop : 0,
    heteroFrac: pop ? heteros.length / pop : 0,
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
  console.log(JSON.stringify(runOne(Deno.args[1] as WebMode, Number(Deno.args[2]))));
  Deno.exit(0);
}

const tStart = performance.now();
const jobs: Array<{ mode: WebMode; seed: number }> = [];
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
      `[${results.length}/${jobs.length}] ${r.mode.padEnd(18)} seed=${r.seed} pop=${String(r.pop).padStart(3)} polEx=${r.polExcess.toFixed(3)} nn=${Math.round(r.meanNNDist)} wakeT=${r.wakeTurnResp.toFixed(2)} exE=${r.exudateShared} (${(r.elapsedMs / 1000).toFixed(1)}s)`,
    );
  }
}

await Promise.all(Array.from({ length: 4 }, () => workerLoop()));

const byMode = Object.fromEntries(
  MODES.map((m) => [m, results.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed)]),
) as Record<WebMode, RunResult[]>;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode[m];
  const surv = rs.filter((r) => r.survived);
  summary[m] = {
    survived: `${surv.length}/${rs.length}`,
    meanPop: Number(mean(rs.map((r) => r.pop)).toFixed(1)),
    meanMaxGen: Number(mean(rs.map((r) => r.maxGen)).toFixed(1)),
    meanPredBites: Number(mean(rs.map((r) => r.predationBites)).toFixed(0)),
    meanExudateShared: Number(mean(rs.map((r) => r.exudateShared)).toFixed(0)),
    matterErrors: rs.reduce((a, r) => a + r.matterError, 0),
    meanPolRaw: Number(mean(surv.map((r) => r.polRaw)).toFixed(3)),
    meanPolExcess: Number(mean(surv.map((r) => r.polExcess)).toFixed(3)),
    meanNNDist: Number(mean(surv.map((r) => r.meanNNDist)).toFixed(1)),
    meanSlip: Number(mean(surv.map((r) => r.meanSlip)).toFixed(3)),
    meanWakeTurnResp: Number(mean(surv.map((r) => r.wakeTurnResp)).toFixed(3)),
    meanWakeThrotResp: Number(mean(surv.map((r) => r.wakeThrotResp)).toFixed(3)),
    meanAutoHeteroProxExcess: Number(mean(surv.map((r) => r.autoHeteroProxExcess)).toFixed(3)),
    meanAutoFrac: Number(mean(surv.map((r) => r.autoFrac)).toFixed(3)),
    meanHeteroFrac: Number(mean(surv.map((r) => r.heteroFrac)).toFixed(3)),
  };
}

const comparisons: Record<string, unknown> = {};
for (const ctrl of ["social_sensors_off", "exchange_off", "predation_off"] as WebMode[]) {
  const ev = byMode.evolve;
  const ct = byMode[ctrl];
  const pi = ev.map((r, i) => (r.survived && ct[i].survived ? i : -1)).filter((i) => i >= 0);
  comparisons[`evolve_vs_${ctrl}`] = {
    pairedSurviving: pi.length,
    deltaPop: pairedBootCI(ev.map((r) => r.pop), ct.map((r) => r.pop)),
    deltaPolExcess: pairedBootCI(pi.map((i) => ev[i].polExcess), pi.map((i) => ct[i].polExcess)),
    deltaNNDist: pairedBootCI(pi.map((i) => ev[i].meanNNDist), pi.map((i) => ct[i].meanNNDist)),
    deltaWakeTurnResp: pairedBootCI(pi.map((i) => ev[i].wakeTurnResp), pi.map((i) => ct[i].wakeTurnResp)),
    deltaExudateShared: pairedBootCI(ev.map((r) => r.exudateShared), ct.map((r) => r.exudateShared)),
    deltaAutoHeteroProxExcess: pairedBootCI(
      pi.map((i) => ev[i].autoHeteroProxExcess),
      pi.map((i) => ct[i].autoHeteroProxExcess),
    ),
  };
}

const payload = {
  round: 7,
  slug: "web",
  seeds: SEEDS,
  ticks: TICKS,
  wallSeconds: Number(((performance.now() - tStart) / 1000).toFixed(1)),
  summary,
  comparisons,
  runs: results,
};

await Deno.mkdir("docs/ecology/rounds/07/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/07/evidence/results.json", JSON.stringify(payload, null, 2));
console.log(JSON.stringify({ wallSeconds: payload.wallSeconds, summary, comparisons }, null, 2));
