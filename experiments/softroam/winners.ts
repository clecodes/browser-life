/**
 * Jar Works, different-winners probe: does a jar's condition decide which family and which body form wins it?
 *
 *   deno run -A --no-lock experiments/softroam/winners.ts --cond rich --seed 3 --steps 12000
 *
 * One jar per process, on the CPU reference. Every condition changes one thing from `rich` (the tank with engulf,
 * sheltered wear and eight feeding grounds). `--cond list` prints the names. Rows every --report steps (1000): cells,
 * bodies, largest body, share of cells in bodies of 3 or more, the top family and its share. The last line starts with
 * `FINAL` and adds every family's share, the mean genes, and the commonest plan (which planted plan it is, or how many
 * of its modes keep and let go). Families are founder lineages: 1 line, 2 plate, 3 cross, 4 block, 5 bush.
 *
 * Rule stated before the run: a condition has a different winner when its top family, or its form (mean body size by a
 * factor of two, or the commonest plan), differs from `rich` on the same seed, on at least 2 of the 3 seeds.
 * The residual is checked after every step and edit. A probe on seen seeds, not an experiment runner.
 */

import { bodiesOf, JAR_TILE, planOf, pourOutlet } from '../../apps/lab/src/jars/pipe.ts';
import { jarConfig, OUTLET_AMOUNT, OUTLET_EVERY } from '../../apps/lab/src/jars/setup.ts';
import { roam3dPageConfig } from '../../apps/lab/src/softroam3d/worker-protocol.ts';
import { foundRoam3d, roam3dWorldPreset, type Roam3dConfig, type Roam3dWorld } from '../../packages/softroam3d-ref/src/index.ts';
import { R3_PLAN_ORDER, R3_PLANS } from '../../packages/softroam3d-ref/src/plans.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const num = (k: string, d: number): number => (args[k] === undefined ? d : Number(args[k]));
const cond = args.cond ?? 'rich', seed = num('seed', 3), steps = num('steps', 12000), report = num('report', 1000);

interface Cond { cfg: (seed: number) => Roam3dConfig; outletY?: number; noBush?: boolean; note: string }
const rich = (s: number): Roam3dConfig => roam3dPageConfig('tank', s, false, 'both', 'grounds');
const CONDS: Record<string, Cond> = {
  rich: { cfg: rich, note: 'baseline: engulf + sheltered wear, eight feeding grounds' },
  nobush: { cfg: rich, noBush: true, note: 'baseline with no bush founders (their places go to the other four)' },
  lean: { cfg: (s) => jarConfig('lean', s), note: 'snow anywhere, half as often' },
  nosize: { cfg: (s) => roam3dPageConfig('tank', s, false, 'none', 'grounds'), note: 'no size rules' },
  engulf: { cfg: (s) => roam3dPageConfig('tank', s, false, 'engulf', 'grounds'), note: 'engulf only' },
  shelter: { cfg: (s) => roam3dPageConfig('tank', s, false, 'shelter', 'grounds'), note: 'sheltered wear only' },
  kinds: { cfg: (s) => roam3dPageConfig('tank', s, true, 'none', 'grounds'), note: 'shells and mouths, no size rules' },
  kindsshelter: { cfg: (s) => roam3dPageConfig('tank', s, true, 'shelter', 'grounds'), note: 'shells and mouths with sheltered wear' },
  steer: { cfg: (s) => roam3dPageConfig('tank', s, false, 'both', 'grounds', true), note: 'bodies chase as one piece' },
  flow: { cfg: (s) => ({ ...rich(s), flow: 1 / 8 }), note: 'food flows between bonded cells at the most (1/8)' },
  shortlife: { cfg: (s) => ({ ...rich(s), life: 500 }), note: 'cells wear out four times as fast' },
  longlife: { cfg: (s) => ({ ...rich(s), life: 8000 }), note: 'cells wear out four times as slowly' },
  costly: { cfg: (s) => { const c = rich(s); return { ...c, moveCost: c.moveCost * 4, swimCost: c.swimCost * 4 }; }, note: 'moving costs four times as much' },
  still: { cfg: (s) => ({ ...rich(s), thrust: false }), note: 'no cell can thrust' },
  clumpy: { cfg: (s) => { const c = rich(s); return { ...c, patchFood: c.patchFood * 4, patchEvery: c.patchEvery * 4 }; }, note: 'the same food in patches four times as big, a quarter as often' },
  glut: { cfg: (s) => { const c = rich(s); return { ...c, patchEvery: Math.max(1, c.patchEvery >> 1) }; }, note: 'twice the food' },
  outlethigh: { cfg: (s) => jarConfig('outlet', s), outletY: 26, note: 'fed only by an outlet near the top' },
  outletlow: { cfg: (s) => jarConfig('outlet', s), outletY: 6, note: 'fed only by an outlet near the floor' },
};
if (cond === 'list') {
  for (const [k, c] of Object.entries(CONDS)) console.log(`${k}\t${c.note}`);
  Deno.exit(0);
}
const C = CONDS[cond];
if (!C) throw new Error(`unknown --cond ${cond}`);

const founders = roam3dWorldPreset('tank').founders;
let w: Roam3dWorld;
if (C.noBush) {
  // Take the baseline's founders (places, genes) and give each bush founder one of the other four plans in turn.
  const twin = foundRoam3d(C.cfg(seed), { founders });
  const snap = twin.snapshot();
  const c = snap.cells;
  const list = [];
  let k = 0;
  for (let s = 0; s < c.alive.length; s++) {
    if (!c.alive[s]) continue;
    let plan = planOf(snap, s), family = c.fam[s];
    if (family === 5) { family = (k++ % 4) + 1; plan = [...R3_PLANS[R3_PLAN_ORDER[family - 1]]]; }
    list.push({ x: c.x[s], y: c.y[s], z: c.z[s], chase: c.gChase[s], drive: c.gDrive[s], turn: c.gTurn[s], lift: c.gLift[s], plan, family });
  }
  w = foundRoam3d(C.cfg(seed), { founders: 0 });
  w.found(list);
} else w = foundRoam3d(C.cfg(seed), { founders });

const planName = (plan: number[]): string => {
  for (const id of Object.keys(R3_PLANS) as (keyof typeof R3_PLANS)[]) if (R3_PLANS[id].every((e, m) => (e & 0xfff) === (plan[m] & 0xfff))) return id;
  let keep = 0, go = 0;
  for (const e of plan) { const a = e & 15; if (a < 4) keep++; else if (a < 8) go++; }
  return `other(keep ${keep}, go ${go})`;
};

const read = (full: boolean): string => {
  const snap = w.snapshot();
  const c = snap.cells;
  const bodies = bodiesOf(snap);
  let cells = 0, in3 = 0, largest = 0;
  const fam: Record<number, number> = {};
  const g = [0, 0, 0, 0];
  const plans = new Map<string, number>();
  let shells = 0, mouths = 0;
  for (const slots of bodies) {
    cells += slots.length;
    if (slots.length >= 3) in3 += slots.length;
    largest = Math.max(largest, slots.length);
    for (const s of slots) {
      fam[c.fam[s]] = (fam[c.fam[s]] ?? 0) + 1;
      if (!full) continue;
      g[0] += c.gChase[s]; g[1] += c.gDrive[s]; g[2] += c.gTurn[s]; g[3] += c.gLift[s];
      const p = planOf(snap, s);
      const key = p.join(',');
      plans.set(key, (plans.get(key) ?? 0) + 1);
      for (const e of p) { const kind = (e >> 12) & 3; if (kind === 1) shells++; else if (kind === 2) mouths++; }
    }
  }
  const fams = Object.entries(fam).sort((a, b) => b[1] - a[1]);
  const pct = (n: number): string => (cells ? ((100 * n) / cells).toFixed(0) : '0');
  const top = fams.length ? `${fams[0][0]}\t${pct(fams[0][1])}` : '-\t0';
  const head = [w.step, cells, bodies.length, largest, (cells / Math.max(1, bodies.length)).toFixed(1), pct(in3), top].join('\t');
  if (!full) return head;
  const best = [...plans.entries()].sort((a, b) => b[1] - a[1])[0];
  const modal = best ? `${planName(best[0].split(',').map(Number))} ${pct(best[1])}%` : '-';
  const n = Math.max(1, cells);
  return [head, fams.map(([f, k]) => `${f}:${pct(k)}`).join(' '), g.map((v) => (v / n).toFixed(0)).join('/'), modal, plans.size, `${shells}/${mouths}`].join('\t');
};

console.log(`# ${cond} seed ${seed}: ${C.note}`);
console.log('# step\tcells\tbodies\tlargest\tmean size\t% in bodies of 3+\ttop family\ttop %');
console.log(read(false));
for (let t = 1; t <= steps; t++) {
  w.stepOnce();
  if (C.outletY !== undefined && w.step % OUTLET_EVERY === 0) pourOutlet(w, 64 * JAR_TILE, C.outletY * JAR_TILE, OUTLET_AMOUNT);
  if (w.residual() !== 0) throw new Error(`residual ${w.residual()} at step ${t}`);
  if (t % report === 0 && t < steps) console.log(read(false));
}
// FINAL adds: families (family:%), mean chase/drive/turn/lift, commonest plan and its share, distinct plans, shell/mouth plan entries.
console.log(`FINAL\t${cond}\t${seed}\t${read(true)}`);
