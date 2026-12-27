/**
 * Checks that the one edit to the Parts kernel left every history as it was, more closely than `digest()` can
 * (that hashes a program's length, not its letters).
 *
 *   git show 66a0de95:apps/lab/src/parts/kernel.ts > runs/ideas-2026-12-24/tape/kernel-before.ts
 *   deno run -A --no-lock experiments/tape/host-unchanged.ts [steps, default 6000]
 *
 * Runs the kernel as committed and the kernel as edited side by side, on the page's default world, the split-test
 * world and the scramble control, and compares everything a world shows from outside (every tile array, every field
 * of every body, program bytes included) every 500 steps. Prints the edited kernel's state hash at the end, which
 * apps/lab/test/tape.test.ts pins.
 */
import * as before from '../../runs/ideas-2026-12-24/tape/kernel-before.ts';
import * as after from '../../apps/lab/src/parts/kernel.ts';
import { stateHash, textHash } from '../../apps/lab/src/tape/tape.ts';

const steps = Number(Deno.args[0] ?? 6000);
type World = before.PartsWorld | after.PartsWorld;
const seen = (w: World): string => textHash(JSON.stringify({
  step: w.step, reservoir: w.reservoir, births: w.births, deaths: w.deaths, census: w.census(), digest: w.digest(),
  ground: Array.from(w.ground), drift: Array.from(w.drift), scent: Array.from(w.scent), slowed: Array.from(w.slowed),
  owner: Array.from(w.owner), kind: Array.from(w.kind), bodies: w.bodies.map((b) => ({ ...b, program: Array.from(b.program) })),
}));
const cases: [string, number, string, Record<string, number | boolean>][] = [
  ['the page default', 1, 'M', {}],
  ['the split-test world', 21, '<PPPP', { driftShare: 240, noSweep: true, still: 12 }],
  ['the scramble control', 4, 'M', { scramble: true }],
];
for (const [name, seed, founder, over] of cases) {
  const worlds = [before, after].map((k) => {
    const cfg = { ...k.defaultPartsConfig(seed), ...over };
    const w = new k.PartsWorld(cfg);
    for (let i = 0; i < 60; i++) w.found(k.hash4(seed, i, 1, 90) % cfg.size, k.hash4(seed, i, 2, 90) % cfg.size, k.programFrom(founder));
    return w;
  }) as [before.PartsWorld, after.PartsWorld];
  for (let s = 1; s <= steps; s++) {
    worlds[0].stepOnce(); worlds[1].stepOnce();
    if (s % 500 === 0 && seen(worlds[0]) !== seen(worlds[1])) throw new Error(`${name}: the edited kernel differs from the committed one at step ${s}`);
  }
  console.log(`${name}, seed ${seed}: the same at every check to step ${steps}; ${worlds[1].births} births; digest ${worlds[1].digest()}; state hash ${stateHash(worlds[1])}`);
}
