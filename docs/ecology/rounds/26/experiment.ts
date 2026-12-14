import { reynolds, DAY, type ReynoldsMode } from "../../../../apps/lab/src/reynolds/model.ts";

const SEEDS = [2601, 2602, 2603, 2604, 2605, 2606, 2607, 2608];
const MODES: ReynoldsMode[] = ["evolve", "pure_quadratic", "pure_stokes", "mass_capped"];
const HORIZON = 30 * DAY; // 28,800 ticks

interface RunRow {
  mode: ReynoldsMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanMass: number;
  p10Mass: number;
  p90Mass: number;
  maxMassObserved: number;
  logMassSD: number;
  bimodalityCoef: number;
  coastFracLate: number;
  coastMassSlope: number;
  reBelow1Frac: number;
  reAbove1Frac: number;
  speedClampFrac: number;
  burnFloorFrac: number;
}

function biomassLogStats(bodies: ReadonlyArray<{ mass: number }>) {
  if (bodies.length < 4) return { sd: 0, bc: 0 };
  let wSum = 0;
  for (const b of bodies) wSum += b.mass;
  if (wSum <= 0) return { sd: 0, bc: 0 };
  let mu = 0;
  for (const b of bodies) mu += (b.mass / wSum) * Math.log2(b.mass);
  let m2 = 0, m3 = 0, m4 = 0;
  for (const b of bodies) {
    const wt = b.mass / wSum;
    const d = Math.log2(b.mass) - mu;
    m2 += wt * d * d;
    m3 += wt * d * d * d;
    m4 += wt * d * d * d * d;
  }
  const sd = Math.sqrt(Math.max(0, m2));
  if (sd < 1e-9) return { sd: 0, bc: 0 };
  const skew = m3 / (sd * sd * sd);
  const kurt = m4 / (m2 * m2);
  // Sarle's bimodality coefficient: (skew^2 + 1) / kurt (> 0.555 indicates bimodality/uniformity)
  const bc = kurt > 1e-9 ? (skew * skew + 1) / kurt : 0;
  return { sd, bc };
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as ReynoldsMode;
  const seed = Number(Deno.args[2]);
  const w = reynolds(seed, { mode });
  let matterErrors = 0;
  for (let tick = 1; tick <= HORIZON; tick++) {
    w.step();
    if (tick % 2400 === 0 || tick === HORIZON) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  const n = w.bodies.length;
  const meanMass = n > 0 ? w.bodies.reduce((s, b) => s + b.mass, 0) / n : 0;
  const sorted = w.bodies.map((b) => b.mass).sort((a, b) => a - b);
  const p10Mass = n > 0 ? sorted[Math.floor(0.1 * n)] : 0;
  const p90Mass = n > 0 ? sorted[Math.min(n - 1, Math.floor(0.9 * n))] : 0;
  const { sd, bc } = biomassLogStats(w.bodies);

  const row: RunRow = {
    mode, seed, survived: n > 0, matterErrors, finalPop: n,
    maxGeneration: w.maxGeneration,
    meanMass, p10Mass, p90Mass, maxMassObserved: w.maxMassObserved,
    logMassSD: sd, bimodalityCoef: bc,
    coastFracLate: w.coastFracLate,
    coastMassSlope: w.coastMassSlope(),
    reBelow1Frac: w.reBelow1Frac,
    reAbove1Frac: w.reAbove1Frac,
    speedClampFrac: w.speedClampFrac,
    burnFloorFrac: w.burnFloorFrac,
  };
  console.log("ROW:" + JSON.stringify(row));
  Deno.exit(0);
}

const jobs: Array<{ mode: ReynoldsMode; seed: number }> = [];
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
      `  done ${row.mode.padEnd(14)} seed=${row.seed} pop=${row.finalPop} m=${row.meanMass.toFixed(1)} maxM=${row.maxMassObserved} sd=${row.logMassSD.toFixed(2)} bc=${row.bimodalityCoef.toFixed(2)} coast=${(row.coastFracLate * 100).toFixed(1)}% slope=${row.coastMassSlope.toFixed(3)} Re<1=${(row.reBelow1Frac * 100).toFixed(0)}% err=${row.matterErrors}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

function pairedBootstrap(a: number[], b: number[], nBoot = 2000) {
  const diffs = a.map((x, i) => x - b[i]);
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  const wins = diffs.filter((d) => d > 0).length;
  let s = 262626;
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

const byMode = (m: ReynoldsMode) => SEEDS.map((sd) => rows.find((r) => r.mode === m && r.seed === sd)!);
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
    meanMass: avg("meanMass"),
    p10Mass: avg("p10Mass"),
    p90Mass: avg("p90Mass"),
    maxMassObserved: avg("maxMassObserved"),
    logMassSD: avg("logMassSD"),
    bimodalityCoef: avg("bimodalityCoef"),
    coastFracLate: avg("coastFracLate"),
    coastMassSlope: avg("coastMassSlope"),
    reBelow1Frac: avg("reBelow1Frac"),
    reAbove1Frac: avg("reAbove1Frac"),
    speedClampFrac: avg("speedClampFrac"),
    burnFloorFrac: avg("burnFloorFrac"),
  };
}

const ev = byMode("evolve"), pq = byMode("pure_quadratic"), ps = byMode("pure_stokes"), mc = byMode("mass_capped");
const contrasts = {
  P1_coastSlope_ev_vs_stokes: pairedBootstrap(ev.map((r) => r.coastMassSlope), ps.map((r) => r.coastMassSlope)),
  P1_coastSlope_ev_vs_quad: pairedBootstrap(ev.map((r) => r.coastMassSlope), pq.map((r) => r.coastMassSlope)),
  P1_coastFrac_ev_vs_stokes: pairedBootstrap(ev.map((r) => r.coastFracLate), ps.map((r) => r.coastFracLate)),
  P2_logSD_ev_vs_quad: pairedBootstrap(ev.map((r) => r.logMassSD), pq.map((r) => r.logMassSD)),
  P2_logSD_ev_vs_stokes: pairedBootstrap(ev.map((r) => r.logMassSD), ps.map((r) => r.logMassSD)),
  P2_logSD_ev_vs_capped: pairedBootstrap(ev.map((r) => r.logMassSD), mc.map((r) => r.logMassSD)),
  P2_bimod_ev_vs_quad: pairedBootstrap(ev.map((r) => r.bimodalityCoef), pq.map((r) => r.bimodalityCoef)),
  P2_bimod_ev_vs_stokes: pairedBootstrap(ev.map((r) => r.bimodalityCoef), ps.map((r) => r.bimodalityCoef)),
};

const outPath = new URL("./evidence/results.json", import.meta.url);
await Deno.mkdir(new URL("./evidence", import.meta.url), { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 26 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
