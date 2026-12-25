/**
 * Traces compound cells of the `inner` start back to the founders, from the kernel's birth records and a log of who was swallowed when. A check on the score, not part of it.
 *
 *   deno run -A --no-lock experiments/softroam/eukaryote-lines.ts --seed 1 --steps 60000 [--n 3] [--want divided|two] [--ov '{}']
 *
 * For each cell shown: the host's line and one line per guest, with every change of split on the way, when the free ancestor was swallowed, and how
 * many births and host divisions the line has passed inside.
 */
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { roamHash } from '../../apps/lab/src/softroam/kernel.ts';
import { readCell } from './eukaryote-score.ts';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const seed = Number(a.seed ?? 1);
if (![1, 2, 3, 4].includes(seed)) throw new Error('only seeds 1 to 4');
const steps = Number(a.steps ?? 60000);
const w = foundSoftRoam({ seed, start: 'inner', overrides: JSON.parse(a.ov ?? '{}') });
const founders = new Set<number>();
for (let c = 0; c < w.cap; c++) if (w.alive[c]) founders.add(w.cid[c]);
// cid -> the steps at which it was taken into a cell (not born there); hostOf as of the step before.
const taken = new Map<number, number[]>();
while (w.step < steps) {
  w.stepOnce();
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] >= 0 && !w.inBorn[c] && w.inSince[c] === w.step - 1) {
    const l = taken.get(w.cid[c]);
    if (l) { if (l.at(-1) !== w.step - 1) l.push(w.step - 1); } else taken.set(w.cid[c], [w.step - 1]);
  }
}
const q = w.census();
console.log(`seed ${seed}, step ${w.step}, residual ${q.residual}, digest ${w.digest()}, founders ${founders.size}, placed inside by hand ${w.placedInside}`);
const split = (id: number): string => { const p = w.kin.split[id]; return [p & 31, (p >> 5) & 31, (p >> 10) & 31, (p >> 15) & 31].join('/'); };
const line = (id: number): { births: number; inside: number; swallowed: number[]; founder: number; path: string } => {
  let births = 0;
  let inside = 0;
  const swallowed: number[] = [];
  const path = [`${split(id)} now`];
  let last = split(id);
  let x = id;
  for (;;) {
    swallowed.push(...(taken.get(x) ?? []));
    const m = w.kin.mother[x];
    if (!m) break;
    if (!(m < x)) throw new Error('a mother younger than her daughter');
    births++;
    if (w.kin.host[x]) inside++;
    if (split(m) !== last) { path.push(`${split(m)} until ${w.kin.born[x]}${w.kin.host[x] ? ' (born inside)' : ''}`); last = split(m); }
    x = m;
  }
  if (!founders.has(x)) throw new Error(`the line of ${id} ends at ${x}, which is no founder`);
  return { births, inside, swallowed: swallowed.sort((p, r) => p - r), founder: x, path: path.reverse().join(' > ') };
};
const want = (a.want ?? 'divided') as 'divided' | 'two';
const cells: number[] = [];
for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0 && w.guestN[c] > 0 && readCell(w, c)[want]) cells.push(c);
cells.sort((x, y) => roamHash(seed, 5, w.cid[x], 1) - roamHash(seed, 5, w.cid[y], 1));
console.log(`${cells.length} cells are "${want}"; ${Math.min(cells.length, Number(a.n ?? 3))} drawn at random (splits are feed/light/recover/swim)`);
for (const c of cells.slice(0, Number(a.n ?? 3))) {
  const h = line(w.cid[c]);
  console.log(`\nHOST ${w.cid[c]} holds ${w.guestN[c]}; ${h.births} births from founder ${h.founder}, ${h.inside} of them inside another cell; its own line was swallowed and freed ${h.swallowed.length} times\n   ${h.path}`);
  const seen = new Set<string>();
  for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) {
    const l = line(w.cid[g]);
    const key = `${split(w.cid[g])}|${l.swallowed.at(-1)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(`  GUEST ${w.cid[g]} ${split(w.cid[g])}: passed ${w.passes[g]} host divisions; ${l.births} births from founder ${l.founder}; its line was last swallowed as a free cell at step ${l.swallowed.at(-1)} (${l.swallowed.length} times in all)\n     ${l.path}`);
  }
}
