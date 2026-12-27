/**
 * CLI runs seen seeds only. One JSON per world. Each birth records just the change from its actual parent.
 * deno run -A --no-lock experiments/softroam/steering.ts runs/softroam/turn
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { PULSE_W, type PatchRefill } from '../../apps/lab/src/softroam/kernel.ts';
import { steeringFounder, steeringWorld, type FoodPattern } from '../../apps/lab/src/softroam/steering.ts';

export type Birth = { parent: number; step: number; index: number; value: number };
export type RecordRun = ReturnType<typeof explore>;

export function explore(seed: number, turn: number, mutation: number, steps: number, trace = false,
  observe?: (w: ReturnType<typeof steeringWorld>) => void, ground = false, wear = 2000, pattern: FoodPattern = 'original',
  lapse = 0, patchRefill?: PatchRefill, bite?: number) {
  const w = steeringWorld(seed, turn, mutation, trace, ground, wear, pattern, lapse, patchRefill, bite);
  // cid 0 is the sentinel for all identical founders. A genotype persists unchanged throughout a life.
  const births: Birth[] = [{ parent: 0, step: 0, index: -1, value: 0 }];
  const nets: number[][] = [steeringFounder(trace)];
  const record = (c: number, parent: number) => {
    if (w.cid[c] !== births.length || !nets[parent] || w.mother[c] >= 0) throw Error('broken ancestry');
    const net = Array.from(w.pulseW.subarray(c * PULSE_W, (c + 1) * PULSE_W));
    const index = net.findIndex((x, i) => x !== nets[parent][i]);
    if (net.some((x, i) => i !== index && x !== nets[parent][i]) || (!parent && index >= 0)) throw Error('unexpected mutation');
    births.push({ parent, step: w.step, index, value: net[index] ?? 0 });
    nets.push(index < 0 ? nets[parent] : net);
  };
  const slots = () => Array.from(w.alive.keys()).filter(c => w.alive[c]).sort((a, b) => w.cid[a] - w.cid[b]);
  for (const c of slots()) record(c, 0);
  const samples = [];
  for (;;) {
    observe?.(w);
    if (w.step % 128 === 0 || w.step % 1000 === 0 || w.step === steps) w.checkInvariants();
    if (w.step % 1000 === 0 || w.step === steps) {
      const live = slots().map(c => w.cid[c]);
      if (live.length !== w.bodyCount) throw Error('unexpected multicell body');
      samples.push({ step: w.step, live });
    }
    if (w.step === steps) break;
    w.stepOnce();
    w.events.births.forEach((c, i) => record(c, w.events.birthParents[i]));
  }
  return { seed, turn, mutation, steps, ...(trace && { trace }), ...(ground && { ground }),
    ...(wear !== 2000 && { wear }), ...(pattern !== 'original' && { pattern }), ...(lapse!==0 && { lapse }),
    ...(patchRefill && { patchRefill }), ...(bite !== undefined && { bite }), births, samples, digest: w.digest(), residual: w.census().residual };
}

if (import.meta.main) {
  const [out] = argv.slice(2);
  if (!out) throw Error('give an output directory');
  mkdirSync(out, { recursive: true });
  for (const mutation of [0.3, 0.6, 0.1]) for (const turn of [48, 0]) for (const seed of [1, 2]) {
    const run = explore(seed, turn, mutation, 24000);
    const name = `s${seed}-turn${turn}-m${mutation}`;
    writeFileSync(`${out}/${name}.json`, JSON.stringify(run));
    console.log(name, run.births.length - 1, run.samples.at(-1)!.live.length, run.digest, run.residual);
  }
}
