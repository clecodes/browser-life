import {
  DAY,
  assayGaitscaleCOT,
  gaitscale,
  type GaitscaleMode,
} from "../../../../apps/lab/src/gaitscale/model.ts";

const SEEDS = [3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008];
const MODES: GaitscaleMode[] = ["evolve", "scale_flat_actuators", "mass_capped", "single_actuator"];
const HORIZON = 30 * DAY; // 28,800 ticks

interface RunRow {
  mode: GaitscaleMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanCilia: number;
  meanFin: number;
  meanJet: number;
  meanLeg: number;
  corrCiliaLogMass: number;
  corrJetLogMass: number;
  corrLegBed: number;
  maxMassObserved: number;
  reBelow1Frac: number;
  reAbove1Frac: number;
  speedClampFrac: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as GaitscaleMode;
  const seed = Number(Deno.args[2]);
  const w = gaitscale(seed, { mode });
  let matterErrors = 0;
  for (let tick = 1; tick <= HORIZON; tick++) {
    w.step();
    if (tick % 2400 === 0 || tick === HORIZON) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  const n = w.bodies.length;
  const mean = (fn: (b: (typeof w.bodies)[number]) => number) =>
    n > 0 ? w.bodies.reduce((s, b) => s + fn(b), 0) / n : 0;
  const cor = w.actuatorCorrelations();

  const row: RunRow = {
    mode, seed, survived: n > 0, matterErrors, finalPop: n,
    maxGeneration: w.maxGeneration,
    meanCilia: mean((b) => b.genome.act.cilia),
    meanFin: mean((b) => b.genome.act.fin),
    meanJet: mean((b) => b.genome.act.jet),
    meanLeg: mean((b) => b.genome.act.leg),
    corrCiliaLogMass: cor.corrCiliaLogMass,
    corrJetLogMass: cor.corrJetLogMass,
    corrLegBed: cor.corrLegBed,
    maxMassObserved: w.maxMassObserved,
    reBelow1Frac: w.reBelow1Frac,
    reAbove1Frac: w.reAbove1Frac,
    speedClampFrac: w.speedClampFrac,
  };
  console.log("ROW:" + JSON.stringify(row));
  Deno.exit(0);
}

const jobs: Array<{ mode: GaitscaleMode; seed: number }> = [];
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
      `  done ${row.mode.padEnd(20)} seed=${row.seed} pop=${row.finalPop} [c=${row.meanCilia.toFixed(1)} f=${row.meanFin.toFixed(1)} j=${row.meanJet.toFixed(1)} l=${row.meanLeg.toFixed(1)}] rCM=${row.corrCiliaLogMass.toFixed(2)} rJM=${row.corrJetLogMass.toFixed(2)} rLB=${row.corrLegBed.toFixed(2)} err=${row.matterErrors}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

function pairedBootstrap(a: number[], b: number[], nBoot = 2000) {
  const diffs = a.map((x, i) => x - b[i]);
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  const wins = diffs.filter((d) => d > 0).length;
  let s = 303030;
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

const byMode = (m: GaitscaleMode) => SEEDS.map((sd) => rows.find((r) => r.mode === m && r.seed === sd)!);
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
    meanCilia: avg("meanCilia"),
    meanFin: avg("meanFin"),
    meanJet: avg("meanJet"),
    meanLeg: avg("meanLeg"),
    corrCiliaLogMass: avg("corrCiliaLogMass"),
    corrJetLogMass: avg("corrJetLogMass"),
    corrLegBed: avg("corrLegBed"),
    maxMassObserved: avg("maxMassObserved"),
    reBelow1Frac: avg("reBelow1Frac"),
    reAbove1Frac: avg("reAbove1Frac"),
    speedClampFrac: avg("speedClampFrac"),
  };
}

const ev = byMode("evolve"), sf = byMode("scale_flat_actuators"), mc = byMode("mass_capped"), sa = byMode("single_actuator");
const contrasts = {
  P1_corrCiliaM_ev_vs_flat: pairedBootstrap(ev.map((r) => r.corrCiliaLogMass), sf.map((r) => r.corrCiliaLogMass)),
  P1_corrJetM_ev_vs_flat: pairedBootstrap(ev.map((r) => r.corrJetLogMass), sf.map((r) => r.corrJetLogMass)),
  P1_cilia_ev_vs_flat: pairedBootstrap(ev.map((r) => r.meanCilia), sf.map((r) => r.meanCilia)),
  P1_jet_ev_vs_flat: pairedBootstrap(ev.map((r) => r.meanJet), sf.map((r) => r.meanJet)),
  P2_corrLegBed_ev_vs_flat: pairedBootstrap(ev.map((r) => r.corrLegBed), sf.map((r) => r.corrLegBed)),
  P2_corrLegBed_ev_vs_capped: pairedBootstrap(ev.map((r) => r.corrLegBed), mc.map((r) => r.corrLegBed)),
  P3_pop_ev_vs_single: pairedBootstrap(ev.map((r) => r.finalPop), sa.map((r) => r.finalPop)),
};

const staticCOT = assayGaitscaleCOT();
const outPath = new URL("./evidence/results.json", import.meta.url);
await Deno.mkdir(new URL("./evidence", import.meta.url), { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({ staticCOT, summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 30 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
