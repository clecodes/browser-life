// deno run -A --no-lock docs/ecology/rounds/02/experiment.ts
// Round 2 (Propel) held-out confirmation experiment:
// 5 matched modes x 12 unseen seeds (101..112), 36,000 ticks (37.5 tank days)
// + trajectory-only kinematic clustering & common-garden kinematic persistence assay.

import {
  DAY,
  propel,
  type PropelGenome,
  type PropelMode,
  type Swimmer,
} from "../../../../apps/lab/src/propel/model.ts";

const SEEDS = Array.from({ length: 12 }, (_, i) => 101 + i);
const MODES: PropelMode[] = [
  "evolve",
  "free_thrust",
  "no_support",
  "constant_stroke",
  "neutral_loco",
];
const TICKS = 37 * DAY; // 35,520 ticks
const KIN_WINDOW = 1024;

function euclid(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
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
  const c1 = n - c0;
  if (c0 < 3 || c1 < 3) return { assign, sil: 0 };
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
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : 0.5 * (s[mid - 1] + s[mid]);
}

function bootstrapCI(diffs: number[], reps = 2000) {
  const n = diffs.length;
  const mean = diffs.reduce((s, v) => s + v, 0) / n;
  const means: number[] = [];
  let st = 987654321;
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

/** Trajectory-only 6D kinematic feature vector (never reads genome!) */
function kinVec(b: Swimmer): number[] {
  const kt = Math.max(1, b.kTicks);
  const meanSpd = b.kSpeedSum / kt;
  const variance = Math.max(0, b.kSpeedSqSum / kt - meanSpd * meanSpd);
  const stdSpd = Math.sqrt(variance);
  const burst = meanSpd + stdSpd > 1e-6 ? (stdSpd - meanSpd) / (stdSpd + meanSpd) : 0;
  const contact = b.kContactTicks / kt;
  const bedGeo = b.kBedGeoTicks / kt;
  const hover = b.kHoverTicks / kt;
  const turnRate = b.kTurnSum / Math.max(1, b.kDistWater);
  const cot = b.kDistWater > 10 ? b.kLocoEnergy / (b.mass * b.kDistWater) : 0;
  return [meanSpd, burst, bedGeo, hover, turnRate * 100, cot * 10000, contact];
}

function zScore(vecs: number[][]): number[][] {
  if (vecs.length < 2) return vecs;
  const dim = vecs[0].length;
  const means = new Array<number>(dim).fill(0);
  const stds = new Array<number>(dim).fill(0);
  for (const v of vecs) for (let d = 0; d < dim; d++) means[d] += v[d] / vecs.length;
  for (const v of vecs) for (let d = 0; d < dim; d++) stds[d] += (v[d] - means[d]) ** 2 / vecs.length;
  for (let d = 0; d < dim; d++) stds[d] = Math.sqrt(stds[d]) || 1;
  return vecs.map((v) => v.map((x, d) => (x - means[d]) / stds[d]));
}

interface RunSummary {
  seed: number;
  mode: PropelMode;
  living: number;
  births: number;
  medianGen: number;
  conserved: boolean;
  traitSil: number;
  kinSil: number;
  depthGap: number;
  dietJsd: number;
  speedGap: number;
  burstGap: number;
  bedGeoFrac: number;
  contactFrac: number;
  meanDuty: number;
  meanFin: number;
  meanFloat: number;
  gutSpecShare: number;
  repGenomes: [PropelGenome, PropelGenome] | null;
}

function summarize(g: ReturnType<typeof propel>, seed: number, mode: PropelMode): RunSummary {
  const bs = g.bodies.filter((b) => b.kTicks >= 64);
  const n = g.bodies.length;
  const traitPts = bs.map((b) => [b.genome.filter, b.genome.jaw, b.genome.gut, b.genome.float, b.genome.fin]);
  const kmT = kMeans2(traitPts);

  // Trajectory-only kinematics (first 6 standardized features: speed, burst, bedGeo, hover, turnRate, cot)
  const rawKin = bs.map((b) => kinVec(b));
  const kin6 = rawKin.map((v) => v.slice(0, 6));
  const kmK = kMeans2(zScore(kin6));

  let depthGap = 0,
    dietJsd = 0,
    speedGap = 0,
    burstGap = 0;
  let repGenomes: [PropelGenome, PropelGenome] | null = null;

  if (bs.length >= 10 && kmT.sil > 0) {
    const g0 = bs.filter((_, i) => kmT.assign[i] === 0);
    const g1 = bs.filter((_, i) => kmT.assign[i] === 1);
    if (g0.length >= 3 && g1.length >= 3) {
      depthGap = Math.abs(median(g0.map((b) => b.y)) - median(g1.map((b) => b.y)));
      dietJsd = jsdBits(
        [
          g0.reduce((s, b) => s + b.eatenBloom, 0),
          g0.reduce((s, b) => s + b.eatenLeaf, 0),
          g0.reduce((s, b) => s + b.eatenDetritus, 0),
        ],
        [
          g1.reduce((s, b) => s + b.eatenBloom, 0),
          g1.reduce((s, b) => s + b.eatenLeaf, 0),
          g1.reduce((s, b) => s + b.eatenDetritus, 0),
        ],
      );
      const sp0 = g0.map((b) => b.kSpeedSum / Math.max(1, b.kTicks));
      const sp1 = g1.map((b) => b.kSpeedSum / Math.max(1, b.kTicks));
      speedGap = Math.abs(median(sp0) - median(sp1));
      const bu0 = g0.map((b) => kinVec(b)[1]);
      const bu1 = g1.map((b) => kinVec(b)[1]);
      burstGap = Math.abs(median(bu0) - median(bu1));

      const centroidRep = (grp: Swimmer[]) => {
        const m = [0, 0, 0, 0, 0];
        for (const b of grp) {
          m[0] += b.genome.filter / grp.length;
          m[1] += b.genome.jaw / grp.length;
          m[2] += b.genome.gut / grp.length;
          m[3] += b.genome.float / grp.length;
          m[4] += b.genome.fin / grp.length;
        }
        let best = grp[0],
          bestD = Infinity;
        for (const b of grp) {
          const d = euclid([b.genome.filter, b.genome.jaw, b.genome.gut, b.genome.float, b.genome.fin], m);
          if (d < bestD) {
            bestD = d;
            best = b;
          }
        }
        return { ...best.genome };
      };
      repGenomes = [centroidRep(g0), centroidRep(g1)];
    }
  }

  return {
    seed,
    mode,
    living: n,
    births: g.births,
    medianGen: median(g.bodies.map((b) => b.generation)),
    conserved: g.matter() === g.totalMatter,
    traitSil: kmT.sil,
    kinSil: kmK.sil,
    depthGap,
    dietJsd,
    speedGap,
    burstGap,
    bedGeoFrac: rawKin.length ? rawKin.reduce((s, v) => s + v[2], 0) / rawKin.length : 0,
    contactFrac: rawKin.length ? rawKin.reduce((s, v) => s + v[6], 0) / rawKin.length : 0,
    meanDuty: n ? g.bodies.reduce((s, b) => s + b.genome.duty, 0) / n : 0,
    meanFin: n ? g.bodies.reduce((s, b) => s + b.genome.fin, 0) / n : 0,
    meanFloat: n ? g.bodies.reduce((s, b) => s + b.genome.float, 0) / n : 0,
    gutSpecShare: n ? g.bodies.filter((b) => b.genome.gut >= 7).length / n : 0,
    repGenomes,
  };
}

interface CommonGardenKin {
  seed: number;
  cgDepthGap: number;
  cgSpeedGap: number;
  cgBurstGap: number;
  cgDietJsd: number;
}

function commonGardenKinematics(seed: number, reps: [PropelGenome, PropelGenome]): CommonGardenKin {
  const cg = propel(seed + 8000, {
    mode: "evolve",
    noMutation: true,
    founders: [
      { genome: reps[0], count: 20, mass: 9, energy: 95 },
      { genome: reps[1], count: 20, mass: 9, energy: 95 },
    ],
  });
  for (let t = 0; t < 5 * DAY; t++) {
    if (t === 5 * DAY - KIN_WINDOW) cg.resetKinematics();
    cg.step();
  }
  cg.check();
  const is0 = (b: Swimmer) =>
    b.genome.filter === reps[0].filter &&
    b.genome.jaw === reps[0].jaw &&
    b.genome.gut === reps[0].gut &&
    b.genome.fin === reps[0].fin &&
    b.genome.duty === reps[0].duty;
  const g0 = cg.bodies.filter((b) => is0(b) && b.kTicks >= 64);
  const g1 = cg.bodies.filter((b) => !is0(b) && b.kTicks >= 64);
  if (!g0.length || !g1.length) {
    return { seed, cgDepthGap: 0, cgSpeedGap: 0, cgBurstGap: 0, cgDietJsd: 0 };
  }
  return {
    seed,
    cgDepthGap: Math.abs(median(g0.map((b) => b.y)) - median(g1.map((b) => b.y))),
    cgSpeedGap: Math.abs(
      median(g0.map((b) => b.kSpeedSum / b.kTicks)) -
        median(g1.map((b) => b.kSpeedSum / b.kTicks)),
    ),
    cgBurstGap: Math.abs(median(g0.map((b) => kinVec(b)[1])) - median(g1.map((b) => kinVec(b)[1]))),
    cgDietJsd: jsdBits(
      [
        g0.reduce((s, b) => s + b.eatenBloom, 0),
        g0.reduce((s, b) => s + b.eatenLeaf, 0),
        g0.reduce((s, b) => s + b.eatenDetritus, 0),
      ],
      [
        g1.reduce((s, b) => s + b.eatenBloom, 0),
        g1.reduce((s, b) => s + b.eatenLeaf, 0),
        g1.reduce((s, b) => s + b.eatenDetritus, 0),
      ],
    ),
  };
}

const t0 = performance.now();
const outDir = "docs/ecology/rounds/02/evidence";
await Deno.mkdir(outDir, { recursive: true });

const modeIdx = Deno.args.indexOf("--mode");
if (modeIdx !== -1) {
  const mode = Deno.args[modeIdx + 1] as PropelMode;
  const runs: RunSummary[] = [];
  const cgKin: CommonGardenKin[] = [];
  for (const seed of SEEDS) {
    const g = propel(seed, { mode });
    for (let t = 0; t < TICKS; t++) {
      if (t === TICKS - KIN_WINDOW) g.resetKinematics();
      g.step();
      if (t % (6 * DAY) === 0) g.check();
    }
    g.check();
    const sum = summarize(g, seed, mode);
    runs.push(sum);
    if (mode === "evolve" && seed <= 106 && sum.repGenomes) {
      cgKin.push(commonGardenKinematics(seed, sum.repGenomes));
    }
  }
  await Deno.writeTextFile(`${outDir}/mode-${mode}.json`, JSON.stringify({ mode, runs, cgKin }));
  Deno.exit(0);
}

console.log(`Running Round 2 (Propel) Confirmation in parallel: ${MODES.length} modes x ${SEEDS.length} unseen seeds (${TICKS} ticks)...`);
const procs = MODES.map((m) =>
  new Deno.Command(Deno.execPath(), {
    args: ["run", "-A", "--no-lock", "docs/ecology/rounds/02/experiment.ts", "--mode", m],
    stdout: "inherit",
    stderr: "inherit",
  }).output(),
);
const statuses = await Promise.all(procs);
for (let i = 0; i < statuses.length; i++) {
  if (!statuses[i].success) throw Error(`Worker failed: ${MODES[i]}`);
}

const allRuns: RunSummary[] = [];
const cgKinAll: CommonGardenKin[] = [];
for (const mode of MODES) {
  const raw = JSON.parse(await Deno.readTextFile(`${outDir}/mode-${mode}.json`));
  const rs: RunSummary[] = raw.runs;
  allRuns.push(...rs);
  if (raw.cgKin?.length) cgKinAll.push(...raw.cgKin);
  const avg = (fn: (r: RunSummary) => number) => rs.reduce((s, r) => s + fn(r), 0) / rs.length;
  console.log(
    `[${mode.padEnd(15)}] pop=${avg((r) => r.living).toFixed(1)} gen=${avg((r) => r.medianGen).toFixed(1)} tSil=${avg((r) => r.traitSil).toFixed(3)} kSil=${avg((r) => r.kinSil).toFixed(3)} dGap=${avg((r) => r.depthGap).toFixed(0)} JSD=${avg((r) => r.dietJsd).toFixed(3)} spdGap=${avg((r) => r.speedGap).toFixed(2)} duty=${avg((r) => r.meanDuty).toFixed(2)} fin=${avg((r) => r.meanFin).toFixed(2)} gut>=7=${(100 * avg((r) => r.gutSpecShare)).toFixed(1)}%`,
  );
}

const byMode = Object.fromEntries(
  MODES.map((m) => [m, allRuns.filter((r) => r.mode === m)]),
) as Record<PropelMode, RunSummary[]>;

const comparisons: Record<string, unknown> = {};
console.log("\n=== Paired Comparisons (Evolve minus Control, 12 unseen seeds, 95% CI) ===");
for (const ctrl of MODES) {
  if (ctrl === "evolve") continue;
  const kSilD = bootstrapCI(SEEDS.map((_, i) => byMode.evolve[i].kinSil - byMode[ctrl][i].kinSil));
  const tSilD = bootstrapCI(SEEDS.map((_, i) => byMode.evolve[i].traitSil - byMode[ctrl][i].traitSil));
  const spdD = bootstrapCI(SEEDS.map((_, i) => byMode.evolve[i].speedGap - byMode[ctrl][i].speedGap));
  const dutyD = bootstrapCI(SEEDS.map((_, i) => byMode.evolve[i].meanDuty - byMode[ctrl][i].meanDuty));
  comparisons[ctrl] = { kinSil: kSilD, traitSil: tSilD, speedGap: spdD, meanDuty: dutyD };
  console.log(
    `evolve - ${ctrl.padEnd(15)} | kSil: ${kSilD.mean >= 0 ? "+" : ""}${kSilD.mean.toFixed(3)} [${kSilD.lo.toFixed(3)},${kSilD.hi.toFixed(3)}] | tSil: ${tSilD.mean >= 0 ? "+" : ""}${tSilD.mean.toFixed(3)} [${tSilD.lo.toFixed(3)},${tSilD.hi.toFixed(3)}] | spdGap: ${spdD.mean >= 0 ? "+" : ""}${spdD.mean.toFixed(2)} [${spdD.lo.toFixed(2)},${spdD.hi.toFixed(2)}] | duty: ${dutyD.mean >= 0 ? "+" : ""}${dutyD.mean.toFixed(2)} [${dutyD.lo.toFixed(2)},${dutyD.hi.toFixed(2)}]`,
  );
}

console.log("\n=== Common-Garden Kinematic Persistence (Seeds 101..106) ===");
for (const c of cgKinAll) {
  console.log(
    `seed ${c.seed}: CG_depthGap=${c.cgDepthGap.toFixed(0)}, CG_speedGap=${c.cgSpeedGap.toFixed(2)}, CG_burstGap=${c.cgBurstGap.toFixed(3)}, CG_dietJSD=${c.cgDietJsd.toFixed(3)}`,
  );
}

await Deno.writeTextFile(
  `${outDir}/results.json`,
  JSON.stringify({ elapsedSec: (performance.now() - t0) / 1000, ticks: TICKS, seeds: SEEDS, runs: allRuns, comparisons, commonGarden: cgKinAll }, null, 2),
);
console.log(`\nDone in ${((performance.now() - t0) / 1000).toFixed(1)}s. Saved ${outDir}/results.json`);
