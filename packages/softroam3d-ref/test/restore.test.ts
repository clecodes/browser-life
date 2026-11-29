/**
 * Regression tests for the second adversarial review (2026-11-28), finding `restore-invariants`: `restore` (and, through
 * the same `checkRoam3dState`, `Roam3dGpu.upload`) must refuse any state the step cannot hold, before writing anything,
 * and must take every state the step does produce. Written to fail on the kernel at 35d54d22 (a live cell with mode 16
 * restored, then the next division threw on plan word 8 of 8; a self-mother and a one-sided brace were taken).
 */
import { describe, expect, it } from 'vitest';
import {
  checkRoam3dState, defaultRoam3dConfig, foundRoam3d, KIND_MOUTH, KIND_SHELL, R3_PITCH_MAX, R3_PLANS, R3_TURN_MAX,
  Roam3dWorld, type Roam3dConfig, type Roam3dFounder, type Roam3dSnapshot,
} from '../src/index.ts';

const small = (seed: number, extra: Partial<Roam3dConfig> = {}): Roam3dConfig =>
  ({ ...defaultRoam3dConfig(), size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6, seed, ...extra });
const HUNT: Partial<Roam3dConfig> = { kinds: true, drain: 4, sight: 5, shellBite: 0.5 };
const CTRL: Partial<Roam3dConfig> = { thrust: false, scentIters: 3, sink: 1, recycle: 0, patchRadius: 4, patchEvery: 5 };
const still = { chase: 0, drive: 0, turn: -512, lift: 0 } as const;

const check = (w: Roam3dWorld, s: Roam3dSnapshot = w.snapshot()): void => checkRoam3dState(s, w.dims, w.params, w.paramsKey);

/** Restore a snapshot into a fresh world and compare digests. */
function roundTrip(cfg: Roam3dConfig, w: Roam3dWorld): void {
  const b = new Roam3dWorld(cfg);
  b.restore(w.snapshot());
  expect(b.digest()).toBe(w.digest());
}

describe('restore-invariants: every state the step produces is taken', () => {
  const runs: [string, Roam3dConfig, number][] = [
    ['small seed 1', small(1), 600],
    ['small seed 2', small(2), 600],
    ['HUNT seed 1', small(1, HUNT), 600],
    ['HUNT seed 7', small(7, HUNT), 600],
    ['controls seed 3', small(3, CTRL), 300],
    ['default aquarium seed 1', defaultRoam3dConfig(), 200],
  ];
  type Seen = { braces: number; mothers: number; braceCut: number; reuse: number; shells: number; mouths: number; deaths: number };
  /**
   * One run of the sweep: every step's state passes the check and snapshots round-trip; returns what the run met. Each
   * run is done once and remembered, so the coverage test below gets the same counts whether it runs after the per-run
   * tests or alone (`-t 'the sweep met'`), when it runs the sweep itself.
   */
  const done = new Map<string, Seen>();
  function sweep(name: string, cfg: Roam3dConfig, steps: number): Seen {
    const had = done.get(name);
    if (had) return had;
    const seen: Seen = { braces: 0, mothers: 0, braceCut: 0, reuse: 0, shells: 0, mouths: 0, deaths: 0 };
    const w = foundRoam3d(cfg);
    check(w);
    let prev = w.snapshot();
    for (let t = 1; t <= steps; t++) {
      w.stepOnce();
      const cur = w.snapshot();
      check(w, cur);
      if (t % 25 === 0 || t === steps) roundTrip(cfg, w);
      const p = prev.cells, c = cur.cells;
      for (let s = 0; s < w.dims.cap; s++) {
        if (!c.alive[s]) continue;
        if (c.mother[s] >= 0) seen.mothers++;
        if (c.kind[s] === KIND_SHELL) seen.shells++;
        if (c.kind[s] === KIND_MOUTH) seen.mouths++;
        for (const k of [0, 1, 2, 3]) if (c[`brace${k}`][s] >= 0) seen.braces++;
        if (!p.alive[s]) continue;
        if (p.cid[s] !== c.cid[s]) { seen.reuse++; continue; }
        // A surviving cell lost a brace because its partner died.
        for (const k of [0, 1, 2, 3]) {
          const q = p[`brace${k}`][s];
          if (q >= 0 && (c.cid[q] !== p.cid[q] || !c.alive[q]) && c[`brace${k}`][s] < 0) seen.braceCut++;
        }
      }
      prev = cur;
    }
    seen.deaths += w.deaths;
    expect(w.residual()).toBe(0);
    done.set(name, seen);
    return seen;
  }
  for (const [name, cfg, steps] of runs) {
    it(`${name}: every step's state passes the check, and snapshots round-trip`, () => {
      sweep(name, cfg, steps);
    }, 120_000);
  }

  it('the sweep met braces, mother links, deaths, braces cut by a death, reused slots, shells and mouths', () => {
    // Otherwise it proves nothing about the checks of those fields. Summed over every run (run here if not yet run).
    const total: Seen = { braces: 0, mothers: 0, braceCut: 0, reuse: 0, shells: 0, mouths: 0, deaths: 0 };
    for (const [name, cfg, steps] of runs) {
      const s = sweep(name, cfg, steps);
      for (const k of Object.keys(total) as (keyof Seen)[]) total[k] += s[k];
    }
    for (const [k, v] of Object.entries(total)) expect(v, k).toBeGreaterThan(0);
  }, 600_000);

  it('hand-built states round-trip: a store below minStore, stale roots after added mother links, coincident cells', () => {
    const cfg = small(1, { startPatches: 0, life: undefined });
    const w = new Roam3dWorld(cfg);
    const fs: Roam3dFounder[] = [];
    for (let i = 0; i < 10; i++) fs.push({ ...still, x: 2000 + i * 1500, y: 6000, z: 6000, plan: R3_PLANS.line, family: 1 });
    const slots = w.found(fs);
    w.reservoir += w.cells.store[slots[0]] - 1;
    w.cells.store[slots[0]] = 1;
    for (let i = 2; i < 6; i++) w.cells.mother[slots[i]] = slots[i - 1];
    w.cells.x[slots[8]] = w.cells.x[slots[9]];
    check(w);
    roundTrip(cfg, w);
    w.advance(20);
    check(w);
    roundTrip(cfg, w);
  });

  it('takes the extremes of every bounded field', () => {
    const cfg = small(1, HUNT);
    const w = foundRoam3d(cfg);
    w.advance(50);
    const snap = w.snapshot();
    const c = snap.cells;
    const s = w.liveSlots()[0];
    const d = w.dims;
    c.x[s] = d.spanXZ - 1; c.z[s] = 0; c.y[s] = d.spanY;
    c.vx[s] = w.params.vMax; c.vy[s] = 0; c.vz[s] = 0;
    c.remX[s] = 15; c.remY[s] = -15;
    c.yaw[s] = 1023; c.pitch[s] = -R3_PITCH_MAX; c.turnYaw[s] = R3_TURN_MAX; c.turnPitch[s] = -R3_TURN_MAX;
    c.gChase[s] = 512; c.gLift[s] = -512; c.kind[s] = KIND_MOUTH; c.fam[s] = 0xffff; c.mode[s] = 15; c.made[s] = 15; c.orient[s] = 3;
    c.plan0[s] = (0x2008 | (0x2ff8 << 16)) | 0; // act 8 (rest), kind 2; act 8, child 15, next 15, kind 2
    c.gx[s] = -(2 ** 31); c.gy[s] = 2 ** 31 - 1; c.since[s] = -1;
    expect(() => check(w, snap)).not.toThrow();
  });
});

describe('restore-invariants: what the step cannot hold is refused before anything is written', () => {
  const cfg = small(1, HUNT);
  const base = foundRoam3d(cfg);
  base.advance(300);
  const plain = small(2);
  const basePlain = foundRoam3d(plain);
  basePlain.advance(100);

  /** A live slot with a brace (and its partner), a slot in a body of several cells, a single-cell body. */
  const pick = (w: Roam3dWorld) => {
    const c = w.cells;
    const live = w.liveSlots();
    const braced = live.find((s) => c.brace0[s] >= 0);
    const free = live.find((s) => c.brace0[s] < 0 && c.brace1[s] < 0 && c.brace2[s] < 0 && c.brace3[s] < 0);
    const inBody = live.find((s) => c.root[s] !== s);
    if (braced === undefined || free === undefined || inBody === undefined) throw new Error('the base state lacks a brace, a free cell or a body');
    return { live, braced, partner: c.brace0[braced], free, inBody };
  };

  /** Edit a copy of the base snapshot, expect restore to throw, and the target world to be untouched. */
  function refuses(w: Roam3dWorld, c0: Roam3dConfig, edit: (s: Roam3dSnapshot, at: ReturnType<typeof pick>) => void, why: RegExp): void {
    const snap = w.snapshot();
    edit(snap, pick(w));
    const target = foundRoam3d(c0);
    target.advance(5);
    const d0 = target.digest();
    expect(() => target.restore(snap)).toThrow(why);
    expect(target.digest()).toBe(d0);
    // The edits keep the matter exact: the refusal is for the rule, not for the sum.
    expect(() => check(w, snap)).toThrow(why);
  }

  const cases: [string, (s: Roam3dSnapshot, at: ReturnType<typeof pick>) => void, RegExp][] = [
    ['mode 16 (plan word 8 of 8)', (s, a) => { s.cells.mode[a.free] = 16; }, /mode = 16/],
    ['mode -1', (s, a) => { s.cells.mode[a.free] = -1; }, /mode = -1/],
    ['made 16', (s, a) => { s.cells.made[a.free] = 16; }, /made = 16/],
    ['orient 4', (s, a) => { s.cells.orient[a.free] = 4; }, /orient = 4/],
    ['kind 3', (s, a) => { s.cells.kind[a.free] = 3; }, /kind = 3/],
    ['fam 0', (s, a) => { s.cells.fam[a.free] = 0; }, /fam = 0/],
    ['fam 65536', (s, a) => { s.cells.fam[a.free] = 65536; }, /fam = 65536/],
    ['a plan entry with act 9', (s, a) => { s.cells.plan3[a.free] = (s.cells.plan3[a.free] & ~15) | 9; }, /plan3/],
    ['a plan entry with bit 14 set', (s, a) => { s.cells.plan2[a.free] |= 0x4000; }, /plan2/],
    ['a plan entry with bit 31 set', (s, a) => { s.cells.plan7[a.free] |= 1 << 31; }, /plan7/],
    ['a plan entry with kind 3', (s, a) => { s.cells.plan0[a.free] |= 0x3000 << 16; }, /plan0/],
    ['x = spanXZ', (s, a) => { s.cells.x[a.free] = 32 * 1024; }, /x = 32768/],
    ['x = -1', (s, a) => { s.cells.x[a.free] = -1; }, /x = -1/],
    ['z = 2^20', (s, a) => { s.cells.z[a.free] = 1 << 20; }, /z = /],
    ['y above the surface', (s, a) => { s.cells.y[a.free] = 16 * 1024 + 1; }, /y = /],
    ['y below the floor', (s, a) => { s.cells.y[a.free] = -1; }, /y = -1/],
    ['vx past vMax', (s, a) => { s.cells.vx[a.free] = 1025; }, /vx = 1025/],
    ['each component at vMax, the speed past it', (s, a) => { s.cells.vx[a.free] = 1024; s.cells.vy[a.free] = 1024; s.cells.vz[a.free] = 0; }, /speed/],
    ['remX 16', (s, a) => { s.cells.remX[a.free] = 16; }, /remX = 16/],
    ['remZ -16', (s, a) => { s.cells.remZ[a.free] = -16; }, /remZ = -16/],
    ['yaw 1024', (s, a) => { s.cells.yaw[a.free] = 1024; }, /yaw = 1024/],
    ['pitch past the cap', (s, a) => { s.cells.pitch[a.free] = R3_PITCH_MAX + 1; }, /pitch = /],
    ['turnYaw past the clamp', (s, a) => { s.cells.turnYaw[a.free] = R3_TURN_MAX + 1; }, /turnYaw/],
    ['turnPitch past the clamp', (s, a) => { s.cells.turnPitch[a.free] = -R3_TURN_MAX - 1; }, /turnPitch/],
    ['a gene of 513', (s, a) => { s.cells.gDrive[a.free] = 513; }, /gDrive = 513/],
    ['a gene of -513', (s, a) => { s.cells.gTurn[a.free] = -513; }, /gTurn = -513/],
    ['a self-mother', (s, a) => { s.cells.mother[a.free] = a.free; }, /mother/],
    ['a mother out of range', (s, a) => { s.cells.mother[a.free] = 1024; }, /mother/],
    ['a self-brace (both ends are the cell)', (s, a) => { s.cells.brace0[a.free] = a.free; s.cells.braceRest0[a.free] = 1024; }, /brace0/],
    ['a one-sided brace', (s, a) => { s.cells.brace0[a.free] = a.partner === a.free ? a.braced : a.partner; s.cells.braceRest0[a.free] = 1024; }, /mutual/],
    ['the same partner braced twice (both ways)', (s, a) => {
      const c = s.cells;
      const p = a.partner;
      const k = [0, 1, 2, 3].find((j) => c[`brace${j}`][a.braced] < 0)!;
      const kp = [0, 1, 2, 3].find((j) => c[`brace${j}`][p] < 0)!;
      if (k === undefined || kp === undefined) throw new Error('no spare brace places');
      c[`brace${k}`][a.braced] = p; c[`braceRest${k}`][a.braced] = c.braceRest0[a.braced];
      const back = [0, 1, 2, 3].find((j) => c[`brace${j}`][p] === a.braced)!;
      c[`brace${kp}`][p] = a.braced; c[`braceRest${kp}`][p] = c[`braceRest${back}`][p];
    }, /twice/],
    ['a brace rest that is not a lattice length', (s, a) => {
      const c = s.cells;
      const back = [0, 1, 2, 3].find((j) => c[`brace${j}`][a.partner] === a.braced)!;
      c.braceRest0[a.braced] = 777; c[`braceRest${back}`][a.partner] = 777;
    }, /braceRest0 777/],
    ['the two ends of a brace with different rests', (s, a) => {
      const c = s.cells;
      const back = [0, 1, 2, 3].find((j) => c[`brace${j}`][a.partner] === a.braced)!;
      c[`braceRest${back}`][a.partner] = c.braceRest0[a.braced] === 1024 ? 2048 : 1024;
    }, /rest/],
    ['an empty brace place with a rest', (s, a) => { s.cells.braceRest3[a.free] = 1024; }, /empty/],
    ['a root that is not its own root', (s, a) => { s.cells.root[a.free] = a.inBody; }, /root/],
    ['a dead root', (s, a) => {
      let dead = 0;
      while (s.cells.alive[dead]) dead++;
      s.cells.root[a.free] = dead;
    }, /root/],
  ];
  for (const [name, edit, why] of cases) it(`refuses ${name}`, () => refuses(base, cfg, edit, why));

  it('refuses kinds without kinds on: a kind of 1 and a plan kind bit', () => {
    refuses(basePlain, plain, (s, a) => { s.cells.kind[a.free] = 1; }, /kind = 1/);
    refuses(basePlain, plain, (s, a) => { s.cells.plan1[a.free] |= 0x1000; }, /plan1/);
  });
});

describe('restore-invariants: defence in depth', () => {
  it('a mode set out of range behind the check reads a masked plan entry instead of throwing', () => {
    const w = foundRoam3d(small(1));
    w.advance(50);
    for (const s of w.liveSlots()) w.cells.mode[s] = 16 + (s & 15);
    expect(() => w.advance(200)).not.toThrow();
    expect(w.residual()).toBe(0);
  });
});

describe('params key across the steer key (Sol review 2026-11-29)', () => {
  it('leaves steerOn 0 out of the key, so a snapshot from before steer existed still restores', () => {
    const w = foundRoam3d(small(1));
    expect(w.paramsKey).not.toContain('steerOn');
    expect(foundRoam3d(small(1, { steer: false })).paramsKey).toBe(w.paramsKey);
    const on = foundRoam3d(small(1, { steer: true }));
    expect(on.paramsKey).toContain('steerOn=1');
    // The key as first published (rule version 2, no steerOn) is the one made now for the default.
    const legacy = Object.entries(w.params).filter(([k]) => k !== 'steerOn').map(([k, v]) => `${k}=${v}`).join(',');
    expect(w.paramsKey).toBe(legacy);
    w.advance(20);
    const snap = { ...w.snapshot(), paramsKey: legacy };
    const b = new Roam3dWorld(small(1));
    b.restore(snap);
    expect(b.digest()).toBe(w.digest());
    // A steered world's snapshot is refused by an unsteered world, and the other way round.
    expect(() => new Roam3dWorld(small(1)).restore(on.snapshot())).toThrow();
    expect(() => new Roam3dWorld(small(1, { steer: true })).restore(w.snapshot())).toThrow();
  });
});
