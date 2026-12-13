// deno run -A --no-lock docs/ecology/rounds/05/experiment.ts
// Round 5 (Ontogeny) held-out confirmation experiment:
// 2x2 factorial (evolve, fixed_split, no_ontogeny, both_off) x 8 unseen seeds (201..208), 30 days (28,800 ticks)

import {
  DAY,
  H,
  metaDistance,
  ontogeny,
  type OntogenyMode,
} from "../../../../apps/lab/src/ontogeny/model.ts";

const SEEDS = Array.from({ length: 8 }, (_, i) => 201 + i);
const MODES: OntogenyMode[] = ["evolve", "fixed_split", "no_ontogeny", "both_off"];
const TICKS = 30 * DAY; // 28,800 ticks

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

interface RunResult {
  mode: OntogenyMode;
  seed: number;
  survived: boolean;
  pop: number;
  maxGen: number;
  births: number;
  metamorphoses: number;
  semelparousEvents: number;
  matterError: number;
  // Reproductive strategy metrics (living adults & late-window births)
  meanProp: number;
  sdProp: number;
  sdLogProp: number;
  meanInv: number;
  meanClutch: number;
  smallPropFrac: number; // prop <= 4 among living
  largePropFrac: number; // prop >= 7 among living
  rAndKCoexist: boolean;
  // Ontogeny & metamorphosis metrics
  activeMetaFrac: number; // prop < meta <= divMass
  meanMetaDist: number; // L1(jax,ax) + L1(jlat,lat) among living
  meanActiveMetaDist: number; // among active-meta genotypes
  juvFrac: number;
  stageDepthGap: number; // |mean(y_adult) - mean(y_juv)| splitting living bodies by their own g.meta
  stageTPGap: number; // mean(TP_adult) - mean(TP_juv)
  autoFrac: number;
  heteroFrac: number;
  coexist: boolean;
  elapsedMs: number;
}

function runOne(mode: OntogenyMode, seed: number): RunResult {
  const t0 = performance.now();
  const g = ontogeny(seed, { mode });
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

  const lateBirths = g.birthLog.filter((r) => r.tick >= TICKS - 7 * DAY);
  const props = bs.map((b) => b.genome.prop);
  const birthProps = lateBirths.length >= 10 ? lateBirths.map((r) => r.prop) : props;
  const invs = bs.map((b) => b.genome.inv);
  const clutches = lateBirths.map((r) => r.clutch);

  const smallPropFrac = pop ? bs.filter((b) => b.genome.prop <= 4).length / pop : 0;
  const largePropFrac = pop ? bs.filter((b) => b.genome.prop >= 7).length / pop : 0;

  const activeMetaBodies = bs.filter((b) => b.genome.prop < b.genome.meta && b.genome.meta <= b.genome.divMass);
  const activeMetaFrac = pop ? activeMetaBodies.length / pop : 0;
  const allMetaDists = bs.map((b) => metaDistance(b.genome));
  const actMetaDists = activeMetaBodies.map((b) => metaDistance(b.genome));

  // Split living bodies by their own g.meta (works identically in no_ontogeny to control for passive mass scaling!)
  const juvStage = bs.filter((b) => b.mass < b.genome.meta);
  const adultStage = bs.filter((b) => b.mass >= b.genome.meta);
  const stageDepthGap =
    juvStage.length >= 5 && adultStage.length >= 5
      ? Math.abs(mean(adultStage.map((b) => b.y)) - mean(juvStage.map((b) => b.y))) / H
      : 0;
  const stageTPGap =
    juvStage.length >= 5 && adultStage.length >= 5
      ? mean(adultStage.map((b) => b.tp)) - mean(juvStage.map((b) => b.tp))
      : 0;

  const autoFrac = pop ? bs.filter((b) => b.tp < 1.35).length / pop : 0;
  const heteroFrac = pop ? bs.filter((b) => b.tp >= 1.65).length / pop : 0;

  return {
    mode,
    seed,
    survived,
    pop,
    maxGen: g.maxGeneration,
    births: g.births,
    metamorphoses: g.metamorphoses,
    semelparousEvents: g.semelparousEvents,
    matterError,
    meanProp: survived ? mean(props) : 0,
    sdProp: survived ? sd(props) : 0,
    sdLogProp: survived ? sd(birthProps.map((p) => Math.log(p))) : 0,
    meanInv: survived ? mean(invs) : 0,
    meanClutch: survived && clutches.length ? mean(clutches) : 0,
    smallPropFrac,
    largePropFrac,
    rAndKCoexist: survived && smallPropFrac >= 0.15 && largePropFrac >= 0.15,
    activeMetaFrac,
    meanMetaDist: survived ? mean(allMetaDists) : 0,
    meanActiveMetaDist: actMetaDists.length ? mean(actMetaDists) : 0,
    juvFrac: pop ? bs.filter((b) => b.isJuvenile).length / pop : 0,
    stageDepthGap,
    stageTPGap,
    autoFrac,
    heteroFrac,
    coexist: survived && autoFrac >= 0.1 && heteroFrac >= 0.1,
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
  const mode = Deno.args[1] as OntogenyMode;
  const seed = Number(Deno.args[2]);
  console.log(JSON.stringify(runOne(mode, seed)));
  Deno.exit(0);
}

const tStart = performance.now();
const jobs: Array<{ mode: OntogenyMode; seed: number }> = [];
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
      `[${results.length}/${jobs.length}] ${r.mode.padEnd(12)} seed=${r.seed} pop=${String(r.pop).padStart(3)} prop=${r.meanProp.toFixed(2)}±${r.sdProp.toFixed(2)} clutch=${r.meanClutch.toFixed(2)} metaF=${r.activeMetaFrac.toFixed(2)} metaD=${r.meanMetaDist.toFixed(1)} dY=${r.stageDepthGap.toFixed(2)} dTP=${r.stageTPGap.toFixed(2)} (${(r.elapsedMs / 1000).toFixed(1)}s)`,
    );
  }
}

await Promise.all(Array.from({ length: 4 }, () => workerLoop()));

const byMode = Object.fromEntries(
  MODES.map((m) => [m, results.filter((r) => r.mode === m).sort((a, b) => a.seed - b.seed)]),
) as Record<OntogenyMode, RunResult[]>;

const summary: Record<string, unknown> = {};
for (const m of MODES) {
  const rs = byMode[m];
  const surv = rs.filter((r) => r.survived);
  summary[m] = {
    survived: `${surv.length}/${rs.length}`,
    coexist: `${rs.filter((r) => r.coexist).length}/${rs.length}`,
    rAndKCoexist: `${rs.filter((r) => r.rAndKCoexist).length}/${rs.length}`,
    meanPop: Number(mean(rs.map((r) => r.pop)).toFixed(1)),
    meanMaxGen: Number(mean(rs.map((r) => r.maxGen)).toFixed(1)),
    matterErrors: rs.reduce((a, r) => a + r.matterError, 0),
    meanProp: Number(mean(surv.map((r) => r.meanProp)).toFixed(2)),
    meanSDProp: Number(mean(surv.map((r) => r.sdProp)).toFixed(3)),
    meanSDLogProp: Number(mean(surv.map((r) => r.sdLogProp)).toFixed(3)),
    meanInv: Number(mean(surv.map((r) => r.meanInv)).toFixed(2)),
    meanClutch: Number(mean(surv.map((r) => r.meanClutch)).toFixed(2)),
    meanSmallPropFrac: Number(mean(surv.map((r) => r.smallPropFrac)).toFixed(3)),
    meanLargePropFrac: Number(mean(surv.map((r) => r.largePropFrac)).toFixed(3)),
    meanActiveMetaFrac: Number(mean(surv.map((r) => r.activeMetaFrac)).toFixed(3)),
    meanMetaDist: Number(mean(surv.map((r) => r.meanMetaDist)).toFixed(2)),
    meanStageDepthGap: Number(mean(surv.map((r) => r.stageDepthGap)).toFixed(3)),
    meanStageTPGap: Number(mean(surv.map((r) => r.stageTPGap)).toFixed(3)),
    meanMetamorphoses: Number(mean(surv.map((r) => r.metamorphoses)).toFixed(1)),
    meanSemelparous: Number(mean(surv.map((r) => r.semelparousEvents)).toFixed(1)),
  };
}

const comparisons: Record<string, unknown> = {};
for (const ctrl of ["fixed_split", "no_ontogeny", "both_off"] as OntogenyMode[]) {
  const ev = byMode.evolve;
  const ct = byMode[ctrl];
  const pi = ev.map((r, i) => (r.survived && ct[i].survived ? i : -1)).filter((i) => i >= 0);
  comparisons[`evolve_vs_${ctrl}`] = {
    pairedSurviving: pi.length,
    deltaMeanProp: pairedBootCI(pi.map((i) => ev[i].meanProp), pi.map((i) => ct[i].meanProp)),
    deltaSDLogProp: pairedBootCI(pi.map((i) => ev[i].sdLogProp), pi.map((i) => ct[i].sdLogProp)),
    deltaMeanClutch: pairedBootCI(pi.map((i) => ev[i].meanClutch), pi.map((i) => ct[i].meanClutch)),
    deltaActiveMetaFrac: pairedBootCI(pi.map((i) => ev[i].activeMetaFrac), pi.map((i) => ct[i].activeMetaFrac)),
    deltaMetaDist: pairedBootCI(pi.map((i) => ev[i].meanMetaDist), pi.map((i) => ct[i].meanMetaDist)),
    deltaStageDepthGap: pairedBootCI(pi.map((i) => ev[i].stageDepthGap), pi.map((i) => ct[i].stageDepthGap)),
    deltaStageTPGap: pairedBootCI(pi.map((i) => ev[i].stageTPGap), pi.map((i) => ct[i].stageTPGap)),
  };
}

const payload = {
  round: 5,
  slug: "ontogeny",
  seeds: SEEDS,
  ticks: TICKS,
  wallSeconds: Number(((performance.now() - tStart) / 1000).toFixed(1)),
  summary,
  comparisons,
  runs: results,
};

await Deno.mkdir("docs/ecology/rounds/05/evidence", { recursive: true });
await Deno.writeTextFile("docs/ecology/rounds/05/evidence/results.json", JSON.stringify(payload, null, 2));
console.log(JSON.stringify({ wallSeconds: payload.wallSeconds, summary, comparisons }, null, 2));
