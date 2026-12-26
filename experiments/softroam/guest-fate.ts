/**
 * What becomes of an inner cell placed by hand? Scores nothing (climb 4, docs/eukaryote-2026-12-25/PRINCIPLES.md).
 * Every outer cell pays a third of its store for one guest of the given split; digest is 0 everywhere and copy errors are off. Prints, every --every steps,
 * the placed guests still inside, their mean store and their hosts', and since the start: guests that died inside, guests let out, outer cells that died.
 *   deno run -A --no-lock experiments/softroam/guest-fate.ts --from kept.bin [--split 0,0,16,0] [--traits 0,0,8,0] [--steps 2000] [--every 200] [--ov '{...}']
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { ROAM_GENES } from '../../apps/lab/src/softroam/kernel.ts';
const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), { jobMut: 0, planMut: 0, traitMut: 0, mut: 0, ...JSON.parse(a.ov ?? '{}') });
if (!(w.cfg.seed >= 1 && w.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
const split = (a.split ?? '0,0,16,0').split(',').map(Number);
const traits = (a.traits ?? '0,0,8,0').split(',').map(Number);
const outers: number[] = [];
for (let c = 0; c < w.cap; c++) {
  if (!w.alive[c]) continue;
  if (w.hostOf[c] < 0) outers.push(c);
  const t = w.trait.slice(c * 4, c * 4 + 4);
  t[1] = 0;
  const o = c * 8 + (w.role[c] ? 0 : 4);
  w.setCell(c, w.job.slice(c * 4, c * 4 + 4), t, w.rolesOn ? w.twoSplits.slice(o, o + 4) : w.job.slice(c * 4, c * 4 + 4));
}
const before = w.nextCid;
for (const c of outers) {
  const pay = Math.floor(w.store[c] / 3);
  if (pay < w.cfg.minStore) continue;
  w.store[c] -= pay; w.reservoir += pay;
  if (w.foundInside(c, [...w.genes.subarray(c * ROAM_GENES, (c + 1) * ROAM_GENES)], 1, pay, w.pid[c], split, traits) < 0) { w.store[c] += pay; w.reservoir -= pay; }
}
const after = w.nextCid;
w.checkInvariants();
const start = w.step;
const c0 = w.census() as unknown as Record<string, number>;
console.log(`${a.from.split('/').at(-1)} seed ${w.cfg.seed} split ${split} traits ${traits} ${a.ov ?? ''} | placed ${after - before} in ${outers.length} outer cells`);
const every = Number(a.every ?? 200);
const read = (): void => {
  let n = 0, out = 0, gs = 0, hs = 0, all = 0;
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    if (w.hostOf[c] >= 0) all++;
    if (w.cid[c] < before || w.cid[c] >= after) continue;
    if (w.hostOf[c] < 0) { out++; continue; }
    n++; gs += w.store[c]; hs += w.store[w.hostOf[c]];
  }
  const c = w.census() as unknown as Record<string, number>;
  console.log(`${String(w.step - start).padStart(6)} placed inside ${n} (alive outside ${out}), store ${(gs / Math.max(1, n)).toFixed(0)} host ${(hs / Math.max(1, n)).toFixed(0)} | all guests ${all} | died inside ${w.innerDeaths}, let out ${w.freed}, swallowed ${w.swallowed}, cells ${c.cells ?? '-'}`);
};
read();
while (w.step < start + Number(a.steps ?? 2000)) { w.stepOnce(); if ((w.step - start) % every === 0) read(); }
console.log(`residual ${w.census().residual}`);
void c0;
