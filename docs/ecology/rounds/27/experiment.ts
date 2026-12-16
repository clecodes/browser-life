import { cilia, DAY, type CiliaMode } from "../../../../apps/lab/src/cilia/model.ts";

const SEEDS = [2701, 2702, 2703, 2704, 2705, 2706, 2707, 2708];
const MODES: CiliaMode[] = ["evolve", "suction_off", "solitary_only", "unaligned_cancel"];
const HORIZON = 30 * DAY; // 28,800 ticks

interface RunRow {
  mode: CiliaMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanCilia: number;
  meanStick: number;
  col2FracLate: number;
  col3FracLate: number;
  attachedBirths: number;
  nutrientDrawnTotal: number;
  motesDisplacedTotal: number;
  activeSuctionCellTicks: number;
  suctionCapturesSolo: number;
  suctionCapturesCol: number;
  pumpBeatsPaid: number;
  pumpBeatsDenied: number;
  linksFinal: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as CiliaMode;
  const seed = Number(Deno.args[2]);
  const w = cilia(seed, { mode });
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
    meanCilia: mean((b) => b.genome.cilia),
    meanStick: mean((b) => b.genome.stickProb),
    col2FracLate: w.col2FracLate,
    col3FracLate: w.col3FracLate,
    attachedBirths: w.attachedBirths,
    nutrientDrawnTotal: w.nutrientDrawnTotal,
    motesDisplacedTotal: w.motesDisplacedTotal,
    activeSuctionCellTicks: w.activeSuctionCellTicks,
    suctionCapturesSolo: w.suctionCapturesSolo,
    suctionCapturesCol: w.suctionCapturesCol,
    pumpBeatsPaid: w.pumpBeatsPaid,
    pumpBeatsDenied: w.pumpBeatsDenied,
    linksFinal: w.links.length,
  };
  console.log("ROW:" + JSON.stringify(row));
  Deno.exit(0);
}

const jobs: Array<{ mode: CiliaMode; seed: number }> = [];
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
      `  done ${row.mode.padEnd(16)} seed=${row.seed} pop=${row.finalPop} cilia=${row.meanCilia.toFixed(2)} stick=${row.meanStick.toFixed(2)} col2=${(row.col2FracLate * 100).toFixed(2)}% Ndraw=${row.nutrientDrawnTotal} err=${row.matterErrors}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

function pairedBootstrap(a: number[], b: number[], nBoot = 2000) {
  const diffs = a.map((x, i) => x - b[i]);
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  const wins = diffs.filter((d) => d > 0).length;
  let s = 272727;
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

const byMode = (m: CiliaMode) => SEEDS.map((sd) => rows.find((r) => r.mode === m && r.seed === sd)!);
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
    meanStick: avg("meanStick"),
    col2FracLate: avg("col2FracLate"),
    col3FracLate: avg("col3FracLate"),
    attachedBirths: avg("attachedBirths"),
    nutrientDrawnTotal: avg("nutrientDrawnTotal"),
    motesDisplacedTotal: avg("motesDisplacedTotal"),
    activeSuctionCellTicks: avg("activeSuctionCellTicks"),
    suctionCapturesSolo: avg("suctionCapturesSolo"),
    suctionCapturesCol: avg("suctionCapturesCol"),
    linksFinal: avg("linksFinal"),
  };
}

const ev = byMode("evolve"), so = byMode("suction_off"), sl = byMode("solitary_only"), uc = byMode("unaligned_cancel");
const contrasts = {
  P1_cilia_ev_vs_suctionOff: pairedBootstrap(ev.map((r) => r.meanCilia), so.map((r) => r.meanCilia)),
  P1_cilia_ev_vs_unaligned: pairedBootstrap(ev.map((r) => r.meanCilia), uc.map((r) => r.meanCilia)),
  P2_stick_ev_vs_suctionOff: pairedBootstrap(ev.map((r) => r.meanStick), so.map((r) => r.meanStick)),
  P2_stick_ev_vs_unaligned: pairedBootstrap(ev.map((r) => r.meanStick), uc.map((r) => r.meanStick)),
  P2_col2_ev_vs_suctionOff: pairedBootstrap(ev.map((r) => r.col2FracLate), so.map((r) => r.col2FracLate)),
  P2_col2_ev_vs_unaligned: pairedBootstrap(ev.map((r) => r.col2FracLate), uc.map((r) => r.col2FracLate)),
  P3_pop_ev_vs_solitary: pairedBootstrap(ev.map((r) => r.finalPop), sl.map((r) => r.finalPop)),
};

const outPath = new URL("./evidence/results.json", import.meta.url);
await Deno.mkdir(new URL("./evidence", import.meta.url), { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 27 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
