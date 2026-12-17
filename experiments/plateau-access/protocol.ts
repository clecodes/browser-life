import {
  buildWorld,
  defaultConfig,
  founderGenome,
  type Genome,
  M3_FOUNDERS,
} from "@bl/schema";
import { DEFAULT_EVAL } from "@bl/search";
import type { RecoveryObservation } from "../recovery-accessibility/observer.ts";
export const seeds = Array.from({ length: 16 }, (_, i) => 74101 + i);
export const routes = [
  [4, 93, -12, 101, 12],
  [4, 93, -12, 109, 12],
  [4, 109, -12, 101, 12],
  [10, 145, 12, 97, -12],
  [10, 93, -12, 101, 12],
  [10, 93, -12, 109, 12],
  [10, 109, -12, 101, 12],
  [10, 149, -12, 109, 12],
  [10, 145, 12, 89, 12],
];
export function genome([cluster, ...edits]: number[]) {
  const g = founderGenome(M3_FOUNDERS.find((f) => f.cluster === cluster)!);
  for (let i = 0; i < edits.length; i += 2) {
    const w = g.weights[edits[i]] + edits[i + 1];
    if (!Number.isInteger(w) || Math.abs(w) > 127) throw Error("clipped");
    g.weights[edits[i]] = w;
  }
  return g;
}
export const keys: number[][] = [];
function lane(key: number[]) {
  const found = keys.findIndex((k) => k.join() === key.join());
  return found >= 0 ? found : keys.push(key) - 1;
}
export const quartets = routes.map(([c, a, x, b, y]) => {
  const [both, single] = [genome([c, a, x, b, y]), genome([c, b, y])];
  both.weights[a] -= x;
  if (JSON.stringify(both) !== JSON.stringify(single)) {
    throw Error("undo failed");
  }
  return [lane([c]), lane([c, a, x]), lane([c, b, y]), lane([c, a, x, b, y])];
});
export const pairs = quartets.map((q) => q.slice(0, 2)).filter((q, i, a) =>
  a.findIndex((k) => k[1] === q[1]) === i
);
export function initial(seed: number, g: Genome, size = 64) {
  const cfg = defaultConfig({
    ...DEFAULT_EVAL.world,
    tileW: size,
    tileH: size,
    tilesX: 1,
    tilesY: 1,
    mutRate: 0,
    seed,
  });
  return buildWorld(cfg, {
    nutrient: 32,
    founders: [{
      x: size / 2,
      y: size / 2,
      radius: size === 64 ? 10 : 6,
      genome: g,
      biomass: 64,
      energy: 128,
    }],
  });
}
export function duration(o: RecoveryObservation) {
  if (!o.R_clean) return 2050;
  const m = o.target!.mass;
  return 50 *
    (2 + o.tracks.normal.history.findLastIndex((x) => 10 * x.mass < 9 * m));
}
export function comparable(obs: RecoveryObservation[]) {
  const ab = obs[3];
  const near = (a: number, b: number) => b > 0 && 10 * Math.abs(a - b) <= b;
  return obs.every((o) => {
    const m = o.target?.mass ?? 0, n = ab.target?.mass ?? 0;
    return !!o.target?.lesion && o.originalCellsInRemnant > 0 &&
      5 * o.removedMass >= m && 2 * o.removedMass <= m &&
      5 * o.immediateMass <= 4 * m &&
      near(n, m) && near(ab.removedMass, o.removedMass) &&
      near(ab.immediateMass, o.immediateMass) &&
      20 * Math.abs(ab.removedMass * m - o.removedMass * n) <= n * m;
  });
}
type Score = {
  times: number[];
  silent: boolean;
  matched: boolean;
  clean: number[];
  alive: number[];
  light: number[];
};
export function decide(rows: Score[]) {
  if (rows.length !== 16) throw Error("partial screen");
  const count = (k: "clean" | "alive" | "light") =>
    [0, 1, 2, 3].map((i) => rows.reduce((s, r) => s + r[k][i], 0));
  const clean = count("clean"), alive = count("alive"), light = count("light");
  const silent = rows.filter((r) => r.silent).length,
    matched = rows.filter((r) => r.matched).length;
  const gains = [0, 1, 2].map((i) =>
    rows.map((r) => r.matched ? r.times[i] - r.times[3] : 0).sort((a, b) =>
      a - b
    )
  );
  const median = gains.map((g) => (g[7] + g[8]) / 2);
  const pass = silent === 16 && matched >= 12 && clean[3] >= 12 &&
    [clean, alive, light].every((c) => c[3] === Math.max(...c)) &&
    Math.min(...median) >= 100;
  return { silent, matched, clean, alive, light, median, pass };
}
