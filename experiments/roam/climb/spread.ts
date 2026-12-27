/** The spreading test of the rung 4 climb, kept in its own file so a change to the rest of the score leaves its answers standing. */
import { roamHash, RoamWorld } from '../../../apps/lab/src/roam/kernel.ts';
import { ROAM_STARTS, ROAM_TYPES, roamConfig, type RoamOptions } from '../../../apps/lab/src/roam/view.ts';

export type Setting = Omit<RoamOptions, 'seed'>;

export const SETTLE = 10_000;

/** The invader is handed out until its grown bodies hold this share of the cells. */
const RARE = 0.05;

/**
 * Spreading from rare. The resident's world runs to `SETTLE` with copy errors off; then every second new body is handed
 * the invader's plan as it is let go, until bodies that grew from it hold a twentieth of the cells (most new bodies die,
 * so a handful would test luck), for 8,000 steps at most. Returns the invader's share of cells then and 30,000 steps
 * later. With the resident's own plan as the invader this is the sham every invader is judged against. Every body has
 * the founder type's movement genes, so only the plans differ.
 */
export function invade(s: Setting, resident: number[], invader: number[], seed: number, salt = 0): { share: number; start: number; given: number; cells: number } {
  const type = ROAM_STARTS[s.start ?? 'chasers'][0];
  const w = new RoamWorld({ ...roamConfig({ ...s, seed }), mut: 0, planMut: 0 });
  const home = w.addPlan(resident);
  const guest = w.addPlan(invader);
  const founders = Math.round((48 * w.n) / (128 * 128));
  for (let tries = 0, placed = 0; placed < founders && tries < 20 * w.n; tries++) if (w.found(roamHash(seed, 0, tries, 41) % w.n, ROAM_TYPES[type].genes, 1, undefined, home)) placed++;
  w.advance(SETTLE);
  const shareOf = (grown: boolean) => {
    let mine = 0;
    let cells = 0;
    for (let i = 0; i < w.n; i++) if (w.alive[i]) { cells++; if (w.pid[i] === guest && (!grown || w.grew[i])) mine++; }
    return { share: cells ? mine / cells : 0, cells };
  };
  let given = 0;
  let start = 0;
  for (let t = 0; t < 8000 && start < RARE; t++) {
    w.stepOnce();
    // A body let go in the step just taken is one cell that has never divided.
    for (let i = 0; i < w.n; i++) {
      if (!w.alive[i] || w.grew[i] !== 0 || w.pid[i] !== home || w.since[i] !== w.step - 1) continue;
      if (roamHash(seed ^ 0x5bd1e995, salt, w.cid[i], 77) % 2 === 0) { w.pid[i] = guest; given++; }
    }
    if (t % 50 === 49) start = shareOf(true).share;
  }
  w.advance(30_000);
  if (w.census().residual !== 0) throw new Error('matter not conserved');
  return { ...shareOf(false), start, given };
}
