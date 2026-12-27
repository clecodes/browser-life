/**
 * Step 1, hand test (docs/moves-2026-12-26/PROMPT.md, section 5.2): does any way of moving pay? A contest placed by hand in a grown dish; it scores nothing.
 * Half of the bodies (a draw on each body's first cell) are given a network written by hand, the other half are left as they are, and every copy error is
 * off, so what is given is what is inherited. Prints the given half's share of the outer cells, of all cells and of the matter in cells, every 5,000 steps.
 *
 *   deno run -A --no-lock experiments/softroam/moves-versus.ts --from runs/softroam/moves/step1/chase0-1.bin.gz --give food [--steps 20000] [--draw 77] [--ov '{...}']
 * --draw: which random half is given (the same number gives the same half, so a network and its control can be read on the same split).
 *
 * --give: a name from HANDS below, or several joined with + (their weights are added), or
 *   same    the control: both halves keep the network they have (a dish counts for nothing if this leaves 45 to 55%);
 *   chase   the yardstick, without the new key: the given half gets HEAD's chase gene at 384 and the other half keeps chase as it is.
 * A dish counts only if the untouched half stays alive. The brief's floor is 150 outer cells; half of a dish of 230 cannot hold that, so the line says both:
 * the fewest outer cells of the untouched half at a reading, and whether it kept half of what it started with.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { MOVES_IN, MOVES_ROWS, MOVES_SENSES, MOVES_W, roamHash, type SoftRoamConfig } from '../../apps/lab/src/softroam/kernel.ts';

type Sense = (typeof MOVES_SENSES)[number];
type Row = (typeof MOVES_ROWS)[number];
/** A network from a list of (row, sense, weight). */
export const hand = (set: Array<[Row, Sense, number]>): number[] => {
  const w = new Array<number>(MOVES_W).fill(0);
  for (const [r, s, v] of set) w[MOVES_ROWS.indexOf(r) * MOVES_IN + MOVES_SENSES.indexOf(s)] += v;
  return w;
};
/** The networks written by hand. `food` is what the chase gene did, as near as a turn can do it; it is one of OURS in the reading. */
export const HANDS: Record<string, number[]> = {
  still: hand([]),
  food: hand([['turn', 'foodSide', 127]]),
  flee: hand([['turn', 'moreSide', -127]]),
  hunt: hand([['turn', 'lessSide', 127]]),
  fast: hand([['go', 'one', 64]]),
  slow: hand([['go', 'one', -32]]),
  light: hand([['turn', 'lightSide', 127]]),
  crowd: hand([['turn', 'heldSide', 127]]),
  apart: hand([['turn', 'heldSide', -127]]),
};
export function named(give: string): number[] {
  const out = new Array<number>(MOVES_W).fill(0);
  for (const part of give.split('+')) {
    const h = HANDS[part];
    if (!h) throw new Error(`no hand network called ${part}`);
    for (let i = 0; i < MOVES_W; i++) out[i] = Math.max(-127, Math.min(127, out[i] + h[i]));
  }
  return out;
}

if (import.meta.main) {
  const a: Record<string, string> = {};
  for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].slice(2)] = Deno.args[i + 1];
  for (const k of Object.keys(a)) if (!['from', 'give', 'steps', 'ov', 'draw'].includes(k)) throw new Error(`unknown option --${k}`);
  const yard = a.give === 'chase';
  const off: Partial<SoftRoamConfig> = { mut: 0, jobMut: 0, traitMut: 0, planMut: 0 };
  const { world: w } = wakeWorld(new Uint8Array(gunzipSync(readFileSync(a.from))), { ...off, ...(yard ? {} : { moves: 1, movesMut: 0 }), ...JSON.parse(a.ov ?? '{}') });
  if (!(w.cfg.seed >= 1 && w.cfg.seed <= 4)) throw new Error('only seeds 1 to 4');
  const give = yard || a.give === 'same' ? null : named(a.give);
  const first = new Map<number, number>();
  for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0) first.set(w.body[c], Math.min(first.get(w.body[c]) ?? Infinity, w.cid[c]));
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    const outer = w.hostOf[c] >= 0 ? w.hostOf[c] : c;
    const given = roamHash(Number(a.draw ?? 77), 0, first.get(w.body[outer])!, 1) & 1;
    w.fam[c] = given ? 1 : 2;
    if (!given) continue;
    if (yard) w.genes[c * 5] = 384;
    else if (give) w.setMoves(c, give);
  }
  const say: string[] = [];
  let low = Infinity, start = 0, lowAll = Infinity;
  const read = (): void => {
    const n = [0, 0], all = [0, 0], store = [0, 0];
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      const f = w.fam[c] - 1;
      all[f]++; store[f] += w.store[c];
      if (w.hostOf[c] < 0) n[f]++;
    }
    if (say.length === 0) start = n[1];
    if (n[1] < low) low = n[1];
    if (n[0] + n[1] < lowAll) lowAll = n[0] + n[1];
    const p = (x: number[]): string => `${((100 * x[0]) / Math.max(1, x[0] + x[1])).toFixed(1)}%`;
    say.push(`${p(n)} ${p(all)} ${p(store)} (${n[0]}:${n[1]})`);
  };
  const steps = Number(a.steps ?? 20000);
  const end = w.step + steps;
  const t0 = w.census().travel;
  let cellSteps = 0;
  read();
  while (w.step < end) { w.stepOnce(); cellSteps += w.census().cells; if ((end - w.step) % 5000 === 0) read(); }
  const c = w.census();
  const last = say.at(-1)!;
  const share = Number(last.split('%')[0]);
  console.log(`VERSUS seed ${w.cfg.seed} draw ${a.draw ?? 77} ${a.from.split('/').at(-1)} give ${a.give}${a.ov ? ` ${a.ov}` : ''} | given half of outer cells, of all cells, of matter (outer given:others), every 5,000 steps: ${say.join(' | ')} | ends ${share.toFixed(1)}% | untouched half: ${start} outer cells at the start, fewest ${low} (${low >= 150 ? '150 or more' : 'under 150'}; ${2 * low >= start ? 'kept half' : 'LOST more than half'}), dish fewest ${lowAll} | path ${((c.travel - t0) / Math.max(1, cellSteps) / 1024 * 1000).toFixed(1)} tiles per cell per 1,000 steps | residual ${c.residual}`);
}
