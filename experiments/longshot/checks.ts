/**
 * Longshot has no mutant or plant assay, because it adds no rule. These checks stand in their place, and they run
 * before any long run:
 *
 *  1. The host on this machine is the host that was pinned: seed 5 at 3,000 steps gives the pinned numbers on both arms.
 *  2. The host is the world its own notes describe: seed 21 at step 30,000, built the way the split test builds it,
 *     holds the 70 grown bodies (23 with a motor, 47 without) that docs/parts-2026-12-16/NOTE-3.md records.
 *  3. On seeds 5 and 6, both arms, at the length given: the followed links form one unbroken chain, the replay has the
 *     first pass's fingerprint at every checkpoint, and the host's matter is exact at every step of both passes.
 *  4. The checks have teeth: a replay of the wrong seed is refused.
 *
 *   deno run -A --no-lock experiments/longshot/checks.ts [steps, default 30000]
 *
 * Exits with code 1 if anything fails.
 */
import { buildSplit } from '../../apps/lab/src/parts/measure.ts';
import { FirstPass, Replay, defaultLongshotConfig, fingerprint, makeHost, pickSurvivor, takeShot, walkBack } from '../../apps/lab/src/longshot/kernel.ts';
import { PIN, PIN_SEED, PIN_STEPS } from '../../apps/lab/src/longshot/pins.ts';

const steps = Number(Deno.args[0] ?? 30000);
let failed = 0;
const say = (ok: boolean, text: string) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };

for (const control of [false, true]) {
  const w = makeHost({ ...defaultLongshotConfig(PIN_SEED), control });
  for (let s = 0; s < PIN_STEPS; s++) w.stepOnce();
  const pin = control ? PIN.control : PIN.main;
  say(w.digest() === pin.hostDigest && fingerprint(w) === pin.fingerprint,
    `host pin, seed ${PIN_SEED} at ${PIN_STEPS} steps, ${control ? 'control' : 'main'}: digest ${w.digest()} fingerprint ${fingerprint(w)} (pinned ${pin.hostDigest} ${pin.fingerprint})`);
}

{
  const w = makeHost({ ...defaultLongshotConfig(21) });
  for (let s = 0; s < 30000; s++) w.stepOnce();
  const sp = buildSplit(w);
  say(sp.grown === 70 && sp.motor.n === 23 && sp.sessile.n === 47 && w.census().residual === 0,
    `host fidelity, seed 21 at step 30,000: ${sp.grown} grown, ${sp.motor.n} with a motor, ${sp.sessile.n} without (the host's note records 70, 23, 47)`);
}

for (const seed of [5, 6]) for (const control of [false, true]) {
  const name = `seed ${seed} ${control ? 'control' : 'main'}, ${steps} steps`;
  try {
    const shot = takeShot({ ...defaultLongshotConfig(seed), steps, control }, { keepFrames: false });
    if (!shot) { say(false, `${name}: the world is empty at the end`); continue; }
    say(shot.compared === shot.prints.size, `${name}: unbroken chain of ${shot.chain.length} links; replay equal at ${shot.compared} of ${shot.prints.size} checkpoints, final ${shot.finalPrint}; matter exact at every step of both passes; ${shot.census.bodies} bodies alive`);
  } catch (error) {
    say(false, `${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

{
  const cfg = { ...defaultLongshotConfig(5), steps: 2000 };
  const one = new FirstPass(cfg);
  one.run();
  const chain = walkBack(one.ledger, pickSurvivor(one.world)!.id, one.world.step);
  let refused = '';
  try { new Replay({ ...cfg, seed: 6 }, chain, one.prints); } catch (error) { refused = error instanceof Error ? error.message : String(error); }
  say(refused.includes('the replay differs from the first pass at step 0'), `a replay of another seed is refused for the right reason: "${refused}"`);
}

console.log(failed === 0 ? 'checks: all passed' : `checks: ${failed} FAILED`);
if (failed) Deno.exit(1);
