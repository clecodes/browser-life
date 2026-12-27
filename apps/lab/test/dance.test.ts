import { describe, expect, it } from 'vitest';
import { beatOf, COS16, DANCE, DanceWorld, defaultDanceConfig, FOLLOW, founderDance, hash, motionCell, SIN16, tracePath, UNIT, WATCH } from '../src/dance/kernel.ts';
import { apart, Figures, figureOf, isRing, lookAt, longAxis, width } from '../src/dance/measure.ts';

const run = (w: DanceWorld, steps: number) => { for (let t = 0; t < steps; t++) w.stepOnce(); return w; };
/** A meadow of two perches, each in view of the other: a teacher flying `dance` and a newcomer. */
const pair = (dance: number[], over = {}) => {
  const w = new DanceWorld({ cols: 2, rows: 1, turnover: 1_000_000, ...over });
  w.flyers[0]!.dance = [...dance];
  run(w, 4 * 48 * 4); // let the teacher settle into its figure
  w.retire(1);
  return w;
};
const dash = Array.from({ length: 48 }, (_, k) => beatOf(k % 12 < 6 ? 0 : 8, 3));

describe('dance: the accounts', () => {
  it('glow adds up at every step for 2,000 steps on three seeds', () => {
    for (const seed of [1, 2, 3]) {
      const w = new DanceWorld({ seed });
      const total = w.census().total;
      expect(total).toBe(64 * (16_000 + 384));
      for (let t = 0; t < 2000; t++) {
        w.stepOnce();
        const s = w.census();
        expect(s.residual).toBe(0);
        expect(s.total).toBe(total);
        expect(s.flyers + s.trail + s.dark).toBe(total);
      }
      expect(w.births).toBe(31);
      expect(w.learned).toBeGreaterThan(10);
    }
  });

  it('glow adds up when flyers run out of it, and a dark flyer leaves no trail', () => {
    const w = new DanceWorld({ seed: 4, birthGlow: 300, turnover: 40 });
    let sawDark = false;
    for (let t = 0; t < 3000; t++) {
      w.stepOnce();
      const s = w.census();
      expect(s.residual).toBe(0);
      if (s.lit < 64) sawDark = true;
    }
    expect(sawDark).toBe(true);
    const dark = w.flyers.findIndex((f) => f.glow === 0 && f.age > 200);
    expect(dark).toBeGreaterThanOrEqual(0);
    expect(w.shed(0, dark)).toBe(-1);
  });

  it('the trail the snapshot carries is the trail on the meadow', () => {
    const w = run(new DanceWorld({ seed: 2 }), 1500);
    const s = w.snapshot();
    const counted = new Uint32Array(w.field.length);
    for (const cell of s.ring) if (cell >= 0) counted[cell]!++;
    expect(Array.from(counted)).toEqual(Array.from(w.field));
    expect(s.ring.filter((cell) => cell >= 0).length).toBe(w.census().trail);
  });
});

describe('dance: the accounts at the edges', () => {
  it('more than 65,535 units can lie on one spot', () => {
    const w = new DanceWorld({ cols: 1, rows: 1, turnover: 1_000_000, trail: 70_000, birthGlow: 100_000 });
    w.flyers[0]!.dance = new Array<number>(48).fill(0); // it sits on its perch and sheds where it sits
    run(w, 69_000);
    const s = w.census();
    expect(w.field.reduce((m, v) => Math.max(m, v), 0)).toBe(69_000);
    expect(s.trail).toBe(69_000);
    expect(s.residual).toBe(0);
    run(w, 2000);
    expect(w.census()).toMatchObject({ trail: 70_000, residual: 0 });
  });

  it('restore refuses a snapshot that does not add up', () => {
    const good = () => JSON.parse(JSON.stringify(run(new DanceWorld({ seed: 2 }), 300).snapshot()));
    expect(() => DanceWorld.restore(good())).not.toThrow();
    const cases: ((s: ReturnType<typeof good>) => void)[] = [
      (s) => { s.ring[5] = 2 ** 30; }, // a shed unit off the meadow
      (s) => { s.ring[s.ring.length - 1] = 7; }, // a shed unit in a slot no step has written yet
      (s) => { s.ring[5] = -1; }, // a shed unit gone missing
      (s) => { s.dark += 1; },
      (s) => { s.total += 1; },
      (s) => { s.flyers[0].glow -= 1; },
    ];
    for (const spoil of cases) { const s = good(); spoil(s); expect(() => DanceWorld.restore(s)).toThrow(); }
  });
});

describe('dance: one seed, one history', () => {
  it('the same seed gives the same digest and another seed another', () => {
    const a = run(new DanceWorld({ seed: 7 }), 3000), b = run(new DanceWorld({ seed: 7 }), 3000), c = run(new DanceWorld({ seed: 8 }), 3000);
    expect(a.digest()).toBe(b.digest());
    expect(a.digest()).not.toBe(c.digest());
  });

  it('snapshot, restore and run equals run', () => {
    const a = run(new DanceWorld({ seed: 3 }), 1777);
    // Through text, as a film does it. Newcomers are watching and following at this moment.
    expect(a.flyers.some((f) => f.mode === WATCH) && a.flyers.some((f) => f.mode === FOLLOW)).toBe(true);
    const b = DanceWorld.restore(JSON.parse(JSON.stringify(a.snapshot())));
    expect(b.digest()).toBe(a.digest());
    run(a, 2500); run(b, 2500);
    expect(b.digest()).toBe(a.digest());
    expect(b.census()).toEqual(a.census());
  });

  it('a snapshot taken when a dance is learned or a teacher chosen replays', () => {
    const a = new DanceWorld({ seed: 6 });
    const taken: ReturnType<DanceWorld['snapshot']>[] = [];
    a.onLearned = () => { if (taken.length === 0) taken.push(a.snapshot()); };
    a.onChose = (_p, _t, seen) => { expect(seen.length).toBeGreaterThan(0); if (taken.length === 1) taken.push(a.snapshot()); };
    run(a, 3000);
    expect(taken.length).toBe(2);
    for (const snap of taken) {
      const b = DanceWorld.restore(snap);
      run(b, 3000 - b.step);
      expect(b.digest()).toBe(a.digest());
    }
    // Listening changes nothing.
    expect(run(new DanceWorld({ seed: 6 }), 3000).digest()).toBe(a.digest());
  });

  it('the control is one setting, and naming it false changes nothing', () => {
    expect(defaultDanceConfig().control).toBe(false);
    const plain = run(new DanceWorld({ seed: 5 }), 4000), named = run(new DanceWorld({ seed: 5, control: false }), 4000), control = run(new DanceWorld({ seed: 5, control: true }), 4000);
    expect(named.digest()).toBe(plain.digest());
    expect(control.digest()).not.toBe(plain.digest());
    // The control changes who is followed, not who retires or when.
    expect(control.births).toBe(plain.births);
    expect(control.flyers.map((f) => f.age)).toEqual(plain.flyers.map((f) => f.age));
  });

  it('the direction table is the rounded cosine, and the hash depends on all four of its keys', () => {
    for (let k = 0; k < 16; k++) {
      expect(COS16[k]).toBe(Math.round(256 * Math.cos((k * Math.PI) / 8)) + 0);
      expect(SIN16[k]).toBe(Math.round(256 * Math.sin((k * Math.PI) / 8)) + 0);
    }
    const h = hash(1, 2, 3, 4);
    expect(hash(1, 2, 3, 4)).toBe(h);
    for (const other of [hash(9, 2, 3, 4), hash(1, 9, 3, 4), hash(1, 2, 9, 4), hash(1, 2, 3, 9)]) expect(other).not.toBe(h);
    const picks = new Set(Array.from({ length: 2000 }, (_, k) => hash(1, k * 64, 0, 0) % 64));
    expect(picks.size).toBe(64);
  });
});

describe('dance: flight', () => {
  const c = defaultDanceConfig();

  it('the founder traces a closed circle round its perch', () => {
    const p = tracePath(c, founderDance());
    expect(p.x.length).toBe(192);
    const r = p.x.map((x, k) => Math.hypot(x, p.y[k]!) / UNIT);
    expect(Math.min(...r)).toBeGreaterThan(10);
    expect(Math.max(...r)).toBeLessThan(13);
    // Flown again from where it ended, it is in the same place a round later.
    const again = tracePath(c, founderDance(), 7);
    expect(again).toEqual(p);
    expect(width(figureOf(c, founderDance()))).toBeGreaterThan(20);
  });

  it('a flyer that does not push comes to rest on its perch, from either side alike', () => {
    for (const sign of [1, -1]) {
      const w = new DanceWorld({ cols: 1, rows: 1, turnover: 1_000_000 });
      const f = w.flyers[0]!;
      f.dance = new Array<number>(48).fill(0); f.x = sign * 3000; f.y = sign * -2000;
      run(w, 2000);
      expect(Math.abs(f.x)).toBeLessThan(UNIT);
      expect(Math.abs(f.y)).toBeLessThan(UNIT);
    }
    const a = new DanceWorld({ cols: 1, rows: 1, turnover: 1_000_000 }), b = new DanceWorld({ cols: 1, rows: 1, turnover: 1_000_000 });
    a.flyers[0]!.dance = dash; b.flyers[0]!.dance = dash.map((act) => beatOf((act & 15) + 8, act >> 4));
    run(a, 500); run(b, 500);
    expect(Math.abs(a.flyers[0]!.x)).toBeGreaterThan(UNIT);
    expect(b.flyers[0]!.x).toBe(-a.flyers[0]!.x); // a mirrored dance is the mirrored flight
  });

  it('the eye sorts moves into 16 directions and 4 speeds', () => {
    expect(motionCell(1, 0)).toBe(0);
    expect(motionCell(0, 2)).toBe(4 * 4 + 1);
    expect(motionCell(-3, 0)).toBe(8 * 4 + 2);
    expect(motionCell(4, 4)).toBe(2 * 4 + 3);
    expect(motionCell(2, 1) >> 2).toBe(1);
    expect(new Set([[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]].map(([x, y]) => motionCell(x!, y!) >> 2)).size).toBe(16);
  });
});

describe('dance: watching and learning', () => {
  it('a newcomer watches, follows, and ends up near its teacher\'s figure, not the plain circle', () => {
    const w = pair(dash);
    const pupil = () => w.flyers[1]!;
    expect(pupil().mode).toBe(WATCH);
    run(w, 48 * 4);
    expect(pupil().mode).toBe(FOLLOW);
    expect(pupil().teacher).toBe(0);
    run(w, 96 * 4);
    expect(pupil().mode).toBe(DANCE);
    expect(w.learned).toBe(1);
    const c = w.cfg, learnt = figureOf(c, pupil().dance), taught = figureOf(c, dash), circle = figureOf(c, founderDance());
    expect(apart(learnt, taught)).toBeLessThan(2.5);
    expect(apart(learnt, circle)).toBeGreaterThan(apart(learnt, taught) * 2);
    expect(pupil().gen).toBe(1);
    expect(pupil().root).toBe(0);
    // A pupil of that pupil is on the same line, one hand-over on.
    w.retire(0);
    run(w, 150 * 4);
    expect(w.flyers[0]).toMatchObject({ mode: DANCE, root: 0, gen: 2, teacher: 1 });
  });

  it('learning reads only the glimpses: a teacher whose beats are rewritten to the same flight teaches the same dance', () => {
    // Push 0 ignores the heading, so these two teachers fly identically but their beat lists differ.
    const still = (head: number) => Array.from({ length: 48 }, (_, k) => (k % 4 === 3 ? beatOf(head, 0) : beatOf(k, 2)));
    const a = pair(still(0)), b = pair(still(5));
    run(a, 150 * 4); run(b, 150 * 4);
    expect(a.flyers[0]!.dance).not.toEqual(b.flyers[0]!.dance);
    expect(a.flyers[1]!.mode).toBe(DANCE);
    expect(b.flyers[1]!.dance).toEqual(a.flyers[1]!.dance);
  });

  it('a newcomer with nobody moving in view goes on watching', () => {
    const w = pair(new Array<number>(48).fill(0));
    run(w, 400 * 4);
    expect(w.flyers[1]!.mode).toBe(WATCH);
    expect(w.learned).toBe(0);
  });

  it('a flyer that has gone dark is not seen', () => {
    const w = pair(dash);
    w.dark += w.flyers[0]!.glow; w.flyers[0]!.glow = 0;
    run(w, 400 * 4);
    expect(w.flyers[1]!.mode).toBe(WATCH);
    expect(w.census().residual).toBe(0);
  });

  it('a flyer too far away is not seen', () => {
    const w = pair(dash, { spacing: 128 });
    run(w, 400 * 4);
    expect(w.flyers[1]!.mode).toBe(WATCH);
  });

  it('a newcomer whose teacher leaves sits down and looks again', () => {
    const w = pair(dash);
    run(w, 60 * 4);
    expect(w.flyers[1]!.mode).toBe(FOLLOW);
    w.retire(0);
    expect(w.flyers[1]!.mode).toBe(WATCH);
    expect(w.restarts).toBe(1);
    expect(w.census().residual).toBe(0);
  });

  it('a glowing flyer in the line of sight hides the one behind it; a dark one does not', () => {
    // Three perches in a row. The middle flyer sits still between the watcher and a far one that dashes along the row.
    const line = Array.from({ length: 48 }, (_, k) => beatOf(k % 12 < 6 ? 0 : 8, 1));
    const seenWith = (middleGlows: boolean) => {
      const w = new DanceWorld({ cols: 3, rows: 1, spacing: 24, turnover: 1_000_000 });
      w.flyers[0]!.dance = new Array<number>(48).fill(0);
      w.flyers[1]!.dance = new Array<number>(48).fill(0);
      w.flyers[2]!.dance = line;
      if (!middleGlows) { w.dark += w.flyers[1]!.glow; w.flyers[1]!.glow = 0; }
      run(w, 4 * 48 * 4);
      w.retire(0);
      run(w, 60 * 4);
      expect(w.census().residual).toBe(0);
      return w.flyers[0]!.mode;
    };
    expect(seenWith(false)).toBe(FOLLOW);
    expect(seenWith(true)).toBe(WATCH);
  });

  it('the eye is caught by the odd one out; the control is not', () => {
    // A meadow of circles with one dash. Newcomers next to the dash follow it; in the control most do not.
    const followers = (control: boolean) => {
      let n = 0;
      for (const seed of [11, 12, 13, 14, 15, 16]) {
        const w = new DanceWorld({ seed, control, turnover: 1_000_000 });
        w.flyers[27]!.dance = [...dash];
        run(w, 4 * 48 * 4);
        w.retire(28);
        run(w, 50 * 4);
        if (w.flyers[28]!.teacher === 27) n++;
      }
      return n;
    };
    expect(followers(false)).toBe(6);
    expect(followers(true)).toBeLessThan(4);
  });
});

describe('dance: the measures', () => {
  it('a figure is no distance from itself, whichever beat it starts on, and far from a different one', () => {
    const c = defaultDanceConfig();
    const circle = figureOf(c, founderDance()), late = figureOf(c, founderDance().map((_, k) => beatOf(k + 5, 2))), line = figureOf(c, dash);
    expect(apart(circle, circle)).toBe(0);
    expect(apart(circle, late)).toBeLessThan(0.5);
    expect(apart(circle, line)).toBeGreaterThan(4);
  });

  it('the plain circle is a ring and a dash is not; a dash has a long axis', () => {
    const c = defaultDanceConfig();
    expect(isRing(figureOf(c, founderDance()))).toBe(true);
    const line = figureOf(c, dash);
    expect(isRing(line)).toBe(false);
    expect(longAxis(line).long).toBeGreaterThan(5);
    expect(Math.min(longAxis(line).angle, 180 - longAxis(line).angle)).toBeLessThan(5); // east-west
    const north = figureOf(c, dash.map((act) => beatOf((act & 15) + 4, act >> 4)));
    expect(Math.abs(longAxis(north).angle - 90)).toBeLessThan(5);
  });

  it('a fresh meadow is one style, the plain circle', () => {
    const w = run(new DanceWorld({ seed: 1 }), 60);
    const { look } = lookAt(w, new Figures(w.cfg), null);
    expect(look).toMatchObject({ dancers: 64, fromCircle: 0, neighbours: 0, strangers: 0, styles: 1, largest: 64, lines: 64, unknownLine: 0, fresh: null, rings: 64, restAxis: null, sameKindNeighbours: 1 });
    // With nobody to compare, a comparison is missing, not zero.
    const two = new DanceWorld({ cols: 2, rows: 1, turnover: 1_000_000 });
    expect(lookAt(two, new Figures(two.cfg), []).look).toMatchObject({ neighbours: 0, strangers: null, fresh: null });
  });
});
