/**
 * Does it pay a body to hold recoverers inside its cells? A contest placed by hand in a grown dish, scores nothing (climb 4, docs/eukaryote-2026-12-25/PROMPT-4.md).
 * Half of the bodies (a draw on each) get guests that only recover put inside every outer cell, paid by the reservoir; the other half get nothing. Every cell's digest
 * number is 0, so no guest is eaten in either half, and copy errors are off, so what is given is what is inherited. --give 0 marks the same bodies and places nothing.
 *   deno run -A --no-lock experiments/softroam/inside-versus.ts --from kept.bin [--guests 1] [--steps 20000] [--give 1|0] [--ov '{...}']
 * Prints the marked share of outer cells and of matter in cells (by each cell's own mark), then the guests in marked and in unmarked hosts (by the host's mark):
 * all, of them born inside after the start, and of them the hand-placed ones still there.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { ROAM_GENES, roamHash } from '../../apps/lab/src/softroam/kernel.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), { jobMut: 0, planMut: 0, traitMut: 0, mut: 0, ...JSON.parse(a.ov ?? '{}') });
if (!(w.cfg.seed >= 1 && w.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
const guests = Number(a.guests ?? 1);
const give = a.give ?? '1';
if (!['0', '1', 'light'].includes(give)) throw new Error('--give is 0, 1 or light');
const roots = new Map<number, number>();
for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0) roots.set(w.body[c], Math.min(roots.get(w.body[c]) ?? Infinity, w.cid[c]));
const outers: number[] = [];
for (let c = 0; c < w.cap; c++) {
  if (!w.alive[c]) continue;
  const outer = w.hostOf[c] >= 0 ? w.hostOf[c] : c;
  if (outer === c) outers.push(c);
  w.fam[c] = roamHash(77, 0, roots.get(w.body[outer])!, 1) & 1 ? 1 : 2;
  const own = w.job.slice(c * 4, c * 4 + 4);
  const traits = w.trait.slice(c * 4, c * 4 + 4);
  traits[1] = 0;
  // The split it does not work by, so that both stay as they are.
  const o = c * 8 + (w.role[c] ? 0 : 4);
  w.setCell(c, own, traits, w.rolesOn ? w.twoSplits.slice(o, o + 4) : own);
}
const before = w.nextCid;
let failed = 0;
if (give !== '0') for (const c of outers) {
  if (w.fam[c] !== 1) continue;
  const genes = [...w.genes.subarray(c * ROAM_GENES, (c + 1) * ROAM_GENES)];
  for (let i = 0; i < guests; i++) {
    // The host pays: a third of what it holds goes to the reservoir, and the guest is founded with exactly that.
    const pay = Math.floor(w.store[c] / 3);
    if (pay < w.cfg.minStore) { failed++; continue; }
    w.store[c] -= pay; w.reservoir += pay;
    if (w.foundInside(c, genes, 1, pay, w.pid[c], give === 'light' ? [0, 16, 0, 0] : [0, 0, 16, 0], [0, 0, 8, 0]) < 0) { w.store[c] += pay; w.reservoir -= pay; failed++; }
  }
}
const after = w.nextCid;
w.checkInvariants();
const name = `${a.from.split('/').at(-1)} give ${give} guests ${guests} ${a.ov ?? ''}`;
console.log(`${name} | seed ${w.cfg.seed} from step ${w.step}, room ${w.cfg.room}, marked outer cells ${outers.filter((c) => w.fam[c] === 1).length} of ${outers.length}, placed ${after - before}, failed ${failed}, reservoir left ${w.reservoir}`);
const start = w.step;
const read = (): void => {
  const n = [0, 0], store = [0, 0], inside = [0, 0], born = [0, 0], placed = [0, 0];
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    store[w.fam[c] - 1] += w.store[c];
    if (w.hostOf[c] < 0) { n[w.fam[c] - 1]++; continue; }
    const h = w.fam[w.hostOf[c]] - 1;
    inside[h]++;
    if (w.cid[c] >= after && w.inBorn[c]) born[h]++;
    if (w.cid[c] >= before && w.cid[c] < after) placed[h]++;
  }
  const p = (x: number[]): string => `${((100 * x[0]) / Math.max(1, x[0] + x[1])).toFixed(1).padStart(5)}%`;
  const g = (h: number): string => `${inside[h]} (born inside since ${born[h]}, placed ${placed[h]})`;
  console.log(`${String(w.step - start).padStart(6)} outer ${p(n)} of ${n[0] + n[1]}, matter ${p(store)} of ${store[0] + store[1]} | guests in marked ${g(0)}, in unmarked ${g(1)}`);
};
read();
while (w.step < start + Number(a.steps ?? 20000)) { w.stepOnce(); if ((w.step - start) % 5000 === 0) read(); }
console.log(`${name} | residual ${w.census().residual}`);
