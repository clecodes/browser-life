/**
 * Grow an `inner` dish and keep it (apps/lab/src/softroam/keep.ts), gzipped: the page's grown dish, and the evolved dishes probes start from.
 *
 *   deno run -A --no-lock experiments/softroam/grow.ts --seed 1 [--steps 120000] [--ov '{...}'] [--from kept.bin] --out runs/softroam/kept/seed1.bin
 *
 * With --from the run goes on from a kept dish, --ov and --seed replacing its settings. Seeds above 12 are not run: they are kept for a confirmation.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { innerCensus } from '../../apps/lab/src/softroam/inner.ts';
import { SwallowLog } from '../../apps/lab/src/softroam/inner-view.ts';
import { keepWorld, wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';

const a: Record<string, string> = {};
for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
const ov = JSON.parse(a.ov ?? '{}');
const seed = a.seed === undefined ? undefined : Number(a.seed);
if (seed !== undefined && !(seed >= 1 && seed <= 12)) throw new Error('only seeds 1 to 12');
if ('seed' in ov) throw new Error('set the seed with --seed');
const { world, log } = a.from
  ? wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), { ...ov, ...(seed === undefined ? {} : { seed }) })
  : { world: foundSoftRoam({ seed: seed ?? 1, start: 'inner', overrides: ov }), log: new SwallowLog() };
if (!(world.cfg.seed >= 1 && world.cfg.seed <= 12)) throw new Error('only seeds 1 to 12');
for (let i = 0; i < Number(a.steps ?? 120_000); i++) { world.stepOnce(); log.observe(world); }
const kept = gzipSync(keepWorld(world, log), { level: 9 });
if (a.out) { mkdirSync(dirname(a.out), { recursive: true }); writeFileSync(a.out, kept); }
const c = innerCensus(world);
console.log(`seed ${world.cfg.seed} step ${world.step} digest ${world.digest()} residual ${world.census().residual} | outer ${c.outer} hosts ${c.hosts} guests ${c.guests} two kinds ${c.twoKinds} | ${(kept.length / 1024).toFixed(0)} KB ${a.out ?? ''}`);
