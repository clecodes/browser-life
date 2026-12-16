/**
 * Regression tests for the adversarial review of the CPU twin (2026-11-28), one block per finding key. Each test was
 * written to fail on the kernel as it stood at 0e6cebd6 and pass after the fix.
 */
import { describe, expect, it } from 'vitest';
import { isReleaseOnly, phaseAStrictVerdict, phaseAVerdict, runGate, runPhaseA, type GateResult } from '../../../tools/softroam3d.ts';
import {
  CELL_FIELDS, coarseIndex, defaultRoam3dConfig, foundRoam3d, KIND_MOUTH, R3_PLANS, r3Spaced, roam3dParams, Roam3dWorld,
  type Roam3dConfig, type Roam3dFounder,
} from '../src/index.ts';

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });

const still = { chase: 0, drive: 0, turn: -512, lift: 0 } as const;

function deadSlotsZero(w: Roam3dWorld): boolean {
  const c = w.cells;
  for (let s = 0; s < w.dims.cap; s++) {
    if (c.alive[s]) continue;
    for (const f of CELL_FIELDS) if (c[f][s] !== 0) return false;
  }
  return true;
}

/** Set a live cell's store, paying the difference to or from the reservoir so matter stays exact. */
function setStore(w: Roam3dWorld, s: number, v: number): void {
  w.reservoir += w.cells.store[s] - v;
  w.cells.store[s] = v;
}

describe('flow-overdraft', () => {
  /** A mother holding 800 with nine daughters holding 16, at flow 1/8 (98 a link from the same snapshot). */
  function star(): { w: Roam3dWorld; m: number; ds: number[] } {
    const w = new Roam3dWorld(small(1, { flow: 1 / 8, startPatches: 0, life: undefined }));
    const cx = 16384, cy = 8192, cz = 16384;
    const fs: Roam3dFounder[] = [{ ...still, x: cx, y: cy, z: cz, plan: R3_PLANS.speck, family: 1 }];
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      fs.push({ ...still, x: cx + Math.round(1024 * Math.cos(a)), y: cy, z: cz + Math.round(1024 * Math.sin(a)), plan: R3_PLANS.speck, family: 1 });
    }
    fs.push({ ...still, x: cx, y: cy + 1024, z: cz, plan: R3_PLANS.speck, family: 1 });
    const slots = w.found(fs);
    expect(slots.every((s) => s >= 0)).toBe(true);
    const [m, ...ds] = slots;
    setStore(w, m, 800);
    for (const d of ds) { setStore(w, d, 16); w.cells.mother[d] = m; }
    expect(w.residual()).toBe(0);
    return { w, m, ds };
  }

  it('budgets a donor\'s outgoing flows against its snapshot store, then death puts the rest in the water', () => {
    const { w, m, ds } = star();
    const c = w.cells;
    w.flow();
    // Demand 9 x 98 = 882 > 800: each link moves min(98, floor(800 / 9)) = 88.
    expect(c.store[m]).toBe(800 - 9 * 88);
    for (const d of ds) expect(c.store[d]).toBe(16 + 88);
    expect(w.residual()).toBe(0);
    const v = coarseIndex(w.dims, c.x[m], c.y[m], c.z[m]);
    const water0 = w.fields.waterFood[v];
    w.die();
    expect(c.alive[m]).toBe(0);
    expect(w.fields.waterFood[v]).toBe(water0 + 8);
    for (const d of ds) { expect(c.alive[d]).toBe(1); expect(c.mother[d]).toBe(-1); }
    expect(w.residual()).toBe(0);
    expect(deadSlotsZero(w)).toBe(true);
    expect(w.digest()).toBe('e07420af60fa4cc2');
  });

  it('keeps every store non-negative under heavy flow on a whole run', () => {
    const w = foundRoam3d(small(2, { flow: 1 / 8 }));
    for (let i = 0; i < 300; i++) {
      w.stepOnce();
      for (const s of w.liveSlots()) if (w.cells.store[s] < 0) throw new Error(`negative store at step ${w.step}`);
      expect(w.residual()).toBe(0);
    }
  });
});

describe('step-rollover', () => {
  it('the step is a u32: 2^32 restores as 0 and steps as 0 does', () => {
    const a = foundRoam3d(small(4));
    a.advance(5);
    const snap = a.snapshot();
    const b = new Roam3dWorld(small(4));
    const c = new Roam3dWorld(small(4));
    b.restore({ ...snap, step: 0 });
    c.restore({ ...snap, step: 2 ** 32 });
    expect(c.step).toBe(0);
    expect(c.digest()).toBe(b.digest());
    b.stepOnce();
    c.stepOnce();
    expect(c.digest()).toBe(b.digest());
  });

  it('wraps from 0xffffffff to 0 and on, pinned', () => {
    const a = foundRoam3d(small(4));
    a.advance(5);
    const w = new Roam3dWorld(small(4));
    w.restore({ ...a.snapshot(), step: 0xffffffff });
    expect(w.digest()).toBe('ff13e824ff8bd751');
    w.stepOnce();
    expect(w.step).toBe(0);
    expect(w.digest()).toBe('4d4747d530b37420');
    w.stepOnce();
    expect(w.step).toBe(1);
    expect(w.digest()).toBe('2f852f6ddd211758');
    expect(w.residual()).toBe(0);
  });

  it('the seal runs across the wrap', () => {
    const w = new Roam3dWorld(small(3, { kinds: true, drain: 4, seal: 100, startPatches: 0 }));
    const [s] = w.found([{ ...still, x: 10000, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 1 }]);
    const snap = w.snapshot();
    snap.cells.since[s] = 0xfffffff0 | 0; // released 16 steps before the wrap
    const sealedAt = (step: number): boolean => {
      w.restore({ ...snap, step });
      return (w as unknown as { sealed(s: number): boolean }).sealed(s);
    };
    expect(sealedAt(0xfffffff0)).toBe(true);
    expect(sealedAt(0xffffffff)).toBe(true);
    expect(sealedAt(0)).toBe(true);
    expect(sealedAt(83)).toBe(true);
    expect(sealedAt(84)).toBe(false);
  });
});

describe('founder-spacing', () => {
  it('the spacing test is u32-exact at the attempt the review named (seed 1, try 11)', () => {
    // A literal u32 square sum of this delta wraps to 20,661,289, under 5181^2; the true squared distance is 4,315,628,585.
    expect((Math.imul(63736, 63736) + Math.imul(15917, 15917)) >>> 0).toBe(20661289);
    expect(r3Spaced(63736, 15917, 5181)).toBe(true);
    expect(r3Spaced(-5180, 0, 5181)).toBe(false);
    expect(r3Spaced(3663, 3663, 5181)).toBe(false); // 2 * 3663^2 = 26,835,138 < 5181^2 = 26,842,761
    expect(r3Spaced(3664, 3664, 5181)).toBe(true);
    let h = 7;
    for (let i = 0; i < 20000; i++) {
      h = (Math.imul(h, 0x2c1b3c6d) + 0x297a2d39) >>> 0;
      const dx = ((h & 0x1ffff) - 65536) | 0;
      const dz = (((h >>> 15) & 0x1ffff) - 65536) | 0;
      const gap = 1 + ((h >>> 3) & 0x7fff);
      expect(r3Spaced(dx, dz, gap), `${dx} ${dz} ${gap}`).toBe(dx * dx + dz * dz >= gap * gap);
    }
  });
});

describe('restore-validation', () => {
  it('rejects a snapshot of another geometry with the same cap, leaving the world untouched', () => {
    const a = foundRoam3d(small(1, { size: 16, height: 8 }));
    a.advance(3);
    const b = foundRoam3d(small(1));
    const twin = foundRoam3d(small(1));
    b.advance(3);
    twin.advance(3);
    const d0 = b.digest();
    expect(() => b.restore(a.snapshot())).toThrow();
    expect(b.digest()).toBe(d0);
    b.advance(20);
    twin.advance(20);
    expect(b.digest()).toBe(twin.digest());
  });

  it('rejects a bad length late in the snapshot before writing anything', () => {
    const b = foundRoam3d(small(1));
    const twin = foundRoam3d(small(1));
    b.advance(3);
    twin.advance(3);
    const other = foundRoam3d(small(1));
    other.advance(7);
    const snap = other.snapshot();
    const bad = { ...snap, fields: { ...snap.fields, scent: new Uint32Array(snap.fields.scent.length - 1) } };
    const d0 = b.digest();
    expect(() => b.restore(bad)).toThrow();
    expect(b.digest()).toBe(d0);
    b.advance(20);
    twin.advance(20);
    expect(b.digest()).toBe(twin.digest());
  });

  it('rejects a snapshot made under other rule params, and bad scalars', () => {
    const a = foundRoam3d(small(1, { flow: 1 / 32 }));
    const b = foundRoam3d(small(1));
    expect(() => b.restore(a.snapshot())).toThrow(/params/);
    const s = b.snapshot();
    expect(() => b.restore({ ...s, reservoir: -1 })).toThrow();
    expect(() => b.restore({ ...s, step: 1.5 })).toThrow();
    expect(() => b.restore({ ...s, nextCid: 0 })).toThrow();
    const cells = { ...s.cells, store: s.cells.store.slice() };
    cells.store[b.liveSlots()[0]] += 1; // matter no longer adds up
    expect(() => b.restore({ ...s, cells })).toThrow();
    expect(() => b.restore(s)).not.toThrow();
  });
});

describe('snow-stall', () => {
  it('a single unit high in the water reaches the floor', () => {
    // patchFood = matter: once the unit is taken from the reservoir no scheduled patch can fall.
    const w = new Roam3dWorld(small(1, { startPatches: 0, patchFood: 40000 }));
    const d = w.dims;
    const top = ((d.cy - 1) * d.cz + 3) * d.cx + 5;
    w.fields.waterFood[top] = 1;
    w.reservoir -= 1;
    let landed = -1;
    for (let i = 0; i < 4000 && landed < 0; i++) {
      w.stepOnce();
      expect(w.residual()).toBe(0);
      if (w.fields.waterFood.every((v) => v === 0)) landed = w.step;
    }
    expect(landed).toBeGreaterThan(0);
    // Then floor recycling takes it back to the reservoir.
    for (let i = 0; i < 20000 && w.reservoir < 40000; i++) w.stepOnce();
    expect(w.reservoir).toBe(40000);
  });
});

describe('hunt-off-condition', () => {
  it('sight, shellBite and shellLeak need kinds; drain and seal do not', () => {
    // Engulf (contract section 4.7): drain and seal run without kinds.
    expect(() => roam3dParams(small(1, { kinds: false, drain: 4 }))).not.toThrow();
    expect(() => roam3dParams(small(1, { drain: 4 }))).not.toThrow();
    expect(() => roam3dParams(small(1, { kinds: false, drain: 4, seal: 0 }))).not.toThrow();
    expect(() => roam3dParams(small(1, { drain: 1, seal: 150 }))).not.toThrow();
    expect(() => roam3dParams(small(1, { kinds: true, drain: 4 }))).not.toThrow();
    expect(() => roam3dParams(small(1, { kinds: false }))).not.toThrow();
    expect(() => roam3dParams(small(1, { sight: 5, drain: 4 }))).toThrow(/kinds/);
    expect(() => roam3dParams(small(1, { kinds: false, sight: 5, drain: 4 }))).toThrow(/kinds/);
    expect(() => roam3dParams(small(1, { shellBite: 0.5 }))).toThrow(/kinds/);
    expect(() => roam3dParams(small(1, { shellLeak: 0.5 }))).toThrow(/kinds/);
    expect(() => roam3dParams(small(1, { seal: 10 }))).toThrow(/seal needs drain/);
  });
});

describe('weak-pins', () => {
  /** A two-cell body whose front cell is a mouth, beside a lone plain cell 1100 units ahead of the mouth. */
  function bite(): { w: Roam3dWorld; m: number; tail: number; prey: number } {
    const w = new Roam3dWorld(small(3, { kinds: true, drain: 4, seal: 0, startPatches: 0, life: undefined }));
    const [m, tail, prey] = w.found([
      { ...still, x: 10000, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 1 },
      { ...still, x: 8976, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 1 },
      { ...still, x: 11100, y: 6000, z: 10000, plan: R3_PLANS.speck, family: 2 },
    ]);
    w.cells.mother[tail] = m;
    w.cells.kind[m] = KIND_MOUTH;
    return { w, m, tail, prey };
  }

  it('touch moves exactly min(drain, store / takers) from prey to mouth', () => {
    const { w, m, tail, prey } = bite();
    const c = w.cells;
    w.labelBodies();
    w.bodyStats();
    w.buildHash();
    const before = [c.store[m], c.store[tail], c.store[prey]];
    w.touch();
    expect([c.store[m] - before[0], c.store[tail] - before[1], c.store[prey] - before[2]]).toEqual([4, 0, -4]);
    expect(w.drained).toBe(4);
    expect(w.residual()).toBe(0);
  });

  it('a full step with a touch transfer, pinned', () => {
    const { w } = bite();
    w.stepOnce();
    expect(w.census().drained).toBe(4);
    expect(w.residual()).toBe(0);
    expect(w.digest()).toBe('9d38be5dd4e5bb99');
  });
});

describe('gate-verdict', () => {
  const tiny = { size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6 };

  it('evaluates on a fixed cadence whatever the logging cadence', () => {
    const a = runGate({ seed: 1, steps: 400, every: 50, overrides: tiny });
    const b = runGate({ seed: 1, steps: 400, every: 400, overrides: tiny });
    // Census lines follow --every; the evaluations and the result do not.
    const strip = (r: Record<string, unknown>): Record<string, unknown> => ({ ...r, stepsPerSecond: 0, lines: [] });
    expect(strip(a as unknown as Record<string, unknown>)).toEqual(strip(b as unknown as Record<string, unknown>));
    expect(a.evaluations).toBe(5);
  });

  it('fails on extinction with a reason', () => {
    const r = runGate({ seed: 1, steps: 400, every: 400, overrides: { ...tiny, matter: 500, patchFood: 400, startPatches: 0, leakCell: 1 } });
    expect(r.run.pass).toBe(false);
    expect(r.run.reasons.join(' ')).toMatch(/extinct|no live cells/);
  });
});

describe('gate-aggregate', () => {
  const tiny = { size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6 };

  it('a short run is a per-run result that says it is not the year and carries no Phase A verdict', () => {
    // At 35d54d22, `gate --seed 1 --steps 1` printed verdict.pass = true.
    const r = runGate({ seed: 1, steps: 1, overrides: tiny });
    expect(r.run.pass).toBe(true);
    expect(r.fullYear).toBe(false);
    expect(r.note).toMatch(/shorter than the Phase A year/);
    expect('verdict' in r).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/phaseA|verdict/);
  });

  const fake = (seed: number, over: Partial<GateResult> = {}): GateResult => ({
    seed, steps: 12000, stepsRun: 12000, place: 'neutral', overrides: {}, run: { pass: true, reasons: [] }, fullYear: true, minShare: 0.1,
    minShareAfterTransient: 0.31,
    ...over,
  } as GateResult);

  it('passes four distinct full-year default runs that each pass, and nothing less', () => {
    expect(phaseAVerdict([fake(11), fake(23), fake(37), fake(58)])).toEqual({ pass: true, reasons: [] });
    // A share that falls to 0 mid-year: the pre-stated bar (final share, second-half mean) passes it; the strict reading
    // (share >= 0.30 at every evaluation from step 1,000 on; third review, 2026-11-28) fails it.
    const dip = [fake(11, { minShare: 0, minShareAfterTransient: 0 }), fake(23), fake(37), fake(58)];
    expect(phaseAVerdict(dip).pass).toBe(true);
    expect(phaseAStrictVerdict(dip).pass).toBe(false);
    const fails: [string, GateResult[], RegExp][] = [
      ['three seeds', [fake(11), fake(23), fake(37)], /fewer than 4/],
      ['a repeated seed', [fake(11), fake(23), fake(37), fake(37)], /repeated/],
      ['a short run', [fake(11), fake(23), fake(37), fake(58, { steps: 11999, stepsRun: 11999, fullYear: false })], /shorter than the year/],
      ['a failed run', [fake(11), fake(23), fake(37), fake(58, { run: { pass: false, reasons: ['extinct'] } })], /seed 58: extinct/],
      ['an override', [fake(11), fake(23), fake(37), fake(58, { overrides: { lift: 0 } })], /not the default config/],
      ['floor founders', [fake(11), fake(23), fake(37), fake(58, { place: 'floor' })], /not the default config/],
      ['no runs', [], /0 distinct seeds/],
    ];
    for (const [name, rs, why] of fails) {
      const v = phaseAVerdict(rs);
      expect(v.pass, name).toBe(false);
      expect(v.reasons.join(' '), name).toMatch(why);
    }
  });

  it('runPhaseA runs every seed and judges them together: a 30-step run is short of the year, so it fails', () => {
    const lines: string[] = [];
    const out = runPhaseA({ seeds: [11, 23, 37, 58], steps: 30, every: 10, log: (l) => lines.push(l) });
    expect(out.results.map((r) => r.seed)).toEqual([11, 23, 37, 58]);
    expect(Object.keys(out.minShareBySeed).sort()).toEqual(['11', '23', '37', '58']);
    expect(out.phaseA.pass).toBe(false);
    expect(out.phaseA.reasons.filter((r) => /shorter than the year/.test(r)).length).toBe(4);
    for (const r of out.results) expect(r.lines.map((l) => l.step)).toEqual([10, 20, 30]);
    expect(lines.some((l) => l.startsWith('seed 58 step 30 '))).toBe(true);
    expect(out.minShareNote).toMatch(/^reported, not judged/);
    expect(out.heldOut).toBe(true);
  }, 120_000);

  it('release-only: the speck plan is, the planted bodied plans are not, and a plan whose mode 0 lets go then rests is', () => {
    const w = new Roam3dWorld(small(1, { startPatches: 0 }));
    const mk = (plan: readonly number[], x: number) => w.found([{ ...still, x, y: 6000, z: 6000, plan, family: 1 }])[0];
    const speck = mk(R3_PLANS.speck, 2000);
    const line = mk(R3_PLANS.line, 6000);
    const bush = mk(R3_PLANS.bush, 10000);
    // Line with mode 0 mutated to "let go, then rest at 15": its current plan can never keep a daughter (a daughter's plan
    // copy could still bring a keep act back, so this says nothing about the lineage's future).
    const lone = mk(R3_PLANS.line.map((e, m) => (m === 0 ? (4 | (1 << 4) | (15 << 8)) : e)), 14000);
    expect(isReleaseOnly(w, speck)).toBe(true);
    expect(isReleaseOnly(w, line)).toBe(false);
    expect(isReleaseOnly(w, bush)).toBe(false);
    expect(isReleaseOnly(w, lone)).toBe(true);
    // A cell already past the release, in a mode that keeps, is not.
    w.cells.mode[lone] = 3;
    expect(isReleaseOnly(w, lone)).toBe(false);
  });
});

describe('gate-controls', () => {
  it('absent control keys run the default path; floor founders start on the floor', () => {
    const a = foundRoam3d(small(1));
    const b = foundRoam3d(small(1), { place: 'neutral' });
    expect(b.digest()).toBe(a.digest());
    const f = foundRoam3d(small(1), { place: 'floor' });
    const live = f.liveSlots();
    expect(live.length).toBe(a.liveSlots().length);
    for (const s of live) expect(f.cells.y[s]).toBeLessThanOrEqual(1024);
  });

  it('thrust off: no cell thrusts or pays a move cost', () => {
    const w = foundRoam3d(small(1, { thrust: false }));
    const r0 = w.reservoir;
    w.labelBodies();
    w.bodyStats();
    w.commands();
    expect(w.reservoir).toBe(r0);
    expect(roam3dParams(small(1, { thrust: false })).thrustOn).toBe(0);
    expect(roam3dParams(small(1)).thrustOn).toBe(1);
  });
});
