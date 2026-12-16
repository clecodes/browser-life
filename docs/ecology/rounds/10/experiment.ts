/**
 * Round 10 (`pelagic`) — Held-out 60-day Open-Endedness & Common-Garden Experiment
 *
 * Usage:
 *   deno run -A --no-lock docs/ecology/rounds/10/experiment.ts
 *
 * Pre-registered design:
 *   - 6 unseen seeds (701..706) × 3 modes (`evolve`, `steady_forcing`, `stasis`) = 18 runs × 60 days (57,600 ticks)
 *   - Bedau-Packard census every 240 ticks on BOTH live genomes AND realized-pedigree shadow genomes!
 *   - Day-60 vs Day-15 common-garden head-to-head competition (50/50 mix, mutation off, 4,800 ticks) for each evolve seed
 *   - Parallel worker execution (4 cores)
 */
import {
  DAY,
  pelagic,
  componentKey,
  clonePelagicGenome,
  type PelagicGenome,
  type PelagicMode,
} from "../../../../apps/lab/src/pelagic/model.ts";

const SEEDS = [701, 702, 703, 704, 705, 706];
const MODES: PelagicMode[] = ["evolve", "steady_forcing", "stasis"];
const TICKS = 60 * DAY; // 57,600 ticks
const CENSUS_EVERY = 240; // 4 censuses/day -> 240 censuses over 60 days
const WORKERS = 4;

interface RunResult {
  seed: number;
  mode: PelagicMode;
  survived: boolean;
  matterErrors: number;
  finalPop: number;
  meanPopLate: number;
  finalSites: number;
  sitesBorn: number;
  finalReef: number;
  finalLinks: number;
  predationBites: number;
  maxGeneration: number;
  meanTP: number;
  tpSpread: number;
  // Bedau-Packard metrics (live vs realized-pedigree shadow!)
  thetaShadow90: number;
  liveD_mid: number;
  liveD_late: number;
  shadowD_late: number;
  liveAnew_mid: number;
  liveAnew_late: number;
  shadowAnew_mid: number;
  shadowAnew_late: number;
  Aex_mid: number; // liveAnew - shadowAnew (Days 20-40)
  Aex_late: number; // liveAnew - shadowAnew (Days 40-60)
  persistentNovelLive: number; // >=5 bodies for >=2 consecutive censuses after Day 15
  persistentNovelShadow: number;
  // Common-garden Day-60 vs Day-15 assay (evolve mode only)
  cgDay60Share?: number;
  cgTotalPop?: number;
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 1;
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))));
  return Math.max(1, s[idx]);
}

function runSingle(seed: number, mode: PelagicMode): RunResult {
  const g = pelagic(seed, { mode });
  let matterErrors = 0;

  const liveCum = new Map<string, number>();
  const shadCum = new Map<string, number>();

  // Track snapshots per census so we can compute A_new using exact global shadow 90th-percentile theta
  const liveSnaps: Array<{ tick: number; counts: Map<string, number>; cumAfter: Map<string, number> }> = [];
  const shadSnaps: Array<{ tick: number; counts: Map<string, number>; cumAfter: Map<string, number> }> = [];

  // Track persistent novel components (>=5 bodies for >=2 consecutive censuses, never seen before Day 15)
  const liveSeenPre15 = new Set<string>();
  const shadSeenPre15 = new Set<string>();
  const liveStreak = new Map<string, number>();
  const shadStreak = new Map<string, number>();
  const livePersistent = new Set<string>();
  const shadPersistent = new Set<string>();

  let day15Sample: PelagicGenome[] = [];
  let latePopSum = 0;
  let latePopN = 0;

  for (let tick = 1; tick <= TICKS; tick++) {
    g.step();
    if (tick % 2400 === 0) {
      try {
        g.check();
      } catch {
        matterErrors++;
      }
    }
    if (tick === 15 * DAY && mode === "evolve" && g.bodies.length > 0) {
      for (let k = 0; k < 28; k++) {
        const idx = Math.floor((k * g.bodies.length) / 28);
        day15Sample.push(clonePelagicGenome(g.bodies[idx].genome));
      }
    }
    if (tick % CENSUS_EVERY === 0) {
      const lc = new Map<string, number>();
      const sc = new Map<string, number>();
      for (const b of g.bodies) {
        const lk = componentKey(b.genome);
        const sk = componentKey(b.shadow);
        lc.set(lk, (lc.get(lk) ?? 0) + 1);
        sc.set(sk, (sc.get(sk) ?? 0) + 1);
      }
      const lAfter = new Map<string, number>();
      for (const [k, cnt] of lc) {
        const nv = (liveCum.get(k) ?? 0) + cnt;
        liveCum.set(k, nv);
        lAfter.set(k, nv);
      }
      const sAfter = new Map<string, number>();
      for (const [k, cnt] of sc) {
        const nv = (shadCum.get(k) ?? 0) + cnt;
        shadCum.set(k, nv);
        sAfter.set(k, nv);
      }
      liveSnaps.push({ tick, counts: lc, cumAfter: lAfter });
      shadSnaps.push({ tick, counts: sc, cumAfter: sAfter });

      if (tick <= 15 * DAY) {
        for (const k of lc.keys()) liveSeenPre15.add(k);
        for (const k of sc.keys()) shadSeenPre15.add(k);
      } else {
        // Update persistence streaks for post-Day-15 novel components
        for (const [k, cnt] of lc) {
          if (liveSeenPre15.has(k)) continue;
          if (cnt >= 5) {
            const st = (liveStreak.get(k) ?? 0) + 1;
            liveStreak.set(k, st);
            if (st >= 2) livePersistent.add(k);
          } else {
            liveStreak.set(k, 0);
          }
        }
        for (const k of liveStreak.keys()) {
          if (!lc.has(k)) liveStreak.set(k, 0);
        }
        for (const [k, cnt] of sc) {
          if (shadSeenPre15.has(k)) continue;
          if (cnt >= 5) {
            const st = (shadStreak.get(k) ?? 0) + 1;
            shadStreak.set(k, st);
            if (st >= 2) shadPersistent.add(k);
          } else {
            shadStreak.set(k, 0);
          }
        }
        for (const k of shadStreak.keys()) {
          if (!sc.has(k)) shadStreak.set(k, 0);
        }
      }

      if (tick >= 40 * DAY) {
        latePopSum += g.bodies.length;
        latePopN++;
      }
    }
  }
  try {
    g.check();
  } catch {
    matterErrors++;
  }

  // Compute theta = 90th percentile of shadow component cumulative activities across Days 15-60
  const shadActs: number[] = [];
  for (const snap of shadSnaps) {
    if (snap.tick < 15 * DAY) continue;
    for (const v of snap.cumAfter.values()) shadActs.push(v);
  }
  const theta = percentile(shadActs, 0.9);
  const hi = 2 * theta;

  let lD_mid = 0, lD_late = 0, sD_late = 0;
  let lA_mid = 0, lA_late = 0, sA_mid = 0, sA_late = 0;
  let nMid = 0, nLate = 0;

  for (let i = 0; i < liveSnaps.length; i++) {
    const ls = liveSnaps[i];
    const ss = shadSnaps[i];
    const isMid = ls.tick >= 20 * DAY && ls.tick < 40 * DAY;
    const isLate = ls.tick >= 40 * DAY;
    if (!isMid && !isLate) continue;
    let la = 0;
    for (const v of ls.cumAfter.values()) {
      if (v >= theta && v <= hi) la += v;
    }
    let sa = 0;
    for (const v of ss.cumAfter.values()) {
      if (v >= theta && v <= hi) sa += v;
    }
    if (isMid) {
      lD_mid += ls.counts.size;
      lA_mid += la;
      sA_mid += sa;
      nMid++;
    } else {
      lD_late += ls.counts.size;
      sD_late += ss.counts.size;
      lA_late += la;
      sA_late += sa;
      nLate++;
    }
  }

  const liveAnew_mid = nMid ? lA_mid / nMid : 0;
  const liveAnew_late = nLate ? lA_late / nLate : 0;
  const shadowAnew_mid = nMid ? sA_mid / nMid : 0;
  const shadowAnew_late = nLate ? sA_late / nLate : 0;

  const tps = g.bodies.map((b) => b.tp).sort((a, b) => a - b);
  const meanTP = tps.length ? tps.reduce((a, b) => a + b, 0) / tps.length : 0;
  const tpSpread =
    tps.length >= 10
      ? tps[Math.floor(tps.length * 0.9)] - tps[Math.floor(tps.length * 0.1)]
      : 0;

  // Common-garden Day-60 vs Day-15 head-to-head competition (evolve mode only)
  let cgDay60Share: number | undefined;
  let cgTotalPop: number | undefined;
  if (mode === "evolve" && day15Sample.length === 28 && g.bodies.length >= 28) {
    const day60Sample: PelagicGenome[] = [];
    for (let k = 0; k < 28; k++) {
      const idx = Math.floor((k * g.bodies.length) / 28);
      day60Sample.push(clonePelagicGenome(g.bodies[idx].genome));
    }
    const mixed: Array<{ genome: PelagicGenome; cohortTag: number }> = [];
    for (let k = 0; k < 28; k++) {
      mixed.push({ genome: day15Sample[k], cohortTag: 1 });
      mixed.push({ genome: day60Sample[k], cohortTag: 2 });
    }
    const cg = pelagic(seed + 9000, { mode: "evolve", noMutation: true, initialFounders: mixed });
    for (let tk = 0; tk < 5 * DAY; tk++) cg.step();
    try {
      cg.check();
    } catch {
      matterErrors++;
    }
    const n60 = cg.bodies.filter((b) => b.cohortTag === 2).length;
    cgTotalPop = cg.bodies.length;
    cgDay60Share = cgTotalPop > 0 ? n60 / cgTotalPop : 0;
  }

  return {
    seed,
    mode,
    survived: g.bodies.length >= 10,
    matterErrors,
    finalPop: g.bodies.length,
    meanPopLate: latePopN ? latePopSum / latePopN : 0,
    finalSites: g.sites.length,
    sitesBorn: g.sitesBorn,
    finalReef: g.reefTotal(),
    finalLinks: g.links.length,
    predationBites: g.predationBites,
    maxGeneration: g.maxGeneration,
    meanTP,
    tpSpread,
    thetaShadow90: theta,
    liveD_mid: nMid ? lD_mid / nMid : 0,
    liveD_late: nLate ? lD_late / nLate : 0,
    shadowD_late: nLate ? sD_late / nLate : 0,
    liveAnew_mid,
    liveAnew_late,
    shadowAnew_mid,
    shadowAnew_late,
    Aex_mid: liveAnew_mid - shadowAnew_mid,
    Aex_late: liveAnew_late - shadowAnew_late,
    persistentNovelLive: livePersistent.size,
    persistentNovelShadow: shadPersistent.size,
    cgDay60Share,
    cgTotalPop,
  };
}

// Worker subprocess mode
if (Deno.args[0] === "--worker") {
  const seed = Number(Deno.args[1]);
  const mode = Deno.args[2] as PelagicMode;
  const res = runSingle(seed, mode);
  console.log("RESULT_JSON:" + JSON.stringify(res));
  Deno.exit(0);
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function pairedBootstrapCI(diffs: number[], reps = 2000): [number, number] {
  let st = 0x51a710;
  const next = () => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
    return st / 4294967296;
  };
  const n = diffs.length;
  const vals: number[] = [];
  for (let r = 0; r < reps; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += diffs[Math.floor(next() * n)];
    vals.push(s / n);
  }
  vals.sort((a, b) => a - b);
  return [vals[Math.floor(0.025 * reps)], vals[Math.floor(0.975 * reps)]];
}

async function runAll() {
  const jobs: Array<{ seed: number; mode: PelagicMode }> = [];
  for (const mode of MODES) {
    for (const seed of SEEDS) jobs.push({ seed, mode });
  }
  const results: RunResult[] = [];
  let cursor = 0;
  const selfUrl = new URL(import.meta.url).pathname;

  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const cmd = new Deno.Command(Deno.execPath(), {
        args: ["run", "-A", "--no-lock", selfUrl, "--worker", String(job.seed), job.mode],
        stdout: "piped",
        stderr: "piped",
      });
      const out = await cmd.output();
      const text = new TextDecoder().decode(out.stdout);
      const line = text.split("\n").find((l) => l.startsWith("RESULT_JSON:"));
      if (!line) {
        throw new Error(`Worker failed for ${job.seed}/${job.mode}: ${new TextDecoder().decode(out.stderr)}`);
      }
      const r = JSON.parse(line.slice("RESULT_JSON:".length)) as RunResult;
      results.push(r);
      console.log(
        `  done ${r.mode.padEnd(14)} seed=${r.seed} pop=${r.finalPop} Aex_late=${r.Aex_late.toFixed(1)} novel=${r.persistentNovelLive}/${r.persistentNovelShadow} sites=${r.finalSites} reef=${r.finalReef}${r.cgDay60Share !== undefined ? ` cg60=${(r.cgDay60Share * 100).toFixed(1)}%` : ""}`,
      );
    }
  }

  await Promise.all(Array.from({ length: WORKERS }, () => worker()));
  results.sort((a, b) => MODES.indexOf(a.mode) - MODES.indexOf(b.mode) || a.seed - b.seed);

  const byMode = (m: PelagicMode) => results.filter((r) => r.mode === m);
  const ev = byMode("evolve");
  const sf = byMode("steady_forcing");
  const st = byMode("stasis");

  const summary = {
    seeds: SEEDS,
    ticks: TICKS,
    totalMatterErrors: results.reduce((a, r) => a + r.matterErrors, 0),
    byMode: Object.fromEntries(
      MODES.map((m) => {
        const rs = byMode(m);
        return [
          m,
          {
            survived: rs.filter((r) => r.survived).length,
            n: rs.length,
            finalPop: mean(rs.map((r) => r.finalPop)),
            meanPopLate: mean(rs.map((r) => r.meanPopLate)),
            finalSites: mean(rs.map((r) => r.finalSites)),
            sitesBorn: mean(rs.map((r) => r.sitesBorn)),
            finalReef: mean(rs.map((r) => r.finalReef)),
            finalLinks: mean(rs.map((r) => r.finalLinks)),
            predationBites: mean(rs.map((r) => r.predationBites)),
            maxGeneration: mean(rs.map((r) => r.maxGeneration)),
            tpSpread: mean(rs.map((r) => r.tpSpread)),
            liveD_late: mean(rs.map((r) => r.liveD_late)),
            shadowD_late: mean(rs.map((r) => r.shadowD_late)),
            liveAnew_mid: mean(rs.map((r) => r.liveAnew_mid)),
            liveAnew_late: mean(rs.map((r) => r.liveAnew_late)),
            shadowAnew_late: mean(rs.map((r) => r.shadowAnew_late)),
            Aex_mid: mean(rs.map((r) => r.Aex_mid)),
            Aex_late: mean(rs.map((r) => r.Aex_late)),
            persistentNovelLive: mean(rs.map((r) => r.persistentNovelLive)),
            persistentNovelShadow: mean(rs.map((r) => r.persistentNovelShadow)),
          },
        ];
      }),
    ),
    contrasts: {
      evolve_Aex_late: {
        mean: mean(ev.map((r) => r.Aex_late)),
        ci95: pairedBootstrapCI(ev.map((r) => r.Aex_late)),
      },
      evolve_vs_stasis_Aex_late: {
        mean: mean(ev.map((r, i) => r.Aex_late - st[i].Aex_late)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.Aex_late - st[i].Aex_late)),
      },
      evolve_vs_steady_Aex_late: {
        mean: mean(ev.map((r, i) => r.Aex_late - sf[i].Aex_late)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.Aex_late - sf[i].Aex_late)),
      },
      evolve_vs_stasis_novel: {
        mean: mean(ev.map((r, i) => r.persistentNovelLive - st[i].persistentNovelLive)),
        ci95: pairedBootstrapCI(ev.map((r, i) => r.persistentNovelLive - st[i].persistentNovelLive)),
      },
      evolve_novel_minus_shadow: {
        mean: mean(ev.map((r) => r.persistentNovelLive - r.persistentNovelShadow)),
        ci95: pairedBootstrapCI(ev.map((r) => r.persistentNovelLive - r.persistentNovelShadow)),
      },
      cgDay60Share: {
        mean: mean(ev.map((r) => r.cgDay60Share ?? 0)),
        ci95: pairedBootstrapCI(ev.map((r) => r.cgDay60Share ?? 0)),
        winsAboveHalf: ev.filter((r) => (r.cgDay60Share ?? 0) > 0.5).length,
      },
    },
    runs: results,
  };

  const outPath = "docs/ecology/rounds/10/evidence/results.json";
  await Deno.mkdir("docs/ecology/rounds/10/evidence", { recursive: true });
  await Deno.writeTextFile(outPath, JSON.stringify(summary, null, 2));
  console.log("\n=== ROUND 10 SUMMARY ===");
  console.log(JSON.stringify(summary.byMode, null, 2));
  console.log(JSON.stringify(summary.contrasts, null, 2));
  console.log(`Saved to ${outPath}`);
}

await runAll();
