/**
 * The probe battery of the moves reading (docs/moves-2026-12-26/PROMPT.md, section 6): a fixed set of sense readings, what a network asks for on each
 * (its profile), how far apart two profiles are, and the two ways that are OURS. Written before the first scored run and frozen by hash with
 * moves-reading.ts. Nothing here is read by the rules.
 *
 * A probe is twenty senses (MOVES_SENSES in the kernel). The battery is: one probe with nothing but the constant; then each sense in turn at +100 and at
 * -100 with everything else at 0 (pressed and inside are never below 0 in a dish, so they have the +100 probe only); and one settled probe, the bare one
 * with the two signal senses set to what the network itself sends on the bare probe (signals are read the step after, so this is what a lone cell
 * settles toward; at stage 1 it equals the bare probe). On each probe a network gives turn, go, the two signals and flex exactly as the kernel works
 * them out (trunc(sum of weight * sense / 64), held to -127..127). Flex is left out: no scored dish has it switched on.
 *
 * A profile is those answers put so that every weight counts alike: the four answers to the bare probe; for each sense and each output half the
 * difference between the answer at +100 and at -100 (for pressed and inside: the answer at +100 less the bare answer); and what the settled probe
 * adds to the bare answers. `distance` is the straight-line distance over all of these numbers, in output units (an output runs -127 to 127): it
 * says whether two networks are one way (NEAR).
 * `links` is what a network's turn and go answer to each sense by itself, with the constant taken away: for each sense, the turn and the go asked for
 * with that sense at +100 and every other sense, the constant too, at 0. The signals a cell sends are not in it: a signal that changes nobody's turn
 * or go is not a way of moving, and one that does shows as a link from the signal sense to turn or go. `farness` is the straight-line distance between two networks' links: it says whether a way is new
 * (FAR). So a way that differs from another only in what it always does (always faster, always slower, always turning one way) is another way but
 * never a new one, even where the constant pushes an answer against its limit: what counts as new is a changed link from a sense to an act. This is
 * stricter than the brief, which names only the still way and the food way as OURS; we also tried constant speeds by hand in step 1, and a constant
 * is not a link.
 *
 * Limits, said here because the file is frozen: a profile reads one sense at a time, so two networks that differ only when two senses are high together
 * can read alike, and two that differ only on a sense that never varies in the dish can read far apart. The reading prints what each way's cells
 * really did beside its profile; where the two disagree, what the cells did is right.
 *
 * For scale: one copy error (a weight moves by 16) moves a profile by 32 when it strikes the weight from the constant and by 25 when it strikes any
 * other. NEAR is 32: two networks one copy error apart are one way. FAR is 64: three copy errors on one weight from a sense, or as much spread over
 * several.
 */
import { MOVES_IN, MOVES_ONE, MOVES_ROWS, MOVES_SENSES, MOVES_W } from '../../apps/lab/src/softroam/kernel.ts';

export const NEAR = 32;
export const FAR = 64;
const LEVEL = 100;
/** The outputs a profile reads: turn, go and the two signals (rows 0 to 3). The signals are always 0 at stage 1. */
export const OUTPUTS = ['turn', 'go', 'a', 'b'] as const;
const ROW_OF = OUTPUTS.map((o) => MOVES_ROWS.indexOf(o));
const ONE_SIDED = new Set(['pressed', 'inside']);

/** The probes, in order: the bare one, then each sense up and (unless one-sided) down. The settled probe depends on the network and is made in `profile`. */
export const BATTERY: { name: string; senses: number[] }[] = (() => {
  const bare = (): number[] => { const s = new Array<number>(MOVES_IN).fill(0); s[0] = 127; return s; };
  const out = [{ name: 'bare', senses: bare() }];
  for (let i = 1; i < MOVES_IN; i++) {
    const up = bare(); up[i] = LEVEL;
    out.push({ name: `${MOVES_SENSES[i]}+`, senses: up });
    if (ONE_SIDED.has(MOVES_SENSES[i])) continue;
    const down = bare(); down[i] = -LEVEL;
    out.push({ name: `${MOVES_SENSES[i]}-`, senses: down });
  }
  return out;
})();

/** What a network (MOVES_W weights, row by row) asks for on a probe: one number for each of OUTPUTS, as the kernel works it out. */
export function ask(weights: ArrayLike<number>, senses: readonly number[]): number[] {
  return ROW_OF.map((r) => {
    let sum = 0;
    for (let i = 0; i < MOVES_IN; i++) sum += weights[r * MOVES_IN + i] * senses[i];
    const v = Math.trunc(sum / MOVES_ONE);
    return v > 127 ? 127 : v < -127 ? -127 : v;
  });
}

/** The names of a profile's numbers, in order: `turn`, `go` and so on (the bare answers), then `turn by a`, `go by a` and so on, then the settled answers. */
export const PARTS: string[] = (() => {
  const out: string[] = [...OUTPUTS];
  for (let i = 1; i < MOVES_IN; i++) for (const o of OUTPUTS) out.push(`${o} by ${MOVES_SENSES[i]}`);
  for (const o of OUTPUTS) out.push(`${o} settled`);
  return out;
})();
/** Where the answers to senses begin and end in a profile. */
const SENSED: readonly [number, number] = [OUTPUTS.length, OUTPUTS.length * MOVES_IN];

/** A network's profile (see the header), one number for each of PARTS. */
export function profile(weights: ArrayLike<number>): number[] {
  if (weights.length !== MOVES_W) throw new Error(`a network has ${MOVES_W} weights`);
  const got = new Map(BATTERY.map((b) => [b.name, ask(weights, b.senses)]));
  const bare = got.get('bare')!;
  const out = [...bare];
  for (let i = 1; i < MOVES_IN; i++) {
    const up = got.get(`${MOVES_SENSES[i]}+`)!;
    const down = got.get(`${MOVES_SENSES[i]}-`);
    for (let o = 0; o < OUTPUTS.length; o++) out.push(down ? (up[o] - down[o]) / 2 : up[o] - bare[o]);
  }
  const settled = BATTERY[0].senses.slice();
  settled[MOVES_SENSES.indexOf('a')] = bare[OUTPUTS.indexOf('a')];
  settled[MOVES_SENSES.indexOf('b')] = bare[OUTPUTS.indexOf('b')];
  const then = ask(weights, settled);
  for (let o = 0; o < OUTPUTS.length; o++) out.push(then[o] - bare[o]);
  return out;
}

/** A network's links (see the header): for each sense but the constant, the turn and the go asked for with that sense alone at +100. */
export function links(weights: ArrayLike<number>): number[] {
  if (weights.length !== MOVES_W) throw new Error(`a network has ${MOVES_W} weights`);
  const out: number[] = [];
  for (let i = 1; i < MOVES_IN; i++) {
    const alone = new Array<number>(MOVES_IN).fill(0);
    alone[i] = LEVEL;
    const got = ask(weights, alone);
    out.push(got[OUTPUTS.indexOf('turn')], got[OUTPUTS.indexOf('go')]);
  }
  return out;
}

/** How far apart two profiles are, over all their numbers: within NEAR they are one way. */
export function distance(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
}

/** How far apart two networks' links are: FAR or more makes a way new against the other. */
export function farness(a: readonly number[], b: readonly number[]): number {
  return distance(a, b);
}

/** A profile in words: its bare answers and answers to senses of 16 or more either way, largest first (at most `most`). */
export function words(p: readonly number[], most = 5): string {
  const big = p.map((v, i) => ({ v, i })).filter((x) => x.i < SENSED[1] && Math.abs(x.v) >= 16).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, most);
  return big.length === 0 ? 'still' : big.map((x) => `${PARTS[x.i]} ${x.v > 0 ? '+' : ''}${Math.round(x.v)}`).join(', ');
}

const net = (set: Array<[string, string, number]>): number[] => {
  const w = new Array<number>(MOVES_W).fill(0);
  for (const [r, s, v] of set) w[MOVES_ROWS.indexOf(r as (typeof MOVES_ROWS)[number]) * MOVES_IN + MOVES_SENSES.indexOf(s as (typeof MOVES_SENSES)[number])] = v;
  return w;
};
/** OURS: the still way every founder has, and the network written by hand to turn up the food slope, which is what the chase gene did. A way not far from either counts for nothing. */
export const OURS: { name: string; weights: number[] }[] = [
  { name: 'still', weights: net([]) },
  { name: 'food by hand', weights: net([['turn', 'foodSide', 127]]) },
];

/**
 * Not in the bar, printed beside each way: the other networks written by hand as probes in step 1 (moves-versus.ts). A reader should be told when a
 * way that arose is near something we tried by hand.
 */
export const PROBES: { name: string; weights: number[] }[] = [
  { name: 'fast (go always)', weights: net([['go', 'one', 64]]) },
  { name: 'slow', weights: net([['go', 'one', -32]]) },
  { name: 'flee (turn from what holds more)', weights: net([['turn', 'moreSide', -127]]) },
  { name: 'hunt (turn to what holds less)', weights: net([['turn', 'lessSide', 127]]) },
  { name: 'to light', weights: net([['turn', 'lightSide', 127]]) },
  { name: 'to the crowd', weights: net([['turn', 'heldSide', 127]]) },
  { name: 'from the crowd', weights: net([['turn', 'heldSide', -127]]) },
];
