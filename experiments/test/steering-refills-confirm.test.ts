import { expect, it } from 'vitest';
import { families } from '../softroam/steering-refills-confirm-score';
import type { Tank } from '../softroam/steering-refills';

function line(steps: number[], sites = [0, 0, 0], end = 420) {
  return {
    sites: [0, 1].map(() => ({ radius: 1, step: 100 })),
    local: steps.map((step, i) => ({ site: sites[i], id: i + 1, child: i + 2, step, amount: 1 })),
    births: [0, 0, 1, 2, 3, 4].map((parent) => ({ parent })),
    samples: [{ live: [2, 5] }],
    steps: end,
  } as unknown as Tank;
}
it('credits a delivery after division on the same step, with living descent through member four', () => {
  const good = [0, 2, 2, 2, 2, 1];
  const result = families(line([160, 220, 420]), good);
  expect(result.sites).toBe(1);
  expect(result.lines[0]).toMatchObject({ ids: [1, 2, 3, 4], both: true, living: 1 });
  expect(families(line([160, 220, 420]), good.with(3, 1)).lines[0].both).toBe(false);
});
it('rejects successive births without intervening food opportunities or a full observation window', () => {
  for (
    const trial of [
      line([110, 160, 300]),
      line([160, 220, 421], undefined, 500),
      line([120, 180, 240], [0, 1, 0]),
      line([110, 190, 260], undefined, 419),
    ]
  ) {
    expect(families(trial, []).lines).toEqual([]);
  }
});
