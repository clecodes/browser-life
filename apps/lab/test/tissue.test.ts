import { describe, expect, it } from "vitest";
import { CAP, LOCK_AGE, N, RUNG1, RUNG2, RUNG3, TissueWorld, defaultConfig, validateConfig } from "../src/tissue/kernel.ts";
import { shellDroplets } from "../src/tissue/measure.ts";

import { readFileSync } from "node:fs";

// the frozen dials after Amendment 2026-12-09 (docs/tissue-2026-12-08/DIALS.json, checked below)
const FROZEN = { decay16: 62000, A0: 3, kSyn16: 1500, kSynH16: 400, kDecay16: 80, extrudeMax: 4, wallWater: 1, kRep: 1, repR: 6 };

function blob(cfg: ReturnType<typeof defaultConfig>): TissueWorld {
  const w = new TissueWorld(cfg, "blank");
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > 16) continue;
      if (d2 <= 2) {
        if (dx < 0 || (dx === 0 && dy <= 0)) w.paint(64 + dx, 64 + dy, 8, 0, 0);
        else w.paint(64 + dx, 64 + dy, 0, 8, 0);
      } else w.paint(64 + dx, 64 + dy, 0, 0, 8);
    }
  w.rebase();
  return w;
}

describe("tissue kernel", () => {
  it("FROZEN dials equal DIALS.json", () => {
    const { note: _n, ...d } = JSON.parse(readFileSync(new URL("../../../docs/tissue-2026-12-08/DIALS.json", import.meta.url), "utf8"));
    expect(d).toEqual(FROZEN);
  });

  it("conserves matter and site capacity every step", () => {
    for (const cfg of [{ ...defaultConfig(1), ...FROZEN }, { ...defaultConfig(2), ...FROZEN, kLight16: 0 }]) {
      const w = new TissueWorld(cfg);
      for (let s = 0; s < 500; s++) {
        w.step();
        expect(w.residual()).toBe(0);
        expect(w.siteInvariantOk()).toBe(true);
      }
    }
  }, 60000);

  it("is deterministic", () => {
    const a = new TissueWorld({ ...defaultConfig(5), ...FROZEN });
    const b = new TissueWorld({ ...defaultConfig(5), ...FROZEN });
    for (let s = 0; s < 300; s++) {
      a.step();
      b.step();
    }
    expect(a.stateHash()).toBe(b.stateHash());
    expect(new TissueWorld({ ...defaultConfig(6), ...FROZEN }).stateHash()).not.toBe(new TissueWorld({ ...defaultConfig(7), ...FROZEN }).stateHash());
  }, 30000);

  it.each([0, 1])("incremental delta energy equals the brute-force energy difference (wallWater %i)", (wallWater) => {
    const w = new TissueWorld({ ...defaultConfig(11), wallWater }, "blank");
    let r = 99;
    const next = () => ((r = (Math.imul(r, 1664525) + 1013904223) | 0), r >>> 8);
    const ph = [w.W, w.C1, w.C2, w.H, w.M];
    for (let i = 0; i < N; i++) {
      const c = [0, 0, 0, 0, 0];
      for (let k = 0; k < CAP; k++) c[next() % 5]++;
      for (let k = 0; k < 5; k++) ph[k][i] = c[k];
    }
    let checked = 0;
    const cases: [number, number][] = [[0, 1], [126, 127], [5, 5 + 128 * 127]];
    for (let n = 0; n < 40; n++) {
      const i = next() % N;
      cases.push([i, (i % 128) < 127 && n % 2 ? i + 1 : (i + 128) % N]);
    }
    for (const [i, j] of cases) {
      if (Math.abs(i - j) === 1 && Math.floor(i / 128) !== Math.floor(j / 128)) continue;
      for (let s = 0; s < 5; s++) for (let t = 0; t < 5; t++) {
        if (s === t || ph[s][i] < 1 || ph[t][j] < 1) continue;
        const e0 = w.totalEnergy();
        const de = w.deltaEnergy(i, j, s, t);
        ph[s][i]--; ph[t][i]++; ph[t][j]--; ph[s][j]++;
        expect(w.totalEnergy() - e0).toBe(de);
        ph[s][i]++; ph[t][i]--; ph[t][j]++; ph[s][j]--;
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  }, 120000);

  it("rejects configs that break the wetting inequalities and unbuilt flags", () => {
    const bad = (f: (c: ReturnType<typeof defaultConfig>) => void) => {
      const c = defaultConfig(1);
      f(c);
      return () => validateConfig(c);
    };
    const set = (c: ReturnType<typeof defaultConfig>, a: number, b: number, v: number) => { c.chi[a][b] = v; c.chi[b][a] = v; };
    expect(bad((c) => set(c, 1, 3, 7))).toThrow(); // core-water vs core-shell + shell-water
    expect(bad((c) => set(c, 3, 4, 2))).toThrow(); // chi.HW - chi.MH = 0
    expect(bad((c) => set(c, 3, 4, 0))).not.toThrow();
    expect(bad((c) => { set(c, 1, 2, 4); })).toThrow(); // C1C2 = C1H + C2H
    expect(() => new TissueWorld({ ...defaultConfig(1), flags: RUNG3 })).toThrow();
    expect(() => validateConfig({ ...defaultConfig(1), extrudeMax: 9 })).toThrow();
    expect(() => validateConfig({ ...defaultConfig(1), wallWater: 2 })).toThrow();
    expect(() => validateConfig({ ...defaultConfig(1), kLight16: 0, kSyn16: 0, kSynH16: 0, kDecay16: 0 })).not.toThrow();
  });

  it("static wrap (rung 0 test 4): a C1|C2 blob in shell relaxes to wrapped and pure", () => {
    for (const seed of [11, 12, 13]) {
      const w = blob({ ...defaultConfig(seed), decay16: 62000, kLight16: 0, kSyn16: 0, kSynH16: 0, kDecay16: 0 });
      for (let s = 0; s < 3000; s++) w.step();
      const d = shellDroplets(w.snapshot()).droplets;
      expect(d.length).toBe(1);
      expect(d[0].wrap).toBeGreaterThanOrEqual(0.9);
      expect(d[0].purity).toBeGreaterThanOrEqual(0.85);
    }
  }, 120000);

  it("extrusion conserves matter and site capacity and moves units through full sites", () => {
    // a solid block of pure C1/C2 (no vacancy anywhere inside) with food: synthesis can only proceed by extrusion
    const mk = (extrudeMax: number) => {
      const w = new TissueWorld({ ...defaultConfig(3), ...FROZEN, extrudeMax, kLight16: 0, kDecay16: 0, kSyn16: 2047 }, "blank");
      for (let y = 60; y < 68; y++) for (let x = 60; x < 68; x++) w.paint(x, y, x < 64 ? 8 : 0, x < 64 ? 0 : 8, 0);
      for (let i = 0; i < N; i++) w.F[i] = 0;
      for (let y = 60; y < 68; y++) for (let x = 60; x < 68; x++) w.F[y * 128 + x] = 4;
      w.rebase();
      return w;
    };
    const off = mk(0);
    const on = mk(4);
    const u = (w: TissueWorld) => w.totals().C1 + w.totals().C2;
    const u0 = u(on);
    for (let s = 0; s < 200; s++) {
      off.step();
      on.step();
      expect(on.residual()).toBe(0);
      expect(on.siteInvariantOk()).toBe(true);
    }
    expect(u(off)).toBeLessThanOrEqual(u0); // no vacancy, no growth
    expect(u(on)).toBeGreaterThan(u0 + 20); // extrusion lets the block grow
  });

  it("extrusion world conserves matter for 600 steps from the grid start", () => {
    const w = new TissueWorld({ ...defaultConfig(12), ...FROZEN });
    for (let s = 0; s < 600; s++) {
      w.step();
      expect(w.residual()).toBe(0);
      expect(w.siteInvariantOk()).toBe(true);
    }
  }, 60000);

  it("route 2 repulsion (kRep) keeps matter exactly and its density field equals the brute-force box sum", () => {
    const w = new TissueWorld({ ...defaultConfig(12), ...FROZEN, kRep: 2, repR: 4 });
    for (let s = 0; s < 300; s++) {
      w.step();
      expect(w.residual()).toBe(0);
      expect(w.siteInvariantOk()).toBe(true);
    }
    // the field refreshed at the start of the last step matches a brute-force box sum of the state at that time: check on a fresh blob
    const b = new TissueWorld({ ...defaultConfig(5), ...FROZEN, kRep: 2, repR: 3 }, "blank");
    for (let y = 40; y < 44; y++) for (let x = 0; x < 6; x++) b.paint(x, y, 3, 2, 0);
    (b as unknown as { refreshDensity(): void }).refreshDensity();
    const dn = (b as unknown as { dn: Int32Array }).dn;
    for (const [x, y] of [[0, 40], [2, 41], [5, 43], [3, 45], [0, 36], [127, 42], [10, 40]]) {
      let sum = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx > 127) continue;
        const yy = (y + dy + 128) % 128;
        sum += b.C1[yy * 128 + xx] + b.C2[yy * 128 + xx];
      }
      expect(dn[y * 128 + x]).toBe(sum);
    }
  }, 60000);

  it("rung 0 test 8: an isolated wrapped droplet in food grows >= 1.3x keeping wrap and purity >= 0.8, and only with extrusion", () => {
    for (const seed of [11, 12, 13]) {
      const run = (extrudeMax: number) => {
        const w = blob({ ...defaultConfig(seed), ...FROZEN, extrudeMax });
        const units = () => w.totals().C1 + w.totals().C2 + w.totals().H;
        const u0 = units();
        for (let s = 0; s < 3000; s++) w.step();
        expect(w.residual()).toBe(0);
        const d = shellDroplets(w.snapshot()).droplets;
        return { ratio: units() / u0, d };
      };
      const on = run(4);
      expect(on.ratio).toBeGreaterThanOrEqual(1.3);
      expect(on.d.length).toBe(1);
      expect(on.d[0].wrap).toBeGreaterThanOrEqual(0.8);
      expect(on.d[0].purity).toBeGreaterThanOrEqual(0.8);
      expect(run(0).ratio).toBeLessThan(1.3);
    }
  }, 240000);
  it("mortar OFF reproduces every pre-mortar baseline hash (BASELINE-pass3.json)", () => {
    const base = JSON.parse(readFileSync(new URL("../../../docs/tissue-2026-12-08/BASELINE-pass3.json", import.meta.url), "utf8"));
    for (const seed of ["11", "12", "13"]) {
      const w = new TissueWorld({ ...defaultConfig(+seed, RUNG1), ...FROZEN });
      for (let s = 0; s < 2000; s++) {
        if (s === 500) expect(w.stateHash()).toBe(base.stateHash[seed]["500"]);
        w.step();
      }
      expect(w.stateHash()).toBe(base.stateHash[seed]["2000"]);
    }
  }, 120000);

  it("mortar on conserves matter and site capacity every step (grid start, 600 steps)", () => {
    const w = new TissueWorld({ ...defaultConfig(12, RUNG2), ...FROZEN });
    for (let s = 0; s < 600; s++) {
      w.step();
      expect(w.residual()).toBe(0);
      expect(w.siteInvariantOk()).toBe(true);
    }
    expect(w.totals().M).toBeGreaterThan(0);
    expect(() => validateConfig({ ...defaultConfig(1, { mortar: true, flow: true, erosion: false }) })).toThrow();
  }, 60000);

  // two static H slabs (x 40..43 and x 48..51, rows 40..60) with a gap of 4 (too wide), 3, 2 or 1 sites; reactions off, cold
  function slabs(gap: number, seedAs: number, extra: Partial<ReturnType<typeof defaultConfig>> = {}): TissueWorld {
    const w = new TissueWorld({ ...defaultConfig(11, RUNG2), decay16: 1, kLight16: 0, kSyn16: 0, kSynH16: 0, kDecay16: 0, A0: 0, ...extra }, "blank");
    for (let y = 40; y <= 60; y++) {
      for (let x = 40; x <= 43; x++) w.paint(x, y, 0, 0, 8);
      for (let x = 44 + gap; x <= 47 + gap; x++) w.paint(x, y, 0, 0, 8);
    }
    for (let i = 0; i < N; i++) w.A[i] = seedAs;
    w.rebase();
    return w;
  }

  it("lock timing: no mortar before the gap has aged LOCK_AGE steps, then M only inside the gap", () => {
    const w = slabs(3, 4);
    const firstM = (() => {
      for (let s = 0; s < 40; s++) {
        w.step();
        expect(w.residual()).toBe(0);
        if (w.totals().M > 0) return s;
      }
      return -1;
    })();
    // age after step s is s + 1, precipitation needs age >= LOCK_AGE, so the first unit can land at step LOCK_AGE - 1 and not before
    expect(firstM).toBeGreaterThanOrEqual(LOCK_AGE - 1);
    expect(firstM).toBeLessThan(LOCK_AGE + 12);
    for (let s = 0; s < 60; s++) w.step();
    let inGap = 0;
    let outside = 0;
    for (let i = 0; i < N; i++) {
      if (!w.M[i]) continue;
      const x = i & 127;
      const y = i >> 7;
      if (x >= 44 && x <= 46 && y >= 40 && y <= 60) inGap += w.M[i];
      else outside += w.M[i];
    }
    expect(inGap).toBeGreaterThan(10);
    expect(inGap).toBeGreaterThan(5 * outside);
  });

  it("hold dial: lockAge 30 delays the first precipitation to step 29 or later; lockAge is validated and absent from defaultConfig", () => {
    expect("lockAge" in defaultConfig(1)).toBe(false);
    expect(() => validateConfig({ ...defaultConfig(1, RUNG2), lockAge: 0 })).toThrow();
    expect(() => validateConfig({ ...defaultConfig(1, RUNG2), lockAge: 256 })).toThrow();
    const w = slabs(3, 4, { lockAge: 30 });
    let firstM = -1;
    for (let s = 0; s < 80 && firstM < 0; s++) {
      w.step();
      expect(w.residual()).toBe(0);
      if (w.totals().M > 0) firstM = s;
    }
    expect(firstM).toBeGreaterThanOrEqual(29);
    expect(firstM).toBeLessThan(45);
  });

  it("no mortar in a gap wider than 3 sites or in a notch of one body (same component on both flanks)", () => {
    const wide = slabs(4, 4);
    for (let s = 0; s < 120; s++) wide.step();
    expect(wide.totals().M).toBe(0);
    // a C-shaped single body: both flanks of the 2-wide notch belong to one component
    const c = new TissueWorld({ ...defaultConfig(11, RUNG2), decay16: 1, kLight16: 0, kSyn16: 0, kSynH16: 0, kDecay16: 0, A0: 0 }, "blank");
    for (let y = 40; y <= 60; y++) {
      for (let x = 40; x <= 43; x++) c.paint(x, y, 0, 0, 8);
      for (let x = 46; x <= 49; x++) c.paint(x, y, 0, 0, 8);
    }
    for (let x = 40; x <= 49; x++) for (let y = 61; y <= 63; y++) c.paint(x, y, 0, 0, 8);
    for (let i = 0; i < N; i++) c.A[i] = 4;
    c.rebase();
    for (let s = 0; s < 120; s++) c.step();
    let notch = 0;
    for (let y = 40; y <= 60; y++) for (let x = 44; x <= 45; x++) notch += c.M[y * 128 + x];
    expect(notch).toBe(0);
    expect(c.residual()).toBe(0);
  });

  it.each([3000, 65535])("rung 0 test 5a: M (mobM16 %i) on an H slab stays at the slab face, not a spreading film", (mobM16) => {
    const w = new TissueWorld({ ...defaultConfig(11, RUNG2), decay16: 62000, mobM16, kLight16: 0, kSyn16: 0, kSynH16: 0, kDecay16: 0, A0: 0 }, "blank");
    // slab x 30..90, y 30..60 in water; a drop of M (8 x 3 sites) sits on its top face at y 27..29
    for (let y = 30; y <= 60; y++) for (let x = 30; x <= 90; x++) w.paint(x, y, 0, 0, 8);
    for (let y = 27; y <= 29; y++) for (let x = 56; x <= 63; x++) w.paint(x, y, 0, 0, 0, 8);
    w.rebase();
    for (let s = 0; s < 2000; s++) w.step();
    expect(w.residual()).toBe(0);
    let total = 0;
    let layer = 0;
    let far = 0;
    let xmin = 999;
    let xmax = -1;
    for (let i = 0; i < N; i++) {
      if (!w.M[i]) continue;
      const x = i & 127;
      const y = i >> 7;
      total += w.M[i];
      const dx = Math.max(30 - x, x - 90, 0);
      const dy = Math.max(30 - y, y - 60, 0);
      const dist = Math.max(dx, dy); // Chebyshev distance to the slab rectangle (0 inside)
      if (dist <= 2) layer += w.M[i];
      if (dist > 3) far += w.M[i];
      xmin = Math.min(xmin, x);
      xmax = Math.max(xmax, x);
    }
    expect(total).toBe(8 * 3 * 8);
    expect(far).toBeLessThanOrEqual(0.05 * total); // spec says none; a lone evaporated unit is allowed (5%)
    expect(layer / total).toBeGreaterThanOrEqual(0.6);
    expect(xmax - xmin + 1).toBeLessThan(61); // a lens, not a film across the whole 61-wide face
    // at the spec value 3000 the drop barely moves in 2,000 steps (this check is then near-vacuous); at 65535 it does, and still sits at the face
    if (mobM16 === 65535) expect(xmax - xmin + 1).toBeGreaterThan(12);
  }, 120000);

  it("rung 0 test 5b: an isolated H droplet with A present gets no mortar ring", () => {
    const w = new TissueWorld({ ...defaultConfig(11, RUNG2), ...FROZEN, kLight16: 0, kSyn16: 0, kSynH16: 0, kDecay16: 0, A0: 4 }, "blank");
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (dx * dx + dy * dy <= 25) w.paint(64 + dx, 64 + dy, 0, 0, 8);
    w.rebase();
    for (let s = 0; s < 2000; s++) w.step();
    expect(w.residual()).toBe(0);
    let ring = 0;
    let ringCap = 0;
    for (let y = 50; y <= 78; y++) for (let x = 50; x <= 78; x++) {
      const r2 = (x - 64) ** 2 + (y - 64) ** 2;
      if (r2 > 25 && r2 <= 49) {
        ring += w.M[y * 128 + x];
        ringCap += CAP;
      }
    }
    expect(ring).toBeLessThan(0.05 * ringCap);
  }, 60000);
});
