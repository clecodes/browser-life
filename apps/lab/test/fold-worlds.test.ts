import { describe, expect, it } from 'vitest';
import { FIBER_DIALS, FoldWorld, type Params } from '../src/fold/model.ts';
import { A, B, G, W } from '../src/fold/types.ts';
import { S4, S5, S6, WORLDS, makeWorld, s5FounderGenes, s6FounderGenes, worldSpec } from '../src/fold/worlds.ts';

const TICKS = 100;

describe('fold starting worlds', () => {
  it('have distinct ids, a title, a blurb and a whole-number seed', () => {
    expect(new Set(WORLDS.map((s) => s.id)).size).toBe(WORLDS.length);
    for (const s of WORLDS) {
      expect(s.title.length, s.id).toBeGreaterThan(0);
      expect(s.blurb.length, s.id).toBeGreaterThan(20);
      expect(Number.isInteger(s.seed), s.id).toBe(true);
    }
    expect(WORLDS.filter((s) => s.group === 'specimen').map((s) => s.id)).toEqual(['round', 'lobed', 'branching', 'coral', 'labyrinth']);
    expect(() => worldSpec('nope')).toThrow(/unknown fold world/);
  });

  for (const spec of WORLDS) {
    it(`${spec.id}: builds, runs ${TICKS} ticks with matter exact every tick, and repeats for a fixed seed`, () => {
      const run = (seed: number) => {
        const w = makeWorld(spec.id, seed), m0 = w.matter();
        expect(w.nWall, spec.id).toBeGreaterThan(0);
        expect(w.nGrain, spec.id).toBeGreaterThan(0);
        for (let t = 0; t < TICKS; t++) {
          w.tick();
          expect(w.matter() - m0, `${spec.id} residual at step ${w.step}`).toBe(0);
        }
        expect(w.step).toBe(TICKS);
        return w.digest();
      };
      const a = run(7), b = run(7);
      expect(a).toBe(b);
      // the seed reaches the dynamics: another seed gives another state
      expect(run(8)).not.toBe(a);
    }, 60_000);
  }

  it('makeWorld uses the world seed by default', () => {
    const spec = WORLDS[0];
    expect(makeWorld(spec.id).digest()).toBe(makeWorld(spec.id, spec.seed).digest());
  });

  // Seed 11 of tools/fold/run.ts --stage s5: these bytes were computed once with the tool's own `frand` and founder
  // loop (pasted from run.ts, not from worlds.ts), so a drift in the page's copy shows up here.
  const SEED11 = [
    [215, 68, 73, 67, 60, 111, 173, 87], [198, 49, 50, 8, 38, 110, 133, 162], [141, 131, 98, 45, 27, 134, 141, 163], [147, 127, 95, 70, 64, 114, 99, 153],
    [189, 111, 82, 18, 7, 166, 101, 106], [164, 88, 79, 57, 0, 145, 117, 159], [209, 57, 90, 26, 34, 165, 119, 129], [178, 72, 62, 0, 0, 105, 112, 101],
    [160, 89, 30, 42, 2, 137, 122, 101], [206, 95, 71, 67, 61, 134, 149, 87], [196, 107, 93, 51, 10, 89, 91, 151], [147, 66, 80, 36, 0, 82, 167, 109],
    [194, 51, 42, 32, 0, 112, 102, 156], [134, 94, 47, 35, 48, 150, 82, 141], [156, 98, 98, 22, 32, 147, 90, 124], [203, 61, 36, 55, 37, 85, 125, 95],
  ];

  it('population at seed 11 has the tool\'s founder bytes and is the tool\'s world', () => {
    expect(s5FounderGenes(11)).toEqual(SEED11);
    // the tool's world, made as run.ts makes it, with the bytes above
    const t = new FoldWorld(11, { ...S5 } as Partial<Params>), p = t.p;
    for (let k = 0; k < 16; k++) {
      const cx = p.W * ((k % 4) + 0.5) / 4, cy = p.H * (Math.floor(k / 4) + 0.5) / 4;
      t.addGrains(cx, cy, 12, 190, A); t.addGrains(cx, cy, 12, 60, B); t.addLoop(cx, cy, 12 + 2.2, SEED11[k]);
    }
    t.scatterFood(24000);
    const w = makeWorld('population', 11);
    expect(w.digest()).toBe(t.digest());
    // and the wall beads carry those bytes: each founder ring is one run of slots with its own eight bytes
    const seen = new Set<string>(), s = w.snapshot();
    for (let i = 0; i < s.n; i++) if (s.mat[i] === W) seen.add(Array.from(s.genes.subarray(i * G, i * G + G)).join(','));
    expect([...seen].sort()).toEqual(SEED11.map((g) => g.join(',')).sort());
  });

  // tools/fold/run.ts --stage s6 --arm live: the S5 world and draws, with equalGrowth (bytes 0 and 1 set back to the
  // base 176 and 96 after the draws) and the stage's mutMask 252 and thrust 0.12.
  it('swimmers at seed 11 is the tool\'s s6 live world', () => {
    expect(S6).toEqual({ ...S5, mutMask: 252, thrust: 0.12 });
    const genes = SEED11.map((g) => [176, 96, ...g.slice(2)]);
    expect(s6FounderGenes(11)).toEqual(genes);
    const t = new FoldWorld(11, { ...S5, mutMask: 252, thrust: 0.12 } as Partial<Params>), p = t.p;
    for (let k = 0; k < 16; k++) {
      const cx = p.W * ((k % 4) + 0.5) / 4, cy = p.H * (Math.floor(k / 4) + 0.5) / 4;
      t.addGrains(cx, cy, 12, 190, A); t.addGrains(cx, cy, 12, 60, B); t.addLoop(cx, cy, 12 + 2.2, genes[k]);
    }
    t.scatterFood(24000);
    const w = makeWorld('swimmers', 11);
    expect(w.p.thrust).toBe(0.12);
    expect(w.p.mutMask).toBe(252);
    expect(w.digest()).toBe(t.digest());
  });

  // tools/fold/run.ts --stage s4 --arm soft|stiff: the s4 world with one founder, the base bytes and byte 5
  // (stiffness) set to 32 or 224.
  for (const [id, kb] of [['soft-wall', 32], ['stiff-wall', 224]] as const) {
    it(`${id} at seed 11 is the tool's s4 ${id === 'soft-wall' ? 'soft' : 'stiff'} world`, () => {
      expect(S4).toEqual({ ...FIBER_DIALS, W: 384, H: 384, pinch: true, needA: 2, kWall: 0.0004, kGrain: 0.004, kdGrain: 0.00002, kdWall: 0.000005, kdFiber: 0.0001, kdLoose: 0.003, maxChain: 64, kLight: 0.002, mut: 0.02, mutStep: 8 });
      const genes = [176, 96, 64, 32, 32, kb, 128, 128];
      const t = new FoldWorld(11, { ...S4 } as Partial<Params>), p = t.p;
      t.addGrains(p.W / 2, p.H / 2, 20, 500, A); t.addGrains(p.W / 2, p.H / 2, 20, 170, B); t.addLoop(p.W / 2, p.H / 2, 20 + 2.2, genes);
      t.scatterFood(14000);
      const w = makeWorld(id, 11);
      expect(w.digest()).toBe(t.digest());
      const s = w.snapshot();
      for (let i = 0; i < s.n; i++) if (s.mat[i] === W) expect(Array.from(s.genes.subarray(i * G, i * G + G))).toEqual(genes);
    });
  }
});
