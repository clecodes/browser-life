import { describe, expect, it } from 'vitest';
import { defaultReefConfig, type ReefConfig, ReefWorld } from '../src/reef/model.ts';
import { observeDigest } from '../src/reef/observe.ts';
import { defaultReefConfig as growConfig, ReefGrowWorld } from '../src/reefgrow/model.ts';
import { firstDifference, fullState, observeDigest as growDigest, observeMatter } from '../src/reefgrow/observe.ts';

/** The three conditions of the seed 5-12 confirmation (experiments/confirm/run-reef.ts). */
const ARMS: { name: string; overrides: Partial<ReefConfig> }[] = [
  { name: 'GRAZE_FULL', overrides: { shadows: true, gravity: true, bonds: true, grazing: true, swimming: true } },
  { name: 'SWIM_NO_GRAZE', overrides: { shadows: true, gravity: true, bonds: true, grazing: false, swimming: true } },
  { name: 'GRAZE_NO_SWIM', overrides: { shadows: true, gravity: true, bonds: true, grazing: true, swimming: false } },
];

const STEPS = 2500;

/** Steps both worlds and compares every number of the state: each step for the first 300, then every 20. */
function expectSameTrajectory(frozen: ReefWorld, grow: ReefGrowWorld, label: string): void {
  expect(firstDifference(fullState(frozen), fullState(grow)), `${label} at step 0`).toBe(-1);
  for (let t = 1; t <= STEPS; t++) {
    frozen.step();
    grow.step();
    expect(growDigest(grow), `${label} digest at step ${t}`).toBe(observeDigest(frozen));
    if (t <= 300 || t % 20 === 0) {
      expect(firstDifference(fullState(frozen), fullState(grow)), `${label} at step ${t}`).toBe(-1);
    }
  }
  expect(observeMatter(grow).residual, `${label} residual`).toBe(0);
}

describe('growable Reef kernel equals the frozen kernel when nothing grows', () => {
  for (const arm of ARMS) {
    for (const seed of [1, 3]) {
      it(`${arm.name} seed ${seed}: rates 0, six units, ${STEPS} steps, full state`, () => {
        const frozen = new ReefWorld(defaultReefConfig({ gw: 40, gh: 20, seed, ...arm.overrides }));
        const grow = new ReefGrowWorld(growConfig({ gw: 40, gh: 20, seed, ...arm.overrides }));
        frozen.seedDefaultFounders(24);
        grow.seedDefaultFounders(24);
        expectSameTrajectory(frozen, grow, `${arm.name} s${seed}`);
        expect(grow.cells.length).toBeGreaterThan(0);
        expect(grow.totalDivisions).toBeGreaterThan(100);
        for (const c of grow.cells) expect(c.nHid).toBe(6);
      });
    }
  }

  it('default sandbox config has every frozen key with the frozen value, plus five keys that are off', () => {
    const f = defaultReefConfig() as unknown as Record<string, unknown>;
    const g = growConfig() as unknown as Record<string, unknown>;
    for (const k of Object.keys(f)) expect(g[k], k).toEqual(f[k]);
    const extra = Object.keys(g).filter((k) => !(k in f)).sort();
    expect(extra).toEqual(['costOnShadow', 'delRate', 'dupRate', 'eHidden', 'shadow']);
    expect([g.dupRate, g.delRate, g.eHidden, g.shadow, g.costOnShadow]).toEqual([0, 0, 0, false, false]);
  });
});

describe('the twin is the founder\'s world', () => {
  for (const arm of ARMS) {
    it(`${arm.name}: expressed mutation off + mutating shadow equals the frozen kernel with mutation off`, () => {
      const seed = 2;
      const frozen = new ReefWorld(defaultReefConfig({ gw: 40, gh: 20, seed, mutation: false, ...arm.overrides }));
      const twin = new ReefGrowWorld(
        growConfig({ gw: 40, gh: 20, seed, mutation: false, shadow: true, dupRate: 0.02, delRate: 0.02, ...arm.overrides }),
      );
      frozen.seedDefaultFounders(24);
      twin.seedDefaultFounders(24);
      expectSameTrajectory(frozen, twin, `twin ${arm.name}`);
      // The shadow did mutate, in weights and in size, while physics stayed the founder's.
      const sizes = new Set(twin.cells.map((c) => c.shadow!.nHid));
      expect(sizes.size).toBeGreaterThan(1);
      const founder = twin.cells[0].genome;
      for (const c of twin.cells) {
        expect(c.nHid).toBe(6);
        expect(Array.from(c.genome)).toEqual(Array.from(founder));
      }
    });
  }

  it('a shadow riding in the live world does not change the live world', () => {
    const base = { gw: 40, gh: 20, seed: 4, grazing: true, swimming: true, dupRate: 0.02, delRate: 0.02 };
    const plain = new ReefGrowWorld(growConfig(base));
    const withShadow = new ReefGrowWorld(growConfig({ ...base, shadow: true }));
    plain.seedDefaultFounders(24);
    withShadow.seedDefaultFounders(24);
    for (let t = 1; t <= 1500; t++) {
      plain.step();
      withShadow.step();
      if (t % 50 === 0) expect(firstDifference(fullState(plain), fullState(withShadow)), `step ${t}`).toBe(-1);
    }
    expect(new Set(plain.cells.map((c) => c.nHid)).size).toBeGreaterThan(1);
  });
});
