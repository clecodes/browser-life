// Retain a bounded, observer-only DAG of the actual supplying wire instances.
// Serial zero denotes a local read. A reused socket gets a fresh serial.
const CAPACITY = 131072;

export function history(slots: number) {
  return {
    current: new Float64Array(slots),
    births: 0,
    at: new Float64Array(CAPACITY),
    owner: new Uint16Array(CAPACITY),
    peer: new Uint16Array(CAPACITY),
    writer: new Uint16Array(CAPACITY),
    left: new Float64Array(CAPACITY),
    right: new Float64Array(CAPACITY),
  };
}
export type History = ReturnType<typeof history>;

export function remember(h: History, slot: number, peer: number, writer: number, used: number, t: number) {
  const id = ++h.births, n = id % CAPACITY;
  h.at[n] = t;
  h.owner[n] = slot >> 1;
  h.peer[n] = peer;
  h.writer[n] = writer;
  h.left[n] = used & 1 ? h.current[2*writer] : 0;
  h.right[n] = used & 2 ? h.current[2*writer+1] : 0;
  h.current[slot] = id;
}

export function ancestry(h: History, slot: number, levels: number) {
  const queue = [{ id: h.current[slot], level: 1 }];
  const seen = new Set<number>();
  const edges = [];
  let truncated = false, limited = false;
  for (let k = 0; k < queue.length; k++) {
    const { id, level } = queue[k];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (edges.length >= 1024) { limited = true; break; }
    if (id <= h.births - CAPACITY) {
      truncated = true;
      continue;
    }
    const n = id % CAPACITY;
    edges.push({ id, level, at: h.at[n], owner: h.owner[n], peer: h.peer[n], writer: h.writer[n] });
    if (level < levels) {
      queue.push({ id: h.left[n], level: level+1 }, { id: h.right[n], level: level+1 });
    }
  }
  return { edges, truncated, limited };
}
