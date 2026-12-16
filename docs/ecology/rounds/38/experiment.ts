import { DAY, PALEO_TICKS, paleo, type PaleoMode } from "../../../../apps/lab/src/paleo/model.ts";

const SEEDS = [3801, 3802, 3803, 3804, 3805, 3806];
const MODES: PaleoMode[] = ["evolve_extinction", "no_extinction", "stasis_extinction", "gradual_cooling"];

interface RunRec {
  mode: PaleoMode;
  seed: number;
  survived: boolean;
  extinctionDay: number;
  matterErrors: number;
  totalIncidentPhotons: number;
  finalPop: number;
  maxGeneration: number;
  bio115: number;
  bio135: number;
  bio300: number;
  biomassDropRatio: number; // bio135 / bio115
  lin115: number;
  lin135: number;
  lin300: number;
  brayCurtis300: number;
  disp115: number;
  disp250: number;
  disp300: number;
  dispRebound300: number;
  dispRebound250: number;
  shadowRebound300: number;
  novelGuildsPostImpact: number;
  occupiedGuilds300: number;
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as PaleoMode;
  const seed = Number(Deno.args[2]);
  const w = paleo(seed, { mode });
  let errors = 0;
  for (let tick = 1; tick <= PALEO_TICKS; tick++) {
    w.step();
    if (tick % (15 * DAY) === 0 || (tick >= 120 * DAY && tick <= 130 * DAY && tick % DAY === 0)) {
      try { w.check(); } catch { errors++; }
    }
  }
  try { w.check(); } catch { errors++; }
  const findDay = (d: number) => w.censuses.find((c) => c.day === d) ?? w.censuses[w.censuses.length - 1];
  const c115 = findDay(115);
  const c130 = findDay(130); // true impact nadir (Day 130, end of 10-day 90% impact dimming)
  const c135 = findDay(135);
  const c250 = findDay(255); // closest 15-day sample to 120d post-impact (130+120=250)
  const c300 = findDay(300);
  const rec: RunRec = {
    mode, seed,
    survived: w.bodyCount > 0,
    extinctionDay: w.extinctionDay,
    matterErrors: errors,
    totalIncidentPhotons: w.totalIncidentPhotons,
    finalPop: w.bodyCount,
    maxGeneration: w.core.maxGeneration,
    bio115: c115?.biomass ?? 0,
    bio135: c130?.biomass ?? c135?.biomass ?? 0,
    bio300: c300?.biomass ?? 0,
    biomassDropRatio: (c115?.biomass ?? 0) > 0 ? (c130?.biomass ?? c135?.biomass ?? 0) / c115!.biomass : 0,
    lin115: c115?.survivingLineages ?? 0,
    lin135: c135?.survivingLineages ?? 0,
    lin300: c300?.survivingLineages ?? 0,
    brayCurtis300: c300?.brayCurtisTurnover ?? 1,
    disp115: c115?.rarefiedDisparity ?? 0,
    disp250: c250?.rarefiedDisparity ?? 0,
    disp300: c300?.rarefiedDisparity ?? 0,
    dispRebound300: (c115?.rarefiedDisparity ?? 0) > 1e-9 ? (c300?.rarefiedDisparity ?? 0) / c115!.rarefiedDisparity : 0,
    dispRebound250: (c115?.rarefiedDisparity ?? 0) > 1e-9 ? (c250?.rarefiedDisparity ?? 0) / c115!.rarefiedDisparity : 0,
    shadowRebound300: (c115?.rarefiedShadowDisparity ?? 0) > 1e-9 ? (c300?.rarefiedShadowDisparity ?? 0) / c115!.rarefiedShadowDisparity : 0,
    novelGuildsPostImpact: c300?.novelGuildsPostImpact ?? 0,
    occupiedGuilds300: c300?.occupiedGuilds ?? 0,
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

const jobs: Array<{ mode: PaleoMode; seed: number }> = [];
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
    console.log(`  done ${rec.mode.padEnd(18)} seed=${rec.seed} pop=${rec.finalPop} gen=${rec.maxGeneration} drop=${(rec.biomassDropRatio*100).toFixed(0)}% BC=${rec.brayCurtis300.toFixed(2)} reb=${rec.dispRebound300.toFixed(2)} novG=${rec.novelGuildsPostImpact} err=${rec.matterErrors}`);
  }
}
await Promise.all(Array.from({ length: CONC }, () => workerLoop()));

const byMode = (m: PaleoMode) => rows.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed);
const meanOf = (arr: RunRec[], fn: (r: RunRec) => number) => arr.reduce((s, r) => s + fn(r), 0) / arr.length;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode(m);
  summary[m] = {
    survived: rs.filter((r) => r.survived).length,
    n: rs.length,
    matterErrors: rs.reduce((s, r) => s + r.matterErrors, 0),
    totalIncidentPhotons: rs[0].totalIncidentPhotons,
    finalPop: meanOf(rs, (r) => r.finalPop),
    maxGeneration: meanOf(rs, (r) => r.maxGeneration),
    biomassDropRatio: meanOf(rs, (r) => r.biomassDropRatio),
    lin115: meanOf(rs, (r) => r.lin115),
    lin135: meanOf(rs, (r) => r.lin135),
    lin300: meanOf(rs, (r) => r.lin300),
    brayCurtis300: meanOf(rs, (r) => r.brayCurtis300),
    dispRebound300: meanOf(rs, (r) => r.dispRebound300),
    shadowRebound300: meanOf(rs, (r) => r.shadowRebound300),
    novelGuildsPostImpact: meanOf(rs, (r) => r.novelGuildsPostImpact),
    occupiedGuilds300: meanOf(rs, (r) => r.occupiedGuilds300),
  };
}

const ev = byMode("evolve_extinction"), no = byMode("no_extinction"), st = byMode("stasis_extinction"), gr = byMode("gradual_cooling");
const contrasts = {
  P1_dispRebound_ev_vs_stasis: pairedBoot(ev.map((r) => r.dispRebound300), st.map((r) => r.dispRebound300), 3811),
  P1_novelGuilds_ev_vs_stasis: pairedBoot(ev.map((r) => r.novelGuildsPostImpact), st.map((r) => r.novelGuildsPostImpact), 3812),
  P2_BC_ev_vs_noExt: pairedBoot(ev.map((r) => r.brayCurtis300), no.map((r) => r.brayCurtis300), 3813),
  P3_dispRebound_live_vs_shadow: pairedBoot(ev.map((r) => r.dispRebound300), ev.map((r) => r.shadowRebound300), 3814),
  P4_BC_ev_vs_gradual: pairedBoot(ev.map((r) => r.brayCurtis300), gr.map((r) => r.brayCurtis300), 3815),
  P4_dispLag_ev250_vs_gr300: pairedBoot(ev.map((r) => r.dispRebound250), gr.map((r) => r.dispRebound300), 3816),
};

await Deno.mkdir("docs/ecology/rounds/38/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/38/evidence/results.json", JSON.stringify({ summary, contrasts, rows }, null, 2));
console.log("\n=== ROUND 38 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
