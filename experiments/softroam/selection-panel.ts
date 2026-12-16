import { softPulseDraw } from "../../apps/lab/src/softroam/view.ts";

export function rhythm(v: number[]): number {
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  if (Math.max(...v) - Math.min(...v) < 24) return 0;
  let crossings = 0;
  for (let i = 1; i < v.length; i++) {
    if ((v[i] > mean) !== (v[i - 1] > mean)) crossings++;
  }
  if (crossings < 4) return 0;
  return 2 * v.length / crossings >= 3 ? 2 : 1;
}

// Replay the kernel's integer network with half-full stores (input 0),
// resting bonds and no aim. All cells start with zero signals.
function probe(w: number[], mothers: number[]) {
  const n = mothers.length;
  let a = new Int16Array(n), b = new Int16Array(n);
  let nextA = new Int16Array(n), nextB = new Int16Array(n);
  const kids = mothers.map((_, j) =>
    mothers.flatMap((m, i) => m === j ? [i] : [])
  );
  const go = mothers.map(() => [] as number[]),
    flex = mothers.map(() => [] as number[]);
  for (let t = 0; t < 192; t++) {
    for (let j = 0; j < n; j++) {
      const m = mothers[j], k = kids[j];
      const inputs = [
        127,
        a[j],
        b[j],
        a[m] ?? 0,
        b[m] ?? 0,
        k.length ? Math.trunc(k.reduce((s, i) => s + a[i], 0) / k.length) : 0,
        k.length ? Math.trunc(k.reduce((s, i) => s + b[i], 0) / k.length) : 0,
      ];
      for (let row = 0; row < 4; row++) {
        let sum = 0;
        for (let i = 0; i < 7; i++) sum += w[10 * row + i] * inputs[i];
        const v = Math.max(-127, Math.min(127, Math.trunc(sum / 64)));
        if (row === 0) nextA[j] = v;
        if (row === 1) nextB[j] = v;
        if (t >= 64 && row === 2) go[j].push(v);
        if (t >= 64 && row === 3) flex[j].push(v);
      }
    }
    [a, nextA] = [nextA, a];
    [b, nextB] = [nextB, b];
  }
  const kinds = go.map((v, i) => Math.max(rhythm(v), rhythm(flex[i])));
  const mean = (rows: number[][]) =>
    rows.reduce((s, v) => s + v.reduce((x, y) => x + y, 0), 0) / (128 * n);
  return {
    beat: kinds.filter((x) => x === 2).length >= n / 2,
    still: kinds.every((x) => x === 0),
    means: [mean(go), mean(flex)],
  };
}
if (import.meta.main) {
  const chain = [-1, 0, 1, 2, 3, 4],
    tree = Array.from(
      { length: 21 },
      (_, i) => i === 0 ? -1 : Math.floor((i - 1) / 2),
    );
  type Candidate = { id: number; means: number[] };
  const beats: Candidate[] = [], stills: Candidate[] = [];
  for (let id = 0; id < 2048; id++) {
    const w = softPulseDraw(7021, id, 64), c = probe(w, chain);
    if (!c.beat && !c.still) continue;
    const t = probe(w, tree),
      candidate = { id, means: [...c.means, ...t.means] };
    if (c.beat && t.beat) beats.push(candidate);
    if (c.still && t.still) stills.push(candidate);
  }
  const edges = beats.flatMap((b) =>
    stills.map((s) => ({
      beat: b.id,
      still: s.id,
      gap: Math.max(...b.means.map((v, i) => Math.abs(v - s.means[i]))),
    }))
  );
  edges.sort((a, b) => a.gap - b.gap || a.beat - b.beat || a.still - b.still);
  const used = new Set<number>(), pairs = [];
  for (const e of edges) {
    if (!used.has(e.beat) && !used.has(e.still) && e.gap <= 8) {
      pairs.push(e);
      used.add(e.beat);
      used.add(e.still);
      if (pairs.length === 60) break;
    }
  }
  if (pairs.length !== 60) {
    throw Error("insufficient matched pairs: " + pairs.length);
  }
  console.log(JSON.stringify(pairs));
}
