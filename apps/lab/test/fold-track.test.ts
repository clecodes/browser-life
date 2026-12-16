import { describe, expect, it } from 'vitest';
import { census } from '../src/fold/measure.ts';
import { BodyTracker } from '../src/fold/track.ts';
import { A, DEAD, G, W, type Snapshot } from '../src/fold/types.ts';

// Synthetic snapshot sequences: rings on chosen slots, everything else dead. No kernel involved.

const N = 400;
const L0 = 2;

interface Ring { slots: number[]; cx: number; cy: number; gene?: number }

/** A snapshot with each ring's slots laid round a circle of bead spacing l0, a few grains inside each, the rest dead. */
function snap(step: number, rings: Ring[]): Snapshot {
  const x = new Float64Array(N).fill(1e6), y = new Float64Array(N).fill(1e6);
  const mat = new Int8Array(N).fill(DEAD);
  const next = new Int32Array(N).fill(-1), prev = new Int32Array(N).fill(-1);
  const genes = new Uint8Array(N * G);
  let grain = N - 1;
  for (const r of rings) {
    const m = r.slots.length, R = (m * L0) / (2 * Math.PI);
    r.slots.forEach((i, q) => {
      if (mat[i] !== DEAD) throw new Error(`slot ${i} used twice`);
      mat[i] = W;
      x[i] = r.cx + R * Math.cos((2 * Math.PI * q) / m);
      y[i] = r.cy + R * Math.sin((2 * Math.PI * q) / m);
      next[i] = r.slots[(q + 1) % m];
      prev[i] = r.slots[(q - 1 + m) % m];
      for (let g = 0; g < G; g++) genes[i * G + g] = r.gene ?? 100;
    });
    for (let k = 0; k < 12; k++) { // grains from the top of the slot range down
      mat[grain] = A;
      x[grain] = r.cx + (k % 4) - 1.5;
      y[grain] = r.cy + Math.floor(k / 4) - 1;
      grain--;
    }
  }
  return {
    step, W: 1000, H: 1000, l0: L0, n: N, x, y, mat, next, prev,
    side: new Int32Array(N).fill(-1), sideDir: new Int8Array(N), genes,
    cell: 1000, gw: 1, gh: 1, food: new Int32Array(1), waste: new Int32Array(1),
  };
}

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

function feed(t: BodyTracker, step: number, rings: Ring[]) {
  const s = snap(step, rings);
  return t.update(s, census(s));
}

describe('fold track: lineages and divisions', () => {
  /** One loop grows, then splits in two at step 500; `fate` decides daughter 2's later life. */
  function splitRun(fate: 'survives' | 'dies early') {
    const t = new BodyTracker();
    const e0 = feed(t, 0, [{ slots: range(0, 60), cx: 200, cy: 200, gene: 90 }]);
    const e1 = feed(t, 250, [{ slots: range(0, 80), cx: 200, cy: 200, gene: 90 }]);
    const e2 = feed(t, 500, [
      { slots: [...range(0, 40), ...range(80, 90)], cx: 150, cy: 200 },
      { slots: range(40, 80), cx: 260, cy: 200 },
    ]);
    const later: ReturnType<typeof feed>[] = [];
    for (const step of [1000, 1500, 2000, 2500]) {
      const both = fate === 'survives' || step < 1500;
      later.push(feed(t, step, [
        { slots: range(0, 40), cx: 150, cy: 200 },
        ...(both ? [{ slots: range(40, 80), cx: 260, cy: 200 }] : []),
      ]));
    }
    return { t, e0, e1, e2, later };
  }

  it('one loop splits into two: a division with both daughters and parent links', () => {
    const { t, e0, e1, e2 } = splitRun('survives');
    expect(e0.founders).toEqual([1]);
    expect(e0.bodies).toEqual([{ key: 0, lineage: 1 }]);
    expect(e1.bodies).toEqual([{ key: 0, lineage: 1 }]); // growth keeps the id
    expect(e1.divisions).toEqual([]);
    expect(e2.divisions.length).toBe(1);
    const d = e2.divisions[0];
    expect(d.step).toBe(500);
    expect(d.parent).toBe(1);
    expect(d.daughters.slice().sort()).toEqual([2, 3]);
    expect(d.shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(d.shares.every((q) => q >= 0.2)).toBe(true);
    expect(d.parentCensus).toMatchObject({ lineage: 1, step: 250, beads: 80, grains: { A: 12, B: 0 } });
    expect(d.parentCensus.genes[0]).toBe(90);
    expect(d.daughterCensus.map((q) => q.beads).sort()).toEqual([40, 50]);
    expect(e2.bodies.map((q) => q.lineage).sort()).toEqual([2, 3]);
    for (const id of d.daughters) expect(t.lineage(id)).toMatchObject({ parent: 1, founder: 1, born: 500 });
    expect(t.lineage(1)).toMatchObject({ parent: null, founder: 1, born: 0, lastSeen: 250, died: 500, fate: 'divided' });
    expect(e2.deaths).toEqual([]);
    expect(e2.merges).toEqual([]);
  });

  it('confirmed only when both daughters live T_live later', () => {
    const ok = splitRun('survives'), bad = splitRun('dies early');
    expect(ok.t.confirmedDivisions(2000).length).toBe(1);
    expect(bad.t.confirmedDivisions(2000)).toEqual([]);
    expect(bad.t.divisions().length).toBe(1);
    const gone = bad.later.find((e) => e.deaths.length > 0)!;
    expect(gone.step).toBe(1500);
    expect(gone.deaths[0].lineage).toBe(bad.e2.bodies.find((q) => q.key === 40)!.lineage);
    // Not yet T_live after the division at the last census: not confirmable.
    expect(ok.t.confirmedDivisions(2001)).toEqual([]);
  });

  it('a daughter that divides again before T_live still counts as alive', () => {
    const t = new BodyTracker();
    feed(t, 0, [{ slots: range(0, 120), cx: 300, cy: 300 }]);
    feed(t, 250, [{ slots: range(0, 60), cx: 200, cy: 300 }, { slots: range(60, 120), cx: 400, cy: 300 }]);
    feed(t, 500, [
      { slots: range(0, 30), cx: 180, cy: 300 }, { slots: range(30, 60), cx: 230, cy: 300 },
      { slots: range(60, 120), cx: 400, cy: 300 },
    ]);
    feed(t, 2250, [{ slots: range(30, 60), cx: 230, cy: 300 }, { slots: range(60, 120), cx: 400, cy: 300 }]);
    const confirmed = t.confirmedDivisions(2000);
    expect(t.divisions().length).toBe(2);
    expect(confirmed.map((d) => d.step)).toEqual([250]); // the second split lost a daughter before 2500
  });

  it('a body that only grows keeps its lineage id', () => {
    const t = new BodyTracker();
    for (const [step, m] of [[0, 40], [250, 60], [500, 90], [750, 140]] as const) {
      const e = feed(t, step, [{ slots: range(0, m), cx: 200, cy: 200 }]);
      expect(e.bodies).toEqual([{ key: 0, lineage: 1 }]);
      expect(e.divisions.length + e.fragments.length + e.deaths.length + e.merges.length).toBe(0);
    }
    expect(t.lineage(1)).toMatchObject({ born: 0, lastSeen: 750 });
    expect(t.lineage(1)!.died).toBeUndefined();
  });

  it('a body that loses 30% of its beads (bead 0 among them) keeps its id under a new key', () => {
    const t = new BodyTracker();
    feed(t, 0, [{ slots: range(0, 100), cx: 200, cy: 200 }, { slots: range(100, 140), cx: 500, cy: 500 }]);
    const e = feed(t, 250, [{ slots: range(30, 100), cx: 200, cy: 200 }, { slots: range(100, 140), cx: 500, cy: 500 }]);
    expect(e.bodies).toEqual([{ key: 30, lineage: 1 }, { key: 100, lineage: 2 }]);
    expect(e.divisions.length + e.fragments.length + e.deaths.length + e.merges.length + e.founders.length).toBe(0);
  });

  it('slot reuse does not create a false merge (or a false parent)', () => {
    const t = new BodyTracker();
    feed(t, 0, [{ slots: range(0, 80), cx: 200, cy: 200 }, { slots: range(80, 100), cx: 500, cy: 500 }]);
    // The small body died; its freed slots 80..85 went to new beads of the large one.
    const e = feed(t, 250, [{ slots: range(0, 86), cx: 200, cy: 200 }]);
    expect(e.bodies).toEqual([{ key: 0, lineage: 1 }]);
    expect(e.merges).toEqual([]);
    expect(e.deaths.map((d) => d.lineage)).toEqual([2]);
    expect(t.lineage(2)).toMatchObject({ fate: 'died', died: 250, lastSeen: 0 });
    // Between two live bodies: the small one lost beads in slots 80..85, which the large one reused while the small
    // one grew into fresh slots. Neither a merge nor a division (only descendants count toward a split).
    const t2 = new BodyTracker();
    feed(t2, 0, [{ slots: range(0, 80), cx: 200, cy: 200 }, { slots: range(80, 100), cx: 500, cy: 500 }]);
    const e2 = feed(t2, 250, [
      { slots: range(0, 86), cx: 200, cy: 200 },
      { slots: [...range(86, 100), ...range(100, 106)], cx: 500, cy: 500 },
    ]);
    expect(e2.bodies).toEqual([{ key: 0, lineage: 1 }, { key: 86, lineage: 2 }]);
    expect(e2.divisions.length + e2.fragments.length + e2.merges.length + e2.deaths.length).toBe(0);
  });

  it('two bodies into one is reported as a merge; a small piece budding off is a fragment, not a division', () => {
    const t = new BodyTracker();
    feed(t, 0, [{ slots: range(0, 60), cx: 200, cy: 200 }, { slots: range(60, 100), cx: 300, cy: 200 }]);
    const e = feed(t, 250, [{ slots: range(0, 100), cx: 250, cy: 200 }]);
    expect(e.merges).toEqual([{ step: 250, from: 2, into: 1, share: 1 }]);
    expect(t.lineage(2)!.fate).toBe('merged');
    const f = feed(t, 500, [{ slots: range(0, 90), cx: 250, cy: 200 }, { slots: range(90, 100), cx: 500, cy: 200 }]);
    expect(f.divisions).toEqual([]);
    expect(f.fragments).toEqual([{ step: 500, parent: 1, lineage: 3, share: 0.1 }]);
    expect(f.bodies).toEqual([{ key: 0, lineage: 1 }, { key: 90, lineage: 3 }]);
    expect(t.lineage(3)).toMatchObject({ parent: 1, founder: 1 });
  });

  it('rejects a census that does not belong to the snapshot, and steps out of order', () => {
    const t = new BodyTracker();
    const s = snap(0, [{ slots: range(0, 40), cx: 200, cy: 200 }]);
    expect(() => t.update(s, { ...census(s), step: 5 })).toThrow();
    t.update(s, census(s));
    expect(() => t.update(s, census(s))).toThrow();
  });
});
