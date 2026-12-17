// Fold world, stages S1 (demixing) and S2 (skin on a drop). Bars: docs/fold-2026-12-15/BARS.md.
//
//   deno run -A --no-lock tools/fold/s2.ts --stage s2 --seed 11 --arm base --out runs/fold/s2/cal [dial overrides]
//   deno run -A --no-lock tools/fold/s2.ts --stage s1 --seed 11 --arm mix|same --out runs/fold/s1/cal
//
// S2 arms: base | fine (bead spacing halved at fixed physics) | stiff (kb x 4) | nogrow | loose (no attraction at all).
// Protocol: a disc of A grains inside a wall; `--relax` steps with growth off; growth on (wall only, no company
// requirement, no grain production, no decay) until the wall holds `--grow` times its beads or `--budget` steps pass;
// growth off for `--tail` steps (doubled in the fine arm, which relaxes more slowly). A census every `--every` steps
// goes to <out>/<arm>-s<seed>/census.jsonl, a snapshot per census in the tail (and every fourth before it) to
// *.fsnap, and summary.json holds the bars. Dial overrides: --kb --ks --kwall --grains --eps-aa --eps-wa --pout --dish.
import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { DEFAULTS, FoldWorld, type Params } from "../../apps/lab/src/fold/model.ts";
import { census, findLoops, grainGrid, grainsOf, loopShape, sorting } from "../../apps/lab/src/fold/measure.ts";
import { encodeSnapshot } from "../../apps/lab/src/fold/snapshot-io.ts";
import { A, B } from "../../apps/lab/src/fold/types.ts";

const a = parseArgs(Deno.args, {
  string: ["stage", "seed", "arm", "out", "kb", "ks", "kwall", "grains", "eps-aa", "eps-wa", "pout", "dish", "relax", "grow", "budget", "tail", "every", "steps", "scale", "tag"],
  default: { stage: "s2", seed: "11", arm: "base", out: "runs/fold/s2/scratch", kb: "0.03", kwall: "0.0002", grains: "3000", dish: "256", relax: "3000", grow: "1.6", budget: "30000", tail: "2000", every: "250", steps: "5000" },
});
const num = (k: string) => Number((a as Record<string, unknown>)[k]);
const seed = num("seed"), arm = String(a.arm), dir = `${a.out}/${a.tag ?? arm}-s${seed}`;
Deno.mkdirSync(dir, { recursive: true });
const t0 = Date.now();
const median = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((p, q) => p - q); return s[s.length >> 1]; };

if (a.stage === "s1") {
  const eps = DEFAULTS.eps.slice();
  if (arm === "same") { eps[A * 4 + B] = eps[B * 4 + A] = eps[A * 4 + A]; eps[B * 4 + B] = eps[A * 4 + A]; }
  const w = new FoldWorld(seed, { W: 96, H: 96, eps, kWall: 0, kGrain: 0, needA: 0 });
  // one mixed disc: interleave the two kinds so the start is well mixed
  for (let k = 0; k < 12; k++) { w.addGrains(48, 48, 30, 50, A); w.addGrains(48, 48, 30, 50, B); }
  const m0 = w.matter(), rows: unknown[] = [];
  let S = null as number | null;
  for (let t = 1; t <= num("steps"); t++) {
    w.tick();
    if (t % 500 === 0) {
      const s = w.snapshot(), idx: number[] = [];
      for (let i = 0; i < s.n; i++) if (s.mat[i] === A || s.mat[i] === B) idx.push(i);
      S = sorting(s, idx).S; rows.push({ step: t, S });
      if (t % 2500 === 0) Deno.writeFileSync(`${dir}/t${String(t).padStart(6, "0")}.fsnap`, encodeSnapshot(s));
    }
  }
  const out = { stage: "s1", arm, seed, steps: num("steps"), S, residual: w.matter() - m0, rows, seconds: (Date.now() - t0) / 1000 };
  Deno.writeTextFileSync(`${dir}/summary.json`, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ arm, seed, S, residual: out.residual }));
  Deno.exit(0);
}

// ---- S2
const dish = num("dish"), kb = num("kb") * (arm === "stiff" ? 4 : 1);
const eps = DEFAULTS.eps.slice();
if (a["eps-aa"]) eps[A * 4 + A] = num("eps-aa");
if (a["eps-wa"]) eps[A] = eps[A * 4] = num("eps-wa");
if (arm === "loose") eps.fill(0);
let p: Params = {
  ...DEFAULTS, W: dish, H: dish, eps, kbMin: kb, kbMax: kb, needA: 0, kGrain: 0, kdGrain: 0, kdWall: 0, kLight: 0, kWall: 0,
  ...(a.ks ? { ks: num("ks") } : {}), ...(a.pout ? { pOut: num("pout") } : {}),
};
const scale = a.scale ? num("scale") : arm === "fine" ? 0.5 : 1;
if (scale !== 1) p = FoldWorld.rescale(p, scale);
const w = new FoldWorld(seed, p);
const nGrain = num("grains"), R = Math.sqrt(nGrain * 0.52), genes = [255, 0, 0, 0, 0, 0, 128, 128]; // ~area per settled grain
w.addGrains(dish / 2, dish / 2, R, nGrain, A);
w.addLoop(dish / 2, dish / 2, R + 2.2, genes);
w.scatterFood(60000);
const m0 = w.matter();
const kWall = arm === "nogrow" ? 0 : num("kwall"), tail = num("tail") * (scale < 1 ? 1 / scale : 1), every = num("every");
const rows: Record<string, unknown>[] = [];
let phase = "relax", n0 = 0, growStart = 0, tailStart = -1, reached = false, residualMax = 0, snapN = 0;
const lines: string[] = [];
function measure() {
  const s = w.snapshot(), loops = findLoops(s);
  if (loops.length !== 1) { rows.push({ step: w.step, phase, loops: loops.length }); return; }
  const sh = loopShape(s, loops[0]), inside = grainsOf(s, loops[0], grainGrid(s)).length;
  const r = { step: w.step, phase, beads: loops[0].beads.length, inside, E: sh.eSmooth, Eraw: sh.eRaw, H3: sh.h3, tilt: sh.foldTilt, m: sh.mStar, lambda: sh.lambda, lambdaC: sh.lambdaC, D: sh.D, bays: sh.deepBays, bayDepth: sh.maxBayDepth, residual: w.matter() - m0 };
  rows.push(r); lines.push(JSON.stringify(r));
  residualMax = Math.max(residualMax, Math.abs(w.matter() - m0));
  if (phase === "tail" || snapN++ % 4 === 0) Deno.writeFileSync(`${dir}/t${String(w.step).padStart(6, "0")}.fsnap`, encodeSnapshot(s));
}
const relax = num("relax"), budget = num("budget");
for (;;) {
  if (phase === "relax" && w.step >= relax) {
    n0 = w.nWall; phase = "grow"; growStart = w.step; (w.p as Params).kWall = kWall; measure();
  } else if (phase === "grow" && (w.nWall >= num("grow") * n0 || w.step - growStart >= budget || (arm === "nogrow" && w.step - growStart >= 6000))) {
    reached = w.nWall >= num("grow") * n0; phase = "tail"; tailStart = w.step; (w.p as Params).kWall = 0;
  } else if (phase === "tail" && w.step - tailStart >= tail) break;
  w.tick();
  if (w.step % every === 0) measure();
}
const tr = rows.filter((r) => r.phase === "tail" && r.E !== undefined) as { E: number; H3: number; lambda: number | null; lambdaC: number | null; D: number; bays: number; beads: number; inside: number }[];
const lam = tr.map((r) => r.lambda).filter((v): v is number => v !== null);
const lamC = tr.map((r) => r.lambdaC).filter((v): v is number => v !== null);
const sum = {
  stage: "s2", arm, tag: a.tag ?? arm, seed, l0: p.l0, kb: p.kbMin, ks: p.ks, kWall, grains: nGrain, n0, beadsEnd: w.nWall, reached, growSteps: tailStart - growStart, tail,
  E: median(tr.map((r) => r.E)), Emin: Math.min(...tr.map((r) => r.E)), H3: median(tr.map((r) => r.H3)), H3min: Math.min(...tr.map((r) => r.H3)),
  lambda: median(lam), lambdaC: median(lamC), lambdaSeen: lam.length / Math.max(1, tr.length), D: median(tr.map((r) => r.D)), bays: median(tr.map((r) => r.bays)),
  insideEnd: tr.length ? tr[tr.length - 1].inside : null, residualMax, rejected: w.events.rejectedMoves, seconds: (Date.now() - t0) / 1000,
};
Deno.writeTextFileSync(`${dir}/census.jsonl`, lines.join("\n") + "\n");
Deno.writeTextFileSync(`${dir}/summary.json`, JSON.stringify(sum, null, 1));
console.log(JSON.stringify(sum));
