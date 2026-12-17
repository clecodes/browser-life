/**
 * Round 14 (`gape`) — Held-Out 30-Day Gape-Limited Colonial Transition Experiment
 *
 * Usage:
 *   deno run -A --no-lock docs/ecology/rounds/14/experiment.ts
 */
import { DAY, gape, predatorGape, type GapeMode } from "../../../../apps/lab/src/gape/model.ts";

const SEEDS = [1401, 1402, 1403, 1404, 1405, 1406, 1407, 1408];
const MODES: GapeMode[] = ["evolve", "gape_off", "adhesion_off", "predation_off"];
const TICKS = 30 * DAY;
const WORKERS = 4;

interface RunResult {
  seed: number;
  mode: GapeMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  meanStickProb: number;
  meanMaxChain: number;
  col3FracLate: number;
  finalLinks: number;
  maxCompSize: number;
  attachedBirths: number;
  colonySpores: number;
  predationBites: number;
  predationDeaths: number;
  totalDeaths: number;
  gapeResistedBites: number;
  meanPredGape: number;
  meanMass: number;
  energySharedTotal: number;
  matterSharedTotal: number;
}

function mean(xs: number[]): number { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }

function runSingle(seed: number, mode: GapeMode): RunResult {
  const g = gape(seed, { mode });
  let matterErrors = 0;
  let maxComp = 1;
  for (let tick = 1; tick <= TICKS; tick++) {
    g.step();
    if (tick % 2400 === 0) { try { g.check(); } catch { matterErrors++; } }
    if (tick % 120 === 0) {
      for (const b of g.bodies) if (b.compSize > maxComp) maxComp = b.compSize;
    }
  }
  try { g.check(); } catch { matterErrors++; }
  const n = g.bodies.length;
  return {
    seed, mode, survived: n >= 10, matterErrors, finalPop: n,
    meanStickProb: n ? mean(g.bodies.map((b) => b.genome.stickProb)) : 0,
    meanMaxChain: n ? mean(g.bodies.map((b) => b.genome.maxChain)) : 0,
    col3FracLate: g.col3FracLate,
    finalLinks: g.links.length,
    maxCompSize: maxComp,
    attachedBirths: g.attachedBirths,
    colonySpores: g.colonySpores,
    predationBites: g.predationBites,
    predationDeaths: g.predationDeaths,
    totalDeaths: g.deaths,
    gapeResistedBites: g.gapeResistedBites,
    meanPredGape: n ? mean(g.bodies.map((b) => predatorGape(b.genome, b.geom))) : 0,
    meanMass: n ? mean(g.bodies.map((b) => b.mass)) : 0,
    energySharedTotal: g.energySharedTotal,
    matterSharedTotal: g.matterSharedTotal,
  };
}

if (Deno.args[0] === "--worker") {
  console.log("RESULT_JSON:" + JSON.stringify(runSingle(Number(Deno.args[1]), Deno.args[2] as GapeMode)));
  Deno.exit(0);
}

function pairedBootstrapCI(diffs: number[], reps = 2000): [number, number] {
  let st = 0x149a9e;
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
  const jobs: Array<{ seed: number; mode: GapeMode }> = [];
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
      console.log(`  done ${r.mode.padEnd(14)} seed=${r.seed} pop=${r.finalPop} stick=${r.meanStickProb.toFixed(2)} col3=${(r.col3FracLate * 100).toFixed(1)}% maxC=${r.maxCompSize} spores=${r.colonySpores} resB=${r.gapeResistedBites} G=${r.meanPredGape.toFixed(0)}`);
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, () => worker()));
  results.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode) || a.seed - b.seed);

  const byMode = (m: GapeMode) => results.filter((r) => r.mode === m);
  const ev = byMode("evolve"), go = byMode("gape_off"), ao = byMode("adhesion_off"), po = byMode("predation_off");

  const summary = {
    seeds: SEEDS, ticks: TICKS,
    totalMatterErrors: results.reduce((a, r) => a + r.matterErrors, 0),
    byMode: Object.fromEntries(MODES.map((m) => {
      const arr = byMode(m);
      return [m, {
        survived: arr.filter((r) => r.survived).length, n: arr.length,
        finalPop: mean(arr.map((r) => r.finalPop)),
        meanStickProb: mean(arr.map((r) => r.meanStickProb)),
        meanMaxChain: mean(arr.map((r) => r.meanMaxChain)),
        col3FracLate: mean(arr.map((r) => r.col3FracLate)),
        finalLinks: mean(arr.map((r) => r.finalLinks)),
        maxCompSize: mean(arr.map((r) => r.maxCompSize)),
        attachedBirths: mean(arr.map((r) => r.attachedBirths)),
        colonySpores: mean(arr.map((r) => r.colonySpores)),
        predationBites: mean(arr.map((r) => r.predationBites)),
        gapeResistedBites: mean(arr.map((r) => r.gapeResistedBites)),
        meanPredGape: mean(arr.map((r) => r.meanPredGape)),
        meanMass: mean(arr.map((r) => r.meanMass)),
      }];
    })),
    contrasts: {
      evolve_vs_adhesionOff_stick: {
        mean: mean(ev.map((r, i) => r.meanStickProb - ao[i].meanStickProb)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.meanStickProb - ao[i].meanStickProb)),
        wins: ev.filter((r, i) => r.meanStickProb > ao[i].meanStickProb).length,
      },
      evolve_vs_gapeOff_stick: {
        mean: mean(ev.map((r, i) => r.meanStickProb - go[i].meanStickProb)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.meanStickProb - go[i].meanStickProb)),
        wins: ev.filter((r, i) => r.meanStickProb > go[i].meanStickProb).length,
      },
      evolve_vs_gapeOff_col3: {
        mean: mean(ev.map((r, i) => r.col3FracLate - go[i].col3FracLate)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.col3FracLate - go[i].col3FracLate)),
      },
      evolve_vs_predOff_stick: {
        mean: mean(ev.map((r, i) => r.meanStickProb - po[i].meanStickProb)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.meanStickProb - po[i].meanStickProb)),
      },
      evolve_vs_gapeOff_gape: {
        mean: mean(ev.map((r, i) => r.meanPredGape - go[i].meanPredGape)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.meanPredGape - go[i].meanPredGape)),
      },
    },
    runs: results,
  };

  await Deno.mkdir("docs/ecology/rounds/14/evidence", { recursive: true });
  await Deno.writeTextFile("docs/ecology/rounds/14/evidence/results.json", JSON.stringify(summary, null, 2));
  console.log("\n=== ROUND 14 SUMMARY ===");
  console.log(JSON.stringify(summary.byMode, null, 2));
  console.log(JSON.stringify(summary.contrasts, null, 2));
}

await runAll();
