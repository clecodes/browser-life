/**
 * An independent check of body labels: union-find over the mother links and braces of the live cells (no shared code
 * with `labelBodies` or its WGSL twin), then every live cell's `root` must be the slot of the lowest cid in its
 * component. The CPU twin runs bounded labelling (R3_CC_ROUNDS rounds) and the GPU twin runs in-place Shiloach-Vishkin
 * with dirty-body fast paths, so the twins agree only when both converge; this check verifies exact component roots
 * independently of either implementation.
 *
 * It holds of the state at the end of every step (and after each `labelBodies`), not in the middle of a step.
 */

import type { Roam3dCells } from './layout.ts';

/** The first fault in the labels of `cells` (cap slots), or null. */
export function roam3dLabelFault(cells: Roam3dCells, cap: number): string | null {
  const c = cells;
  const parent = new Int32Array(cap);
  for (let s = 0; s < cap; s++) parent[s] = s;
  const find = (s: number): number => {
    let r = s;
    while (parent[r] !== r) r = parent[r];
    while (parent[s] !== r) { const n = parent[s]; parent[s] = r; s = n; }
    return r;
  };
  const links = [c.mother, c.brace0, c.brace1, c.brace2, c.brace3];
  for (let s = 0; s < cap; s++) {
    if (!c.alive[s]) continue;
    for (const l of links) {
      const v = l[s];
      if (v < 0) continue;
      if (v >= cap || !c.alive[v]) return `slot ${s} links to ${v}, which is not a live slot`;
      const a = find(s), b = find(v);
      if (a !== b) parent[a < b ? b : a] = a < b ? a : b;
    }
  }
  // The slot of the lowest cid of each component, keyed by the component's union-find root.
  const best = new Int32Array(cap).fill(-1);
  for (let s = 0; s < cap; s++) {
    if (!c.alive[s]) continue;
    const r = find(s);
    if (best[r] < 0 || c.cid[s] < c.cid[best[r]]) best[r] = s;
  }
  for (let s = 0; s < cap; s++) {
    if (!c.alive[s]) continue;
    const want = best[find(s)];
    if (c.root[s] !== want) return `slot ${s} (cid ${c.cid[s]}) has root ${c.root[s]}, but the lowest cid of its body is in slot ${want} (cid ${c.cid[want]})`;
    for (const l of links) {
      const v = l[s];
      if (v >= 0 && c.root[v] !== c.root[s]) return `slot ${s} and its link ${v} have roots ${c.root[s]} and ${c.root[v]}`;
    }
  }
  return null;
}

/** Distinct roots among the live cells. */
export function roam3dRootCount(cells: Roam3dCells, cap: number): number {
  const roots = new Set<number>();
  for (let s = 0; s < cap; s++) if (cells.alive[s]) roots.add(cells.root[s]);
  return roots.size;
}
