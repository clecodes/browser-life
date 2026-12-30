import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ancestry, chapterOf, chapters, grow, mutation, position, type Recording } from '../src/roam/history.ts';
import { ROAM_PLANS, foundRoam } from '../src/roam/view.ts';

const record: Recording = JSON.parse(readFileSync(new URL('../src/roam/seed2.json', import.meta.url), 'utf8'));

it('retains all intermediate copies and each edit can be undone exactly', () => {
  expect(record.plans[1]).toEqual([0, 0, ...ROAM_PLANS.block]);
  for (const [id, [parent, born, ...plan]] of Object.entries(record.plans)) {
    if (!parent) continue;
    const [_, earlier, ...old] = record.plans[parent];
    expect(parent).toBeLessThan(Number(id));
    expect(earlier).toBeLessThan(born);
    expect(plan.filter((entry, i) => entry !== old[i])).toHaveLength(1);
    expect(mutation(old, plan).reverted).toEqual(old);
  }
});

it('preserves the planted tank and the final census of the archived c3t02 run', () => {
  const w = foundRoam({ seed: 2, start: 'grown-blocks', drain: 2, planMut: 0.2,
    overrides: { patchRadius: 3, leakSide: 1/128, leakCell: 1/512, ahead: true, openBite: 0.5 } });
  expect(record.frames[0]).toEqual(Array.from(w.alive).flatMap((v, i) => v ? [[w.pid[i], i]] : []));
  expect(record.frames).toHaveLength(121);
  const last = record.frames.at(-1)!;
  expect(last).toHaveLength(185);
  expect(last.flat().length - last.length).toBe(992);
  for (const [index, bodies] of record.frames.entries()) {
    const occupied = new Set<number>();
    for (const [id, ...tiles] of bodies) {
      if (record.plans[id][1] > index * record.interval) throw new Error('Future plan');
      for (const tile of tiles) {
        if (tile < 0 || tile >= w.n || occupied.has(tile)) throw new Error('Invalid tile');
        occupied.add(tile);
      }
    }
  }
});

it('picks actual silhouettes and traces the four chapters back to the planted brick', () => {
  const arrowhead = position(record, '').line;
  expect(arrowhead).toEqual([1, 156, 1655, 2834, 3051, 3363, 4682]);
  expect([114, 124].map(i => [record.frames[98][i][0], record.frames[98][i].length - 1])).toEqual([[4682, 13], [4682, 12]]);
  for (const i of [114, 124]) expect(chapterOf(record.frames[98][i], record.size)).toBe(3);
  expect(chapterOf([1, ...Array.from({ length: 13 }, (_, i) => i)], record.size)).toBe(-1);
  for (const [index, chapter] of chapters.entries()) {
    const { frame, body, line } = position(record, '#frame=' + chapter.step / record.interval);
    const chosen = record.frames[frame][body];
    expect(chapterOf(chosen, record.size)).toEqual(index);
    expect(line[0]).toBe(1);
    expect(line).toEqual(arrowhead.slice(0, line.length));
    expect(line.at(-1)).toBe(chosen[0]);
    const form = grow(record.plans[chosen[0]].slice(2)).form;
    expect(chapterOf([0, ...form.cells.map(([x, y]) => x + y * record.size)], record.size)).toBe(index);
  }
  expect(chapterOf([1, 127, 0, 255, 128, 383, 256, 511, 384], 128)).toBe(0);
});

it('supports shared comparisons, rejects bad positions and regrows a reversed mutation', () => {
  const { line } = position(record, '');
  expect(ancestry(record, line.at(-1)!)).toEqual(line);
  const state = position(record, '#frame=98&edge=1&undo=1');
  expect(state).toMatchObject({ line, edge: 1, undo: true });
  expect(position(record, '#frame=-1&body=Infinity&edge=9000')).toEqual(position(record, ''));
  expect(position(record, '#frame=0&undo=1').undo).toBe(false);
  const parent = record.plans[line[0]].slice(2);
  const copy = record.plans[line[1]].slice(2);
  const original = grow(parent);
  expect(original.frames[0].cells).toEqual([[0, 0]]);
  expect(original.frames.at(-1)!.cells).toHaveLength(8);
  expect(grow(mutation(parent, copy).reverted)).toEqual(original);
});
