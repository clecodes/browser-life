import { describe, expect, it } from 'vitest';
import { defaultDropGenesConfig } from '../../apps/lab/src/dropgenes/kernel.ts';
import { GROW_MENU, growFounderNames, growAddNames, GROW_ARMS, growSpreadTime, growWindow, growCarrierShare, growFirstCarried, growCarriageAt, growKindIndices } from '../dropgenes/grow-lib.ts';
import { GrowRefusal, formatArrival, formatStage0b, formatStage0c, formatStage0d, formatStage1, growArrival, growStage0b, growStage0c, growStage0d, growStage1, type GrowFile } from '../dropgenes/grow-summarize.ts';
import { growTieDifferences, type TieFile } from '../dropgenes/grow-tie-check.ts';

/**
 * The GROW summariser against hand-made run files: every outcome name of
 * docs/droplet-genes-grow-2026-11-22/DESIGN.md section 6 in its stated order, every refusal, and the stop
 * decisions of stages 0b, 0c and 0d. No kernel runs here.
 */

const KINDS = ['core', 'keeper', 'builder', 'hoarder', 'decoyA', 'decoyB'];
const REGIME = { width: 64, height: 64, genes: 1, capPerTile: 64, gated: true, mutPar: 1e-5, diffT: 0.1, diffF: 0.6, diffA: 0.44 };
const PROTOCOL = { census: 50, report: 2000, heredityDelay: 500, founders: 'grid', spacing: 16, seedPerGene: 2 };

interface Fake {
  arm: string;
  seed: number;
  steps?: number;
  /** The census at which the run stopped (default: the planned steps). */
  stepsRun?: number;
  strength?: number;
  gain?: number;
  loss?: number;
  /** Carriage per kind (core, keeper, builder, hoarder, decoyA, decoyB) in the late window, and before it (default: the same). */
  c?: number[];
  cBefore?: number[];
  /** Compartments at every census (default 100), and overrides at single censuses. */
  comps?: number;
  compsAt?: Record<number, number>;
  /** Mean area per compartment, tiles (default 8). */
  area?: number;
  held?: boolean;
  residual?: string;
  /** The response check's between term at every report row. */
  between?: number | null;
  /** Stage 0c: carrier share at each census from the addition on (a function of the step). */
  share?: (step: number) => number;
  compsAtAddition?: number;
  tag?: string;
  config?: Record<string, unknown>;
  summary?: Record<string, unknown>;
  grow?: Record<string, unknown>;
}

const LIVE = [1, 0.9, 0.8, 0.1, 0.05, 0.05]; // keeper and builder enriched: selected count 2.7
const TWIN = [1, 0.02, 0.02, 0.02, 0.02, 0.02]; // twin count 1.06

function fake(o: Fake): GrowFile {
  const arm = GROW_ARMS[o.arm];
  const steps = o.steps ?? 200_000;
  const stepsRun = o.stepsRun ?? steps;
  const c = o.c ?? (arm.twin ? TWIN : LIVE);
  const cBefore = o.cBefore ?? c;
  const n0 = o.comps ?? 100;
  const tenth = steps / 10;
  const add = arm.add;
  const addStep = 10_000;
  const setKinds = add ? growAddNames(GROW_MENU, add).map((k) => KINDS.indexOf(k)) : [];
  const share = o.share ?? (() => 0.5);
  /** Compartments at a census. A stage 0c run has `compsAtAddition` (default 140) at the census of the addition. */
  const nAt = (s: number) => o.compsAt?.[s] ?? (add && s === addStep ? (o.compsAtAddition ?? 140) : n0);
  /** Carriers per kind at a census. A stage 0c run: the core everywhere, the set's kinds at the carrier share after the addition. */
  const carriersAt = (s: number): number[] => {
    const n = nAt(s);
    if (add) return KINDS.map((_, k) => (k === 0 ? n : setKinds.includes(k) && s > addStep ? Math.round(share(s) * n) : 0));
    return (s > steps - tenth ? c : cBefore).map((v) => Math.round(v * n));
  };
  const series: number[][] = [];
  for (let s = 0; s <= stepsRun; s += 50) {
    const n = nAt(s);
    const carriers = carriersAt(s);
    series.push([s, n, n * (o.area ?? 8), n * 200, carriers[0] + carriers[1] + carriers[2] + carriers[3], carriers[4] + carriers[5], ...carriers]);
  }
  const rows: Record<string, unknown>[] = [];
  for (let s = 2000; s <= stepsRun; s += 2000) {
    rows.push({
      step: s, compartments: nAt(s), meanArea: o.area ?? 8, meanCopies: 200, parasiteShare: 0.05,
      grow: { resp: o.between === null ? null : { between: o.between ?? 0.01 }, cover: [1, 0.9, 0.9, 0.9, 0.1, 0.1], coverCarriers: [1, 1, 1, 1, 1, 1] },
    });
  }
  const addRows: number[][] = [];
  if (add) {
    for (let s = addStep; s <= stepsRun; s += 50) {
      const n = nAt(s);
      const carriers = Math.round(share(s) * n);
      addRows.push([s, n, carriers, carriers, 0, 0, n - carriers, 0, 0]);
    }
  }
  const strength = o.strength ?? 1 / 8;
  const gain = o.gain ?? 1 / 4096;
  const loss = o.loss ?? 1 / 64;
  const config = {
    ...defaultDropGenesConfig({
      ...REGIME, gated: arm.gated, mutPar: arm.par ? 1e-5 : 0, seed: o.seed,
      growKinds: GROW_MENU, growStrength: strength, growGain: gain, growLoss: loss, growNeutral: arm.twin,
    }),
    ...o.config,
  };
  const held = o.held ?? n0 >= 10;
  return {
    name: `${o.tag ?? 'grow'}-K1-cap64-${o.arm}-s${o.seed}.json`,
    data: {
      summary: {
        seed: o.seed, steps, stepsRun, census: 50, protocol: PROTOCOL, residual: o.residual ?? '0', held,
        lateMeanCompartments: held ? n0 : Math.min(n0, 5), lateCompleteShare: 1, config,
        grow: {
          kinds: KINDS, menu: GROW_MENU, strength, strengthQ10: arm.twin ? 0 : Math.round(strength * 1024), gain, loss, gainEffective: gain, lossEffective: loss, twin: arm.twin,
          founders: growFounderNames(GROW_MENU, arm.founders), carryMin: 8, responseWindowSteps: 2000,
          late: growWindow(series, 50, steps - tenth, steps, 6), before: growWindow(series, 50, steps - 2 * tenth, steps - tenth, 6),
          addition: add
            ? { step: addStep, kinds: growAddNames(GROW_MENU, add), compartments: nAt(addStep), chosen: 70, received: 70, carriersAfter: addRows[0]?.[2] ?? 0, shortTiles: 0, shortCopies: 0 }
            : null,
          ...o.grow,
        },
        ...o.summary,
      },
      rows,
      growSeries: { census: 50, columns: ['step', 'compartments', 'area', 'copies', 'sumGeneCount', 'sumDecoyCount', ...KINDS.map((k) => `carriers:${k}`)], rows: series },
      ...(add ? { addSeries: { census: 50, columns: ['step', 'compartments', 'carriers', 'carriersFromCarriers', 'carriersFromNon', 'nonFromCarriers', 'nonFromNon', 'orphanCarriers', 'orphanNon'], rows: addRows } } : {}),
    },
  };
}
/** The parsed data of a fake, for a test that edits one record of an otherwise good file. */
type FakeData = { summary: Record<string, unknown> & { grow: Record<string, unknown> }; rows: Record<string, unknown>[]; growSeries: { rows: number[][] }; addSeries: { columns: string[]; rows: number[][] } };
const dataOf = (f: GrowFile) => f.data as FakeData;

const ARMS1 = ['LIVE_ONE', 'LIVE_ALL', 'TWIN_ONE', 'TWIN_ALL'];
/** The 16 runs of stage 1, each seed's four runs changed by `per(seed)`. */
function stage1(per: (seed: number) => Partial<Record<string, Partial<Fake>>> = () => ({})): GrowFile[] {
  return [1, 2, 3, 4].flatMap((seed) => ARMS1.map((arm) => fake({ arm, seed, ...per(seed)[arm] })));
}
const refusal = (fn: () => unknown): GrowRefusal => {
  try {
    fn();
  } catch (e) {
    if (e instanceof GrowRefusal) return e;
    throw e;
  }
  throw new Error('expected a refusal');
};

describe('GROW summariser, stage 1: readings and conditions', () => {
  it('reads carriage, enrichment, selected and own counts, and the twin count from the series', () => {
    const r = growStage1(stage1());
    expect(r.strength).toBe(1 / 8);
    expect(r.rates).toBe('R1');
    const one = r.runs.find((x) => x.arm === 'LIVE_ONE' && x.seed === 1)!;
    expect(one.sound).toBe(true);
    expect(one.late.expected).toBe(400); // every census of steps 180,001 to 200,000
    expect(one.before.expected).toBe(400);
    expect(one.late.from).toBe(180_000);
    expect(one.before.from).toBe(160_000);
    // Means of 400 per-census shares, summed in double precision: equal to the shares to rounding.
    [1, 0.9, 0.8, 0.1, 0.05, 0.05].forEach((v, k) => expect(one.c![k]).toBeCloseTo(v, 12));
    expect(one.cDec).toBeCloseTo(0.05, 12);
    expect(one.enriched).toEqual(['keeper', 'builder']); // the hoarder is 0.05 above the decoys: not enriched
    expect(one.own).toBeCloseTo(2.7, 12);
    expect(one.G).toBeCloseTo(2.8, 12); // the plain count includes the hoarder
    const twin = r.runs.find((x) => x.arm === 'TWIN_ALL' && x.seed === 3)!;
    expect(twin.G).toBeCloseTo(1.06, 12);
    const s = r.seeds[0];
    expect(s.selected).toEqual(['keeper', 'builder']);
    expect(s.gStarOne).toBeCloseTo(2.7, 12);
    expect([s.sound, s.rises, s.stays, s.aboveTwin, s.decoysLow, s.pass]).toEqual([true, true, true, true, true, true]);
    expect(r.outcome).toBe('Grown');
    expect(r.passSeeds).toEqual([1, 2, 3, 4]);
    expect(r.meanGStarOne).toBeCloseTo(2.7, 12);
    // The twin's model bound with its own 200 copies per compartment: 1 + 3 * 200 * (1 / 325) / 8.
    expect(r.twinBound).toHaveLength(8);
    expect(r.twinBound[0].bound).toBeCloseTo(1 + (3 * 200) / 325 / 8, 12);
    expect(formatStage1(r)).toContain('OUTCOME: Grown');
  });

  it('a kind is selected only when enriched in both live runs; one that is not adds nothing, however widely carried', () => {
    const r = growStage1(stage1(() => ({ LIVE_ALL: { c: [1, 0.9, 0.2, 0.9, 0.05, 0.05] } })));
    const s = r.seeds[0];
    expect(s.selected).toEqual(['keeper']); // builder only from one gene, hoarder only from all kinds
    expect(s.gStarOne).toBeCloseTo(1.9, 12);
    expect(s.gStarAll).toBeCloseTo(1.9, 12);
    expect(s.rises).toBe(false);
    const one = r.runs.find((x) => x.arm === 'LIVE_ONE' && x.seed === 1)!;
    const all = r.runs.find((x) => x.arm === 'LIVE_ALL' && x.seed === 1)!;
    expect(one.own).toBeCloseTo(2.7, 12);
    expect(all.own).toBeCloseTo(2.8, 12);
    expect(r.outcome).toBe('Risen, not settled'); // both own counts at least 2.0, the starts keep different kinds
  });

  it('the thresholds are inclusive where the design says "at least" and "at most"', () => {
    // G* exactly 2.0, enrichment margin exactly 0.25, decoys exactly 0.25, twin exactly 1.5: all met.
    const edge = stage1(() => ({
      LIVE_ONE: { c: [1, 0.5, 0.5, 0.25, 0.25, 0.25] },
      LIVE_ALL: { c: [1, 0.5, 0.5, 0.25, 0.25, 0.25] },
      TWIN_ONE: { c: [1, 0.25, 0.25, 0, 0, 0] },
      TWIN_ALL: { c: [1, 0.25, 0.25, 0, 0, 0] },
    }));
    const r = growStage1(edge);
    expect(r.seeds[0].selected).toEqual(['keeper', 'builder']);
    expect(r.seeds[0].gStarOne).toBe(2);
    expect(r.runs.find((x) => x.arm === 'TWIN_ONE' && x.seed === 1)!.G).toBe(1.5);
    expect(r.outcome).toBe('Grown');
    // One step past each: 0.24 above the decoys is not enriched; a twin at 1.51 rises too.
    const under = growStage1(stage1(() => ({ LIVE_ONE: { c: [1, 0.49, 0.49, 0.25, 0.25, 0.25] }, LIVE_ALL: { c: [1, 0.49, 0.49, 0.25, 0.25, 0.25] } })));
    expect(under.seeds[0].selected).toEqual([]);
    expect(under.outcome).toBe('Held but not grown');
    const twinUp = growStage1(stage1(() => ({ TWIN_ONE: { c: [1, 0.26, 0.25, 0, 0, 0] } })));
    expect(twinUp.seeds[0].aboveTwin).toBe(false);
    expect(twinUp.outcome).toBe('Twin rises too');
  });

  it('"stays": both starts must be at rest, the all-kinds start at least 2.0, and the two within half a gene', () => {
    const moving = growStage1(stage1(() => ({ LIVE_ONE: { cBefore: [1, 0.6, 0.8, 0.1, 0.05, 0.05] } }))); // 2.7 against 2.4 before
    expect(moving.seeds[0].stays).toBe(false);
    expect(moving.seeds[0].rises).toBe(true);
    expect(moving.outcome).toBe('Risen, not settled');
    const apart = growStage1(stage1(() => ({ LIVE_ALL: { c: [1, 1, 1, 0.9, 0.05, 0.05] }, LIVE_ONE: { c: [1, 0.6, 0.6, 0.9, 0.05, 0.05] } }))); // 3.9 against 3.1
    expect(apart.seeds[0].stays).toBe(false);
    const still = growStage1(stage1(() => ({ LIVE_ONE: { cBefore: [1, 0.8, 0.7, 0.1, 0.05, 0.05] } }))); // 2.7 against 2.5: within 0.25
    expect(still.seeds[0].stays).toBe(true);
  });

  it('a run that is not sound has no figures: stopped early, an empty census in either window, under 10 at the end, or not held', () => {
    const cases: [Partial<Fake>, RegExp][] = [
      [{ stepsRun: 150_000 }, /stopped at step 150000/],
      [{ compsAt: { 190_000: 0 } }, /late window: 400 of 400 censuses, 1 with no compartment/],
      [{ compsAt: { 170_050: 0 } }, /"before" window: 400 of 400 censuses, 1 with no compartment/],
      [{ compsAt: { 200_000: 9 } }, /9 compartments at the last census/],
      [{ held: false }, /not held/],
    ];
    for (const [change, why] of cases) {
      const r = growStage1(stage1((seed) => (seed === 2 ? { LIVE_ONE: change } : {})));
      const run = r.runs.find((x) => x.arm === 'LIVE_ONE' && x.seed === 2)!;
      expect(run.sound).toBe(false);
      expect(run.unsound.join('; ')).toMatch(why);
      expect([run.c, run.G, run.own, run.cDec]).toEqual([null, null, null, null]);
      expect(r.seeds[1].sound).toBe(false);
      expect(r.seeds[1].pass).toBe(false);
      expect(r.seeds[1].collapse).toBe(true); // the twin with the same start is sound
      expect(r.outcome).toBe('Grown'); // three seeds still pass, and one collapsed seed is under two
    }
    // An empty census outside both windows does not make a run unsound.
    const early = growStage1(stage1((seed) => (seed === 2 ? { LIVE_ONE: { compsAt: { 100_000: 0 } } } : {})));
    expect(early.runs.find((x) => x.arm === 'LIVE_ONE' && x.seed === 2)!.sound).toBe(true);
  });

  it('the response reading sits beside the outcome: between positive in both live runs and above both twins, on 3 of 4 seeds', () => {
    const yes = growStage1(stage1(() => ({ LIVE_ONE: { between: 0.02 }, LIVE_ALL: { between: 0.03 }, TWIN_ONE: { between: 0.001 }, TWIN_ALL: { between: -0.004 } })));
    expect(yes.betweenSeeds).toEqual([1, 2, 3, 4]);
    expect(yes.selectionBetweenCompartments).toBe(true);
    expect(yes.runs[0].between).toBeCloseTo(0.02, 12);
    const twoOnly = growStage1(stage1((seed) => ({ LIVE_ONE: { between: seed <= 2 ? 0.02 : -0.01 }, TWIN_ONE: { between: 0.001 }, TWIN_ALL: { between: 0.001 } })));
    expect(twoOnly.betweenSeeds).toEqual([1, 2]);
    expect(twoOnly.selectionBetweenCompartments).toBe(false);
    expect(twoOnly.outcome).toBe('Grown'); // the outcome does not read it
    const belowTwin = growStage1(stage1(() => ({ LIVE_ONE: { between: 0.02 }, LIVE_ALL: { between: 0.02 }, TWIN_ONE: { between: 0.05 } })));
    expect(belowTwin.betweenSeeds).toEqual([]);
    const missing = growStage1(stage1(() => ({ LIVE_ONE: { between: null } })));
    expect(missing.runs.find((x) => x.arm === 'LIVE_ONE')!.between).toBe(null);
    expect(missing.selectionBetweenCompartments).toBe(false);
  });
});

describe('GROW summariser, stage 1: every outcome name, in the stated order', () => {
  const UNSOUND = { stepsRun: 120_000 };
  const HELD_ONE = [1, 0.1, 0.1, 0.1, 0.05, 0.05]; // nothing enriched: own count 1
  it.each([
    ['Grown', stage1()],
    ['Grown', stage1((seed) => (seed === 4 ? { LIVE_ONE: { c: HELD_ONE } } : {}))], // three of four seeds
    ['Grown, at the ceiling of the menu', stage1(() => ({ LIVE_ONE: { c: [1, 0.95, 0.95, 0.95, 0.05, 0.05] }, LIVE_ALL: { c: [1, 0.95, 0.95, 0.95, 0.05, 0.05] } }))],
    ['Collapse', stage1((seed) => (seed <= 2 ? { LIVE_ONE: UNSOUND } : {}))],
    ['Collapse', stage1((seed) => (seed === 1 ? { LIVE_ONE: UNSOUND } : seed === 3 ? { LIVE_ALL: { held: false } } : {}))],
    ['Twin not valid', stage1((seed) => (seed >= 3 ? { TWIN_ALL: UNSOUND } : {}))],
    ['Twin not valid', stage1((seed) => (seed <= 2 ? { LIVE_ONE: UNSOUND, TWIN_ONE: UNSOUND } : {}))], // live and twin both dead: not a collapse
    ['Twin rises too', stage1((seed) => (seed <= 2 ? { TWIN_ONE: { c: [1, 0.3, 0.3, 0.3, 0.2, 0.2] } } : {}))],
    ['Free riders', stage1((seed) => (seed <= 2 ? { LIVE_ALL: { c: [1, 0.9, 0.8, 0.1, 0.5, 0.05] } } : {}))],
    ['Kept but not gained', stage1((seed) => (seed <= 2 ? { LIVE_ONE: { c: HELD_ONE } } : {}))],
    ['Held but not grown', stage1((seed) => (seed <= 2 ? { LIVE_ONE: { c: HELD_ONE }, LIVE_ALL: { c: [1, 0.4, 0.1, 0.1, 0.05, 0.05] } } : {}))],
    ['Risen, not settled', stage1((seed) => (seed <= 2 ? { LIVE_ALL: { c: [1, 0.9, 0.1, 0.8, 0.05, 0.05] } } : {}))],
    ['Mixed', stage1((seed) => (seed === 3 ? { LIVE_ONE: { c: HELD_ONE } } : seed === 4 ? { LIVE_ONE: { c: HELD_ONE }, LIVE_ALL: { c: HELD_ONE } } : {}))],
    ['Mixed', stage1((seed) => (seed === 1 ? { LIVE_ONE: UNSOUND } : seed === 2 ? { TWIN_ONE: { c: [1, 0.3, 0.3, 0.3, 0.2, 0.2] } } : {}))],
  ] as [string, GrowFile[]][])('%s', (name, files) => {
    const r = growStage1(files);
    expect(r.outcome).toBe(name);
    expect(formatStage1(r)).toContain(`OUTCOME: ${name}`);
  });

  it('order: an earlier name wins when two rules hold', () => {
    const TWIN_UP = { c: [1, 0.3, 0.3, 0.3, 0.2, 0.2] };
    const RIDERS = { c: [1, 0.9, 0.8, 0.1, 0.5, 0.05] };
    // Collapse (seeds 1, 2) before twin not valid (seeds 3, 4).
    expect(growStage1(stage1((seed) => (seed <= 2 ? { LIVE_ONE: UNSOUND } : { TWIN_ALL: UNSOUND }))).outcome).toBe('Collapse');
    // Twin not valid before twin rises too.
    expect(growStage1(stage1((seed) => (seed <= 2 ? { TWIN_ALL: UNSOUND } : { TWIN_ONE: TWIN_UP }))).outcome).toBe('Twin not valid');
    // Twin rises too before free riders.
    expect(growStage1(stage1((seed) => (seed <= 2 ? { TWIN_ONE: TWIN_UP } : { LIVE_ONE: RIDERS }))).outcome).toBe('Twin rises too');
    // Free riders before kept but not gained.
    expect(growStage1(stage1((seed) => (seed <= 2 ? { LIVE_ALL: RIDERS } : { LIVE_ONE: { c: HELD_ONE } }))).outcome).toBe('Free riders');
    // Kept but not gained before held but not grown.
    expect(growStage1(stage1((seed) => (seed <= 2 ? { LIVE_ONE: { c: HELD_ONE } } : { LIVE_ONE: { c: HELD_ONE }, LIVE_ALL: { c: HELD_ONE } }))).outcome).toBe('Kept but not gained');
    // Held but not grown before risen, not settled.
    expect(growStage1(stage1((seed) => (seed <= 2 ? { LIVE_ONE: { c: HELD_ONE }, LIVE_ALL: { c: HELD_ONE } } : { LIVE_ALL: { c: [1, 0.9, 0.1, 0.8, 0.05, 0.05] } }))).outcome).toBe('Held but not grown');
  });

  it('"kept but not gained" reports a one-gene start that is still rising', () => {
    const rising = { c: [1, 0.5, 0.1, 0.1, 0.05, 0.05], cBefore: [1, 0.15, 0.1, 0.1, 0.05, 0.05] }; // own 1.5, 1.15 before
    const r = growStage1(stage1((seed) => (seed <= 2 ? { LIVE_ONE: rising } : seed === 3 ? { LIVE_ONE: { c: HELD_ONE } } : {})));
    expect(r.outcome).toBe('Kept but not gained');
    expect(r.stillRising).toEqual([1, 2]);
    expect(formatStage1(r)).toMatch(/Still rising .* on seeds: 1, 2/);
  });
});

describe('GROW summariser, stage 1: refusals', () => {
  it('a missing run is a technical stop', () => {
    const e = refusal(() => growStage1(stage1().slice(1)));
    expect(e.technicalStop).toBe(true);
    expect(e.reason).toBe('missing run');
    expect(e.message).toMatch(/Technical stop.*no run for LIVE_ONE seed 1/);
    // Part 1 alone (four runs) is refused too.
    const part1 = [1, 2].flatMap((seed) => ['LIVE_ONE', 'TWIN_ONE'].map((arm) => fake({ arm, seed })));
    expect(refusal(() => growStage1(part1)).reason).toBe('missing run');
    expect(refusal(() => growStage1([])).reason).toBe('missing run');
  });

  it('a non-zero residual is a technical stop: a .failed file, or a residual other than "0" in a file', () => {
    const failed = refusal(() => growStage1([...stage1().slice(1), { name: 'grow-K1-cap64-LIVE_ONE-s1.json.failed' }]));
    expect([failed.technicalStop, failed.reason]).toEqual([true, 'residual']);
    const inFile = refusal(() => growStage1(stage1((seed) => (seed === 3 ? { TWIN_ALL: { residual: '-2' } } : {}))));
    expect([inFile.technicalStop, inFile.reason]).toEqual([true, 'residual']);
    const writing = refusal(() => growStage1([...stage1(), { name: 'grow-K1-cap64-LIVE_ONE-s1.json.tmp' }]));
    expect([writing.technicalStop, writing.reason]).toEqual([true, 'missing run']);
  });

  it('a run with the wrong horizon', () => {
    const e = refusal(() => growStage1(stage1((seed) => (seed === 2 ? { LIVE_ALL: { steps: 100_000 } } : {}))));
    expect([e.technicalStop, e.reason]).toEqual([false, 'horizon']);
    expect(refusal(() => growStage1(stage1(() => Object.fromEntries(ARMS1.map((a) => [a, { steps: 50_000 }]))))).reason).toBe('horizon');
  });

  it('a seed outside 1 to 4', () => {
    const e = refusal(() => growStage1([...stage1(), fake({ arm: 'LIVE_ONE', seed: 5 })]));
    expect([e.technicalStop, e.reason]).toEqual([false, 'seeds']);
    expect(refusal(() => growStage1([...stage1(), fake({ arm: 'LIVE_ONE', seed: 49 })])).reason).toBe('seeds');
  });

  it('files from two settings', () => {
    const strength = refusal(() => growStage1(stage1((seed) => (seed === 4 ? { LIVE_ONE: { strength: 1 / 4 } } : {}))));
    expect([strength.technicalStop, strength.reason]).toEqual([false, 'two settings']);
    expect(strength.message).toMatch(/differ in growStrength/);
    const rates = refusal(() => growStage1(stage1((seed) => (seed === 1 ? { TWIN_ONE: { gain: 1 / 16384, loss: 1 / 256 } } : {}))));
    expect(rates.reason).toBe('two settings');
    // The same run twice under two tags.
    expect(refusal(() => growStage1([...stage1(), fake({ arm: 'LIVE_ONE', seed: 1, tag: 'again' })])).reason).toBe('two settings');
  });

  it('files that are not runs of this stage, or outside the frozen regime, or at odds with their own name', () => {
    expect(refusal(() => growStage1([...stage1(), fake({ arm: 'LIVE_PAY', seed: 1 })])).reason).toBe('not this stage');
    expect(refusal(() => growStage1([...stage1(), { name: 'notes.json', data: {} }])).reason).toBe('not this stage');
    expect(refusal(() => growStage1([...stage1(), { name: 'fuel-K1-cap64-GATED_PAR-s1.json', data: { summary: {}, rows: [] } }])).reason).toBe('not this stage');
    const plain = fake({ arm: 'LIVE_ONE', seed: 1 });
    delete ((plain.data as { summary: Record<string, unknown> }).summary).grow;
    expect(refusal(() => growStage1([plain, ...stage1().slice(1)])).reason).toBe('not this stage');
    const all = (change: Partial<Fake>) => stage1(() => Object.fromEntries(ARMS1.map((a) => [a, change])));
    expect(refusal(() => growStage1(all({ config: { capPerTile: 32 } }))).reason).toBe('regime');
    expect(refusal(() => growStage1(all({ config: { diffF: 0.3 } }))).reason).toBe('regime');
    expect(refusal(() => growStage1(all({ config: { growKinds: ['keeper', 'builder', 'hoarder', 'none'] }, grow: { menu: ['keeper', 'builder', 'hoarder', 'none'] } }))).reason).toBe('regime');
    expect(refusal(() => growStage1(all({ grow: { carryMin: 4 } }))).reason).toBe('regime');
    expect(refusal(() => growStage1(all({ summary: { protocol: { ...PROTOCOL, census: 100 } } }))).reason).toBe('regime');
    expect(refusal(() => growStage1(all({ strength: 1 / 3 }))).reason).toBe('regime');
    expect(refusal(() => growStage1(all({ gain: 1 / 4096, loss: 1 / 256 }))).reason).toBe('regime');
    expect(refusal(() => growStage1(all({ gain: 0 }))).reason).toBe('regime');
    const one = (change: Partial<Fake>) => stage1((seed) => (seed === 1 ? { LIVE_ONE: change } : {}));
    expect(refusal(() => growStage1(one({ summary: { seed: 2 } }))).reason).toBe('inconsistent');
    expect(refusal(() => growStage1(one({ config: { growNeutral: true } }))).reason).toBe('inconsistent');
    expect(refusal(() => growStage1(one({ grow: { founders: KINDS } }))).reason).toBe('inconsistent');
    expect(refusal(() => growStage1(one({ summary: { held: true, lateMeanCompartments: 3 } }))).reason).toBe('inconsistent');
    // A file with other things in the directory that do not end in .json is not read.
    expect(growStage1([...stage1(), { name: 'sweep.log' }, { name: 'README.md' }]).outcome).toBe('Grown');
  });

  it('a file whose records disagree with each other: the settings it recorded, its census table, its report rows, its windows', () => {
    const one = (change: Partial<Fake>) => stage1((seed) => (seed === 1 ? { TWIN_ONE: change } : {}));
    // The settings the run recorded against its configuration.
    for (const grow of [{ twin: false }, { strength: 1 / 4 }, { gain: 1 / 16384 }, { loss: 1 / 256 }, { strengthQ10: 128 }, { gainEffective: 0 }, { lossEffective: 1 / 256 }, { menu: ['keeper', 'none'] }]) {
      expect(refusal(() => growStage1(one({ grow }))).reason).toBe('inconsistent');
    }
    // The census table: a twin whose carriers say 1.6 genes while its recorded gene count says 1.0 would
    // otherwise pass as a quiet twin.
    const edit = (change: (d: FakeData) => void): GrowFile[] => {
      const files = stage1();
      change(dataOf(files.find((f) => f.name.includes('TWIN_ONE-s1'))!));
      return files;
    };
    const lying = edit((d) => { for (const r of d.growSeries.rows) { r[7] = 60; } }); // keeper carried by 60 of 100, the sums left alone
    expect(refusal(() => growStage1(lying)).message).toMatch(/the gene count is not the paying kinds' carriers added up/);
    expect(refusal(() => growStage1(edit((d) => { d.growSeries.rows[10][10] = 7; }))).message).toMatch(/the decoy count is not/);
    expect(refusal(() => growStage1(edit((d) => { d.growSeries.rows[10][7] = 101; d.growSeries.rows[10][4] += 99; }))).message).toMatch(/more compartments than there are/);
    expect(refusal(() => growStage1(edit((d) => { d.growSeries.rows[10][3] = 1.5; }))).message).toMatch(/whole numbers/);
    expect(refusal(() => growStage1(edit((d) => { d.growSeries.rows[10][0] = 450; }))).message).toMatch(/is for step 450, not 500/);
    expect(refusal(() => growStage1(edit((d) => { d.growSeries.rows.splice(3000, 1); }))).message).toMatch(/the series has 4000 rows/);
    expect(refusal(() => growStage1(edit((d) => { d.growSeries.rows.push(d.growSeries.rows[4000].slice()); }))).message).toMatch(/the series has 4002 rows/);
    expect(refusal(() => growStage1(edit((d) => { d.growSeries.rows[10][2] = 0; }))).message).toMatch(/area or copies/);
    // The report rows and the windows are the series'.
    expect(refusal(() => growStage1(edit((d) => { d.rows[5].compartments = 99; }))).message).toMatch(/report row of step 12000 disagrees/);
    expect(refusal(() => growStage1(edit((d) => { d.rows.pop(); }))).message).toMatch(/99 report rows/);
    expect(refusal(() => growStage1(edit((d) => { (d.summary.grow.late as Record<string, unknown>).meanGeneCount = 1; }))).message).toMatch(/window the run recorded/);
    expect(refusal(() => growStage1(edit((d) => { delete d.summary.grow.before; }))).message).toMatch(/window the run recorded/);
    for (const e of [refusal(() => growStage1(lying)), refusal(() => growStage1(edit((d) => { d.rows.pop(); })))]) expect([e.reason, e.technicalStop]).toEqual(['inconsistent', false]);
    // An addition series in a run that has no addition.
    expect(refusal(() => growStage1(edit((d) => { d.addSeries = { columns: [], rows: [] }; }))).reason).toBe('inconsistent');
  });

  it('the response windows must be the protocol\'s: a run that says its one window is the whole run is refused', () => {
    const all = stage1(() => Object.fromEntries(ARMS1.map((a) => [a, { grow: { responseWindowSteps: 200_000 } }])));
    const e = refusal(() => growStage1(all));
    expect(e.reason).toBe('regime');
    expect(e.message).toMatch(/response windows of 200000 steps/);
    // With the protocol's windows all 50 must be there: a run with one finite window gets no reading.
    const sparse = stage1();
    for (const f of sparse) for (const row of dataOf(f).rows) if (row.step !== 200_000) (row.grow as Record<string, unknown>).resp = null;
    const r = growStage1(sparse);
    expect(r.runs.every((x) => x.between === null)).toBe(true);
    expect(r.selectionBetweenCompartments).toBe(false);
  });
});

// ---- Stage 0 --------------------------------------------------------------------------------------------------

/** Stage 0a's two GATED_PAR files as the first-rung runner writes them. */
function stage0a(change: (seed: number) => Record<string, unknown> = () => ({})): GrowFile[] {
  return [1, 2].map((seed) => ({
    name: `fuel-a1e5-K1-cap64-GATED_PAR-s${seed}.json`,
    data: {
      summary: { seed, steps: 50_000, stepsRun: 50_000, residual: '0', held: true, lateMeanCompartments: 140, config: defaultDropGenesConfig({ ...REGIME, seed }), ...change(seed) },
      rows: Array.from({ length: 25 }, (_, i) => ({ step: (i + 1) * 2000, compartments: 140, meanArea: 8 })),
    },
  }));
}
const STRENGTHS = [1 / 16, 1 / 8, 1 / 4];
function stage0b(per: (strength: number, seed: number) => Partial<Fake> = () => ({})): GrowFile[] {
  return STRENGTHS.flatMap((strength) => [1, 2].map((seed) => fake({ arm: 'LIVE_PAY', seed, steps: 20_000, strength, gain: 0, loss: 0, tag: `s${1 / strength}`, area: 9, ...per(strength, seed) })));
}

describe('GROW summariser, stage 0b: does a full genome still make compartments?', () => {
  it('a strength keeps the regime when on both seeds the late tenth has 10 compartments and at most twice stage 0a\'s area', () => {
    const r = growStage0b(stage0b(), stage0a());
    expect(r.keeps).toEqual(STRENGTHS);
    expect(r.stop).toBe(false);
    expect(r.runs).toHaveLength(6);
    expect(r.runs[0].late.expected).toBe(40); // steps 18,001 to 20,000
    expect(r.runs[0].baseArea).toBe(8);
    expect(r.runs[0].late.meanArea).toBe(9);
    expect(formatStage0b(r)).toContain('DECISION: go on to stage 0c');
    // Twice the area exactly still keeps; more does not, and one seed is enough to lose a strength.
    expect(growStage0b(stage0b(() => ({ area: 16 })), stage0a()).keeps).toEqual(STRENGTHS);
    const big = growStage0b(stage0b((s, seed) => (s === 1 / 4 && seed === 2 ? { area: 17 } : {})), stage0a());
    expect(big.keeps).toEqual([1 / 16, 1 / 8]);
    const few = growStage0b(stage0b((s) => (s === 1 / 16 ? { comps: 9 } : {})), stage0a());
    expect(few.keeps).toEqual([1 / 8, 1 / 4]);
    const emptyCensus = growStage0b(stage0b((s, seed) => (s === 1 / 8 && seed === 1 ? { compsAt: { 19_000: 0 } } : {})), stage0a());
    expect(emptyCensus.keeps).toEqual([1 / 16, 1 / 4]);
    const died = growStage0b(stage0b((s) => (s === 1 / 4 ? { stepsRun: 12_000 } : {})), stage0a());
    expect(died.keeps).toEqual([1 / 16, 1 / 8]);
  });

  it('stops when no strength keeps the regime', () => {
    const r = growStage0b(stage0b(() => ({ area: 30 })), stage0a());
    expect(r.keeps).toEqual([]);
    expect(r.stop).toBe(true);
    expect(formatStage0b(r)).toContain('DECISION: stop: no strength keeps the regime');
  });

  it('refuses without stage 0a, with a missing run, a wrong horizon, a seed above 2, or gain or loss on', () => {
    expect(refusal(() => growStage0b(stage0b(), undefined)).reason).toBe('stage 0');
    const noSeed = refusal(() => growStage0b(stage0b(), stage0a().slice(1)));
    expect([noSeed.technicalStop, noSeed.reason]).toEqual([true, 'missing run']); // a missing baseline run is a technical stop
    const failed = refusal(() => growStage0b(stage0b(), [...stage0a(), { name: 'fuel-a1e5-K1-cap64-GATED_PAR-s2.json.failed' }]));
    expect([failed.technicalStop, failed.reason]).toEqual([true, 'residual']);
    const writing = refusal(() => growStage0b(stage0b(), [...stage0a(), { name: 'fuel-a1e5-K1-cap64-GATED_CLEAN-s1.json.tmp' }]));
    expect([writing.technicalStop, writing.reason]).toEqual([true, 'missing run']);
    const twice = refusal(() => growStage0b(stage0b(), [...stage0a(), { ...stage0a()[0], name: 'again-K1-cap64-GATED_PAR-s1.json' }]));
    expect([twice.technicalStop, twice.reason]).toEqual([false, 'two settings']);
    expect(refusal(() => growStage0b(stage0b(), stage0a((seed) => (seed === 2 ? { residual: '1' } : {})))).technicalStop).toBe(true);
    expect(refusal(() => growStage0b(stage0b(), stage0a((seed) => (seed === 1 ? { held: false } : {})))).reason).toBe('stage 0');
    expect(refusal(() => growStage0b(stage0b(), stage0a(() => ({ config: defaultDropGenesConfig({ ...REGIME, capPerTile: 16, seed: 1 }) })))).reason).toBe('stage 0');
    const missing = refusal(() => growStage0b(stage0b().slice(0, 5), stage0a()));
    expect([missing.technicalStop, missing.reason]).toEqual([true, 'missing run']);
    expect(refusal(() => growStage0b(stage0b(() => ({ steps: 50_000 })), stage0a())).reason).toBe('horizon');
    expect(refusal(() => growStage0b([...stage0b(), fake({ arm: 'LIVE_PAY', seed: 3, steps: 20_000, gain: 0, loss: 0 })], stage0a())).reason).toBe('seeds');
    expect(refusal(() => growStage0b(stage0b(() => ({ loss: 1 / 64 })), stage0a())).reason).toBe('regime');
    expect(refusal(() => growStage0b(stage0b((s) => (s === 1 / 8 ? { strength: 1 / 2 } : {})), stage0a())).reason).toBe('two settings');
    expect(refusal(() => growStage0b(stage0b((s, seed) => (seed === 1 ? { residual: '3' } : {})), stage0a())).technicalStop).toBe(true);
  });
});

type Shares = Partial<Record<string, number | ((step: number) => number)>>;
/** The 28 runs of stage 0c. `late` gives a set's late carrier share by "SET strength", for example "KEEPER 1/8"; default 0.5. */
function stage0c(late: Shares = {}, per: (set: string, strength: number, seed: number) => Partial<Fake> = () => ({})): GrowFile[] {
  const out: GrowFile[] = [];
  const add = (set: string, strength: number, seed: number) => {
    const key = `${set} ${strength === 0 ? '0' : `1/${1 / strength}`}`;
    const v = late[`${key} s${seed}`] ?? late[key] ?? 0.5;
    out.push(fake({
      arm: `ADD_${set}`, seed, steps: 50_000, strength, gain: 0, loss: 0, tag: `x${strength === 0 ? 0 : 1 / strength}`,
      share: typeof v === 'function' ? v : () => v, ...per(set, strength, seed),
    }));
  };
  for (const seed of [1, 2]) {
    for (const set of ['KEEPER', 'BUILDER', 'HOARDER', 'ALL3']) for (const s of STRENGTHS) add(set, s, seed);
    add('DECOY', 0, seed);
    add('ALL3', 0, seed);
  }
  return out;
}

describe('GROW summariser, stage 0c: do carriers spread in a full arena?', () => {
  const ramp = (reach: number) => (step: number) => (step >= reach ? 0.95 : 0.5);

  it('picks the smallest strength that keeps the regime and at which two single kinds pay; reads the spread time and the rate to try first', () => {
    const files = stage0c({ 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.8, 'KEEPER 1/4': 0.9, 'BUILDER 1/4': 0.9, 'HOARDER 1/4': 0.9, 'KEEPER 1/16': 0.9, 'ALL3 1/8': ramp(12_000) });
    const r = growStage0c(files, stage0a(), stage0b());
    expect(r.runs).toHaveLength(28);
    expect(r.decision).toBe('go on');
    expect(r.strength).toBe(1 / 8); // one kind pays at 1/16, two at 1/8
    expect(r.pays.filter((p) => p.pays).map((p) => `${p.set} ${p.strength}`)).toEqual(['KEEPER 0.0625', 'KEEPER 0.125', 'KEEPER 0.25', 'BUILDER 0.125', 'BUILDER 0.25', 'HOARDER 0.25', 'ALL3 0.125']);
    expect(r.spreadTime).toEqual([2000, 2000]); // first held at step 12,000, 2,000 steps after the addition
    expect(r.rateFirst).toBe('R1');
    expect(r.uninformative).toEqual([]);
    const quiet = r.runs.find((x) => x.set === 'HOARDER' && x.strength === 1 / 16 && x.seed === 1)!;
    expect(quiet.compartmentsAtAddition).toBe(140);
    expect(quiet.shareAfter).toBe(0.5);
    expect(quiet.shareLate).toBe(0.5);
    expect(quiet.spreadTime).toBe(null);
    expect(formatStage0c(r)).toContain('DECISION: go on');
    // A slower spread, or one never reached, orders R2 first.
    expect(growStage0c(stage0c({ 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.8, 'ALL3 1/8': ramp(13_250) }), stage0a(), stage0b()).spreadTime).toEqual([3250, 3250]);
    expect(growStage0c(stage0c({ 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.8, 'ALL3 1/8': ramp(13_250) }), stage0a(), stage0b()).rateFirst).toBe('R2');
    const never = growStage0c(stage0c({ 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.8, 'ALL3 1/8 s2': 0.85, 'ALL3 1/8 s1': ramp(11_000) }), stage0a(), stage0b());
    expect(never.spreadTime).toEqual([1000, null]);
    expect(never.rateFirst).toBe('R2');
    // The line of descent counts of the last census are passed through.
    expect(quiet.routes).toEqual([50, 0, 0, 50, 0]);
  });

  it('a strength that does not keep the regime at stage 0b is not chosen', () => {
    const files = stage0c({ 'KEEPER 1/16': 0.9, 'BUILDER 1/16': 0.9, 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.9 });
    expect(growStage0c(files, stage0a(), stage0b()).strength).toBe(1 / 16);
    const lost16 = stage0b((s) => (s === 1 / 16 ? { area: 40 } : {}));
    const r = growStage0c(files, stage0a(), lost16);
    expect(r.keeps).toEqual([1 / 8, 1 / 4]);
    expect(r.strength).toBe(1 / 8);
    expect(refusal(() => growStage0c(files, stage0a(), stage0b(() => ({ area: 40 })))).reason).toBe('stage 0'); // stage 0b stopped the line
    expect(refusal(() => growStage0c(files, stage0a(), undefined)).reason).toBe('stage 0');
  });

  it('a set pays only with its share at 0.75 and its control under 0.75, on both seeds', () => {
    // 0.75 exactly pays; 0.74 does not; one seed is not enough.
    const r = growStage0c(stage0c({ 'KEEPER 1/8': 0.75, 'BUILDER 1/8': 0.74, 'HOARDER 1/8 s1': 0.9, 'HOARDER 1/8 s2': 0.6 }), stage0a(), stage0b());
    const at = (set: string) => r.pays.find((p) => p.set === set && p.strength === 1 / 8)!.pays;
    expect([at('KEEPER'), at('BUILDER'), at('HOARDER')]).toEqual([true, false, false]);
    expect(r.strength).toBe(null);
    expect(r.decision).toBe('stop: at no strength do two kinds pay');
    expect([r.spreadTime, r.rateFirst]).toEqual([null, null]);
    // The decoy control at 0.75 on one seed: single kinds cannot pay (that seed has no contrast), the assay is not yet called uninformative.
    const oneSeed = growStage0c(stage0c({ 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.9, 'DECOY 0 s1': 0.8 }), stage0a(), stage0b());
    expect(oneSeed.pays.filter((p) => p.pays)).toEqual([]);
    expect(oneSeed.uninformative).toEqual([]);
    expect(oneSeed.decision).toBe('stop: at no strength do two kinds pay');
    // The all-three set is matched with all three at strength 0, the singles with the decoy.
    const all3 = growStage0c(stage0c({ 'ALL3 1/8': 0.9, 'ALL3 0 s2': 0.8, 'KEEPER 1/4': 0.9, 'BUILDER 1/4': 0.9 }), stage0a(), stage0b());
    expect(all3.pays.find((p) => p.set === 'ALL3' && p.strength === 1 / 8)!.pays).toBe(false);
    expect(all3.strength).toBe(1 / 4);
  });

  it('the assay is uninformative when a control reaches 0.75 on both seeds', () => {
    const decoy = growStage0c(stage0c({ 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.9, 'DECOY 0': 0.8 }), stage0a(), stage0b());
    expect(decoy.uninformative).toEqual(['one decoy']);
    expect(decoy.decision).toBe('stop: the assay is uninformative, redesign it');
    expect(decoy.strength).toBe(null);
    const zero = growStage0c(stage0c({ 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.9, 'ALL3 0': 0.75 }), stage0a(), stage0b());
    expect(zero.uninformative).toEqual(['all three at strength 0']);
    expect(formatStage0c(zero)).toContain('DECISION: stop: the assay is uninformative, redesign it');
  });

  it('a technical stop when the arena is not full at the addition; refusals as elsewhere', () => {
    // 125 compartments against 90% of stage 0a's 140 = 126.
    const thin = refusal(() => growStage0c(stage0c({}, (set, s, seed) => (set === 'HOARDER' && s === 1 / 4 && seed === 2 ? { compsAtAddition: 125 } : {})), stage0a(), stage0b()));
    expect([thin.technicalStop, thin.reason]).toEqual([true, 'stage 0']);
    expect(growStage0c(stage0c({}, () => ({ compsAtAddition: 126 })), stage0a(), stage0b()).decision).toBe('stop: at no strength do two kinds pay');
    const missing = refusal(() => growStage0c(stage0c().slice(0, 27), stage0a(), stage0b()));
    expect([missing.technicalStop, missing.reason]).toEqual([true, 'missing run']);
    expect(refusal(() => growStage0c(stage0c({}, () => ({ steps: 20_000 })), stage0a(), stage0b())).reason).toBe('horizon');
    expect(refusal(() => growStage0c(stage0c({}, () => ({ loss: 1 / 64 })), stage0a(), stage0b())).reason).toBe('regime');
    expect(refusal(() => growStage0c([...stage0c(), fake({ arm: 'ADD_DECOY', seed: 1, steps: 50_000, strength: 1 / 8, gain: 0, loss: 0, tag: 'extra' })], stage0a(), stage0b())).reason).toBe('two settings');
    expect(refusal(() => growStage0c(stage0c({}, (set, s, seed) => (set === 'KEEPER' && seed === 1 ? { grow: { addition: null } } : {})), stage0a(), stage0b())).reason).toBe('inconsistent');
    expect(refusal(() => growStage0c(stage0c(), undefined, stage0b())).reason).toBe('stage 0');
  });

  it('refuses a run whose addition record or addition series disagrees with its census table', () => {
    const edit = (which: string, change: (d: FakeData) => void): GrowFile[] => {
      const files = stage0c({ 'KEEPER 1/8': 0.9, 'BUILDER 1/8': 0.9 });
      change(dataOf(files.find((f) => f.name === which)!));
      return files;
    };
    const keeper = 'x8-K1-cap64-ADD_KEEPER-s1.json';
    const all3 = 'x8-K1-cap64-ADD_ALL3-s1.json';
    const go = (files: GrowFile[]) => growStage0c(files, stage0a(), stage0b());
    expect(go(edit(keeper, () => {})).decision).toBe('go on');
    // The technical stop cannot be dodged by recording more compartments than the census of the addition had.
    const thin = stage0c({}, (set, s, seed) => (set === 'KEEPER' && s === 1 / 8 && seed === 1 ? { compsAtAddition: 100 } : {}));
    expect(refusal(() => go(thin)).technicalStop).toBe(true);
    (dataOf(thin.find((f) => f.name === keeper)!).summary.grow.addition as Record<string, unknown>).compartments = 140;
    const dodge = refusal(() => go(thin));
    expect([dodge.technicalStop, dodge.reason]).toEqual([false, 'inconsistent']);
    expect(dodge.message).toMatch(/records 140 compartments, the census of that step has 100/);
    // A carrier share the census table does not bear out: the keeper "carried" by 90 of 100 in the addition
    // series while the census table has it carried by none.
    const unbacked = edit(keeper, (d) => {
      for (const r of d.growSeries.rows) { r[4] -= r[7]; r[7] = 0; }
      d.summary.grow.late = growWindow(d.growSeries.rows, 50, 45_000, 50_000, 6); // the windows redone to match, so only the addition disagrees
      d.summary.grow.before = growWindow(d.growSeries.rows, 50, 40_000, 45_000, 6);
    });
    expect(refusal(() => go(unbacked)).message).toMatch(/90 carriers of the set, but 0 compartments carry its rarest kind/);
    // The all-three set may have fewer joint carriers than its rarest kind, never more.
    expect(go(edit(all3, (d) => { for (const r of d.addSeries.rows.slice(1)) { r[2] -= 5; r[3] -= 5; r[6] += 5; } })).decision).toBe('go on');
    expect(refusal(() => go(edit(all3, (d) => { const r = d.addSeries.rows[9]; r[2] += 1; r[3] += 1; r[6] -= 1; }))).reason).toBe('inconsistent');
    // The table itself: cadence, duplicates, columns, sums, compartments.
    expect(refusal(() => go(edit(keeper, (d) => { d.addSeries.rows.splice(40, 1); }))).message).toMatch(/addition series has 800 rows/);
    expect(refusal(() => go(edit(keeper, (d) => { d.addSeries.rows[41] = d.addSeries.rows[40].slice(); }))).message).toMatch(/addition row 41 is for step 12000, not 12050/);
    expect(refusal(() => go(edit(keeper, (d) => { d.addSeries.columns = ['step', 'compartments', 'carriers']; }))).message).toMatch(/addition series columns/);
    expect(refusal(() => go(edit(keeper, (d) => { d.addSeries.rows[7][3] -= 1; }))).message).toMatch(/do not add up/);
    expect(refusal(() => go(edit(keeper, (d) => { d.addSeries.rows[7][1] += 1; d.addSeries.rows[7][6] += 1; }))).message).toMatch(/compartments in the addition series/);
    expect(refusal(() => go(edit(keeper, (d) => { (d.summary.grow.addition as Record<string, unknown>).carriersAfter = 1; }))).message).toMatch(/carriers disagree/);
    expect(refusal(() => go(edit(keeper, (d) => { (d.summary.grow.addition as Record<string, unknown>).received = 500; }))).message).toMatch(/counts do not fit/);
  });
});

describe('GROW summariser, stage 0d: are genes kept against loss?', () => {
  const stage0d = (loss: number, per: (arm: string, seed: number) => Partial<Fake> = () => ({})): GrowFile[] =>
    [1, 2].flatMap((seed) => ['LIVE_ALL', 'TWIN_ALL'].map((arm) => fake({ arm, seed, steps: 50_000, gain: 0, loss, ...per(arm, seed) })));

  it('goes on when on both seeds the live late gene count is at least 2.0 and the larger decoy at most 0.25', () => {
    const r = growStage0d(stage0d(1 / 64));
    expect(r.rates).toBe('R1');
    expect(r.goOn).toBe(true);
    expect(r.decision).toBe('go on to stage 1');
    expect(r.runs.find((x) => x.arm === 'LIVE_ALL' && x.seed === 1)!.G).toBeCloseTo(2.8, 12);
    expect(r.runs[0].late.expected).toBe(100); // steps 45,001 to 50,000
    expect(formatStage0d(r)).toContain('DECISION: go on to stage 1');
    // 2.0 and 0.25 exactly are enough.
    expect(growStage0d(stage0d(1 / 256, (arm) => (arm === 'LIVE_ALL' ? { c: [1, 0.5, 0.25, 0.25, 0.25, 0.25] } : {}))).goOn).toBe(true);
  });

  it('a failure at R1 is repeated once at R2; a failure at R2 stops the line', () => {
    const lowG = (arm: string, seed: number): Partial<Fake> => (arm === 'LIVE_ALL' && seed === 2 ? { c: [1, 0.5, 0.3, 0.1, 0.05, 0.05] } : {});
    const r1 = growStage0d(stage0d(1 / 64, lowG));
    expect(r1.seeds).toEqual([{ seed: 1, ok: true }, { seed: 2, ok: false }]);
    expect(r1.decision).toBe('repeat once at R2');
    const r2 = growStage0d(stage0d(1 / 256, lowG));
    expect(r2.rates).toBe('R2');
    expect(r2.decision).toBe('stop: the prediction for stage 1 is held but not grown');
    // Decoys too widely carried fail it as well, and so does a live run with no late figure.
    expect(growStage0d(stage0d(1 / 64, (arm) => (arm === 'LIVE_ALL' ? { c: [1, 0.9, 0.9, 0.9, 0.3, 0.1] } : {}))).goOn).toBe(false);
    expect(growStage0d(stage0d(1 / 64, (arm, seed) => (arm === 'LIVE_ALL' && seed === 1 ? { stepsRun: 30_000 } : {}))).goOn).toBe(false);
    expect(growStage0d(stage0d(1 / 64, (arm, seed) => (arm === 'LIVE_ALL' && seed === 1 ? { compsAt: { 46_000: 0 } } : {}))).goOn).toBe(false);
    // The twin stops nothing here.
    expect(growStage0d(stage0d(1 / 64, (arm) => (arm === 'TWIN_ALL' ? { c: [1, 0.9, 0.9, 0.9, 0.9, 0.9] } : {}))).goOn).toBe(true);
  });

  it('refuses a missing run, gain on, a loss that is neither pair\'s, and the one-gene start', () => {
    const missing = refusal(() => growStage0d(stage0d(1 / 64).slice(0, 3)));
    expect([missing.technicalStop, missing.reason]).toEqual([true, 'missing run']);
    expect(refusal(() => growStage0d(stage0d(1 / 64, () => ({ gain: 1 / 4096 })))).reason).toBe('regime');
    expect(refusal(() => growStage0d(stage0d(1 / 128))).reason).toBe('regime');
    expect(refusal(() => growStage0d([...stage0d(1 / 64), fake({ arm: 'LIVE_ONE', seed: 1, steps: 50_000, gain: 0 })])).reason).toBe('not this stage');
    expect(refusal(() => growStage0d(stage0d(1 / 64, () => ({ steps: 200_000 })))).reason).toBe('horizon');
  });
});

describe('GROW arrival readout (PLAN.md section 4)', () => {
  it('reads part 1 alone: first carriage per kind, carriage at each quarter, and the one-sided reading', () => {
    const part1 = (one: Partial<Fake>) => [1, 2].flatMap((seed) => [fake({ arm: 'LIVE_ONE', seed, ...one }), fake({ arm: 'TWIN_ONE', seed })]);
    const r = growArrival(part1({}));
    expect(r.runs.map((x) => `${x.arm} ${x.seed}`)).toEqual(['LIVE_ONE 1', 'TWIN_ONE 1', 'LIVE_ONE 2', 'TWIN_ONE 2']);
    expect(r.runs[0].firstCarried).toEqual([0, 0, 0, 0, 0, 0]);
    expect(r.runs[0].carriageAt.map((c) => c.step)).toEqual([50_000, 100_000, 150_000, 200_000]);
    expect(r.runs[0].carriageAt[3].carriage).toEqual([1, 0.9, 0.8, 0.1, 0.05, 0.05]); // one census: exact
    expect(r.runs[0].own).toBeCloseTo(2.7, 12);
    expect(r.cannotBeGrown).toBe(false);
    expect(formatArrival(r)).toContain('undecided until all 16 runs exist');
    // LIVE_ONE sound with G' under 2.0 on both seeds: the outcome cannot be "grown".
    const low = growArrival(part1({ c: [1, 0.1, 0.1, 0.1, 0.05, 0.05] }));
    expect(low.cannotBeGrown).toBe(true);
    expect(formatArrival(low)).toContain('cannot be "grown"');
    // Not sound on a seed: nothing is said.
    expect(growArrival(part1({ c: [1, 0.1, 0.1, 0.1, 0.05, 0.05], held: false })).cannotBeGrown).toBe(false);
    // The reported arms are read too; a stage 0c run is not.
    expect(growArrival([fake({ arm: 'LIVE_ONE_UNGATED', seed: 1, stepsRun: 9_000 })]).runs[0].sound).toBe(false);
    expect(refusal(() => growArrival([fake({ arm: 'ADD_KEEPER', seed: 1 })])).reason).toBe('not this stage');
    // Stage 1's strength and rate pair, as the summariser requires them.
    expect(refusal(() => growArrival(part1({ strength: 1 / 2 }).filter((f) => f.name.includes('LIVE_ONE')))).reason).toBe('regime');
    expect(refusal(() => growArrival([fake({ arm: 'LIVE_ONE', seed: 1, gain: 0 }), fake({ arm: 'LIVE_ONE', seed: 2, gain: 0 })])).reason).toBe('regime');
  });
});

describe('GROW shared readings (grow-lib.ts)', () => {
  it('founders and test sets by arm', () => {
    expect(growFounderNames(GROW_MENU, 'core')).toEqual(['core']);
    expect(growFounderNames(GROW_MENU, 'paying')).toEqual(['core', 'keeper', 'builder', 'hoarder']);
    expect(growFounderNames(GROW_MENU, 'all')).toEqual(KINDS);
    expect(growAddNames(GROW_MENU, 'paying')).toEqual(['keeper', 'builder', 'hoarder']);
    expect(growAddNames(GROW_MENU, 'decoy')).toEqual(['decoyA']);
    expect(growAddNames(GROW_MENU, 'hoarder')).toEqual(['hoarder']);
    expect(growKindIndices(GROW_MENU, ['decoyB', 'core', 'builder'])).toEqual([0, 2, 5]);
    expect(() => growKindIndices(GROW_MENU, ['light'])).toThrow(/Unknown kind/);
    expect(() => growKindIndices(GROW_MENU, ['core', 'core'])).toThrow(/twice/);
    expect(Object.keys(GROW_ARMS).filter((a) => GROW_ARMS[a].twin)).toEqual(['TWIN_ONE', 'TWIN_ALL']);
  });

  it('a window is the censuses after `from` up to `to`; carriage is the mean of per-census shares, not pooled', () => {
    // Two censuses: 10 compartments with 10 carriers, 90 compartments with 0. Mean share 0.5; pooled it would be 0.1.
    const rows = [[0, 5, 40, 100, 5, 0, 5], [50, 10, 80, 2000, 10, 0, 10], [100, 90, 720, 9000, 0, 0, 0]];
    const w = growWindow(rows, 50, 0, 100, 1);
    expect([w.expected, w.present, w.empty, w.complete, w.minCompartments]).toEqual([2, 2, 0, true, 10]);
    expect(w.carriage).toEqual([0.5]);
    expect(w.meanGeneCount).toBe(0.5);
    expect(w.meanCompartments).toBe(50);
    expect(w.meanArea).toBe(8);
    expect(w.meanCopies).toBe(150);
    // A census with no compartment, or a missing one: no figure.
    const hole = growWindow([[50, 10, 80, 2000, 10, 0, 10], [100, 0, 0, 0, 0, 0, 0]], 50, 0, 100, 1);
    expect([hole.complete, hole.empty, hole.carriage, hole.meanGeneCount]).toEqual([false, 1, null, null]);
    const short = growWindow([[50, 10, 80, 2000, 10, 0, 10]], 50, 0, 100, 1);
    expect([short.complete, short.present, short.carriage]).toEqual([false, 1, null]);
    expect(() => growWindow([[50, 1, 1, 1, 1, 0, 1], [50, 1, 1, 1, 1, 0, 1]], 50, 0, 100, 1)).toThrow(/two rows/);
    expect(growFirstCarried([[0, 5, 0, 0, 0, 0, 5, 0], [50, 5, 0, 0, 0, 0, 5, 0], [100, 5, 0, 0, 0, 0, 5, 2]], 2)).toEqual([0, 100]);
    expect(growCarriageAt(rows, 50, 1)).toEqual([1]);
    expect(growCarriageAt(rows, 150, 1)).toBe(null);
  });

  it('spread time: from the addition to the first census after which the share stays at 0.9 for 2,000 steps', () => {
    const series = (share: (s: number) => number, n = 100) => Array.from({ length: 801 }, (_, i) => [10_000 + i * 50, n, Math.round(share(10_000 + i * 50) * n)]);
    expect(growSpreadTime(series(() => 0.95), 50, 10_000, 50_000)).toBe(0); // never negative
    expect(growSpreadTime(series((s) => (s >= 14_000 ? 0.9 : 0.5)), 50, 10_000, 50_000)).toBe(4000);
    expect(growSpreadTime(series(() => 0.89), 50, 10_000, 50_000)).toBe(null);
    // A flicker does not count: 0.9 for 1,950 steps, then a dip, then held from step 20,000.
    const flicker = (s: number) => (s >= 12_000 && s < 13_950 ? 0.95 : s >= 20_000 ? 0.95 : 0.5);
    expect(growSpreadTime(series(flicker), 50, 10_000, 50_000)).toBe(10_000);
    // Reached too late to be held for 2,000 steps inside the run.
    expect(growSpreadTime(series((s) => (s >= 48_050 ? 1 : 0)), 50, 10_000, 50_000)).toBe(null);
    expect(growSpreadTime(series((s) => (s >= 48_000 ? 1 : 0)), 50, 10_000, 50_000)).toBe(38_000);
    // A census with no compartment breaks the run of censuses.
    const rows = series(() => 1);
    rows[20][1] = 0;
    expect(growSpreadTime(rows, 50, 10_000, 50_000)).toBe(1050);
    expect(growCarrierShare(series(() => 0.8), 50, 45_000, 50_000)).toBeCloseTo(0.8, 12);
    expect(growCarrierShare(rows, 50, 10_000, 12_000)).toBe(null);
  });
});

describe('GROW aggregate tie check (grow-tie-check.ts)', () => {
  const stored = (): TieFile => ({
    summary: { label: 'x', seed: 1, steps: 4000, stepsRun: 4000, census: 2000, held: true, deaths: 7, seconds: 10, stepsPerSecond: 400, config: { seed: 1, genes: 1, kRep: 0.2 }, heredityParasite: { pairs: 3, parentR: 0.5 } },
    rows: [{ step: 2000, compartments: 100, meanCopies: 180.5, totals: [900, 40] }, { step: 4000, compartments: 101, meanCopies: 181.5, totals: [905, 42] }],
  });
  const grown = (): TieFile => ({
    summary: {
      label: 'x', seed: 1, steps: 4000, held: true, deaths: 7, seconds: 12, stepsPerSecond: 333, heredityParasite: { parentR: 0.5, pairs: 3 },
      config: { seed: 1, genes: 1, kRep: 0.2, growKinds: ['keeper', 'none'], growStrength: 0.25, growGain: 0, growLoss: 0, growNeutral: false },
      census: 2000, stepsRun: 4000,
      grow: { founders: ['core'], addition: null, firstCarried: [0, null, null], tallies: { births: [50, 9, 0, 0], gained: [0, 0, 0, 0], lost: [0, 0, 0, 0] } },
    },
    rows: [
      { step: 2000, compartments: 100, meanCopies: 180.5, totals: [900, 40, 0, 0], grow: { carriage: [1, 0, 0] } },
      { step: 4000, compartments: 101, meanCopies: 181.5, totals: [905, 42, 0, 0], grow: { carriage: [1, 0, 0] } },
    ],
    growSeries: {
      columns: ['step', 'compartments', 'area', 'copies', 'sumGeneCount', 'sumDecoyCount', 'carriers:core', 'carriers:keeper', 'carriers:decoyA'],
      rows: [[0, 16, 400, 900, 16, 0, 16, 0, 0], [2000, 100, 800, 18050, 100, 0, 100, 0, 0], [4000, 101, 808, 18331, 101, 0, 101, 0, 0]],
    },
  });
  const change = (edit: (g: TieFile) => void): string[] => {
    const g = grown();
    edit(g);
    return growTieDifferences(g, stored());
  };

  it('holds when only timing, the grow keys and blocks, and empty slot columns differ', () => {
    expect(growTieDifferences(grown(), stored())).toEqual([]);
  });

  it('reports every other difference', () => {
    expect(change((g) => { g.summary.deaths = 8; })).toEqual(['summary.deaths: 8 against the stored 7']);
    expect(change((g) => { (g.summary.config as Record<string, unknown>).kRep = 0.3; })[0]).toMatch(/summary.config.kRep/);
    expect(change((g) => { (g.summary.heredityParasite as Record<string, unknown>).parentR = 0.51; })[0]).toMatch(/summary.heredityParasite/);
    expect(change((g) => { g.rows[1].meanCopies = 181.6; })[0]).toMatch(/rows\[1\].meanCopies \(step 4000\)/);
    expect(change((g) => { (g.rows[0].totals as number[])[1] = 41; })[0]).toMatch(/rows\[0\].totals: core and parasite/);
    expect(change((g) => { (g.rows[0].totals as number[])[3] = 1; })[0]).toMatch(/a slot holds copies/);
    expect(change((g) => { g.rows.pop(); })[0]).toMatch(/rows: 1 against the stored 2/);
    expect(change((g) => { (g.summary.config as Record<string, unknown>).growGain = 0.01; })[0]).toMatch(/growGain/);
    expect(change((g) => { ((g.summary.grow as Record<string, unknown>).tallies as Record<string, number[]>).births[2] = 3; })[0]).toMatch(/an accessory copy was born/);
    expect(change((g) => { (g.summary.grow as Record<string, unknown>).founders = ['core', 'keeper']; })[0]).toMatch(/founders/);
    expect(change((g) => { g.growSeries!.rows[0][7] = 1; })[0]).toMatch(/growSeries/);
    expect(change((g) => { delete g.summary.grow; })[0]).toMatch(/summary.grow: missing/);
    expect(change((g) => { delete (g.summary.config as Record<string, unknown>).growKinds; })[0]).toMatch(/not made through the GROW path/);
    expect(change((g) => { delete g.summary.label; })[0]).toMatch(/summary.label/);
  });

  it('missing evidence is a difference too: the slot columns, tallies, first carriage and series must be there in full', () => {
    expect(change((g) => { for (const r of g.rows) (r.totals as number[]).length = 2; })[0]).toMatch(/rows\[0\].totals: unexpected shape/);
    expect(change((g) => { (g.rows[1].totals as number[]).push(0); })[0]).toMatch(/rows\[1\].totals: unexpected shape/);
    const grow = (g: TieFile) => g.summary.grow as Record<string, unknown>;
    expect(change((g) => { (grow(g).tallies as Record<string, number[]>).births.length = 2; })[0]).toMatch(/tallies.births: missing, or not one entry per species \(4\)/);
    expect(change((g) => { (grow(g).tallies as Record<string, number[]>).lost = []; })[0]).toMatch(/tallies.lost/);
    expect(change((g) => { grow(g).firstCarried = [0]; })[0]).toMatch(/firstCarried: missing, or not one entry per kind \(3\)/);
    expect(change((g) => { g.growSeries!.rows = []; })[0]).toMatch(/growSeries: not one full row per census/);
    expect(change((g) => { g.growSeries!.rows.pop(); })[0]).toMatch(/growSeries: not one full row per census/);
    expect(change((g) => { g.growSeries!.rows[1].length = 7; })[0]).toMatch(/growSeries: not one full row per census/);
    expect(change((g) => { g.growSeries!.columns.pop(); })[0]).toMatch(/growSeries: unexpected columns/);
    expect(change((g) => { (g.rows[0].grow as Record<string, unknown>).carriage = [1]; })[0]).toMatch(/carriage: missing, or not one entry per kind/);
    expect(change((g) => { (g.rows[0].grow as Record<string, unknown>).carriage = null; })[0]).toMatch(/carriage: missing/);
    expect(change((g) => { delete g.growSeries; })[0]).toMatch(/growSeries: missing/);
  });
});
