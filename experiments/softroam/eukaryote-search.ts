/**
 * Looks for physics in which finished compound cells hold their numbers beside founders (the summit test): each worker climbs from random settings,
 * changing one or two dials (or how the hand-made compound cell trades) at a time and keeping what does no worse. NOTHING HERE EVOLVED and nothing
 * here is a score.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-search.ts --seed 1 --worker 3 --seconds 400 [--fix '{"compost":false}'] [--rival founder|none]
 *
 * Prints a JSON line for each improvement. `held` lines passed: whole compound cells at the end at least the number placed, and founders alone live.
 */
import { dish, type Kind } from './eukaryote-summit.ts';

const compoundOf = (p: Set1): Kind => {
  const f = Math.min(p.hFeed as number, 16 - (p.hLight as number));
  const l = p.hLight as number;
  return {
    host: [f, l, 0, 16 - f - l], ht: [p.hGulp as number, p.hDigest as number, 0, p.hShare as number],
    guests: [{ n: p.nL as number, jobs: [0, 16, 0, 0], t: [0, 15, p.kL as number, 0] }, { n: p.nR as number, jobs: [0, 0, 16, 0], t: [0, 15, p.kR as number, 0] }],
  };
};
const HAND = new Set(['hFeed', 'hLight', 'hGulp', 'hDigest', 'hShare', 'nL', 'nR', 'kL', 'kR']);
/** A settings line of the search as the physics and the hand-made cell. */
export function splitSearch(p: Set1): { physics: Set1; compound: Kind } { return { physics: Object.fromEntries(Object.entries(p).filter(([k]) => !HAND.has(k))), compound: compoundOf(p) }; }
type Set1 = Record<string, unknown>;

if (import.meta.main) {
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const seed = Number(a.seed ?? 1);
const fix = JSON.parse(a.fix ?? '{}');
const more = JSON.parse(a.more ?? '{}') as Record<string, unknown[]>;
let state = (Number(a.worker ?? 1) * 7919 + 17) >>> 0;
const rnd = () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const STEPS = Number(a.steps ?? 10000);
const EACH = Number(a.each ?? 80);
const founder: Kind = { host: [4, 4, 4, 4], ht: [1, 15, 0, 0], guests: [] };
const DIALS: Record<string, unknown[]> = {
  size: [96], day: [400, 1000, 2000, 3000, 5000], compost: [true, false], patchEvery: [5, 10, 20], patchFood: [200, 500, 1000], matter: [100000, 200000, 300000], foodSpread: [0.05, 0.2, 0.5, 0.9], bite: [8, 16, 24, 40, 60], birthStore: [15, 30, 60], minStore: [3, 5, 8], life: [500, 1000],
  leakCell: [0.03, 0.06, 0.1, 0.2, 0.3, 0.4], moveCost: [0, 0.02, 0.05], jobRecover: [0.4, 0.6, 0.8, 0.95], jobRecoverMax: [undefined, 1, 2, 4], jobLight: [1, 2, 4, 8], jobLightTile: [4, 16, 64], jobLightK: [5000, 10000, 20000, 40000],
  jobMix: [4, 8, 12, 16], jobSwim: [2, 4, 8, 16], room: [8, 12, 16, 24, 32], carry: [0, 0.01], leakMax: [1, 2, 4], shareMax: [1, 2, 4], seep: [undefined, true], digestMax: [4, 8],
  // The hand-made cell.
  hFeed: [2, 4, 6, 8, 10, 12, 14], hLight: [0, 0, 4], hGulp: [1, 4, 8, 12], hDigest: [0, 2, 4, 5, 6, 7], hShare: [0, 3, 5, 7, 9, 12], nL: [2, 4, 6, 8], nR: [2, 4, 6], kL: [0, 3, 5, 7, 9, 12], kR: [0, 5, 7, 9, 11, 13, 15],
  ...more,
};
const draw = (k: string): unknown => DIALS[k][Math.floor(rnd() * DIALS[k].length)];
const keys = Object.keys(DIALS);

const physicsOf = (p: Set1): Set1 => ({ ...splitSearch(p).physics, ...fix }); // jobRecoverMax and the preset's jobRecoverRate exclude each other: to search again, first take jobRecoverRate out of INNER_WORLD
function test(p: Set1): { score: number; mean: number; row: unknown } {
  if ((p.nL as number) + (p.nR as number) > (p.room as number)) return { score: -1, mean: 0, row: null };
  const kinds = a.rival === 'none' ? [compoundOf(p)] : [founder, compoundOf(p)];
  const { w, count, placed } = dish(seed, kinds, EACH, physicsOf(p));
  if (placed.at(-1)! < EACH) return { score: -1, mean: 0, row: null };
  let score = 0;
  let sum = 0;
  let n = 0;
  for (let s = 1; s <= STEPS; s++) {
    w.stepOnce();
    if (s % 250 !== 0) continue;
    const r = count().at(-1)!;
    score += Math.log2(1 + Math.min(r.whole, 200)) + 0.05 * Math.log2(1 + r.guests);
    if (r.whole === 0 && r.guests === 0) break;
    if (s > STEPS * 0.8) { sum += r.whole; n++; }
  }
  if (w.census().residual !== 0) throw new Error('residual');
  return { score: score / (STEPS / 250), mean: n ? sum / n : 0, row: count() };
}
const end = performance.now() + Number(a.seconds ?? 300) * 1000;
let tries = 0;
let top = 0;
while (performance.now() < end) {
  let cur: Set1 = a.from ? JSON.parse(a.from) : Object.fromEntries(keys.map((k) => [k, draw(k)]));
  let got = test(cur);
  let stale = 0;
  while (performance.now() < end && stale < 60) {
    const next = { ...cur };
    for (let i = rnd() < 0.5 ? 1 : rnd() < 0.6 ? 2 : 4; i > 0; i--) { const k = keys[Math.floor(rnd() * keys.length)]; next[k] = draw(k); }
    const t = test(next);
    tries++;
    if (t.score < got.score) { stale++; continue; }
    const better = t.score > got.score + 0.02;
    cur = next;
    got = t;
    if (!better) { stale++; continue; }
    stale = 0;
    if (t.score <= top) continue;
    top = t.score;
    let live = -1;
    if (t.mean >= EACH && a.rival !== 'none') { const alone = dish(seed, [founder], 2 * EACH, physicsOf(cur)); alone.w.advance(STEPS); live = alone.count()[0].outer; }
    console.log(JSON.stringify({ [t.mean >= EACH ? 'held' : 'near']: +t.mean.toFixed(0), score: +t.score.toFixed(2), alone: live, at: t.row, p: cur }));
  }
}
console.log(JSON.stringify({ tries, top }));
}
