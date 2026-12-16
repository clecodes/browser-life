// deno run -A --no-lock docs/ecology/rounds/01/experiment.ts
// Round 1 (Strata) held-out confirmation experiment:
// 6 matched conditions x 16 unseen seeds (101..116), 48,000 ticks (50 tank days) each
// + Reciprocal Common-Garden & Home-Resource Performance Assay on seeds 101..108.

import {
  DAY,
  H,
  strata,
  type Body,
  type Genome,
  type ResourceRegime,
  type StrataMode,
} from "../../../../apps/lab/src/strata/model.ts";

const SEEDS = Array.from({ length: 16 }, (_, i) => 101 + i);
const MODES: StrataMode[] = [
  "evolve",
  "neutral",
  "clonal",
  "shuffled",
  "linear",
  "unstratified",
];
const TICKS = 50 * DAY; // 48,000 ticks (50 tank days, >7 seasonal cycles)

type Vec4 = [number, number, number, number];

function genomeVec(g: Genome): Vec4 {
  return [g.filter, g.jaw, g.gut, g.float];
}

function euclid(a: Vec4, b: Vec4): number {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

function deterministicKMeans(points: Vec4[], k: number): { assign: number[]; centers: Vec4[]; inertia: number } {
  const n = points.length;
  if (n === 0 || k <= 1) {
    const mean: Vec4 = [0, 0, 0, 0];
    for (const p of points) for (let d = 0; d < 4; d++) mean[d] += p[d] / Math.max(1, n);
    let inertia = 0;
    for (const p of points) {
      const dist = euclid(p, mean);
      inertia += dist * dist;
    }
    return { assign: new Array(n).fill(0), centers: [mean], inertia };
  }

  // Deterministic farthest-first seeding starting from the point farthest from the global mean
  const globalMean: Vec4 = [0, 0, 0, 0];
  for (const p of points) for (let d = 0; d < 4; d++) globalMean[d] += p[d] / n;
  let first = 0;
  let bestD = -1;
  for (let i = 0; i < n; i++) {
    const d = euclid(points[i], globalMean);
    if (d > bestD) {
      bestD = d;
      first = i;
    }
  }
  const centers: Vec4[] = [[...points[first]] as Vec4];
  while (centers.length < k) {
    let pick = 0;
    let maxMin = -1;
    for (let i = 0; i < n; i++) {
      let minD = Infinity;
      for (const c of centers) {
        const d = euclid(points[i], c);
        if (d < minD) minD = d;
      }
      if (minD > maxMin) {
        maxMin = minD;
        pick = i;
      }
    }
    centers.push([...points[pick]] as Vec4);
  }

  const assign = new Array<number>(n).fill(0);
  for (let iter = 0; iter < 25; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const d = euclid(points[i], centers[c]);
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
        }
      }
      if (assign[i] !== bestC) {
        assign[i] = bestC;
        changed = true;
      }
    }
    const sums: Vec4[] = Array.from({ length: k }, () => [0, 0, 0, 0]);
    const counts = new Array<number>(k).fill(0);
    for (let i = 0; i < n; i++) {
      const c = assign[i];
      counts[c]++;
      for (let d = 0; d < 4; d++) sums[c][d] += points[i][d];
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        for (let d = 0; d < 4; d++) centers[c][d] = sums[c][d] / counts[c];
      }
    }
    if (!changed) break;
  }

  let inertia = 0;
  for (let i = 0; i < n; i++) {
    const d = euclid(points[i], centers[assign[i]]);
    inertia += d * d;
  }
  return { assign, centers, inertia };
}

function silhouette(points: Vec4[], assign: number[], k: number): number {
  const n = points.length;
  if (n < 4 || k < 2) return 0;
  const counts = new Array<number>(k).fill(0);
  for (const c of assign) counts[c]++;
  if (counts.filter((c) => c > 0).length < 2) return 0;

  let total = 0;
  for (let i = 0; i < n; i++) {
    const ci = assign[i];
    let aSum = 0;
    let aCnt = 0;
    const bSums = new Array<number>(k).fill(0);
    const bCnts = new Array<number>(k).fill(0);
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const d = euclid(points[i], points[j]);
      if (assign[j] === ci) {
        aSum += d;
        aCnt++;
      } else {
        bSums[assign[j]] += d;
        bCnts[assign[j]]++;
      }
    }
    const a = aCnt > 0 ? aSum / aCnt : 0;
    let b = Infinity;
    for (let c = 0; c < k; c++) {
      if (c === ci || bCnts[c] === 0) continue;
      const meanB = bSums[c] / bCnts[c];
      if (meanB < b) b = meanB;
    }
    const denom = Math.max(a, b);
    total += denom > 0 ? (b - a) / denom : 0;
  }
  return total / n;
}

function jsdBits(p: [number, number, number], q: [number, number, number]): number {
  const sp = p[0] + p[1] + p[2];
  const sq = q[0] + q[1] + q[2];
  if (sp <= 0 || sq <= 0) return 0;
  const pn = p.map((v) => v / sp);
  const qn = q.map((v) => v / sq);
  const m = pn.map((v, i) => 0.5 * (v + qn[i]));
  let klP = 0,
    klQ = 0;
  for (let i = 0; i < 3; i++) {
    if (pn[i] > 0 && m[i] > 0) klP += pn[i] * Math.log2(pn[i] / m[i]);
    if (qn[i] > 0 && m[i] > 0) klQ += qn[i] * Math.log2(qn[i] / m[i]);
  }
  return 0.5 * (klP + klQ);
}

function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid] : 0.5 * (s[mid - 1] + s[mid]);
}

function bootstrapCI(diffs: number[], reps = 2000): { mean: number; lo: number; hi: number } {
  const n = diffs.length;
  const mean = diffs.reduce((s, v) => s + v, 0) / n;
  const means: number[] = [];
  let state = 123456789;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let r = 0; r < reps; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += diffs[Math.floor(nextRand() * n)];
    means.push(s / n);
  }
  means.sort((a, b) => a - b);
  return {
    mean,
    lo: means[Math.floor(0.025 * reps)],
    hi: means[Math.floor(0.975 * reps)],
  };
}

interface RunSummary {
  seed: number;
  mode: StrataMode;
  living: number;
  births: number;
  deaths: number;
  medianGen: number;
  maxGen: number;
  conserved: boolean;
  sil2: number;
  bestK: number;
  bestSil: number;
  minClusterShare: number;
  depthGap: number;
  dietJsd: number;
  traitDispersion: number;
  meanGenome: Vec4;
  clusterSummaries: Array<{
    count: number;
    share: number;
    center: Vec4;
    medianY: number;
    diet: [number, number, number];
    dominantFood: "bloom" | "leaf" | "detritus";
    repGenome: Genome;
  }>;
}

function analyzePopulation(bodies: Body[], seed: number, mode: StrataMode, g: ReturnType<typeof strata>): RunSummary {
  const n = bodies.length;
  const pts = bodies.map((b) => genomeVec(b.genome));
  const meanG: Vec4 = [0, 0, 0, 0];
  for (const p of pts) for (let d = 0; d < 4; d++) meanG[d] += p[d] / Math.max(1, n);
  const dispersion =
    n > 0
      ? pts.reduce((s, p) => s + euclid(p, meanG), 0) / n
      : 0;

  let sil2 = 0;
  let bestK = 1;
  let bestSil = 0;
  let chosenAssign = new Array<number>(n).fill(0);
  let chosenK = 1;

  if (n >= 10 && dispersion > 0.01) {
    const km2 = deterministicKMeans(pts, 2);
    sil2 = silhouette(pts, km2.assign, 2);
    for (const k of [2, 3, 4]) {
      const km = deterministicKMeans(pts, k);
      const counts = new Array<number>(k).fill(0);
      for (const a of km.assign) counts[a]++;
      const validClusters = counts.filter((c) => c >= Math.max(4, n * 0.1)).length;
      if (validClusters < k) continue;
      const sc = silhouette(pts, km.assign, k);
      if (sc > bestSil) {
        bestSil = sc;
        bestK = k;
        chosenAssign = km.assign;
        chosenK = k;
      }
    }
    if (bestSil < 0.25) {
      bestK = 1;
      chosenK = 2;
      chosenAssign = km2.assign;
    }
  }

  // Always extract 2-cluster split for consistent depth/diet/share comparison,
  // while also recording gap/silhouette optimal bestK.
  const km2 = n >= 10 && dispersion > 0.01 ? deterministicKMeans(pts, 2) : null;
  const assignForPairs = km2 ? km2.assign : new Array<number>(n).fill(0);
  const kForSummary = bestK >= 2 ? chosenK : km2 ? 2 : 1;
  const assignForSummary = bestK >= 2 ? chosenAssign : assignForPairs;

  const clusterSummaries: RunSummary["clusterSummaries"] = [];
  for (let c = 0; c < kForSummary; c++) {
    const members = bodies.filter((_, idx) => assignForSummary[idx] === c);
    if (members.length === 0) continue;
    const center: Vec4 = [0, 0, 0, 0];
    for (const m of members) {
      const v = genomeVec(m.genome);
      for (let d = 0; d < 4; d++) center[d] += v[d] / members.length;
    }
    const diet: [number, number, number] = [
      members.reduce((s, m) => s + m.eatenBloom, 0),
      members.reduce((s, m) => s + m.eatenLeaf, 0),
      members.reduce((s, m) => s + m.eatenDetritus, 0),
    ];
    const domIdx = diet[0] >= diet[1] && diet[0] >= diet[2] ? 0 : diet[1] >= diet[2] ? 1 : 2;
    const dominantFood = (["bloom", "leaf", "detritus"] as const)[domIdx];
    // Pick actual living member closest to cluster centroid
    let rep = members[0];
    let bestD = Infinity;
    for (const m of members) {
      const d = euclid(genomeVec(m.genome), center);
      if (d < bestD) {
        bestD = d;
        rep = m;
      }
    }
    clusterSummaries.push({
      count: members.length,
      share: members.length / n,
      center,
      medianY: median(members.map((m) => m.y)),
      diet,
      dominantFood,
      repGenome: { ...rep.genome },
    });
  }
  clusterSummaries.sort((a, b) => b.count - a.count);

  let depthGap = 0;
  let dietJsd = 0;
  let minClusterShare = 0;
  if (km2) {
    const g0 = bodies.filter((_, i) => km2.assign[i] === 0);
    const g1 = bodies.filter((_, i) => km2.assign[i] === 1);
    if (g0.length > 0 && g1.length > 0) {
      minClusterShare = Math.min(g0.length, g1.length) / n;
      depthGap = Math.abs(
        median(g0.map((m) => m.y)) - median(g1.map((m) => m.y)),
      );
      dietJsd = jsdBits(
        [
          g0.reduce((s, m) => s + m.eatenBloom, 0),
          g0.reduce((s, m) => s + m.eatenLeaf, 0),
          g0.reduce((s, m) => s + m.eatenDetritus, 0),
        ],
        [
          g1.reduce((s, m) => s + m.eatenBloom, 0),
          g1.reduce((s, m) => s + m.eatenLeaf, 0),
          g1.reduce((s, m) => s + m.eatenDetritus, 0),
        ],
      );
    }
  }

  return {
    seed,
    mode,
    living: n,
    births: g.births,
    deaths: g.deaths,
    medianGen: median(bodies.map((b) => b.generation)),
    maxGen: g.maxGeneration,
    conserved: g.matter() === g.totalMatter,
    sil2,
    bestK,
    bestSil,
    minClusterShare,
    depthGap,
    dietJsd,
    traitDispersion: dispersion,
    meanGenome: meanG,
    clusterSummaries,
  };
}

function foodToRegime(food: "bloom" | "leaf" | "detritus"): ResourceRegime {
  return food === "bloom" ? "bloom_only" : food === "leaf" ? "leaf_only" : "detritus_only";
}

interface TransplantResult {
  seed: number;
  clusterAFood: "bloom" | "leaf" | "detritus";
  clusterBFood: "bloom" | "leaf" | "detritus";
  commonGardenDepthGap: number;
  commonGardenDietJsd: number;
  homeAdvA: number;
  homeAdvB: number;
  reciprocalMinAdv: number;
}

function runTransplantAssay(seed: number, summary: RunSummary): TransplantResult | null {
  // Find top two clusters with distinct dominant resources (or top two clusters)
  if (summary.clusterSummaries.length < 2) return null;
  const cA = summary.clusterSummaries[0];
  const cB =
    summary.clusterSummaries.find((c) => c.dominantFood !== cA.dominantFood) ??
    summary.clusterSummaries[1];

  // 1. Common-garden assay (fresh shared normal tank, identical starting mass/energy/gut/depth distribution, no mutation)
  const cg = strata(seed + 5000, {
    mode: "evolve",
    noMutation: true,
    founders: [
      { genome: cA.repGenome, count: 24, mass: 9, energy: 95 },
      { genome: cB.repGenome, count: 24, mass: 9, energy: 95 },
    ],
  });
  for (let t = 0; t < 5 * DAY; t++) cg.step();
  cg.check();
  const isA = (b: Body) =>
    b.genome.filter === cA.repGenome.filter &&
    b.genome.jaw === cA.repGenome.jaw &&
    b.genome.gut === cA.repGenome.gut &&
    b.genome.float === cA.repGenome.float;
  const aBodies = cg.bodies.filter(isA);
  const bBodies = cg.bodies.filter((b) => !isA(b));
  const commonGardenDepthGap =
    aBodies.length && bBodies.length
      ? Math.abs(median(aBodies.map((b) => b.y)) - median(bBodies.map((b) => b.y)))
      : 0;
  const commonGardenDietJsd =
    aBodies.length && bBodies.length
      ? jsdBits(
          [
            aBodies.reduce((s, m) => s + m.eatenBloom, 0),
            aBodies.reduce((s, m) => s + m.eatenLeaf, 0),
            aBodies.reduce((s, m) => s + m.eatenDetritus, 0),
          ],
          [
            bBodies.reduce((s, m) => s + m.eatenBloom, 0),
            bBodies.reduce((s, m) => s + m.eatenLeaf, 0),
            bBodies.reduce((s, m) => s + m.eatenDetritus, 0),
          ],
        )
      : 0;

  // 2. Reciprocal single-resource performance assays
  const evalBiomass = (genome: Genome, regime: ResourceRegime, sOffset: number) => {
    const tank = strata(seed + sOffset, {
      mode: "evolve",
      noMutation: true,
      resourceRegime: regime,
      founders: [{ genome, count: 24, mass: 9, energy: 95 }],
    });
    for (let t = 0; t < 6 * DAY; t++) tank.step();
    tank.check();
    return tank.bodies.reduce((s, b) => s + b.mass, 0);
  };

  const regA = foodToRegime(cA.dominantFood);
  const regB = foodToRegime(cB.dominantFood);
  const aInA = evalBiomass(cA.repGenome, regA, 6100);
  const bInA = evalBiomass(cB.repGenome, regA, 6100);
  const bInB = evalBiomass(cB.repGenome, regB, 6200);
  const aInB = evalBiomass(cA.repGenome, regB, 6200);

  const homeAdvA = (aInA - bInA) / Math.max(1, bInA);
  const homeAdvB = (bInB - aInB) / Math.max(1, aInB);

  return {
    seed,
    clusterAFood: cA.dominantFood,
    clusterBFood: cB.dominantFood,
    commonGardenDepthGap,
    commonGardenDietJsd,
    homeAdvA,
    homeAdvB,
    reciprocalMinAdv: Math.min(homeAdvA, homeAdvB),
  };
}

const t0 = performance.now();
const outDir = "docs/ecology/rounds/01/evidence";
await Deno.mkdir(outDir, { recursive: true });

const modeArgIdx = Deno.args.indexOf("--mode");
if (modeArgIdx !== -1) {
  const mode = Deno.args[modeArgIdx + 1] as StrataMode;
  const modeRuns: RunSummary[] = [];
  const modeTransplants: TransplantResult[] = [];
  for (const seed of SEEDS) {
    const g = strata(seed, { mode });
    for (let t = 0; t < TICKS; t++) {
      g.step();
      if (t % (5 * DAY) === 0) g.check();
    }
    g.check();
    const summary = analyzePopulation(g.bodies, seed, mode, g);
    modeRuns.push(summary);
    if (mode === "evolve" && seed <= 108) {
      const tr = runTransplantAssay(seed, summary);
      if (tr) modeTransplants.push(tr);
    }
  }
  await Deno.writeTextFile(
    `${outDir}/mode-${mode}.json`,
    JSON.stringify({ mode, runs: modeRuns, transplants: modeTransplants }),
  );
  Deno.exit(0);
}

console.log(`Running Round 1 (Strata) Confirmation in parallel: ${MODES.length} modes x ${SEEDS.length} unseen seeds (${TICKS} ticks each)...`);

const procs = MODES.map((m) =>
  new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", "--no-lock", "docs/ecology/rounds/01/experiment.ts", "--mode", m],
    stdout: "inherit",
    stderr: "inherit",
  }).output()
);
const statuses = await Promise.all(procs);
for (let i = 0; i < statuses.length; i++) {
  if (!statuses[i].success) {
    throw Error(`Worker failed for mode ${MODES[i]}`);
  }
}

const allRuns: RunSummary[] = [];
const transplants: TransplantResult[] = [];
for (const mode of MODES) {
  const raw = JSON.parse(await Deno.readTextFile(`${outDir}/mode-${mode}.json`));
  const modeRuns: RunSummary[] = raw.runs;
  allRuns.push(...modeRuns);
  if (raw.transplants?.length) transplants.push(...raw.transplants);
  const avg = (fn: (r: RunSummary) => number) =>
    modeRuns.reduce((s, r) => s + fn(r), 0) / modeRuns.length;
  console.log(
    `[${mode.padEnd(12)}] pop=${avg((r) => r.living).toFixed(1)} medGen=${avg((r) => r.medianGen).toFixed(1)} sil2=${avg((r) => r.sil2).toFixed(3)} bestK=${avg((r) => r.bestK).toFixed(2)} depthGap=${avg((r) => r.depthGap).toFixed(0)} dietJSD=${avg((r) => r.dietJsd).toFixed(3)} disp=${avg((r) => r.traitDispersion).toFixed(2)}`,
  );
}

// Paired comparisons: evolve minus each control
const byMode = Object.fromEntries(
  MODES.map((m) => [m, allRuns.filter((r) => r.mode === m)]),
) as Record<StrataMode, RunSummary[]>;

const comparisons: Record<string, unknown> = {};
console.log("\n=== Paired Comparisons (Evolve minus Control, 16 unseen seeds, 95% bootstrap CI) ===");
for (const ctrl of MODES) {
  if (ctrl === "evolve") continue;
  const silDiffs = SEEDS.map((_, i) => byMode.evolve[i].sil2 - byMode[ctrl][i].sil2);
  const depthDiffs = SEEDS.map((_, i) => byMode.evolve[i].depthGap - byMode[ctrl][i].depthGap);
  const jsdDiffs = SEEDS.map((_, i) => byMode.evolve[i].dietJsd - byMode[ctrl][i].dietJsd);
  const ciSil = bootstrapCI(silDiffs);
  const ciDepth = bootstrapCI(depthDiffs);
  const ciJsd = bootstrapCI(jsdDiffs);
  comparisons[ctrl] = { sil2: ciSil, depthGap: ciDepth, dietJsd: ciJsd };
  console.log(
    `evolve - ${ctrl.padEnd(12)} | sil2: ${ciSil.mean >= 0 ? "+" : ""}${ciSil.mean.toFixed(3)} [${ciSil.lo.toFixed(3)}, ${ciSil.hi.toFixed(3)}] | depthGap: ${ciDepth.mean >= 0 ? "+" : ""}${ciDepth.mean.toFixed(0)} [${ciDepth.lo.toFixed(0)}, ${ciDepth.hi.toFixed(0)}] | dietJSD: ${ciJsd.mean >= 0 ? "+" : ""}${ciJsd.mean.toFixed(3)} [${ciJsd.lo.toFixed(3)}, ${ciJsd.hi.toFixed(3)}]`,
  );
}

console.log("\n=== Reciprocal Common-Garden & Home-Resource Assay (Seeds 101..108) ===");
for (const tr of transplants) {
  console.log(
    `seed ${tr.seed} (${tr.clusterAFood} vs ${tr.clusterBFood}): CG_depthGap=${tr.commonGardenDepthGap.toFixed(0)}, CG_dietJSD=${tr.commonGardenDietJsd.toFixed(3)}, homeAdvA=${(tr.homeAdvA * 100).toFixed(1)}%, homeAdvB=${(tr.homeAdvB * 100).toFixed(1)}%`,
  );
}

await Deno.writeTextFile(
  `${outDir}/results.json`,
  JSON.stringify(
    {
      elapsedSec: (performance.now() - t0) / 1000,
      ticks: TICKS,
      seeds: SEEDS,
      runs: allRuns,
      comparisons,
      transplants,
    },
    null,
    2,
  ),
);
console.log(`\nDone in ${((performance.now() - t0) / 1000).toFixed(1)}s. Saved ${outDir}/results.json`);
