import { expect, it } from 'vitest';
import { continuity, twoRoutes } from '../softroam/steering-patches-score';
import { carried } from '../softroam/steering-memory';
import { cycle } from '../softroam/steering-gait';
import { cue, meal } from '../softroam/steering-patches-watch';
import { steeringFounder } from '../../apps/lab/src/softroam/steering';
import { lineage, naturalLosses, nets, races, rows } from '../softroam/steering-patches-results.json';

it('finds both natural losses, including the branch that left only one daughter', () => {
  expect(naturalLosses.map(r => [r.id, r.turns.length - 1, r.replay.births])).toEqual([[11653, 6, 3], [16105, 1, 1]]);
  for (const { turns } of naturalLosses) {
    for (const turn of turns) expect(turn).toMatchObject({ old: 0, added: 16, passes: true, turn: 276, removed: 0 });
  }
  for (const [n, knockout] of [nets.loss, nets.lossThrust]) {
    expect(knockout.with(14, 16)).toEqual(n);
    expect(carried(n)).toBe(true);
    expect(carried(knockout)).toBe(false);
  }
});

it('requires a passing birth in all three intervals on the same unbroken path', () => {
  const births = [[0, 0], [0, 0], [1, 10], [2, 11], [3, 20], [4, 21], [2, 30], [3, 25], [1, 22]]
    .map(([parent, step]) => ({ parent, step, index: -1, value: 0 }));
  const pass = births.map((_, id) => id > 1);
  const masks = continuity({ births }, pass, 10, 30);
  expect(Array.from(masks)).toEqual([0, 0, 4, 6, 6, 7, 5, 7, 1]);
  pass[4] = false;
  expect(continuity({ births }, pass, 10, 30)[5]).toBe(1);
});

it('recovers the late swimmer through 77 transfers and survives each single cut on the last 32', () => {
  let net = steeringFounder(true);
  expect(carried(net)).toBe(false);
  const first = lineage.findIndex((x) => x.id === 1043), both = lineage.findIndex((x) => x.id === 9937);
  expect(lineage.length - 1 - first).toBe(77);
  expect(lineage.length - 1 - both).toBe(32);
  for (const [i, b] of lineage.entries()) {
    expect(b.parent).toBe(lineage[i - 1]?.id ?? 0);
    if (b.index >= 0) {
      expect(net[b.index]).toBe(b.old);
      net = net.with(b.index, b.value);
    }
    if (i >= first) expect(carried(net)).toBe(true);
    if (i >= both) expect(twoRoutes(net, 3) && twoRoutes(net, 4)).toBe(true);
  }
  expect(net).toEqual(nets.late[0]);
  const original = net.with(4, 0), undone = original.with(14, 0);
  expect(cue(undone).swims[1].turn).toBe(0);
  expect(cue(undone.with(14, net[14]))).toEqual(cue(original));
  expect(cue(original).swims[1].turn).toBe(282);
});

it('replays the same approach to a real disk before and after the two-sided response appeared', () => {
  const [daughter, parent] = nets.first;
  expect(daughter.with(11, 0)).toEqual(parent);
  expect([parent, daughter].map((n) => [1, 8].map((r) => meal(n, r).eaten))).toEqual([[0, 0], [136, 20]]);
  expect(cue(daughter, true).swims.map((s) => s.turn)).toEqual([0, 0]);
});

it('recovers the second family and separates small reversals from a steady bend', () => {
  for (const [mutant, undo] of [nets.beat, nets.laterBeat]) {
    expect(mutant.with(7, 0)).toEqual(undo);
    expect(cycle(undo)?.reversing).toBe(false);
    expect(cycle(undo.with(7, -16))).toEqual(cycle(mutant));
  }
  expect([35, 60, 105].map((s) => cycle(nets.laterBeat[0], s)?.reversing)).toEqual([false, true, false]);
});

it('rejoins the original history exactly and separates descent from uninterrupted inheritance', () => {
  expect(rows).toHaveLength(28);
  const original = rows.find((r) => r.pattern === 'short' && r.rate === .3 && r.seed === 2)!;
  expect(races[0]).toMatchObject({
    restored: true,
    digest: original.digest,
    total: original.alive,
    family: 68,
    retained: original.both.end,
  });
  expect(races[0].retained).toBe(40);
  expect(races.slice(1).every((r) => r.family === 0)).toBe(true);
});
