/** Local refills. All arms use the two development seeds and the existing interruption world. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { patchRadiusAt, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { explore } from './steering.ts';
import { chains, pedigree } from './steering-retention-score.ts';
import { continuity } from './steering-patches-score.ts';
import { carried } from './steering-memory.ts';
import { mute } from './steering-interruptions.ts';
import { tileOf } from './steering-two-meals.ts';

export const folder = 'runs/softroam/refills/';
export const read = (name: string) => JSON.parse(readFileSync(folder + name + '.json', 'utf8'));
export const save = (name: string, data: unknown) =>
  writeFileSync(folder + name + '.json', JSON.stringify(data) + '\n');
export const jobs = [0, 20, 60, 160, -20, -60, -160].flatMap((gap) => [1, 2].map((seed) => ({ seed, gap })));
export type Job = typeof jobs[number];
export const key = ({ seed, gap }: Job) => 's' + seed + (gap < 0 ? '-away' : '-local') + Math.abs(gap);
export const rule = (gap: number) => gap ? { interval: Math.abs(gap), scatter: gap < 0 } : undefined;
export const tile = (x: number, y: number) => (x & 63) + 64 * (y & 63);
export const disk = (
  x: number,
  y: number,
) => [tile(x, y), tile(x + 1, y), tile(x - 1, y), tile(x, y + 1), tile(x, y - 1)];
type Site = { step: number; x: number; y: number; radius: number };
export type Local = { site: number; id: number; child: number; step: number; amount: number; tile: number };
export function run({ seed, gap }: Job) {
  const deaths: [number, number, number][] = [], sites: Site[] = [], local: Local[] = [];
  const last = new Int32Array(4096).fill(-1);
  const portions: SoftRoamWorld['events']['portions'] = [];
  let initial = 0, prepaid = 0, delivered = 0;
  const observe = (w: SoftRoamWorld) => {
    if (!w.step) initial = w.digest();
    for (const d of w.events.deaths) deaths.push([d.cid, w.step, d.store]);
    // The bite happens before this step's deliveries. A newly funded site cannot explain the same step's birth.
    w.events.births.forEach((c, j) => {
      const id = w.events.birthParents[j], slot = w.cid.findIndex((x, i) => x === id && !!w.alive[i]);
      if (slot < 0) throw Error('lost parent');
      const at = tileOf(w, slot), site = last[at], amount = w.ateFromGround(slot);
      if (site >= 0 && amount && w.step - sites[site].step <= 640) {
        local.push({ site, id, child: w.cid[c], step: w.step, amount, tile: at });
      }
    });
    for (const { x, y } of w.events.patches) {
      const radius = patchRadiusAt(w.cfg.patchCycle!, w.step - 1);
      if (radius === 1) { for (const i of disk(x, y)) last[i] = sites.length; }
      sites.push({ x, y, radius, step: w.step });
      if (!gap) delivered += 1000;
    }
    for (const p of w.events.portions) {
      portions.push(p);
      if (p.units !== 200 || w.step !== p.born + 1 + Math.abs(gap) * p.part) throw Error('bad portion');
      delivered += p.units;
    }
    if (w.step % 1000 === 0) {
      prepaid = w.census().prepaid ?? 0;
      if (prepaid + delivered !== 1000 * sites.length) throw Error('bad funding');
    }
  };
  const r = explore(seed, 48, .3, 96000, true, observe, false, 2000, 'short', 1, rule(gap));
  if (r.residual !== 0 || (!gap && (seed === 1 || seed === 2) && r.digest !== prior[seed - 1])) throw Error('bad reference');
  return { ...r, gap, initial, deaths, sites, portions, local, prepaid, delivered };
}
export type Tank = ReturnType<typeof run>;
export function traits(t: Parameters<typeof pedigree>[0]) {
  const nets = pedigree(t);
  const cache = new Map<string, number>();
  const masks = nets.map((n) => {
    // Unused single-cell inputs are always zero in this specific 2D world.
    const k = n.filter((_, i) => i % 10 <= 4 || i % 10 === 7).join();
    if (!cache.has(k)) {
      const has = carried(n);
      cache.set(k, has && carried(mute(n, 0)) && carried(mute(n, 1)) ? 2 : has ? 1 : 0);
    }
    return cache.get(k)!;
  });
  return { nets, masks };
}
export function score(t: Tank) {
  const { masks } = traits(t);
  const last = t.samples.at(-1)!.live;
  const children = new Uint32Array(masks.length), desc = new Uint32Array(masks.length);
  for (const i of last) desc[i]++;
  for (let i = masks.length - 1; i > 0; i--) {
    const p = t.births[i].parent;
    children[p]++;
    desc[p] += desc[i];
  }
  const byChild = new Map(t.local.map((e) => [e.child, e]));
  const center = new Map(t.sites.map((s) => [s.step - 1, s]));
  const distance = (x: number, y: number) => Math.min(Math.abs(x - y), 64 - Math.abs(x - y));
  const all = [0, 0], funds = [0, 0], overlap = [0, 0];
  const phase = (step: number) => Math.floor((step - 1) / 2000) % 2;
  for (const s of t.sites) funds[phase(s.step - 1)] += 1000;
  for (const p of t.portions) {
    const s = center.get(p.born)!;
    all[phase(p.born + Math.abs(t.gap) * p.part)] += p.units;
    if (p.part && distance(s.x, p.x) ** 2 + distance(s.y, p.y) ** 2 <= (2 * p.radius) ** 2) {
      overlap[p.radius === 1 ? 0 : 1]++;
    }
  }
  if (!t.gap) all.splice(0, 2, ...funds);
  if (all[0] + all[1] !== t.delivered) throw Error('delivery count');
  const pairs = t.local.flatMap((b) => {
    const a = byChild.get(b.id);
    if (!a || a.site !== b.site || t.sites[a.site].step + 640 > t.steps) return [];
    const { step } = t.sites[a.site], g = Math.abs(t.gap);
    const later = !!g && [1, 2, 3, 4].some((k) => a.step <= step + k * g && step + k * g < b.step);
    return [{ a, b, later, ability: Math.min(masks[a.id], masks[b.id], masks[b.child]), living: desc[a.id] }];
  });
  function measure(threshold: number) {
    const good = masks.map((m) => m >= threshold);
    const { root, depth, summary } = chains(t, good);
    const recent = continuity(t, good, 12000, 96000);
    const kept = last.filter((id) => recent[id] === 7), counts = new Map<number, number>();
    for (const id of kept) counts.set(root[id], (counts.get(root[id]) ?? 0) + 1);
    const [origin, size] = Array.from(counts).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] ?? [0, 0];
    const deepest = kept.filter((id) => root[id] === origin).sort((a, b) => depth[b] - depth[a])[0] ?? 0;
    const local = pairs.filter((p) => p.ability >= threshold);
    const completed = good.flatMap((ok, id) => ok && t.births[id].step <= 92000 ? [id] : []);
    return {
      origins: summary.origins,
      births: good.filter(Boolean).length,
      copies: summary.copies,
      kept: summary.kept,
      end: last.filter((i) => good[i]).length,
      retained: kept.length,
      origin,
      size,
      deepest,
      depth: deepest ? depth[deepest] - 1 : 0,
      completed: completed.length,
      reproduced: completed.filter((i) => children[i]).length,
      pairs: local.length,
      later: local.filter((p) => p.later).length,
      history: summary.stats.map((s) => [s.step, s.count, s.total]),
    };
  }
  return {
    seed: t.seed,
    all,
    funds,
    overlap,
    gap: t.gap,
    initial: t.initial,
    digest: t.digest,
    residual: t.residual,
    total: last.length,
    births: t.births.length - 31,
    funded: t.sites.length,
    prepaid: t.prepaid,
    delivered: t.delivered,
    compact: t.sites.filter((s) => s.radius === 1 && s.step + 640 <= t.steps).length,
    sites: new Set(pairs.map((p) => p.a.site)).size,
    reused: pairs.length,
    later: pairs.filter((p) => p.later).length,
    memory: measure(1),
    both: measure(2),
    pairs,
  };
}
export type Summary = ReturnType<typeof score>;
export function summarize() {
  const items = jobs.map((j) => {
    const { pairs, ...s }: Summary = read(key(j) + '-score');
    if (
      s.seed !== j.seed || s.gap !== j.gap || s.residual || s.prepaid + s.delivered !== 1000 * s.funded ||
      s.reused !== pairs.length
    ) throw Error('wrong arm');
    return s;
  });
  for (const seed of [1, 2]) {
    if (new Set(items.filter((i) => i.seed === seed).map((i) => i.initial)).size !== 1) throw Error('starts');
  }
  save('summary', items);
  for (const s of items) {
    console.log(
      s.seed,
      s.gap,
      s.funded,
      s.total,
      'reuse',
      s.sites,
      s.reused,
      s.later,
      'memory',
      s.memory.end,
      s.memory.retained,
      s.memory.pairs,
      s.memory.later,
      'both',
      s.both.end,
      s.both.retained,
      s.both.pairs,
      s.both.later,
    );
  }
}
const prior = [184423746, 1484367357];
if (import.meta.main) {
  if (argv[2] === 'summary') summarize();
  else {
    const j = jobs[Number(argv[2])], name = key(j);
    const t = run(j);
    save(name, t);
    save(name + '-score', score(t));
    console.log('completed', name);
  }
}
