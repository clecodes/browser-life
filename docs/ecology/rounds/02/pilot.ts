// deno run --no-lock docs/ecology/rounds/02/pilot.ts
// Pilot viability, population band (target 80-160), and benthic diagnostic ladder on seeds 1..3 ONLY.
import { propel, DAY, FLOOR_Y, type PropelMode, type PropelGenome } from "../../../../apps/lab/src/propel/model.ts";

const modes: PropelMode[] = ["evolve", "free_thrust", "no_support", "constant_stroke", "neutral_loco"];
console.log("=== Pilot Viability & Population Density (Seed 1, 20 days = 19200 ticks) ===");
for (const mode of modes) {
  const g = propel(1, { mode });
  for (let t = 0; t < 20 * DAY; t++) {
    if (t === 18 * DAY) g.resetKinematics();
    g.step();
    if (t % 960 === 0) g.check();
  }
  g.check();
  const bs = g.bodies;
  const n = bs.length;
  const meanG = n
    ? ["filter", "jaw", "gut", "float", "fin", "duty"].map((k) =>
        (bs.reduce((s, b) => s + b.genome[k as keyof PropelGenome], 0) / n).toFixed(1),
      )
    : [];
  const contact = n ? (bs.reduce((s, b) => s + b.kContactTicks / Math.max(1, b.kTicks), 0) / n).toFixed(2) : "0";
  const bedGeo = n ? (bs.reduce((s, b) => s + b.kBedGeoTicks / Math.max(1, b.kTicks), 0) / n).toFixed(2) : "0";
  const gutHi = bs.filter((b) => b.genome.gut >= 7).length;
  console.log(
    `${mode.padEnd(15)} pop=${String(n).padStart(3)} births=${String(g.births).padStart(4)} maxGen=${String(g.maxGeneration).padStart(2)} contact=${contact} bedGeo=${bedGeo} gut>=7:${gutHi} mean[F,J,G,Fl,Fin,D]=[${meanG.join(",")}]`,
  );
}

console.log("\n=== Opus 3-Way Benthic Crawler Diagnostic (Seed 1, 12 days) ===");
const crawler: PropelGenome = { filter: 0, jaw: 1, gut: 11, float: 0, fin: 4, duty: 6, divMass: 12 };
const mono = propel(1, { mode: "evolve", noMutation: true, founders: [{ genome: crawler, count: 32, mass: 9, energy: 95 }] });
for (let t = 0; t < 12 * DAY; t++) mono.step();
mono.check();
console.log(`Planted crawler monoculture: pop=${mono.bodies.length} births=${mono.births} deaths=${mono.deaths}`);

// Check rare invasion into evolved seed 1
const ev = propel(1, { mode: "evolve" });
for (let t = 0; t < 25 * DAY; t++) ev.step();
const beforeN = ev.bodies.length;
const gutRich = ev.bodies.filter((b) => b.genome.gut >= 6).length;
const filterRich = ev.bodies.filter((b) => b.genome.filter >= 6).length;
const jawRich = ev.bodies.filter((b) => b.genome.jaw >= 6).length;
console.log(`Day-25 evolve breakdown (seed 1): total=${beforeN}, filter>=6:${filterRich}, jaw>=6:${jawRich}, gut>=6:${gutRich}`);
