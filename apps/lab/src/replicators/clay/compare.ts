/**
 * Extra head-to-heads for the write-up (experiments/replicators/clay.md), using the assay's own tank procedure:
 *
 *   node apps/lab/src/replicators/clay/compare.ts
 *
 * 1. Null: founder stock against founder stock, 9 tanks under each physics (the tank-to-tank spread, and any bias
 *    from the tag-1 half always being placed first).
 * 2. Seeds 1 to 3: evolved stock against neutral-drifted stock, and evolve at the end against evolve at mid-run,
 *    3 tanks each under evolve physics with mistakes off.
 * Not part of the page or the packet; nothing imports it.
 */
import { Rng } from '../rng.ts';
import { contest, cutStock, founderStock, physicsFor } from './model.ts';
import { EVOLVE, NEUTRAL, World } from './world.ts';

const FULL = 30000;
const grow = (seed: number, c: 'evolve' | 'neutral', steps: number) => {
  const w = new World(seed, physicsFor(c));
  for (let i = 0; i < steps; i++) w.step();
  return w;
};
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const sd = (xs: number[]) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));

for (const [name, phys] of [['evolve', EVOLVE], ['neutral', NEUTRAL]] as const) {
  const shares: number[] = [];
  for (let r = 0; r < 9; r++) shares.push(contest(founderStock(), founderStock(), { ...phys, mistake: 0 }, 9000 + r));
  console.log(`null, founder vs founder, ${name} physics: mean ${mean(shares).toFixed(3)}, sd ${sd(shares).toFixed(3)} (${shares.map((s) => s.toFixed(2)).join(' ')})`);
}

function h2h(a: World, b: World, seed: number): number {
  const xs: number[] = [];
  for (let r = 0; r < 3; r++) {
    const rng = new Rng(seed * 13 + r);
    xs.push(contest(cutStock(a, rng, 16), cutStock(b, rng, 16), { ...EVOLVE, mistake: 0 }, seed * 101 + r + 5000));
  }
  return mean(xs);
}

for (const seed of [1, 2, 3]) {
  const ev = grow(seed, 'evolve', FULL), ne = grow(seed, 'neutral', FULL), mid = grow(seed, 'evolve', FULL / 2);
  console.log(`seed ${seed}: evolved vs neutral-drifted ${h2h(ev, ne, seed).toFixed(3)}; evolve@${FULL} vs evolve@${FULL / 2} ${h2h(ev, mid, seed).toFixed(3)}`);
}
