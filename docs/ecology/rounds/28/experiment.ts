import { giant, DAY, type GiantMode } from "../../../../apps/lab/src/giant/model.ts";

const SEEDS = [2801, 2802, 2803, 2804, 2805, 2806, 2807, 2808];
const MODES: GiantMode[] = ["evolve", "gape_free", "solitary_only", "mass_capped"];
const HORIZON = 30 * DAY; // 28,800 ticks

interface RunRow {
  mode: GiantMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanDivMass: number;
  meanMass: number;
  p90Mass: number;
  maxMassObserved: number;
  meanStick: number;
  col2FracLate: number;
  col3FracLate: number;
  engulfments: number;
  nips: number;
  gapeOversizedNips: number;
  meanEngulfLogRatio: number;
  engulfShare: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as GiantMode;
  const seed = Number(Deno.args[2]);
  const w = giant(seed, { mode });
  let matterErrors = 0;
  let maxMassObserved = 0;
  for (let tick = 1; tick <= HORIZON; tick++) {
    w.step();
    for (let i = 0; i < w.bodies.length; i++) if (w.bodies[i].mass > maxMassObserved) maxMassObserved = w.bodies[i].mass;
    if (tick % 2400 === 0 || tick === HORIZON) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  const n = w.bodies.length;
  const mean = (fn: (b: (typeof w.bodies)[number]) => number) =>
    n > 0 ? w.bodies.reduce((s, b) => s + fn(b), 0) / n : 0;
  const masses = w.bodies.map((b) => b.mass).sort((a, b) => a - b);
  const p90Mass = n > 0 ? masses[Math.min(n - 1, Math.floor(0.9 * n))] : 0;
  const totPred = w.engulfments + w.nips;

  const row: RunRow = {
    mode, seed, survived: n > 0, matterErrors, finalPop: n,
    maxGeneration: w.maxGeneration,
    meanDivMass: mean((b) => b.genome.divMass),
    meanMass: mean((b) => b.mass),
    p90Mass, maxMassObserved,
    meanStick: mean((b) => b.genome.stickProb),
    col2FracLate: w.col2FracLate,
    col3FracLate: w.col3FracLate,
    engulfments: w.engulfments,
    nips: w.nips,
    gapeOversizedNips: w.gapeOversizedNips,
    meanEngulfLogRatio: w.meanEngulfLogRatio,
    engulfShare: totPred > 0 ? w.engulfments / totPred : 0,
  };
  console.log("ROW:" + JSON.stringify(row));
  Deno.exit(0);
}

const jobs: Array<{ mode: GiantMode; seed: number }> = [];
for (const mode of MODES) for (const seed of SEEDS) jobs.push({ mode, seed });

const CONCURRENCY = 8;
const rows: RunRow[] = [];
let nextIdx = 0;

async function runWorker() {
  while (nextIdx < jobs.length) {
    const job = jobs[nextIdx++];
    const cmd = new Deno.Command(Deno.execPath(), {
      args: ["run", "-A", "--no-lock", import.meta.url, "--worker", job.mode, String(job.seed)],
      stdout: "piped", stderr: "piped",
    });
    const out = await cmd.output();
    const txt = new TextDecoder().decode(out.stdout);
    const line = txt.split("\n").find((l) => l.startsWith("ROW:"));
    if (!line) throw new Error(`Worker failed for ${job.mode}/${job.seed}: ${new TextDecoder().decode(out.stderr)}`);
    const row = JSON.parse(line.slice(4)) as RunRow;
    rows.push(row);
    console.log(
      `  done ${row.mode.padEnd(13)} seed=${row.seed} pop=${row.finalPop} divM=${row.meanDivMass.toFixed(1)} maxM=${row.maxMassObserved} eng=${row.engulfments} nip=${row.nips} logR=${row.meanEngulfLogRatio.toFixed(2)} stick=${row.meanStick.toFixed(2)} err=${row.matterErrors}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

function pairedBootstrap(a: number[], b: number[], nBoot = 2000) {
  const diffs = a.map((x, i) => x - b[i]);
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  const wins = diffs.filter((d) => d > 0).length;
  let s = 282828;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const boots: number[] = [];
  for (let k = 0; k < nBoot; k++) {
    let acc = 0;
    for (let i = 0; i < diffs.length; i++) acc += diffs[Math.floor(next() * diffs.length)];
    boots.push(acc / diffs.length);
  }
  boots.sort((x, y) => x - y);
  return { mean, ci95: [boots[Math.floor(0.025 * nBoot)], boots[Math.floor(0.975 * nBoot)]], wins };
}

const byMode = (m: GiantMode) => SEEDS.map((sd) => rows.find((r) => r.mode === m && r.seed === sd)!);
const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode(m);
  const avg = (k: keyof RunRow) => rs.reduce((s, r) => s + Number(r[k]), 0) / rs.length;
  summary[m] = {
    survived: rs.filter((r) => r.survived).length,
    n: rs.length,
    matterErrors: rs.reduce((s, r) => s + r.matterErrors, 0),
    finalPop: avg("finalPop"),
    maxGeneration: avg("maxGeneration"),
    meanDivMass: avg("meanDivMass"),
    meanMass: avg("meanMass"),
    p90Mass: avg("p90Mass"),
    maxMassObserved: avg("maxMassObserved"),
    meanStick: avg("meanStick"),
    col2FracLate: avg("col2FracLate"),
    col3FracLate: avg("col3FracLate"),
    engulfments: avg("engulfments"),
    nips: avg("nips"),
    gapeOversizedNips: avg("gapeOversizedNips"),
    meanEngulfLogRatio: avg("meanEngulfLogRatio"),
    engulfShare: avg("engulfShare"),
  };
}

const ev = byMode("evolve"), gf = byMode("gape_free"), sl = byMode("solitary_only"), mc = byMode("mass_capped");
const contrasts = {
  P1_logRatio_ev_vs_gapeFree: pairedBootstrap(ev.map((r) => r.meanEngulfLogRatio), gf.map((r) => r.meanEngulfLogRatio)),
  P1_engulfShare_ev_vs_gapeFree: pairedBootstrap(ev.map((r) => r.engulfShare), gf.map((r) => r.engulfShare)),
  P2_divMass_ev_vs_gapeFree: pairedBootstrap(ev.map((r) => r.meanDivMass), gf.map((r) => r.meanDivMass)),
  P2_divMass_ev_vs_capped: pairedBootstrap(ev.map((r) => r.meanDivMass), mc.map((r) => r.meanDivMass)),
  P2_stick_ev_vs_gapeFree: pairedBootstrap(ev.map((r) => r.meanStick), gf.map((r) => r.meanStick)),
  P2_stick_ev_vs_solitary: pairedBootstrap(ev.map((r) => r.meanStick), sl.map((r) => r.meanStick)),
  P2_col2_ev_vs_gapeFree: pairedBootstrap(ev.map((r) => r.col2FracLate), gf.map((r) => r.col2FracLate)),
};

const outPath = new URL("./evidence/results.json", import.meta.url);
await Deno.mkdir(new URL("./evidence", import.meta.url), { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 28 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
