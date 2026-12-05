/**
 * Regression tests for the third adversarial review of Soft Roam 3D (2026-11-28, "review3-core"), gate tool side
 * (tools/softroam3d.ts), one block per finding key. Each was written to fail on the tool at 1f45c7b6.
 */
import { describe, expect, it } from 'vitest';
import {
  cubeCpuBackend, cubeEveryDefault, cubeHumanLine, parseCubeArgs, parseGateArgs, parsePhaseAArgs, phaseAHumanLine,
  phaseAStrictVerdict, phaseAVerdict, runCube, runCubeSeeds, runGate, runPhaseA,
  type CubeBackend, type CubeBackendFactory, type CubeCensus, type GateResult,
} from '../../../tools/softroam3d.ts';
import { foundRoam3dWorld, R3_U, Roam3dWorld, type Roam3dConfig } from '../src/index.ts';

const tiny = { size: 32, height: 16, cap: 1024, matter: 40000, patchFood: 800, startPatches: 6 };

/** A per-seed result as a full-year default run that passed would give. */
const fake = (seed: number, over: Partial<GateResult> = {}): GateResult => ({
  seed, steps: 12000, stepsRun: 12000, place: 'neutral', overrides: {}, run: { pass: true, reasons: [] }, fullYear: true,
  evaluations: 121, minShare: 0.31, minShareAfterTransient: 0.31, ...over,
} as GateResult);
const four = (over: Partial<GateResult> = {}): GateResult[] => [fake(11), fake(23), fake(37), fake(58, over)];

describe('runner-validation', () => {
  it('runPhaseA refuses a step count, cadence or seed list that is not whole numbers in range, before running anything', () => {
    const seeds = [11, 23, 37, 58];
    const bad: [string, Parameters<typeof runPhaseA>[0]][] = [
      ['NaN steps', { seeds, steps: NaN }],
      ['fractional steps', { seeds, steps: 12000.5 }],
      ['infinite steps', { seeds, steps: Infinity }],
      ['zero steps', { seeds, steps: 0 }],
      ['NaN every', { seeds, steps: 12000, every: NaN }],
      ['zero every', { seeds, steps: 12000, every: 0 }],
      ['three seeds', { seeds: [11, 23, 37], steps: 12000 }],
      ['a repeated seed', { seeds: [11, 23, 37, 37], steps: 12000 }],
      ['a negative seed', { seeds: [11, 23, 37, -1], steps: 12000 }],
      ['a fractional seed', { seeds: [11, 23, 37, 5.5], steps: 12000 }],
      ['a seed past u32', { seeds: [11, 23, 37, 2 ** 32], steps: 12000 }],
    ];
    for (const [name, o] of bad) expect(() => runPhaseA(o), name).toThrow(RangeError);
  });

  it('runGate refuses the same, and counts the steps it really ran', () => {
    for (const steps of [NaN, 0, -5, 1.5, Infinity]) expect(() => runGate({ seed: 1, steps, overrides: tiny }), `steps ${steps}`).toThrow(RangeError);
    for (const every of [NaN, 0, 2.5]) expect(() => runGate({ seed: 1, steps: 5, every, overrides: tiny }), `every ${every}`).toThrow(RangeError);
    for (const seed of [NaN, -1, 0.5, 2 ** 32]) expect(() => runGate({ seed, steps: 5, overrides: tiny }), `seed ${seed}`).toThrow(RangeError);
    const r = runGate({ seed: 1, steps: 7, every: 3, overrides: tiny });
    expect(r.stepsRun).toBe(7);
    expect(r.fullYear).toBe(false);
  });

  it('the aggregate verdict judges the steps actually run, and fails closed on a result that does not say', () => {
    expect(phaseAVerdict(four()).pass).toBe(true);
    // A result that claims a year but ran less, or carries no count, does not pass.
    expect(phaseAVerdict(four({ stepsRun: 0 })).reasons.join(' ')).toMatch(/seed 58: 0 steps run, shorter than the year/);
    expect(phaseAVerdict(four({ stepsRun: undefined })).pass).toBe(false);
    expect(phaseAVerdict(four({ steps: NaN })).pass).toBe(false);
    expect(phaseAVerdict(four({ run: undefined })).pass).toBe(false);
    expect(phaseAVerdict(four({ overrides: undefined })).pass).toBe(false);
  });
});

describe('phase-a-bar', () => {
  it('a run whose share dips under 0.30 mid-year passes the pre-stated bar and fails the strict one', () => {
    const dip = four({ minShare: 0, minShareAfterTransient: 0 });
    expect(phaseAVerdict(dip).pass).toBe(true);
    const strict = phaseAStrictVerdict(dip);
    expect(strict.pass).toBe(false);
    expect(strict.reasons.join(' ')).toMatch(/seed 58: off-floor share 0\.000 at an evaluation from step 1000 on/);
    // A dip inside the founding transient only (before step 1,000) fails neither.
    const early = four({ minShare: 0, minShareAfterTransient: 0.31 });
    expect(phaseAStrictVerdict(early)).toEqual({ pass: true, reasons: [] });
    // A summary that claims the year but not its evaluations is refused.
    expect(phaseAStrictVerdict(four({ evaluations: 1 })).pass).toBe(false);
    // The strict verdict needs everything the first one does, and fails closed on a missing minimum.
    expect(phaseAStrictVerdict(four({ stepsRun: 100 })).pass).toBe(false);
    expect(phaseAStrictVerdict(four({ minShareAfterTransient: undefined })).pass).toBe(false);
    expect(phaseAStrictVerdict(four({ minShareAfterTransient: null })).pass).toBe(false);
  });

  it('runGate reports the minimum share from step 1000 on (null when the run never got there)', () => {
    const r = runGate({ seed: 1, steps: 30, every: 30, overrides: tiny });
    expect(r.minShareAfterTransient).toBeNull();
  });

  it('runPhaseA prints both verdicts and refuses the development seeds unless they are allowed', () => {
    expect(() => runPhaseA({ seeds: [1, 23, 37, 58], steps: 30 })).toThrow(/seeds 1 and 2 were used to tune the defaults/);
    expect(() => runPhaseA({ seeds: [11, 2, 37, 58], steps: 30 })).toThrow(/seeds 1 and 2 were used to tune the defaults/);
    const out = runPhaseA({ seeds: [1, 2, 37, 58], steps: 30, every: 30, allowSeen: true });
    expect(out.heldOut).toBe(false);
    expect(out.phaseA.pass).toBe(false);
    expect(out.phaseAStrict.pass).toBe(false);
    expect(out.phaseAStrict.reasons.some((r) => /shorter than the year/.test(r))).toBe(true);
  }, 120_000);

  it('the human line names both verdicts plainly, and says when the run is not a held-out test', () => {
    const v = (pass: boolean) => ({ pass, reasons: pass ? [] : ['x'] });
    const held = phaseAHumanLine({ phaseA: v(true), phaseAStrict: v(false), heldOut: true, seeds: [11, 23, 37, 58] });
    expect(held).toMatch(/pre-stated bar .*: PASS; strict .*: FAIL; held-out seeds 11, 23, 37, 58; the exit code follows the pre-stated bar$/);
    const seen = phaseAHumanLine({ phaseA: v(false), phaseAStrict: v(false), heldOut: false, seeds: [1, 2, 37, 58] });
    expect(seen).toMatch(/: FAIL; strict .*: FAIL; NOT a held-out test \(seeds 1 and 2 used to tune the defaults\)/);
    expect(phaseAHumanLine({ phaseA: v(true), phaseAStrict: v(true), heldOut: false, seeds: [2, 23, 37, 58] })).toMatch(/: PASS; strict .*: PASS; NOT a held-out test \(seed 2 used/);
  });

  it('the phase-a command line: --allow-seen is a flag, and seeds 1 and 2 are refused without it', () => {
    expect(() => parsePhaseAArgs(['phase-a', '--seeds', '1,23,37,58'])).toThrow(/seeds 1 and 2 were used to tune the defaults/);
    expect(parsePhaseAArgs(['phase-a', '--seeds', '1,23,37,58', '--allow-seen'])).toMatchObject({ seeds: [1, 23, 37, 58], allowSeen: true });
    expect(parsePhaseAArgs(['phase-a', '--allow-seen', '--seeds', '11,23,37,58', '--steps', '12000'])).toMatchObject({ seeds: [11, 23, 37, 58], steps: 12000, allowSeen: true });
    expect(parsePhaseAArgs(['phase-a', '--seeds', '11,23,37,58'])).toMatchObject({ allowSeen: false });
    expect(() => parsePhaseAArgs(['phase-a', '--seeds', '11,23,37,58', '--steps', '100'])).toThrow(/at least the Phase A year/);
    expect(() => parsePhaseAArgs(['phase-a', '--seeds', '11,23,37,58', '--lift', '0'])).toThrow(/phase-a takes/);
    // Values past u32 are refused by the parser (exit 2), not left to throw in the runner.
    expect(() => parsePhaseAArgs(['phase-a', '--seeds', '11,23,37,58', '--steps', String(2 ** 32)])).toThrow(/--steps/);
    expect(() => parsePhaseAArgs(['phase-a', '--seeds', '11,23,37,58', '--every', String(2 ** 32)])).toThrow(/--every/);
    expect(() => parsePhaseAArgs(['phase-a', '--seeds', `11,23,37,${2 ** 32}`])).toThrow(/--seeds/);
    expect(() => parseGateArgs(['gate', '--steps', String(2 ** 32)])).toThrow(/--steps/);
    expect(() => parseGateArgs(['gate', '--seed', String(2 ** 32)])).toThrow(/--seed/);
  });
});

describe('unknown-keys', () => {
  it('gate refuses a config key it does not know, before founding (at 1f45c7b6 --thruts false ran with thrust on)', () => {
    expect(() => parseGateArgs(['gate', '--seed', '11', '--steps', '1', '--thruts', 'false'])).toThrow(/unknown config key thruts/);
    expect(() => parseGateArgs(['gate', '--seed', '11', '--steps', '1', '--lift', 'abc'])).toThrow(/--lift/);
    // A known key with a value the kernel refuses is caught here too.
    expect(() => parseGateArgs(['gate', '--seed', '11', '--steps', '1', '--patchRadius', '9'])).toThrow(/patchRadius/);
    expect(() => parseGateArgs(['gate', '--seed', '11', '--steps', '1', '--thrust', 'sideways'])).toThrow(/--thrust/);
    expect(parseGateArgs(['gate', '--seed', '11', '--steps', '1', '--thrust', 'off', '--lift', '3'])).toMatchObject({ seed: 11, steps: 1, overrides: { thrust: false, lift: 3 } });
  });
});

/**
 * The `cube` command (2026-11-29): a named world (`--world`) on the CPU twin or, with `--gpu`, on the WGSL twin. These
 * run the CPU twin and stand-in twins built on it; the device itself is exercised by `cube --gpu` under deno.
 */
describe('cube-command', () => {
  it('the cube command line: a named world, seeds, steps, a cadence, and --gpu and --readback as flags', () => {
    expect(parseCubeArgs(['cube', '--world', 'cube128'])).toEqual({
      world: 'cube128', seeds: [1], steps: 12000, cadence: 100, every: 1000, gpu: false, readback: false, perSubmit: 16,
    });
    expect(parseCubeArgs(['cube', '--world', 'cube512', '--seeds', '11,23', '--steps', '12000', '--cadence', '500', '--gpu'])).toEqual({
      world: 'cube512', seeds: [11, 23], steps: 12000, cadence: 500, every: 1000, gpu: true, readback: false, perSubmit: 16,
    });
    // The flags take no value, wherever they stand.
    expect(parseCubeArgs(['cube', '--gpu', '--world', 'cube256', '--readback', '--per-submit', '4'])).toMatchObject({
      world: 'cube256', gpu: true, readback: true, perSubmit: 4,
    });
    expect(parseCubeArgs(['cube', '--readback', '--world', 'tank'])).toMatchObject({ world: 'tank', gpu: false, readback: true });
    // A later operand overrides an earlier one.
    expect(parseCubeArgs(['cube', '--world', 'tank', '--world', 'cube128', '--steps', '5', '--steps', '7'])).toMatchObject({ world: 'cube128', steps: 7 });
    // Lines are printed on a multiple of the cadence: by default the first from 1,000 up.
    expect(parseCubeArgs(['cube', '--world', 'tank', '--cadence', '300'])).toMatchObject({ cadence: 300, every: 1200 });
    expect(parseCubeArgs(['cube', '--world', 'tank', '--cadence', '2500'])).toMatchObject({ cadence: 2500, every: 2500 });
    expect(parseCubeArgs(['cube', '--world', 'tank', '--cadence', '50', '--every', '150'])).toMatchObject({ cadence: 50, every: 150 });
    expect([1, 7, 100, 500, 999, 1000, 1001].map(cubeEveryDefault)).toEqual([1000, 1001, 1000, 1000, 1998, 1000, 1001]);
  });

  it('cube refuses a world that is not one, any config key, and values out of range', () => {
    const base = ['cube', '--world', 'cube128'];
    expect(() => parseCubeArgs(['cube'])).toThrow(/cube needs --world tank\|cube128\|cube256\|cube512/);
    expect(() => parseCubeArgs(['cube', '--world', 'cube1024'])).toThrow(/--world takes tank\|cube128\|cube256\|cube512, not cube1024/);
    expect(() => parseCubeArgs(['cube', '--world'])).toThrow(/missing value for --world/);
    // A world's name fixes its config: no key of the config, no control of the gate, no geometry.
    for (const k of ['lift', 'thrust', 'buoyancy', 'founders', 'size', 'height', 'cap', 'fieldTiles', 'matter', 'seed', 'allow-seen', 'thruts']) {
      expect(() => parseCubeArgs([...base, `--${k}`, '1']), k).toThrow(new RegExp(`cube takes .* only .*, not --${k}$`));
    }
    // An operand that is not a flag is refused, so a value after --gpu is not silently dropped.
    expect(() => parseCubeArgs(['cube', 'world', 'cube128'])).toThrow(/, not world$/);
    expect(() => parseCubeArgs([...base, '--gpu', 'true'])).toThrow(/, not true$/);
    expect(() => parseCubeArgs([...base, '--readback', 'every'])).toThrow(/, not every$/);
    expect(() => parseCubeArgs([...base, '--seeds', '11,11'])).toThrow(/--seeds repeats a seed/);
    expect(() => parseCubeArgs([...base, '--seeds', `11,${2 ** 32}`])).toThrow(/--seeds/);
    expect(() => parseCubeArgs([...base, '--seeds', '11,2.5'])).toThrow(/--seeds/);
    expect(() => parseCubeArgs([...base, '--seeds', ''])).toThrow(/--seeds/);
    expect(() => parseCubeArgs([...base, '--seeds'])).toThrow(/missing value for --seeds/);
    expect(() => parseCubeArgs([...base, '--steps', '0'])).toThrow(/--steps/);
    expect(() => parseCubeArgs([...base, '--steps', String(2 ** 32)])).toThrow(/--steps/);
    expect(() => parseCubeArgs([...base, '--cadence', '0'])).toThrow(/--cadence/);
    expect(() => parseCubeArgs([...base, '--cadence', 'often'])).toThrow(/--cadence/);
    expect(() => parseCubeArgs([...base, '--cadence', '100', '--every', '250'])).toThrow(/--every must be a multiple of --cadence \(100\), not 250/);
    expect(() => parseCubeArgs([...base, '--per-submit', '0', '--gpu'])).toThrow(/--per-submit/);
    expect(() => parseCubeArgs([...base, '--per-submit', '8'])).toThrow(/--per-submit is for --gpu/);
  });

  it('phase-a and gate take neither --world nor --gpu: the Phase A bar stays the default config on the CPU twin', () => {
    const seeds = ['phase-a', '--seeds', '11,23,37,58'];
    expect(() => parsePhaseAArgs([...seeds, '--world', 'cube128'])).toThrow(/phase-a takes --seeds, --steps, --every and --allow-seen only/);
    expect(() => parsePhaseAArgs([...seeds, '--gpu', 'on'])).toThrow(/phase-a takes/);
    expect(() => parsePhaseAArgs([...seeds, '--gpu'])).toThrow(/missing value for gpu/);
    expect(() => parsePhaseAArgs([...seeds, '--cadence', '500'])).toThrow(/phase-a takes/);
    expect(() => parseGateArgs(['gate', '--world', 'cube128'])).toThrow(/unknown config key world/);
    expect(() => parseGateArgs(['gate', '--gpu', 'on'])).toThrow(/unknown config key gpu/);
    expect(() => parseGateArgs(['gate', '--seed', '11', '--gpu'])).toThrow(/missing value for gpu/);
    // And the seeds used in tuning are still refused there.
    expect(() => parsePhaseAArgs(['phase-a', '--seeds', '1,23,37,58'])).toThrow(/seeds 1 and 2 were used to tune the defaults/);
  });

  it('the tank on the CPU twin gives the numbers the gate gives for the default config, and adds the upper-half share', async () => {
    const cube = await runCube({ world: 'tank', seed: 3, steps: 200 });
    const gate = runGate({ seed: 3, steps: 200 });
    expect(cube.checks).toEqual({ pass: true, reasons: [] });
    expect(cube).toMatchObject({
      world: 'tank', backend: 'cpu', seed: 3, steps: 200, cadence: 100, stepsRun: 200, fullYear: false, evaluations: 3,
      size: 128, height: 32, cap: 8192, fieldTiles: 2, matter: 600000, foundersAsked: 160, founders: 160, residual: 0, ccUnconverged: 0,
    });
    for (const k of ['bodies', 'largestBody', 'meanBodySize', 'shareInBodies2', 'shareInBodies3', 'releaseOnly', 'releaseOnlyShare',
      'step0Share', 'finalShare', 'minShare', 'secondHalfMeanShare', 'minShareAfterTransient', 'minCells'] as const) {
      expect(cube[k], k).toBe(gate[k]);
    }
    expect(cube.liveCells).toBe(gate.cells);
    expect([cube.lines[0].liveCells, cube.lines[2].liveCells]).toEqual([160, gate.cells]);
    expect(gate.cells).toBeGreaterThan(160);
    expect(cube.lines.map((l) => l.step)).toEqual([0, 100, 200]);
    // The share test is the gate's, reported beside the checks.
    expect(cube.shareTest.pass).toBe(gate.run.pass);
    expect(cube.shareTest.note).toMatch(/reported, not judged/);
    // The upper-half share, against a count made here: live cells with y above half the column (16 of the tank's 32 tiles).
    const w = foundRoam3dWorld('tank', 3);
    const upper = (): number => w.liveSlots().filter((s) => w.cells.y[s] > 16 * R3_U).length;
    expect(cube.lines[0].upperHalfShare).toBe(upper() / 160);
    expect(upper()).toBeGreaterThan(0);
    expect(upper()).toBeLessThan(160);
    w.advance(200);
    expect(cube.upperHalfShare).toBe(upper() / w.census().cells);
    expect(cube.lines[2].upperHalfShare).toBe(cube.upperHalfShare);
    expect(cube.secondHalfMeanUpperHalfShare).toBe(cube.upperHalfShare);
    // A cube's result is no gate result: it cannot pass the Phase A verdict, whatever it claims.
    const claimed = [11, 23, 37, 58].map((seed) => ({ ...cube, seed, steps: 12000, stepsRun: 12000 })) as unknown as GateResult[];
    expect(phaseAVerdict(claimed).pass).toBe(false);
    expect(phaseAStrictVerdict(claimed).pass).toBe(false);
  }, 120_000);

  /** A stand-in for the GPU twin: the CPU twin under the GPU's name (no labelling count), with parts replaced. */
  const standIn = (over: (b: CubeBackend, founded: Roam3dWorld, cfg: Roam3dConfig) => Partial<CubeBackend> = () => ({})) => {
    const seen = { advanced: [] as number[], reads: 0, destroyed: 0 };
    const make: CubeBackendFactory = async (founded, cfg) => {
      const cpu = await cubeCpuBackend(founded, cfg);
      const b: CubeBackend = {
        ...cpu, kind: 'gpu', ccUnconverged: () => null,
        advance: (n) => { seen.advanced.push(n); return cpu.advance(n); },
        world: () => { seen.reads++; return cpu.world(); },
        destroy: () => { seen.destroyed++; },
      };
      return { ...b, ...over(b, founded, cfg) };
    };
    return { make, seen };
  };
  const short = { world: 'tank', seed: 3, steps: 50, cadence: 20 } as const;

  it('on a twin that reads its state only when asked, the upper-half share is null until the last evaluation, never estimated', async () => {
    const fast = standIn();
    const r = await runCube(short, fast.make);
    expect(r.checks).toEqual({ pass: true, reasons: [] });
    expect(r).toMatchObject({ backend: 'gpu', stepsRun: 50, evaluations: 4, ccUnconverged: null, residual: 0 });
    // Batches of the cadence, the last one shorter; one state read, at the last evaluation.
    expect(fast.seen).toEqual({ advanced: [20, 20, 10], reads: 1, destroyed: 1 });
    expect(r.lines.map((l) => l.step)).toEqual([0, 20, 40, 50]);
    expect(r.lines.map((l) => l.upperHalfShare === null)).toEqual([true, true, true, false]);
    for (const l of r.lines.slice(0, 3)) expect([l.meanY, l.shareInBodies2, l.shareInBodies3, l.releaseOnly, l.releaseOnlyShare]).toEqual([null, null, null, null, null]);
    expect(typeof r.upperHalfShare).toBe('number');
    // The second half's evaluations are steps 40 and 50, and only one read the state: no mean is made of it.
    expect(r.secondHalfMeanUpperHalfShare).toBeNull();
    // With --readback every evaluation reads the state, and the lines are the CPU twin's own.
    const full = standIn();
    const rb = await runCube({ ...short, readback: true }, full.make);
    const cpu = await runCube(short);
    expect(full.seen.reads).toBe(4);
    expect(rb.lines).toEqual(cpu.lines);
    expect(rb.lines.every((l) => typeof l.upperHalfShare === 'number')).toBe(true);
    expect(rb.secondHalfMeanUpperHalfShare).toBe((rb.lines[2].upperHalfShare! + rb.lines[3].upperHalfShare!) / 2);
    expect(cpu.secondHalfMeanUpperHalfShare).toBe(rb.secondHalfMeanUpperHalfShare);
    // The census-only run agrees with them on everything the census gives.
    const fastKeys = ({ step, liveCells, bodies, largestBody, offFloorShare, residual }: (typeof r.lines)[number]) => ({ step, liveCells, bodies, largestBody, offFloorShare, residual });
    expect(r.lines.map(fastKeys)).toEqual(cpu.lines.map(fastKeys));
  }, 120_000);

  it('a residual that is not 0 fails the run at that evaluation and stops it', async () => {
    const bad = standIn((b) => ({
      census: async (): Promise<CubeCensus> => { const c = await b.census(); return c.step === 40 ? { ...c, residual: 5 } : c; },
    }));
    const logged: string[] = [];
    const r = await runCube({ ...short, every: 20, log: (l) => logged.push(l) }, bad.make);
    expect(r.checks.pass).toBe(false);
    expect(r.checks.reasons[0]).toBe('residual 5 at step 40');
    // The state was read at the failing evaluation (it is the last), and its own count disagrees with that census.
    expect(r.checks.reasons.join(' | ')).toMatch(/step 40: the census \(.*residual 5\) differs from the state read back \(.*residual 0\)/);
    expect(r).toMatchObject({ residual: 5, stepsRun: 40, evaluations: 3, fullYear: false });
    expect(bad.seen).toEqual({ advanced: [20, 20], reads: 1, destroyed: 1 });
    expect(r.lines.map((l) => l.step)).toEqual([0, 20, 40]);
    expect(logged.map((l) => l.split(' cells ')[0])).toEqual(['step 0', 'step 20', 'step 40']);
    expect(logged[2]).toMatch(/residual 5 upperHalf /);
  }, 120_000);

  it('the other checks: the step counter, extinction, the founded world at step 0, the labels, a state that cannot be read', async () => {
    const census = (edit: (c: CubeCensus) => CubeCensus) => standIn((b) => ({ census: async () => edit(await b.census()) }));
    // The device did not run what it was asked: attempted 20 steps, confirmed 0.
    const stuck = await runCube(short, census((c) => (c.step === 20 ? { ...c, step: 19 } : c)).make);
    expect(stuck.checks.reasons[0]).toBe('the census at step 20 is of step 19');
    expect(stuck.stepsRun).toBe(0);
    expect(stuck.stepsAttempted).toBe(20);
    // The step-19 counts are not recorded as step 20: only the confirmed step-0 evaluation is in lines and the summary.
    expect(stuck.lines.map((l) => l.step)).toEqual([0]);
    expect(stuck.evaluations).toBe(1);
    expect(stuck.liveCells).toBe(stuck.lines[0]!.liveCells);
    // No live cells.
    const dead = await runCube(short, census((c) => (c.step === 20 ? { ...c, cells: 0, bodies: 0, largestBody: 0, offFloor: 0 } : c)).make);
    expect(dead.checks.reasons[0]).toBe('extinct: no live cells at step 20');
    expect(dead).toMatchObject({ stepsRun: 20, minCells: 0, finalShare: 0 });
    // The twin's census at step 0 is not the founded world's: nothing is stepped.
    const other = census((c) => ({ ...c, cells: c.cells + 1 }));
    const off = await runCube(short, other.make);
    expect(off.checks.reasons[0]).toMatch(/^step 0: the gpu twin's census \(step 0, cells 161, .*\) is not the founded world's \(step 0, cells 160, /);
    expect(other.seen.advanced).toEqual([]);
    expect(off).toMatchObject({ stepsRun: 0, evaluations: 1 });
    // A root that is not the lowest cid of its body, in the state read back.
    const mislabelled = standIn((_b, founded, cfg) => ({
      world: async () => {
        const copy = new Roam3dWorld(cfg);
        copy.restore(founded.snapshot());
        const [a, b2] = copy.liveSlots();
        copy.cells.root[a] = b2;
        return copy;
      },
    }));
    const lab = await runCube({ ...short, readback: true }, mislabelled.make);
    expect(lab.checks.pass).toBe(false);
    expect(lab.checks.reasons.join(' | ')).toMatch(/labels at step 0: slot \d+ \(cid \d+\) has root \d+, but the lowest cid of its body is in slot/);
    expect(lab.stepsRun).toBe(0);
    // A state the kernel refuses (restore throws) is a failed check, not a crash; the result then has no state numbers.
    const refused = standIn(() => ({ world: () => Promise.reject(new Error('softroam3d restore: matter does not add up')) }));
    const ref = await runCube(short, refused.make);
    expect(ref.checks.reasons).toEqual(['the state at step 50 could not be read: softroam3d restore: matter does not add up']);
    expect(ref).toMatchObject({ stepsRun: 50, upperHalfShare: null, shareInBodies2: null, releaseOnly: null, secondHalfMeanUpperHalfShare: null });
    expect(refused.seen.destroyed).toBe(1);
  }, 120_000);

  it('the CPU twin\'s state goes through the kernel\'s state check too, and its labelling count stops the run where it turns', async () => {
    // A CPU twin whose step leaves a live cell faster than vMax: a state the kernel refuses. The census still counts it,
    // the labels are still right, and matter still adds up, so only the state check can see it.
    const cpuTwin = (over: (b: CubeBackend, founded: Roam3dWorld) => Partial<CubeBackend>): CubeBackendFactory => async (founded, cfg) => {
      const b = await cubeCpuBackend(founded, cfg);
      return { ...b, ...over(b, founded) };
    };
    const fast = await runCube(short, cpuTwin((b, founded) => ({
      advance: async (n) => { await b.advance(n); founded.cells.vx[founded.liveSlots()[0]] = 1025; },
    })));
    expect(fast.backend).toBe('cpu');
    expect(fast.checks.pass).toBe(false);
    expect(fast.checks.reasons).toEqual([expect.stringMatching(/^the state at step 20 is refused: state check: slot \d+ vx = 1025 \(-1024 to 1024\)$/)]);
    expect(fast).toMatchObject({ stepsRun: 20, evaluations: 2, upperHalfShare: null, releaseOnly: null });
    // The same state with the cell left alone is accepted at every evaluation.
    expect((await runCube(short, cpuTwin(() => ({})))).checks).toEqual({ pass: true, reasons: [] });
    // A world of another config handed back as the state is refused, not read.
    const other = await runCube(short, cpuTwin(() => ({ world: () => Promise.resolve(foundRoam3dWorld('tank', 4)) })));
    expect(other.checks.reasons[0]).toMatch(/^the state at step 0 is refused: state check: the snapshot was made under other params$/);
    expect(other.stepsRun).toBe(0);
    // A labelling that ends unconverged is met at the next evaluation, not at the end of the run.
    let stepped = 0;
    const unconverged = await runCube(short, cpuTwin((b) => ({
      advance: async (n) => { await b.advance(n); stepped += n; },
      ccUnconverged: () => (stepped >= 20 ? 1 : 0),
    })));
    expect(unconverged.checks.reasons).toEqual(['1 unconverged body labellings by step 20']);
    expect(unconverged).toMatchObject({ stepsRun: 20, evaluations: 2, ccUnconverged: 1 });
    expect(stepped).toBe(20);
  }, 120_000);

  it('runCube and runCubeSeeds refuse a world, seed, step count or cadence that is not one, before founding anything', async () => {
    const bad: [string, Parameters<typeof runCube>[0]][] = [
      ['no such world', { world: 'cube1024' as never, seed: 1, steps: 5 }],
      ['a NaN seed', { world: 'tank', seed: NaN, steps: 5 }],
      ['a seed past u32', { world: 'tank', seed: 2 ** 32, steps: 5 }],
      ['zero steps', { world: 'tank', seed: 1, steps: 0 }],
      ['fractional steps', { world: 'tank', seed: 1, steps: 1.5 }],
      ['a zero cadence', { world: 'tank', seed: 1, steps: 5, cadence: 0 }],
      ['a line cadence off the evaluations', { world: 'tank', seed: 1, steps: 5, cadence: 100, every: 250 }],
    ];
    for (const [name, o] of bad) await expect(runCube(o), name).rejects.toThrow(RangeError);
    for (const seeds of [[], [3, 3], [1.5], [-1], [2 ** 32]]) {
      await expect(runCubeSeeds({ world: 'tank', seeds, steps: 5 }), String(seeds)).rejects.toThrow(RangeError);
    }
  });

  it('cube over its seeds: one run each, every seed\'s checks in the verdict, and seeds 1 and 2 named as seen', async () => {
    const logged: string[] = [];
    const out = await runCubeSeeds({ world: 'tank', seeds: [3, 4], steps: 20, cadence: 20, log: (l) => logged.push(l) });
    expect(out).toMatchObject({ command: 'cube', world: 'tank', backend: 'cpu', seeds: [3, 4], steps: 20, cadence: 20, pass: true, heldOut: true });
    expect(out.adapter).toBeUndefined();
    expect(out.results.map((r) => [r.seed, r.checks.pass, r.stepsRun])).toEqual([[3, true, 20], [4, true, 20]]);
    expect(logged.filter((l) => l.startsWith('seed 3 step ')).length).toBe(2);
    expect(logged.some((l) => /^seed 4 checks: pass; 20 steps run, \d+ live cells in \d+ bodies \(largest \d+\), off-floor share \d\.\d{3}, upper-half share \d\.\d{3}, residual 0$/.test(l))).toBe(true);
    expect(cubeHumanLine(out)).toBe('tank on the CPU twin, 20 steps, seeds 3, 4: checks PASS (the step counter, residual 0, live cells, and the state where it was read); the share test is reported, not judged');
    // One failing seed fails the whole, and the line names it.
    const half = standIn((b, founded) => ({
      census: async () => { const c = await b.census(); return founded.params.seed === 4 && c.step === 20 ? { ...c, residual: -3 } : c; },
    }));
    const mixed = await runCubeSeeds({ world: 'tank', seeds: [3, 4], steps: 20, cadence: 20, adapter: 'a stand-in' }, half.make);
    expect(mixed).toMatchObject({ pass: false, backend: 'gpu', adapter: 'a stand-in' });
    expect(mixed.results.map((r) => r.checks.pass)).toEqual([true, false]);
    expect(cubeHumanLine(mixed)).toMatch(/^tank on the GPU twin, 20 steps, seeds 3, 4: checks FAIL \(seed 4\) /);
    // Seeds 1 and 2 are run, and named.
    const seen = await runCubeSeeds({ world: 'tank', seeds: [1], steps: 1 });
    expect(seen.heldOut).toBe(false);
    expect(cubeHumanLine(seen)).toMatch(/^tank on the CPU twin, 1 step, seed 1: checks PASS .*; seed 1 seen in tuning$/);
  }, 120_000);

  it('a cube world runs through the same path: 128 cubed for a few steps, its upper half counted from 64 tiles up', async () => {
    const r = await runCube({ world: 'cube128', seed: 5, steps: 4, cadence: 2 });
    expect(r.checks).toEqual({ pass: true, reasons: [] });
    expect(r).toMatchObject({ world: 'cube128', size: 128, height: 128, cap: 32768, fieldTiles: 2, matter: 2_400_000, foundersAsked: 640, founders: 640, stepsRun: 4, evaluations: 3 });
    const w = foundRoam3dWorld('cube128', 5);
    expect(r.lines[0].upperHalfShare).toBe(w.liveSlots().filter((s) => w.cells.y[s] > 64 * R3_U).length / 640);
  }, 120_000);

  it('snapshots mutable caller options in runCube and runCubeSeeds and computes readback shares from readback cells', async () => {
    // Mutating caller options inside log callback cannot shorten or skip runCube.
    const opts = {
      world: 'tank' as const,
      seed: 3,
      steps: 20,
      cadence: 10,
      every: 10,
      log: () => { opts.steps = 0; },
    };
    const r = await runCube(opts);
    expect(r.checks.pass).toBe(true);
    expect(r.steps).toBe(20);
    expect(r.stepsRun).toBe(20);
    expect(r.stepsAttempted).toBe(20);

    // Mutating batch options inside log callback cannot alter later seeds or summary header.
    const batchOpts = {
      world: 'tank' as const,
      seeds: [3, 4],
      steps: 2,
      cadence: 2,
      log: () => { batchOpts.steps = 1; },
    };
    const batch = await runCubeSeeds(batchOpts);
    expect(batch.steps).toBe(2);
    expect(batch.results.map((x) => [x.steps, x.stepsRun])).toEqual([[2, 2], [2, 2]]);

    // Incorrect GPU census cell count (1) must not produce readback-derived shares > 1.
    const badCells = standIn((b) => ({
      census: async (): Promise<CubeCensus> => { const c = await b.census(); return { ...c, cells: 1, offFloor: 1 }; },
    }));
    const mis = await runCube({ world: 'tank', seed: 3, steps: 20, cadence: 20 }, badCells.make);
    expect(mis.checks.pass).toBe(false);
    expect(mis.upperHalfShare).not.toBeNull();
    expect(mis.upperHalfShare!).toBeGreaterThanOrEqual(0);
    expect(mis.upperHalfShare!).toBeLessThanOrEqual(1);
    expect(mis.shareInBodies2!).toBeLessThanOrEqual(1);
    expect(mis.releaseOnlyShare!).toBeLessThanOrEqual(1);
  }, 120_000);
});
