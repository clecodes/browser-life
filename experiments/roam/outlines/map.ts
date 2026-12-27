/**
 * What a roam plan can turn into: every plan one and two copy errors away, each grown alone (docs/roam-outlines-2026-12-24/NOTE.md).
 *
 *   deno run -A --no-lock experiments/roam/outlines/map.ts --root founder|ladder --out dir [--evolved v5-long.out.json]
 *
 * No evolution runs here. Growing alone is `alone` from the rung 4 climb: fed everywhere, never moving, daughters taken
 * away. Plans whose working parts are the same (`planKey`) grow the same body, so each working part is grown once.
 */
import { alone, art, type Cells, type Form, planKey, sameForm, type Setting } from '../climb/lib.ts';
import { ROAM_PLANS } from '../../../apps/lab/src/roam/view.ts';
import { roamHash } from '../../../apps/lab/src/roam/kernel.ts';
import { neighbours } from './plans.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const LADDER = Array(16).fill('##').join('/');
/** The growth part of the climb's best world (c3t02): only its size limit matters to a body grown alone. */
const setting = (seed: number): Setting => ({ start: 'grown-blocks', overrides: { maxBody: 32, seed } });
const known = new Map<string, Form>();
const grow = (p: readonly number[], seed = 1): Form => {
  const k = `${seed} ${planKey(p)}`;
  let f = known.get(k);
  if (!f) known.set(k, (f = alone(setting(seed), p)));
  return f;
};

const founder = [...ROAM_PLANS.block];
let root = founder;
if (args.root === 'ladder') {
  const hit = neighbours(founder).find((p) => { const a = art(grow(p).cells); return a === LADDER || a === `${'#'.repeat(16)}/${'#'.repeat(16)}`; });
  if (!hit) throw new Error('no ladder one error from the founder');
  root = hit;
} else if (args.root !== 'founder') throw new Error('--root founder or ladder');

/** Copy errors pick one of 16 modes, then one of 3 fields, then one of that field's other values. */
const chance = (k: number): number => 1 / (16 * 3 * (k % 38 < 8 ? 8 : 15));

interface Outline { art: string; cells: Cells; plans: number; chance: number; fertile: boolean; capped: boolean; settled: boolean; steady: boolean; plan: number[] }
/** `plans` counts working parts; `chance` is the share of random errors (or pairs of errors) that grow it. */
function wall(ring: Map<string, { plan: number[]; chance: number }>): Outline[] {
  const out = new Map<string, Outline>();
  for (const { plan, chance } of ring.values()) {
    const f = grow(plan);
    const fertile = f.released > 0;
    const k = `${art(f.cells)} ${fertile}`;
    const o = out.get(k);
    if (!o) out.set(k, { art: art(f.cells), cells: f.cells, plans: 1, chance, fertile, capped: f.capped, settled: f.settled, steady: true, plan });
    else { o.plans++; o.chance += chance; o.capped &&= f.capped; o.settled &&= f.settled; }
  }
  // Does the outline hold when cells that are ready together take their turns in another order?
  for (const o of out.values()) o.steady = [2, 3].every((s) => art(grow(o.plan, s).cells) === o.art);
  return [...out.values()].sort((a, b) => b.chance - a.chance);
}
const add = (m: Map<string, { plan: number[]; chance: number }>, plan: number[], c: number) => {
  const k = planKey(plan);
  const v = m.get(k);
  if (v) v.chance += c; else m.set(k, { plan, chance: c });
};
const one = new Map<string, { plan: number[]; chance: number }>();
const two = new Map<string, { plan: number[]; chance: number }>();
neighbours(root).forEach((p, i) => {
  add(one, p, chance(i));
  neighbours(p).forEach((q, j) => add(two, q, chance(i) * chance(j)));
});
const ring1 = wall(one);
const ring2 = wall(two);

/** Outlines grouped greedily, commonest first: one joins a group when more than three quarters of its cells match the group's first. */
function kinds(list: Outline[]): Outline[] {
  const heads: Outline[] = [];
  for (const o of list) if (!heads.some((h) => sameForm(h.cells, o.cells))) heads.push(o);
  return heads;
}
/** Lines of errors in which every step must still let daughters go, as any real line of descent must; nothing else is asked. */
const WALKS = 60, MARKS = [1, 2, 3, 5, 10, 20, 40];
const seen = new Map<number, Outline[]>(MARKS.map((m) => [m, []]));
for (let w = 0; w < WALKS; w++) {
  let p = root;
  for (let s = 1, tries = 0; s <= MARKS.at(-1)!;) {
    const h = roamHash(w, s, tries++, 91);
    const field = (h >>> 8) % 3;
    const at = 38 * (h & 15) + (field === 0 ? (h >>> 16) % 8 : 8 + (field - 1) * 15 + ((h >>> 16) % 15));
    const q = neighbours(p)[at];
    const f = grow(q);
    if (f.released === 0) continue;
    p = q;
    if (seen.has(s)) seen.get(s)!.push({ art: art(f.cells), cells: f.cells, plans: 1, chance: 0, fertile: true, capped: f.capped, settled: f.settled, steady: true, plan: p });
    s++;
  }
}
const walks = MARKS.map((m) => {
  const l = seen.get(m)!;
  return { errors: m, walks: l.length, outlines: new Set(l.map((o) => o.art)).size, kinds: kinds(l).length, uncapped: l.filter((o) => !o.capped).length, sizes: l.map((o) => o.cells.length).sort((a, b) => a - b), examples: l.map((o) => o.art) };
});

/** Forms that took hold in the climb's best world: is each on the map, exactly, or as the same kind? */
const evolved: { seed: number; art: string; why: string; exact1: boolean; exact2: boolean; kind1: boolean; kind2: boolean }[] = [];
if (args.evolved) {
  const j = JSON.parse(await Deno.readTextFile(args.evolved));
  const met = new Set<string>();
  for (const s of j.rows[0].seeds) for (const f of s.forms) {
    if (f.why !== 'INVENTION') continue;
    const g = grow(f.plan);
    const a = art(g.cells);
    if (met.has(`${s.seed} ${a}`)) continue;
    met.add(`${s.seed} ${a}`);
    const live1 = ring1.filter((o) => o.fertile), live2 = ring2.filter((o) => o.fertile);
    evolved.push({ seed: s.seed, art: a, why: f.why, exact1: live1.some((o) => o.art === a), exact2: live2.some((o) => o.art === a), kind1: live1.some((o) => sameForm(o.cells, g.cells)), kind2: live2.some((o) => sameForm(o.cells, g.cells)) });
  }
}

const rootForm = grow(root);
const strip = (l: Outline[]) => l.map(({ cells, ...o }) => ({ ...o, size: cells.length }));
const sum = (l: Outline[]) => {
  const live = l.filter((o) => o.fertile);
  const p = (f: (o: Outline) => boolean) => +l.filter(f).reduce((a, o) => a + o.chance, 0).toFixed(4);
  return {
    outlines: l.length, fertile: live.length, fertileUncapped: live.filter((o) => !o.capped).length, unsettled: l.filter((o) => !o.settled).length,
    steadyFertile: live.filter((o) => o.steady).length, steadyFertileUncapped: live.filter((o) => o.steady && !o.capped).length, kindsSteadyUncapped: kinds(live.filter((o) => o.steady && !o.capped)).length,
    kindsFertile: kinds(live).length, kindsFertileUncapped: kinds(live.filter((o) => !o.capped)).length,
    unchanged: p((o) => o.fertile && o.art === art(rootForm.cells)), sterile: p((o) => !o.fertile), newFertile: p((o) => o.fertile && o.art !== art(rootForm.cells)),
    newKindFertile: p((o) => o.fertile && !sameForm(o.cells, rootForm.cells)),
    total: p(() => true),
  };
};
const data = {
  root: args.root, plan: root, art: art(rootForm.cells), errors: 608, parts1: one.size, parts2: two.size,
  one: sum(ring1), two: sum(ring2),
  /** How often a two-error outline that can breed is the same kind as some one-error outline: what a match by luck looks like. */
  matchByLuck: (() => { const near = ring1.filter((o) => o.fertile); const l = ring2.filter((o) => o.fertile && !near.some((q) => q.art === o.art)); const all = l.filter((o) => near.some((q) => sameForm(q.cells, o.cells))).length; const small = l.filter((o) => o.cells.length <= 14); return { of: l.length, match: all, ofSmall: small.length, matchSmall: small.filter((o) => near.some((q) => sameForm(q.cells, o.cells))).length }; })(),
  walks, evolved, ring1: strip(ring1), ring2: strip(ring2), kinds2: kinds(ring2.filter((o) => o.fertile)).map((o) => o.art),
};
await Deno.mkdir(args.out, { recursive: true });
await Deno.writeTextFile(`${args.out}/${args.root}.json`, JSON.stringify(data));
const { ring1: _a, ring2: _b, kinds2: _c, walks: w, ...show } = data;
console.log(JSON.stringify(show, null, 1));
for (const x of w) console.log(x.errors, 'errors:', x.outlines, 'outlines,', x.kinds, 'kinds,', x.uncapped, 'of', x.walks, 'stop by themselves; median size', x.sizes[x.sizes.length >> 1]);
