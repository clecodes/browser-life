/**
 * Does living joined pay? In a kept dish, a random half of all cells is given a body plan by hand, the other half keeps the one-cell plan; plans do not
 * mutate; then we count whose descendants there are. Placed by hand, so nothing here evolved: a slope test for climb 2.
 *   deno run -A --no-lock experiments/softroam/eukaryote-versus.ts --from kept.bin [--plans none,pair,four,plate] [--steps 12000] [--ov '{...}'] [--draw 1]
 * `none` is the control: the marked half has the one-cell plan too, so its share shows how far chance carries it.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { roamHash } from '../../apps/lab/src/softroam/kernel.ts';
import { softPlan } from '../../apps/lab/src/softroam/view.ts';
import { ROAM_PLANS } from '../../apps/lab/src/roam/view.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
// Acts: 0 to 3 keep a daughter ahead, right, back, left; 4 to 7 let her go that way; 8 rest.
const PLANS: Record<string, number[]> = {
  none: ROAM_PLANS.speck,
  pair: softPlan({ 0: [0, 1, 1], 1: [5, 0, 2], 2: [7, 0, 1] }),
  four: softPlan({ 0: [0, 1, 3], 1: [0, 2, 3], 2: [0, 3, 3], 3: [5, 0, 4], 4: [7, 0, 3] }),
  plate: ROAM_PLANS.plate, line: ROAM_PLANS.line, block: ROAM_PLANS.block,
};
const bytes = new Uint8Array(gunzipSync(readFileSync(a.from)));
for (const name of (a.plans ?? 'none,pair,four,plate').split(',')) {
  const { world: w } = wakeWorld(bytes, { ...JSON.parse(a.ov ?? '{}'), planMut: 0, ...(a.draw ? { seed: Number(a.draw) } : {}) });
  if (w.cfg.seed > 12) throw new Error('only seeds 1 to 12');
  const speck = w.addPlan(ROAM_PLANS.speck), mark = w.addPlan([...PLANS[name]]);
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) { w.pid[c] = roamHash(w.cfg.seed, w.step, w.cid[c], 911) & 1 ? mark : speck; w.mode[c] = 0; }
  const row: string[] = [];
  const steps = Number(a.steps ?? 12000);
  for (let i = 1; i <= steps; i++) {
    w.stepOnce();
    if (i % (steps / 4) !== 0) continue;
    let out = 0, outM = 0, host = 0, hostM = 0, all = 0, allM = 0, joined = 0, big = 0, gj = 0;
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      const m = w.pid[c] === mark ? 1 : 0;
      all += w.store[c]; allM += m * w.store[c];
      if (w.hostOf[c] >= 0) continue;
      out++; outM += m;
      const n = w.bodySize[w.body[c]];
      if (n > 1) { joined++; gj += w.guestN[c] > 0 ? 1 : 0; }
      big = Math.max(big, n);
      if (w.guestN[c] > 0) { host++; hostM += m; }
    }
    row.push(`${(100 * outM / out).toFixed(0)}/${(100 * hostM / host).toFixed(0)}/${(100 * allM / all).toFixed(0)} (joined ${joined}, ${gj} hold; hosts ${host}; largest ${big})`);
  }
  if (w.census().residual !== 0) throw new Error('residual');
  console.log(`${a.from.split('/').at(-1)} ${name.padEnd(5)} ${a.ov ?? ''} marked % of outer/hosts/matter: ${row.join('  ')}`);
}
