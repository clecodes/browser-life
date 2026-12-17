import { describe, expect, it } from 'vitest';
import { createFounderGenome } from '../../apps/lab/src/reefgrow/model.ts';
import { decodeNet, essentialUnits, founderCheck, MARGIN } from '../reefgrow/assay.ts';
import { type Checkpoint, judge, summarize } from '../reefgrow/rule.ts';
import { arms, CHECKPOINTS, CONFIRM_SEEDS, SAMPLES, STEPS } from '../reefgrow/settings.ts';

describe('growable Reef knockout assay', () => {
  it('reproduces founder calibration and inert units exactly', () => {
    const f = founderCheck();
    expect(f.intact).toEqual([985, 974, 1012, 978]);
    expect(f.essential).toEqual([0]);
    for (const k of [2, 4, 5]) expect(f.knockouts[k]).toEqual(f.intact);
  });

  it('requires the strict margin in three tanks and in the mean', () => {
    const intact = [200, 200, 200, 200];
    const edge = 200 - MARGIN;
    const knockouts = [
      [edge, edge, edge, edge], [0, 0, 200, 200], [edge - 1, edge - 1, edge - 1, edge + 3],
      [edge - 1, edge - 1, edge - 1, edge + 2],
    ];
    expect(essentialUnits({ intact, knockouts }, 4)).toEqual([3]);
    expect(() => essentialUnits({ intact, knockouts }, 5)).toThrow();
    expect(() => essentialUnits({ intact, knockouts: [[0, 0]] }, 1)).toThrow();
  });

  it('rejects wrapped coordinates and weights before converting saved genomes', () => {
    const net = { genome: Array.from(createFounderGenome()), family: [0, 1, 2, 3, 4, 5], nHid: 6 };
    expect(decodeNet(net).genome).toEqual(createFounderGenome());
    expect(() => decodeNet({ ...net, nHid: 7 })).toThrow();
    expect(() => decodeNet({ ...net, family: [256, 1, 2, 3, 4, 5] })).toThrow();
    net.genome[0] = 256;
    expect(() => decodeNet(net)).toThrow();
  });

  it('counts dead intact transplants and distinguishes empty checkpoints from zero essential units', () => {
    const rows = [{ raw: 5, essential: 0, inviable: true }, { raw: 7, essential: 2, inviable: false }];
    expect(summarize(1, 'TWIN', 0, rows)).toMatchObject({ n: 2, raw: 6, essential: 1, inviable: 1 });
    expect(summarize(1, 'TWIN', 0, [])).toMatchObject({ n: 0, raw: null, essential: null });
  });
});

function panel(): Checkpoint[] {
  return CONFIRM_SEEDS.flatMap(seed => arms().flatMap(({ name: arm }) => CHECKPOINTS.map(t => ({
    seed, arm, t, n: SAMPLES, raw: 6, essential: arm === 'LIVE' && t === STEPS ? 2 : 1, inviable: 0,
  }))));
}

describe('seed-level growable Reef decision on synthetic rows', () => {
  it('needs seven paired wins and separates the costed pair', () => {
    const rows = panel();
    rows.find(r => r.arm === 'TWIN' && r.t === STEPS)!.essential = 2;
    const result = judge(rows, 1);
    expect(result.primary).toMatchObject({ verdict: 'rise', wins: 7 });
    expect(result.costed.wins).toBe(0);
    rows.find(r => r.seed === 14 && r.arm === 'LIVE' && r.t === 0)!.essential = 7 / 6;
    expect(judge(rows, 1).primary).toMatchObject({ verdict: 'no rise demonstrated', wins: 6 });
  });

  it('rejects an equal twin gain, a small paired advantage or a return to founder level', () => {
    const rows = panel();
    for (const r of rows) {
      if (r.arm === 'TWIN' && r.t === STEPS) r.essential = 1.5;
    }
    expect(judge(rows, 1).primary.wins).toBe(0);
    expect(judge(panel(), 2).primary.wins).toBe(0);
  });

  it('distinguishes drift without essential gains from a stationary count', () => {
    const rows = panel();
    for (const r of rows) if (r.arm === 'LIVE' && r.t === STEPS) r.essential = 1;
    expect(judge(rows, 1).primary.verdict).toBe('no rise demonstrated');
    for (const r of rows) if (r.arm === 'LIVE' && r.t === STEPS) r.raw = 5.5;
    expect(judge(rows, 1).primary.verdict).toBe('stop');
  });

  it('does not drop extinctions, count duplicate seeds or accept partial panels', () => {
    const rows = panel();
    Object.assign(rows.find(r => r.arm === 'TWIN' && r.t === STEPS)!, { n: 0, raw: null, essential: null });
    expect(judge(rows, 1).primary.verdict).toBe('inconclusive');
    expect(() => judge(rows.slice(1), 1)).toThrow();
    rows[0] = rows[1];
    expect(() => judge(rows, 1)).toThrow();
  });
});
