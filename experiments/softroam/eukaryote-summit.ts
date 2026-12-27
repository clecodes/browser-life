/**
 * The summit test and the slope test of the eukaryote climb: two hand-placed kinds of cell share a dish with mutation off. NOTHING HERE EVOLVED:
 * the compound cells are put there, and no number from here is a score.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-summit.ts --seed 1 --a founder --b compound --steps 10000 --ov '{"room":4}'
 *
 * Kinds are the names in KINDS, or a JSON object of the same shape. `--b none` runs kind a alone. A row counts, for each kind, its outer cells
 * (by the outer cell's line) and how many of those hold the whole set of guests they should. The last line says whether b held its numbers:
 * whole b cells over the last fifth of the run, on average, at least the number placed.
 */
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { ROAM_GENES, roamHash, type SoftRoamConfig, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';

export interface Kind { host: number[]; ht: number[]; guests: { n: number; jobs: number[]; t: number[] }[] }
const L = [0, 16, 0, 0];
const R = [0, 0, 16, 0];
const H = [9, 0, 0, 7];
export const KINDS: Record<string, Kind> = {
  founder: { host: [4, 4, 4, 4], ht: [1, 15, 0, 0], guests: [] },
  host: { host: H, ht: [1, 15, 0, 0], guests: [] },
  hunter: { host: H, ht: [8, 15, 0, 0], guests: [] },
  light: { host: L, ht: [0, 15, 0, 0], guests: [] },
  compound: { host: H, ht: [1, 0, 0, 4], guests: [{ n: 2, jobs: L, t: [0, 15, 7, 0] }, { n: 2, jobs: R, t: [0, 15, 7, 0] }] },
  onelight: { host: H, ht: [1, 0, 0, 0], guests: [{ n: 3, jobs: L, t: [0, 15, 7, 0] }] },
  farm: { host: H, ht: [8, 6, 0, 0], guests: [{ n: 3, jobs: L, t: [0, 15, 0, 0] }] },
  slow: { host: H, ht: [8, 10, 0, 0], guests: [] },
};
export interface Row { outer: number; whole: number; guests: number; loose: number }

/** A dish of `each` outer cells of every kind, mutation off, and a count of them by line. */
export function dish(seed: number, kinds: readonly Kind[], each: number, overrides: Record<string, unknown>): { w: SoftRoamWorld; placed: number[]; count: () => Row[] } {
  if (!(seed >= 1 && seed <= 4)) throw new Error('only seeds 1 to 4');
  const w: SoftRoamWorld = foundSoftRoam({ seed, start: 'inner', founders: 1, overrides: { mut: 0, jobMut: 0, traitMut: 0, ...overrides } as Partial<SoftRoamConfig> });
  const first = w.alive.indexOf(1);
  const genes = [...w.genes.subarray(first * ROAM_GENES, (first + 1) * ROAM_GENES)];
  const birth = w.cfg.birthStore;
  // Families: 11 the one founder the start needs (counted nowhere), 100 + kind for outer cells and 1000 + 10 kind + guest type inside.
  const placed = kinds.map(() => 0);
  for (let tries = 0; placed.some((n) => n < each) && tries < 40000; tries++) {
    const k = tries % kinds.length;
    if (placed[k] >= each) continue;
    const K = kinds[k];
    if (w.reservoir < birth * 12) break;
    const c = w.found(roamHash(seed, 9, tries, 1) % w.span, roamHash(seed, 9, tries, 2) % w.span, genes, 100 + k, Math.floor(1.5 * birth), 1);
    if (c < 0) continue;
    w.setCell(c, K.host, K.ht);
    K.guests.forEach((g, j) => { for (let i = 0; i < g.n; i++) if (w.foundInside(c, genes, 1000 + 10 * k + j, birth, 1, g.jobs, g.t) < 0) throw new Error('a guest could not be placed'); });
    placed[k]++;
  }
  if (placed.some((n) => n < each)) throw new Error(`placed only ${placed.join(' and ')} of ${each}`);
  const count = (): Row[] => {
    const out = kinds.map(() => ({ outer: 0, whole: 0, guests: 0, loose: 0 }));
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c] || w.fam[c] < 100) continue;
      if (w.fam[c] >= 1000) {
        const k = Math.floor((w.fam[c] - 1000) / 10);
        if (w.hostOf[c] >= 0) out[k].guests++;
        else out[k].loose++;
        continue;
      }
      if (w.hostOf[c] >= 0) continue;
      const k = w.fam[c] - 100;
      out[k].outer++;
      const want = kinds[k].guests.length;
      let have = 0;
      for (let j = 0; j < want; j++) for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) if (w.fam[g] === 1000 + 10 * k + j) { have++; break; }
      if (have === want) out[k].whole++;
    }
    return out;
  };
  return { w, placed, count };
}

if (import.meta.main) {
  const a: Record<string, string> = {};
  for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
  const seed = Number(a.seed ?? 1);
  const steps = Number(a.steps ?? 10000);
  const report = Number(a.report ?? 2000);
  const pick = (s: string): Kind => (s.startsWith('{') ? JSON.parse(s) : KINDS[s] ?? (() => { throw new Error(`no kind ${s}`); })());
  const names = [a.a ?? 'founder', a.b ?? 'compound'].filter((n) => n !== 'none');
  const { w, placed, count } = dish(seed, names.map(pick), Number(a.each ?? 80), JSON.parse(a.ov ?? '{}'));
  const say = (r: Row[]) => r.map((x, k) => `${names[k].slice(0, 12)}: outer ${x.outer} whole ${x.whole} guests ${x.guests} loose ${x.loose}`).join(' | ');
  console.log(`seed ${seed} ${names.join(' v ')} ${a.ov ?? ''}`);
  console.log(`     0 ${say(count())}`);
  let bad = 0;
  let last = 0;
  let lastN = 0;
  let was = { l: 0, f: 0, r: 0, k: 0, h: 0, d: 0, s: 0 };
  for (let s = 1; s <= steps; s++) {
    w.stepOnce();
    if (s % 100 === 0 && s > steps * 0.8) { last += count().at(-1)!.whole; lastN++; }
    if (s % report !== 0) continue;
    const q = w.census();
    if (q.residual !== 0) bad++;
    const n = { l: w.lightIncome, f: w.fedIncome, r: w.recovered, k: w.leaked, h: w.shared, d: w.digested, s: w.swallowed };
    const per = (k: keyof typeof n, d = 0) => ((n[k] - was[k]) / report).toFixed(d);
    console.log(`${String(s).padStart(6)} ${say(count())} | food ${q.food} R ${q.reservoir} | light ${per('l')} fed ${per('f')} rec ${per('r')} leak ${per('k')} share ${per('h')} dig ${per('d')} swal ${per('s', 2)}`);
    was = n;
  }
  const mean = last / lastN;
  console.log(`${names.at(-1)} placed ${placed.at(-1)}, whole at the end ${mean.toFixed(1)}: ${mean >= placed.at(-1)! ? 'HELD' : 'LOST'}; bad residuals ${bad}`);
}
