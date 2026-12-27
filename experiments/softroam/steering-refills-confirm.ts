/** Run draw once, jobs 0..15 and summary. CPU only. See REFILLS-CONFIRM.md. */
import { argv } from 'node:process';
import { createHash, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { run, type Tank } from './steering-refills.ts';
import { daughters } from './steering-refills-daughters.ts';
import { arm, gaps, paired, races, row, totals } from './steering-refills-confirm-score.ts';

export const dir = 'runs/softroam/refills-confirm/';
const base = 'experiments/softroam/';
const draw = base + 'steering-refills-confirm-draw.json', lock = dir + 'freeze.json';
const older = ['', 'memory-', 'gait-', 'backup-'].map((x) => base + 'steering-' + x + 'confirm.ts');
const meals = base + 'steering-meals-confirm-draw.json';
export const files = [
  ...older,
  meals,
  base + 'REFILLS-CONFIRM.md',
  base + 'steering-refills-results.json',
  ...['roam/kernel', 'roam/view', 'softroam/kernel', 'softroam/steering', 'softroam/tank-math', 'softroam/view'].map(
    (x) => 'apps/lab/src/' + x + '.ts',
  ),
  ...[
    '',
    '-backup-score',
    '-contest',
    '-gait',
    '-interruptions',
    '-memory',
    '-patches-score',
    '-patches',
    '-refills-confirm-score',
    '-refills-confirm',
    '-refills-daughters',
    '-refills',
    '-retention-score',
    '-retention',
    '-swim',
    '-two-meals-contest',
    '-two-meals-encounters',
    '-two-meals',
  ].map((x) => base + 'steering' + x + '.ts'),
];
const digest = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const write = (p: string, v: unknown) => writeFileSync(p, JSON.stringify(v, null, 2) + '\n', { flag: 'wx' });
export function panel(create = false): [number, number][] {
  const seen = new Set<number>();
  for (const f of older) {
    const block = readFileSync(f, 'utf8').split('const panel = [')[1].split('];')[0];
    const found = [...block.matchAll(/\[\s*(\d+)\s*,/g)];
    assert(found.length > 0);
    found.forEach((m) => seen.add(+m[1]));
  }
  for (const [seed] of read(meals)) seen.add(seed);
  if (create) {
    mkdirSync(dir, { recursive: true });
    assert(!existsSync(draw) && !existsSync(lock));
    const fresh = new Map<number, number>();
    while (fresh.size < 16) {
      const seed = randomInt(65536, 2 ** 32);
      if (!seen.has(seed) && !fresh.has(seed)) fresh.set(seed, randomInt(10));
    }
    write(draw, [...fresh]);
  }
  const entries: [number, number][] = read(draw);
  assert.equal(entries.length, 16);
  for (const [s, o] of entries) {
    assert(Number.isInteger(s) && s >= 65536 && s < 2 ** 32 && !seen.has(s));
    assert(Number.isInteger(o) && o >= 0 && o < 10);
    seen.add(s);
  }
  const seal = { entries, files: Object.fromEntries([...files, draw].map((p) => [p, digest(p)])) };
  if (create) write(lock, seal);
  assert.deepEqual(seal, read(lock));
  return entries;
}
function artifact<T>(path: string, make?: () => T): T {
  if (!existsSync(path)) {
    if (!make) throw Error('Incomplete panel');
    const v = make();
    writeFileSync(path + '.tmp', JSON.stringify(v) + '\n');
    writeFileSync(path + '.stamp', JSON.stringify([digest(lock), digest(path + '.tmp')]));
    renameSync(path + '.tmp', path);
  }
  assert.deepEqual(read(path + '.stamp'), [digest(lock), digest(path)]);
  return read(path);
}
export const path = (i: number, name: string | number) => dir + i + '-' + name + '.json';
export const tank = (i: number, gap: number) => artifact<Tank>(path(i, gap));
export const forks = (i: number) => artifact<ReturnType<typeof daughters>>(path(i, 'daughters'));
function job(i: number, seed: number, offset: number) {
  for (const gap of gaps) {
    const t = artifact(path(i, gap), () => run({ seed, gap }));
    assert.equal(t.seed, seed);
    assert.equal(t.gap, gap);
    assert.equal(t.residual, 0);
    if (gap === 60) artifact(path(i, 'daughters'), () => daughters(t));
  }
  artifact(path(i, 'races'), () => races(seed, offset));
  console.log('Complete', i);
}
function summary(draw: [number, number][]) {
  for (let i = 0; i < 16; i++) {
    for (const k of [...gaps, 'daughters', 'races']) assert(existsSync(path(i, k)), 'Incomplete panel');
  }
  const rows = draw.map(([s, o], i) => {
    const tanks = gaps.map((gap) => tank(i, gap));
    return row(s, o, tanks.map(arm), paired(tanks[0], forks(i)), artifact(path(i, 'races')));
  });
  const result = { freeze: digest(lock), gaps, totals: totals(rows), rows };
  assert.deepEqual(artifact(dir + 'results.json', () => result), result);
  console.log(JSON.stringify(result.totals));
}
if (import.meta.main) {
  const cmd = argv[2];
  const entries = panel(cmd === 'draw');
  if (cmd === 'draw') console.log('Locked 16 worlds', digest(lock));
  else if (cmd === 'summary') summary(entries);
  else {
    const i = Number(cmd);
    assert(Number.isInteger(i) && entries[i]);
    job(i, ...entries[i]);
  }
}
