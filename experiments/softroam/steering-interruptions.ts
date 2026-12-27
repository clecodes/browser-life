/** Development seeds only. Run the same food seasons with and without transient loss of one signal. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { explore } from './steering.ts';
import { pedigree } from './steering-retention-score.ts';
import { trace } from './steering-patches-score.ts';
import { inspect } from './steering-backup-score.ts';
import { carried } from './steering-memory.ts';
import { responds } from './steering-swim.ts';
import { cycle } from './steering-gait.ts';

export const doses = [0, .25, .5, 1];
export const jobs = [.3, .6].flatMap((rate) => doses.flatMap((lapse) => [1, 2].map((seed) => ({ seed, rate, lapse }))));
export const name = (job: typeof jobs[number]) => 's' + job.seed + '-m' + job.rate + '-l' + job.lapse;
export const mute = (net: number[], row: 0 | 1) => net.slice().fill(0, 10 * row, 10 * row + 10);
export const silent = (net: number[]) => net.slice().fill(0, 0, 20);
export function trial({ seed, rate, lapse }: typeof jobs[number]) {
  const deaths: [number, number, number][] = [];
  const drops: [number, number, number, number][] = [];
  let initial = 0;
  const run = explore(
    seed,
    48,
    rate,
    96000,
    true,
    (w) => {
      if (!w.step) initial = w.digest();
      for (const d of w.events.deaths) deaths.push([d.cid, w.step, d.store]);
      for (const p of w.events.patches) drops.push([w.step - 1, Math.ceil((w.step - 1) / 2000) % 2 ? 1 : 8, p.x, p.y]);
    },
    false,
    2000,
    'short',
    lapse,
  );
  if (
    run.residual !== 0 ||
    !lapse && run.digest !== (rate === .3 ? [0, 2727006530, 1515239946] : [0, 4162411773, 719853661])[seed]
  ) {
    throw Error('mass or control mismatch');
  }
  return { ...run, initial, deaths, drops };
}
export type Trial = ReturnType<typeof trial>;
export function score(run: Trial) {
  const nets = pedigree(run);
  const backup = inspect(run);
  const cache = new Map<
    string,
    { memory: boolean; independent: boolean; direct: boolean; rhythm: boolean; unknown: boolean }
  >();
  const flags = nets.map((n) => {
    const k = n.filter((_, i) => i % 10 <= 4 || i % 10 === 7).join();
    if (!cache.has(k)) {
      const memory = carried(n);
      const independent = memory && carried(mute(n, 0)) && carried(mute(n, 1));
      if (independent && carried(silent(n))) throw Error('memory without signals');
      const direct = responds(n, 48) && responds(silent(n), 48);
      const lap = cycle(n);
      cache.set(k, { memory, independent, direct, rhythm: !!lap?.reversing, unknown: !lap });
    }
    return cache.get(k)!;
  });
  function measure(trait: keyof typeof flags[number]) {
    const ids = flags.flatMap((f, i) => f[trait] ? [i] : []);
    const t = trace(run, ids);
    return {
      births: ids.length,
      origins: t.origins,
      transfers: t.transfers,
      start: t.start,
      longest: t.longest,
      end: t.final.count,
      from: t.final.from,
      last: t.final.deepest,
      depth: t.final.transfers,
      retained: t.long.retained,
    };
  }
  return {
    seed: run.seed,
    rate: run.mutation,
    lapse: run.lapse ?? 0,
    initial: run.initial,
    digest: run.digest,
    total: backup.total,
    births: run.births.length - 31,
    funded: run.drops.length,
    residual: run.residual,
    backup,
    memory: measure('memory'),
    independent: measure('independent'),
    direct: measure('direct'),
    rhythm: measure('rhythm'),
    unknown: flags.filter((f) => f.unknown).length,
  };
}
export type Score = ReturnType<typeof score>;
if (import.meta.main) {
  const [dir, job] = argv.slice(2);
  if (job === 'summary') {
    const rows: Score[] = jobs.map((j) => {
      const row = JSON.parse(readFileSync(dir + '/' + name(j) + '-score.json', 'utf8'));
      const run = JSON.parse(readFileSync(dir + '/' + name(j) + '.json', 'utf8'));
      if (
        row.digest !== run.digest || row.seed !== j.seed || row.rate !== j.rate || row.lapse !== j.lapse ||
        row.residual !== 0 || run.residual !== 0 || row.total !== run.samples.at(-1).live.length
      ) throw Error('invalid trial');
      return row;
    });
    for (const seed of [1, 2]) {
      if (new Set(rows.filter((r) => r.seed === seed).map((r) => r.initial)).size !== 1) {
        throw Error('different starts');
      }
    }
    writeFileSync(dir + '/summary.json', JSON.stringify(rows, null, 2) + '\n');
  } else {
    const j = jobs[+job];
    if (!j) throw Error('give OUT 0..15 or summary');
    mkdirSync(dir, { recursive: true });
    const raw = trial(j);
    const base = dir + '/' + name(j);
    writeFileSync(base + '.json', JSON.stringify(raw), { flag: 'wx' });
    const row = score(raw);
    writeFileSync(base + '-score.json', JSON.stringify(row), { flag: 'wx' });
    console.log(
      name(j),
      row.total,
      'memory',
      row.memory.end,
      'backups',
      row.backup.events.length,
      'independent',
      row.independent.births,
      row.independent.end,
      'direct',
      row.direct.end,
      'rhythm',
      row.rhythm.end,
    );
  }
}
