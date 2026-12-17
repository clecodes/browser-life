import { describe, expect, it } from "vitest";
import { N } from "../src/tissue/kernel.ts";
import { GATES, CLUSTER_DEFS, ClusterTracker, clusters, entombedIds, gatesHash, labelComponents, lumenCandidates, persistentLumens, shellDroplets, trackEvents, type SnapDroplets } from "../src/tissue/measure.ts";
import type { Snapshot } from "../src/tissue/kernel.ts";

function empty(step: number): Snapshot {
  const W = new Uint8Array(N).fill(8);
  return { step, W, C1: new Uint8Array(N), C2: new Uint8Array(N), H: new Uint8Array(N), M: new Uint8Array(N), A: new Uint32Array(N), F: new Uint32Array(N), fluxX: new Int32Array(N), fluxY: new Int32Array(N) };
}
/** paint a disk droplet (cores C1|C2 in the middle, shell around) of radius r at (cx, cy) */
function disk(s: Snapshot, cx: number, cy: number, r: number, cores = true) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r) continue;
    const i = (cy + dy) * 128 + cx + dx;
    s.W[i] = 0;
    if (cores && dx * dx + dy * dy <= 3 * 3 / 1 && Math.abs(dy) <= 2) { if (dx < 0) s.C1[i] = 8; else s.C2[i] = 8; }
    else s.H[i] = 8;
  }
}
function frame(step: number, droplets: [number, number, number][]): SnapDroplets {
  const s = empty(step);
  for (const [x, y, r] of droplets) disk(s, x, y, r);
  return shellDroplets(s);
}

describe("tissue measures", () => {
  it("labels components with y periodic and x not", () => {
    const m = new Uint8Array(N);
    m[0] = 1; m[127 * 128] = 1; // wraps in y
    m[127] = 1; // other side of x: not connected to x=0
    const c = labelComponents(m);
    expect(c.count).toBe(2);
  });
  it("a wrapped two-core droplet is a shell droplet with both cores and wrap near 1", () => {
    const sd = frame(0, [[40, 40, 7]]);
    expect(sd.droplets.length).toBe(1);
    expect(sd.droplets[0].both).toBe(true);
    expect(sd.droplets[0].wrap).toBeGreaterThan(0.9);
    expect(sd.droplets[0].purity).toBeGreaterThan(0.85);
  });
  it("a clean split counts as one division", () => {
    const series = [0, 1, 2].map((t) => frame(t * 100, [[40, 40, 7]]));
    series.push(frame(300, [[34, 40, 7], [48, 40, 7]]));
    series.push(frame(400, [[30, 40, 7], [52, 40, 7]]));
    series.push(frame(500, [[28, 40, 7], [54, 40, 7]]));
    expect(trackEvents(series).divisions.reduce((a, d) => a + d.count, 0)).toBe(1);
  });
  it("touch, merge, split is neither a division nor a net merge", () => {
    const series = [
      frame(0, [[34, 40, 7], [52, 40, 7]]), frame(100, [[34, 40, 7], [52, 40, 7]]), frame(200, [[34, 40, 7], [52, 40, 7]]),
      frame(300, [[40, 40, 7], [46, 40, 7]]),
      frame(400, [[34, 40, 7], [52, 40, 7]]), frame(500, [[34, 40, 7], [52, 40, 7]]), frame(600, [[34, 40, 7], [52, 40, 7]]),
    ];
    const ev = trackEvents(series);
    expect(ev.divisions.length).toBe(0);
    expect(ev.mergesNet).toBe(0);
  });
  it("a split in the last two snapshots is not counted", () => {
    const series = [0, 1, 2, 3].map((t) => frame(t * 100, [[40, 40, 7]]));
    series.push(frame(400, [[34, 40, 7], [48, 40, 7]]));
    series.push(frame(500, [[30, 40, 7], [52, 40, 7]]));
    expect(trackEvents(series).divisions.length).toBe(0);
  });
  it("an 80:20 division counts: each daughter is judged against itself, not against the parent", () => {
    const bar = (s: Snapshot, x0: number, x1: number, y: number) => {
      for (let x = x0; x <= x1; x++) for (let dy = -1; dy <= 1; dy++) { const i = (y + dy) * 128 + x; s.W[i] = 0; s.C1[i] = 0; s.C2[i] = 0; s.H[i] = 8; }
    };
    const joined = (step: number) => { const s = empty(step); disk(s, 30, 40, 10); disk(s, 52, 40, 5); bar(s, 38, 49, 40); return shellDroplets(s); };
    const apart = (step: number) => { const s = empty(step); disk(s, 28, 40, 10); disk(s, 56, 40, 5); return shellDroplets(s); };
    const series = [joined(0), joined(100), joined(200), joined(300), apart(400), apart(500), apart(600)];
    const p = series[3].droplets;
    expect(p.length).toBe(1);
    const small = apart(0).droplets.map((d) => d.size).sort((a, b) => a - b);
    expect(small[0]).toBeLessThan(0.2 * p[0].size);
    expect(trackEvents(series).divisions.reduce((a, d) => a + d.count, 0)).toBe(1);
  });

  it("three -> two -> one -> two nets one merge, not zero", () => {
    const bar = (s: Snapshot, x0: number, x1: number, y: number) => {
      for (let x = x0; x <= x1; x++) for (let dy = -1; dy <= 1; dy++) { const i = (y + dy) * 128 + x; s.W[i] = 0; s.C1[i] = 0; s.C2[i] = 0; s.H[i] = 8; }
    };
    const f = (step: number, ab: boolean, bc: boolean) => {
      const s = empty(step);
      disk(s, 30, 40, 6); disk(s, 48, 40, 6); disk(s, 66, 40, 6);
      if (ab) bar(s, 35, 43, 40);
      if (bc) bar(s, 53, 61, 40);
      return shellDroplets(s);
    };
    const series = [f(0, false, false), f(100, false, false), f(200, false, false), f(300, true, false), f(400, true, true), f(500, true, false), f(600, true, false), f(700, true, false)];
    const ev = trackEvents(series);
    expect(ev.mergesRaw).toBe(2);
    expect(ev.mergesNet).toBe(1);
  });

  it("freezes its gates", () => {
    expect(Object.isFrozen(GATES)).toBe(true);
    expect(gatesHash()).toMatch(/^[0-9a-f]{8}$/);
  });

  // ---- rung 2 measures: synthetic snapshots (SPEC 6, sitting 2b) ----
  const mortar = (s: Snapshot, x0: number, x1: number, y0: number, y1: number, m = 4) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * 128 + x; if (s.H[i] + s.C1[i] + s.C2[i] === 0) { s.M[i] = m; s.W[i] = 8 - m; } }
  };
  const quad = (withM: boolean) => {
    const s = empty(0);
    for (const [x, y] of [[40, 40], [62, 40], [40, 62], [62, 62]]) disk(s, x, y, 9);
    if (withM) { mortar(s, 50, 52, 36, 44); mortar(s, 50, 52, 58, 66); mortar(s, 36, 44, 50, 52); mortar(s, 58, 66, 50, 52); }
    return s;
  };

  it("two droplets joined by one mortar blob make a cluster of 2", () => {
    const s = empty(0);
    disk(s, 40, 40, 7); disk(s, 58, 40, 7);
    const sd0 = shellDroplets(s);
    expect(clusters(s, sd0).sizes).toEqual([]);
    mortar(s, 48, 50, 38, 42);
    const sd = shellDroplets(s);
    expect(sd.droplets.length).toBe(2);
    const c = clusters(s, sd);
    expect(c.sizes).toEqual([2]);
    expect(c.clusters3).toBe(0);
    expect(c.matFlag).toBe(false);
  });

  it("a grazing speck does not bond: blob under 6 units, or a droplet with under 3 contact sites", () => {
    const s = empty(0);
    disk(s, 40, 40, 7); disk(s, 58, 40, 7);
    mortar(s, 48, 49, 40, 40, 2); // 2 sites x 2 = 4 units < 6
    expect(clusters(s, shellDroplets(s)).sizes).toEqual([]);
    const t = empty(0);
    disk(t, 40, 40, 7); disk(t, 61, 40, 7);
    mortar(t, 48, 54, 40, 40, 4); // a 7-site thread across a 7-site gap: contacts of each droplet are 3 sites... but nearest sites are 8 apart
    const sdt = shellDroplets(t);
    expect(clusters(t, sdt).sizes).toEqual([]);
  });

  it("four droplets and four blobs around a hole: one cluster of 4 and, once persistent, one lumen", () => {
    const s = quad(true);
    const sd = shellDroplets(s);
    expect(sd.droplets.length).toBe(4);
    const c = clusters(s, sd);
    expect(c.sizes).toEqual([4]);
    expect(c.clusters3).toBe(1);
    const cands = lumenCandidates(s, sd);
    expect(cands.length).toBe(1);
    expect(persistentLumens(cands, [])).toBe(0);
    expect(persistentLumens(cands, [cands])).toBe(0);
    expect(persistentLumens(cands, [cands, cands])).toBe(1);
    const trk = new ClusterTracker();
    const out = [0, 1, 2].map(() => trk.feed(s, sd));
    expect(out.map((o) => o.lumens)).toEqual([0, 0, 1]);
    // without the mortar the hole is open (droplet contact alone does not close it): no candidate, and no cluster
    const s0 = quad(false);
    const sd0 = shellDroplets(s0);
    expect(lumenCandidates(s0, sd0).length).toBe(0);
    expect(clusters(s0, sd0).sizes).toEqual([]);
  });

  it("a droplet ringed by mortar is entombed; a bare one is not", () => {
    const s = empty(0);
    disk(s, 60, 60, 7);
    expect(entombedIds(s, shellDroplets(s))).toEqual([]);
    const D = (i: number) => s.H[i] + s.C1[i] + s.C2[i] >= 5;
    for (let y = 50; y <= 70; y++) for (let x = 50; x <= 70; x++) {
      const i = y * 128 + x;
      if (D(i)) continue;
      const near = [-2, -1, 0, 1, 2].some((dy) => [-2, -1, 0, 1, 2].some((dx) => D((y + dy) * 128 + x + dx)));
      if (near) { s.M[i] = 4; s.W[i] = 4; }
    }
    const sd = shellDroplets(s);
    expect(entombedIds(s, sd).length).toBe(1);
    expect(clusters(s, sd).sizes).toEqual([]);
  });

  it("cluster definitions are separate from GATES (gatesHash unchanged)", () => {
    expect(Object.isFrozen(CLUSTER_DEFS)).toBe(true);
    expect(gatesHash()).toBe("017971f9"); // as recorded in status.json before the rung 2 measures were added
  });
});
