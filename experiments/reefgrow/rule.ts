/** Pure seed-level decision. The free pair is primary, the costed pair is a sensitivity check. */
import { GRN_HID } from '../../apps/lab/src/reefgrow/model.ts';
import { arms, CHECKPOINTS, CONFIRM_SEEDS, SAMPLES, STEPS } from './settings.ts';

export interface Checkpoint {
  seed: number;
  arm: string;
  t: number;
  n: number;
  raw: number | null;
  essential: number | null;
  /** Number of networks with zero intact biomass in every tank. */
  inviable: number;
}

export function summarize(seed: number, arm: string, t: number,
  networks: readonly { raw: number; essential: number; inviable: boolean }[]): Checkpoint {
  const n = networks.length;
  const mean = (key: 'raw' | 'essential') => n ? networks.reduce((sum, x) => sum + x[key], 0) / n : null;
  return { seed, arm, t, n, raw: mean('raw'), essential: mean('essential'), inviable: networks.filter(x => x.inviable).length };
}

export const REQUIRED_WINS = 7;

export function judge(rows: readonly Checkpoint[], founder: number) {
  const expected = CONFIRM_SEEDS.length * arms().length * CHECKPOINTS.length;
  const byKey = new Map(rows.map(r => [`${r.seed}/${r.arm}/${r.t}`, r]));
  if (rows.length !== expected || byKey.size !== expected) throw new Error('missing or repeated confirmation rows');
  function get(seed: number, arm: string, t: number) {
    const r = byKey.get(`${seed}/${arm}/${t}`);
    if (!r) throw new Error(`missing checkpoint: ${seed}/${arm}/${t}`);
    return r;
  }
  for (const seed of CONFIRM_SEEDS) {
    for (const arm of arms()) for (const t of CHECKPOINTS) get(seed, arm.name, t);
  }
  function pair(suffix: string) {
    const live = 'LIVE' + suffix;
    const twin = 'TWIN' + suffix;
    const perSeed = CONFIRM_SEEDS.map(seed => {
      const a = get(seed, live, 0), b = get(seed, live, STEPS);
      const c = get(seed, twin, 0), d = get(seed, twin, STEPS);
      if ([a, b, c, d].some(r => r.n !== SAMPLES || r.raw === null || r.essential === null)) {
        return { seed, outcome: 'insufficient samples' as const };
      }
      // Compare integer sums so a difference of exactly one mean unit always clears the threshold.
      const total = (r: Checkpoint) => Math.round(r.essential! * SAMPLES);
      const liveGain = total(b) - total(a);
      const twinGain = total(d) - total(c);
      const win = liveGain >= SAMPLES && total(b) >= (founder + 1) * SAMPLES &&
        twinGain < SAMPLES && liveGain - twinGain >= SAMPLES;
      return {
        seed, outcome: win ? 'win' as const : 'miss' as const,
        liveGain: liveGain / SAMPLES, twinGain: twinGain / SAMPLES,
        atOrBelowFounder: total(b) <= founder * SAMPLES,
        rawDrift: Math.abs(b.raw! - GRN_HID) >= 0.5,
      };
    });
    const wins = perSeed.filter(s => s.outcome === 'win').length;
    const stop = perSeed.every(s => s.atOrBelowFounder) && perSeed.filter(s => s.rawDrift).length >= REQUIRED_WINS;
    const verdict = perSeed.some(s => s.outcome === 'insufficient samples') ? 'inconclusive'
      : wins >= REQUIRED_WINS ? 'rise' : stop ? 'stop' : 'no rise demonstrated';
    return { verdict, wins, perSeed };
  }
  return { primary: pair(''), costed: pair('_COST') };
}
