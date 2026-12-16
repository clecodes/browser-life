// Fold world experiment runner for stages S3 (one specimen), S4 (heredity and division), S5 (evolution), and S6 (hair
// thrust), S7 (self-shading) and S8 (wear at sharp bends), the Phase 2 mechanisms (DECISIONS D26), each S5's dials with
// growth held equal.
// Bars: docs/fold-2026-12-15/BARS.md. Dials frozen per stage: docs/fold-2026-12-15/DIALS.json.
//
//   deno run -A --no-lock tools/fold/run.ts --stage s3 --arm wall-led --seed 11 --out runs/fold/s3/cal
//     [--steps 40000] [--every 500] [--snap 2000] [--dials docs/fold-2026-12-15/DIALS.json]
//     [--set key=value ...] [--genes 200,160,90,80,80,128,128,128] [--neutral] [--spread 48] [--food N]
//     [--equal-growth[=false]]
//   deno run -A --no-lock tools/fold/run.ts --stage s6 --arm live|neutral|still --seed 11 --out runs/fold/s6/cal
//   deno run -A --no-lock tools/fold/run.ts --stage s7 --arm live|neutral|noshade --seed 11 --out runs/fold/s7/cal
//   deno run -A --no-lock tools/fold/run.ts --stage s8 --arm live|neutral|flat --seed 11 --out runs/fold/s8/cal
//
// Writes <out>/<arm>-s<seed>/: census.jsonl (one row per census: totals, residual, every body with its lineage id and
// measures), events.jsonl (divisions, deaths, merges from the tracker), t<step>.fsnap every --snap steps, summary.json.
// A snapshot is also saved at every census in the last 30% of the run, so a measure can be recomputed per row.
// Every census row is saved; bars are evaluated afterwards by tools/fold/bars.ts, never from medians here.
// The stage presets below are starting dials; a --dials file (key = stage) overrides them, --set overrides both.
// Arms: "neutral" (or an arm with neutral: true, or --neutral) is the neutral twin, its rules reading the stage's base
// bytes (after arm and --genes overrides) in every bead. Equal growth (--equal-growth, default from the stage's
// equalGrowth): every founder gets the base bytes 0 and 1 (wall and grain growth) exactly; the spread draws for all
// eight bytes are still taken, so bytes 2 to 7 are the same as without it. With the neutral twin it composes as is:
// the twin's bytes 0 and 1 are those same base bytes. S6, S7 and S8 also set mutMask 252 (bytes 0 and 1 never shift).
import { parseArgs } from "jsr:@std/cli@1/parse-args";
import { DEFAULTS, FIBER_DIALS, FoldWorld, type Params } from "../../apps/lab/src/fold/model.ts";
import { census } from "../../apps/lab/src/fold/measure.ts";
import { BodyTracker } from "../../apps/lab/src/fold/track.ts";
import { encodeSnapshot } from "../../apps/lab/src/fold/snapshot-io.ts";
import { A, B } from "../../apps/lab/src/fold/types.ts";

interface Stage { spread?: number; equalGrowth?: boolean; params: Partial<Params>; genes: number[]; founders: number; radius: number; a: number; b: number; food: number; waste: number; steps: number; arms: Record<string, { set?: Record<string, number | boolean>; genes?: Record<number, number>; neutral?: boolean }> }
// Genes: wall, grain, B share, hair, strut, stiffness, curvature (128 flat), marker.
export const STAGES: Record<string, Stage> = {
  s3: {
    params: { ...FIBER_DIALS, W: 320, H: 320, pinch: false, sBurst: 0, needA: 2, kWall: 0.0004, kGrain: 0.004, kdGrain: 0.00002, kdWall: 0.000005, kdFiber: 0.0001, kdLoose: 0.003, maxChain: 64, kLight: 0.002, kHair: 0.0005, kStrut: 0.0005 },
    genes: [128, 128, 64, 32, 32, 128, 128, 128], founders: 1, radius: 20, a: 500, b: 170, food: 9000, waste: 0, steps: 40000,
    arms: {
      "grain-led": { genes: { 0: 6, 1: 255 } }, "grain-lean": { genes: { 0: 48, 1: 224 } }, "balanced": { genes: { 0: 96, 1: 160 } },
      "wall-lean": { genes: { 0: 176, 1: 96 } }, "wall-led": { genes: { 0: 255, 1: 48 } },
      "ctl-same": { genes: { 0: 176, 1: 96 } }, "ctl-nohair": { genes: { 0: 176, 1: 96, 3: 0, 4: 0 } },
    },
  },
  s4: {
    params: { ...FIBER_DIALS, W: 384, H: 384, pinch: true, needA: 2, kWall: 0.0004, kGrain: 0.004, kdGrain: 0.00002, kdWall: 0.000005, kdFiber: 0.0001, kdLoose: 0.003, maxChain: 64, kLight: 0.002, mut: 0.02, mutStep: 8 },
    genes: [176, 96, 64, 32, 32, 128, 128, 128], founders: 1, radius: 20, a: 500, b: 170, food: 14000, waste: 0, steps: 60000,
    arms: { "live": {}, "folder": {}, "rounder": { genes: { 0: 6, 1: 255 } }, "lobed": { genes: { 0: 96, 1: 160 } }, "soft": { genes: { 5: 32 } }, "stiff": { genes: { 5: 224 } }, "lowB": { genes: { 2: 16 } }, "highB": { genes: { 2: 160 } } },
  },
  s5: {
    params: { ...FIBER_DIALS, W: 448, H: 448, pinch: true, needA: 2, kWall: 0.0004, kGrain: 0.004, kdGrain: 0.00016, kdWall: 0.00008, kdFiber: 0.0001, kdLoose: 0.003, maxChain: 64, kLight: 0.002, lightPatches: 4, patchR: 64, patchSpeed: 0.004, mut: 0.1, mutStep: 8 },
    genes: [176, 96, 64, 32, 32, 128, 128, 128], founders: 16, radius: 12, a: 190, b: 60, food: 24000, waste: 0, steps: 100000, spread: 48,
    arms: { "live": {}, "neutral": {} },
  },
};
// S6, hair thrust: the S5 world with growth bytes equal across founders and unable to mutate. Placeholder dial, to be
// calibrated (D26); --set thrust=... overrides it.
const S6_THRUST = 0.12;
STAGES.s6 = {
  ...STAGES.s5, equalGrowth: true, params: { ...STAGES.s5.params, mutMask: 252, thrust: S6_THRUST },
  arms: { "live": {}, "neutral": { neutral: true }, "still": { set: { thrust: 0 } } },
};
// S9, the plain test of selection through form (BARS Amendment 9): S5's world with the two growth bytes equal across
// founders and barred from mutating, and no added mechanism. `soft` and `stiff` are not population arms; see S4.
STAGES.s9 = { ...STAGES.s5, equalGrowth: true, params: { ...STAGES.s5.params, mutMask: 252 }, arms: { "live": {}, "neutral": { neutral: true } } };
// S7, self-shading: as S6 with light dimmed where particles crowd instead of thrust. Placeholder dials, to be
// calibrated (D26); --set kShade=... shadeN0=... shadeFloor=... override them.
const S7_KSHADE = 1, S7_SHADE_N0 = 4, S7_SHADE_FLOOR = 0.1;
STAGES.s7 = {
  ...STAGES.s5, equalGrowth: true, params: { ...STAGES.s5.params, mutMask: 252, kShade: S7_KSHADE, shadeN0: S7_SHADE_N0, shadeFloor: S7_SHADE_FLOOR },
  arms: { "live": {}, "neutral": { neutral: true }, "noshade": { set: { kShade: 0 } } },
};
// S8, wear at sharp bends: as S6 with wall beads dying faster where the wall turns sharply instead of thrust. The
// control "flat" has no wear and kdWall raised by S8_FLAT_KDWALL_EXTRA so overall wall turnover is comparable.
// Placeholder dials, to be calibrated (D26); --set kdBend=... bendFree=... override them. The flat arm's kdWall is
// absolute (the S5 kdWall plus the extra), so a --dials file that changes the stage's kdWall must set it there too.
const S8_KDBEND = 0.002, S8_BEND_FREE = 1.5, S8_FLAT_KDWALL_EXTRA = 0.00002;
STAGES.s8 = {
  ...STAGES.s5, equalGrowth: true, params: { ...STAGES.s5.params, mutMask: 252, kdBend: S8_KDBEND, bendFree: S8_BEND_FREE },
  arms: { "live": {}, "neutral": { neutral: true }, "flat": { set: { kdBend: 0, kdWall: (STAGES.s5.params.kdWall ?? DEFAULTS.kdWall) + S8_FLAT_KDWALL_EXTRA } } },
};

const a = parseArgs(Deno.args, { string: ["stage", "arm", "seed", "out", "steps", "every", "snap", "dials", "genes", "spread", "food", "equal-growth"], boolean: ["neutral"], collect: ["set"], default: { stage: "s3", seed: "11", every: "500", snap: "2000", out: "runs/fold/scratch" } });
const st = STAGES[a.stage!]; if (!st) throw new Error(`unknown stage ${a.stage}`);
const arm = a.arm ?? Object.keys(st.arms)[0], armDef = st.arms[arm] ?? {};
let frozen: Record<string, unknown> = {};
if (a.dials) { const all = JSON.parse(Deno.readTextFileSync(a.dials)); frozen = all[a.stage!] ?? {}; }
const fz = frozen as { params?: Partial<Params>; genes?: number[]; arms?: Stage["arms"]; setup?: Partial<Stage> };
const setup = { ...st, ...(fz.setup ?? {}) };
const armF = fz.arms?.[arm] ?? armDef;
const params: Record<string, unknown> = { ...DEFAULTS, ...st.params, ...(fz.params ?? {}), ...(armF.set ?? {}) };
for (const kv of (a.set as string[] ?? [])) { const [k, v] = kv.split("="); params[k] = v === "true" ? true : v === "false" ? false : Number(v); }
const genes = (a.genes ? a.genes.split(",").map(Number) : [...(fz.genes ?? st.genes)]);
if (!a.genes) for (const [k, v] of Object.entries(armF.genes ?? {})) genes[Number(k)] = v;
if (arm === "ctl-same") { const e = (params.eps as number[]).slice(); e[A * 4 + B] = e[B * 4 + A] = e[A * 4 + A]; e[B * 4 + B] = e[A * 4 + A]; e[B] = e[B * 4] = e[A]; params.eps = e; }
if (arm === "neutral" || armF.neutral || a.neutral) params.neutralGenes = [...genes];
const seed = Number(a.seed), steps = Number(a.steps ?? setup.steps), every = Number(a.every), snapEvery = Number(a.snap);
const dir = `${a.out}/${arm}-s${seed}`; Deno.mkdirSync(dir, { recursive: true });
const w = new FoldWorld(seed, params as Partial<Params>), p = w.p;
const eg = a["equal-growth"], equalGrowth = eg == null ? !!setup.equalGrowth : eg === "" || eg === "true" ? true : eg === "false" ? false : (() => { throw new Error(`--equal-growth takes true or false, got ${eg}`); })();
const spread = Number(a.spread ?? (fz.setup as { spread?: number } | undefined)?.spread ?? (st as { spread?: number }).spread ?? 0), founderGenes: number[][] = [];
let fs = (seed * 2654435761) >>> 0;
const frand = () => { fs = (fs + 0x6d2b79f5) >>> 0; let t = fs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
if (setup.founders === 1) {
  w.addGrains(p.W / 2, p.H / 2, setup.radius, setup.a, A); w.addGrains(p.W / 2, p.H / 2, setup.radius, setup.b, B);
  w.addLoop(p.W / 2, p.H / 2, setup.radius + 2.2, genes);
} else {
  const n = setup.founders, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  for (let k = 0; k < n; k++) {
    const cx = p.W * ((k % cols) + 0.5) / cols, cy = p.H * (Math.floor(k / cols) + 0.5) / rows;
    // Standing variation: each founder's bytes (all eight, markers too) are the base bytes plus a uniform offset
    // within +-spread, drawn from a stream of the tool's own keyed on the seed (the same in the live and neutral arms).
    const gk = genes.map((g) => Math.max(0, Math.min(255, g + Math.round((frand() * 2 - 1) * spread))));
    if (equalGrowth) { gk[0] = genes[0]; gk[1] = genes[1]; } // after the draws, so the stream is unchanged
    founderGenes.push(gk);
    w.addGrains(cx, cy, setup.radius, setup.a, A); w.addGrains(cx, cy, setup.radius, setup.b, B); w.addLoop(cx, cy, setup.radius + 2.2, gk);
  }
}
w.scatterFood(Number(a.food ?? setup.food)); if (setup.waste) w.scatterWaste(setup.waste);
const m0 = w.matter(), t0 = Date.now(), tracker = new BodyTracker();
const cf = Deno.openSync(`${dir}/census.jsonl`, { write: true, create: true, truncate: true }), ef = Deno.openSync(`${dir}/events.jsonl`, { write: true, create: true, truncate: true });
const enc = new TextEncoder(), r3 = (v: number | null | undefined) => v == null ? null : Math.round(v * 1000) / 1000;
let residualMax = 0, divisions = 0, deaths = 0, lastBodies = 0, censuses = 0;
function doCensus() {
  const s = w.snapshot(), c = census(s), ev = tracker.update(s, c), lin = new Map(ev.bodies.map((b) => [b.key, b.lineage]));
  const residual = w.matter() - m0; residualMax = Math.max(residualMax, Math.abs(residual));
  const bodies = c.bodies.map((b) => ({
    id: lin.get(b.key), beads: b.beads, cx: r3(b.cx), cy: r3(b.cy), A: b.grains.A, B: b.grains.B, D: r3(b.shape.D), E: r3(b.shape.eSmooth), Eraw: r3(b.shape.eRaw),
    fingers: b.excursions.fingers, infolds: b.excursions.infolds, spacing: r3(b.excursions.spacing), fingerLen: r3(b.excursions.fingerLength), infoldDepth: r3(b.excursions.infoldDepth), outShare: r3(b.excursions.outShare), inShare: r3(b.excursions.inShare),
    Snorm: r3(b.sorting.Snorm), S: r3(b.sorting.S), layer: r3(b.layering.delta), bDom: b.bDomains.count, bDomD: r3(b.bDomains.medianDiameter),
    hairs: b.fibers.hairs, struts: b.fibers.struts, hairMax: b.fibers.hairMaxBeads, hairMed: b.fibers.hairMedianBeads, hairSpread: r3(b.fibers.hairLengthSpread),
    lumens: b.lumens.count, lumenArea: r3(b.lumens.totalArea), bays: b.shape.deepBays, empty: b.emptyRing, genes: b.genes.map((g) => Math.round(g * 10) / 10),
  }));
  cf.writeSync(enc.encode(JSON.stringify({ step: w.step, totals: c.totals, residual, events: { ...w.events }, bodies }) + "\n"));
  if (ev.divisions.length || ev.deaths.length || ev.merges.length || ev.fragments.length) ef.writeSync(enc.encode(JSON.stringify(ev, (k, v) => k === "bodies" ? undefined : v) + "\n"));
  divisions += ev.divisions.length; deaths += ev.deaths.length; lastBodies = c.bodies.length; censuses++;
  if (w.step % snapEvery === 0 || w.step >= 0.7 * steps) Deno.writeFileSync(`${dir}/t${String(w.step).padStart(7, "0")}.fsnap`, encodeSnapshot(s));
}
doCensus();
while (w.step < steps) { w.tick(); if (w.step % every === 0) doCensus(); if (w.step % 10000 === 0) console.error(`${arm} s${seed} step ${w.step} particles ${w.nWall + w.nGrain + w.nFiber} bodies ${lastBodies} ${((Date.now() - t0) / 1000).toFixed(0)}s`); }
cf.close(); ef.close();
const confirmed = tracker.confirmedDivisions(2000).length;
const unknown = Object.keys(params).filter((k) => !(k in DEFAULTS));
const sum = { stage: a.stage, arm, seed, steps, every, snap: snapEvery, genes, spread, equalGrowth, founderGenes, neutral: !!params.neutralGenes, particles: w.nWall + w.nGrain + w.nFiber, wall: w.nWall, grains: w.nGrain, fiber: w.nFiber, bodies: lastBodies, divisions, confirmedDivisions: confirmed, deaths, residualMax, events: { ...w.events }, seconds: (Date.now() - t0) / 1000, load: Deno.loadavg()[0],
  setup: { founders: setup.founders, radius: setup.radius, a: setup.a, b: setup.b, food: Number(a.food ?? setup.food), waste: setup.waste }, params: { ...w.p }, unknownParams: unknown };
Deno.writeTextFileSync(`${dir}/summary.json`, JSON.stringify(sum, null, 1));
console.log(JSON.stringify({ arm, seed, particles: sum.particles, wall: sum.wall, grains: sum.grains, fiber: sum.fiber, bodies: sum.bodies, divisions, confirmed, residualMax, seconds: sum.seconds }));
