import { describe, expect, it } from 'vitest';
import { foundRoam, ROAM_PLANS } from '../../apps/lab/src/roam/view.ts';
import { neighbours } from '../roam/outlines/plans.ts';

describe('plans one copy error away', () => {
  const founder = [...ROAM_PLANS.block];
  const near = neighbours(founder);
  const keys = new Set(near.map((p) => p.join()));

  it('lists 608 different plans, each with one mode changed', () => {
    expect(near.length).toBe(608);
    expect(keys.size).toBe(608);
    for (const p of near) expect(p.filter((e, m) => e !== founder[m]).length).toBe(1);
  });

  it('is exactly what the world itself can make by copying', () => {
    const w = foundRoam({ seed: 1, start: 'grown-blocks', founders: 1, planMut: 1, mut: 0 });
    const at = w.alive.indexOf(1);
    const own = w.pid[at];
    const copy = (w as unknown as { copyPlan(c: number, rate: number): number }).copyPlan.bind(w);
    const made = new Set<string>();
    for (let k = 1; k <= 20_000; k++) {
      w.step = k;
      w.pid[at] = own;
      made.add([...w.plans[copy(at, 65536)]].join());
    }
    expect([...made].filter((k) => !keys.has(k))).toEqual([]);
    expect(made.size).toBe(608);
  });
});
