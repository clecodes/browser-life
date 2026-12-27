/**
 * Can copying reach a crest? Copy errors are applied to the founder's empty crest program, and to programs already some
 * errors away, with the kernel's own error function and odds.
 *
 *   deno run -A --no-lock experiments/suitor/mutants.ts [samples, default 4000]
 *
 * "Shows" means the outline differs from the parent's. Every outline is a working animal (same flesh, one piece), so
 * "still works" is asked of life instead: how many keep at least half a plain life at the default toll.
 * The second half asks the same of taste: how often one copy error changes which of two crests a chooser prefers.
 */
import { CELLS, crestError, crestOf, defaultSuitorConfig, draw, grow, liking, OPS, score, SCRAPS, tasteError } from '../../apps/lab/src/suitor/kernel.ts';
import { differ, hex, RUNS } from './_lib.ts';

const N = Number(Deno.args[0] ?? 4000);
const c = defaultSuitorConfig();
const plain = grow([], c.flesh, c.core);
const err = (p: number[], n: number, k: number) => crestError(p, draw(11, n, k, 1), draw(11, n, k, 2), draw(11, n, k, 3));
const pct = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`;
const out: Record<string, unknown> = {};

// Every single instruction the empty program can gain.
const first = Array.from({ length: OPS }, (_, v) => crestOf(grow([v], c.flesh, c.core), plain));
console.log(`founder, one error (all ${OPS} possible): ${first.filter((x) => x > 0).length} show a crest, of ${first.filter((x) => x > 0).join(', ')} pixels`);
out.founderOneStep = { possible: OPS, show: first.filter((x) => x > 0).length };

console.log('\nerrors from the founder | show a crest | mean crest | biggest | distinct outlines | keep half a life');
const far = [];
for (const errors of [1, 2, 3, 5, 10, 20, 40]) {
  const kinds = new Set<string>();
  let show = 0, sum = 0, big = 0, live = 0;
  for (let n = 0; n < N; n++) {
    let p: number[] = [];
    for (let k = 0; k < errors; k++) p = err(p, n + errors * 100000, k);
    const rows = grow(p, c.flesh, c.core), crest = crestOf(rows, plain);
    kinds.add(hex(rows));
    if (crest) show++;
    sum += crest; big = Math.max(big, crest);
    if (c.life - c.toll * crest >= c.life / 2) live++;
  }
  far.push({ errors, show: show / N, meanCrest: sum / N, biggest: big, distinct: kinds.size, keepHalfLife: live / N });
  console.log(`${String(errors).padStart(4)} | ${pct(show, N)} | ${(sum / N).toFixed(1)} | ${big} | ${kinds.size} of ${N} | ${pct(live, N)}`);
}
out.fromFounder = far;

console.log('\none more error on a program already that far away | changes the outline | mean pixels changed when it does');
const next = [];
for (const errors of [3, 10, 20, 40]) {
  let changed = 0, px = 0;
  for (let n = 0; n < N; n++) {
    let p: number[] = [];
    for (let k = 0; k < errors; k++) p = err(p, n + errors * 100000, k);
    const d = differ(grow(p, c.flesh, c.core), grow(err(p, n + errors * 100000, 999), c.flesh, c.core));
    if (d) { changed++; px += d; }
  }
  next.push({ errors, changes: changed / N, meanPixels: px / Math.max(1, changed) });
  console.log(`${String(errors).padStart(4)} | ${pct(changed, N)} | ${(px / Math.max(1, changed)).toFixed(1)}`);
}
out.oneMore = next;

// Taste: two crests of at least 3 pixels that differ, a taste some errors from blank, then one more error.
console.log('\ntaste errors from blank | tells the two crests apart | one more error changes which is preferred, or whether');
const tastes = [];
for (const errors of [1, 3, 10, 30, 60]) {
  let tells = 0, flips = 0;
  for (let n = 0; n < N; n++) {
    const crest = (which: number) => {
      for (let tries = 0; ; tries++) {
        let p: number[] = [];
        for (let k = 0; k < 8; k++) p = err(p, 7000000 + n * 2 + which + tries * 2 * N, k);
        const rows = grow(p, c.flesh, c.core);
        if (crestOf(rows, plain) >= 3) return rows;
      }
    };
    const a = crest(0), b = crest(1);
    if (!differ(a, b)) continue;
    let t = new Array<number>(SCRAPS * CELLS).fill(0);
    for (let k = 0; k < errors; k++) t = tasteError(t, draw(12, n, k, 1), draw(12, n, k, 2), draw(12, n, k, 3));
    const t2 = tasteError(t, draw(12, n, 999, 1), draw(12, n, 999, 2), draw(12, n, 999, 3));
    const before = Math.sign(score(liking(t), a) - score(liking(t), b)), after = Math.sign(score(liking(t2), a) - score(liking(t2), b));
    if (before) tells++;
    if (before !== after) flips++;
  }
  tastes.push({ errors, tells: tells / N, oneMoreChanges: flips / N });
  console.log(`${String(errors).padStart(4)} | ${pct(tells, N)} | ${pct(flips, N)}`);
}
out.taste = tastes;
await Deno.mkdir(RUNS, { recursive: true });
await Deno.writeTextFile(`${RUNS}/mutants.json`, JSON.stringify(out, null, 1));
