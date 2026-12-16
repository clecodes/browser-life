/**
 * Round 13 (`burrow`) — Held-Out 30-Day Private-Goods Micro-Shelter Experiment
 *
 * Usage:
 *   deno run -A --no-lock docs/ecology/rounds/13/experiment.ts
 */
import { DAY, burrow, type BurrowMode } from "../../../../apps/lab/src/burrow/model.ts";

const SEEDS = [1301, 1302, 1303, 1304, 1305, 1306, 1307, 1308];
const MODES: BurrowMode[] = ["evolve", "ghost_reef", "static_reef", "calm_world"];
const TICKS = 30 * DAY;
const WORKERS = 4;

interface RunResult {
  seed: number;
  mode: BurrowMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  meanSecrete: number;
  finalBurrowMass: number;
  burrowDeposited: number;
  burrowEroded: number;
  predationBites: number;
  blockedAttacks: number;
  tuckedFrac: number;
  stormAnchorFrac: number;
  maxGeneration: number;
}

function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }

function runSingle(seed: number, mode: BurrowMode): RunResult {
  const g = burrow(seed, { mode });
  let matterErrors = 0;
  for (let tick = 1; tick <= TICKS; tick++) {
    g.step();
    if (tick % 2400 === 0) { try { g.check(); } catch { matterErrors++; } }
  }
  try { g.check(); } catch { matterErrors++; }
  const n = g.bodies.length;
  return {
    seed, mode, survived: n >= 10, matterErrors, finalPop: n,
    meanSecrete: n ? mean(g.bodies.map((b) => b.genome.secrete)) : 0,
    finalBurrowMass: g.burrowMassTotal(),
    burrowDeposited: g.burrowDeposited,
    burrowEroded: g.burrowEroded,
    predationBites: g.predationBites,
    blockedAttacks: g.blockedAttacks,
    tuckedFrac: g.tuckedFrac,
    stormAnchorFrac: g.stormAnchorFrac,
    maxGeneration: g.maxGeneration,
  };
}

if (Deno.args[0] === "--worker") {
  console.log("RESULT_JSON:" + JSON.stringify(runSingle(Number(Deno.args[1]), Deno.args[2] as BurrowMode)));
  Deno.exit(0);
}

function pairedBootstrapCI(diffs: number[], reps = 2000): [number, number] {
  let st = 0x13b007;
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
  const jobs: Array<{ seed: number; mode: BurrowMode }> = [];
  for (const mode of MODES) for (const seed of SEEDS) jobs.push({ seed, mode });
  const results: RunResult[] = [];
  let cursor = 0;
  const selfUrl = new URL(import.meta.url).pathname;

  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const cmd = new Deno.Command(Deno.execPath(), { args: ["run", "-A", "--no-lock", selfUrl, "--worker", String(job.seed), job.mode], stdout: "piped", stderr: "piped" });
      const out = await cmd.output();
      const line = new TextDecoder().decode(out.stdout).split("\n").find((l) => l.startsWith("RESULT_JSON:"));
      if (!line) throw new Error(`Worker failed for ${job.seed}/${job.mode}: ${new TextDecoder().decode(out.stderr)}`);
      const r = JSON.parse(line.slice("RESULT_JSON:".length)) as RunResult;
      results.push(r);
      console.log(`  done ${r.mode.padEnd(12)} seed=${r.seed} pop=${r.finalPop} sec=${r.meanSecrete.toFixed(2)} bMass=${r.finalBurrowMass} blk=${r.blockedAttacks} tuck=${(r.tuckedFrac * 100).toFixed(1)}% anch=${(r.stormAnchorFrac * 100).toFixed(1)}%`);
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, () => worker()));
  results.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode) || a.seed - b.seed);

  const byMode = (m: BurrowMode) => results.filter((r) => r.mode === m);
  const ev = byMode("evolve"), gh = byMode("ghost_reef"), sr = byMode("static_reef"), cw = byMode("calm_world");

  const summary = {
    seeds: SEEDS, ticks: TICKS,
    totalMatterErrors: results.reduce((a, r) => a + r.matterErrors, 0),
    byMode: Object.fromEntries(MODES.map((m) => {
      const arr = byMode(m);
      return [m, {
        survived: arr.filter((r) => r.survived).length, n: arr.length,
        finalPop: mean(arr.map((r) => r.finalPop)),
        meanSecrete: mean(arr.map((r) => r.meanSecrete)),
        finalBurrowMass: mean(arr.map((r) => r.finalBurrowMass)),
        burrowDeposited: mean(arr.map((r) => r.burrowDeposited)),
        predationBites: mean(arr.map((r) => r.predationBites)),
        blockedAttacks: mean(arr.map((r) => r.blockedAttacks)),
        tuckedFrac: mean(arr.map((r) => r.tuckedFrac)),
        stormAnchorFrac: mean(arr.map((r) => r.stormAnchorFrac)),
      }];
    })),
    contrasts: {
      evolve_vs_ghost_secrete: {
        mean: mean(ev.map((r, i) => r.meanSecrete - gh[i].meanSecrete)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.meanSecrete - gh[i].meanSecrete)),
        wins: ev.filter((r, i) => r.meanSecrete > gh[i].meanSecrete).length,
      },
      evolve_vs_calm_secrete: {
        mean: mean(ev.map((r, i) => r.meanSecrete - cw[i].meanSecrete)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.meanSecrete - cw[i].meanSecrete)),
      },
      evolve_vs_ghost_pop: {
        mean: mean(ev.map((r, i) => r.finalPop - gh[i].finalPop)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.finalPop - gh[i].finalPop)),
      },
      evolve_vs_ghost_bites: {
        mean: mean(ev.map((r, i) => r.predationBites - gh[i].predationBites)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.predationBites - gh[i].predationBites)),
      },
      static_vs_ghost_bites: {
        mean: mean(sr.map((r, i) => r.predationBites - gh[i].predationBites)),
        ci95: pairedBootstrapCI(sr.map((r, i) => r.predationBites - gh[i].predationBites)),
      },
    },
    runs: results,
  };

  await Deno.mkdir("docs/ecology/rounds/13/evidence", { recursive: true });
  await Deno.writeTextFile("docs/ecology/rounds/13/evidence/results.json", JSON.stringify(summary, null, 2));
  console.log("\n=== ROUND 13 SUMMARY ===");
  console.log(JSON.stringify(summary.byMode, null, 2));
  console.log(JSON.stringify(summary.contrasts, null, 2));
}

await runAll();
