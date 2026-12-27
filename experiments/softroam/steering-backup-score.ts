/** Detect a new input that subsequently takes over after a real loss in a direct line. */
import { bend, carried } from './steering-memory.ts';
import { type History, pedigree } from './steering-retention-score.ts';
import { continuity, twoRoutes } from './steering-patches-score.ts';

export type Incident = { origin: number; old: number; added: number; loss: number; child: number };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function paths(n: number[]) {
  return [-1, 1].map((side) => {
    const p: number[][] = [];
    bend(n, side, false, p);
    return p;
  });
}
export function knockout(n: number[], index: number) {
  const cut = n.with(index, 0);
  if (!carried(n) || carried(cut) || !same(paths(cut.with(index, n[index])), paths(n))) {
    throw Error('failed knockout or repair');
  }
  return cut;
}

export function inspect(run: History) {
  const nets = pedigree(run);
  const cache = new Map<string, number>();
  const code = nets.map((n) => {
    // Only these inputs can be active in the isolated two-feeler swim.
    const k = n.filter((_, i) => i % 10 <= 4 || i % 10 === 7).join();
    if (!cache.has(k)) cache.set(k, !carried(n) ? 0 : 1 + (twoRoutes(n, 3) ? 2 : 0) + (twoRoutes(n, 4) ? 4 : 0));
    return cache.get(k)!;
  });
  if (code.slice(0, 31).some(Boolean)) throw Error('nonblank founders');
  const events: Incident[] = [];
  let origins = 0, breaks = 0;
  for (const j of [3, 4]) {
    const bit = j === 3 ? 2 : 4;
    const from = new Int32Array(code.length);
    const relying = (id: number, old: number, added: number) =>
      !!code[id] && !nets[id][old] && !!nets[id][added] && !carried(nets[id].with(added, 0));
    const broken = new Map<number, Incident>();
    for (let i = 31; i < code.length; i++) {
      const { parent: p, index: k, value: v } = run.births[i];
      const lost = broken.get(p);
      if (lost && !lost.child && relying(i, lost.old, lost.added)) {
        lost.child = i;
        events.push(lost);
      }
      if (code[i] & bit) {
        if (from[p]) from[i] = from[p];
        else if (
          (k === j || k === j + 10) && !nets[p][k] && v && code[p] && !carried(nets[p].with(2 * j + 10 - k, 0))
        ) {
          from[i] = i;
          origins++;
        }
      } else if (from[p]) {
        const origin = from[p], added = run.births[origin].index, old = 2 * j + 10 - added;
        if (k === old && !v && relying(i, old, added)) {
          breaks++;
          broken.set(i, { origin, added, old, loss: i, child: 0 });
        }
      }
    }
  }
  events.sort((a, b) => a.child - b.child);
  for (const { origin, old, added, loss, child } of events) {
    const before = run.births[origin].parent, previous = run.births[loss].parent;
    const undo = nets[origin].with(added, 0), restore = undo.with(added, nets[origin][added]);
    if (
      !same(undo, nets[before]) || !same(paths(restore), paths(nets[origin])) ||
      !same(nets[previous].with(old, 0), nets[loss]) ||
      !same(paths(nets[loss].with(old, nets[previous][old])), paths(nets[previous]))
    ) throw Error('mismatched origin or loss');
    knockout(nets[before], old);
    for (const id of [loss, child]) knockout(nets[id], added);
  }
  const live = run.samples.at(-1)!.live;
  const windows = continuity(run, code.map(Boolean), 12000, run.steps);
  return {
    origins,
    breaks,
    events,
    any: code.filter((c) => c > 1).length,
    both: code.filter((c) => c === 7).length,
    endBoth: live.filter((i) => code[i] === 7).length,
    memory: live.filter((i) => code[i]).length,
    retained: live.filter((i) => windows[i] === 7).length,
    total: live.length,
  };
}
