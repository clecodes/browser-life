/**
 * A PLANTED contest, not a result: does the hull start's world favour a slender build or a squat one when both are put in by hand? Half the
 * founders get one plan and half another, eight cells each (nine for the plate), with no copy errors of any kind, in the hull start's world (NOTE-7). Prints each
 * plan's share of the cells, its grown bodies and their speed at looks, with the drag on and off.
 *
 *   deno run -A --no-lock experiments/softroam/hull-pair.ts --a file --b block [--seeds 1,2] [--steps 8000] [--size 96] [--ov '{json}'] [--turn -256]
 */
import { foundSoftRoam, ROAM_PLANS, softPlan } from '../../apps/lab/src/softroam/view.ts';
import { ROAM_GENES, SOFT_U, type SoftRoamConfig } from '../../apps/lab/src/softroam/kernel.ts';

const args: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) args[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
const KF = 0, KR = 1, KL = 3, GF = 4, R = 15;
const PLANS: Record<string, readonly number[]> = {
  /** Eight in a row, the way it swims. */
  file: ROAM_PLANS.line,
  /** Two wide, four long. */
  block: ROAM_PLANS.block,
  /** A row of six with a cell on each side of its front cell: the tow test shows drag turns it into the flow. */
  hammer: softPlan({ 0: [KF, 1, R], 1: [KF, 2, R], 2: [KF, 3, R], 3: [KF, 4, R], 4: [KF, 5, R], 5: [KR, R, 6], 6: [KL, R, 7], 7: [GF, 0, 7] }),
  /** Three wide, three long: nine cells, one more than the others. */
  plate: ROAM_PLANS.plate,
};
const steps = Number(args.steps ?? 8000), size = Number(args.size ?? 96);
const ov = JSON.parse(args.ov ?? '{}') as Partial<SoftRoamConfig>;
for (const k of ['hull', 'mut', 'planMut', 'sier', 'pulse'] as const) if (k in ov) throw new Error(`${k} cannot be set here: the contest sets the drag and lets nothing but the two plans differ`);
if (steps % 4 !== 0 || steps < 400) throw new Error('--steps must be a multiple of 4, at least 400');
const names = [args.a ?? 'file', args.b ?? 'block'];
for (const seed of (args.seeds ?? '1,2').split(',').map(Number)) for (const hull of [0.5, 0]) {
  const w = foundSoftRoam({ seed, size, start: 'hull', mut: 0, planMut: 0, hull, overrides: ov });
  const ids = names.map((n) => w.addPlan(PLANS[n]));
  let k = 0;
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) { w.pid[c] = ids[k++ % 2]; if (args.turn !== undefined) w.genes[c * ROAM_GENES + 2] = Number(args.turn); }
  if (k < 2) throw new Error('the world is too small for two founders: raise --size');
  const out: string[] = [];
  for (const at of [steps / 4, steps / 2, steps]) {
    w.advance(at - w.step - 50);
    const x0 = Int32Array.from(w.x), y0 = Int32Array.from(w.y), c0 = Uint32Array.from(w.cid);
    w.advance(50);
    const cells = [0, 0];
    const grown = [new Set<number>(), new Set<number>()];
    const big = [new Map<number, number[]>(), new Map<number, number[]>()];
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      const i = w.pid[c] === ids[0] ? 0 : 1;
      cells[i]++;
      if (w.bodySize[w.body[c]] < 6) continue;
      grown[i].add(w.body[c]);
      if (c0[c] !== w.cid[c]) continue;
      const l = big[i].get(w.body[c]) ?? [0, 0, 0];
      l[0] += w.dlt(x0[c], w.x[c]); l[1] += w.dlt(y0[c], w.y[c]); l[2]++;
      big[i].set(w.body[c], l);
    }
    const v = big.map((m) => { const s = [...m.values()].map((l) => Math.hypot(l[0], l[1]) / l[2] / SOFT_U / 50).sort((p, q) => p - q); return s.length ? s[s.length >> 1].toFixed(3) : '-'; });
    out.push(`${at}: ${names[0]} ${(100 * cells[0] / (cells[0] + cells[1])).toFixed(0)}% of ${cells[0] + cells[1]} cells, grown ${grown[0].size} v ${grown[1].size}, speed ${v[0]} v ${v[1]}`);
  }
  if (w.census().residual !== 0) throw new Error('residual');
  console.log(`seed ${seed} drag ${hull || 'off'} | ${out.join(' | ')}`);
}
