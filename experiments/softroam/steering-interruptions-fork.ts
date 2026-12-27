/** Branch the exact evolving tank at the selected birth, leaving all random keys intact. */
import { writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { PULSE_W, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringWorld } from '../../apps/lab/src/softroam/steering.ts';
import { pedigree } from './steering-retention-score.ts';
import { carried } from './steering-memory.ts';
import { mute, type Trial } from './steering-interruptions.ts';
import { examples } from './steering-interruptions-contest.ts';

export function branch(run: Trial, id: number) {
  const birth = run.births[id], start = birth.step;
  const nets = pedigree(run);
  const source = steeringWorld(run.seed, 48, run.mutation, true, false, 2000, 'short', run.lapse);
  const weights = (w: SoftRoamWorld, c: number) => Array.from(w.pulseW.subarray(c * PULSE_W, (c + 1) * PULSE_W));
  const live = (w: SoftRoamWorld) => Array.from(w.alive.keys()).filter((i) => w.alive[i]);
  const works = (n: number[]) => carried(n) && carried(mute(n, 0)) && carried(mute(n, 1));
  let next = 31;
  function check(w: SoftRoamWorld) {
    w.events.births.forEach((c, k) => {
      const i = w.cid[c];
      if (
        i !== next++ || run.births[i].step !== w.step || w.events.birthParents[k] !== run.births[i].parent ||
        weights(w, c).join() !== nets[i].join()
      ) throw Error('ancestry changed');
    });
  }
  while (source.step < start) {
    source.stepOnce();
    check(source);
    if (!(source.step % 128)) source.checkInvariants();
  }
  const slot = source.events.births.find((c) => source.cid[c] === id)!;
  if (slot === undefined || !works(nets[id]) || works(nets[birth.parent])) throw Error('wrong birth');
  const paths = [true, false].map((restore) => {
    const w = new SoftRoamWorld(source.cfg);
    const snapshot = structuredClone(source);
    for (const key of Object.keys(snapshot)) if (key !== 'cfg') Reflect.set(w, key, Reflect.get(snapshot, key));
    w.setPulse(slot, nets[birth.parent]);
    if (restore) w.setPulse(slot, nets[id]);
    if ((source.digest() === w.digest()) !== restore) throw Error('bad fork');
    const kin = new Set([id]), kept = new Set(restore ? [id] : []);
    let lastDeath = 0;
    const counts = [];
    while (w.step < run.steps) {
      w.stepOnce();
      if (restore) check(w);
      if (!(w.step % 128)) w.checkInvariants();
      for (const d of w.events.deaths) if (kin.has(d.cid)) lastDeath = w.step;
      w.events.births.forEach((c, k) => {
        const p = w.events.birthParents[k];
        if (!kin.has(p)) return;
        kin.add(w.cid[c]);
        if (kept.has(p) && works(weights(w, c))) kept.add(w.cid[c]);
      });
      if (!(w.step % 1000)) {
        const cells = live(w);
        counts.push({
          step: w.step,
          alive: cells.length,
          family: cells.filter((c) => kin.has(w.cid[c])).length,
          unbroken: cells.filter((c) => kept.has(w.cid[c])).length,
        });
      }
    }
    w.checkInvariants();
    if (w.census().residual !== 0 || restore && (w.digest() !== run.digest || next !== run.births.length)) {
      throw Error('failed restoration');
    }
    return { restore, counts, births: kin.size - 1, lastDeath, digest: w.digest(), residual: w.census().residual };
  });
  return { id, start, paths };
}
if (import.meta.main) {
  const dir = argv[2], id = Number(argv[3]);
  if (![15082, 16377].includes(id)) throw Error('provide a selected birth');
  const { normal, always } = examples(dir);
  const r = branch(id === 15082 ? always : normal, id);
  writeFileSync(dir + '/fork-' + id + '.json', JSON.stringify(r), { flag: 'wx' });
  console.log(id, r.paths.map((p) => [p.births, p.counts.at(-1)]));
}
