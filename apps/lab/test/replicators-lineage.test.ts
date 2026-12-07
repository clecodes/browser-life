// The observer-side views (family colours, rivers, race, close-up) must never change a run.
import { describe, expect, it } from 'vitest';
import { Genealogy, River } from '../src/replicators/lineage.ts';
import { loadSim } from '../src/replicators/registry.ts';

describe('replicator lineage views', () => {
  it('a new family takes a colour near its parent and the river fills its box', () => {
    const tree = new Genealogy();
    const a = tree.node(11, null, 0), b = tree.node(22, 11, 5), c = tree.node(33, 22, 9);
    expect([tree.parent[a], tree.parent[b], tree.parent[c]]).toEqual([-1, a, b]);
    expect(tree.node(22, 99, 50)).toBe(b); // a known family keeps its first parent
    expect(new Set(tree.rgb).size).toBe(3);
    const river = new River();
    river.push(0, new Map([[a, 10]])); river.push(10, new Map([[a, 4], [b, 4], [c, 2]]));
    const out = new Uint8ClampedArray(8 * 6 * 4);
    river.draw(out, 8, 0, 0, 8, 6, tree, 10);
    for (let i = 0; i < 8 * 6; i++) expect(out[i * 4 + 3]).toBe(255);
    const at = (x: number, y: number) => (out[(y * 8 + x) * 4] << 16) | (out[(y * 8 + x) * 4 + 1] << 8) | out[(y * 8 + x) * 4 + 2];
    expect(at(0, 3)).toBe(tree.rgb[a]);
    expect(at(7, 0)).toBe(tree.rgb[a]); // the parent's band wraps its descendants
    expect(at(7, 3)).not.toBe(tree.rgb[a]);
  });

  for (const key of ['builders', 'clay'] as const) {
    it(`${key}: reading the family view leaves the digest unchanged, and counts match the census`, async () => {
      const def = await loadSim(key);
      const plain = def.create(3, 'evolve'), watched = def.create(3, 'evolve');
      const out = new Uint8ClampedArray(watched.w * watched.h * 4);
      for (let s = 0; s < 1500; s++) {
        plain.step(); watched.step();
        if (s % 100 === 0) { watched.lineage!.counts(); watched.lineage!.traitBins(); watched.lineage!.render(out); }
      }
      expect(watched.digest()).toBe(plain.digest());
      const counts = watched.lineage!.counts(), bins = watched.lineage!.traitBins();
      const total = [...counts.values()].reduce((s, v) => s + v, 0);
      expect(total).toBeGreaterThan(0);
      expect(bins.reduce((s, v) => s + v, 0)).toBe(total);
      expect(bins.length).toBe(def.headline!.bins.length);
      expect(watched.lineage!.traitMean()).toBeGreaterThanOrEqual(0);
      for (const id of counts.keys()) expect(id).toBeGreaterThanOrEqual(0);
      expect(watched.lineage!.tree.size).toBeGreaterThan(1); // copying mistakes made new families
    });

    it(`${key}: the race starts half and half and keeps matter`, async () => {
      const def = await loadSim(key);
      const src = def.create(2, 'evolve');
      for (let s = 0; s < 800; s++) src.step();
      const race = def.race!(src, 2)!, start = race.conserved();
      const share0 = race.census().evolvedShare;
      expect(share0).toBeGreaterThan(0.3); expect(share0).toBeLessThan(0.7);
      const out = new Uint8ClampedArray(race.w * race.h * 4);
      for (let s = 0; s < 300; s++) { race.step(); if (s % 100 === 0) race.render(out); }
      expect(race.conserved()).toBe(start);
    });
  }

  it('strands: the close-up leaves the digest unchanged', async () => {
    const def = await loadSim('strands');
    const plain = def.create(1, 'evolve'), watched = def.create(1, 'evolve');
    const view = def.closeup!(watched, def.create(1, 'evolve'));
    const out = new Uint8ClampedArray(view.w * view.h * 4);
    for (let s = 0; s < 400; s++) { plain.step(); watched.step(); if (s % 7 === 0) view.render(out); }
    expect(watched.digest()).toBe(plain.digest());
  });
});
