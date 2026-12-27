/** Climb 5, step 2: the forms on paper, before any of it is built. What a cell earns a step (matter into its store) under a law, alone and in pairs.
 *   deno run -A --no-lock experiments/softroam/climb5-paper.ts [rate of a drop of 1] [rate of a drop of 2] [jobMix] [units light lifts] */
import { INNER_WORLD } from '../../apps/lab/src/softroam/inner.ts';
import { jobYield, softRoamLight } from '../../apps/lab/src/softroam/kernel.ts';
const RATE = [0, Number(Deno.args[0] ?? 12), Number(Deno.args[1] ?? 5)];
/** Units a full step from light lifts; 0 for the rate of its drop, as the law first had it. */
const LIFT = Number(Deno.args[3] ?? 12);
/** Share lost each time a form leaves an inside, and each step on the ground. */
const FADE = [0, 1 / 16, 1 / 4, 1 / 64, 1 / 64, 3 / 4];
const TOP = 6, UPKEEP = 0.4 + 0.4 / 15, CARRY = 0;
let lt = 0; for (let t = 0; t < 300; t++) for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) lt += softRoamLight(INNER_WORLD as never, x, y, t) / 256;
lt /= 300 * 4096;
const y = (p: number): number => jobYield(p, Number(Deno.args[2] ?? 16)) / 4096;
const keep = (d: number): number => d / 4;
type Step = [from: number, to: number, points: number];
/** Matter let out in each form, and store earned, by cells that share one inside (the leavings of one are open to all of it), 'took' first from what comes in. */
function inside(cells: Step[][], incoming: number[]): { store: number[]; out: number[] } {
  const store = cells.map(() => 0); const pool = [...incoming];
  for (let f = TOP; f >= 1; f--) {
    const asks = cells.flatMap((c, i) => c.filter((s) => s[0] === f).map((s) => ({ i, s, a: (f === TOP && LIFT > 0 ? LIFT : RATE[s[0] - s[1]]) * y(s[2]) * (f === TOP ? lt : 1) })));
    const sum = asks.reduce((n, q) => n + q.a, 0); const have = f === TOP ? sum : pool[f] ?? 0; const k = sum > have && sum > 0 ? have / sum : 1;
    for (const q of asks) { const u = q.a * k, d = q.s[0] - q.s[1]; store[q.i] += u * keep(d); pool[q.s[1]] = (pool[q.s[1]] ?? 0) + u * (1 - keep(d)); if (f < TOP) pool[f] -= u; }
  }
  return { store, out: pool.slice(0, TOP) };
}
console.log('mean light', lt.toFixed(3), 'upkeep of a cell', UPKEEP.toFixed(3), 'law: keep a quarter a grade, full rates', RATE.slice(1).join(' '), 'most grades a step 2');
// The best single cell: every recipe of up to 3 steps, points in twos.
const steps: [number, number][] = []; for (let a = TOP; a >= 1; a--) for (let b = a - 1; b >= Math.max(0, a - 2); b--) steps.push([a, b]);
const zero = [0, 0, 0, 0, 0, 0];
const show = (c: Step[]): string => c.map(([a, b, p]) => `${a}>${b}:${p}`).join(' ');
const all: { c: Step[]; e: number; low: boolean }[] = [];
for (let i = 0; i < steps.length; i++) { if (steps[i][0] !== TOP) continue; all.push({ c: [[...steps[i], 16] as Step], e: 0, low: false }); for (let j = 0; j < steps.length; j++) for (let p = 2; p < 16; p += 2) { if (j === i) continue; all.push({ c: [[...steps[i], 16 - p] as Step, [...steps[j], p] as Step], e: 0, low: false }); for (let k = j + 1; k < steps.length; k++) for (let q = 2; p + q < 16; q += 2) if (k !== i) all.push({ c: [[...steps[i], 16 - p - q] as Step, [...steps[j], p] as Step, [...steps[k], q] as Step], e: 0, low: false }); } }
for (const r of all) { const o = inside([r.c], zero); r.e = o.store[0]; r.low = o.out.slice(1).reduce((s, v) => s + v, 0) < 0.05 * (o.out[0] + 1e-9); }
all.sort((a, b) => b.e - a.e);
console.log('ALONE, own leavings only. Best:'); for (const r of all.slice(0, 4)) console.log('  ', show(r.c).padEnd(24), r.e.toFixed(3));
console.log('   best with two steps or more:', show(all.find((r) => r.c.length > 1)!.c), all.find((r) => r.c.length > 1)!.e.toFixed(3));
const down = all.find((r) => r.low); console.log('   best that takes its own leavings right down:', down ? show(down.c) + ' ' + down.e.toFixed(3) : 'none');
const FOUND: Step[] = [[6, 4, 14]]; console.log('   founder 6>4:14 and 2 to swim:', inside([FOUND], zero).store[0].toFixed(3));
console.log('PAIRS: a maker (16 points) and one taker (16 points). Earned by the taker inside the maker / joined by one bond / apart, a taker on one tile in 8 beside makers on one tile in 8. Under upkeep it cannot live on that alone.');
for (const m of steps.filter((s) => s[0] === TOP)) for (const t of steps.filter((s) => s[0] === m[1])) {
  const made = inside([[[...m, 16] as Step]], zero); const f = m[1]; const d = t[0] - t[1];
  const eat = (x: number): number => Math.min(RATE[d], x) * keep(d);
  const joined = made.out[f] * (1 - FADE[f]) / 2;
  // Apart: makers put out/8 a tile a step; a taker clears its tile and is fed by a quarter of an eighth of what each neighbour holds; the rest fades. Solved for the mean stock S: in = fade S + takers x 0.3 S.
  const S = made.out[f] * (1 - FADE[f]) / 8 / (FADE[f] + 0.3 / 8);
  console.log(`   ${show([[...m, 16]])} maker ${made.store[0].toFixed(2)} lets out ${made.out[f].toFixed(2)} of ${f} (fade ${FADE[f]}) | taker ${show([[...t, 16]])}: inside ${eat(made.out[f]).toFixed(2)}  joined ${eat(joined).toFixed(2)}  apart ${eat(0.3 * S).toFixed(2)}`);
}
const both = inside([[[6, 4, 16]], [[4, 2, 16]]], zero); const solo = all.find((r) => r.c.some((s) => s[0] === 6 && s[1] === 4) && r.c.some((s) => s[0] === 4 && s[1] === 2) && r.c.length === 2)!;
console.log('Two cells 6>4 and 4>2 in one inside:', both.store.map((v) => v.toFixed(2)).join(' + '), '=', (both.store[0] + both.store[1]).toFixed(2), 'against two of the best cell doing both itself', show(solo.c), (2 * solo.e).toFixed(2), 'and two bare lifters', (2 * inside([[[6, 4, 16]]], zero).store[0]).toFixed(2));
