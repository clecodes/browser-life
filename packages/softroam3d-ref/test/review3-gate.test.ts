/**
 * Regression tests for the third adversarial review of Soft Roam 3D (2026-11-28, "review3-core"), gate tool side
 * (tools/softroam3d.ts), one block per finding key. Each was written to fail on the tool at 1f45c7b6.
 */
import { describe, expect, it } from 'vitest';
import {
  parseGateArgs, parsePhaseAArgs, phaseAHumanLine, phaseAStrictVerdict, phaseAVerdict, runGate, runPhaseA, type GateResult,
} from '../../../tools/softroam3d.ts';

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
