import {
  DAY,
  STASIS_FREEZE_TICK,
  biosphere,
  cloneBiosphereGenome,
  functionalBinKey,
  type BiosphereGenome,
  type BiosphereMode,
  type EnvSnapshot,
} from "../../../../apps/lab/src/biosphere/model.ts";

const SEEDS = [2001, 2002, 2003, 2004, 2005, 2006];
const MODES: BiosphereMode[] = ["evolve", "steady_forcing", "stasis"];
const TICKS = 60 * DAY; // 57,600 ticks (60 full days!)
const CENSUS_STEP = 960; // 1 census/day

interface RunSummary {
  seed: number;
  mode: BiosphereMode;
  survived: boolean;
  matterErrors: number;
  totalIncidentPhotons: number;
  finalPop: number;
  finalPairs: number;
  meanWChemo: number;
  meanLeg: number;
  meanToxinLoad: number;
  meanDockAff: number;
  maxGeneration: number;
  // Post-Day-15 novel persistent functional bins (Opus 5.5 spec)
  realPersistNovel: number;
  shadowPersistNovel: number;
  excessPersistNovel: number;
  // Bedau-Packard post-Day-15 activity over Days 40-60
  realActivityLate: number;
  shadowActivityLate: number;
  activityExcessAex: number;
  // Reciprocal factorial tournament scores (Day-60 biomass share in BOTH Day-15 and Day-60 env snapshots!)
  tourneyInDay15Env: number;
  tourneyInDay60Env: number;
}

function sampleGenomes(list: BiosphereGenome[], count: number): BiosphereGenome[] {
  if (list.length === 0) return [];
  const out: BiosphereGenome[] = [];
  for (let i = 0; i < count; i++) out.push(cloneBiosphereGenome(list[Math.floor((i * list.length) / count)]));
  return out;
}

function runReciprocalTournament(
  seed: number,
  envSnap: EnvSnapshot,
  day15Genomes: BiosphereGenome[],
  day60Genomes: BiosphereGenome[],
): number {
  if (day15Genomes.length === 0 || day60Genomes.length === 0) return 0.5;
  const g15 = sampleGenomes(day15Genomes, 32);
  const g60 = sampleGenomes(day60Genomes, 32);
  // Balanced reciprocal slot-swapped pair so initial positions cancel identically!
  const runOrder = (swap: boolean, salt: number): number => {
    const founders: Array<{ genome: BiosphereGenome; tag: number }> = [];
    for (let i = 0; i < 32; i++) {
      if (!swap) {
        founders.push({ genome: g15[i], tag: 0 });
        founders.push({ genome: g60[i], tag: 1 });
      } else {
        founders.push({ genome: g60[i], tag: 1 });
        founders.push({ genome: g15[i], tag: 0 });
      }
    }
    const w = biosphere(seed + salt, {
      mode: "evolve",
      horizonTicks: TICKS,
      mutationOff: true,
      envSnapshot: envSnap,
      tournamentFounders: founders,
    });
    for (let tk = 0; tk < 5 * DAY; tk++) w.step();
    w.check();
    let m15 = 0, m60 = 0;
    for (const b of w.bodies) {
      if (b.cohortTag === 1) m60 += b.mass;
      else m15 += b.mass;
    }
    return m15 + m60 > 0 ? m60 / (m15 + m60) : 0.5;
  };
  return 0.5 * (runOrder(false, 71000) + runOrder(true, 72000));
}

function runSingle(seed: number, mode: BiosphereMode): RunSummary {
  const w = biosphere(seed, { mode, horizonTicks: TICKS });
  let matterErrors = 0;
  let day15Snap: EnvSnapshot | null = null;
  let day15Genomes: BiosphereGenome[] = [];

  const realSeenPre15 = new Set<string>();
  const shSeenPre15 = new Set<string>();
  const realPostAge = new Map<string, number>();
  const shPostAge = new Map<string, number>();
  const realConsec = new Map<string, number>();
  const shConsec = new Map<string, number>();
  const realPersist = new Set<string>();
  const shPersist = new Set<string>();
  let realActLate = 0;
  let shActLate = 0;

  for (let i = 0; i < TICKS; i++) {
    w.step();
    const tick = i + 1;
    if (tick === STASIS_FREEZE_TICK) {
      day15Snap = w.captureEnvSnapshot();
      day15Genomes = w.bodies.map((b) => cloneBiosphereGenome(b.genome));
    }
    if (tick % CENSUS_STEP === 0) {
      const rCounts = new Map<string, number>();
      const sCounts = new Map<string, number>();
      for (const b of w.bodies) {
        const rk = functionalBinKey(b.genome);
        const sk = functionalBinKey(b.shadow);
        rCounts.set(rk, (rCounts.get(rk) ?? 0) + 1);
        sCounts.set(sk, (sCounts.get(sk) ?? 0) + 1);
      }
      if (tick <= STASIS_FREEZE_TICK) {
        for (const k of rCounts.keys()) realSeenPre15.add(k);
        for (const k of sCounts.keys()) shSeenPre15.add(k);
      } else {
        // Post-Day-15 novel bins & persistence (>=5 bodies for >=2 consecutive censuses)
        for (const [k, cnt] of rCounts) {
          if (realSeenPre15.has(k)) continue;
          const age = (realPostAge.get(k) ?? 0) + 1;
          realPostAge.set(k, age);
          const c = cnt >= 5 ? (realConsec.get(k) ?? 0) + 1 : 0;
          realConsec.set(k, c);
          if (c >= 2) realPersist.add(k);
          if (tick >= 40 * DAY) realActLate += age;
        }
        for (const k of realConsec.keys()) if (!rCounts.has(k)) realConsec.set(k, 0);

        for (const [k, cnt] of sCounts) {
          if (shSeenPre15.has(k)) continue;
          const age = (shPostAge.get(k) ?? 0) + 1;
          shPostAge.set(k, age);
          const c = cnt >= 5 ? (shConsec.get(k) ?? 0) + 1 : 0;
          shConsec.set(k, c);
          if (c >= 2) shPersist.add(k);
          if (tick >= 40 * DAY) shActLate += age;
        }
        for (const k of shConsec.keys()) if (!sCounts.has(k)) shConsec.set(k, 0);
      }
    }
    if (tick % 2400 === 0) {
      try { w.check(); } catch { matterErrors++; }
    }
  }
  try { w.check(); } catch { matterErrors++; }

  const day60Snap = w.captureEnvSnapshot();
  const day60Genomes = w.bodies.map((b) => cloneBiosphereGenome(b.genome));
  let tourneyInDay15Env = 0.5;
  let tourneyInDay60Env = 0.5;
  if ((mode === "evolve" || mode === "stasis") && day15Snap) {
    tourneyInDay15Env = runReciprocalTournament(seed, day15Snap, day15Genomes, day60Genomes);
    tourneyInDay60Env = runReciprocalTournament(seed + 1000, day60Snap, day15Genomes, day60Genomes);
  }

  const pop = w.bodies.length;
  const denom = Math.max(1, pop);
  return {
    seed, mode, survived: pop > 0, matterErrors,
    totalIncidentPhotons: w.totalIncidentPhotons,
    finalPop: pop,
    finalPairs: w.partners.length,
    meanWChemo: w.bodies.reduce((a, b) => a + b.genome.w[0], 0) / denom,
    meanLeg: w.bodies.reduce((a, b) => a + b.genome.act.leg, 0) / denom,
    meanToxinLoad: w.bodies.reduce((a, b) => a + b.genome.toxinLoad, 0) / denom,
    meanDockAff: w.bodies.reduce((a, b) => a + b.genome.dockAff, 0) / denom,
    maxGeneration: w.maxGeneration,
    realPersistNovel: realPersist.size,
    shadowPersistNovel: shPersist.size,
    excessPersistNovel: realPersist.size - shPersist.size,
    realActivityLate: realActLate,
    shadowActivityLate: shActLate,
    activityExcessAex: realActLate - shActLate,
    tourneyInDay15Env,
    tourneyInDay60Env,
  };
}

function pairedBootstrap(diffs: number[], nBoot = 2000): { mean: number; ci95: [number, number]; wins: number } {
  const n = diffs.length;
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const wins = diffs.filter((d) => d > 0).length;
  const samples: number[] = [];
  let s = 202020;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let b = 0; b < nBoot; b++) {
    let acc = 0;
    for (let i = 0; i < n; i++) acc += diffs[Math.floor(rand() * n)];
    samples.push(acc / n);
  }
  samples.sort((a, b) => a - b);
  return { mean, ci95: [samples[Math.floor(0.025 * nBoot)], samples[Math.floor(0.975 * nBoot)]], wins };
}

if (Deno.args[0] === "--worker") {
  const seed = Number(Deno.args[1]);
  const mode = Deno.args[2] as BiosphereMode;
  console.log(JSON.stringify(runSingle(seed, mode)));
  Deno.exit(0);
}

const jobs: Array<{ seed: number; mode: BiosphereMode }> = [];
for (const mode of MODES) for (const seed of SEEDS) jobs.push({ seed, mode });

const results: RunSummary[] = [];
const CONCURRENCY = 6; // 6 parallel workers on 10 cores for fast 60-day run!
let cursor = 0;
const selfUrl = new URL(import.meta.url).pathname;

async function worker() {
  while (cursor < jobs.length) {
    const job = jobs[cursor++];
    const cmd = new Deno.Command(Deno.execPath(), {
      args: ["run", "-A", "--no-lock", selfUrl, "--worker", String(job.seed), job.mode],
      stdout: "piped", stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
    const parsed = JSON.parse(new TextDecoder().decode(out.stdout).trim()) as RunSummary;
    results.push(parsed);
    console.log(
      `  done ${job.mode.padEnd(14)} seed=${job.seed} pop=${parsed.finalPop} gen=${parsed.maxGeneration} nov=${parsed.realPersistNovel}/${parsed.shadowPersistNovel} Aex=${parsed.activityExcessAex} T15=${(parsed.tourneyInDay15Env * 100).toFixed(1)}% T60=${(parsed.tourneyInDay60Env * 100).toFixed(1)}%`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
results.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode) || a.seed - b.seed);

const byMode: Record<string, Record<string, number>> = {};
for (const m of MODES) {
  const rs = results.filter((r) => r.mode === m);
  const avg = (fn: (r: RunSummary) => number) => rs.reduce((a, r) => a + fn(r), 0) / rs.length;
  byMode[m] = {
    survived: rs.filter((r) => r.survived).length,
    n: rs.length,
    finalPop: avg((r) => r.finalPop),
    finalPairs: avg((r) => r.finalPairs),
    meanWChemo: avg((r) => r.meanWChemo),
    meanLeg: avg((r) => r.meanLeg),
    meanToxinLoad: avg((r) => r.meanToxinLoad),
    meanDockAff: avg((r) => r.meanDockAff),
    maxGeneration: avg((r) => r.maxGeneration),
    realPersistNovel: avg((r) => r.realPersistNovel),
    shadowPersistNovel: avg((r) => r.shadowPersistNovel),
    excessPersistNovel: avg((r) => r.excessPersistNovel),
    activityExcessAex: avg((r) => r.activityExcessAex),
    tourneyInDay15Env: avg((r) => r.tourneyInDay15Env),
    tourneyInDay60Env: avg((r) => r.tourneyInDay60Env),
  };
}

const get = (m: BiosphereMode, s: number) => results.find((r) => r.mode === m && r.seed === s)!;
const contrasts = {
  evolve_vs_stasis_T15: pairedBootstrap(SEEDS.map((s) => get("evolve", s).tourneyInDay15Env - get("stasis", s).tourneyInDay15Env)),
  evolve_vs_stasis_T60: pairedBootstrap(SEEDS.map((s) => get("evolve", s).tourneyInDay60Env - get("stasis", s).tourneyInDay60Env)),
  evolve_T15_over50: pairedBootstrap(SEEDS.map((s) => get("evolve", s).tourneyInDay15Env - 0.5)),
  evolve_T60_over50: pairedBootstrap(SEEDS.map((s) => get("evolve", s).tourneyInDay60Env - 0.5)),
  evolve_excessNovel: pairedBootstrap(SEEDS.map((s) => get("evolve", s).excessPersistNovel)),
  evolve_Aex: pairedBootstrap(SEEDS.map((s) => get("evolve", s).activityExcessAex)),
  stasis_excessNovel_validity: pairedBootstrap(SEEDS.map((s) => get("stasis", s).excessPersistNovel)),
  stasis_Aex_validity: pairedBootstrap(SEEDS.map((s) => get("stasis", s).activityExcessAex)),
  evolve_vs_steady_excessNovel: pairedBootstrap(SEEDS.map((s) => get("evolve", s).excessPersistNovel - get("steady_forcing", s).excessPersistNovel)),
  evolve_vs_steady_Aex: pairedBootstrap(SEEDS.map((s) => get("evolve", s).activityExcessAex - get("steady_forcing", s).activityExcessAex)),
};

const outPath = new URL("./evidence/results.json", import.meta.url).pathname;
await Deno.mkdir(new URL("./evidence", import.meta.url).pathname, { recursive: true });
await Deno.writeTextFile(outPath, JSON.stringify({
  seeds: SEEDS,
  ticks: TICKS,
  totalMatterErrors: results.reduce((a, r) => a + r.matterErrors, 0),
  photonParityExact: SEEDS.every((s) => get("evolve", s).totalIncidentPhotons === get("steady_forcing", s).totalIncidentPhotons),
  byMode,
  contrasts,
  runs: results,
}, null, 2));

console.log("\n=== ROUND 20 SUMMARY ===");
console.log(JSON.stringify(byMode, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
