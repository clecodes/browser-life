// deno run -A --no-lock docs/ecology/rounds/04/experiment.ts
// Round 4 (Morph) held-out confirmation experiment:
// 4 matched modes x 8 unseen seeds (101..108), 30 days (28,800 ticks)
// Measures form-function coupling, shape disparity, division of labour, and trophic coexistence.

import { DAY, morph, type MorphMode } from "../../../../apps/lab/src/morph/model.ts";

const SEEDS = Array.from({ length: 8 }, (_, i) => 101 + i);
const MODES: MorphMode[] = [
  "evolve",
  "shape_decoupled",
  "shape_shuffled",
  "shape_neutral",
];
const TICKS = 30 * DAY; // 28,800 ticks

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 5) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0,
    dx = 0,
    dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const den = Math.sqrt(dx * dy);
  return den > 1e-9 ? num / den : 0;
}

function euclid(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
}

function kMeans2Sil(points: number[][]): number {
  const n = points.length;
  if (n < 10) return 0;
  const dim = points[0].length;
  const mu = new Array<number>(dim).fill(0);
  for (const p of points) for (let d = 0; d < dim; d++) mu[d] += p[d] / n;
  let first = 0,
    maxD = -1;
  for (let i = 0; i < n; i++) {
    const d = euclid(points[i], mu);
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
  if (maxD < 1e-6) return 0;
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
  if (c0 < 4 || n - c0 < 4) return 0;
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
  return silSum / n;
}

interface RunResult {
  mode: MorphMode;
  seed: number;
  survived: boolean;
  pop: number;
  maxGen: number;
  births: number;
  predationBites: number;
  matterError: number;
  shapeSD: number;
  corrShapeY: number;
  corrShapeTP: number;
  corrTopoTP: number; // pure shape-grammar index vs TP (independent of photo tissue!)
  corrTopoY: number;
  meanDivLabour: number;
  meanBudN: number;
  sdBudN: number;
  meanAspect: number;
  sdAspect: number;
  meanAxialBias: number;
  sdAxialBias: number;
  meanSegs: number;
  morphSil: number;
  autoFrac: number;
  heteroFrac: number;
  coexist: boolean;
  tpSpread: number;
  elapsedMs: number;
}

function runOne(mode: MorphMode, seed: number): RunResult {
  const t0 = performance.now();
  const g = morph(seed, { mode });
  const initMatter = g.matter();
  let matterError = 0;

  for (let step = 1; step <= TICKS; step++) {
    g.step();
    if (step % 2400 === 0) {
      g.check();
      if (g.matter() !== initMatter) matterError++;
    }
  }
  g.check();
  if (g.matter() !== initMatter) matterError++;

  const bs = g.bodies;
  const pop = bs.length;
  const survived = pop >= 10;

  const shapeRatios = bs.map((b) => b.geom.shapeRatio);
  // Purely geometric canopy-vs-chain index (strictly from shape genes, independent of tissue mix!)
  const topoIdx = bs.map(
    (b) => (b.genome.budN * 0.45 + b.genome.aspect * 0.35 - b.genome.axialBias * 0.35),
  );
  const ys = bs.map((b) => b.y);
  const tps = bs.map((b) => b.tp);
  const divLabs = bs.map((b) => b.geom.divLabour);
  const budNs = bs.map((b) => b.genome.budN);
  const aspects = bs.map((b) => b.genome.aspect);
  const axBiases = bs.map((b) => b.genome.axialBias);
  const segs = bs.map((b) => b.geom.segCount);

  const shapePts = bs.map((b) => [
    b.geom.shapeRatio,
    b.geom.thrustLever / 20,
    b.geom.reach / 4,
    b.geom.bedContactArea / 8,
  ]);

  const sortedTP = [...tps].sort((a, b) => a - b);
  const tpSpread =
    sortedTP.length >= 10
      ? sortedTP[Math.floor(sortedTP.length * 0.9)] - sortedTP[Math.floor(sortedTP.length * 0.1)]
      : 0;

  const autoCount = bs.filter((b) => b.tp < 1.35).length;
  const heteroCount = bs.filter((b) => b.tp >= 1.65).length;
  const autoFrac = pop > 0 ? autoCount / pop : 0;
  const heteroFrac = pop > 0 ? heteroCount / pop : 0;

  return {
    mode,
    seed,
    survived,
    pop,
    maxGen: g.maxGeneration,
    births: g.births,
    predationBites: g.predationBites,
    matterError,
    shapeSD: survived ? sd(shapeRatios) : 0,
    corrShapeY: survived ? pearson(shapeRatios, ys) : 0,
    corrShapeTP: survived ? pearson(shapeRatios, tps) : 0,
    corrTopoTP: survived ? pearson(topoIdx, tps) : 0,
    corrTopoY: survived ? pearson(topoIdx, ys) : 0,
    meanDivLabour: survived ? mean(divLabs) : 0,
    meanBudN: survived ? mean(budNs) : 0,
    sdBudN: survived ? sd(budNs) : 0,
    meanAspect: survived ? mean(aspects) : 0,
    sdAspect: survived ? sd(aspects) : 0,
    meanAxialBias: survived ? mean(axBiases) : 0,
    sdAxialBias: survived ? sd(axBiases) : 0,
    meanSegs: survived ? mean(segs) : 0,
    morphSil: survived ? kMeans2Sil(shapePts) : 0,
    autoFrac,
    heteroFrac,
    coexist: survived && autoFrac >= 0.1 && heteroFrac >= 0.1,
    tpSpread,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

function pairedBootCI(a: number[], b: number[]): { diff: number; lo: number; hi: number } {
  const diffs = a.map((v, i) => v - b[i]);
  const n = diffs.length;
  if (n === 0) return { diff: 0, lo: 0, hi: 0 };
  const obs = mean(diffs);
  const samples: number[] = [];
  let s = 1234567;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let k = 0; k < 2000; k++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += diffs[Math.floor(rnd() * n)];
    samples.push(sum / n);
  }
  samples.sort((x, y) => x - y);
  return {
    diff: obs,
    lo: samples[Math.floor(0.025 * samples.length)],
    hi: samples[Math.floor(0.975 * samples.length)],
  };
}

if (Deno.args[0] === "--worker") {
  const mode = Deno.args[1] as MorphMode;
  const seed = Number(Deno.args[2]);
  const res = runOne(mode, seed);
  console.log(JSON.stringify(res));
  Deno.exit(0);
}

const tStart = performance.now();
const jobs: Array<{ mode: MorphMode; seed: number }> = [];
for (const seed of SEEDS) {
  for (const mode of MODES) jobs.push({ mode, seed });
}

const CONCURRENCY = 4;
const results: RunResult[] = [];
let nextIdx = 0;

async function workerLoop() {
  while (nextIdx < jobs.length) {
    const idx = nextIdx++;
    const job = jobs[idx];
    const cmd = new Deno.Command(Deno.execPath(), {
      args: ["run", "-A", "--no-lock", import.meta.url, "--worker", job.mode, String(job.seed)],
      stdout: "piped",
      stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) {
      const err = new TextDecoder().decode(out.stderr);
      throw new Error(`Worker failed for ${job.mode} seed ${job.seed}: ${err}`);
    }
    const line = new TextDecoder().decode(out.stdout).trim().split("\n").pop()!;
    const r = JSON.parse(line) as RunResult;
    results.push(r);
    console.error(
      `[${results.length}/${jobs.length}] ${r.mode.padEnd(16)} seed=${r.seed} pop=${String(r.pop).padStart(3)} shapeSD=${r.shapeSD.toFixed(2)} r(S,y)=${r.corrShapeY.toFixed(2)} r(S,TP)=${r.corrShapeTP.toFixed(2)} divLab=${r.meanDivLabour.toFixed(2)} sil=${r.morphSil.toFixed(2)} (${(r.elapsedMs / 1000).toFixed(1)}s)`,
    );
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => workerLoop()));

const byMode = Object.fromEntries(
  MODES.map((m) => [
    m,
    results.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed),
  ]),
) as Record<MorphMode, RunResult[]>;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode[m];
  const surv = rs.filter((r) => r.survived);
  summary[m] = {
    survived: `${surv.length}/${rs.length}`,
    coexist: `${rs.filter((r) => r.coexist).length}/${rs.length}`,
    meanPop: Number(mean(rs.map((r) => r.pop)).toFixed(1)),
    meanMaxGen: Number(mean(rs.map((r) => r.maxGen)).toFixed(1)),
    matterErrors: rs.reduce((a, r) => a + r.matterError, 0),
    meanShapeSD: Number(mean(surv.map((r) => r.shapeSD)).toFixed(3)),
    meanCorrShapeY: Number(mean(surv.map((r) => r.corrShapeY)).toFixed(3)),
    meanCorrShapeTP: Number(mean(surv.map((r) => r.corrShapeTP)).toFixed(3)),
    meanCorrTopoTP: Number(mean(surv.map((r) => r.corrTopoTP)).toFixed(3)),
    meanCorrTopoY: Number(mean(surv.map((r) => r.corrTopoY)).toFixed(3)),
    meanDivLabour: Number(mean(surv.map((r) => r.meanDivLabour)).toFixed(3)),
    meanMorphSil: Number(mean(surv.map((r) => r.morphSil)).toFixed(3)),
    meanBudN: Number(mean(surv.map((r) => r.meanBudN)).toFixed(2)),
    meanAspect: Number(mean(surv.map((r) => r.meanAspect)).toFixed(2)),
    meanAxialBias: Number(mean(surv.map((r) => r.meanAxialBias)).toFixed(2)),
    meanSegs: Number(mean(surv.map((r) => r.meanSegs)).toFixed(2)),
    meanTPSpread: Number(mean(surv.map((r) => r.tpSpread)).toFixed(3)),
  };
}

const comparisons: Record<string, unknown> = {};
for (const ctrl of ["shape_decoupled", "shape_shuffled", "shape_neutral"] as MorphMode[]) {
  const ev = byMode.evolve;
  const ct = byMode[ctrl];
  const pairedIdx = ev
    .map((r, i) => (r.survived && ct[i].survived ? i : -1))
    .filter((i) => i >= 0);
  comparisons[`evolve_vs_${ctrl}`] = {
    pairedSurviving: pairedIdx.length,
    deltaShapeSD: pairedBootCI(
      pairedIdx.map((i) => ev[i].shapeSD),
      pairedIdx.map((i) => ct[i].shapeSD),
    ),
    deltaCorrShapeY: pairedBootCI(
      pairedIdx.map((i) => ev[i].corrShapeY),
      pairedIdx.map((i) => ct[i].corrShapeY),
    ),
    deltaCorrShapeTP: pairedBootCI(
      pairedIdx.map((i) => ev[i].corrShapeTP),
      pairedIdx.map((i) => ct[i].corrShapeTP),
    ),
    deltaCorrTopoTP: pairedBootCI(
      pairedIdx.map((i) => ev[i].corrTopoTP),
      pairedIdx.map((i) => ct[i].corrTopoTP),
    ),
    deltaDivLabour: pairedBootCI(
      pairedIdx.map((i) => ev[i].meanDivLabour),
      pairedIdx.map((i) => ct[i].meanDivLabour),
    ),
    deltaMorphSil: pairedBootCI(
      pairedIdx.map((i) => ev[i].morphSil),
      pairedIdx.map((i) => ct[i].morphSil),
    ),
  };
}

const outPayload = {
  round: 4,
  slug: "morph",
  seeds: SEEDS,
  ticks: TICKS,
  wallSeconds: Number(((performance.now() - tStart) / 1000).toFixed(1)),
  summary,
  comparisons,
  runs: results,
};

await Deno.mkdir("docs/ecology/rounds/04/evidence", { recursive: true });
await Deno.writeTextFile(
  "docs/ecology/rounds/04/evidence/results.json",
  JSON.stringify(outPayload, null, 2),
);
console.log(JSON.stringify({ wallSeconds: outPayload.wallSeconds, summary, comparisons }, null, 2));
