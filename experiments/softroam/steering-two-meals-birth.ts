/** The selected history is one draw with mutation enabled. Each intervention acts once at the real birth. */
import { PULSE_W } from '../../apps/lab/src/softroam/kernel.ts';
import { history, out, replay, save } from './steering-two-meals.ts';
import { copy, find } from './steering-two-meals-encounters.ts';

export function atBirth() {
  const h = history(), id = 12293, { n, r } = h, start = r.births[id].step;
  const kin = new Set([id]);
  for (let j = id + 1; j < n.length; j++) if (kin.has(r.births[j].parent)) kin.add(j);
  const count = r.samples.at(-1)!.live.filter((i) => kin.has(i)).length;
  const paths: unknown[] = [];
  replay(h, (source) => {
    if (source.step !== start) return;
    const slot = find(source, id);
    if (!source.events.births.includes(slot)) throw Error('wrong birth');
    for (const mode of ['output', 'brief', 'restore']) {
      const w = copy(source);
      const family = new Set([id]);
      w.setPulse(slot, mode === 'brief' ? n[id].with(12, 0) : n[11121]);
      if (mode === 'restore') w.setPulse(slot, n[id]);
      if ((w.digest() === source.digest()) !== (mode === 'restore')) throw Error('intervention error');
      let last = 0, next = id + 1;
      while (next < r.births.length && r.births[next].step === start) next++;
      const samples = [];
      while (w.step < r.steps) {
        w.stepOnce();
        if (w.step % 128 === 0) w.checkInvariants();
        w.events.births.forEach((c, k) => {
          const p = w.events.birthParents[k], j = w.cid[c];
          if (
            mode === 'restore' && (j !== next++ || r.births[j].parent !== p || r.births[j].step !== w.step ||
              n[j].some((weight, z) => w.pulseW[c * PULSE_W + z] !== weight))
          ) throw Error('changed birth');
          if (family.has(p)) family.add(j);
        });
        for (const d of w.events.deaths) if (family.has(d.cid)) last = w.step;
        if (w.step % 1000 === 0) {
          let live = 0;
          for (let c = 0; c < w.cap; c++) if (w.alive[c] && family.has(w.cid[c])) live++;
          samples.push({ step: w.step, live, total: w.bodyCount });
        }
      }
      const final = samples.at(-1)!, digest = w.digest(), residual = w.census().residual;
      w.checkInvariants();
      if (
        residual !== 0 ||
        mode === 'restore' &&
          (digest !== r.digest || next !== n.length || family.size !== kin.size || final.live !== count)
      ) throw Error('bad branch');
      const result = { mode, births: family.size - 1, final, lastDeath: last, digest, residual };
      paths.push({ ...result, samples });
      console.log(JSON.stringify(result));
    }
  });
  if (paths.length !== 3) throw Error('missing branch');
  save(out + '/birth', { id, start, paths });
}
if (import.meta.main) atBirth();
