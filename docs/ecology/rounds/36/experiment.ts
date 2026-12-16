import { DAY, nicheweb, runDirectTournament, type NicheWebMode } from "../../../../apps/lab/src/nicheweb/model.ts";

const SEEDS = [3601, 3602, 3603, 3604, 3605, 3606, 3607, 3608];
const MODES: NicheWebMode[] = ["evolve", "stasis", "constant_env", "chem_flat"];
const TICKS = 30 * DAY;

interface SeedRecord {
  seed: number;
  arms: Record<NicheWebMode, {
    survived: boolean;
    matterErrors: number;
    finalPop: number;
    maxGeneration: number;
    totalIncidentPhotons: number;
    totalReactions: number;
    novelMotifsReal: number;
    novelMotifsShadow: number;
    novelMotifsExcess: number;
    activityReal: number;
    activityShadow: number;
    activityExcess: number;
    persistentRichness: number;
    rarefiedRichness: number;
    modularityQ: number;
    modularityNullQ: number;
    modularityExcess: number;
  }>;
  e1Neutral: number;
  e1EnvE: number;
  e1EnvS: number;
  e1SymmetryCheck: number;
}

if (Deno.args[0] === "--seed") {
  const seed = Number(Deno.args[1]);
  const worlds = {} as Record<NicheWebMode, ReturnType<typeof nicheweb>>;
  const arms = {} as SeedRecord["arms"];
  for (const mode of MODES) {
    const w = nicheweb(seed, { mode, totalTicks: TICKS });
    let errors = 0;
    for (let i = 1; i <= TICKS; i++) {
      w.step();
      if (i % 2400 === 0) { try { w.check(); } catch { errors++; } }
    }
    try { w.check(); } catch { errors++; }
    const web = w.evaluateE2Web();
    worlds[mode] = w;
    arms[mode] = {
      survived: w.bodies.length > 0,
      matterErrors: errors,
      finalPop: w.bodies.length,
      maxGeneration: w.maxGeneration,
      totalIncidentPhotons: w.totalIncidentPhotons,
      totalReactions: w.totalReactions,
      ...web,
    };
  }
  // E1-Direct: Same-seed Day-30 evolve vs Day-30 stasis across ALL 3 arenas (Neutral, Env-E, Env-S)!
  const snapE = worlds.evolve.takeEnvSnapshot();
  const snapS = worlds.stasis.takeEnvSnapshot();
  const tNeu = runDirectTournament(worlds.evolve.bodies, worlds.stasis.bodies, seed * 10 + 1, undefined, 5 * DAY);
  const tEnvE = runDirectTournament(worlds.evolve.bodies, worlds.stasis.bodies, seed * 10 + 2, snapE, 5 * DAY);
  const tEnvS = runDirectTournament(worlds.evolve.bodies, worlds.stasis.bodies, seed * 10 + 3, snapS, 5 * DAY);
  const tSym = runDirectTournament(worlds.evolve.bodies, worlds.evolve.bodies, seed * 10 + 4, undefined, 1 * DAY);

  const rec: SeedRecord = {
    seed, arms,
    e1Neutral: tNeu.shareA,
    e1EnvE: tEnvE.shareA,
    e1EnvS: tEnvS.shareA,
    e1SymmetryCheck: tSym.shareA,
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

const seedRows: SeedRecord[] = [];
await Promise.all(
  SEEDS.map(async (seed) => {
    const cmd = new Deno.Command("deno", {
      args: ["run", "-A", "--no-lock", import.meta.url, "--seed", String(seed)],
      stdout: "piped", stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
    const line = new TextDecoder().decode(out.stdout).split("\n").find((l) => l.startsWith("RESULT_JSON:"));
    if (!line) throw new Error("Missing RESULT_JSON");
    const rec = JSON.parse(line.slice("RESULT_JSON:".length)) as SeedRecord;
    seedRows.push(rec);
    console.log(`  done seed=${seed} E1[N=${(rec.e1Neutral*100).toFixed(1)}% E=${(rec.e1EnvE*100).toFixed(1)}% S=${(rec.e1EnvS*100).toFixed(1)}% sym=${rec.e1SymmetryCheck}] R[ev=${rec.arms.evolve.persistentRichness.toFixed(1)} st=${rec.arms.stasis.persistentRichness.toFixed(1)} cf=${rec.arms.chem_flat.persistentRichness.toFixed(1)}] rare=${rec.arms.evolve.rarefiedRichness.toFixed(1)} Q=${rec.arms.evolve.modularityQ.toFixed(2)}`);
  }),
);
seedRows.sort((a, b) => a.seed - b.seed);

const meanOf = (vals: number[]) => vals.reduce((a, b) => a + b, 0) / vals.length;
const summary: Record<string, unknown> = {};
for (const m of MODES) {
  summary[m] = {
    survived: seedRows.filter((r) => r.arms[m].survived).length,
    n: seedRows.length,
    matterErrors: seedRows.reduce((s, r) => s + r.arms[m].matterErrors, 0),
    finalPop: meanOf(seedRows.map((r) => r.arms[m].finalPop)),
    maxGeneration: meanOf(seedRows.map((r) => r.arms[m].maxGeneration)),
    totalIncidentPhotons: seedRows[0].arms[m].totalIncidentPhotons,
    persistentRichness: meanOf(seedRows.map((r) => r.arms[m].persistentRichness)),
    rarefiedRichness: meanOf(seedRows.map((r) => r.arms[m].rarefiedRichness)),
    modularityQ: meanOf(seedRows.map((r) => r.arms[m].modularityQ)),
    modularityNullQ: meanOf(seedRows.map((r) => r.arms[m].modularityNullQ)),
    modularityExcess: meanOf(seedRows.map((r) => r.arms[m].modularityExcess)),
    novelMotifsReal: meanOf(seedRows.map((r) => r.arms[m].novelMotifsReal)),
    novelMotifsShadow: meanOf(seedRows.map((r) => r.arms[m].novelMotifsShadow)),
    activityExcess: meanOf(seedRows.map((r) => r.arms[m].activityExcess)),
  };
}

const contrasts = {
  E1_Neutral_vs_half: pairedBoot(seedRows.map((r) => r.e1Neutral), seedRows.map(() => 0.5), 3611),
  E1_EnvE_vs_half: pairedBoot(seedRows.map((r) => r.e1EnvE), seedRows.map(() => 0.5), 3612),
  E1_EnvS_vs_half: pairedBoot(seedRows.map((r) => r.e1EnvS), seedRows.map(() => 0.5), 3613),
  E2_R_ev_vs_stasis: pairedBoot(seedRows.map((r) => r.arms.evolve.persistentRichness), seedRows.map((r) => r.arms.stasis.persistentRichness), 3614),
  E2_R_ev_vs_chemFlat: pairedBoot(seedRows.map((r) => r.arms.evolve.persistentRichness), seedRows.map((r) => r.arms.chem_flat.persistentRichness), 3615),
  E2_rare_ev_vs_stasis: pairedBoot(seedRows.map((r) => r.arms.evolve.rarefiedRichness), seedRows.map((r) => r.arms.stasis.rarefiedRichness), 3616),
  E2_rare_ev_vs_chemFlat: pairedBoot(seedRows.map((r) => r.arms.evolve.rarefiedRichness), seedRows.map((r) => r.arms.chem_flat.rarefiedRichness), 3617),
  E2_Q_ev_vs_null: pairedBoot(seedRows.map((r) => r.arms.evolve.modularityQ), seedRows.map((r) => r.arms.evolve.modularityNullQ), 3618),
  E2_Q_ev_vs_chemFlat: pairedBoot(seedRows.map((r) => r.arms.evolve.modularityQ), seedRows.map((r) => r.arms.chem_flat.modularityQ), 3619),
  E2_novExcess_ev_vs_0: pairedBoot(seedRows.map((r) => r.arms.evolve.novelMotifsExcess), seedRows.map(() => 0), 3620),
};

await Deno.mkdir("docs/ecology/rounds/36/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/36/evidence/results.json", JSON.stringify({ summary, contrasts, seedRows }, null, 2));
console.log("\n=== ROUND 36 SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log(JSON.stringify(contrasts, null, 2));
