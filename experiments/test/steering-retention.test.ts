import { expect, it } from 'vitest';
import { steeringWorld } from '../../apps/lab/src/softroam/steering';
import { explore } from '../softroam/steering';
import { chains } from '../softroam/steering-retention-score';

it('alters only the random death risk, keeps the old default and permits starvation', () => {
  const normal = steeringWorld(2, 48, .6, true);
  for (const wear of [2000, 8000, 0]) {
    const w = steeringWorld(2, 48, .6, true, false, wear);
    expect(w.cfg).toEqual({ ...normal.cfg, life: wear || undefined });
    expect(w.digest()).toBe(normal.digest());
    // A single bite cannot restore the minimum store before the death check.
    const c = w.alive.findIndex(Boolean);
    const id = w.cid[c];
    w.reservoir += w.store[c];
    w.store[c] = 0;
    w.stepOnce();
    w.checkInvariants();
    expect(w.events.deaths.some(d => d.cid === id && d.store < 15)).toBe(true);
  }
});

it('counts a break followed by rediscovery separately from continuous inheritance', () => {
  const run = explore(1, 48, .6, 0, true);
  const born = (parent: number) => run.births.push({ parent, index: -1, value: 0, step: run.births.length });
  born(1); born(31); born(32); born(33); born(32); born(35);
  run.samples.push({ step: 12000, live: [31, 34, 35, 36] });
  const pass = run.births.map((_, id) => id >= 31 && id !== 33);
  const { summary, root } = chains(run, pass);
  expect(root[34]).toBe(34);
  expect(root[36]).toBe(31);
  expect(summary).toMatchObject({ origins: 2, longest: 36, copies: 4, kept: 3 });
  expect(summary.stats.at(-1)).toMatchObject({ count: 4, inherited: 2, size: 3, lines: 2, transfers: 3 });
  pass[3] = true;
  expect(() => chains(run, pass)).toThrow('wrong founder');
});
