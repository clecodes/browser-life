import { describe, expect, it } from 'vitest';
import { defaultSoftRoamConfig, SOFT_U, SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { ROAM_PLANS } from '../../apps/lab/src/roam/view.ts';
import { judge, measures, rawLevel, read, readCell, type Run, runOne, takeApart } from '../softroam/eukaryote-score.ts';

/** The ruler of the eukaryote climb, on worlds and runs built by hand to sit on each side of every line. */

const SITTER = [0, 0, -512, 0, 0];
const FEED = [16, 0, 0, 0];
const LIGHT = [0, 16, 0, 0];
const RECOVER = [0, 0, 16, 0];
const IDLE = [0, 0, 0, 0];
const world = (): SoftRoamWorld => {
  const w = new SoftRoamWorld({
    ...defaultSoftRoamConfig(), size: 16, matter: 700_000, maxCells: 400, startPatches: 0, patchEvery: 1_000_000, mut: 0, planMut: 0,
    leakSide: 0, leakCell: 0, moveCost: 0, life: undefined, compost: undefined, turnMax: 0, thrustMax: 0,
    jobs: true, jobMut: 0, traitMut: 0, jobLight: 0, gulpRate: 0, gulpCost: 0, carry: 0,
  });
  w.addPlan(ROAM_PLANS.speck);
  return w;
};
interface G { jobs?: number[]; passes?: number; born?: number; since?: number }
/** One host with guests, read at step 5,000. */
const cell = (hostJobs: number[], guests: G[]) => {
  const w = world();
  const h = w.found(5 * SOFT_U, 5 * SOFT_U, SITTER, 1, 100, 1);
  w.setCell(h, hostJobs, IDLE);
  w.step = 5000;
  for (const g of guests) {
    const c = w.foundInside(h, SITTER, 2, 60, 1, g.jobs ?? LIGHT, IDLE);
    w.passes[c] = g.passes ?? 0;
    w.inBorn[c] = g.born ?? 0;
    w.inSince[c] = g.since ?? 5000;
  }
  return { w, h, o: readCell(w, h) };
};

describe('the eukaryote score: what a cell has', () => {
  it('kept: inside 1,000 steps, or born inside', () => {
    expect(cell(FEED, [{ since: 4001 }]).o.kept).toBe(false);
    expect(cell(FEED, [{ since: 4000 }]).o.kept).toBe(true);
    expect(cell(FEED, [{ born: 1 }]).o.kept).toBe(true);
    expect(cell(FEED, []).o.kept).toBe(false);
  });
  it('inherited: five host divisions, in one guest and not summed over guests', () => {
    expect(cell(FEED, [{ passes: 4 }, { passes: 4 }]).o.inherited).toBe(false);
    expect(cell(FEED, [{ passes: 5 }]).o.inherited).toBe(true);
  });
  it('divided: six points from the host, both three from the founders, in an inherited guest', () => {
    expect(cell(FEED, [{ passes: 5, jobs: [10, 6, 0, 0] }]).o.divided).toBe(true);
    expect(cell(FEED, [{ passes: 5, jobs: [11, 5, 0, 0] }]).o.divided).toBe(false);
    expect(cell(FEED, [{ passes: 4 }]).o.divided).toBe(false);
    expect(cell([4, 4, 4, 4], [{ passes: 9 }]).o.divided).toBe(false); // the host never moved
    expect(cell(FEED, [{ passes: 9, jobs: [4, 4, 4, 4] }]).o.divided).toBe(false); // the guest never did
  });
  it('two kinds: two inherited guests of different main jobs', () => {
    expect(cell(FEED, [{ passes: 5 }, { passes: 5, jobs: RECOVER }]).o.two).toBe(true);
    expect(cell(FEED, [{ passes: 5 }, { passes: 4, jobs: RECOVER }]).o.two).toBe(false);
    expect(cell(FEED, [{ passes: 5 }, { passes: 5 }]).o.two).toBe(false);
    expect(cell(FEED, [{ passes: 5, jobs: [0, 11, 5, 0] }, { passes: 5, jobs: [0, 5, 11, 0] }]).o.two).toBe(true);
    expect(cell(FEED, [{ passes: 5, jobs: [0, 10, 6, 0] }, { passes: 5, jobs: [0, 5, 11, 0] }]).o.two).toBe(false); // five apart
    expect(cell(FEED, [{ passes: 5, jobs: [8, 8, 0, 0] }, { passes: 5, jobs: RECOVER }]).o.two).toBe(false); // no main job
  });
  it('even: kept, and nobody inside split from the host', () => {
    expect(cell([4, 4, 4, 4], [{ born: 1, jobs: [4, 4, 4, 4] }]).o.even).toBe(true);
    expect(cell(FEED, [{ born: 1 }]).o.even).toBe(false);
    expect(cell(FEED, [{ jobs: FEED }]).o.even).toBe(false);
  });
  it('counts outer cells only, and the matter of compound and free ones', () => {
    const { w } = cell(FEED, [{ born: 1, passes: 5 }, {}]);
    w.found(10 * SOFT_U, 10 * SOFT_U, SITTER, 3, 70, 1);
    expect(read(w)).toMatchObject({ cells: 4, outer: 2, hosts: 1, kept: 1, inherited: 1, divided: 1, two: 0, matterCompound: 220, matterFree: 70, matterAll: 700_000 });
  });
});

const run = (over: Partial<Run> = {}): Run => ({
  arm: 'x', seed: 1, steps: 120000, founders: { n: 30, alike: true }, settings: {}, placedInside: 0, residual: 0, digest: 1, cells: 500, kept: 0, inherited: 0, divided: 0, two: 0,
  compoundMin: 0, freeMin: 0, swallowed: 1, innerBirths: 1, digestMean: 5, trade: 1, apart: null, apartEarly: null, course: [], ...over,
});
const apart = (whole: number, taken: number) => ({ cells: 40, used: 40, lines: { wholeHosts: 0, wholeGuests: 0, apartHosts: 0, apartGuests: 0 }, whole, apart: taken, ratio: whole > 0 ? taken / whole : null, residual: 0 });
const none = { digest: run(), swap: run(), mix0: run(), room1: run(), notrade: run() };
const five = run({ kept: 0.3, inherited: 0.2, divided: 0.1, two: 0.06, apart: apart(100, 40), apartEarly: { ...apart(100, 90), step: 5000 } });

describe('the eukaryote score: the levels', () => {
  it('gives level 5 when all hold and every arm fails, and progress to 6', () => {
    const v = judge({ ...five, compoundMin: 0.05, freeMin: 0.5 }, none);
    expect(v.level).toBe(5);
    expect(v.score).toBeCloseTo(5.5);
    expect(judge({ ...five, compoundMin: 0.2, freeMin: 0.5 }, none).score).toBe(6);
  });
  it('stops at the first gap', () => {
    const v = judge({ ...five, inherited: 0.049 }, none);
    expect(v.level).toBe(1);
    expect(v.score).toBeCloseTo(1.98);
  });
  it('does not count a level its arm has too, or whose arm was not run', () => {
    const v = judge(five, { ...none, swap: run({ inherited: 0.1 }) });
    expect(v.level).toBe(1);
    expect(v.score).toBeCloseTo(1.99);
    expect(v.controls.swap).toBe('held');
    expect(judge(five, { ...none, mix0: undefined }).level).toBe(2);
    expect(judge(five, { ...none, digest: run({ kept: 0.05 }) }).level).toBe(0);
  });
  it('level 4 needs the ratio under a half, and its early cells to do without each other', () => {
    expect(judge({ ...five, apart: apart(100, 50) }, none).level).toBe(3);
    expect(judge({ ...five, apart: apart(0, 0) }, none).level).toBe(3);
    expect(judge({ ...five, apart: apart(100, 0) }, none).level).toBe(5);
    expect(judge({ ...five, apartEarly: { ...apart(100, 49), step: 1 } }, none).level).toBe(3);
    expect(judge({ ...five, apartEarly: { ...apart(0, 0), step: 0 } }, none).level).toBe(3); // a control whose whole cells die too says nothing
  });
  it('gives nothing to a run with a residual, a placed guest or unlike founders, in the world or an arm', () => {
    expect(judge({ ...five, residual: 1 }, none).score).toBe(0);
    expect(judge(five, { ...none, swap: run({ placedInside: 1 }) }).score).toBe(0);
    expect(judge({ ...five, founders: { n: 30, alike: false } }, none).score).toBe(0);
  });
  it('level 0 needs 200 cells', () => {
    expect(judge(run({ cells: 199 }), none)).toMatchObject({ level: -1, score: 0 });
    expect(judge(run({ cells: 200 }), none).level).toBe(0);
  });
  it('rawLevel reads the world alone', () => {
    expect(rawLevel(five)).toBe(5);
    expect(rawLevel(run({ kept: 0.06 }))).toBe(1);
    expect(measures(five, {})[1].armValue).toBeNull();
  });
});

describe('the eukaryote score: the runs', () => {
  it('refuses other seeds and other arms', () => {
    expect(() => runOne(5, 'world', 500, {})).toThrow(/seeds/);
    expect(() => runOne(1, 'nothing', 500, {})).toThrow(/arm/);
    expect(() => runOne(1, 'world', 500, { seed: 5 })).toThrow(/seed/);
    expect(() => runOne(1, 'world', 100, {})).toThrow(/steps/);
  });
  it('an arm runs with its rule off, founders alike, residual 0; the same run gives the same digest', () => {
    const a = runOne(1, 'notrade', 1500, {});
    expect(a.trade).toBe(0);
    expect(a.founders.alike).toBe(true);
    expect(a.placedInside).toBe(0);
    expect(a.residual).toBe(0);
    expect(runOne(1, 'notrade', 1500, {}).digest).toBe(a.digest);
    expect(runOne(1, 'digest', 1500, {}).digestMean).toBe(15);
  });
  it('the level 4 dish tells cells that need each other from cells that do not', () => {
    const genes = [384, 64, -256, 0, 0];
    const p = (jobs: number[], traits: number[]) => ({ genes, jobs, traits, store: 45 });
    const others = Array.from({ length: 40 }, () => p([4, 4, 4, 4], [1, 15, 0, 0]));
    // A pure recoverer has only its own upkeep to live on, and a feeder with little swim does badly alone; together they do well.
    const need = Array.from({ length: 12 }, () => ({ host: p([12, 0, 0, 4], [4, 4, 0, 7]), guests: [p(LIGHT, [0, 15, 0, 0]), p(LIGHT, [0, 15, 0, 0]), ...[0, 1, 2, 3, 4, 5].map(() => p(RECOVER, [0, 15, 11, 0]))] }));
    const alike = Array.from({ length: 12 }, () => ({ host: p(LIGHT, [0, 0, 0, 0]), guests: [0, 1, 2, 3].map(() => p(LIGHT, [0, 15, 0, 0])) }));
    const a = takeApart(1, need, others, {}, 1, 3000);
    const b = takeApart(1, alike, others, {}, 1, 3000);
    expect(a.residual + b.residual).toBe(0);
    expect(a.used).toBe(12);
    expect(a.lines.wholeHosts).toBeGreaterThan(0);
    expect(a.ratio!).toBeLessThan(b.ratio!);
    expect(b.ratio!).toBeGreaterThan(0.5);
  }, 120_000);
});
