/** A descriptive audit of an already selected lineage. Encounters in one world are not replications. */
import { readFileSync, writeFileSync } from 'node:fs';
import { history, horizon, out, read } from './steering-two-meals.ts';
import type { Encounter, Outcome } from './steering-two-meals-encounters.ts';
import { summary } from './steering-two-meals-contest.ts';
import { timingSummary } from './steering-two-meals-timing.ts';

export const beforeResensing = (v: Outcome) => v.firstBite > 0 && (!v.seenAgain || v.firstBite <= v.seenAgain);
export const meals = (e: Encounter) => beforeResensing(e.kept) && !e.output.focal && !e.reset.focal && !e.brief.focal;
export const division = (e: Encounter) =>
  meals(e) && e.kept.firstBirth > e.kept.firstBite && !e.output.births && !e.reset.births && !e.brief.births;
export function pairs(cases: Encounter[]) {
  const grouped = new Map<number, Encounter[]>();
  for (const e of cases) {
    if (e.first) {
      const group = grouped.get(e.id) ?? [];
      if (group.some((v) => v.route === e.route)) throw Error('duplicate first contact');
      group.push(e);
      grouped.set(e.id, group);
    }
  }
  const seen = [...grouped.values()].filter((g) => g.length === 2);
  const independent = seen.filter(([a, b]) =>
    a.tile !== b.tile && (b.start > a.step + horizon || a.start > b.step + horizon)
  );
  const both = independent.filter((g) => g.every(meals));
  return {
    swimmers: grouped.size,
    bothSignals: seen.length,
    separated: independent.length,
    meals: both.map((g) => g[0].id),
    divisions: both.filter((g) => g.every(division)).map((g) => g[0].id),
  };
}
export function tally(cases: Encounter[]) {
  return [0, 1].map((route) => {
    const group = cases.filter((e) => e.first && e.route === route);
    function compare(mode: 'output' | 'reset' | 'brief') {
      function metric(what: 'focal' | 'all' | 'births') {
        const more = group.filter((e) => e.kept[what] > e[mode][what]).length;
        const less = group.filter((e) => e.kept[what] < e[mode][what]).length;
        return { more, equal: group.length - more - less, less };
      }
      return { target: metric('focal'), anyFood: metric('all'), births: metric('births') };
    }
    return { route, count: group.length, output: compare('output'), reset: compare('reset'), brief: compare('brief') };
  });
}
export const keys = [
  '14879-80779',
  '14879-81103',
  '14985-81830',
  '17286-93533',
  '17511-93710',
  '17511-94179',
  '12312-66919',
  '12312-67305',
  '15082-82230',
  '14985-80972',
  '12293-67031',
];
export function compile() {
  const h = history(),
    cases: Encounter[] = read(out + '/encounters'),
    clips = keys.map((k) => read(out + '/clip-' + k));
  const line = clips[0].ancestry as number[];
  if (
    line[0] !== 17 || !line.includes(11121) || !line.includes(12293) || h.r.births[14985].parent !== 14879 ||
    h.r.births[15058].parent !== 14879 || h.n[14985].join() !== h.n[14879].join()
  ) throw Error('wrong family');
  const first = read(out + '/first');
  if (
    JSON.stringify(cases.filter((e) => e.first).map(({ first, kept, output, reset, brief, ...cue }) => cue)) !==
      JSON.stringify(first)
  ) throw Error('wrong sample');
  const featured = clips.map((clip, i) => {
    const { id, step, tile, route, tracks, garden } = clip;
    const e = cases.find((t) => t.id === id && t.step === step);
    if (!e || keys[i] !== id + '-' + step || JSON.stringify(tracks.kept) !== JSON.stringify(tracks.restore)) {
      throw Error('restoration mismatch');
    }
    for (const k of ['kept', 'output', 'brief', 'reset'] as const) {
      if (JSON.stringify(tracks[k].outcome) !== JSON.stringify(e[k])) throw Error('stale clip');
    }
    const initial = tracks.kept.frames[0].store;
    const firstBirth = e.kept.firstBirth;
    const before = tracks.kept.frames.slice(1, firstBirth + 1);
    const sum = (rows: { ate: number; bite: number; children: number[]; step: number }[]) => ({
      food: rows.reduce((s, f) => s + f.ate, 0),
      target: rows.reduce((s, f) => s + f.bite, 0),
      children: rows.flatMap((f) => f.children),
    });
    const intake = sum(before);
    const transplants = Object.fromEntries(
      Object.entries(garden).map(([id, frames]) => [
        id,
        sum((frames as Parameters<typeof sum>[0]).filter((f) => f.step > step)),
      ]),
    );
    return {
      id,
      step,
      tile,
      route,
      initial,
      byFirstBirth: firstBirth ? intake : null,
      transplants,
      spare: tracks.spare.outcome,
      record: e,
    };
  });
  const results = {
    pairs: pairs(cases),
    comparisons: tally(cases),
    scores: summary(),
    timing: timingSummary(),
    birth: read(out + '/birth'),
    featured,
    lineage: line.map((id) => ({ id, ...h.r.births[id] })),
  };
  return { results, clips };
}
if (import.meta.main) {
  const { results, clips } = compile();
  const template = readFileSync(new URL('./steering-two-meals.html', import.meta.url), 'utf8');
  writeFileSync(out + '/watch.html', template.replace('__DATA__', () => JSON.stringify({ clips, results })));
  writeFileSync(out + '/results.json', JSON.stringify(results, null, 2) + '\n');
  console.log(results.pairs);
}
