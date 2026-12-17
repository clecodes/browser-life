// Compare physical trajectories directly. Genomes are deliberately different.
import {
  buildWorld,
  defaultConfig,
  founderGenome,
  ledgerResidual,
  M3_FOUNDERS,
  stateHash,
  totalsOf,
} from "@bl/schema";
import { RefSim } from "@bl/sim-ref";
const rows = (await Deno.readTextFile(Deno.args[0])).trimEnd().split("\n")
  .slice(1).map((x) => x.split(","));
const steps = 100;
function run(cluster: number, seed: number, edits: number[][]) {
  const cfg = defaultConfig({
    tileW: 32,
    tileH: 32,
    seed,
    mutRate: 0,
    defaultMu: 60,
    defaultSigma: 20,
    lightMode: "uniform",
    lightBase: 40,
    lightAmp: 160,
  });
  const genome = founderGenome(M3_FOUNDERS.find((f) => f.cluster === cluster)!);
  for (const [slot, d] of edits) genome.weights[slot] += d;
  const state = buildWorld(cfg, {
    nutrient: 32,
    founders: [{ x: 16, y: 16, radius: 6, genome, biomass: 64, energy: 128 }],
  });
  const sim = new RefSim(state);
  const base = totalsOf(cfg, state.cells);
  const frames = [];
  for (let i = 0; i < steps; i++) {
    sim.step();
    const s = sim.state;
    if (
      totalsOf(cfg, s.cells).matter !== base.matter ||
      ledgerResidual(base, s) !== 0n
    ) throw Error("Unbalanced world");
    frames.push({
      cells: s.cells.slice(),
      flux: s.flux.join(","),
      heat: s.heatOut,
      light: s.lightIn,
    });
  }
  const totals = totalsOf(cfg, sim.state.cells);
  return { frames, mass: totals.B + totals.P, hash: stateHash(sim.state) };
}
type Trace = ReturnType<typeof run>;
function difference(a: Trace, b: Trace) {
  const idx = a.frames.findIndex((x, t) => {
    const y = b.frames[t];
    return x.light !== y.light || x.heat !== y.heat || x.flux !== y.flux ||
      x.cells.some((v, i) => v !== y.cells[i]);
  });
  return idx === -1 ? "none" : idx + 1;
}
console.log(
  "seed,cluster,arm,slot1,d1,slot2,d2,first_vs_parent,second_vs_parent,both_vs_parent,both_vs_second,mass_parent,mass_first,mass_second,mass_both,hash_parent,hash_first,hash_second,hash_both",
);
for (const seed of [73101, 73102]) {
  for (const cluster of new Set(rows.map((r) => Number(r[0])))) {
    const parent = run(cluster, seed, []);
    const cache = new Map<string, Trace>();
    function single(edit: number[]) {
      const key = edit.join(",");
      if (!cache.has(key)) {
        cache.set(key, run(cluster, seed, [edit]));
      }
      return cache.get(key)!;
    }
    for (const row of rows) {
      if (Number(row[0]) !== cluster) continue;
      const a = row.slice(2, 4).map(Number), b = row.slice(4, 6).map(Number);
      const first = single(a),
        second = single(b),
        both = run(cluster, seed, [a, b]);
      console.log(
        [
          seed,
          cluster,
          row[1],
          ...a,
          ...b,
          difference(first, parent),
          difference(second, parent),
          difference(both, parent),
          difference(both, second),
          ...[parent, first, second, both].map((r) => r.mass),
          ...[parent, first, second, both].map((r) => r.hash),
        ].join(","),
      );
    }
  }
}
