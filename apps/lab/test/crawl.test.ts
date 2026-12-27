import { describe, expect, it } from 'vitest';
import { Body, cloneGenome, copyError, CrawlWorld, defaultCrawlConfig, founderGenome, type Genome, MAX_SPRINGS, ON, rng, SPRING, TOUCH } from '../src/crawl/kernel.ts';

const c = defaultCrawlConfig();
const travel = (g: Genome, steps: number, ground = true, at = 0) => {
  const b = new Body(cloneGenome(g), at);
  const from = b.middle();
  for (let t = 0; t < steps; t++) b.move(c, ground);
  return b.middle() - from;
};
const mirror = (g: Genome): Genome => { const m = cloneGenome(g); for (const p of m.points) p[0] = -p[0]; return m; };
/** A few hundred random wired bodies. */
const mutants = (n: number, errors: number): Genome[] => {
  const r = rng(99);
  return Array.from({ length: n }, () => { const g = founderGenome(); for (let k = 0; k < errors; k++) copyError(g, r, c.maxPoints); return g; });
};

describe('crawl physics', () => {
  it('the founder does not travel', () => {
    expect(founderGenome().wires).toEqual([]);
    expect(Math.abs(travel(founderGenome(), 50_000))).toBeLessThan(1e-6);
  });

  it('no body can move its own centre without the ground', () => {
    for (const g of mutants(60, 12)) expect(Math.abs(travel(g, 5000, false))).toBeLessThan(1e-9);
  });

  it('a body and its mirror image travel the same distance in opposite directions', () => {
    let moved = 0;
    for (const g of mutants(60, 12)) {
      const d = travel(g, 1500);
      if (Math.abs(d) > 0.2) moved++;
      expect(travel(mirror(g), 1500)).toBeCloseTo(-d, 4);
    }
    expect(moved).toBeGreaterThan(3); // or this shows nothing
  });

  it('no body gains energy or keeps travelling without wires, however it is built', () => {
    for (const g of mutants(250, 60)) {
      g.wires = [];
      for (let p = 0; p < g.points.length; p++) expect(g.springs.filter((s) => s[0] === p || s[1] === p).length).toBeLessThanOrEqual(6);
      const b = new Body(g, 1);
      const energy = () => {
        let e = 0;
        for (let i = 0; i < b.n; i++) e += (b.vx[i] ** 2 + b.vy[i] ** 2) / 2 + c.gravity * b.y[i];
        for (let s = 0; s < b.m; s++) e += (c.stiff * (Math.hypot(b.x[b.a[s]] - b.x[b.b[s]], b.y[b.a[s]] - b.y[b.b[s]]) - b.rest[s]) ** 2) / 2;
        return e;
      };
      const start = energy();
      for (let t = 0; t < 3000; t++) { b.move(c); if (t % 10 === 0) expect(energy()).toBeLessThan(start * 1.05 + 0.02); }
      const from = b.middle();
      for (let t = 0; t < 3000; t++) b.move(c);
      expect(Math.abs(b.middle() - from)).toBeLessThan(0.05);
      expect(b.effort).toBe(0);
    }
  });

  it('a wheel at the spring limit settles, and one well past it is the fault the limit is there for', () => {
    const late = (rim: number) => {
      const g: Genome = { points: [[0, 0]], springs: [], wires: [] };
      for (let k = 0; k < rim; k++) {
        g.points.push([Math.cos((2 * Math.PI * k) / rim), Math.sin((2 * Math.PI * k) / rim)]);
        g.springs.push([0, k + 1, 15]);
      }
      const b = new Body(g, 0);
      b.vx[0] = 0.01;
      let most = 0;
      for (let t = 0; t < 4000; t++) { b.move(c, false); if (t > 3000) for (let i = 0; i < b.n; i++) most = Math.max(most, Math.abs(b.vx[i]), Math.abs(b.vy[i])); }
      return most;
    };
    expect(late(MAX_SPRINGS)).toBeLessThan(1e-3);
    expect(late(40) < 0.01).toBe(false); // blows up, to NaN
  });

  it('stays finite and above the ground however it is wired', () => {
    for (const g of mutants(80, 30)) {
      const b = new Body(g, 0);
      for (let t = 0; t < 5000; t++) b.move(c);
      for (let i = 0; i < b.n; i++) { expect(Number.isFinite(b.x[i])).toBe(true); expect(b.y[i]).toBeGreaterThan(-1e-9); expect(b.y[i]).toBeLessThan(40); }
    }
  });
});

describe('crawl genomes', () => {
  it('copy errors leave every spring and wire pointing at something', () => {
    const r = rng(5);
    const g = founderGenome();
    for (let k = 0; k < 20_000; k++) {
      copyError(g, r, 12);
      expect(g.points.length).toBeGreaterThanOrEqual(3);
      expect(g.points.length).toBeLessThanOrEqual(12);
      for (const s of g.springs) expect(s[0] !== s[1] && s[0] < g.points.length && s[1] < g.points.length).toBe(true);
      const reach = new Set([0]);
      for (const p of reach) for (const s of g.springs) { if (s[0] === p) reach.add(s[1]); if (s[1] === p) reach.add(s[0]); }
      expect(reach.size).toBe(g.points.length); // one piece
      for (const w of g.wires) {
        expect(w.to < g.springs.length).toBe(true);
        expect(w.from < (w.kind === ON ? 1 : w.kind === TOUCH ? g.points.length : g.springs.length)).toBe(true);
        expect([ON, TOUCH, SPRING]).toContain(w.kind);
      }
    }
  });
});

describe('crawl world', () => {
  it('counts every unit of matter, is one history per seed, and births carry nobody anywhere', () => {
    const run = (seed: number) => {
      const w = new CrawlWorld({ seed, hazard: 0.0002 });
      const known = new Map(w.bodies.map((b) => [b.id, b]));
      for (let t = 0; t < 12_000; t++) {
        w.stepOnce();
        for (const b of w.bodies) if (!known.has(b.id)) { known.set(b.id, b); expect(Math.abs(b.x0 - known.get(b.mother)!.middle())).toBeLessThan(1e-9); }
        if (t % 50 === 0) expect(w.census().residual).toBe(0);
      }
      expect(w.births).toBeGreaterThan(0);
      expect(w.deaths).toBeGreaterThan(0);
      return JSON.stringify([w.census(), w.bodies.map((b) => [b.id, b.store, b.middle()])]);
    };
    const one = run(3);
    expect(run(3)).toBe(one);
    expect(run(4)).not.toBe(one);
  });

  it('three bodies on one spot get equal turns at the food', () => {
    const won = [0, 0, 0];
    for (let seed = 1; seed <= 600; seed++) {
      const w = new CrawlWorld({ seed, founders: 60, rain: 0 });
      const three = w.bodies.slice(20, 23);
      const at = w.binOf(three[0].x[0]);
      for (const b of three) { b.x.set(three[0].x); b.y.fill(0); }
      w.food[at] = 1; w.reservoir--;
      const had = three.map((b) => b.store);
      w.stepOnce();
      three.forEach((b, i) => { if (b.store > had[i]) won[i]++; });
    }
    expect(won[0] + won[1] + won[2]).toBeGreaterThan(400);
    for (const n of won) expect(n).toBeGreaterThan(110);
  });

  it('refuses settings that would break the accounts', () => {
    for (const bad of [{ rot: 0 }, { rain: NaN }, { matter: 2 ** 33 }, { stiff: 0.5 }, { squeeze: 1 }]) expect(() => new CrawlWorld(bad)).toThrow();
  });

  it('gives the same food and the same life across the seam as anywhere else', () => {
    const w = new CrawlWorld({ founders: 1 });
    expect(w.binOf(-0.1)).toBe(w.bins - 1);
    expect(w.binOf(w.cfg.width + 0.1)).toBe(0);
    expect(w.binOf(-1e-18)).toBe(w.bins - 1);
    const g = mutants(1, 12)[0];
    expect(travel(g, 2000, true, w.cfg.width)).toBeCloseTo(travel(g, 2000, true, 0), 4);
  });
});
