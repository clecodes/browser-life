/** Check uninterrupted inheritance during a return to a previous patch size, on development seeds only. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { foodPatterns } from '../../apps/lab/src/softroam/steering.ts';
import { analyse, chains, pedigree } from './steering-retention-score.ts';
import { carried } from './steering-memory.ts';
import { jobs, key, type Tank } from './steering-patches.ts';

export const traits = ['memory', 'rhythm', 'left', 'right'] as const;
export type Trait = typeof traits[number];

// Require both inputs to exist and the full two-sided response to survive each single cut,
// but not the double cut. Keep sides separate. No reward or knockout in the evolving tank.
export function twoRoutes(n: number[], j: 3 | 4) {
  return !!(n[j] && n[j + 10]) && carried(n) && carried(n.with(j, 0)) &&
    carried(n.with(j + 10, 0)) && !carried(n.with(j, 0).with(j + 10, 0));
}

// These are completed-step census windows (end-duration, end], independent of drop timing and funding.
export function continuity(run: Pick<Tank, 'births'>, passes: boolean[], duration: number, end: number) {
  const masks = new Uint8Array(passes.length);
  for (let i = 1; i < passes.length; i++) {
    if (passes[i]) {
      const { parent, step } = run.births[i];
      const phase = Math.floor((end - step) / duration);
      masks[i] = masks[parent] | (phase >= 0 && phase < 3 ? 1 << phase : 0);
    }
  }
  return masks;
}

export function trace(run: Tank, ids: number[]) {
  const selected = new Set(ids);
  const passes = run.births.map((_, i) => selected.has(i));
  const { root, depth, summary } = chains(run, passes);
  const final = run.samples.at(-1)!.live;
  function window(steps: number) {
    const mask = continuity(run, passes, steps, run.steps);
    const retained = final.filter((i) => mask[i] === 7);
    const deepest = retained.reduce((a, id) => depth[id] > depth[a] ? id : a, 0);
    return {
      retained: retained.length,
      lines: new Set(retained.map((i) => root[i])).size,
      deepest,
      origin: root[deepest],
    };
  }
  const history = run.samples.map((s) => s.live.filter((i) => passes[i]).length);
  return {
    origins: summary.origins,
    copies: summary.copies,
    kept: summary.kept,
    transfers: summary.transfers,
    start: summary.start,
    longest: summary.longest,
    history,
    final: summary.stats.at(-1)!,
    long: window(12000),
    short: window(2000),
  };
}

export function compute(run: Tank) {
  if (
    !run.trace || run.ground || run.wear !== undefined || run.residual !== 0 || run.steps !== 96000 ||
    run.turn !== 48 ||
    !jobs.some((j) => j.seed === run.seed && j.rate === run.mutation && j.pattern === (run.pattern ?? 'original'))
  ) {
    throw Error('wrong settings');
  }
  const { memory, rhythm, unresolved } = analyse(run);
  const nets = pedigree(run);
  const codes = {
    memory,
    rhythm,
    left: memory.filter((i) => twoRoutes(nets[i], 3)),
    right: memory.filter((i) => twoRoutes(nets[i], 4)),
  };
  const pattern = run.pattern ?? 'original', phase = foodPatterns[pattern];
  const funded = { dense: 0, wide: 0, original: 0 };
  let last = 0;
  for (const [t, r, x, y] of run.drops) {
    const expected = !phase ? 3 : Math.ceil(t / phase.duration) % 2 ? phase.first : phase.second;
    if (t <= last || t >= run.steps || t % 40 || r !== expected || x < 0 || y < 0 || x >= 64 || y >= 64) {
      throw Error('wrong patch');
    }
    funded[r === 1 ? 'dense' : r === 8 ? 'wide' : 'original']++;
    last = t;
  }
  const detail = {
    memory: trace(run, memory),
    rhythm: trace(run, rhythm),
    left: trace(run, codes.left),
    right: trace(run, codes.right),
  };
  return {
    codes,
    unresolved,
    summary: {
      seed: run.seed,
      rate: run.mutation,
      pattern,
      initial: run.initial,
      digest: run.digest,
      births: run.births.length - 31,
      funded,
      unresolved: unresolved.length,
      counts: run.samples.map((s) => s.live.length),
      ...detail,
    },
  };
}

export type Score = ReturnType<typeof compute>;
export type Row = Score['summary'];
if (import.meta.main) {
  const [dir, job] = argv.slice(2);
  const rows: Row[] = [];
  for (const { seed, rate, pattern } of jobs) {
    const id = key(seed, rate, pattern);
    if (job && job !== 'summary' && job !== id) continue;
    const path = dir + '/' + id;
    const run: Tank = JSON.parse(readFileSync(path + '.json', 'utf8'));
    const result: Score = job === 'summary' ? JSON.parse(readFileSync(path + '-score.json', 'utf8')) : compute(run);
    const row = result.summary;
    if (
      row.seed !== seed || row.pattern !== pattern || row.rate !== rate || row.digest !== run.digest || run.residual
    ) {
      throw Error('wrong records');
    }
    if (job !== 'summary') writeFileSync(path + '-score.json', JSON.stringify(result));
    rows.push(row);
    console.log(
      id,
      ...traits.map((t) =>
        [row[t].final.count, row[t].long.retained, row[t].short.retained, row[t].final.transfers, row[t].transfers]
          .join('/')
      ),
    );
  }
  if (!rows.length) throw Error('unknown tank');
  if (rows.length === jobs.length) {
    for (const seed of [1, 2]) {
      if (new Set(rows.filter((r) => r.seed === seed).map((r) => r.initial)).size !== 1) {
        throw Error('different starts');
      }
    }
    writeFileSync(dir + '/summary.json', JSON.stringify(rows));
  }
}
