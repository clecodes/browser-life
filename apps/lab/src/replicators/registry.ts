import type { SimDef } from './types.ts';

/** The five prototypes, by key. Each loads on demand so a page pulls in one model only. */
export const SIM_KEYS = ['strands', 'clay', 'builders', 'sets', 'terms'] as const;
export type SimKey = (typeof SIM_KEYS)[number];

export const ONE_LINE: Record<SimKey, string> = {
  strands: 'Strands of letters copy by pairing loose letters along themselves, then melting apart when the tide turns warm.',
  clay: 'Crystal ribbons grow by laying down layers that repeat the pattern beneath, and multiply when they snap.',
  builders: 'Machines read a tape of instructions to build a second machine from loose parts, then copy the tape cell by cell.',
  sets: 'No molecule copies itself. Groups of molecules that make each other spread as patches.',
  terms: 'Expressions rewrite themselves by fixed rules, and some rewrite into two of themselves by eating loose symbols.',
};

export async function loadSim(key: SimKey): Promise<SimDef> {
  switch (key) {
    case 'strands': return (await import('./strands/model.ts')).default;
    case 'clay': return (await import('./clay/model.ts')).default;
    case 'builders': return (await import('./builders/model.ts')).default;
    case 'sets': return (await import('./sets/model.ts')).default;
    case 'terms': return (await import('./terms/model.ts')).default;
  }
}
