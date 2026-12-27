/** Recompute all paired summaries from raw histories, classifications, branch replays and rare placements. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { foodPatterns } from '../../apps/lab/src/softroam/steering.ts';
import { jobs, key, type Tank } from './steering-patches.ts';
import { type Score, trace } from './steering-patches-score.ts';
import { type compete, family, habitats, pairs, relatives, trials } from './steering-patches-contest.ts';
import { rhythmFamily, rhythmTank } from './steering-patches-rhythm.ts';
import { losses, lossPairs, type replayLoss } from './steering-patches-loss.ts';
import { cycle } from './steering-gait.ts';
import { focal, type Fork } from './steering-patches-fork.ts';
import { carried } from './steering-memory.ts';

export function results(dir: string) {
  const read = (id: string) => JSON.parse(readFileSync(dir + '/' + id + '.json', 'utf8'));
  const run: Tank = read(family), fork: Fork = read('fork');
  const { branch, at } = relatives(run);
  const rows = jobs.map(({ seed, rate, pattern }) => {
    const name = key(seed, rate, pattern), record: Tank = read(name);
    const { codes, summary: s }: Score = read(name + '-score');
    if (
      s.digest !== record.digest || seed !== s.seed || rate !== s.rate || pattern !== s.pattern ||
      record.residual !== 0 ||
      record.initial !== s.initial || record.steps !== 96000 || s.births !== record.births.length - 31 ||
      record.drops.length !== s.funded.dense + s.funded.original + s.funded.wide
    ) throw Error('history mismatch');
    const right = new Set(codes.right);
    const both = trace(record, codes.left.filter((id) => right.has(id)));
    const stats = (t: typeof both) => ({
      end: t.final.count,
      long: t.long.retained,
      short: t.short.retained,
      transfers: t.final.transfers,
      best: t.transfers,
      origin: t.final.from,
      last: t.final.deepest,
    });
    const phase = foodPatterns[pattern]?.duration ?? record.steps;
    const funded = new Array(record.steps / phase).fill(0);
    for (const [t] of record.drops) funded[Math.floor((t - 1) / phase)]++;
    return {
      seed,
      rate,
      pattern,
      digest: s.digest,
      initial: s.initial,
      alive: s.counts.at(-1)!,
      births: s.births,
      funded: s.funded,
      perPhase: phase >= 2000 ? funded : undefined,
      unresolved: s.unresolved,
      memory: stats(s.memory),
      rhythm: stats(s.rhythm),
      left: stats(s.left),
      right: stats(s.right),
      both: stats(both),
    };
  });
  for (const seed of [1, 2]) {
    if (new Set(rows.filter((r) => r.seed === seed).map((r) => r.initial)).size !== 1) {
      throw Error('different starts');
    }
  }
  const target = rows.find((r) => key(r.seed, r.rate, r.pattern) === family)!;
  if (target.both.origin !== focal || target.both.last !== 19533 || target.both.transfers !== 32) {
    throw Error('wrong family');
  }
  const lineage = branch.map((id) => {
    const { parent, step, index, value } = run.births[id];
    return { id, parent, step, index, value, old: index < 0 ? null : at(parent)[index] };
  });
  const familyIds = new Set([focal]);
  run.births.forEach((b, i) => {
    if (familyIds.has(b.parent)) familyIds.add(i);
  });
  if (fork.start !== run.births[focal].step || fork.races.length !== 6) throw Error('wrong fork');
  for (const [i, row] of fork.races.entries()) {
    if (
      row.pattern !== habitats[i >> 1] || row.restored !== (i % 2 === 0) || row.residual !== 0 ||
      row.counts.length !== 46 || row.counts.some((r, k) =>
        r.step !== (51 + k) * 1000 || r.family > r.total || r.retained > r.family
      )
    ) {
      throw Error('invalid fork');
    }
    if (
      i === 0 && (row.digest !== run.digest || row.births !== familyIds.size - 1 ||
        row.counts.some((r) => run.samples[r.step / 1000].live.filter((id) => familyIds.has(id)).length !== r.family) ||
        row.counts.at(-1)!.retained !== target.both.end)
    ) throw Error('failed restoration');
  }
  const beat = rhythmFamily(read(rhythmTank));
  const naturalLosses = losses(run).map((incident) => {
    const replay: ReturnType<typeof replayLoss> = read('remove-' + incident.id);
    if (
      replay.id !== incident.id || replay.start !== incident.turns[0].born || replay.residual !== 0 ||
      replay.end > run.steps || replay.end < replay.start
    ) throw Error('mismatched intervention');
    return { ...incident, replay };
  });
  const nets = { ...pairs(run), ...beat.pairs, ...lossPairs(run) };
  const jobsByPosition: ReturnType<typeof compete>[] = Array.from({ length: 20 }, (_, i) => [
    ...read('placement-' + i),
    ...read('rhythm-' + i),
    ...read('loss-' + i),
  ]);
  const more = ['beat', 'beatThrust', 'laterBeat', 'loss', 'lossThrust', 'leftThrust'] as const;
  const tests = [...trials, ...more.map((label) => ({ pattern: 'short' as const, label }))];
  const contests = tests.map(({ pattern, label }, index) => {
    const wins = [0, 0], gains = [0, 0], shares: number[] = [], controls: number[] = [];
    for (const [i, samples] of jobsByPosition.entries()) {
      const { pattern: p, label: l, test, neutral } = samples[index];
      if (p !== pattern || l !== label) throw Error('contest mismatch');
      const group = Math.floor(i / 10);
      const anchor = jobsByPosition[group * 10][index].neutral;
      if (neutral.digest !== anchor.digest || neutral.total !== anchor.total) throw Error('different neutral tanks');
      for (const a of [test, neutral]) {
        if (
          a.steps !== 4000 || a.residual !== 0 || a.total <= 0 || a.count < 0 || a.count > a.total ||
          a.seed !== group + 1 || a.offset !== i % 10
        ) throw Error('contest failure');
      }
      shares.push(test.count / test.total);
      controls.push(neutral.count / neutral.total);
      if (test.count * 10 > test.total) {
        gains[group]++;
        if (test.count * neutral.total > neutral.count * test.total) wins[group]++;
      }
    }
    for (const k of [0, 10]) {
      if (Math.abs(controls.slice(k, k + 10).reduce((a, b) => a + b, 0) - 1) > 1e-10) {
        throw Error('control placements do not partition the population');
      }
    }
    const sorted = shares.toSorted((a, b) => a - b);
    return {
      pattern,
      label,
      wins,
      gains,
      median: (sorted[9] + sorted[10]) / 2,
      response: nets[label].map((n) => label in beat.pairs ? !!cycle(n)?.reversing : carried(n)),
    };
  });
  const races = fork.races.map(({ counts, ...rest }) => ({ ...rest, ...counts.at(-1)! }));
  return { rows, contests, nets, races, lineage, rhythmLine: beat.line, naturalLosses };
}
if (import.meta.main) {
  const out = results(argv[2]);
  writeFileSync(argv[2] + '/results.json', JSON.stringify(out, null, 2) + '\n');
  for (const { pattern, label, wins, median, response } of out.contests) {
    console.log(pattern, label, wins.join('/'), (100 * median).toFixed(1), response);
  }
}
