import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bitsOf, countRoads, type Body, type Roads, type WorldTest } from '../src/roam/roads.ts';
import { aloneLabel, choose, formatHash, layout, maskOf, parseHash, roadLine, roadMasks, START, stepWords, undo, valleyRoad,
  walkTo, worldFor, worldLabel } from '../src/roam/roads-view.ts';
import { Tank } from '../src/roam/roads-tank.ts';

const record = JSON.parse(readFileSync(new URL('../src/roam/seed2.json', import.meta.url), 'utf8'));
const brick: number[] = record.plans[1].slice(2);
const arrow: number[] = record.plans[4682].slice(2);
const modes = [0, 3, 7, 12, 14, 15];

/** A made-up map: the sixth edit without the first never stops. */
function fixture(tests: WorldTest[] = []): Roads {
  const body = (key: string, viable: boolean): Body => ({ key, plan: brick, art: key, cells: [[0, 0]], released: 1, settled: viable,
    capped: !viable, breeds: true, stops: viable, viable, kind: 'neither' });
  const viable = Array.from({ length: 64 }, (_, mask) => !(mask & 32) || Boolean(mask & 1));
  return {
    version: 1, made: 'test', source: { record: 'seed2.json', brick: 1, arrowhead: 4682, maxBody: 32 },
    edits: modes.map((mode, bit) => ({ bit, mode, field: 'action', before: 'a', after: 'b', from: brick[mode], to: arrow[mode], evolved: bit + 1,
      planId: 1, step: 0, effects: { silent: 0, reshapes: 32, breaks: 0, repairs: 0 } })),
    bodies: [body('#', true), body('##', false)],
    nodes: viable.map((ok, mask) => ({ mask, edits: bitsOf(mask).length, plan: brick, body: ok ? 0 : 1, world: null })),
    edges: [], evolved: { masks: [], planIds: [] },
    roads: { ...countRoads(viable), rule: '', everyRoadCrosses: false },
    ring: { plans: 0, bodies: 0, viable: 0, sterile: 0, neverStops: 0, outlines: 0 },
    orders: { seeds: 1, varying: 0, flips: 0 },
    detours: { found: 0, foundOneOrder: 0, needed: false, note: '', shown: [] },
    worlds: { ran: '', dropped: [], seeds: [], settle: 0, handing: 0, after: 0, wallSeconds: 0, setting: {}, tests },
  };
}

describe('the map', () => {
  it('lays 64 plans out in seven columns with the valley below', () => {
    const at = layout(fixture());
    expect(new Set(at.map(p => p.x + ',' + p.y)).size).toBe(64);
    const columns = [...new Set(at.map(p => p.x))].sort((a, b) => a - b);
    expect(columns.map(x => at.filter(p => p.x === x).length)).toEqual([1, 6, 15, 20, 15, 6, 1]);
    // In the one-edit column the only runaway plan is the lowest.
    expect(at[32].y).toBe(Math.max(...[1, 2, 4, 8, 16, 32].map(m => at[m].y)));
  });
});

describe('walking', () => {
  const data = fixture();

  it('keeps the shared order and adds what is missing', () => {
    expect(walkTo([5, 1], maskOf([5, 1, 0]))).toEqual([5, 1, 0]);
    expect(walkTo([5, 1, 0], maskOf([5, 0]))).toEqual([5, 0]);
    expect(choose({ order: [5, 1, 0], at: 3, detour: null }, maskOf([5]))).toEqual({ order: [5, 1, 0], at: 1, detour: null });
    expect(choose({ order: [5, 1], at: 2, detour: null }, maskOf([1]))).toEqual({ order: [1], at: 1, detour: null });
  });

  it('shows an undo as the removal, from the plan left behind', () => {
    // Edits 5 then 0 made; take 5 back out. We are at edit 0 alone and came from both.
    const state = undo({ order: [5, 0], at: 2, detour: null }, maskOf([5, 0]), 5);
    expect(state).toEqual({ order: [0, 5], at: 1, detour: null, back: true });
    expect(roadMasks(state.order)[state.at]).toBe(maskOf([0]));
    expect(roadMasks(state.order)[state.at + 1]).toBe(maskOf([5, 0]));
    expect(parseHash(formatHash(state), data)).toEqual(state);
    expect(choose(state, 0).back).toBeUndefined();
  });

  it('puts the road in the address and reads it back', () => {
    for (const state of [START, { order: [5, 1, 0], at: 2, detour: null }]) expect(parseHash(formatHash(state), data)).toEqual(state);
    expect(parseHash('#road=9.x.5.5&at=40', data)).toEqual({ order: [5], at: 1, detour: null });
    expect(parseHash('#detour=3&at=1', data)).toEqual(START);
  });

  it('reports the valley on a road that goes through it', () => {
    const order = valleyRoad(data)!;
    expect(order[0]).toBe(5);
    expect(order.at(-1)).toBe(0);
    const bodies = roadMasks(order).map(mask => data.nodes[mask].body);
    expect(roadLine(data, bodies)).toBe('6 steps. 5 plans on the way fell in the valley.');
    expect(stepWords(data, bodies[0], bodies[1])).toMatchObject({ effect: 'breaks', words: expect.stringContaining('never stops growing') });
    expect(roadLine(data, roadMasks([0, 1, 2, 3, 4, 5]).map(mask => data.nodes[mask].body))).toBe('6 steps. Viable all the way, grown alone.');
    expect(aloneLabel(data.bodies[1], 32)).toContain('never stops');
  });
});

describe('evidence labels', () => {
  const run: WorldTest = { name: 'Brick’s own plan', sham: true, mask: 0, plan: brick, body: 0, runs: [] };

  it('says not tested when nothing was run', () => {
    expect(worldLabel(worldFor(fixture(), brick, 0, 0).world)).toBe('Not tested in a living world');
    expect(worldLabel(worldFor(fixture(), arrow, 0, null).world)).toBe('Not tested in a living world');
  });

  it('keeps this plan and the same working part apart', () => {
    const data = fixture([run]);
    data.nodes[0].world = { test: 0, exact: true };
    data.nodes[4].world = { test: 0, exact: false };
    expect(worldLabel(worldFor(data, brick, 0, 0).world)).toBe('Tested in a living world: this plan');
    expect(worldLabel(worldFor(data, brick, 0, 4).world)).toBe('Tested in a living world: a plan with the same working part');
    expect(worldFor(data, arrow, 0, null).world).toBe('same working plan');
    expect(worldFor(data, arrow, 1, null).world).toBe('not tested');
  });
});

describe('the small tank', () => {
  it('is the same twice for one seed, conserves matter and its share moves once handing starts', () => {
    const run = () => {
      const tank = new Tank({ resident: brick, guest: arrow, seed: 101, size: 48, settle: 1000, handing: 2000 });
      tank.advance(999);
      const before = tank.state();
      tank.advance(2000);
      return { before, after: tank.state(), digest: tank.world.digest(), residual: tank.world.census().residual };
    };
    const a = run();
    expect(run()).toEqual(a);
    expect(a.residual).toBe(0);
    expect(a.before).toMatchObject({ phase: 'settling', share: 0, given: 0 });
    expect(a.after.phase).not.toBe('settling');
    expect(a.after.given).toBeGreaterThan(0);
    expect(a.after.share).toBeGreaterThan(0);
  });
});
