/** Build the player from the locked panel only. No extra worlds. Replays verify the original birth and death logs. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { argv } from 'node:process';
import { steeringFounder } from '../../apps/lab/src/softroam/steering.ts';
import { horizon, samples, tileOf } from './steering-two-meals.ts';
import { lens } from './steering-two-meals-clips.ts';
import { copy, find, type Mode, swim } from './steering-two-meals-encounters.ts';
import { beforeResensing, division, meals } from './steering-two-meals-results.ts';
import { ancestry, eq, type Kind, paired, replay, verified } from './steering-meals-confirm-scan.ts';
import { type Checks, type Result, score, type totals, transplant } from './steering-meals-confirm-score.ts';
import { file, folder, recorded } from './steering-meals-confirm.ts';

type Row = Record<Kind, Result & { historyHash: string; checksHash: string }> & { seed: number };
type Summary = { totals: ReturnType<typeof totals>; rows: Row[]; freeze: string };
const load = (name: string) => JSON.parse(readFileSync(name + '.json', 'utf8'));
const summary: Summary = load(folder + '/results');
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
function check(path: string, expected: string) {
  if (hash(path) !== expected || !eq(JSON.parse(readFileSync(path + '.stamp', 'utf8')), [summary.freeze, expected])) {
    throw Error('wrong film input ' + path);
  }
}
if (hash(folder + '/freeze.json') !== summary.freeze) throw Error('bad freeze');
for (const [path, sha] of Object.entries(load(folder + '/freeze').files)) {
  if (hash(path) !== sha) throw Error('source changed: ' + path);
}
const panelHash = hash(folder + '/results.json');
check(folder + '/results.json', panelHash);
const kinds: Kind[] = ['evolved', 'supplied'];
function level(r: Result) {
  return r.inherited.length ? 5 : r.full.length ? 4 : r.fed.length ? 3 : r.natural ? 2 : r.opportunities ? 1 : 0;
}
function selected() {
  return kinds.flatMap((kind) => {
    const tanks = summary.rows.filter((r) => r[kind].best).sort((a, b) => level(b[kind]) - level(a[kind]));
    if (!tanks.length) return [];
    const first = tanks[0], failure = tanks.find((r) => level(r[kind]) < level(first[kind]));
    return (failure ? [first, failure] : [first]).map(({ seed, [kind]: r }) => ({
      kind,
      seed,
      id: r.best,
      level: level(r),
      panelHash,
      historyHash: r.historyHash,
      checksHash: r.checksHash,
    }));
  });
}
type Pick = ReturnType<typeof selected>[number];
type Frame = ReturnType<typeof lens>;
function verifyPick(p: Pick) {
  check(file(p.seed, p.kind) + '.json', p.historyHash);
  check(file(p.seed, p.kind) + '-checks.json', p.checksHash);
}
function extract(pick: Pick) {
  verifyPick(pick);
  const { kind, seed, id } = pick;
  const source = verified(), t = recorded(seed, kind), n = ancestry(t, source);
  const checks: Checks = load(file(seed, kind) + '-checks');
  if (score(t, checks).best !== id) throw Error('selection mismatch');
  const pair = paired(t.events).opportunities.find((p) => p[0].id === id)!;
  const measured = checks.find((p) => p[0].id === id);
  const pre: Frame[][] = [[], []];
  const gardens: Record<number, Frame[]>[] = [{}, {}];
  const donors: Record<number, ReturnType<typeof transplant>>[] = [{}, {}];
  const lineage = [];
  for (let i = id; i; i = t.births[i].parent) lineage.unshift({ id: i, ...t.births[i] });
  const children = pair.filter((e) => e.child).map((e) => e.child);
  const bio: Record<number, string> = {
    0: 'Simple founder',
    [id]: kind === 'evolved' ? 'Swimmer ' + id : 'Supplied network',
  };
  for (const child of children) bio[child] = 'Daughter ' + child;
  const dates = pair.map((e) => Math.max(t.births[id].step, e.start - 8));
  const previous = [false, false];
  // Earlier relatives are alternative controllers for the same physical swimmer.
  // Their matched replays cannot establish the reproductive effect of a mutation.
  const lastOutput = lineage.findLast((b) =>
    (b.index === 31 || b.index === 32) && b.value !== 0 && n[b.parent][b.index] === 0
  );
  if (kind === 'evolved' && lastOutput) {
    bio[lastOutput.parent] = 'Parent ' + lastOutput.parent;
    if (lastOutput.id !== id) bio[lastOutput.id] = 'Daughter ' + lastOutput.id;
  }
  const clips: ReturnType<typeof clip>[] = [];
  function clip(i: number, tracks: Record<Mode, { frames: Frame[]; outcome: ReturnType<typeof swim> }>) {
    const e = pair[i],
      branch = {
        ...e,
        first: true,
        output: tracks.output.outcome,
        brief: tracks.brief.outcome,
        reset: tracks.reset.outcome,
      };
    const frames = tracks.kept.frames, until = frames.slice(1, e.kept.firstBirth + 1);
    const all = until.reduce((s, f) => s + f.ate, 0), target = until.reduce((s, f) => s + f.bite, 0);
    const budget = {
      initial: frames[0].store,
      all,
      target,
      necessary: !!e.child && frames[0].store + all - target < 120,
    };
    return {
      ...e,
      bio,
      seed,
      kind,
      title: kind === 'evolved' ? 'EVOLVED' : 'SUPPLIED',
      label: kind === 'evolved' ? 'As evolved' : 'Supplied network',
      pre: pre[i],
      previous: previous[i],
      tracks,
      garden: gardens[i],
      matches: donors[i],
      budget,
      fed: meals(branch),
      full: division(branch),
      early: beforeResensing(e.kept),
    };
  }
  replay(t, source, (w) => {
    for (const [i, e] of pair.entries()) {
      if (w.step < dates[i] || w.step > e.step) continue;
      const c = find(w, id);
      if (w.step < e.step) {
        if (w.step === e.start - 1) {
          const tiles = samples(w, c), k = e.side === 1 ? 1 : 0;
          previous[i] = tiles[k] === e.tile && !!w.food[e.tile] && !w.food[tiles[1 - k]] && tileOf(w, c) !== e.tile;
        }
        if (w.step === e.start) {
          for (const donor of Object.keys(bio).map(Number)) {
            const frames = pre[i].slice();
            const match = transplant(w, e, donor ? n[donor] : steeringFounder(true), (v) => frames.push(lens(v, e, c)));
            const previous = measured?.[i].donors.find((b) => b.id === donor);
            if (previous && !eq(previous.result, match)) throw Error('mismatched donor');
            if (donor === id && match.digest !== e.kept.digest) throw Error('bad source transplant');
            gardens[i][donor] = frames;
            donors[i][donor] = match;
          }
        }
        pre[i].push(lens(w, e, c));
        continue;
      }
      const fork = (mode: Mode) => {
        const frames: Frame[] = [];
        const outcome = swim(copy(w), c, e, mode, (v) => frames.push(lens(v, e, c)), n[id]);
        if (mode !== 'restore' && measured && !eq(outcome, measured[i][mode])) throw Error('bad branch');
        if (
          frames.length !== horizon + 1 || frames.reduce((s, f) => s + f.bite, 0) !== outcome.focal ||
          frames.slice(1).flatMap((f) => f.children).length !== outcome.births
        ) throw Error('film mismatch');
        return { frames, outcome };
      };
      const tracks = {
        kept: fork('kept'),
        output: fork('output'),
        brief: fork('brief'),
        reset: fork('reset'),
        spare: fork('spare'),
        restore: fork('restore'),
      };
      if (
        !eq(tracks.kept, tracks.restore) || !eq(e.kept, tracks.kept.outcome) ||
        !eq(gardens[i][id], [...pre[i], ...tracks.kept.frames])
      ) throw Error('failed repair');
      clips.push(clip(i, tracks));
    }
  });
  if (clips.length !== 2) throw Error('bad clip count');
  return {
    pick,
    lineage,
    lastOutput,
    children,
    networks: Object.fromEntries(Object.keys(bio).map((k) => [k, +k ? n[+k] : steeringFounder(true)])),
    clips,
  };
}
type Story = ReturnType<typeof extract>;
const chapterFile = (i: number) => folder + '/sequence-' + i;
function build() {
  const stories: Story[] = selected().map((p, i) => {
    verifyPick(p);
    check(chapterFile(i) + '.json', hash(chapterFile(i) + '.json'));
    const item: Story = load(chapterFile(i));
    if (!eq(p, item.pick)) throw Error('bad sequence');
    return item;
  });
  const clips = stories.flatMap((s) => s.clips);
  const chapters: (number | string)[][] = [];
  const schedule: (string | number)[][] = [];
  const report = stories.map(({ clips, ...s }) => ({
    ...s,
    clips: clips.map(({ tracks, pre: _, garden: __, ...c }) => ({
      ...c,
      outcomes: Object.fromEntries(Object.entries(tracks).map(([k, v]) => [k, v.outcome])),
    })),
  }));
  writeFileSync(folder + '/featured.json', JSON.stringify(report, null, 2) + '\n');
  for (const [i, story] of stories.entries()) {
    const { kind, id, seed } = story.pick;
    const title = kind === 'evolved' ? 'Evolved' : 'Supplied';
    const route = (j: number) => story.clips[j].route ? 'B' : 'A';
    const diff = story.clips[1].step - story.clips[0].step;
    const start = chapters.length;
    for (const [j, e] of story.clips.entries()) {
      const name = route(j);
      const what = i === 0 && e.full
        ? (j ? diff.toLocaleString('en-US') + ' steps later, the other signal' : 'One swimmer, two different routes')
        : e.full
        ? 'A bite and a division'
        : e.fed
        ? e.kept.firstBirth ? 'A bite without a clear division effect' : 'A meal without a division'
        : e.kept.firstBite
        ? 'A bite with another explanation'
        : 'The swimmer misses the tile';
      const caption = (j ? 'The same swimmer, ' + diff + ' steps later. ' : '') +
        (kind === 'evolved'
          ? 'This family began with silent signals. '
          : 'These swimmers started with the network of 14879. ') +
        (e.full
          ? 'The swimmer eats from this tile and then divides. Neither happens in any of the three removals.'
          : e.fed
          ? 'All three removals block the meal. This encounter falls short of the division test.'
          : !e.early
          ? 'It misses the tile or senses food again before the bite.'
          : 'At least one edited copy also reaches this meal.');
      chapters.push([2 * i + j, title + ' ' + seed + ' · ' + name, what, name, caption]);
      if (i === 0) schedule.push([start + j, 'output']);
    }
    const chosen = story.clips[1].fed ? 1 : 0;
    const add = (name: string, title: string, caption: string, left: number, right: number, j = chosen) => {
      chapters.push([2 * i + j, name, title, 'garden', caption, left, right]);
      if (i === 0) schedule.push([chapters.length - 1]);
    };
    if (i === 0) {
      add(
        'The founder',
        'What the founder could do',
        'Both copies start with empty signals during the same encounter.',
        0,
        id,
      );
      if (story.lastOutput) {
        const b = story.lastOutput;
        add(
          'The inherited change',
          'One new link from A to steering',
          'In the same body, compare the parent’s network with the one its daughter inherited.',
          b.parent,
          b.id,
          story.clips.findIndex((e) => e.route === b.index - 31),
        );
      }
      if (story.children.length) {
        const daughter = story.children.find((d) => story.clips.every((c) => c.matches[d].dependent)) ??
          story.children[0];
        for (const j of [0, 1]) {
          add(
            'The daughter · ' + route(j),
            story.clips[j].matches[daughter].dependent
              ? 'The daughter uses the same route'
              : 'The daughter falls short on this route',
            'The right copy runs the daughter’s network in the parent’s body from the recorded cue.',
            id,
            daughter,
            j,
          );
        }
      }
      const [first, second] = story.children;
      if (
        !eq(story.networks[first], story.networks[id]) ||
        !eq(story.networks[second].with(10, 0), story.networks[first]) ||
        story.networks[second][10] !== 16 || story.clips[1].matches[second].firstBite
      ) throw Error('wrong daughters');
      for (const j of [0, 1]) {
        add(
          'The sisters · ' + route(j),
          j ? 'One sister misses the second meal' : 'Both sisters reach the first meal',
          'The two daughters’ networks differ by one weight. Both swim in their parent’s starting state.',
          first,
          second,
          j,
        );
      }
      schedule.splice(4, 2);
      schedule.push([start + chosen, 'restore']);
    } else if (kind === 'evolved') schedule.push([start + (story.clips[0].full ? 1 : 0), 'output']);
  }
  const t = summary.totals;
  const verdict = 'The full sequence evolved in ' + t.evolved.full + ' of 16 worlds. In ' + t.evolved.inherited +
    ' of those 16, a daughter also used both routes in matched tests. The required count was 12. Supplying the original network from the outset gave ' +
    t.supplied.full + ' full results in 16 shorter trials.';
  const html = readFileSync('experiments/softroam/steering-two-meals.html', 'utf8');
  writeFileSync(
    folder + '/watch.html',
    html.replace(
      '__DATA__',
      () => JSON.stringify({ clips, results: { totals: t }, confirmation: { verdict, chapters, schedule } }),
    ),
  );
  console.log({ scenes: chapters.length, schedule });
}
if (import.meta.main) {
  const picks = selected();
  if (argv[2] === 'list') console.log(picks.map(({ kind, seed, id, level }) => ({ kind, seed, id, level })));
  else if (argv[2] === 'jobs') console.log(picks.map((_, i) => i).join(' '));
  else if (argv[2] === 'build') build();
  else {
    const i = Number(argv[2]);
    writeFileSync(chapterFile(i) + '.json', JSON.stringify(extract(picks[i])));
    const name = chapterFile(i) + '.json';
    writeFileSync(name + '.stamp', JSON.stringify([summary.freeze, hash(name)]));
    console.log('Reconstructed', i);
  }
}
