/** Run draw once, jobs 0..15 and summary. CPU only. See UTURN-CONFIRM.md. */
import { argv } from 'node:process';
import { createHash, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { run, type Travel } from './steering-travel.ts';
import { forks, original, race, scan } from './steering-uturn-score.ts';

export const dir = 'runs/softroam/uturn/';
const base = 'experiments/softroam/';
const draw = base + 'steering-uturn-draw.json', lock = dir + 'freeze.json';
const older = ['', 'memory-', 'gait-', 'backup-'].map((x) => base + 'steering-' + x + 'confirm.ts');
const other = ['meals', 'refills'].map((k) => base + 'steering-' + k + '-confirm-draw.json');
export const files = [
  ...older,
  ...other,
  base + 'UTURN-CONFIRM.md',
  ...['roam/kernel', 'roam/view', 'softroam/kernel', 'softroam/steering', 'softroam/tank-math', 'softroam/view']
    .map(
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
    '-refills',
    '-retention-score',
    '-retention',
    '-swim',
    '-travel',
    '-two-meals-contest',
    '-two-meals-encounters',
    '-two-meals',
    '-uturn-score',
    '-uturn',
  ].map((x) => base + 'steering' + x + '.ts'),
  ...['travel', 'refills'].map((k) => base + 'steering-' + k + '-results.json'),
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
  for (const p of other) for (const [seed] of read(p)) seen.add(seed);
  if (create) {
    mkdirSync(dir, { recursive: true });
    assert(!existsSync(draw) && !existsSync(lock));
    const fresh = new Map<number, number>();
    while (fresh.size < 16) {
      const seed = randomInt(65536, 2 ** 32);
      if (!seen.has(seed) && !fresh.has(seed)) fresh.set(seed, randomInt(10));
    }
    const entries = [...fresh];
    const content = JSON.stringify(entries, null, 2) + '\n';
    const hashes = Object.fromEntries(files.map((p) => [p, digest(p)]));
    hashes[draw] = createHash('sha256').update(content).digest('hex');
    write(lock + '.tmp', { entries, files: hashes });
    renameSync(lock + '.tmp', lock);
  }
  if (!existsSync(draw)) write(draw, read(lock).entries);
  const entries: [number, number][] = read(draw);
  assert.equal(entries.length, 16);
  for (const [s, o] of entries) {
    assert(Number.isInteger(s) && s >= 65536 && s < 2 ** 32 && !seen.has(s));
    assert(Number.isInteger(o) && o >= 0 && o < 10);
    seen.add(s);
  }
  const seal = { entries, files: Object.fromEntries([...files, draw].map((p) => [p, digest(p)])) };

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

export const tank = (i: number) => artifact<Travel>(path(i, 'tank'));
function assess(t: Travel, seed: number, offset: number, next: [number, number]) {
  assert.equal(t.seed, seed);
  assert.equal(t.d, -2);
  assert.equal(t.residual, 0);
  assert.equal(t.steps, 96000);
  assert.equal(t.funded * 1000, t.prepaid + t.delivered);
  const motion = scan(t);
  const tests = forks(t, motion.hits);
  const first = tests.find((v) => v.genetic);
  const known = race(seed, offset, original.innovator, original.previous);
  const novel = first ? race(next[0], next[1], first.n, first.old) : null;
  return { seed, offset, ...motion, tests, known, novel };
}
export const report = (i: number) => artifact<ReturnType<typeof assess>>(path(i, 'tests'));
function summary(draw: [number, number][]) {
  const rows = draw.map(([seed, offset], i) => {
    const t = tank(i), r = report(i);
    assert.deepEqual([r.seed, r.offset, t.seed, t.digest], [seed, offset, seed, r.info.digest]);
    const { hits, tests, info, known, novel } = r;
    assert.deepEqual(t.patchRefill, known.rule);
    assert.deepEqual(tests.map((v) => v.h), hits.filter((h, i) => i < 12 || h.paired));
    for (const v of tests) assert.deepEqual(v.intact, v.repair);
    const survived = info.total > 0;
    const first = tests.find((v) => v.genetic);
    if (first) {
      assert.deepEqual([novel?.seed, novel?.offset, novel?.a, novel?.b], [
        ...draw[(i + 1) % draw.length],
        first.n,
        first.old,
      ]);
    } else assert(!novel);
    const passed = {
      gain: survived && !!r.gains.length,
      exact: survived && !!r.exact.length,
      turn: survived && !!hits.length,
      paired: survived && hits.some((v) => v.paired),
      genetic: survived && tests.some((v) => v.genetic),
      causal: survived && tests.some((v) => v.causal),
      blank: survived && tests.some((v) => v.genetic && v.lostBlank),
      pairedBenefit: survived && tests.some((v) => v.benefit && v.h.paired),
      division: survived && tests.some((v) => v.benefit),
      living: survived && tests.some((v) => v.benefit && v.survivors > 0),
      retained: !!info.memory.retained,
      both: !!info.both.retained,
      known: known.won,
      novel: survived && !!novel?.won,
    };
    return {
      seed,
      offset,
      info,
      gains: r.gains.length,
      exact: r.exact.length,
      turns: hits.length,
      paired: hits.filter((v) => v.paired).length,
      tests: tests.map((
        { h, m, genetic, lostBlank, causal, benefit, survivors, intact, clear, undo, fixed, fixedUndo },
      ) => ({
        h,
        m,
        genetic,
        lostBlank,
        causal,
        benefit,
        survivors,
        turns: [intact.max, undo.max, clear.max],
        births: [intact, undo, clear, fixed, fixedUndo].map((b) => b.births.length),
      })),
      known,
      novel,
      passed,
    };
  });
  const keys = Object.keys(rows[0].passed) as (keyof typeof rows[0]['passed'])[];
  const totals = Object.fromEntries(keys.map((k) => [k, rows.filter((r) => r.passed[k]).length]));
  const result = { freeze: digest(lock), totals, rows };
  assert.deepEqual(artifact(dir + 'results.json', () => result), result);
  console.log(JSON.stringify(totals));
}
if (import.meta.main) {
  const cmd = argv[2];
  const entries = panel(cmd === 'draw');
  if (cmd === 'draw') console.log('Locked 16 worlds', digest(lock));
  else if (cmd === 'summary') summary(entries);
  else {
    const i = Number(cmd);
    assert(Number.isInteger(i) && entries[i]);
    const [seed, offset] = entries[i];
    const t = artifact(path(i, 'tank'), () => run(seed, -2));
    artifact(path(i, 'tests'), () => assess(t, seed, offset, entries[(i + 1) % entries.length]));
    console.log('Complete', i);
  }
}
