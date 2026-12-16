import { DAY, archipelago, type ArchipelagoMode } from "../../../../apps/lab/src/archipelago/model.ts";

const SEEDS = [3901, 3902, 3903, 3904, 3905, 3906, 3907, 3908];
const MODES: ArchipelagoMode[] = ["evolve_connected", "isolated_basins", "well_mixed_panmictic", "uniform_archipelago"];
const TICKS = 30 * DAY;

interface RunRec {
  mode: ArchipelagoMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  totalIncidentPhotons: number;
  totalPop: number;
  basinPops: [number, number, number];
  maxGeneration: number;
  meanLatePst: number;
  meanLateAlpha: number;
  meanLateGamma: number;
  meanLateBeta: number;
  migrantArrivals: number;
  migrantEstablished: number;
  nutrientFluxTotal: number;
  localAdaptationLA: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as ArchipelagoMode;
  const seed = Number(Deno.args[2]);
  const w = archipelago(seed, { mode });
  let errors = 0;
  for (let i = 1; i <= TICKS; i++) {
    w.step();
    if (i % 2400 === 0) { try { w.check(); } catch { errors++; } }
  }
  try { w.check(); } catch { errors++; }
  const { la } = w.assayReciprocalTransplant();
  const rec: RunRec = {
    mode, seed,
    survived: w.totalPop > 0,
    matterErrors: errors,
    totalIncidentPhotons: w.totalIncidentPhotons,
    totalPop: w.totalPop,
    basinPops: [w.basins[0].bodies.length, w.basins[1].bodies.length, w.basins[2].bodies.length],
    maxGeneration: w.maxGeneration,
    meanLatePst: w.meanLatePst,
    meanLateAlpha: w.meanLateAlpha,
    meanLateGamma: w.meanLateGamma,
    meanLateBeta: w.meanLateBeta,
    migrantArrivals: w.migrantArrivals,
    migrantEstablished: w.migrantEstablished,
    nutrientFluxTotal: w.nutrientFluxTotal,
    localAdaptationLA: la,
  };
  console.log("RESULT_JSON:" + JSON.stringify(rec));
  Deno.exit(0);
}

function pairedBoot(a: number[], b: number[], seed: number) {
  const diffs = a.map((v, i) => v - b[i]);
  let s = seed >>> 0;
  const rng = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const means: number[] = [];
  for (let k = 0; k < 2000; k++) {
    let sum = 0;
    for (let i = 0; i < diffs.length; i++) sum += diffs[Math.floor(rng() * diffs.length)];
    means.push(sum / diffs.length);
  }
  means.sort((x, y) => x - y);
  return {
    mean: diffs.reduce((x, y) => x + y, 0) / diffs.length,
    ci95: [means[50], means[1950]],
    wins: diffs.filter((x) => x > 0).length,
  };
}

const jobs: Array<{ mode: ArchipelagoMode; seed: number }> = [];
for (const mode of MODES) for (const seed of SEEDS) jobs.push({ mode, seed });

const rows: RunRec[] = [];
const CONC = 8;
let cursor = 0;
async function workerLoop() {
  while (cursor < jobs.length) {
    const job = jobs[cursor++];
    const cmd = new Deno.Command("deno", {
      args: ["run", "-A", "--no-lock", import.meta.url, "--worker", job.mode, String(job.seed)],
      stdout: "piped", stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
    const line = new TextDecoder().decode(out.stdout).split("\n").find((l) => l.startsWith("RESULT_JSON:"));
    if (!line) throw new Error("Missing RESULT_JSON");
    const rec = JSON.parse(line.slice("RESULT_JSON:".length)) as RunRec;
    rows.push(rec);
    console.log(`  done ${rec.mode.padEnd(20)} seed=${rec.seed} pop=${rec.totalPop} PST=${rec.meanLatePst.toFixed(3)} beta=${rec.meanLateBeta.toFixed(2)} LA=${rec.localAdaptationLA.toFixed(1)} mig=${rec.migrantArrivals}(est=${rec.migrantEstablished}) err=${rec.matterErrors}`);
  }
}
await Promise.all(Array.from({ length: CONC }, () => workerLoop()));

const byMode = (m: ArchipelagoMode) => rows.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed);
const meanOf = (arr: RunRec[], fn: (r: RunRec) => number) => arr.reduce((s, r) => s + fn(r), 0) / arr.length;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode(m);
  summary[m] = {
    survived: rs.filter((r) => r.survived).length,
    n: rs.length,
    matterErrors: rs.reduce((s, r) => s + r.matterErrors, 0),
    totalIncidentPhotons: rs[0].totalIncidentPhotons,
    totalPop: meanOf(rs, (r) => r.totalPop),
    maxGeneration: meanOf(rs, (r) => r.maxGeneration),
    meanLatePst: meanOf(rs, (r) => r.meanLatePst),
    meanLateAlpha: meanOf(rs, (r) => r.meanLateAlpha),
    meanLateGamma: meanOf(rs, (r) => r.meanLateGamma),
    meanLateBeta: meanOf(rs, (r) => r.meanLateBeta),
    migrantArrivals: meanOf(rs, (r) => r.migrantArrivals),
    migrantEstablished: meanOf(rs, (r) => r.migrantEstablished),
    nutrientFluxTotal: meanOf(rs, (r) => r.nutrientFluxTotal),
    localAdaptationLA: meanOf(rs, (r) => r.localAdaptationLA),
  };
}

const ev = byMode("evolve_connected"), iso = byMode("isolated_basins"), pan = byMode("well_mixed_panmictic"), uni = byMode("uniform_archipelago");
const contrasts = {
  E1_PST_ev_vs_pan: pairedBoot(ev.map((r) => r.meanLatePst), pan.map((r) => r.meanLatePst), 3911),
  E1_beta_ev_vs_pan: pairedBoot(ev.map((r) => r.meanLateBeta), pan.map((r) => r.meanLateBeta), 3912),
  E1_LA_ev_vs_pan: pairedBoot(ev.map((r) => r.localAdaptationLA), pan.map((r) => r.localAdaptationLA), 3913),
  E2_LA_ev_vs_uni: pairedBoot(ev.map((r) => r.localAdaptationLA), uni.map((r) => r.localAdaptationLA), 3914),
  E2_PST_ev_vs_uni: pairedBoot(ev.map((r) => r.meanLatePst), uni.map((r) => r.meanLatePst), 3915),
  E2_LA_iso_vs_uni: pairedBoot(iso.map((r) => r.localAdaptationLA), uni.map((r) => r.localAdaptationLA), 3916),
  E3_est_ev_vs_iso: pairedBoot(ev.map((r) => r.migrantEstablished), iso.map((r) => r.migrantEstablished), 3917),
};

await Deno.mkdir("docs/ecology/rounds/39/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/39/evidence/results.json", JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 39 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
