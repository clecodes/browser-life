import { armsrace, DAY, type ArmsRaceMode } from "../../../../apps/lab/src/armsrace/model.ts";

const SEEDS = [3201, 3202, 3203, 3204, 3205, 3206, 3207, 3208];
const MODES: ArmsRaceMode[] = ["evolve", "keys_frozen", "venom_off", "fast_mut"];
const HORIZON = 30 * DAY; // 28,800 ticks

interface RunRow {
  mode: ArmsRaceMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  medianGeneration: number;
  predDeathShare: number;
  engulfments: number;
  nips: number;
  venomRejects: number;
  meanToxinLoad: number;
  meanDetoxLoad: number;
  sShiftFunc: number;
  sShiftShadow: number;
  sShiftExcess: number;
  sDiagExcess: number;
  sShiftCommonExcess: number;
  sDiagCommonExcess: number;
  funcTurnover: number;
  shadowTurnover: number;
  turnoverExcess: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as ArmsRaceMode;
  const seed = Number(Deno.args[2]);
  const w = armsrace(seed, { mode });
  let matterErrors = 0;
  for (let tick = 1; tick <= HORIZON; tick++) {
    w.step();
    if (tick % 2400 === 0 || tick === HORIZON) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  const n = w.bodies.length;
  const gens = w.bodies.map((b) => b.generation).sort((a, b) => a - b);
  const medianGeneration = n > 0 ? gens[Math.floor(n / 2)] : 0;
  const totDeaths = w.deaths + w.predationDeaths;
  const ts = w.getTimeShift();

  const row: RunRow = {
    mode, seed, survived: n > 0, matterErrors, finalPop: n,
    maxGeneration: w.maxGeneration, medianGeneration,
    predDeathShare: totDeaths > 0 ? w.predationDeaths / totDeaths : 0,
    engulfments: w.engulfments, nips: w.nips, venomRejects: w.venomRejects,
    meanToxinLoad: n > 0 ? w.bodies.reduce((s, b) => s + b.genome.toxinLoad, 0) / n : 0,
    meanDetoxLoad: n > 0 ? w.bodies.reduce((s, b) => s + b.genome.detoxLoad, 0) / n : 0,
    sShiftFunc: ts.sShiftFunc,
    sShiftShadow: ts.sShiftShadow,
    sShiftExcess: ts.sShiftExcess,
    sDiagExcess: ts.sDiagExcess,
    sShiftCommonExcess: ts.sShiftCommonExcess,
    sDiagCommonExcess: ts.sDiagCommonExcess,
    funcTurnover: ts.funcTurnover,
    shadowTurnover: ts.shadowTurnover,
    turnoverExcess: ts.turnoverExcess,
  };
  console.log("ROW:" + JSON.stringify(row));
  Deno.exit(0);
}

const jobs: Array<{ mode: ArmsRaceMode; seed: number }> = [];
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
      `  done ${row.mode.padEnd(12)} seed=${row.seed} pop=${row.finalPop} medGen=${row.medianGeneration} predD=${(row.predDeathShare * 100).toFixed(0)}% rej=${row.venomRejects} SΔ=${row.sShiftExcess.toFixed(4)} ScΔ=${row.sShiftCommonExcess.toFixed(4)} turnΔ=${row.turnoverExcess.toFixed(3)} err=${row.matterErrors}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

function pairedBootstrap(a: number[], b: number[], nBoot = 2000) {
  const diffs = a.map((x, i) => x - b[i]);
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  const wins = diffs.filter((d) => d > 0).length;
  let s = 323232;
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

const byMode = (m: ArmsRaceMode) => SEEDS.map((sd) => rows.find((r) => r.mode === m && r.seed === sd)!);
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
    medianGeneration: avg("medianGeneration"),
    predDeathShare: avg("predDeathShare"),
    engulfments: avg("engulfments"),
    nips: avg("nips"),
    venomRejects: avg("venomRejects"),
    meanToxinLoad: avg("meanToxinLoad"),
    meanDetoxLoad: avg("meanDetoxLoad"),
    sShiftFunc: avg("sShiftFunc"),
    sShiftShadow: avg("sShiftShadow"),
    sShiftExcess: avg("sShiftExcess"),
    sDiagExcess: avg("sDiagExcess"),
    sShiftCommonExcess: avg("sShiftCommonExcess"),
    sDiagCommonExcess: avg("sDiagCommonExcess"),
    funcTurnover: avg("funcTurnover"),
    shadowTurnover: avg("shadowTurnover"),
    turnoverExcess: avg("turnoverExcess"),
  };
}

const ev = byMode("evolve"), kf = byMode("keys_frozen"), vo = byMode("venom_off"), fm = byMode("fast_mut");
const zeros = SEEDS.map(() => 0);
const contrasts = {
  P1_sShiftExcess_ev_vs_0: pairedBootstrap(ev.map((r) => r.sShiftExcess), zeros),
  P1_sShiftExcess_ev_vs_frozen: pairedBootstrap(ev.map((r) => r.sShiftExcess), kf.map((r) => r.sShiftExcess)),
  P1_sShiftExcess_ev_vs_venomOff: pairedBootstrap(ev.map((r) => r.sShiftExcess), vo.map((r) => r.sShiftExcess)),
  P1_sShiftCommon_ev_vs_0: pairedBootstrap(ev.map((r) => r.sShiftCommonExcess), zeros),
  P1_sShiftCommon_fastMut_vs_0: pairedBootstrap(fm.map((r) => r.sShiftCommonExcess), zeros),
  P2_turnoverExcess_ev_vs_0: pairedBootstrap(ev.map((r) => r.turnoverExcess), zeros),
  P2_toxinLoad_ev_vs_venomOff: pairedBootstrap(ev.map((r) => r.meanToxinLoad), vo.map((r) => r.meanToxinLoad)),
  P2_detoxLoad_ev_vs_venomOff: pairedBootstrap(ev.map((r) => r.meanDetoxLoad), vo.map((r) => r.meanDetoxLoad)),
};

const outPath = new URL("./evidence/results.json", import.meta.url);
await Deno.mkdir(new URL("./evidence", import.meta.url), { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 32 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
