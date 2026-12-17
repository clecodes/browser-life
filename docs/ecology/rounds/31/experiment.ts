import { chemnet, DAY, type ChemnetMode } from "../../../../apps/lab/src/chemnet/model.ts";

const SEEDS = [3101, 3102, 3103, 3104, 3105, 3106, 3107, 3108];
const MODES: ChemnetMode[] = ["evolve", "catalysis_off", "single_pool", "well_mixed_chem"];
const HORIZON = 30 * DAY; // 28,800 ticks

interface RunRow {
  mode: ChemnetMode;
  seed: number;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  maxGeneration: number;
  meanRxRate: number;
  guildCount: number;
  chemEntropy: number;
  reactionsTotal: number;
  xfeedTotal: number;
  enzymeEnergyTotal: number;
  c0Final: number;
  c1Final: number;
  c2Final: number;
  c3Final: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as ChemnetMode;
  const seed = Number(Deno.args[2]);
  const w = chemnet(seed, { mode });
  let matterErrors = 0;
  for (let tick = 1; tick <= HORIZON; tick++) {
    w.step();
    if (tick % 2400 === 0 || tick === HORIZON) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  const n = w.bodies.length;
  const meanRxRate = n > 0 ? w.bodies.reduce((s, b) => s + b.genome.rxRate, 0) / n : 0;

  const row: RunRow = {
    mode, seed, survived: n > 0, matterErrors, finalPop: n,
    maxGeneration: w.maxGeneration,
    meanRxRate,
    guildCount: w.catalyticGuildCount(),
    chemEntropy: w.chemEntropyC123(),
    reactionsTotal: w.reactionsTotal,
    xfeedTotal: w.xfeedTotal,
    enzymeEnergyTotal: w.enzymeEnergyTotal,
    c0Final: w.chemSpeciesTotal(0),
    c1Final: w.chemSpeciesTotal(1),
    c2Final: w.chemSpeciesTotal(2),
    c3Final: w.chemSpeciesTotal(3),
  };
  console.log("ROW:" + JSON.stringify(row));
  Deno.exit(0);
}

const jobs: Array<{ mode: ChemnetMode; seed: number }> = [];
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
      `  done ${row.mode.padEnd(15)} seed=${row.seed} pop=${row.finalPop} rate=${row.meanRxRate.toFixed(2)} guilds=${row.guildCount} H=${row.chemEntropy.toFixed(2)} rx=${row.reactionsTotal} xf=${row.xfeedTotal} err=${row.matterErrors}`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

function pairedBootstrap(a: number[], b: number[], nBoot = 2000) {
  const diffs = a.map((x, i) => x - b[i]);
  const mean = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  const wins = diffs.filter((d) => d > 0).length;
  let s = 313131;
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

const byMode = (m: ChemnetMode) => SEEDS.map((sd) => rows.find((r) => r.mode === m && r.seed === sd)!);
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
    meanRxRate: avg("meanRxRate"),
    guildCount: avg("guildCount"),
    chemEntropy: avg("chemEntropy"),
    reactionsTotal: avg("reactionsTotal"),
    xfeedTotal: avg("xfeedTotal"),
    enzymeEnergyTotal: avg("enzymeEnergyTotal"),
    c0Final: avg("c0Final"),
    c1Final: avg("c1Final"),
    c2Final: avg("c2Final"),
    c3Final: avg("c3Final"),
  };
}

const ev = byMode("evolve"), co = byMode("catalysis_off"), sp = byMode("single_pool"), wm = byMode("well_mixed_chem");
const contrasts = {
  P1_rxRate_ev_vs_catOff: pairedBootstrap(ev.map((r) => r.meanRxRate), co.map((r) => r.meanRxRate)),
  P1_rxRate_ev_vs_single: pairedBootstrap(ev.map((r) => r.meanRxRate), sp.map((r) => r.meanRxRate)),
  P1_rxRate_ev_vs_wellMixed: pairedBootstrap(ev.map((r) => r.meanRxRate), wm.map((r) => r.meanRxRate)),
  P1_guilds_ev_vs_catOff: pairedBootstrap(ev.map((r) => r.guildCount), co.map((r) => r.guildCount)),
  P1_entropy_ev_vs_catOff: pairedBootstrap(ev.map((r) => r.chemEntropy), co.map((r) => r.chemEntropy)),
  P2_xfeed_ev_vs_wellMixed: pairedBootstrap(ev.map((r) => r.xfeedTotal), wm.map((r) => r.xfeedTotal)),
  P2_pop_ev_vs_catOff: pairedBootstrap(ev.map((r) => r.finalPop), co.map((r) => r.finalPop)),
  P2_pop_ev_vs_single: pairedBootstrap(ev.map((r) => r.finalPop), sp.map((r) => r.finalPop)),
};

const outPath = new URL("./evidence/results.json", import.meta.url);
await Deno.mkdir(new URL("./evidence", import.meta.url), { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 31 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
