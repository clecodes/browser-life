/** One draw, sixteen indexed jobs, read the complete set before reporting. See TWO-MEALS-CONFIRM.md. */
import { argv } from 'node:process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { durations, eq, type Kind, scan, type Source, type Tank, verified } from './steering-meals-confirm-scan.ts';
import { type Checks, compete, inspect, type Races, raceScore, score, totals } from './steering-meals-confirm-score.ts';
export const folder = 'runs/softroam/meals-confirm';
const manifest = 'experiments/softroam/steering-meals-confirm-draw.json';
const seal = folder + '/freeze.json';
const protocol = 'experiments/softroam/TWO-MEALS-CONFIRM.md';
const panel = (): [number, number][] => {
  const list = JSON.parse(readFileSync(manifest, 'utf8'));
  const prior = new Set<number>([0, 1, 2]);
  for (const prefix of ['', 'memory-', 'gait-', 'backup-']) {
    const text = readFileSync('experiments/softroam/steering-' + prefix + 'confirm.ts', 'utf8');
    const block = text.split('const panel = [')[1].split('];')[0];
    const old = [...block.matchAll(/\[\s*(\d+)\s*,/g)];
    if (!old.length) throw Error('unreadable earlier panel');
    for (const x of old) prior.add(Number(x[1]));
  }
  if (
    list.length !== 16 || new Set(list.map(([s]: number[]) => s)).size !== 16 ||
    list.some(([s, o]: number[]) =>
      prior.has(s) || s < 3 || s > 0xffffffff || !Number.isInteger(s) || !Number.isInteger(o) || o < 0 || o > 9
    )
  ) throw Error('invalid draw');
  return list;
};
const digest = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
function freeze(create: boolean) {
  const sources = [
    manifest,
    protocol,
    'experiments/softroam/steering-two-meals-results.json',
    'runs/softroam/interruptions/s2-m0.3-l1.json',
  ];
  for (const dir of ['apps/lab/src/softroam', 'experiments/softroam']) {
    for (const f of readdirSync(dir).sort()) {
      if (f.endsWith('.ts') && (dir.startsWith('apps') || f.startsWith('steering')) && !f.endsWith('-film.ts')) {
        sources.push(dir + '/' + f);
      }
    }
  }
  const lock = { panel: panel(), files: Object.fromEntries(sources.map((path) => [path, digest(path)])) };
  if (create) {
    mkdirSync(folder, { recursive: true });
    if (readdirSync(folder).some((f) => /^\d+-|^results\.json/.test(f))) throw Error('existing panel data');
    writeFileSync(seal, JSON.stringify(lock, null, 2) + '\n', { flag: 'wx' });
  }
  if (!eq(lock, read(seal))) throw Error('source, protocol or panel changed');
}
function validate(path: string) {
  if (!eq(read(path + '.stamp'), [digest(seal), digest(path)])) throw Error('stale artifact ' + path);
}
function once<T>(path: string, compute: () => T): T {
  if (existsSync(path)) {
    validate(path);
    return read(path);
  }
  const value = compute();
  writeFileSync(path + '.tmp', JSON.stringify(value) + '\n');
  writeFileSync(path + '.stamp', JSON.stringify([digest(seal), digest(path + '.tmp')]));
  renameSync(path + '.tmp', path);
  return value;
}
export const file = (seed: number, kind: Kind) => folder + '/' + seed + '-' + kind;
export function recorded(seed: number, kind: Kind): Tank {
  const t: Tank = read(file(seed, kind) + '.json');
  if (
    t.seed !== seed || t.kind !== kind || t.steps !== durations[kind] || t.mutation !== (kind === 'evolved' ? .3 : 0) ||
    !t.trace || t.turn !== 48 || t.pattern !== 'short' || t.lapse !== 1 || t.residual !== 0
  ) throw Error('wrong history');
  return t;
}
function job(i: number, source: Source) {
  const [seed, offset] = panel()[i];
  mkdirSync(folder, { recursive: true });
  for (const kind of ['evolved', 'supplied'] as const) {
    const base = file(seed, kind);
    once(base + '.json', () => scan({ seed, kind }, source));
    const t = recorded(seed, kind);
    score(t, once(base + '-checks.json', () => inspect(t, source)));
  }
  raceScore(seed, offset, once(folder + '/' + seed + '-races.json', () => compete(seed, offset, source)));
  console.log('Finished job', i + 1);
}
function summarize(source: Source) {
  const draw = panel();
  for (const [seed] of draw) {
    for (const kind of ['evolved', 'supplied'] as const) {
      validate(file(seed, kind) + '.json');
      validate(file(seed, kind) + '-checks.json');
    }
    validate(folder + '/' + seed + '-races.json');
  }
  const rows = draw.map(([seed, offset]) => {
    function summarizeTank(kind: Kind) {
      const path = file(seed, kind), t = recorded(seed, kind), checks: Checks = read(path + '-checks.json');
      return { ...score(t, checks), historyHash: digest(path + '.json'), checksHash: digest(path + '-checks.json') };
    }
    const contests: Races = read(folder + '/' + seed + '-races.json');
    return {
      seed,
      offset,
      evolved: summarizeTank('evolved'),
      supplied: summarizeTank('supplied'),
      races: raceScore(seed, offset, contests),
      contests,
    };
  });
  const results = {
    source,
    protocol: digest(protocol),
    freeze: digest(seal),
    draw: digest(manifest),
    totals: totals(rows),
    rows,
  };
  if (!eq(results, once(folder + '/results.json', () => results))) throw Error('panel changed');
  console.log(JSON.stringify(results.totals));
}
if (import.meta.main) {
  const source = verified();
  if (argv[2] !== 'development') freeze(argv[2] === 'freeze');
  if (argv[2] === 'freeze') console.log('Locked', digest(seal));
  else if (argv[2] === 'summary') summarize(source);
  else if (argv[2] === 'development') {
    const t: Tank = read(folder + '/dev.json');
    if (t.seed !== 2 || t.digest !== 1484367357) throw Error('wrong development world');
    const checks = inspect(t, source), r = score(t, checks);
    if (!r.inherited.includes(14879)) throw Error('development pair missing');
    console.log(
      r,
      checks.find((p) => p[0].id === 14879)?.map((e) => [
        e.step,
        e.kept.focal,
        e.child,
        e.donors.map((x) => x.result.pass),
      ]),
    );
  } else job(Number(argv[2]), source);
}
