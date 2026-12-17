import {
  DAY,
  dispShiftOf,
  metaDistance,
  pelagobenthic,
  type PelagoMode,
} from "../../../../apps/lab/src/pelagobenthic/model.ts";

const SEEDS = [2901, 2902, 2903, 2904, 2905, 2906, 2907, 2908];
const MODES: PelagoMode[] = ["evolve", "no_metamorphosis", "continuous_reef", "free_remodel"];
const HORIZON = 30 * DAY; // 28,800 ticks

interface RunRow {
  mode: PelagoMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanBiomass: number;
  meanMetaDist: number;
  meanDispShift: number;
  meanLarvaMass: number;
  meanCueThr: number;
  maxAdultMassObserved: number;
  metamorphosesStarted: number;
  metamorphosesCompleted: number;
  trenchCrossings: number;
  stormVictimsTotal: number;
  meanRecolonizationTicks: number;
  totalIncidentPhotons: number;
  totalAbsorbedPhotons: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as PelagoMode;
  const seed = Number(Deno.args[2]);
  const w = pelagobenthic(seed, { mode });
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

  const row: RunRow = {
    mode, seed, survived: n > 0, matterErrors, finalPop: n,
    maxGeneration: w.maxGeneration,
    meanBiomass: w.meanBiomass,
    meanMetaDist: mean((b) => metaDistance(b.genome)),
    meanDispShift: mean((b) => dispShiftOf(b.genome)),
    meanLarvaMass: mean((b) => b.genome.larvaMass),
    meanCueThr: mean((b) => b.genome.cueThr),
    maxAdultMassObserved: w.maxAdultMassObserved,
    metamorphosesStarted: w.metamorphosesStarted,
    metamorphosesCompleted: w.metamorphosesCompleted,
    trenchCrossings: w.trenchCrossings,
    stormVictimsTotal: w.stormVictimsTotal,
    meanRecolonizationTicks: w.meanRecolonizationTicks(),
    totalIncidentPhotons: w.totalIncidentPhotons,
    totalAbsorbedPhotons: w.totalAbsorbedPhotons,
  };
  console.log("ROW:" + JSON.stringify(row));
  Deno.exit(0);
}

const jobs: Array<{ mode: PelagoMode; seed: number }> = [];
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
      `  done ${row.mode.padEnd(16)} seed=${row.seed} pop=${row.finalPop} bio=${row.meanBiomass.toFixed(0)} metaD=${row.meanMetaDist.toFixed(2)} dShift=${row.meanDispShift.toFixed(2)} xTr=${row.trenchCrossings} meta=${row.metamorphosesCompleted} recol=${row.meanRecolonizationTicks.toFixed(0)}t err=${row.matterErrors}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

function pairedBootstrap(a: number[], b: number[], nBoot = 2000) {
  const diffs = a.map((x, i) => x - b[i]);
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  const wins = diffs.filter((d) => d > 0).length;
  let s = 292929;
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

const byMode = (m: PelagoMode) => SEEDS.map((sd) => rows.find((r) => r.mode === m && r.seed === sd)!);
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
    meanBiomass: avg("meanBiomass"),
    meanMetaDist: avg("meanMetaDist"),
    meanDispShift: avg("meanDispShift"),
    meanLarvaMass: avg("meanLarvaMass"),
    meanCueThr: avg("meanCueThr"),
    maxAdultMassObserved: avg("maxAdultMassObserved"),
    metamorphosesStarted: avg("metamorphosesStarted"),
    metamorphosesCompleted: avg("metamorphosesCompleted"),
    trenchCrossings: avg("trenchCrossings"),
    stormVictimsTotal: avg("stormVictimsTotal"),
    meanRecolonizationTicks: avg("meanRecolonizationTicks"),
    totalIncidentPhotons: avg("totalIncidentPhotons"),
    totalAbsorbedPhotons: avg("totalAbsorbedPhotons"),
  };
}

const ev = byMode("evolve"), nm = byMode("no_metamorphosis"), cr = byMode("continuous_reef"), fr = byMode("free_remodel");
const contrasts = {
  P1_dispShift_ev_vs_cont: pairedBootstrap(ev.map((r) => r.meanDispShift), cr.map((r) => r.meanDispShift)),
  P1_dispShift_ev_vs_free: pairedBootstrap(ev.map((r) => r.meanDispShift), fr.map((r) => r.meanDispShift)),
  P1_metaDist_ev_vs_cont: pairedBootstrap(ev.map((r) => r.meanMetaDist), cr.map((r) => r.meanMetaDist)),
  P1_metaDist_ev_vs_free: pairedBootstrap(ev.map((r) => r.meanMetaDist), fr.map((r) => r.meanMetaDist)),
  P2_recol_ev_vs_noMeta: pairedBootstrap(ev.map((r) => r.meanRecolonizationTicks), nm.map((r) => r.meanRecolonizationTicks)),
  P2_biomass_ev_vs_noMeta: pairedBootstrap(ev.map((r) => r.meanBiomass), nm.map((r) => r.meanBiomass)),
  P2_biomass_ev_vs_cont: pairedBootstrap(ev.map((r) => r.meanBiomass), cr.map((r) => r.meanBiomass)),
};

const outPath = new URL("./evidence/results.json", import.meta.url);
await Deno.mkdir(new URL("./evidence", import.meta.url), { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 29 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
