import { DAY, aosReference, compareSnapshotsBitwise, soaAccelerator } from "../../../../apps/lab/src/accelerator/model.ts";

// Serialized paired AB/BA wall-clock benchmark + 28,800-tick exact bitwise parity across seeds 3701..3708!
const SEEDS = [3701, 3702, 3703, 3704, 3705, 3706, 3707, 3708];
const TICKS = 30 * DAY; // 28,800 ticks

// Equal JIT warm-up on separate training seed 3700
{
  const wA = aosReference(3700);
  const wS = soaAccelerator(3700);
  for (let i = 0; i < 1200; i++) { wA.step(); wS.step(); }
  const d = compareSnapshotsBitwise(wA.snapshot(), wS.snapshot());
  if (d) throw new Error("Warmup parity mismatch: " + d);
}

interface BenchRow {
  seed: number;
  order: "AB" | "BA";
  msAos: number;
  msSoa: number;
  speedup: number;
  parityMismatch: string | null;
  matterErrors: number;
  finalPop: number;
  births: number;
  deaths: number;
  reactions: number;
  rejects: number;
  highPopMs: number;
  highPopBodyTicksPerSec: number;
  highPopParity4800: string | null;
  stasisParity4800: string | null;
}

const rows: BenchRow[] = [];
for (let idx = 0; idx < SEEDS.length; idx++) {
  const seed = SEEDS[idx];
  const order: "AB" | "BA" = (idx & 1) === 0 ? "AB" : "BA";
  let msAos = 0, msSoa = 0;
  let wAos = aosReference(seed);
  let wSoa = soaAccelerator(seed);

  const runAos = () => {
    const t0 = performance.now();
    for (let i = 0; i < TICKS; i++) wAos.step();
    msAos = performance.now() - t0;
  };
  const runSoa = () => {
    const t0 = performance.now();
    for (let i = 0; i < TICKS; i++) wSoa.step();
    msSoa = performance.now() - t0;
  };

  if (order === "AB") { runAos(); runSoa(); } else { runSoa(); runAos(); }

  let matterErrors = 0;
  try { wAos.check(); wSoa.check(); } catch { matterErrors++; }
  const parityMismatch = compareSnapshotsBitwise(wAos.snapshot(), wSoa.snapshot());
  const speedup = msAos / msSoa;

  // High-pop throughput + 4,800-tick parity twin
  const wHpAos = aosReference(seed, { highPop: true });
  const wHpSoa = soaAccelerator(seed, { highPop: true });
  let hpBodyTicks = 0;
  const th0 = performance.now();
  for (let i = 0; i < 4800; i++) { wHpSoa.step(); hpBodyTicks += wHpSoa.bodyCount; }
  const highPopMs = performance.now() - th0;
  for (let i = 0; i < 4800; i++) wHpAos.step();
  const highPopParity4800 = compareSnapshotsBitwise(wHpAos.snapshot(), wHpSoa.snapshot());

  // Stasis 4,800-tick parity twin (freeze at tick 2,400)
  const wStAos = aosReference(seed, { stasisAt: 2400 });
  const wStSoa = soaAccelerator(seed, { stasisAt: 2400 });
  for (let i = 0; i < 4800; i++) { wStAos.step(); wStSoa.step(); }
  const stasisParity4800 = compareSnapshotsBitwise(wStAos.snapshot(), wStSoa.snapshot());

  rows.push({
    seed, order, msAos, msSoa, speedup, parityMismatch, matterErrors,
    finalPop: wSoa.bodyCount, births: wSoa.births, deaths: wSoa.deaths,
    reactions: wSoa.totalReactions, rejects: wSoa.totalRejects,
    highPopMs, highPopBodyTicksPerSec: hpBodyTicks / (highPopMs / 1000),
    highPopParity4800, stasisParity4800,
  });
  console.log(`  done seed=${seed} (${order}) aos=${msAos.toFixed(0)}ms soa=${msSoa.toFixed(0)}ms speedup=${speedup.toFixed(2)}x parity=${parityMismatch === null ? "EXACT" : "FAIL"} hp=${(hpBodyTicks / (highPopMs / 1000) / 1e6).toFixed(2)}M bt/s`);
}

function bootGeoMean(ratios: number[], seed: number) {
  let s = seed >>> 0;
  const rng = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const logs = ratios.map((r) => Math.log(r));
  const samples: number[] = [];
  for (let b = 0; b < 2000; b++) {
    let sum = 0;
    for (let i = 0; i < logs.length; i++) sum += logs[Math.floor(rng() * logs.length)];
    samples.push(Math.exp(sum / logs.length));
  }
  samples.sort((a, b) => a - b);
  return {
    geoMean: Math.exp(logs.reduce((a, b) => a + b, 0) / logs.length),
    ci95: [samples[50], samples[1950]],
  };
}

const speedups = rows.map((r) => r.speedup);
const sortedS = [...speedups].sort((a, b) => a - b);
const geo = bootGeoMean(speedups, 3711);
const parityFailures = rows.filter((r) => r.parityMismatch !== null || r.highPopParity4800 !== null || r.stasisParity4800 !== null).length;
const matterErrors = rows.reduce((s, r) => s + r.matterErrors, 0);
const verdict = parityFailures > 0 || matterErrors > 0 ? "FAIL" : geo.ci95[0] >= 5.0 ? "PASS" : "PARITY-ONLY";

const summary = {
  runtime: `Deno ${Deno.version.deno} (V8 ${Deno.version.v8})`,
  seeds: SEEDS.length,
  ticksPerRun: TICKS,
  parityFailures,
  matterErrors,
  meanAosMs: rows.reduce((s, r) => s + r.msAos, 0) / rows.length,
  meanSoaMs: rows.reduce((s, r) => s + r.msSoa, 0) / rows.length,
  medianSpeedup: 0.5 * (sortedS[3] + sortedS[4]),
  geoMeanSpeedup: geo.geoMean,
  geoMeanCI95: geo.ci95,
  meanHighPopBodyTicksPerSec: rows.reduce((s, r) => s + r.highPopBodyTicksPerSec, 0) / rows.length,
  verdict,
};

await Deno.mkdir("docs/ecology/rounds/37/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/37/evidence/results.json", JSON.stringify({ summary, rows }, null, 2));
console.log("\n=== ROUND 37 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
