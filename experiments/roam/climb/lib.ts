/**
 * The score for the rung 4 climb (docs/hill-climb-rung4-2026-12-23.md): did a roam world invent forms nobody drew?
 *
 * One run starts from a single planted plan. Plans that hold a real share of the cells are walked back to the founder,
 * each is grown alone, and the ones whose outline is new are tested for spreading from rare among the form before them
 * (that test is a separate job, see drive.ts). Nothing here changes a world's rules.
 */

import { defaultRoamConfig, PLAN_MODES, PLAN_REST, type RoamConfig, roamHash, RoamWorld } from '../../../apps/lab/src/roam/kernel.ts';
import { foundRoam, ROAM_PLANS, ROAM_STARTS, ROAM_TYPES, roamConfig, type RoamOptions, roamShapes } from '../../../apps/lab/src/roam/view.ts';

export type Setting = Omit<RoamOptions, 'seed'>;
export type Cells = number[][];

/** A plan's working part: the modes reachable from 0, renumbered in the order they are met, idle fields blanked. */
export function planKey(plan: ArrayLike<number>): string {
  const at = new Map<number, number>([[0, 0]]);
  const todo = [0];
  const id = (m: number) => { if (!at.has(m)) { at.set(m, at.size); todo.push(m); } return at.get(m)!; };
  const out: string[] = [];
  for (let q = 0; q < todo.length; q++) {
    const e = plan[todo[q]];
    const act = e & 15;
    if (act >= PLAN_REST) { out.push('r'); continue; }
    const high = e >>> 12;
    out.push(act < 4 ? `${act}.${id((e >>> 4) & 15)}.${id((e >>> 8) & 15)}.${high}` : `${act}.-.${id((e >>> 8) & 15)}.${high}`);
  }
  return out.join(' ');
}

const pose = (cells: Cells, sym: number): Cells => {
  const pts = cells.map(([x, y]) => {
    let a = sym & 4 ? -x : x;
    let b = y;
    for (let t = 0; t < (sym & 3); t++) [a, b] = [-b, a];
    return [a, b];
  });
  const mx = Math.min(...pts.map((p) => p[0]));
  const my = Math.min(...pts.map((p) => p[1]));
  return pts.map(([a, b]) => [a - mx, b - my]);
};

/** The share of cells two outlines have in common (shared / either) at the best turn, flip and slide. */
export function overlap(a: Cells, b: Cells): number {
  let best = 0;
  const has = new Set(a.map(([x, y]) => x * 4096 + y));
  for (let sym = 0; sym < 8; sym++) {
    const p = pose(b, sym);
    const votes = new Map<number, number>();
    for (const k of has) for (const [x, y] of p) {
      const d = (((k - (k % 4096)) / 4096) - x + 2048) * 8192 + ((k % 4096) - y + 2048);
      const v = (votes.get(d) ?? 0) + 1;
      votes.set(d, v);
      if (v > best) best = v;
    }
  }
  return best / (a.length + b.length - best);
}

/** An outline with every repeated run of rows or columns written once, in one standard pose. */
export function unit(cells: Cells): string {
  const forms: string[] = [];
  for (let sym = 0; sym < 8; sym++) {
    const p = pose(cells, sym);
    const w = 1 + Math.max(...p.map((c) => c[0]));
    const h = 1 + Math.max(...p.map((c) => c[1]));
    let rows = Array.from({ length: h }, () => Array<string>(w).fill('.'));
    for (const [x, y] of p) rows[y][x] = '#';
    const squash = (m: string[][]): string[][] => {
      const s = m.map((r) => r.join(''));
      for (let again = true; again;) {
        again = false;
        for (let q = 1; 2 * q <= s.length && !again; q++) for (let i = 0; i + 2 * q <= s.length; i++) {
          if (s.slice(i, i + q).join() === s.slice(i + q, i + 2 * q).join()) { s.splice(i + q, q); again = true; break; }
        }
      }
      return s.map((r) => r.split(''));
    };
    const flip = (m: string[][]) => m[0].map((_, i) => m.map((r) => r[i]));
    for (let last = ''; last !== rows.join('/');) { last = rows.join('/'); rows = flip(squash(flip(squash(rows)))); }
    forms.push(rows.map((r) => r.join('')).join('/'));
  }
  return forms.sort()[0];
}

export const art = (cells: Cells): string => {
  const w = 1 + Math.max(...cells.map((c) => c[0]));
  const h = 1 + Math.max(...cells.map((c) => c[1]));
  const g = Array.from({ length: h }, () => Array<string>(w).fill('.'));
  for (const [x, y] of cells) g[y][x] = '#';
  return g.map((r) => r.join('')).join('/');
};

/** `capped`: it only stopped growing at the size limit. */
export interface Form { cells: Cells; released: number; settled: boolean; capped: boolean }

/** Most cells a plan is grown to alone; also how far apart two plans that never stop are compared. */
const ALONE_MAX = 64;
const FED = 50;

/**
 * Grow one founder of a plan by itself, fed everywhere and never moving, every body it lets go taken away. A body that
 * ends exactly at the limit is grown again with room for one more cell: only if it takes it did the limit stop it.
 */
export function alone(s: Setting, plan: ArrayLike<number>): Form {
  const max = Math.min(ALONE_MAX, s.overrides?.maxBody ?? 32);
  const f = growAlone(s, plan, max);
  return { ...f, capped: f.cells.length >= max && growAlone(s, plan, max + 1).cells.length > max };
}

function growAlone(s: Setting, plan: ArrayLike<number>, maxBody: number): Omit<Form, 'capped'> {
  const base: RoamConfig = { ...roamConfig({ ...s, seed: 1, size: undefined }) };
  // Bodies of a seeping world grow by other rules and breed by breaking, and kinds change what a plan may say.
  if (base.flow !== undefined || base.kinds) throw new Error('the score is only right for worlds without flow or kinds');
  for (const k of ['drain', 'ahead', 'openBite', 'seal', 'flow', 'life', 'compost', 'kinds', 'crack', 'toughness', 'shellBite', 'shellLeak'] as const) delete base[k];
  const cfg: RoamConfig = { ...base, size: 80, matter: 1_000_000, patchFood: 1_000_000, startPatches: 0, bite: FED, birthStore: defaultRoamConfig().birthStore, mut: 0, planMut: 0, leakSide: 0, leakCell: 0, moveMax: 0, moveCost: 0, scentIters: 0, maxBody };
  const w = new RoamWorld(cfg);
  if (!w.found(40 * 80 + 40, [0, 0, -512, 0, 0], 1, undefined, w.addPlan(plan))) throw new Error('founder not placed');
  const bodyOf = new Int32Array(w.n);
  let last = '';
  let quiet = 0;
  let steps = 0;
  for (; steps < 3000 && quiet < 40; steps++) {
    for (let i = 0; i < w.n; i++) { const add = FED - w.food[i]; if (add > 0 && w.reservoir >= add) { w.food[i] += add; w.reservoir -= add; } }
    w.stepOnce();
    w.bodySizes(bodyOf);
    let mine = 0;
    for (let i = 0; i < w.n; i++) if (w.cid[i] === 1) mine = bodyOf[i];
    let now = '';
    for (let i = 0; i < w.n; i++) {
      if (!w.alive[i]) continue;
      if (bodyOf[i] === mine) { now += `${i}:${w.mode[i]} `; continue; }
      w.reservoir += w.store[i];
      w.alive[i] = 0; w.store[i] = 0; w.cid[i] = 0; w.pid[i] = 0; w.mode[i] = 0; w.orient[i] = 0; w.grew[i] = 0; w.fam[i] = 0; w.heading[i] = 0; w.since[i] = 0; w.made[i] = 0; w.mom[i] = 0;
    }
    quiet = now === last ? quiet + 1 : 0;
    last = now;
  }
  if (w.census().residual !== 0) throw new Error('matter not conserved while growing alone');
  const cells = roamShapes(w, 1).shapes[0].cells;
  return { cells, released: w.releases, settled: quiet >= 40 };
}

const PLANTED = ['line', 'plate', 'cross', 'block', 'speck', 'bush'] as const;
export const plantedForms = (s: Setting) => PLANTED.map((name) => ({ name, ...alone(s, ROAM_PLANS[name]) }));

/** At least this share of cells must differ for two outlines to count as different kinds. */
const SAME_OVER = 0.75;
export const sameForm = (a: Cells, b: Cells) => overlap(a, b) > SAME_OVER;

export interface Link { plan: number[]; key: string; share: number; from: number; size: number; form: Form }
export interface RunResult {
  seed: number; steps: number; cells: number; bodies: number; largest: number; plansEver: number; plansAlive: number; deaths: number; genes: number[];
  founder: { plan: number[]; form: Form };
  /** Each line of descent that ends in a plan with a real share: its shared-in plans, oldest first (founder left out). */
  lines: Link[][];
}

const SHARE = 0.1;
const SETTLE = 10_000;
const EVERY = 2500;

/** One run, with every plan that ever held a tenth of the cells after the founding rush, in its line of descent. */
export function run(s: Setting, seed: number, steps: number, inert = false): RunResult {
  const start = s.start ?? 'chasers';
  if (ROAM_STARTS[start].length !== 1) throw new Error('the score needs a single founder type');
  const w = foundRoam({ ...s, seed });
  // The noise-floor arm: plans are copied with errors as usual, but every body grows by the founder's plan.
  const written: Uint16Array[] = [...w.plans];
  if (inert) {
    // Copying sees the plans as written; growing sees the founder's plan under every number.
    const inside = w as unknown as { plans: Uint16Array[]; copyPlan(c: number, rate: number): number };
    const shown = inside.plans;
    const copy = inside.copyPlan.bind(w);
    inside.copyPlan = (c, rate) => {
      inside.plans = written;
      const id = copy(c, rate);
      inside.plans = shown;
      while (shown.length < written.length) shown.push(shown[1]);
      return id;
    };
  }
  const planOf = (id: number) => (inert ? written[id] : w.plans[id]);
  const keys = new Map<number, string>();
  const keyOf = (id: number) => { let k = keys.get(id); if (k === undefined) keys.set(id, (k = planKey(planOf(id)))); return k; };
  const best = new Map<string, { id: number; share: number; from: number; size: number }>();
  const bodyOf = new Int32Array(w.n);
  while (w.step < steps) {
    w.advance(Math.min(EVERY, steps - w.step));
    if (w.step < SETTLE) continue;
    const sizes = w.bodySizes(bodyOf);
    const count = new Map<string, { n: number; ids: Map<number, number>; bodies: Map<number, number> }>();
    let cells = 0;
    for (let i = 0; i < w.n; i++) {
      if (!w.alive[i]) continue;
      cells++;
      const k = keyOf(w.pid[i]);
      let c = count.get(k);
      if (!c) count.set(k, (c = { n: 0, ids: new Map(), bodies: new Map() }));
      c.n++;
      c.ids.set(w.pid[i], (c.ids.get(w.pid[i]) ?? 0) + 1);
      const z = sizes[bodyOf[i] - 1];
      c.bodies.set(z, (c.bodies.get(z) ?? 0) + 1);
    }
    if (cells === 0) break;
    for (const [k, c] of count) {
      const share = c.n / cells;
      if (share < SHARE) continue;
      const was = best.get(k);
      const size = Math.max(was?.size ?? 0, ...c.bodies.keys());
      if (was && was.share >= share) { was.size = size; continue; }
      // Stood for by the plan number holding most of it at its peak.
      const id = [...c.ids].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      best.set(k, { id, share, from: was?.from ?? w.step, size });
    }
  }
  const c = w.census();
  if (c.residual !== 0) throw new Error('matter not conserved');
  const forms = new Map<string, Form>();
  const formOf = (id: number) => { const k = keyOf(id); let f = forms.get(k); if (!f) forms.set(k, (f = alone(s, planOf(id)))); return f; };
  const founderKey = keyOf(1);
  const lines: Link[][] = [];
  const used = new Set<string>();
  for (const [key, b] of [...best].sort((x, y) => y[1].from - x[1].from || y[1].share - x[1].share)) {
    if (key === founderKey || used.has(key)) continue;
    const line: Link[] = [];
    const met = new Set<string>([founderKey]);
    for (let id = b.id; id !== 0; id = w.planParent[id]) {
      const k = keyOf(id);
      const q = best.get(k);
      if (!q || met.has(k)) continue;
      met.add(k);
      used.add(k);
      line.unshift({ plan: [...planOf(id)], key: k, share: q.share, from: q.from, size: q.size, form: formOf(id) });
    }
    if (line.length > 0) lines.push(line);
  }
  return { seed, steps: w.step, cells: c.cells, bodies: c.bodies, largest: c.largest, plansEver: w.plans.length - 1, plansAlive: new Set([...best.keys()]).size, deaths: c.bodyDeaths, genes: c.genes, founder: { plan: [...planOf(1)], form: formOf(1) }, lines };
}

/** The invader is handed out until its grown bodies hold this share of the cells. */
const RARE = 0.05;

/**
 * Spreading from rare. The resident's world runs to `SETTLE` with copy errors off; then every second new body is handed
 * the invader's plan as it is let go, until bodies that grew from it hold a twentieth of the cells (most new bodies die,
 * so a handful would test luck), for 8,000 steps at most. Returns the invader's share of cells then and 30,000 steps
 * later. With the resident's own plan as the invader this is the sham every invader is judged against. Every body has
 * the founder type's movement genes, so only the plans differ.
 */
export function invade(s: Setting, resident: number[], invader: number[], seed: number, salt = 0): { share: number; start: number; given: number; cells: number } {
  const type = ROAM_STARTS[s.start ?? 'chasers'][0];
  const w = new RoamWorld({ ...roamConfig({ ...s, seed }), mut: 0, planMut: 0 });
  const home = w.addPlan(resident);
  const guest = w.addPlan(invader);
  const founders = Math.round((48 * w.n) / (128 * 128));
  for (let tries = 0, placed = 0; placed < founders && tries < 20 * w.n; tries++) if (w.found(roamHash(seed, 0, tries, 41) % w.n, ROAM_TYPES[type].genes, 1, undefined, home)) placed++;
  w.advance(SETTLE);
  const shareOf = (grown: boolean) => {
    let mine = 0;
    let cells = 0;
    for (let i = 0; i < w.n; i++) if (w.alive[i]) { cells++; if (w.pid[i] === guest && (!grown || w.grew[i])) mine++; }
    return { share: cells ? mine / cells : 0, cells };
  };
  let given = 0;
  let start = 0;
  for (let t = 0; t < 8000 && start < RARE; t++) {
    w.stepOnce();
    // A body let go in the step just taken is one cell that has never divided.
    for (let i = 0; i < w.n; i++) {
      if (!w.alive[i] || w.grew[i] !== 0 || w.pid[i] !== home || w.since[i] !== w.step - 1) continue;
      if (roamHash(seed ^ 0x5bd1e995, salt, w.cid[i], 77) % 2 === 0) { w.pid[i] = guest; given++; }
    }
    if (t % 50 === 49) start = shareOf(true).share;
  }
  w.advance(30_000);
  if (w.census().residual !== 0) throw new Error('matter not conserved');
  return { ...shareOf(false), start, given };
}

/** Of `n` single copy errors made to the founder plan, how many grow a different kind of outline and still let go. */
export function supply(s: Setting, n: number): { different: number; fertile: number; both: number; n: number; examples: string[] } {
  const type = ROAM_STARTS[s.start ?? 'chasers'][0];
  const base = [...(ROAM_TYPES[type] as { plan: readonly number[] }).plan];
  const w = foundRoam({ ...s, seed: 1, founders: 1, planMut: 1, mut: 0 });
  const mutate = (w as unknown as { copyPlan(c: number, rate: number): number });
  const at = w.alive.indexOf(1);
  const founder = w.pid[at];
  const own = alone(s, base);
  let different = 0, fertile = 0, both = 0;
  const examples = new Set<string>();
  for (let k = 0; k < n; k++) {
    w.step = k + 1;
    w.pid[at] = founder;
    const id = mutate.copyPlan(at, 65536);
    const f = alone(s, w.plans[id]);
    const d = !sameForm(f.cells, own.cells);
    if (d) different++;
    if (f.released > 0) fertile++;
    // One that only stops at the size limit does not count: the limit is ours.
    if (d && f.released > 0 && !f.capped) { both++; examples.add(art(f.cells)); }
  }
  return { different, fertile, both, n, examples: [...examples].slice(0, 40) };
}
