/** Did the older right input ever actually break in the family? Find every such loss, with no survival filter. */
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { PULSE_W } from '../../apps/lab/src/softroam/kernel.ts';
import { family, relatives } from './steering-patches-contest.ts';
import { contest } from './steering-contest.ts';
import { bend, carried } from './steering-memory.ts';
import type { Tank } from './steering-patches.ts';

export function losses(run: Tank) {
  const { at } = relatives(run);
  const kin = new Set([9937]);
  const broken: number[] = [];
  run.births.forEach(({ parent, index, value }, i) => {
    if (kin.has(parent)) {
      kin.add(i);
      if (index === 4 && value === 0) broken.push(i);
    }
  });
  return broken.map((id) => {
    const sub = new Set([id]);
    run.births.forEach(({ parent }, i) => {
      if (sub.has(parent)) sub.add(i);
    });
    const turns = Array.from(sub, (i) => {
      const n = at(i);
      return {
        id: i,
        parent: run.births[i].parent,
        born: run.births[i].step,
        died: run.deaths.find((d) => d[0] === i)?.[1],
        old: n[4],
        added: n[14],
        passes: carried(n),
        turn: bend(n, 1, false),
        removed: bend(n.with(14, 0), 1, false),
      };
    });
    return { id, turns };
  });
}

export function lossPairs(run: Tank) {
  const { at, full } = relatives(run);
  const n = at(11653);
  if (n[4] !== 0 || n[14] !== 16 || [4, 14].some((i) => n[i] !== at(16105)[i])) {
    throw Error('expected natural loss');
  }
  return {
    loss: [n, n.with(14, 0)],
    lossThrust: [full(n), full(n.with(14, 0))],
    leftThrust: [full(at(5596)), full(at(5470))],
  };
}
export function replayLoss(run: Tank, id: number) {
  const { at } = relatives(run);
  const w = steeringWorld(2, 48, .3, true, false, 2000, 'short');
  const start = run.births[id].step;
  while (w.step < start) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
  }
  const c = w.events.births.find((c) => w.cid[c] === id)!;
  if (c === undefined || w.pulseW.slice(c * PULSE_W, (c + 1) * PULSE_W).join() !== at(id).join()) {
    throw Error('wrong newborn');
  }
  w.setPulse(c, at(id).with(14, 0));
  const alive = new Set([id]);
  let births = 0;
  while (alive.size && w.step < run.steps) {
    w.stepOnce();
    if (w.step % 128 === 0) w.checkInvariants();
    w.events.births.forEach((slot, i) => {
      if (alive.has(w.events.birthParents[i])) {
        alive.add(w.cid[slot]);
        births++;
      }
    });
    for (const d of w.events.deaths) alive.delete(d.cid);
  }
  w.checkInvariants();
  return { id, start, end: w.step, births, live: alive.size, residual: w.census().residual, digest: w.digest() };
}
if (import.meta.main) {
  const [dir, job] = argv.slice(2);
  const run = JSON.parse(readFileSync(dir + '/' + family + '.json', 'utf8'));
  if (job === '11653' || job === '16105') {
    const r = replayLoss(run, +job);
    writeFileSync(dir + '/remove-' + job + '.json', JSON.stringify(r), { flag: 'wx' });
    console.log(r);
  } else {
    const i = +job;
    if (!Number.isInteger(i) || i < 0 || i >= 20) throw Error('expected placement or birth');
    const data = Object.entries(lossPairs(run)).map(([label, [a, b]]) => {
      const race = (n: number[]) =>
        contest(1 + Math.floor(i / 10), n, b, i % 10, 4000, 48, false, false, 2000, 'short');
      const test = race(a), neutral = race(b);
      if (test.residual || neutral.residual) throw Error('matter');
      return { label, pattern: 'short', test, neutral };
    });
    writeFileSync(dir + '/loss-' + job + '.json', JSON.stringify(data), { flag: 'wx' });
    console.log('loss', i);
  }
}
