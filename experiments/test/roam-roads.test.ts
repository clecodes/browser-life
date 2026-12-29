import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Recording } from '../../apps/lab/src/roam/history.ts';
import { countRoads, evidence, planAt, type Roads } from '../../apps/lab/src/roam/roads.ts';
import { alone } from '../roam/climb/lib.ts';
import { build, ORDERS, oneField } from '../roam/outlines/roads-lib.ts';

const json = (name: string) => JSON.parse(readFileSync(new URL(`../../apps/lab/src/roam/${name}`, import.meta.url), 'utf8'));
const data = json('roads.json') as Roads;
const record = json('seed2.json') as Recording;

describe('the roads map', () => {
  it('is what growing the plans alone gives today', () => {
    const { made: _made, worlds: _worlds, nodes, ...rest } = data;
    const fresh = build(record);
    const { nodes: freshNodes, ...freshRest } = fresh;
    expect(rest).toEqual(freshRest);
    expect(nodes.map((n) => ({ ...n, world: null }))).toEqual(freshNodes);
  }, 120_000);

  it('has six edits, 64 nodes, 192 edges and evolution road', () => {
    expect(data.edits.map((e) => e.mode)).toEqual([0, 3, 7, 12, 14, 15]);
    expect(data.nodes).toHaveLength(64);
    data.nodes.forEach((n, mask) => expect([n.mask, n.plan]).toEqual([mask, planAt(data, mask)]));
    expect(data.edges).toHaveLength(192);
    expect(data.evolved.planIds).toEqual([1, 156, 1655, 2834, 3051, 3363, 4682]);
    data.evolved.masks.forEach((mask, i) => expect(data.nodes[mask].plan).toEqual(record.plans[data.evolved.planIds[i]].slice(2)));
  });

  it('adds up', () => {
    const { roads, ring } = data;
    expect(roads).toMatchObject(countRoads(data.nodes.map((n) => data.bodies[n.body].viable)));
    expect(roads.clean + roads.crossing).toBe(720);
    expect(roads.depth.reduce((a, b) => a + b)).toBe(720);
    expect(ring.viable + ring.sterile + ring.neverStops).toBe(ring.bodies);
  });

  it('walks each longer road one field at a time through viable bodies', () => {
    expect(data.detours.shown.length).toBeLessThanOrEqual(6);
    for (const road of data.detours.shown) {
      const plans = road.steps.map((s) => planAt(data, s.mask, s.outside));
      expect(plans[0]).toEqual(data.nodes[0].plan);
      expect(plans.at(-1)).toEqual(data.nodes[63].plan);
      plans.slice(1).forEach((p, i) => expect(oneField(plans[i], p)).toBe(true));
      for (const s of road.steps) expect(data.bodies[s.body].viable).toBe(true);
      expect(road.extra).toBe(road.steps.length - 7);
    }
  });

  it('keeps every shown longer-road body viable under other orders of cell division', () => {
    const plans = new Map(data.detours.shown.flatMap((road) => road.steps.map((s) => {
      const plan = planAt(data, s.mask, s.outside);
      return [plan.join(), plan] as const;
    })));
    for (const plan of plans.values()) for (let seed = 1; seed <= ORDERS; seed++) {
      const f = alone({ start: 'grown-blocks', overrides: { maxBody: 32, seed } }, plan);
      expect([plan.join(), seed, f.released > 0 && f.settled && !f.capped]).toEqual([plan.join(), seed, true]);
    }
    expect(data.detours.found).toBeLessThanOrEqual(data.detours.foundOneOrder);
  }, 120_000);

  it('keeps world evidence to what was run', () => {
    const { tests, seeds } = data.worlds;
    expect(seeds).toEqual([101, 102, 103, 104]);
    expect(tests.length).toBeLessThanOrEqual(6);
    for (const t of tests) {
      for (const r of t.runs) expect(seeds).toContain(r.seed);
      if (t.mask !== null) expect(t.plan).toEqual(data.nodes[t.mask].plan);
    }
    for (const n of data.nodes) {
      const e = evidence(data, n.mask);
      if (e.world === 'this plan') expect(n.plan).toEqual(e.test!.plan);
      if (e.world === 'same working plan') expect(n.body).toBe(e.test!.body);
      if (e.world === 'not tested') expect(tests.some((t) => t.body === n.body)).toBe(false);
    }
  });
});
