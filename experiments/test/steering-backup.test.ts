import { expect, it } from 'vitest';
import { gain, panel, results, type Row, validatePairs } from '../softroam/steering-backup-confirm';
import { counts, rows } from '../softroam/steering-backup-results.json';
import { inspect } from '../softroam/steering-backup-score';
import { continuity } from '../softroam/steering-patches-score';
import { lineage } from '../softroam/steering-patches-results.json';
import type { History } from '../softroam/steering-retention-score';

it('counts the two complete sequences on one seed only once and rejects partial panels', () => {
  expect(results(rows as Row[]).counts).toEqual(counts);
  expect(rows[6].original.events).toHaveLength(2);
  expect(counts.baseline).toBe(1);
  expect(counts.repeat).toBe(0);
  expect(() => results(rows.slice(1) as Row[])).toThrow(/incomplete/);
});

function fixture() {
  // Use the actual ancestry to 10092 with compact ids. Follow with a loss and one copy.
  const founder = { parent: 0, index: -1, value: 0, step: 0 };
  const births = Array.from({ length: 31 }, () => ({ ...founder }));
  let parent = 12;
  for (const { id, index, value, step } of lineage.slice(1)) {
    births.push({ parent, index, value, step });
    parent = births.length - 1;
    if (id === 10092) break;
  }
  births.push({ parent, index: 4, value: 0, step: 52000 }, { ...founder, parent: parent + 1, step: 54000 });
  const samples = Array.from(
    { length: 97 },
    (_, i) => ({ step: i * 1000, live: births.flatMap((b, j) => j && b.step <= i * 1000 ? [j] : []) }),
  );
  const history: History = {
    seed: 2,
    trace: true,
    turn: 48,
    mutation: .3,
    digest: 0,
    steps: 96000,
    residual: 0,
    births,
    deaths: [],
    samples,
  };
  return history;
}
it('puts completed-step boundary births in their closing census windows', () => {
  const births = [0, 60000, 60001, 72000, 72001, 84000, 84001, 96000].map((step) => ({
    step,
    index: -1,
    value: 0,
    parent: 0,
  }));
  expect(Array.from(continuity({ births }, births.map((b) => !!b.step), 12000, 96000))).toEqual([
    0,
    0,
    4,
    4,
    2,
    2,
    1,
    1,
  ]);
});
it('distinguishes inherited recovery after a real break from a sibling surviving', () => {
  const run = fixture();
  const expected = { old: 4, added: 14, loss: run.births.length - 2, child: run.births.length - 1 };
  expect(inspect(run).events).toMatchObject([expected]);
  run.births.at(-1)!.parent--;
  expect(inspect(run).events).toEqual([]);
  run.births.at(-1)!.parent++;
  Object.assign(run.births.at(-1)!, { index: 4, value: -16 });
  expect(inspect(run).events).toEqual([]);
});
it('checks the exact intervention and counts only strict gains over both comparators', () => {
  validatePairs();
  expect(panel.every(([s, o]) => s > 2 && o >= 0 && o < 10)).toBe(true);
  const share = (count: number, total = 100) => ({ count, total });
  expect(gain(share(10), share(8))).toBe(false);
  expect(gain(share(20), share(10, 50))).toBe(false);
  expect(gain(share(20), share(0, 0))).toBe(false);
  expect(gain(share(20), share(9, 50))).toBe(true);
});
