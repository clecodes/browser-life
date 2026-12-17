// deno run -A --no-lock docs/ecology/rounds/03/experiment.ts
// Round 3 (Troph) held-out confirmation experiment:
// 5 matched modes x 12 unseen seeds (101..112), 32,000 ticks (33.3 tank days)
// + Trophic-position (TP) spread, metabolic guild coexistence & common-garden persistence.

import {
  DAY,
  troph,
  type Organism,
  type TrophGenome,
  type TrophMode,
} from "../../../../apps/lab/src/troph/model.ts";

const SEEDS = Array.from({ length: 12 }, (_, i) => 101 + i);
const MODES: TrophMode[] = [
  "evolve",
  "no_predation",
  "well_mixed_N",
  "neutral_metab",
  "dark",
];
const TICKS = 34 * DAY; // 32,640 ticks

function euclid(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
}

function kMeans2(points: number[][]): { assign: number[]; sil: number } {
  const n = points.length;
  if (n < 8) return { assign: new Array(n).fill(0), sil: 0 };
  const dim = points[0].length;
  const mean = new Array<number>(dim).fill(0);
  for (const p of points) for (let d = 0; d < dim; d++) mean[d] += p[d] / n;
  let first = 0,
    maxD = -1;
  for (let i = 0; i < n; i++) {
    const d = euclid(points[i], mean);
    if (d > maxD) {
      maxD = d;
      first = i;
    }
  }
  let second = 0;
  maxD = -1;
  for (let i = 0; i < n; i++) {
    const d = euclid(points[i], points[first]);
    if (d > maxD) {
      maxD = d;
      second = i;
    }
  }
  if (maxD < 1e-6) return { assign: new Array(n).fill(0), sil: 0 };
  const centers = [[...points[first]], [...points[second]]];
  const assign = new Array<number>(n).fill(0);
  for (let iter = 0; iter < 24; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      const c = euclid(points[i], centers[0]) <= euclid(points[i], centers[1]) ? 0 : 1;
      if (assign[i] !== c) {
        assign[i] = c;
        changed = true;
      }
    }
    const sums = [new Array<number>(dim).fill(0), new Array<number>(dim).fill(0)];
    const cnts = [0, 0];
    for (let i = 0; i < n; i++) {
      cnts[assign[i]]++;
      for (let d = 0; d < dim; d++) sums[assign[i]][d] += points[i][d];
    }
    for (let c = 0; c < 2; c++) {
      if (cnts[c] > 0) for (let d = 0; d < dim; d++) centers[c][d] = sums[c][d] / cnts[c];
    }
    if (!changed) break;
  }
  const c0 = assign.filter((a) => a === 0).length;
  if (c0 < 3 || n - c0 < 3) return { assign, sil: 0 };
  let silSum = 0;
  for (let i = 0; i < n; i++) {
    const ci = assign[i];
    let aS = 0,
      aC = 0,
      bS = 0,
      bC = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const d = euclid(points[i], points[j]);
      if (assign[j] === ci) {
        aS += d;
        aC++;
      } else {
        bS += d;
        bC++;
      }
    }
    const a = aC ? aS / aC : 0;
    const b = bC ? bS / bC : 0;
    const denom = Math.max(a, b);
    silSum += denom > 0 ? (b - a) / denom : 0;
  }
  return { assign, sil: silSum / n };
}

function median(vals: number[]): number {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : 0.5 * (s[mid - 1] + s[mid]);
}

function percentile(vals: number[], q: number): number {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

function bootstrapCI(diffs: number[], reps = 2000) {
  const n = diffs.length;
  const mean = diffs.reduce((s, v) => s + v, 0) / n;
  const means: number[] = [];
  let st = 246813579;
  const rnd = () => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
    return st / 4294967296;
  };
  for (let r = 0; r < reps; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += diffs[Math.floor(rnd() * n)];
    means.push(s / n);
  }
  means.sort((a, b) => a - b);
  return { mean, lo: means[Math.floor(0.025 * reps)], hi: means[Math.floor(0.975 * reps)] };
}

interface RunSummary {
  seed: number;
  mode: TrophMode;
  living: number;
  medianGen: number;
  predationBites: number;
  conserved: boolean;
  traitSil: number;
  tpGap: number;
  tpSpread: number; // p90 - p10 of TP
  depthGap: number;
  autoShare: number;
  heteroShare: number;
  detShare: number;
  coexistAutoHetero: boolean;
  meanFin: number;
  meanVac: number;
  repGenomes: [TrophGenome, TrophGenome] | null;
}

function summarize(g: ReturnType<typeof troph>, seed: number, mode: TrophMode): RunSummary {
  const bs = g.bodies;
  const n = bs.length;
  const pts = bs.map((b) => [b.genome.photo, b.genome.jaw, b.genome.gut, b.genome.fin, b.genome.vac]);
  const km = kMeans2(pts);

  let tpGap = 0,
    depthGap = 0;
  let repGenomes: [TrophGenome, TrophGenome] | null = null;
  if (n >= 10 && km.sil > 0) {
    const g0 = bs.filter((_, i) => km.assign[i] === 0);
    const g1 = bs.filter((_, i) => km.assign[i] === 1);
    if (g0.length >= 3 && g1.length >= 3) {
      tpGap = Math.abs(median(g0.map((b) => b.tp)) - median(g1.map((b) => b.tp)));
      depthGap = Math.abs(median(g0.map((b) => b.y)) - median(g1.map((b) => b.y)));
      const pickRep = (grp: Organism[]) => {
        const m = [0, 0, 0, 0, 0];
        for (const b of grp) {
          m[0] += b.genome.photo / grp.length;
          m[1] += b.genome.jaw / grp.length;
          m[2] += b.genome.gut / grp.length;
          m[3] += b.genome.fin / grp.length;
          m[4] += b.genome.vac / grp.length;
        }
        let best = grp[0],
          bestD = Infinity;
        for (const b of grp) {
          const d = euclid([b.genome.photo, b.genome.jaw, b.genome.gut, b.genome.fin, b.genome.vac], m);
          if (d < bestD) {
            bestD = d;
            best = b;
          }
        }
        return { ...best.genome };
      };
      repGenomes = [pickRep(g0), pickRep(g1)];
    }
  }

  const autoN = bs.filter((b) => b.genome.photo >= 5 && b.genome.jaw <= 2).length;
  const heteroN = bs.filter((b) => b.genome.jaw >= 4 && b.genome.photo <= 2).length;
  const detN = bs.filter((b) => b.genome.gut >= 6).length;
  const tps = bs.map((b) => b.tp);

  return {
    seed,
    mode,
    living: n,
    medianGen: median(bs.map((b) => b.generation)),
    predationBites: g.predationBites,
    conserved: g.matter() === g.totalMatter,
    traitSil: km.sil,
    tpGap,
    tpSpread: n >= 10 ? percentile(tps, 0.9) - percentile(tps, 0.1) : 0,
    depthGap,
    autoShare: n ? autoN / n : 0,
    heteroShare: n ? heteroN / n : 0,
    detShare: n ? detN / n : 0,
    coexistAutoHetero: autoN >= 5 && heteroN >= 5,
    meanFin: n ? bs.reduce((s, b) => s + b.genome.fin, 0) / n : 0,
    meanVac: n ? bs.reduce((s, b) => s + b.genome.vac, 0) / n : 0,
    repGenomes,
  };
}

interface CGResult {
  seed: number;
  cgTpGap: number;
  cgDepthGap: number;
  g0Alive: number;
  g1Alive: number;
}

function commonGarden(seed: number, reps: [TrophGenome, TrophGenome]): CGResult {
  const cg = troph(seed + 9000, {
    mode: "evolve",
    noMutation: true,
    founders: [
      { genome: reps[0], count: 24, mass: 9, energy: 95 },
      { genome: reps[1], count: 24, mass: 9, energy: 95 },
    ],
  });
  for (let t = 0; t < 6 * DAY; t++) cg.step();
  cg.check();
  const is0 = (b: Organism) =>
    b.genome.photo === reps[0].photo &&
    b.genome.jaw === reps[0].jaw &&
    b.genome.gut === reps[0].gut &&
    b.genome.vac === reps[0].vac;
  const g0 = cg.bodies.filter(is0);
  const g1 = cg.bodies.filter((b) => !is0(b));
  return {
    seed,
    cgTpGap: g0.length && g1.length ? Math.abs(median(g0.map((b) => b.tp)) - median(g1.map((b) => b.tp))) : 0,
    cgDepthGap: g0.length && g1.length ? Math.abs(median(g0.map((b) => b.y)) - median(g1.map((b) => b.y))) : 0,
    g0Alive: g0.length,
    g1Alive: g1.length,
  };
}

const t0 = performance.now();
const outDir = "docs/ecology/rounds/03/evidence";
await Deno.mkdir(outDir, { recursive: true });

const modeIdx = Deno.args.indexOf("--mode");
if (modeIdx !== -1) {
  const mode = Deno.args[modeIdx + 1] as TrophMode;
  const runs: RunSummary[] = [];
  const cgs: CGResult[] = [];
  for (const seed of SEEDS) {
    const g = troph(seed, { mode });
    for (let t = 0; t < TICKS; t++) {
      g.step();
      if (t % (6 * DAY) === 0) g.check();
    }
    g.check();
    const sum = summarize(g, seed, mode);
    runs.push(sum);
    if (mode === "evolve" && seed <= 106 && sum.repGenomes) {
      cgs.push(commonGarden(seed, sum.repGenomes));
    }
  }
  await Deno.writeTextFile(`${outDir}/mode-${mode}.json`, JSON.stringify({ mode, runs, cgs }));
  Deno.exit(0);
}

console.log(`Running Round 3 (Troph) Confirmation in parallel: ${MODES.length} modes x ${SEEDS.length} unseen seeds (${TICKS} ticks)...`);
const procs = MODES.map((m) =>
  new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", "--no-lock", "docs/ecology/rounds/03/experiment.ts", "--mode", m],
    stdout: "inherit",
    stderr: "inherit",
  }).output(),
);
const statuses = await Promise.all(procs);
for (let i = 0; i < statuses.length; i++) {
  if (!statuses[i].success) throw Error(`Worker failed: ${MODES[i]}`);
}

const allRuns: RunSummary[] = [];
const allCG: CGResult[] = [];
for (const mode of MODES) {
  const raw = JSON.parse(await Deno.readTextFile(`${outDir}/mode-${mode}.json`));
  const rs: RunSummary[] = raw.runs;
  allRuns.push(...rs);
  if (raw.cgs?.length) allCG.push(...raw.cgs);
  const avg = (fn: (r: RunSummary) => number) => rs.reduce((s, r) => s + fn(r), 0) / rs.length;
  const surv = rs.filter((r) => r.living > 0).length;
  const coex = rs.filter((r) => r.coexistAutoHetero).length;
  console.log(
    `[${mode.padEnd(13)}] surv=${String(surv).padStart(2)}/12 pop=${avg((r) => r.living).toFixed(1)} gen=${avg((r) => r.medianGen).toFixed(1)} tSil=${avg((r) => r.traitSil).toFixed(3)} tpGap=${avg((r) => r.tpGap).toFixed(2)} tpSprd=${avg((r) => r.tpSpread).toFixed(2)} dGap=${avg((r) => r.depthGap).toFixed(0)} coex=${coex}/12 auto=${(100 * avg((r) => r.autoShare)).toFixed(0)}% het=${(100 * avg((r) => r.heteroShare)).toFixed(0)}% det=${(100 * avg((r) => r.detShare)).toFixed(0)}%`,
  );
}

const byMode = Object.fromEntries(
  MODES.map((m) => [m, allRuns.filter((r) => r.mode === m)]),
) as Record<TrophMode, RunSummary[]>;

const comparisons: Record<string, unknown> = {};
console.log("\n=== Paired Comparisons (Evolve minus Control, 12 unseen seeds, 95% CI) ===");
for (const ctrl of MODES) {
  if (ctrl === "evolve") continue;
  const silD = bootstrapCI(SEEDS.map((_, i) => byMode.evolve[i].traitSil - byMode[ctrl][i].traitSil));
  const tpD = bootstrapCI(SEEDS.map((_, i) => byMode.evolve[i].tpGap - byMode[ctrl][i].tpGap));
  const sprD = bootstrapCI(SEEDS.map((_, i) => byMode.evolve[i].tpSpread - byMode[ctrl][i].tpSpread));
  const depD = bootstrapCI(SEEDS.map((_, i) => byMode.evolve[i].depthGap - byMode[ctrl][i].depthGap));
  comparisons[ctrl] = { traitSil: silD, tpGap: tpD, tpSpread: sprD, depthGap: depD };
  console.log(
    `evolve - ${ctrl.padEnd(13)} | tSil: ${silD.mean >= 0 ? "+" : ""}${silD.mean.toFixed(3)} [${silD.lo.toFixed(3)},${silD.hi.toFixed(3)}] | tpGap: ${tpD.mean >= 0 ? "+" : ""}${tpD.mean.toFixed(2)} [${tpD.lo.toFixed(2)},${tpD.hi.toFixed(2)}] | tpSprd: ${sprD.mean >= 0 ? "+" : ""}${sprD.mean.toFixed(2)} [${sprD.lo.toFixed(2)},${sprD.hi.toFixed(2)}] | dGap: ${depD.mean >= 0 ? "+" : ""}${depD.mean.toFixed(0)} [${depD.lo.toFixed(0)},${depD.hi.toFixed(0)}]`,
  );
}

console.log("\n=== Common-Garden Persistence (Seeds 101..106) ===");
for (const c of allCG) {
  console.log(`seed ${c.seed}: g0=${c.g0Alive} g1=${c.g1Alive} CG_tpGap=${c.cgTpGap.toFixed(2)} CG_depthGap=${c.cgDepthGap.toFixed(0)}`);
}

await Deno.writeTextFile(
  `${outDir}/results.json`,
  JSON.stringify({ elapsedSec: (performance.now() - t0) / 1000, ticks: TICKS, seeds: SEEDS, runs: allRuns, comparisons, commonGarden: allCG }, null, 2),
);
console.log(`\nDone in ${((performance.now() - t0) / 1000).toFixed(1)}s. Saved ${outDir}/results.json`);
