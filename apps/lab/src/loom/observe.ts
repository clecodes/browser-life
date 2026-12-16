import { BLANK, EMPTY, SLOTS, bridge, lifetime, type World } from "./kernel.ts";

export function census(w: World) {
  const g = w.wires;
  let links = 0, used = 0, far = 0, furthest = 0, depth = 0, mature = 0, totalLength = 0;
  let joined = 0, proven = 0, pass = 0;
  for (let s = 0; s < SLOTS; s++) {
    if (g.to[s] === EMPTY) continue;
    links++;
    const len = g.length[s];
    totalLength += len;
    depth = Math.max(depth, g.depth[s]);
    if (g.uses[s]) {
      used++;
      furthest = Math.max(furthest, len);
      if (len >= 8) far++;
    }
    if (bridge(g, s)) {
      joined++;
      if (g.uses[s]) proven++;
    }
    if (w.tick - g.born[s] >= lifetime(len)) mature++;
  }
  for (const a of w.current.table) if (a !== BLANK && (a >> 2) === (a & 3)) pass++;
  return { tick: w.tick, marked: w.marked, pass, links, used, far, furthest, depth,
    mature, totalLength, joined, proven };
}
