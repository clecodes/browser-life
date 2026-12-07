/**
 * Helper, not used by the dynamics: how the chemistry and the founder were chosen, and what the chemistry holds.
 * Everything here runs a small closed 4 x 4 world with the model's rules, so "viable" means viable under the real
 * rates, not formally closed. Deterministic.
 *
 * 1. `perturb`: from a settled set, add a few molecules of one absent kind to every well (as a rare uncatalysed
 *    event would, but everywhere at once), let it settle with novelty off, and see whether the world ends in a
 *    different set that holds free food lower. Each distinct result is another viable set one step away; repeating
 *    from a result gives the depth of the ladder. Started from bare food it lists the sets that one kind can light.
 * 2. `settleFounder`: the weakest of those (highest free food). It is a nomut fixed point: it keeps itself going
 *    with no help, and the model plants its settled composition.
 * 3. `roles`: for a settled composition, which kinds are made by the set and help make it (core), and which are made
 *    by it and make nothing it needs (parasites).
 *
 * The chemistry seed in chem.ts was picked by running these over many seeds (see experiments/replicators/sets.md).
 */
import { type Chemistry, FOOD_KINDS, LEN, NK, ONES, kindName } from './chem.ts';
import { FOOD_PER_WELL, World } from './world.ts';

const SIDE = 4;

export interface Settled { world: World; frac: number[]; food: number; poly: number; key: string }

function world(chem: Chemistry, seed: number, novelty: boolean, from?: World): World {
  const w = new World(seed, chem, { W: SIDE, H: SIDE, novelty, marks: 0, markNovelty: false });
  if (from) w.n.set(from.n); else w.fillFood();
  return w;
}
const run = (w: World, steps: number) => { for (let i = 0; i < steps; i++) w.step(); return w; };

/** Polymer mass fraction per kind, free food units per well, polymer units per well, and a key of kinds >= 10%. */
export function composition(w: World): Settled {
  const m = new Array<number>(NK).fill(0); let food = 0, poly = 0;
  for (let i = 0; i < w.N; i++) for (let k = 0; k < NK; k++) { const u = w.n[i * NK + k] * LEN[k]; if (k < FOOD_KINDS) food += u; else { m[k] += u; poly += u; } }
  const frac = m.map((x) => (poly ? x / poly : 0));
  const key = frac.map((f, k) => (f >= 0.1 ? kindName(k) : '')).filter(Boolean).join(' ');
  return { world: w, frac, food: food / w.N, poly: poly / w.N, key };
}
const dist = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0);

/** A sea of food with nothing in it, as a Settled base for `perturb`. */
export function bareFood(chem: Chemistry): Settled { return composition(world(chem, 1, false)); }

/** The founder: of the sets that one kind added to bare food falls into, the weakest (highest free food). */
export function settleFounder(chem: Chemistry): Settled | null {
  const hits = perturb(chem, bareFood(chem));
  return hits.length ? hits[0].result : null;
}

export interface Hit { added: number; result: Settled }
/** One-kind perturbations of a settled set that end in a different set with lower free food. */
export function perturb(chem: Chemistry, base: Settled, count = 8, settle = 3000): Hit[] {
  const hits = new Map<string, Hit>();
  for (let k = FOOD_KINDS; k < NK; k++) {
    if (base.frac[k] > 0.005) continue;
    const w = world(chem, 30 + k, false, base.world);
    for (let i = 0; i < w.N; i++) {
      const b = i * NK, z = (LEN[k] - ONES[k]) * count, o = ONES[k] * count;
      if (w.n[b] >= z && w.n[b + 1] >= o) { w.n[b] -= z; w.n[b + 1] -= o; w.n[b + k] += count; }
    }
    const r = composition(run(w, settle));
    if (dist(r.frac, base.frac) > 0.4 && r.food < base.food - 0.03 * FOOD_PER_WELL) {
      const prev = hits.get(r.key);
      if (!prev || prev.result.food > r.food) hits.set(r.key, { added: k, result: r });
    }
  }
  return [...hits.values()].sort((a, b) => b.result.food - a.result.food);
}

/** Roles of the kinds holding at least `min` of a settled set's polymer mass. */
export function roles(chem: Chemistry, s: Settled, min = 0.02): { core: string[]; parasites: string[] } {
  const present = (k: number) => k < FOOD_KINDS || s.frac[k] >= min;
  const made = new Uint8Array(NK), helps = new Uint8Array(NK);
  for (let c = FOOD_KINDS; c < NK; c++) {
    if (!present(c)) continue;
    for (let r = chem.joinStart[c]; r < chem.joinStart[c + 1]; r++) {
      const a = chem.join[r * 4], b = chem.join[r * 4 + 1], p = chem.join[r * 4 + 2];
      if (present(a) && present(b) && present(p)) { made[p] = 1; helps[c] = 1; }
    }
    for (let r = chem.cutStart[c]; r < chem.cutStart[c + 1]; r++) {
      const x = chem.cut[r * 4], a = chem.cut[r * 4 + 1], b = chem.cut[r * 4 + 2];
      if (present(x)) for (const p of [a, b]) if (p >= FOOD_KINDS && present(p)) { made[p] = 1; helps[c] = 1; }
    }
  }
  const core: string[] = [], parasites: string[] = [];
  for (let k = FOOD_KINDS; k < NK; k++) if (s.frac[k] >= min) {
    if (made[k] && helps[k]) core.push(kindName(k)); else if (made[k]) parasites.push(kindName(k));
  }
  return { core, parasites };
}
