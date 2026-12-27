/**
 * The moves reading's own rules (experiments/softroam/moves-reading.ts), on made-up dishes: ten per cent in whole cells, holds, what is new, arrivals one
 * after the other, even halves, and the grading of BLIND. The reading is a Deno script, so it is loaded by path at run time and typed here by hand.
 */
import { describe, expect, it } from 'vitest';
import { MOVES_IN, MOVES_ROWS, MOVES_SENSES, MOVES_W } from '../../apps/lab/src/softroam/kernel.ts';

interface Way { id: number; ours?: string; centre: number[]; first: number; heldAt?: number; far?: number; arrival?: number; beside?: number; early?: true; earlier?: number }
interface Reading { step: number; outer: number; joined: number; guests: number; inherited: number; jobs: number[]; residual: number; count: Record<string, number>; between: number[]; did: Record<string, never> }
interface KeyRow { pair: string; seed: number; step: number; world: 'a' | 'b'; a: string; b: string }
interface ReadingModule {
  tenth(count: number, outer: number): boolean;
  settle(ways: Way[], readings: readonly Reading[]): void;
  sortWays(ways: Way[], counts: Map<string, number>, outer: number, step: number): Map<string, number>;
  halves(cids: readonly number[], draw: number): Map<number, 0 | 1>;
  gradeBlind(key: KeyRow[], answers: { pair: string; choice: string; why: string; read?: boolean }[], seeds: number[]): { right: number[]; said: string[] };
}
interface BatteryModule { OURS: { name: string; weights: number[] }[]; profile(w: number[]): number[]; links(w: number[]): number[]; distance(a: number[], b: number[]): number; farness(a: number[], b: number[]): number; NEAR: number; FAR: number }
const at = (name: string): string => new URL(`../softroam/${name}`, import.meta.url).href;
const reading = (await import(/* @vite-ignore */ at('moves-reading.ts'))) as ReadingModule;
const battery = (await import(/* @vite-ignore */ at('moves-battery.ts'))) as BatteryModule;

const net = (set: Array<[string, string, number]>): number[] => {
  const w = new Array<number>(MOVES_W).fill(0);
  for (const [r, s, v] of set) w[(MOVES_ROWS as readonly string[]).indexOf(r) * MOVES_IN + (MOVES_SENSES as readonly string[]).indexOf(s)] = v;
  return w;
};
const keyOf = (w: number[]): string => String.fromCharCode(...w.map((v) => v + 128));
const ours = (): Way[] => battery.OURS.map((o, id) => ({ id, ours: o.name, centre: o.weights, first: 0 }));
const read = (step: number, outer: number, count: Record<string, number>, between: number[]): Reading => ({ step, outer, joined: 0, guests: 0, inherited: 0, jobs: [0, 0, 0, 0], residual: 0, count, between, did: {} });
// Three ways that answer different senses strongly, and one that only always goes faster.
const LIGHT = net([['turn', 'lightSide', 64]]), CROWD = net([['turn', 'heldSide', -64]]), PRESS = net([['turn', 'moreAhead', 64]]), FAST = net([['go', 'one', 127]]);

describe('the battery', () => {
  const still = battery.OURS[0].weights, food = battery.OURS[1].weights;
  const far = (a: number[], b: number[]): number => battery.farness(battery.links(a), battery.links(b));
  it('a constant speed or turn is another way but never a new one', () => {
    expect(battery.distance(battery.profile(FAST), battery.profile(still))).toBeGreaterThan(battery.NEAR);
    expect(far(FAST, still)).toBe(0);
    expect(far(net([['go', 'one', -33]]), still)).toBe(0);
    expect(far(net([['turn', 'one', 40]]), still)).toBe(0);
  });
  it('a constant that pushes an answer against its limit still makes nothing new', () => {
    const a = net([['turn', 'lightSide', 127], ['go', 'full', 64]]);
    const b = net([['turn', 'lightSide', 127], ['go', 'full', 64], ['turn', 'one', 127]]);
    expect(far(a, b)).toBe(0);
  });
  it('a signal that is sent and moves nothing makes nothing new', () => {
    expect(far(net([['a', 'full', 64]]), still)).toBe(0);
    expect(far(net([['turn', 'a', 64]]), still)).toBeGreaterThanOrEqual(battery.FAR);
  });
  it('a strong answer to a sense is far from still, and the food way with a speed added is not far from the food way', () => {
    expect(far(LIGHT, still)).toBeGreaterThanOrEqual(battery.FAR);
    expect(far(net([['turn', 'foodSide', 127], ['go', 'one', 127]]), food)).toBe(0);
  });
  it('one copy error stays near, from a sense or from the constant', () => {
    expect(battery.distance(battery.profile(net([['turn', 'lightSide', 16]])), battery.profile(still))).toBeLessThanOrEqual(battery.NEAR);
    expect(battery.distance(battery.profile(net([['turn', 'one', 16]])), battery.profile(still))).toBeLessThanOrEqual(battery.NEAR);
  });
});

describe('ten per cent', () => {
  it('is counted in whole cells', () => {
    expect(reading.tenth(19, 190)).toBe(true);
    expect(reading.tenth(18, 190)).toBe(false);
    expect(reading.tenth(0, 0)).toBe(false);
  });
});

describe('ways at a reading', () => {
  it('a network goes to the nearest known way, and a new way needs ten per cent', () => {
    const ways = ours();
    const counts = new Map([[keyOf(net([])), 80], [keyOf(LIGHT), 15], [keyOf(CROWD), 5]]);
    const of = reading.sortWays(ways, counts, 100, 5000);
    expect(of.get(keyOf(net([])))).toBe(0);
    expect(ways.length).toBe(3);
    expect(of.get(keyOf(LIGHT))).toBe(2);
    expect(of.has(keyOf(CROWD))).toBe(false);
  });
});

describe('holds and arrivals', () => {
  const dish = (): Way[] => [...ours(), { id: 2, centre: LIGHT, first: 40000 }, { id: 3, centre: CROWD, first: 40000 }, { id: 4, centre: PRESS, first: 60000 }, { id: 5, centre: FAST, first: 60000 }];
  it('two ways whose holds have one date count once, and the next arrival duels the one before', () => {
    const ways = dish();
    reading.settle(ways, [
      read(40000, 200, { 0: 100, 2: 60, 3: 40 }, []),
      read(45000, 200, { 0: 100, 2: 60, 3: 40 }, [0, 2, 3]),
      read(50000, 200, { 2: 100, 3: 100 }, [2, 3]),
      read(55000, 200, { 2: 100, 3: 100 }, [2, 3]),
      read(60000, 200, { 2: 100, 4: 50, 5: 50 }, [2]),
      read(65000, 200, { 2: 100, 4: 50, 5: 50 }, [2, 4, 5]),
    ]);
    expect(ways[2].arrival).toBe(1);
    expect(ways[2].earlier).toBe(0);
    expect(ways[3].arrival).toBeUndefined();
    expect(ways[3].beside).toBe(1);
    expect(ways[4].heldAt).toBe(60000);
    expect(ways[4].arrival).toBe(2);
    expect(ways[4].earlier).toBe(2);
    // Always going faster holds but is not new.
    expect(ways[5].heldAt).toBe(60000);
    expect(ways[5].arrival).toBeUndefined();
  });
  it('a dip between two readings is no hold, and a hold before step 40,000 is no arrival', () => {
    const ways = dish();
    reading.settle(ways, [
      read(30000, 200, { 2: 100 }, []),
      read(35000, 200, { 2: 100, 3: 30 }, [2]),
      read(40000, 200, { 2: 100, 3: 30 }, [2]),
      read(45000, 200, { 2: 100, 3: 30 }, [2]),
    ]);
    expect(ways[2].heldAt).toBe(30000);
    expect(ways[2].early).toBe(true);
    expect(ways[2].arrival).toBeUndefined();
    expect(ways[3].heldAt).toBeUndefined();
  });
  it('a way that is not far from one that held before is not new', () => {
    const near = net([['turn', 'lightSide', 80]]);
    const ways: Way[] = [...ours(), { id: 2, centre: LIGHT, first: 40000 }, { id: 3, centre: near, first: 50000 }];
    reading.settle(ways, [
      read(40000, 100, { 2: 100 }, []), read(45000, 100, { 2: 100 }, [2]),
      read(50000, 100, { 3: 100 }, []), read(55000, 100, { 3: 100 }, [3]),
    ]);
    expect(ways[2].arrival).toBe(1);
    expect(ways[3].heldAt).toBe(50000);
    expect(ways[3].arrival).toBeUndefined();
  });
});

describe('halves', () => {
  it('differ by one cell at most and are the same for the same draw', () => {
    const cids = Array.from({ length: 27 }, (_, i) => 1000 + 7 * i);
    for (const draw of [101, 102, 350]) {
      const h = reading.halves(cids, draw);
      const given = [...h.values()].filter((v) => v === 1).length;
      expect(h.size).toBe(27);
      expect(given).toBe(13);
      expect([...reading.halves([...cids].reverse(), draw)].sort()).toEqual([...h].sort());
    }
    const side = (draw: number): number[] => { const h = reading.halves(cids, draw); return cids.map((c) => h.get(c)!); };
    expect(side(101)).not.toEqual(side(102));
  });
});

describe('BLIND', () => {
  const key: KeyRow[] = [1, 2].flatMap((seed) => [300000, 360000].map((step) => ({ pair: `p${seed}-${step}`, seed, step, world: 'a' as const, a: 'x', b: 'y' })));
  const why = 'in a the paths are long and curved, in b short and straight';
  it('needs a choice and a reason for both of a seed\'s pairs', () => {
    const all = key.map((k) => ({ pair: k.pair, choice: 'a', why, read: true }));
    expect(reading.gradeBlind(key, all, [1, 2]).right).toEqual([1, 2]);
    expect(reading.gradeBlind(key, all.slice(1), [1, 2]).right).toEqual([]); // a pair nobody answered: nothing counts
    expect(reading.gradeBlind(key, all.map((x, i) => (i === 0 ? { ...x, choice: 'b' } : x)), [1, 2]).right).toEqual([2]);
    expect(reading.gradeBlind(key, all.map((x, i) => (i === 0 ? { ...x, why: 'a' } : x)), [1, 2]).right).toEqual([]);
    expect(reading.gradeBlind(key, all.map((x) => ({ ...x, read: false })), [1, 2]).right).toEqual([]);
    expect(reading.gradeBlind(key, [...all, all[0]], [1, 2]).right).toEqual([]);
    expect(reading.gradeBlind(key, all.map((x) => ({ ...x, choice: 'yes' })), [1, 2]).right).toEqual([]);
    expect(reading.gradeBlind(key, all, [1, 2, 3]).said[2]).toContain('no pair');
    expect(reading.gradeBlind(key, all, [1, 2, 3]).right).toEqual([]);
  });
});
