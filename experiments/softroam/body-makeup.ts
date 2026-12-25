/**
 * What the bodies of a kept dish are made of, and whether that is inherited: climb 3's probe (docs/eukaryote-2026-12-25/CLIMB-3.md), scores nothing.
 *   deno run -A --no-lock experiments/softroam/body-makeup.ts --from kept.bin [--steps 0] [--every 5000] [--keep out.bin] [--ov '{"jobMut":0,"planMut":0,"traitMut":0}']
 * mixed: outer cells in bodies of 4 or more in which each of two main jobs is held by a quarter of the cells or more, their splits 6 points apart. by role: of the joined cells in
 * those bodies, those whose main job is the one most common in their role in that body. pairs: a mother and her kept daughter with different main jobs, of all such links.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { innerCensus, makeup } from '../../apps/lab/src/softroam/inner.ts';
import { keepWorld, wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { read } from './eukaryote-bodies-score.ts';

if (import.meta.main) {
  const a: Record<string, string> = {};
  for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
  const { world: w, log } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), JSON.parse(a.ov ?? '{}'));
  if (!(w.cfg.seed >= 1 && w.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
  const out = [`${a.from.split('/').at(-1)} ${a.ov ?? ''}`];
  const say = (): void => {
    const r = makeup(w), i = innerCensus(w), p = (x: number, y: number): string => `${((100 * x) / Math.max(1, y)).toFixed(0)}%`;
    out.push(`  ${w.step} outer ${r.outer} feed/light/recover/swim/even ${r.jobs.join('/')} | in bodies ${p(r.inBody, r.outer)}, of 4+ ${p(r.big, r.outer)} largest ${r.largest} | mixed ${p(r.mixed, r.outer)} in ${r.mixedBodies} bodies, by role ${p(r.byRole, r.mixed)} | unlike links ${p(r.unlike, r.links)} | hosts ${i.hosts} inherited ${i.inherited} two ${i.twoKinds} | scorer's joined ${p(read(w).joined, r.outer)} bodies ${p(read(w).bodies, r.outer)} kinds ${p(read(w).kinds, r.outer)} | residual ${w.census().residual}`);
  };
  say();
  const end = w.step + Number(a.steps ?? 0);
  while (w.step < end) { w.stepOnce(); if (a.keep) log.observe(w); if (w.step % Number(a.every ?? 5000) === 0) say(); }
  if (a.keep) writeFileSync(a.keep, gzipSync(keepWorld(w, log), { level: 9 }));
  console.log(out.join('\n'));
}
