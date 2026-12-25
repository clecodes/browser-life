import { describe, expect, it } from 'vitest';
import { KIND_PLAIN, PartsWorld, defaultPartsConfig, hash4, programFrom, type PartsConfig } from '../src/parts/kernel.ts';
import {
  CROP_H, CROP_W, FILM_FPS, FILM_SECONDS, FILM_TAIL, FirstPass, Replay, TILE_BYTES, TILE_OURS, chainFaults, chainPrint, defaultLongshotConfig,
  fingerprint, framesPerLink, hostConfig, lineReadout, makeHost, orderScore, packFrame, pickSurvivor, planFrames, seenOutline,
  shapeCells, shapeDistance, sideLines, stillLinks, takeShot, unpackFrame, walkBack, type Frame, type Link, type LongshotConfig,
} from '../src/longshot/kernel.ts';
import { FILM_H, FILM_W, PANEL_H, PANEL_SCALE, PANEL_SCALE_MIN, PANEL_W, filmScale, fitScale } from '../src/longshot/draw.ts';
import { PIN, PIN_SEED, PIN_STEPS } from '../src/longshot/pins.ts';

const cfgOf = (seed: number, steps: number, over: Partial<LongshotConfig> = {}): LongshotConfig => ({ ...defaultLongshotConfig(seed), steps, ...over });

/** The host built the way its own split test builds it (tools/parts/split.ts), with nothing of longshot's in the way. */
function bareHost(seed: number, scramble = false): PartsWorld {
  const cfg: PartsConfig = { ...defaultPartsConfig(seed), driftShare: 240 };
  cfg.noSweep = true;
  cfg.still = 12;
  if (scramble) cfg.scramble = true;
  const w = new PartsWorld(cfg);
  for (let i = 0; i < 60; i++) w.found(hash4(seed, i, 1, 90) % cfg.size, hash4(seed, i, 2, 90) % cfg.size, programFrom('<PPPP'));
  return w;
}
const oursIn = (f: Frame): number => {
  let n = 0;
  for (let j = 0; j < CROP_H; j++) for (let i = 0; i < 64; i++) if (f.tiles[(j * CROP_W + i) * TILE_BYTES + 1]! & TILE_OURS) n++;
  return n;
};

describe('longshot: the host is left as it was', () => {
  it("keeps the host's matter exact at every step for 2,000 steps on three seeds, and on the control arm", () => {
    for (const [seed, control, steps] of [[5, false, 2000], [6, false, 2000], [7, false, 2000], [5, true, 800]] as const) {
      const one = new FirstPass(cfgOf(seed, steps, { control }));
      for (let s = 0; s < steps; s++) {
        one.stepOnce(); // throws on a nonzero residual; read it here as well so the test does not lean on that
        expect(one.world.census().residual, `seed ${seed} step ${s}`).toBe(0);
      }
      one.close();
      expect(one.world.births).toBeGreaterThan(50);
    }
  });

  it('does not change the history by watching it: the same state as the bare host all the way through', () => {
    const watched = new FirstPass(cfgOf(5, 1000));
    const bare = bareHost(5);
    expect(fingerprint(watched.world)).toBe(fingerprint(bare));
    for (let s = 1; s <= 1000; s++) {
      watched.stepOnce();
      bare.stepOnce();
      if (s % 25 === 0) expect(fingerprint(watched.world), `step ${s}`).toBe(fingerprint(bare));
    }
    watched.close();
    expect(watched.world.digest()).toBe(bare.digest());
    const again = makeHost(cfgOf(5, 1000)), other = makeHost(cfgOf(6, 1000));
    for (let s = 0; s < 1000; s++) { again.stepOnce(); other.stepOnce(); }
    expect(fingerprint(again)).toBe(fingerprint(bare));
    expect(fingerprint(other)).not.toBe(fingerprint(bare));
  });

  it('hands a watcher a copy of the totals and never the world', () => {
    const seen: unknown[] = [];
    const plain = takeShot(cfgOf(6, 300), { keepFrames: false })!;
    const meddled = takeShot(cfgOf(6, 300), {
      keepFrames: false,
      watch: (c) => { seen.push(c); (c as unknown as Record<string, number>).reservoir = -5; (c as unknown as Record<string, number>).step = 99; },
    })!;
    expect(seen.length).toBe(301);
    expect(seen.every((c) => !(c instanceof PartsWorld) && !('stepOnce' in (c as object)) && !('cfg' in (c as object)))).toBe(true);
    expect(meddled.finalPrint).toBe(plain.finalPrint);
    expect(meddled.hostDigest).toBe(plain.hostDigest);
  });

  it('sees what the host digest does not: a program letter, a scent, a meal, a setting, the next id', () => {
    const w = makeHost(cfgOf(5, 300));
    for (let s = 0; s < 300; s++) w.stepOnce();
    const before = fingerprint(w), digest = w.digest();
    const b = w.bodies[0]!;
    b.program = Uint8Array.from(b.program, (op, i) => (i === 0 ? (op + 1) % 8 : op));
    expect(w.digest()).toBe(digest);
    expect(fingerprint(w)).not.toBe(before);
    b.program = Uint8Array.from(b.program, (op, i) => (i === 0 ? (op + 7) % 8 : op));
    expect(fingerprint(w)).toBe(before);
    w.scent[17] = w.scent[17]! + 1;
    expect(fingerprint(w)).not.toBe(before);
    w.scent[17] = w.scent[17]! - 1;
    b.intake[1] += 1;
    expect(fingerprint(w)).not.toBe(before);
    b.intake[1] -= 1;
    w.cfg.mut += 1;
    expect(fingerprint(w)).not.toBe(before);
    w.cfg.mut -= 1;
    const hidden = w as unknown as { nextId: number; byId: Map<number, unknown> };
    hidden.nextId += 1;
    expect(fingerprint(w)).not.toBe(before);
    hidden.nextId -= 1;
    expect(fingerprint(w)).toBe(before);
    hidden.byId.delete(b.id);
    expect(() => fingerprint(w)).toThrow(/id index/);
  });

  it('is still the host that was pinned: seed 5 at 3,000 steps, both arms', () => {
    for (const control of [false, true]) {
      const w = makeHost(cfgOf(PIN_SEED, PIN_STEPS, { control }));
      for (let s = 0; s < PIN_STEPS; s++) w.stepOnce();
      const pin = control ? PIN.control : PIN.main;
      expect(w.digest(), 'the Parts kernel no longer gives its old history').toBe(pin.hostDigest);
      expect(fingerprint(w)).toBe(pin.fingerprint);
    }
  });

  it('has one control setting, which adds the host scramble key and nothing else', () => {
    const main = hostConfig(cfgOf(5, 100)), control = hostConfig(cfgOf(5, 100, { control: true }));
    expect('scramble' in main).toBe(false);
    expect(control.scramble).toBe(true);
    const { scramble: _dropped, ...rest } = control;
    expect(rest).toEqual(main);
    // The default run starts as the host's split test starts, byte for byte, and the control is the same with scramble.
    const a = makeHost(cfgOf(6, 500)), b = bareHost(6), c = makeHost(cfgOf(6, 500, { control: true })), d = bareHost(6, true);
    for (let s = 0; s < 500; s++) { a.stepOnce(); b.stepOnce(); c.stepOnce(); d.stepOnce(); }
    expect(fingerprint(a)).toBe(fingerprint(b));
    expect(fingerprint(c)).toBe(fingerprint(d));
    expect(fingerprint(c)).not.toBe(fingerprint(a));
  });
});

describe('longshot: the ledger', () => {
  it('writes down each birth and each death at the step it happened, checked against who is there state by state', () => {
    const one = new FirstPass(cfgOf(7, 700));
    let here = new Set(one.world.bodies.map((b) => b.id));
    let births = 0, deaths = 0;
    for (let s = 0; s < 700; s++) {
      one.stepOnce();
      const now = new Set(one.world.bodies.map((b) => b.id));
      // Present in state s and gone in state s + 1: died in step s. New in state s + 1: born in step s, to a mother who was there.
      for (const id of here) if (!now.has(id)) { expect(one.ledger.died[id], `death of ${id}`).toBe(s); deaths++; }
      for (const id of now) if (!here.has(id)) {
        expect(one.ledger.born[id], `birth of ${id}`).toBe(s);
        expect(here.has(one.ledger.parent[id]!)).toBe(true);
        births++;
      }
      here = now;
    }
    one.close();
    expect(births).toBe(one.world.births);
    expect(deaths).toBe(one.world.deaths);
    expect(births).toBeGreaterThan(30);
    expect(deaths).toBeGreaterThan(30);
    for (const id of here) expect(one.ledger.died[id]).toBe(-1);
    expect(one.ledger.parent.length - 1).toBe(one.founders + one.world.births);
  });
});

describe('longshot: the followed line', () => {
  const cfg = cfgOf(6, 3000);
  const one = new FirstPass(cfg);
  one.run();
  const end = one.world.step;
  const survivor = pickSurvivor(one.world)!;
  const chain = walkBack(one.ledger, survivor.id, end);
  const per = framesPerLink(chain.length, cfg);

  it('picks the largest living body, the lowest id on a tie', () => {
    const most = Math.max(...one.world.bodies.map((b) => b.cells.length));
    expect(survivor.cells.length).toBe(most);
    expect(survivor.id).toBe(Math.min(...one.world.bodies.filter((b) => b.cells.length === most).map((b) => b.id)));
  });

  it('is one unbroken chain from a founder to a body alive at the end', () => {
    expect(chainFaults(chain, one.ledger, end)).toEqual([]);
    expect(chain.length).toBeGreaterThan(5);
    expect(chain[0]!.parent).toBe(0);
    expect(chain[chain.length - 1]!.id).toBe(survivor.id);
    for (let k = 1; k < chain.length; k++) {
      expect(chain[k]!.parent).toBe(chain[k - 1]!.id);
      expect(chain[k]!.from).toBe(chain[k]!.born + 1);
      expect(chain[k - 1]!.to).toBe(chain[k]!.born);
    }
    expect(chain[chain.length - 1]!.to).toBe(end);
  });

  it('notices a link taken out, a wrong mother, a dead end, and a handoff at the wrong state', () => {
    const faults = (c: Link[]) => chainFaults(c, one.ledger, end).length;
    expect(faults(chain.filter((_, k) => k !== 2))).toBeGreaterThan(0);
    expect(faults(chain.map((l, k) => (k === 3 ? { ...l, parent: l.parent + 1 } : l)))).toBeGreaterThan(0);
    const dead = one.ledger.died.findIndex((d, id) => id > 0 && d !== -1 && d < end - 10);
    expect(chainFaults(walkBack(one.ledger, dead, end), one.ledger, end).some((f) => f.includes('not alive at the end') || f.includes('died'))).toBe(true);
    // The turns still meet with no gap, but one state early: the mother's turn ends before her daughter is budded.
    const early = chain.map((l, k) => (k === 2 ? { ...l, to: l.to - 1 } : k === 3 ? { ...l, from: l.from - 1 } : l));
    expect(early[3]!.from).toBe(early[2]!.to + 1);
    expect(faults(early)).toBeGreaterThan(0);
    expect(faults(chain.map((l, k) => (k === chain.length - 1 ? { ...l, to: end - 1 } : l)))).toBeGreaterThan(0);
  });

  it('gives every link the same number of frames, in order, from its first state to its last', () => {
    const plan = planFrames(chain, per);
    expect(plan.length).toBe(per * chain.length);
    for (let i = 1; i < plan.length; i++) expect(plan[i]!.step).toBeGreaterThanOrEqual(plan[i - 1]!.step);
    chain.forEach((l, k) => {
      const mine = plan.filter((p) => p.link === k);
      expect(mine.length).toBe(per);
      expect(mine[0]!.step).toBe(l.from);
      expect(mine[per - 1]!.step).toBe(l.to);
      expect(mine.map((p) => p.last)).toEqual(mine.map((_, j) => j === per - 1));
    });
  });

  it('keeps the shot and its closing frames inside sixty seconds, and refuses a line too long to film', () => {
    expect(cfg.frameBudget + FILM_TAIL).toBe(FILM_FPS * FILM_SECONDS);
    expect(framesPerLink(112, cfg)).toBe(15);
    expect(112 * framesPerLink(112, cfg) + FILM_TAIL).toBeLessThanOrEqual(FILM_FPS * FILM_SECONDS);
    expect(framesPerLink(3, cfg)).toBe(cfg.framesPerLink);
    expect(framesPerLink(840, cfg)).toBe(2);
    expect(() => framesPerLink(841, cfg)).toThrow(/do not fit/);
    for (const links of [1, 7, 56, 57, 113, 400, 840]) expect(links * framesPerLink(links, cfg)).toBeLessThanOrEqual(cfg.frameBudget);
  });

  it('replays to the same fingerprint at every checkpoint, with the whole followed body in every frame', () => {
    const two = new Replay(cfg, chain, one.prints);
    let frames = 0;
    for (const p of planFrames(chain, per)) {
      const f = two.capture(p);
      frames++;
      expect(f.step).toBe(two.world.step);
      const body = two.world.bodies.find((b) => b.id === chain[p.link]!.id)!;
      expect(body, `link ${p.link} at ${p.step}`).toBeDefined();
      expect(f.cells).toBe(body.cells.length);
      expect(oursIn(f)).toBe(f.cells);
      expect(f.wide).toBeLessThanOrEqual(f.cells);
      expect(f.tall).toBeLessThanOrEqual(f.cells);
      expect(Math.abs(f.fx)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(f.fy)).toBeLessThanOrEqual(0.5);
      expect(f.tiles.length).toBe(CROP_W * CROP_H * TILE_BYTES);
      if (frames % 40 === 0) {
        const back = unpackFrame(packFrame(f));
        expect(back.tiles).toEqual(f.tiles);
        expect([back.step, back.link, back.cells, back.wide, back.tall]).toEqual([f.step, f.link, f.cells, f.wide, f.tall]);
      }
    }
    two.close(end);
    expect(frames).toBe(per * chain.length);
    expect(two.matched).toBe(one.prints.size);
    expect(two.matched).toBeGreaterThanOrEqual(7);
    expect(fingerprint(two.world)).toBe(fingerprint(one.world));
    expect(chainPrint(two.looks)).toBe(chainPrint(chain));
    for (const q of two.looks.slice(0, -1)) expect(q.adult).not.toBeNull();
    // Both ends are read in one state each: the outline, the cell count and the motors agree.
    const r = lineReadout(two.looks, sideLines(one.ledger, chain, end));
    for (const e of [r.founder, r.descendant]) {
      const cells = shapeCells(e.outline);
      expect(cells.length).toBe(e.cells);
      expect(cells.filter((c) => c.k !== 'p').length).toBe(e.motors);
    }
    expect(r.descendant.cells).toBe(survivor.cells.length);
    expect(r.compared).toBe(chain.length - 1);
  });

  it('refuses a replay of another seed, a moved fingerprint, and a first pass with no fingerprint at the end', () => {
    expect(() => new Replay(cfgOf(7, 3000), chain, one.prints)).toThrow(/differs from the first pass at step 0/);
    const moved = new Map(one.prints);
    moved.set(1000, 'not-a-fingerprint');
    expect(() => new Replay(cfg, chain, moved).advance(1500)).toThrow(/differs from the first pass at step 1000/);
    const startOnly = new Replay(cfg, chain.slice(0, 1).map((l) => ({ ...l, to: 10 })), new Map([[0, one.prints.get(0)!]]));
    startOnly.capture({ step: 10, link: 0, last: true });
    expect(() => startOnly.close(10)).toThrow(/no fingerprint at the start or at the end/);
  });

  it('refuses a frame of the wrong state, the wrong body, or out of turn', () => {
    const fresh = () => new Replay(cfg, chain, one.prints);
    const stale = fresh();
    stale.advance(10);
    expect(() => stale.capture({ step: 0, link: 0, last: false })).toThrow(/already at 10/);
    expect(() => fresh().capture({ step: chain[0]!.to + 1, link: 0, last: false })).toThrow(/outside the turn/);
    expect(() => fresh().capture({ step: chain[0]!.from, link: 0, last: true })).toThrow(/last frame/);
    expect(() => fresh().capture({ step: chain[1]!.from, link: 1, last: false })).toThrow(/filmed after link -1/);
    const skipped = fresh();
    skipped.capture({ step: chain[0]!.from, link: 0, last: false });
    expect(() => skipped.capture({ step: chain[1]!.from, link: 1, last: false })).toThrow(/left before its last frame/);
    const wrong = new Replay(cfg, chain.map((l, k) => (k === 1 ? { ...l, program: `${l.program}P` } : l)), one.prints);
    wrong.capture({ step: chain[0]!.to, link: 0, last: true });
    expect(() => wrong.capture({ step: chain[1]!.from, link: 1, last: false })).toThrow(/not the body the first pass wrote down/);
    const unfinished = fresh();
    unfinished.capture({ step: chain[0]!.to, link: 0, last: true });
    expect(() => unfinished.close(end)).toThrow(/never filmed/);
  });

  it('counts each line that branches off, and whether anything of it is alive at the end', () => {
    const sides = sideLines(one.ledger, chain, end);
    const on = new Set(chain.map((l) => l.id));
    const n = one.ledger.parent.length;
    const kids: number[][] = Array.from({ length: n }, () => []);
    for (let id = 1; id < n; id++) kids[one.ledger.parent[id]!]!.push(id);
    // The slow way: walk each sister's whole family.
    const family = (id: number): number[] => [id, ...kids[id]!.flatMap(family)];
    const want = [];
    for (let id = 1; id < n; id++) {
      if (!on.has(one.ledger.parent[id]!) || on.has(id)) continue;
      const all = family(id);
      const alive = all.some((q) => one.ledger.died[q] === -1);
      want.push({ link: chain.findIndex((l) => l.id === one.ledger.parent[id]), born: one.ledger.born[id]!, lastAlive: alive ? end : Math.max(...all.map((q) => one.ledger.died[q]!)), aliveAtEnd: alive });
    }
    expect(sides).toEqual(want);
    expect(sides.length).toBeGreaterThan(10);
    expect(sides.filter((s) => !s.aliveAtEnd).length).toBeGreaterThan(sides.length / 2);
  });

  it('runs both passes in one call and reads the line out', () => {
    const shot = takeShot(cfgOf(6, 1000))!;
    expect(shot.frames.length).toBe(shot.per * shot.chain.length);
    expect(shot.compared).toBe(shot.prints.size);
    expect(shot.readout.links).toBe(shot.chain.length);
    expect(shot.readout.founder.program).toBe('<PPPP');
    expect(shot.readout).toEqual(lineReadout(shot.looks, shot.sides));
    expect(shot.extent[0]).toBe(Math.max(...shot.frames.map((f) => f.wide)));
    expect(shot.extent[1]).toBe(Math.max(...shot.frames.map((f) => f.tall)));
    const control = takeShot(cfgOf(6, 1000, { control: true }), { keepFrames: false })!;
    expect(control.frames.length).toBe(0);
    expect(control.finalPrint).not.toBe(shot.finalPrint);
  });
});

describe('longshot: the window and the zoom rule', () => {
  /** A founder made into a straight body of `n` cells by hand, to ask whether the camera can hold the largest body there can be. */
  const stretched = (n: number, dx: number, dy: number): Frame => {
    const cfg = cfgOf(5, 10, { founders: 1 });
    const one = new FirstPass(cfg);
    const chain = walkBack(one.ledger, 1, 0);
    const two = new Replay(cfg, chain, one.prints);
    const w = two.world, b = w.bodies[0]!, s = w.cfg.size;
    const x0 = b.cells[0]! % s, y0 = Math.floor(b.cells[0]! / s);
    for (let i = 1; i < n; i++) { const t = w.tile(x0 + i * dx, y0 + i * dy); b.cells.push(t); b.kinds.push(KIND_PLAIN); w.owner[t] = b.id; w.kind[t] = KIND_PLAIN; }
    return two.capture({ step: 0, link: 0, last: true });
  };

  it('holds a body of 32 cells in a line, the most the host allows, down or across, and says so when a body cannot fit', () => {
    expect(defaultPartsConfig().maxCells).toBe(32);
    const down = stretched(32, 0, -1), across = stretched(32, 1, 0);
    expect([down.cells, down.wide, down.tall, oursIn(down)]).toEqual([32, 1, 32, 32]);
    expect([across.cells, across.wide, across.tall, oursIn(across)]).toEqual([32, 32, 1, 32]);
    expect(() => stretched(41, 0, 1)).toThrow(/does not fit the window/);
  });

  it('draws at one scale that shows the whole body with the window covering the picture', () => {
    expect(filmScale(1, 5)).toBe(40);
    expect(filmScale(3, 15)).toBe(40);
    for (const [wide, tall] of [[1, 32], [32, 1], [32, 32], [6, 20], [12, 12]] as const) {
      const s = filmScale(wide, tall);
      expect(wide * s).toBeLessThanOrEqual(FILM_W);
      expect(tall * s).toBeLessThanOrEqual(FILM_H);
      // The window reaches past the picture's edges by a tile, with the camera half a tile off.
      expect((CROP_W - 3) * s).toBeGreaterThanOrEqual(FILM_W);
      expect((CROP_H - 3) * s).toBeGreaterThanOrEqual(FILM_H);
    }
    for (const [wide, tall] of [[1, 5], [1, 32], [32, 1], [9, 14]] as const) {
      const s = fitScale(PANEL_SCALE, PANEL_SCALE_MIN, PANEL_W, PANEL_H, wide, tall);
      expect(wide * s).toBeLessThanOrEqual(PANEL_W);
      expect(tall * s).toBeLessThanOrEqual(PANEL_H);
    }
    expect(fitScale(PANEL_SCALE, PANEL_SCALE_MIN, PANEL_W, PANEL_H, 1, 9)).toBe(PANEL_SCALE);
  });
});

describe('longshot: outlines and the ordering stand-in', () => {
  const wall = (n: number) => Array.from({ length: n }, (_, i) => `0,${-i}p`).sort().join(' ');

  it('compares outlines as they look, wherever their first cell was', () => {
    expect(seenOutline('0,0p 1,0p')).toBe(seenOutline('-1,0p 0,0p'));
    expect(shapeDistance('0,0p 1,0p', '-1,0p 0,0p')).toBe(0);
    expect(shapeDistance(wall(5), '0,0p 0,1p 0,2p 0,3p 0,4p')).toBe(0);
    expect(shapeDistance(wall(5), wall(5))).toBe(0);
    expect(shapeDistance(wall(5), wall(7))).toBe(2);
    expect(shapeDistance('0,0p 1,0m', '0,0p 1,0p')).toBe(2);
    // Facing is kept: a body lying along the current is not the same as one standing across it.
    expect(shapeDistance('0,0p 1,0p 2,0p', '0,0p 0,1p 0,2p')).toBe(4);
    expect(seenOutline(wall(3))).toBe('0,0p 0,1p 0,2p');
  });

  it('scores a line that changes step by step as orderable, and a line that never changes as chance', () => {
    const up = orderScore([2, 3, 4, 5, 6, 7, 8, 9].map(wall));
    expect(up.score).toBe(1);
    expect(up.distinct).toBe(8);
    expect(up.chance).toBeGreaterThan(0.15);
    expect(up.chance).toBeLessThan(0.3);
    const flat = orderScore(Array.from({ length: 8 }, () => wall(5)));
    expect(flat.score).toBeCloseTo(flat.chance, 10);
    expect(flat.distinct).toBe(1);
    expect(orderScore([wall(2)])).toEqual({ score: 0, chance: 0, distinct: 1 });
    expect(orderScore([wall(2), wall(3)]).score).toBe(1);
  });

  it('spaces the stills evenly and never shows a body twice', () => {
    expect(stillLinks(71)).toEqual([0, 10, 20, 30, 40, 50, 60, 70]);
    expect(stillLinks(8)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(stillLinks(3)).toEqual([0, 1, 2]);
    expect(stillLinks(1)).toEqual([0]);
    for (const n of [2, 5, 9, 33, 112]) { const s = stillLinks(n); expect(new Set(s).size).toBe(s.length); expect(s[0]).toBe(0); expect(s[s.length - 1]).toBe(n - 1); }
  });
});
