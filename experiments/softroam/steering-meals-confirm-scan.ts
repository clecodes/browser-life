/** Detect first encounters online, before their outcomes. Ignore the development lineage when searching fresh tanks. */
import { PULSE_W, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringFounder, steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import type { Birth } from './steering.ts';
import { pedigree } from './steering-retention-score.ts';
import { type Cue, history, horizon, samples, tileOf } from './steering-two-meals.ts';
import { beforeResensing } from './steering-two-meals-results.ts';
import type { Outcome } from './steering-two-meals-encounters.ts';
import { participants } from './steering-two-meals-contest.ts';
import development from './steering-two-meals-results.json' with { type: 'json' };

export const durations = { evolved: 96000, supplied: 12000 };
export type Kind = keyof typeof durations;
export type Event = Cue & { kept: Outcome; child: number };
export type Pair = [Event, Event];
export type Config = { seed: number; kind: Kind };
export const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export function verified() {
  const { n, r } = history(), pairs = participants().filter((x) => x.id === 12293);
  const line = development.lineage.map((b) => b.id);
  if (
    line.at(-1) !== 14879 || line[0] !== 17 || !line.includes(12293) ||
    development.lineage.some(({ id, ...birth }, i) =>
      birth.parent !== (line[i - 1] ?? 0) || !eq(r.births[id], birth)
    ) ||
    !eq(pairs[0].normal, n[12293]) || !eq(pairs[0].cut, n[11121]) || !eq(n[14985], n[14879]) ||
    !eq(n[0], steeringFounder(true))
  ) throw Error('unverified development networks');
  return { supplied: n[14879], evolved: n[0], pairs };
}
export type Source = ReturnType<typeof verified>;
export const weights = (w: SoftRoamWorld, c: number) => Array.from(w.pulseW.subarray(c * PULSE_W, (c + 1) * PULSE_W));
export function initial(cfg: Config, source: Source) {
  const w = steeringWorld(cfg.seed, 48, cfg.kind === 'supplied' ? 0 : .3, true, false, 2000, 'short', 1);
  for (let c = 0; c < w.cap; c++) {
    if (w.alive[c]) {
      if (cfg.kind === 'supplied') w.setPulse(c, source.supplied);
      if (!eq(weights(w, c), source[cfg.kind]) || w.sigA[c] || w.sigB[c]) throw Error('wrong founder');
    }
  }
  if (
    w.bodyCount !== 30 || w.size !== 64 || w.cfg.life !== 2000 || w.cfg.pulseLapse !== 1 || w.cfg.pulseTurn !== 48 ||
    w.cfg.patchCycle?.duration !== 2000 ||
    w.cfg.patchCycle.first !== 1 || w.cfg.patchCycle.second !== 8 || w.cfg.pulseGround ||
    w.cfg.pulseMut !== (cfg.kind === 'supplied' ? 0 : .3)
  ) throw Error('wrong ecology');
  w.checkInvariants();
  return w;
}
export const connected = (n: number[]) => !!(n[1] && n[12] && n[31] && n[32]);
export function paired(events: Event[]) {
  const byID = new Map<number, Event[]>();
  for (const e of events) {
    const g = byID.get(e.id) ?? [];
    if (g.some((t) => t.route === e.route)) throw Error('duplicate opportunity');
    g.push(e);
    byID.set(e.id, g);
  }
  const both = Array.from(byID.values()).filter((g) => g.length === 2) as Pair[];
  const opportunities = both.filter(([a, b]) => b.start > a.step + horizon && a.tile !== b.tile)
    .sort((a, b) => a[1].step - b[1].step || a[0].id - b[0].id);
  return {
    swimmers: byID.size,
    both: both.length,
    opportunities,
    natural: opportunities.filter((g) => g.every((e) => beforeResensing(e.kept))),
  };
}

export function observe(end: number) {
  const events: Event[] = [], seen = new Set<number>();
  const current = new Map<number, { start: number; tile: number; side: number }>();
  const pending = new Map<Event, number>();
  function tick(w: SoftRoamWorld) {
    // A read at step j cannot influence the bite just taken on the move into j.
    let digest: number | undefined;
    for (const [e, c] of pending) {
      const j = w.step - e.step, t = e.kept;
      if (!t.dead) {
        const d = w.events.deaths.find((b) => b.cid === e.id);
        if (d) t.dead = j;
        else if (!w.alive[c] || w.cid[c] !== e.id) throw Error('missing death');
        const tile = d ? (d.y >>> 10) * w.size + (d.x >>> 10) : tileOf(w, c), amount = d ? d.ate : w.ateFromGround(c);
        t.all += amount;
        if (tile === e.tile && amount) {
          t.focal += amount;
          t.firstBite ||= j;
        }
        const k = w.events.birthParents.indexOf(e.id);
        if (k !== -1) {
          t.births++;
          if (!t.firstBirth) {
            t.firstBirth = j;
            e.child = w.cid[w.events.births[k]];
          }
        }
        if (!d && !t.seenAgain && samples(w, c).some((i) => w.food[i])) t.seenAgain = j;
      }
      if (j === horizon) {
        t.digest = digest ??= w.digest();
        pending.delete(e);
      }
    }
    if (w.step + horizon > end) return;
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      const id = w.cid[c], p = PULSE_W * c, n = w.pulseW;
      if (!n[p + 1] || !n[p + 12] || !n[p + 31] || !n[p + 32] || (seen.has(2 * id) && seen.has(2 * id + 1))) continue;
      const [l, r] = samples(w, c),
        left = !!w.food[l],
        right = !!w.food[r],
        a = w.sigA[c],
        b = w.sigB[c],
        last = current.get(id);
      if (!left && !right && last && !!a !== !!b && w.food[last.tile] && tileOf(w, c) !== last.tile) {
        const route = a ? 0 : 1, key = 2 * id + route;
        if (!seen.has(key)) {
          seen.add(key);
          const event: Event = {
            ...last,
            id,
            origin: 0,
            step: w.step,
            route,
            signal: a || b,
            child: 0,
            kept: { focal: 0, all: 0, births: 0, firstBite: 0, firstBirth: 0, seenAgain: 0, dead: 0, digest: 0 },
          };
          events.push(event);
          pending.set(event, c);
        }
      }
      const tile = left ? l : r, side = left ? -1 : 1;
      if (left !== right && tileOf(w, c) !== tile) {
        if (last && last.tile === tile && last.side === side) continue;
        if (!a && !b) {
          current.set(id, { start: w.step, tile, side });
          continue;
        }
      }
      current.delete(id);
    }
  }
  return {
    tick,
    finish: () => {
      if (pending.size) throw Error('unfinished observation');
      return events;
    },
  };
}

export function scan(config: Config, source: Source) {
  const w = initial(config, source), steps = durations[config.kind], watch = observe(steps);
  const birth: Birth = { step: 0, index: -1, value: 0, parent: 0 };
  const births: Birth[] = Array.from({ length: 31 }, () => birth);
  const nets = Array.from({ length: 31 }, () => source[config.kind]);
  const deaths: [number, number, number][] = [], samples = [];
  const start = w.digest();
  let carriers = 0;
  for (;;) {
    if (w.step % 128 === 0 || w.step % 1000 === 0) w.checkInvariants();
    if (w.step % 1000 === 0) {
      const live = Array.from(w.alive.keys()).filter((c) => w.alive[c]).map((c) => w.cid[c]).sort((a, b) => a - b);
      if (live.length !== w.bodyCount) throw Error('not lone swimmers');
      samples.push({ step: w.step, live });
    }
    watch.tick(w);
    if (w.step === steps) break;
    w.stepOnce();
    for (const d of w.events.deaths) deaths.push([d.cid, w.step, d.store]);
    w.events.births.forEach((c, k) => {
      const id = w.cid[c],
        parent = w.events.birthParents[k],
        n = weights(w, c),
        prev = nets[parent],
        index = n.findIndex((v, i) => prev[i] !== v);
      if (
        id !== births.length || w.mother[c] >= 0 || n.some((v, i) => i !== index && v !== prev[i]) ||
        config.kind === 'supplied' && index !== -1
      ) throw Error('bad descent');
      births.push({ step: w.step, index, value: n[index] ?? 0, parent });
      nets.push(index === -1 ? prev : n);
      if (connected(n)) carriers++;
    });
  }
  const run = {
    ...config,
    steps,
    start,
    trace: true as const,
    turn: 48,
    mutation: w.cfg.pulseMut!,
    pattern: 'short' as const,
    lapse: 1,
    births,
    deaths,
    samples,
    digest: w.digest(),
    residual: w.census().residual,
    events: watch.finish(),
    total: w.bodyCount,
    carriers,
  };
  if (run.residual || run.births.length - 1 - deaths.length !== w.bodyCount) throw Error('tank mismatch');
  if (config.kind === 'evolved') pedigree(run);
  return run;
}
export type Tank = ReturnType<typeof scan>;
export function ancestry(t: Tank, source: Source) {
  return t.kind === 'evolved' ? pedigree(t) : t.births.map(() => source.supplied);
}
export function replay(t: Tank, source: Source, act: (w: SoftRoamWorld) => void) {
  const w = initial(t, source), nets = ancestry(t, source), watch = observe(t.steps);
  if (w.digest() !== t.start || t.steps !== durations[t.kind]) throw Error('wrong initial state');
  let bi = 31, di = 0;
  for (;;) {
    watch.tick(w);
    act(w);
    if (w.step === t.steps) break;
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    for (const d of w.events.deaths) if (!eq(t.deaths[di++], [d.cid, w.step, d.store])) throw Error('death mismatch');
    w.events.births.forEach((c, k) => {
      const id = w.cid[c];
      if (
        id !== bi++ || !eq(weights(w, c), nets[id]) || t.births[id].step !== w.step ||
        t.births[id].parent !== w.events.birthParents[k]
      ) throw Error('birth mismatch');
    });
  }
  w.checkInvariants();
  if (
    !eq(watch.finish(), t.events) || t.digest !== w.digest() || w.census().residual || bi !== nets.length ||
    di !== t.deaths.length
  ) throw Error('bad replay');
}
