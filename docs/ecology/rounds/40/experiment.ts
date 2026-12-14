/**
 * Round 40 (gaia) — 300-Day Unified Open-Ended Biosphere Benchmark
 * 6 held-out unseen seeds (4001..4006) × 3 arms = 18 × 288,000-tick runs + E1-Direct 6-cell tournaments.
 * Uses Deno worker pool across seeds for fast parallel execution.
 */
import { DAY } from "../../../../apps/lab/src/tidepool/water.ts";
import {
  gaia,
  runGaiaTournament,
  GAIA_TOTAL_TICKS,
  GAIA_FORK_TICK,
  type GaiaCohortSample,
  type GaiaArenaSnapshot,
} from "../../../../apps/lab/src/gaia/model.ts";

const SEEDS = [4001, 4002, 4003, 4004, 4005, 4006];

interface SeedResult {
  seed: number;
  forkHashMatch: boolean;
  photonParityExact: boolean;
  totalPhotonsStr: string;
  selfPlaySymmetry: number;
  evolve: ReturnType<ReturnType<typeof gaia>["metrics"]> & { matterErrors: number; survived: boolean };
  stasis: ReturnType<ReturnType<typeof gaia>["metrics"]> & { matterErrors: number; survived: boolean };
  single: ReturnType<ReturnType<typeof gaia>["metrics"]> & { matterErrors: number; survived: boolean };
  tournaments: {
    evVsSt_envEv: number;
    evVsSt_envSt: number;
    evVsSt_neutral: number;
    evVsAnc_envEv: number;
    evVsAnc_envSt: number;
    evVsAnc_neutral: number;
  };
}

function runOneSeed(seed: number): SeedResult {
  // 1. Run gaia_evolve Days 0..30, fork bit-for-bit to gaia_stasis, capture Day-30 ancestral cohort & Neutral arena
  const wEv = gaia(seed, { mode: "gaia_evolve", totalTicks: GAIA_TOTAL_TICKS });
  let errEv = 0, errSt = 0, errSg = 0;
  for (let s = 0; s < GAIA_FORK_TICK; s++) {
    wEv.step();
    if ((s + 1) % (10 * DAY) === 0) {
      try { wEv.check(); } catch { errEv++; }
    }
  }
  const forkState = wEv.exportForkState();
  const forkHashEv = wEv.physicalStateHash();
  const wSt = gaia(seed, { mode: "gaia_stasis", totalTicks: GAIA_TOTAL_TICKS, forkFrom: forkState });
  const forkHashSt = wSt.physicalStateHash();
  const forkHashMatch = forkHashEv === forkHashSt;
  const neutralArena: GaiaArenaSnapshot = wEv.exportArenaSnapshot(0);
  const ancestralCohort: GaiaCohortSample[] = wEv.sampleCohort(32, 4010);

  // 2. Continue gaia_evolve and gaia_stasis Days 30..300
  for (let s = GAIA_FORK_TICK; s < GAIA_TOTAL_TICKS; s++) {
    wEv.step();
    wSt.step();
    if ((s + 1) % (30 * DAY) === 0) {
      try { wEv.check(); } catch { errEv++; }
      try { wSt.check(); } catch { errSt++; }
    }
  }
  try { wEv.check(); } catch { errEv++; }
  try { wSt.check(); } catch { errSt++; }

  // 3. Run constant_single_basin Days 0..300
  const wSg = gaia(seed, { mode: "constant_single_basin", totalTicks: GAIA_TOTAL_TICKS });
  for (let s = 0; s < GAIA_TOTAL_TICKS; s++) {
    wSg.step();
    if ((s + 1) % (30 * DAY) === 0) {
      try { wSg.check(); } catch { errSg++; }
    }
  }
  try { wSg.check(); } catch { errSg++; }

  const photonParityExact =
    wEv.totalIncidentPhotons === wSt.totalIncidentPhotons &&
    wEv.totalIncidentPhotons === wSg.totalIncidentPhotons &&
    wEv.totalIncidentPhotons === wEv.expectedTotalPhotons;

  const evArena = wEv.exportArenaSnapshot(0);
  const stArena = wSt.exportArenaSnapshot(0);
  const evCohort = wEv.sampleCohort(32, 4020);
  const stCohort = wSt.sampleCohort(32, 4020);

  // Mandatory self-play symmetry check on seed's Neutral arena
  const symCheck = runGaiaTournament(seed * 100 + 99, neutralArena, evCohort, evCohort, 2 * DAY);

  // E1-Direct: 6 separate (opponent × arena) paired RNG slot-swapped 4,800-tick tournaments
  const tournaments = {
    evVsSt_envEv: runGaiaTournament(seed * 100 + 1, evArena, evCohort, stCohort, 5 * DAY).shareA,
    evVsSt_envSt: runGaiaTournament(seed * 100 + 2, stArena, evCohort, stCohort, 5 * DAY).shareA,
    evVsSt_neutral: runGaiaTournament(seed * 100 + 3, neutralArena, evCohort, stCohort, 5 * DAY).shareA,
    evVsAnc_envEv: runGaiaTournament(seed * 100 + 4, evArena, evCohort, ancestralCohort, 5 * DAY).shareA,
    evVsAnc_envSt: runGaiaTournament(seed * 100 + 5, stArena, evCohort, ancestralCohort, 5 * DAY).shareA,
    evVsAnc_neutral: runGaiaTournament(seed * 100 + 6, neutralArena, evCohort, ancestralCohort, 5 * DAY).shareA,
  };

  return {
    seed,
    forkHashMatch,
    photonParityExact,
    totalPhotonsStr: wEv.totalIncidentPhotons.toString(),
    selfPlaySymmetry: symCheck.shareA,
    evolve: { ...wEv.metrics(), matterErrors: errEv, survived: wEv.totalPop > 0 },
    stasis: { ...wSt.metrics(), matterErrors: errSt, survived: wSt.totalPop > 0 },
    single: { ...wSg.metrics(), matterErrors: errSg, survived: wSg.totalPop > 0 },
    tournaments,
  };
}

function bootstrapCI(diffs: number[], _bootSeed: number): { mean: number; ci95: [number, number]; wins: number } {
  const n = diffs.length;
  const mean = diffs.reduce((a, b) => a + b, 0) / n;
  const wins = diffs.filter((d) => d > 0).length;
  // Exact full enumeration of all n^n empirical bootstrap samples (6^6 = 46,656) — zero LCG stratification!
  const total = Math.pow(n, n);
  const samples = new Float64Array(total);
  for (let idx = 0; idx < total; idx++) {
    let x = idx, s = 0;
    for (let k = 0; k < n; k++) { s += diffs[x % n]; x = Math.floor(x / n); }
    samples[idx] = s / n;
  }
  samples.sort();
  return { mean, ci95: [samples[Math.floor(total * 0.025)], samples[Math.floor(total * 0.975)]], wins };
}

if (Deno.args[0] === "--worker") {
  const seed = Number(Deno.args[1]);
  const res = runOneSeed(seed);
  console.log("WORKER_JSON:" + JSON.stringify(res));
} else {
  const t0 = performance.now();
  const scriptUrl = new URL(import.meta.url).pathname;
  const results = await Promise.all(
    SEEDS.map(async (seed) => {
      const cmd = new Deno.Command(Deno.execPath(), {
        args: ["run", "-A", "--no-lock", scriptUrl, "--worker", String(seed)],
        stdout: "piped",
        stderr: "piped",
      });
      const out = await cmd.output();
      if (!out.success) {
        const errTxt = new TextDecoder().decode(out.stderr);
        throw new Error(`Worker seed ${seed} failed: ${errTxt}`);
      }
      const txt = new TextDecoder().decode(out.stdout);
      const line = txt.split("\n").find((l) => l.startsWith("WORKER_JSON:"));
      if (!line) throw new Error(`Missing WORKER_JSON for seed ${seed}`);
      const r = JSON.parse(line.slice("WORKER_JSON:".length)) as SeedResult;
      console.log(
        `  done seed=${seed} fork=${r.forkHashMatch} ph=${r.photonParityExact} sym=${r.selfPlaySymmetry.toFixed(3)} ` +
        `pop=${r.evolve.totalPop}/${r.stasis.totalPop}/${r.single.totalPop} ` +
        `evVsSt=[${(r.tournaments.evVsSt_envEv * 100).toFixed(1)},${(r.tournaments.evVsSt_envSt * 100).toFixed(1)},${(r.tournaments.evVsSt_neutral * 100).toFixed(1)}] ` +
        `evVsAnc=[${(r.tournaments.evVsAnc_envEv * 100).toFixed(1)},${(r.tournaments.evVsAnc_envSt * 100).toFixed(1)},${(r.tournaments.evVsAnc_neutral * 100).toFixed(1)}] ` +
        `err=${r.evolve.matterErrors + r.stasis.matterErrors + r.single.matterErrors}`
      );
      return r;
    }),
  );

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const summarize = (pick: (r: SeedResult) => SeedResult["evolve"]) => {
    const xs = results.map(pick);
    return {
      survived: xs.filter((x) => x.survived).length,
      n: xs.length,
      matterErrors: xs.reduce((a, x) => a + x.matterErrors, 0),
      finalPop: avg(xs.map((x) => x.totalPop)),
      maxGeneration: avg(xs.map((x) => x.maxGeneration)),
      meanMass: avg(xs.map((x) => x.meanMass)),
      meanToxinLoad: avg(xs.map((x) => x.meanToxinLoad)),
      meanDetoxLoad: avg(xs.map((x) => x.meanDetoxLoad)),
      meanRxRate: avg(xs.map((x) => x.meanRxRate)),
      totalMigrations: avg(xs.map((x) => x.totalMigrations)),
      novelRealAfterFork: avg(xs.map((x) => x.novelRealAfterFork)),
      novelShadowAfterFork: avg(xs.map((x) => x.novelShadowAfterFork)),
      rarefiedReal: avg(xs.map((x) => x.rarefiedReal)),
      rarefiedShadow: avg(xs.map((x) => x.rarefiedShadow)),
      modularityQ: avg(xs.map((x) => x.modularityQ)),
      modularityExcess: avg(xs.map((x) => x.modularityExcess)),
      sShiftExcess: avg(xs.map((x) => x.sShiftExcess)),
      sShiftCommonExcess: avg(xs.map((x) => x.sShiftCommonExcess)),
      lineageTurnover60d: avg(xs.map((x) => x.lineageTurnover60d)),
    };
  };

  const contrasts = {
    E1_evVsSt_envEv: bootstrapCI(results.map((r) => r.tournaments.evVsSt_envEv - 0.5), 4001),
    E1_evVsSt_envSt: bootstrapCI(results.map((r) => r.tournaments.evVsSt_envSt - 0.5), 4002),
    E1_evVsSt_neutral: bootstrapCI(results.map((r) => r.tournaments.evVsSt_neutral - 0.5), 4003),
    E1_evVsAnc_envEv: bootstrapCI(results.map((r) => r.tournaments.evVsAnc_envEv - 0.5), 4004),
    E1_evVsAnc_envSt: bootstrapCI(results.map((r) => r.tournaments.evVsAnc_envSt - 0.5), 4005),
    E1_evVsAnc_neutral: bootstrapCI(results.map((r) => r.tournaments.evVsAnc_neutral - 0.5), 4006),
    E2_novelReal_ev_vs_st: bootstrapCI(results.map((r) => r.evolve.novelRealAfterFork - r.stasis.novelRealAfterFork), 4007),
    E2_rarefied_ev_vs_shad: bootstrapCI(results.map((r) => r.evolve.rarefiedReal - r.evolve.rarefiedShadow), 4008),
    E2_modExcess_ev: bootstrapCI(results.map((r) => r.evolve.modularityExcess), 4009),
    E2_sShiftExcess_ev: bootstrapCI(results.map((r) => r.evolve.sShiftExcess), 4010),
    E2_sShiftCommon_ev: bootstrapCI(results.map((r) => r.evolve.sShiftCommonExcess), 4011),
    E2_sShiftExcess_ev_vs_st: bootstrapCI(results.map((r) => r.evolve.sShiftExcess - r.stasis.sShiftExcess), 4012),
    E3_turnover_ev_vs_single: bootstrapCI(results.map((r) => r.evolve.lineageTurnover60d - r.single.lineageTurnover60d), 4013),
    E3_maxGen_ev_vs_single: bootstrapCI(results.map((r) => r.evolve.maxGeneration - r.single.maxGeneration), 4014),
    E3_rarefied_ev_vs_single: bootstrapCI(results.map((r) => r.evolve.rarefiedReal - r.single.rarefiedReal), 4015),
  };

  const payload = {
    elapsedSec: (performance.now() - t0) / 1000,
    allForkHashesMatch: results.every((r) => r.forkHashMatch),
    allPhotonParityExact: results.every((r) => r.photonParityExact),
    totalPhotonsPerRun: results[0].totalPhotonsStr,
    allSelfPlaySymmetric: results.every((r) => r.selfPlaySymmetry === 0.5),
    summary: {
      gaia_evolve: summarize((r) => r.evolve),
      gaia_stasis: summarize((r) => r.stasis),
      constant_single_basin: summarize((r) => r.single),
    },
    contrasts,
    seeds: results,
  };
  await Deno.mkdir("docs/ecology/rounds/40/evidence", { recursive: true });
  await Deno.writeTextFile("docs/ecology/rounds/40/evidence/results.json", JSON.stringify(payload, null, 2));
  console.log("=== ROUND 40 GAIA SUMMARY ===");
  console.log(JSON.stringify({ allForkHashesMatch: payload.allForkHashesMatch, allPhotonParityExact: payload.allPhotonParityExact, allSelfPlaySymmetric: payload.allSelfPlaySymmetric, elapsedSec: payload.elapsedSec, summary: payload.summary, contrasts: payload.contrasts }, null, 2));
}
