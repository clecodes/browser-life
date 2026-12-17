// deno run -A --no-lock docs/ecology/rounds/09/experiment.ts
// Round 9 (Colony) held-out confirmation experiment:
// 4 modes (evolve, adhesion_off, sharing_off, diff_off) x 8 unseen seeds (601..608), 30 days (28,800 ticks)

import { divLabourL1 } from "../../../../apps/lab/src/morph/geometry.ts";
import {
  DAY,
  colony,
  interiorDiffL1,
  type ColonyMode,
} from "../../../../apps/lab/src/colony/model.ts";

const SEEDS = Array.from({ length: 8 }, (_, i) => 601 + i);
const MODES: ColonyMode[] = ["evolve", "adhesion_off", "sharing_off", "diff_off"];
const TICKS = 30 * DAY;

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

interface RunResult {
  mode: ColonyMode;
  seed: number;
  survived: boolean;
  pop: number;
  livingMass: number;
  maxGen: number;
  matterError: number;
  meanStickProb: number;
  meanMaxChain: number;
  linkCount: number;
  col2Frac: number; // zooids in colonies >= 2
  col3Frac: number; // zooids in colonies >= 3
  meanCompSize: number;
  maxCompSize: number;
  somaFrac: number;
  withinColSpec: number; // mean expressed L1/16 across zooid pairs in colonies >= 3
  genomeIntDiff: number; // mean interiorDiffL1/16 across living genomes (drift null when compared to adhesion_off!)
  energyShared: number;
  matterShared: number;
  colPropRate: number; // colonial propagules per 100k matter-ticks (days 19..30)
  soloPropRate: number; // solitary propagules per 100k matter-ticks (days 19..30)
  elapsedMs: number;
}

function runOne(mode: ColonyMode, seed: number): RunResult {
  const t0 = performance.now();
  const g = colony(seed, { mode });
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
  const { compId, compSize } = g.buildColonyGraph();

  const compMembers = new Map<number, typeof bs>();
  for (const b of bs) {
    const cid = compId.get(b.id)!;
    let arr = compMembers.get(cid);
    if (!arr) {
      arr = [];
      compMembers.set(cid, arr);
    }
    arr.push(b);
  }

  let col2 = 0,
    col3 = 0,
    maxComp = 0;
  const compSizes: number[] = [];
  const specVals: number[] = [];
  for (const members of compMembers.values()) {
    const sz = members.length;
    compSizes.push(sz);
    if (sz > maxComp) maxComp = sz;
    if (sz >= 2) col2 += sz;
    if (sz >= 3) {
      col3 += sz;
      // Within-colony expressed tissue L1/16 across pairs
      let pairSum = 0,
        pairCnt = 0;
      for (let i = 0; i < sz; i++) {
        for (let j = i + 1; j < sz; j++) {
          pairSum +=
            (divLabourL1(members[i].expr.ax, members[j].expr.ax) +
              divLabourL1(members[i].expr.lat, members[j].expr.lat)) /
            32;
          pairCnt++;
        }
      }
      if (pairCnt > 0) specVals.push(pairSum / pairCnt);
    }
  }

  return {
    mode,
    seed,
    survived,
    pop,
    livingMass: bs.reduce((a, b) => a + b.mass, 0),
    maxGen: g.maxGeneration,
    matterError,
    meanStickProb: survived ? mean(bs.map((b) => b.genome.stickProb)) : 0,
    meanMaxChain: survived ? mean(bs.map((b) => b.genome.maxChain)) : 0,
    linkCount: g.links.length,
    col2Frac: survived ? col2 / pop : 0,
    col3Frac: survived ? col3 / pop : 0,
    meanCompSize: compSizes.length ? mean(compSizes) : 0,
    maxCompSize: maxComp,
    somaFrac: survived ? bs.filter((b) => b.isSoma).length / pop : 0,
    withinColSpec: specVals.length ? mean(specVals) : 0,
    genomeIntDiff: survived ? mean(bs.map((b) => interiorDiffL1(b.genome) / 32)) : 0,
    energyShared: g.energySharedTotal,
    matterShared: g.matterSharedTotal,
    colPropRate: g.colonialMatterTicks > 0 ? (g.colonialPropagules * 100000) / g.colonialMatterTicks : 0,
    soloPropRate: g.solitaryMatterTicks > 0 ? (g.solitaryPropagules * 100000) / g.solitaryMatterTicks : 0,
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
  console.log(JSON.stringify(runOne(Deno.args[1] as ColonyMode, Number(Deno.args[2]))));
  Deno.exit(0);
}

const tStart = performance.now();
const jobs: Array<{ mode: ColonyMode; seed: number }> = [];
for (const seed of SEEDS) for (const mode of MODES) jobs.push({ mode, seed });

const results: RunResult[] = [];
let nextIdx = 0;
async function workerLoop() {
  while (nextIdx < jobs.length) {
    const job = jobs[nextIdx++];
    const cmd = new Deno.Command(Deno.execPath(), {
      args: ["run", "-A", "--no-lock", import.meta.url, "--worker", job.mode, String(job.seed)],
      stdout: "piped",
      stderr: "piped",
    });
    const out = await cmd.output();
    if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
    const r = JSON.parse(new TextDecoder().decode(out.stdout).trim().split("\n").pop()!) as RunResult;
    results.push(r);
    console.error(
      `[${results.length}/${jobs.length}] ${r.mode.padEnd(13)} seed=${r.seed} pop=${String(r.pop).padStart(3)} stick=${r.meanStickProb.toFixed(1)} col3=${r.col3Frac.toFixed(2)} maxC=${r.maxCompSize} soma=${r.somaFrac.toFixed(2)} spec=${r.withinColSpec.toFixed(3)} shE=${r.energyShared} (${(r.elapsedMs / 1000).toFixed(1)}s)`,
    );
  }
}

await Promise.all(Array.from({ length: 4 }, () => workerLoop()));

const byMode = Object.fromEntries(
  MODES.map((m) => [m, results.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed)]),
) as Record<ColonyMode, RunResult[]>;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode[m];
  const surv = rs.filter((r) => r.survived);
  summary[m] = {
    survived: `${surv.length}/${rs.length}`,
    meanPop: Number(mean(rs.map((r) => r.pop)).toFixed(1)),
    meanLivingMass: Number(mean(rs.map((r) => r.livingMass)).toFixed(0)),
    meanMaxGen: Number(mean(rs.map((r) => r.maxGen)).toFixed(1)),
    matterErrors: rs.reduce((a, r) => a + r.matterError, 0),
    meanStickProb: Number(mean(surv.map((r) => r.meanStickProb)).toFixed(2)),
    meanCol2Frac: Number(mean(surv.map((r) => r.col2Frac)).toFixed(3)),
    meanCol3Frac: Number(mean(surv.map((r) => r.col3Frac)).toFixed(3)),
    meanCompSize: Number(mean(surv.map((r) => r.meanCompSize)).toFixed(2)),
    meanMaxCompSize: Number(mean(surv.map((r) => r.maxCompSize)).toFixed(1)),
    meanSomaFrac: Number(mean(surv.map((r) => r.somaFrac)).toFixed(3)),
    meanWithinColSpec: Number(mean(surv.map((r) => r.withinColSpec)).toFixed(3)),
    meanGenomeIntDiff: Number(mean(surv.map((r) => r.genomeIntDiff)).toFixed(3)),
    meanEnergyShared: Number(mean(rs.map((r) => r.energyShared)).toFixed(0)),
    meanMatterShared: Number(mean(rs.map((r) => r.matterShared)).toFixed(0)),
    meanColPropRate: Number(mean(surv.map((r) => r.colPropRate)).toFixed(2)),
    meanSoloPropRate: Number(mean(surv.map((r) => r.soloPropRate)).toFixed(2)),
  };
}

const comparisons: Record<string, unknown> = {};
for (const ctrl of ["adhesion_off", "sharing_off", "diff_off"] as ColonyMode[]) {
  const ev = byMode.evolve;
  const ct = byMode[ctrl];
  const pi = ev.map((r, i) => (r.survived && ct[i].survived ? i : -1)).filter((i) => i >= 0);
  comparisons[`evolve_vs_${ctrl}`] = {
    pairedSurviving: pi.length,
    deltaPop: pairedBootCI(ev.map((r) => r.pop), ct.map((r) => r.pop)),
    deltaLivingMass: pairedBootCI(ev.map((r) => r.livingMass), ct.map((r) => r.livingMass)),
    deltaStickProb: pairedBootCI(pi.map((i) => ev[i].meanStickProb), pi.map((i) => ct[i].meanStickProb)),
    deltaCol3Frac: pairedBootCI(pi.map((i) => ev[i].col3Frac), pi.map((i) => ct[i].col3Frac)),
    deltaWithinColSpec: pairedBootCI(pi.map((i) => ev[i].withinColSpec), pi.map((i) => ct[i].withinColSpec)),
    deltaSomaFrac: pairedBootCI(pi.map((i) => ev[i].somaFrac), pi.map((i) => ct[i].somaFrac)),
  };
}

const payload = {
  round: 9,
  slug: "colony",
  seeds: SEEDS,
  ticks: TICKS,
  wallSeconds: Number(((performance.now() - tStart) / 1000).toFixed(1)),
  summary,
  comparisons,
  runs: results,
};

await Deno.mkdir("docs/ecology/rounds/09/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/09/evidence/results.json", JSON.stringify(payload, null, 2));
console.log(JSON.stringify({ wallSeconds: payload.wallSeconds, summary, comparisons }, null, 2));
