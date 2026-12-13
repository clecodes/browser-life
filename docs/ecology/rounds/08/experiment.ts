// deno run -A --no-lock docs/ecology/rounds/08/experiment.ts
// Round 8 (Engineer) held-out confirmation experiment:
// 4 modes (evolve, ghost, shuffle, static_flora) x 8 unseen seeds (501..508), 30 days (28,800 ticks)

import { DAY, engineer, type EngineerMode } from "../../../../apps/lab/src/engineer/model.ts";

const SEEDS = Array.from({ length: 8 }, (_, i) => 501 + i);
const MODES: EngineerMode[] = ["evolve", "ghost", "shuffle", "static_flora"];
const TICKS = 30 * DAY;

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

interface RunResult {
  mode: EngineerMode;
  seed: number;
  survived: boolean;
  pop: number;
  maxGen: number;
  matterError: number;
  meanSecrete: number;
  reefTotal: number;
  reefDeposited: number;
  reefEroded: number;
  meanMass: number;
  meanFrontalDrag: number;
  inReefFrac: number;
  siteCount: number;
  sitesBorn: number;
  sitesExtinct: number;
  reefRootedFrac: number;
  elapsedMs: number;
}

function runOne(mode: EngineerMode, seed: number): RunResult {
  const t0 = performance.now();
  const g = engineer(seed, { mode });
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

  return {
    mode,
    seed,
    survived,
    pop,
    maxGen: g.maxGeneration,
    matterError,
    meanSecrete: survived ? mean(bs.map((b) => b.genome.secrete)) : 0,
    reefTotal: g.reefTotal(),
    reefDeposited: g.reefDeposited,
    reefEroded: g.reefEroded,
    meanMass: survived ? mean(bs.map((b) => b.mass)) : 0,
    meanFrontalDrag: survived ? mean(bs.map((b) => b.geom.frontalDrag)) : 0,
    inReefFrac: survived ? bs.filter((b) => b.inReef).length / pop : 0,
    siteCount: g.sites.length,
    sitesBorn: g.sitesBorn,
    sitesExtinct: g.sitesExtinct,
    reefRootedFrac: g.sites.length ? g.sites.filter((s) => s.onReef).length / g.sites.length : 0,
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
  console.log(JSON.stringify(runOne(Deno.args[1] as EngineerMode, Number(Deno.args[2]))));
  Deno.exit(0);
}

const tStart = performance.now();
const jobs: Array<{ mode: EngineerMode; seed: number }> = [];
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
      `[${results.length}/${jobs.length}] ${r.mode.padEnd(13)} seed=${r.seed} pop=${String(r.pop).padStart(3)} sec=${r.meanSecrete.toFixed(2)} reef=${String(r.reefTotal).padStart(3)} dep=${r.reefDeposited} sites=${r.siteCount} (+${r.sitesBorn}/-${r.sitesExtinct}) drag=${r.meanFrontalDrag.toFixed(2)} (${(r.elapsedMs / 1000).toFixed(1)}s)`,
    );
  }
}

await Promise.all(Array.from({ length: 4 }, () => workerLoop()));

const byMode = Object.fromEntries(
  MODES.map((m) => [m, results.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed)]),
) as Record<EngineerMode, RunResult[]>;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode[m];
  const surv = rs.filter((r) => r.survived);
  summary[m] = {
    survived: `${surv.length}/${rs.length}`,
    meanPop: Number(mean(rs.map((r) => r.pop)).toFixed(1)),
    meanMaxGen: Number(mean(rs.map((r) => r.maxGen)).toFixed(1)),
    matterErrors: rs.reduce((a, r) => a + r.matterError, 0),
    meanSecrete: Number(mean(surv.map((r) => r.meanSecrete)).toFixed(3)),
    meanReefTotal: Number(mean(rs.map((r) => r.reefTotal)).toFixed(1)),
    meanReefDeposited: Number(mean(rs.map((r) => r.reefDeposited)).toFixed(0)),
    meanMass: Number(mean(surv.map((r) => r.meanMass)).toFixed(2)),
    meanFrontalDrag: Number(mean(surv.map((r) => r.meanFrontalDrag)).toFixed(3)),
    meanInReefFrac: Number(mean(surv.map((r) => r.inReefFrac)).toFixed(3)),
    meanSiteCount: Number(mean(rs.map((r) => r.siteCount)).toFixed(1)),
    meanSitesBorn: Number(mean(rs.map((r) => r.sitesBorn)).toFixed(1)),
    meanSitesExtinct: Number(mean(rs.map((r) => r.sitesExtinct)).toFixed(1)),
    meanReefRootedFrac: Number(mean(rs.map((r) => r.reefRootedFrac)).toFixed(3)),
  };
}

const comparisons: Record<string, unknown> = {};
for (const ctrl of ["ghost", "shuffle", "static_flora"] as EngineerMode[]) {
  const ev = byMode.evolve;
  const ct = byMode[ctrl];
  const pi = ev.map((r, i) => (r.survived && ct[i].survived ? i : -1)).filter((i) => i >= 0);
  comparisons[`evolve_vs_${ctrl}`] = {
    pairedSurviving: pi.length,
    deltaPop: pairedBootCI(ev.map((r) => r.pop), ct.map((r) => r.pop)),
    deltaSecrete: pairedBootCI(pi.map((i) => ev[i].meanSecrete), pi.map((i) => ct[i].meanSecrete)),
    deltaReefTotal: pairedBootCI(ev.map((r) => r.reefTotal), ct.map((r) => r.reefTotal)),
    deltaMass: pairedBootCI(pi.map((i) => ev[i].meanMass), pi.map((i) => ct[i].meanMass)),
    deltaFrontalDrag: pairedBootCI(pi.map((i) => ev[i].meanFrontalDrag), pi.map((i) => ct[i].meanFrontalDrag)),
    deltaSiteCount: pairedBootCI(ev.map((r) => r.siteCount), ct.map((r) => r.siteCount)),
  };
}

const payload = {
  round: 8,
  slug: "engineer",
  seeds: SEEDS,
  ticks: TICKS,
  wallSeconds: Number(((performance.now() - tStart) / 1000).toFixed(1)),
  summary,
  comparisons,
  runs: results,
};

await Deno.mkdir("docs/ecology/rounds/08/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/08/evidence/results.json", JSON.stringify(payload, null, 2));
console.log(JSON.stringify({ wallSeconds: payload.wallSeconds, summary, comparisons }, null, 2));
