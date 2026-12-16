import { edges, N, other, points } from "../wake/water.ts";
import type { World } from "../wake/watch.ts";

export interface Cluster {
  edges: number[];
  sites: number[];
  cycles: number;
  oldest: number;
  youngest: number;
  integrated: boolean;
  hex: boolean;
}

// Observe live contacts only. Interaction between age classes requires a
// common simple cycle. A bridge can connect two rings without integrating them.
export function clusters(w: World): Cluster[] {
  const result: Cluster[] = [];
  const seen = new Uint16Array(N),
    low = new Uint16Array(N);
  const pending: number[] = [];
  let order = 0;
  const age = (e: number) => w.sea.t - w.bonds.get(e)!.born;

  // Tarjan edge stack. When the child cannot reach an ancestor of this
  // vertex, the edges back to its tree edge form one vertex block.
  function finish(tree: number) {
    let old = false,
      fresh = false,
      e: number;
    do {
      e = pending.pop()!;
      const ticks = age(e);
      old ||= ticks >= 96;
      fresh ||= ticks < 48;
    } while (e !== tree);
    // A singleton bridge cannot satisfy both age tests.
    return old && fresh;
  }

  function visit(site: number, parent: number, group: Cluster) {
    seen[site] = low[site] = ++order;
    group.sites.push(site);
    let degree = 0;
    for (const e of points[site].edges) {
      if (!w.bonds.has(e)) continue;
      degree++;
      if (e === parent) continue;
      const next = other(e, site);
      if (seen[next] > seen[site]) continue;
      pending.push(e);
      group.edges.push(e);
      const ticks = age(e);
      group.oldest = Math.max(group.oldest, ticks);
      group.youngest = Math.min(group.youngest, ticks);
      if (!seen[next]) {
        visit(next, e, group);
        low[site] = Math.min(low[site], low[next]);
        if (low[next] >= seen[site] && finish(e)) group.integrated = true;
      } else low[site] = Math.min(low[site], seen[next]);
    }
    if (degree !== 2) group.hex = false;
  }

  for (const e of w.bonds.keys()) {
    const site = edges[e].a;
    if (seen[site]) continue;
    const group: Cluster = {
      edges: [],
      sites: [],
      cycles: 0,
      oldest: 0,
      youngest: Infinity,
      integrated: false,
      hex: true,
    };
    visit(site, -1, group);
    group.cycles = group.edges.length - group.sites.length + 1;
    group.hex &&= group.edges.length === 6 && group.sites.length === 6;
    result.push(group);
  }
  return result;
}
