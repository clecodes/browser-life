// deno run --no-lock docs/ecology/rounds/01/pilot.ts
// Pilot viability & corner tournament on development seeds 1..4 ONLY.
import {
  FOUNDER_GENOME,
  strata,
  DAY,
  type Genome,
} from "../../../../apps/lab/src/strata/model.ts";

const CORNERS: Record<string, Genome> = {
  generalist: { filter: 4, jaw: 4, gut: 4, float: 4, divMass: 12 },
  pelagic: { filter: 10, jaw: 0, gut: 0, float: 6, divMass: 12 },
  grazer: { filter: 0, jaw: 11, gut: 2, float: 3, divMass: 14 },
  detritivore: { filter: 1, jaw: 0, gut: 14, float: 1, divMass: 12 },
  omnivore: { filter: 0, jaw: 8, gut: 8, float: 0, divMass: 12 },
};

console.log("=== 1. Monoculture Viability & Turnover (Seed 1, 20 days = 19200 ticks, no mutation) ===");
for (const [name, genome] of Object.entries(CORNERS)) {
  const g = strata(1, {
    mode: "clonal",
    founders: [{ genome, count: 48, mass: 9, energy: 95 }],
  });
  let totalBloom = 0,
    totalLeaf = 0,
    totalDet = 0;
  for (let t = 0; t < 20 * DAY; t++) {
    g.step();
    if (t % 960 === 0) g.check();
  }
  g.check();
  for (const b of g.bodies) {
    totalBloom += b.eatenBloom;
    totalLeaf += b.eatenLeaf;
    totalDet += b.eatenDetritus;
  }
  const meanY = g.bodies.length
    ? Math.round(g.bodies.reduce((s, b) => s + b.y, 0) / g.bodies.length)
    : 0;
  const medGen = g.bodies.length
    ? [...g.bodies].map((b) => b.generation).sort((a, b) => a - b)[g.bodies.length >> 1]
    : 0;
  console.log(
    `${name.padEnd(12)} pop=${String(g.bodies.length).padStart(3)} births=${String(g.births).padStart(4)} deaths=${String(g.deaths).padStart(4)} medGen=${String(medGen).padStart(3)} meanY=${String(meanY).padStart(4)} meals(B/L/D)=${totalBloom}/${totalLeaf}/${totalDet}`,
  );
}

console.log("\n=== 2. Corner Tournament (Seeds 1..4, 15 days = 14400 ticks, no mutation) ===");
for (const seed of [1, 2, 3, 4]) {
  const founders = Object.values(CORNERS).map((genome) => ({
    genome,
    count: 14,
    mass: 9,
    energy: 95,
  }));
  const g = strata(seed, { mode: "evolve", noMutation: true, founders });
  for (let t = 0; t < 15 * DAY; t++) {
    g.step();
    if (t % 960 === 0) g.check();
  }
  const counts: Record<string, number> = {};
  for (const name of Object.keys(CORNERS)) counts[name] = 0;
  for (const b of g.bodies) {
    for (const [name, cg] of Object.entries(CORNERS)) {
      if (
        b.genome.filter === cg.filter &&
        b.genome.jaw === cg.jaw &&
        b.genome.gut === cg.gut &&
        b.genome.float === cg.float
      ) {
        counts[name]++;
      }
    }
  }
  console.log(
    `seed ${seed}: total=${g.bodies.length} births=${g.births} deaths=${g.deaths} ->`,
    JSON.stringify(counts),
  );
}
