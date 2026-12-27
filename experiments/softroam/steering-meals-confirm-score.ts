/** Score the specified pair, including matched encounters with the actual first two daughters. */
import { type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringFounder } from '../../apps/lab/src/softroam/steering.ts';
import { contest } from './steering-contest.ts';
import { horizon, samples, tileOf } from './steering-two-meals.ts';
import { copy, type Encounter, find, swim } from './steering-two-meals-encounters.ts';
import { beforeResensing, division, meals } from './steering-two-meals-results.ts';
import { wins } from './steering-two-meals-contest.ts';
import { ancestry, eq, type Event, paired, replay, type Source, type Tank } from './steering-meals-confirm-scan.ts';

export function compete(seed: number, offset: number, s: Source) {
  const race = (a: number[], b: number[]) => contest(seed, a, b, offset, 4000, 48, true, false, 2000, 'short', 1);
  return s.pairs.map(({ normal, brief, cut, flat }) => {
    const control = race(cut, cut);
    return {
      flat,
      direct: { test: race(normal, cut), neutral: control },
      feedback: { test: race(normal, brief), neutral: race(brief, brief) },
      delay: { test: race(brief, cut), neutral: control },
    };
  });
}
export type Races = ReturnType<typeof compete>;
export function raceScore(seed: number, offset: number, r: Races) {
  if (r.length !== 2) throw Error('wrong arm count');
  return r.map(({ flat, direct, feedback, delay }, i) => {
    if (flat !== !!i || !eq(direct.neutral, delay.neutral)) throw Error('wrong thrust or control');
    for (const arm of [direct, feedback, delay]) {
      for (const t of [arm.test, arm.neutral]) {
        if (
          t.seed !== seed || t.offset !== offset || t.residual !== 0 || t.steps !== 4000 ||
          !Number.isInteger(t.count) || !Number.isInteger(t.total) || t.count < 0 || t.count > t.total
        ) throw Error('bad contest');
      }
    }
    return { flat, direct: wins(direct), feedback: wins(feedback), delay: wins(delay) };
  });
}

// Keep the original loss time and horizon fixed. Reject any earlier bite from the target or a new cue
// after losing contact. The donor cannot use an extended view at the point of the original loss.
export function transplant(start: SoftRoamWorld, e: Event, n: number[], frame?: (w: SoftRoamWorld) => void) {
  const v = copy(start), c = find(v, e.id);
  if (v.step !== e.start || v.sigA[c] || v.sigB[c]) throw Error('wrong first reading');
  v.setPulse(c, n);
  let firstBite = 0, seenAgain = 0, dead = false, valid = true;
  let route: { signal: number; masked: number | null; misses: boolean; repair: number } | undefined;
  for (;;) {
    frame?.(v);
    if (!dead) {
      const j = v.step - e.step;
      const d = v.events.deaths.find((x) => x.cid === e.id);
      dead = !!d;
      if (!d && (!v.alive[c] || v.cid[c] !== e.id)) throw Error('lost focal swimmer');
      const tile = d ? (d.y >>> 10) * v.size + (d.x >>> 10) : tileOf(v, c);
      if (j <= 0 && tile === e.tile) valid = false;
      if (j > 0 && tile === e.tile && (d ? d.ate : v.ateFromGround(c))) firstBite ||= j;
      if (!dead) {
        const food = samples(v, c).filter((t) => v.food[t]);
        if (j < 0 && (food.length !== 1 || food[0] !== e.tile || samples(v, c)[e.side === 1 ? 1 : 0] !== e.tile)) {
          valid = false;
        }
        if (j === 0 && (food.length || !v.food[e.tile])) valid = false;
        if (j === 0 && valid) {
          const active = (w: SoftRoamWorld) => (e.route ? w.sigB : w.sigA)[c];
          const signal = active(v);
          if (signal && !(e.route ? v.sigA : v.sigB)[c] && n[31 + e.route] && n[1 + 11 * e.route]) {
            const masked = copy(start);
            masked.setPulse(c, n.with(3, 0).with(4, 0).with(13, 0).with(14, 0));
            while (masked.step < e.step) masked.stepOnce();
            masked.checkInvariants();
            if (masked.census().residual !== 0) throw Error('masked matter');
            const run = (mode: Parameters<typeof swim>[3]) => swim(copy(v), c, { ...e, signal }, mode, undefined, n);
            route = {
              signal,
              masked: masked.alive[c] && masked.cid[c] === e.id ? active(masked) : null,
              misses: !run('output').focal && !run('reset').focal && !run('brief').focal,
              repair: run('restore').digest,
            };
          }
        }
        if (j > 0 && food.length) seenAgain ||= j;
      }
    }
    if (v.step === e.step + horizon) break;
    v.stepOnce();
  }
  v.checkInvariants();
  if (v.census().residual !== 0) throw Error('matter');
  const digest = v.digest();
  if (route && route.repair !== digest) throw Error('donor repair mismatch');
  const pass = valid && firstBite > 0 && (!seenAgain || firstBite <= seenAgain);
  return {
    valid,
    firstBite,
    seenAgain,
    digest,
    pass,
    route,
    dependent: pass && route?.masked === 0 && route.misses,
  };
}
type Match = ReturnType<typeof transplant>;
type Branch = Event & Encounter & {
  repair: number;
  spare: ReturnType<typeof swim>;
  donors: { id: number; result: Match }[];
};
export function inspect(t: Tank, s: Source) {
  const g = paired(t.events),
    n = ancestry(t, s),
    due = new Map<number, Event[]>(),
    matches = new Map<Event, Branch['donors']>();
  const rows = new Map<Event, Branch>();
  for (const pair of g.natural) {
    for (const e of pair) {
      for (const step of [e.start, e.step]) due.set(step, [...due.get(step) ?? [], e]);
      if (!pair.every((x) => x.kept.firstBirth > x.kept.firstBite)) continue;
      const ids = [0, e.id, ...pair.map((x) => x.child)];
      for (const x of pair) {
        if (!x.child || t.births[x.child].parent !== e.id || t.births[x.child].step !== x.step + x.kept.firstBirth) {
          throw Error('wrong daughter');
        }
      }
      matches.set(e, ids.map((id) => ({ id, result: null as unknown as Match })));
    }
  }
  if (due.size) {
    replay(t, s, (w) => {
      for (const e of due.get(w.step) ?? []) {
        if (w.step === e.start) {
          for (const donor of matches.get(e) ?? []) {
            donor.result = transplant(w, e, donor.id ? n[donor.id] : steeringFounder(true));
            if (donor.id === e.id && (!donor.result.pass || donor.result.digest !== e.kept.digest)) {
              throw Error('transplant mismatch');
            }
          }
          continue;
        }
        const c = find(w, e.id);
        const run = (mode: Parameters<typeof swim>[3]) => swim(copy(w), c, e, mode, undefined, n[e.id]);
        const restored = run('restore');
        if (!eq(e.kept, restored) || !beforeResensing(restored)) throw Error('repair mismatch');
        rows.set(e, {
          ...e,
          first: true,
          output: run('output'),
          reset: run('reset'),
          brief: run('brief'),
          spare: run('spare'),
          repair: restored.digest,
          donors: matches.get(e) ?? [],
        });
      }
    });
  }
  const checks = g.natural.map((pair) => pair.map((e) => rows.get(e)!));
  return checks;
}
export type Checks = ReturnType<typeof inspect>;
export function inherited(pair: Branch[]) {
  return pair.every(division) && !pair.every((e) => e.donors[0].result.pass) &&
    pair.every((e) => e.donors[1].result.dependent) &&
    [2, 3].some((i) => pair.every((e) => e.donors[i].result.dependent));
}
export function score(t: Tank, checks: Checks) {
  const g = paired(t.events);
  if (t.residual !== 0 || checks.length !== g.natural.length || t.total !== t.samples.at(-1)!.live.length) {
    throw Error('missing cases');
  }
  for (const [i, pair] of checks.entries()) {
    if (pair.length !== 2) throw Error('incomplete pair');
    for (const [j, e] of pair.entries()) {
      const { first, output, reset, brief, repair, spare, donors, ...raw } = e;
      if (
        !first || !eq(raw, g.natural[i][j]) || repair !== e.kept.digest ||
        ![output, reset, brief, spare].every((x) => Number.isInteger(x.digest))
      ) throw Error('bad comparison');
      if (pair.every((x) => x.kept.firstBirth > x.kept.firstBite)) {
        if (
          !eq(donors.map((d) => d.id), [0, e.id, ...pair.map((x) => x.child)]) || !donors[1].result.pass ||
          donors[1].result.digest !== repair
        ) throw Error('missing donor');
      }
    }
  }
  const fed = checks.filter((pair) => pair.every(meals)),
    full = fed.filter((pair) => pair.every(division)),
    passed = full.filter(inherited);
  const best = (passed[0] ?? full[0] ?? fed[0] ?? checks[0] ?? g.opportunities[0])?.[0].id ?? 0;
  const byID = (arr: Checks) => arr.map((p) => p[0].id);
  return {
    digest: t.digest,
    residual: t.residual,
    total: t.total,
    births: t.births.length - 31,
    carriers: t.carriers,
    swimmers: g.swimmers,
    both: g.both,
    opportunities: g.opportunities.length,
    natural: g.natural.length,
    fed: byID(fed),
    full: byID(full),
    inherited: byID(passed),
    best,
  };
}
export type Result = ReturnType<typeof score>;
export function totals(rows: { evolved: Result; supplied: Result; races: ReturnType<typeof raceScore> }[]) {
  if (rows.length !== 16) throw Error('partial panel');
  function counts(kind: 'evolved' | 'supplied') {
    const tanks = rows.map((r) => r[kind]);
    const count = (test: (t: Result) => number) => tanks.filter((t) => t.total > 0 && test(t) > 0).length;
    return {
      extinct: tanks.filter((t) => !t.total).length,
      opportunities: count((t) => t.opportunities),
      natural: count((t) => t.natural),
      fed: count((t) => t.fed.length),
      full: count((t) => t.full.length),
      inherited: count((t) => t.inherited.length),
    };
  }
  const races = [0, 1].map((i) => {
    const count = (k: 'direct' | 'feedback' | 'delay') => rows.filter((r) => r.races[i][k]).length;
    return { flat: !!i, direct: count('direct'), feedback: count('feedback'), delay: count('delay') };
  });
  const evolved = counts('evolved'), supplied = counts('supplied');
  return {
    evolved,
    supplied,
    races,
    selected: races.every((r) => r.direct >= 12 && r.feedback >= 12),
    recurs: evolved.full >= 12 && evolved.inherited >= 12,
  };
}
