import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cellHeader } from '../src/vesicle/observe.ts';
import { rung2 } from '../../../experiments/vesicle/clusters.ts';

// A synthetic run bundle: cells.tsv rows are step id beads solute gMean gSd wMean wSd area cx cy glue ties cluster handle
const cell = (t: number, id: number, solute: number, glue: number, handle: number) => [t, id, 20, solute, 128, 0, 128, 0, 100, 0, 0, glue, 0, 1, handle].join('\t');
function bundle(rows: string[], pinches: string[], ties: string[], head = cellHeader(false, false, true)): string {
  const dir = join(mkdtempSync(join(tmpdir(), 'rung2-')), 's1');
  mkdirSync(dir);
  writeFileSync(join(dir, 's1.cells.tsv'), [head, ...rows].join('\n') + '\n');
  writeFileSync(join(dir, 's1.pinch.tsv'), ['hdr', ...pinches].join('\n') + '\n');
  writeFileSync(join(dir, 's1.ties.tsv'), ['hdr', ...ties].join('\n') + '\n');
  return dir;
}

describe('rung 2 cluster measures', () => {
  // t=20000: one cluster of 6 live cells (ids 1..6, handle 1; a seventh ring, id 7, has too little solute to be live). t=40000: cells 1..3 divided, 4..6 are as they were.
  const base = [1, 2, 3, 4, 5, 6].map((id) => cell(20000, id, 20, id <= 3 ? 255 : 0, 1)).concat([cell(20000, 7, 2, 255, 1)]);
  const pinches = ['pinch\t30000\t1\t10\t11', 'pinch\t30000\t2\t12\t13', 'pinch\t30000\t3\t14\t15'];
  it('counts live cells only, finds offspring clusters through the pinch log, and sorts splits by cause', async () => {
    const later = [10, 11, 12].map((id) => cell(40000, id, 20, 255, 10)).concat([13, 14, 15].map((id) => cell(40000, id, 20, 255, 13)), [4, 5, 6].map((id) => cell(40000, id, 20, 0, 4)));
    const ties = ['split\t30100\t\t\t\tsnap\t3,3\t1,4', 'split\t30200\t\t\t\tring-end\t5,1\t1,9', 'split\t30300\t\t\t\tsnap\t4,1,1\t1,2,3'];
    const r = await rung2(bundle([...base, ...later], pinches, ties), 20000, 20000);
    expect(r.censuses).toBe(2);
    // the seventh ring is not live: six live cells at 20000, of which three are glue 255
    expect(r.glue255[0]).toEqual({ t: 20000, live: 6, share: 0.5 });
    expect(r.glue255[1]).toEqual({ t: 40000, live: 9, share: 6 / 9 });
    // one cluster of 6 at 20000 holds 5+ live cells; 20,000 steps later it has three clusters of 3 descended from it
    expect(r.offspring).toMatchObject({ lag: 20000, eligible: 1, hit: 1, share: 1 });
    expect(r.splits).toEqual({ snap: { n: 2, two: 1 }, 'ring-end': { n: 1, two: 0 } });
    expect(r.sizes.meanLargest).toBe(4.5);
  });
  it('a cluster that only lost cells has no offspring clusters, and a cluster of 4 is not eligible', async () => {
    const later = [10, 11, 12].map((id) => cell(40000, id, 20, 255, 10)).concat([13, 14].map((id) => cell(40000, id, 20, 255, 13)));
    const a = await rung2(bundle([...base, ...later], pinches, []), 20000, 20000);
    expect(a.offspring).toMatchObject({ eligible: 1, hit: 0 });
    const four = [1, 2, 3, 4].map((id) => cell(20000, id, 20, 0, 1)).concat([10, 11, 12, 13, 14, 15].map((id) => cell(40000, id, 20, 0, id < 13 ? 10 : 13)));
    const b = await rung2(bundle(four, pinches, []), 20000, 20000);
    expect(b.offspring.eligible).toBe(0);
  });
  it('review P3: the glue and handle columns are found by header name (jobs logs put them further right), and a log without them is refused', async () => {
    // jobs columns: ... cx cy hMean hSd dMean dSd harvests digests glue ties cluster handle; hMean 255 and dSd 0 must not be read as glue or handle
    const jc = (id: number) => [40000, id, 20, 20, 128, 0, 128, 0, 100, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 1, id].join('\t');
    const r = await rung2(bundle([1, 2, 3, 4, 5].map(jc), [], [], cellHeader(false, true, true)), 20000, 20000);
    expect(r.glue255[0].share).toBe(0); expect(r.sizes.clusteredShare).toBe(0); expect(r.sizes.meanCluster).toBe(1);
    await expect(rung2(bundle([jc(1)], [], [], cellHeader(false, false, false)), 20000, 20000)).rejects.toThrow(/glue/);
  });
  it('review P4: descent follows a mother chain of any depth', async () => {
    const base = [1, 2, 3, 4, 5].map((id) => cell(20000, id, 20, 255, 1));
    const chainP = Array.from({ length: 100 }, (_, i) => `pinch\t30000\t${i === 0 ? 1 : 1000 + i - 1}\t${1000 + i}\t${5000 + i}`);
    const later = [1099, 2, 3].map((id) => cell(40000, id, 20, 255, 1)).concat([4, 5, 1050].map((id) => cell(40000, id, 20, 255, 4)));
    const r = await rung2(bundle([...base, ...later], chainP, []), 20000, 20000);
    expect(r.offspring).toMatchObject({ eligible: 1, hit: 1 });
  });
});
