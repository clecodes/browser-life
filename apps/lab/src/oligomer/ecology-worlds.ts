/**
 * Stage 2 (Persistent Dead-Matter "Reef" Solid Phase R) and Stage 3 (Uncapped Modular Cassette
 * Genomes + Phage Transduction + Inducible SWITCH Sensing) world builders and descriptions for
 * the /oligomer/ viewer. Kept to erasable TypeScript so Deno/Vite/tsc all consume it cleanly.
 */

import {
  CASSETTE_SLOTS,
  CassetteKernelRef,
  STARTER_SYN_GENOME,
  defaultCassetteKernelConfig,
  type CassetteKernelConfig,
} from './cassette-kernel.ts';
import {
  DropletKernelRef,
  KERNEL_MOTIFS,
  defaultDropletKernelConfig,
  defaultReefConfig,
  type DropletKernelConfig,
  type ReefConfig,
} from './droplets-kernel.ts';

export type EcologyWorldId =
  | 'S2_REEF_STRONG'
  | 'S2_REEF_SPEC'
  | 'S2_NO_SHELTER'
  | 'S2_NO_BORER'
  | 'S3_FULL'
  | 'S3_NO_TRANSDUCTION'
  | 'S3_NO_SWITCH'
  | 'S3_FIXED_GENOME'
  | 'S3_NO_PHAGE_NO_REEF';

export interface EcologyWorldOption {
  readonly id: EcologyWorldId;
  readonly value: string;
  readonly stage: 2 | 3;
  readonly label: string;
  readonly note: string;
}

export const ECOLOGY_WORLD_OPTIONS: readonly EcologyWorldOption[] = [
  {
    id: 'S2_REEF_STRONG',
    value: 'E_S2_REEF_STRONG',
    stage: 2,
    label: 'Stage 2 · Reef + phage (strong shelter): builders calcify solid walls, borers mine locked reef',
    note: 'Builders (0011, 0101) calcify living wall into immobile mineral reef R that shields droplets from phage; dwellers (0110, 1001) pay no tax; borers (1010, 1100) enzymatically mine R back into fuel F. In 128 x 128, 20,000-step GPU runs (4 seeds), 3/4 seeds survived (terminal W 457k to 1,178k; seed 2 went extinct at step 11,000) while removing shelter drove 4/4 seeds to extinction.',
  },
  {
    id: 'S2_REEF_SPEC',
    value: 'E_S2_REEF_SPEC',
    stage: 2,
    label: 'Stage 2 · Reef + phage (spec defaults): persistent reef architecture with literal plan parameters',
    note: 'Literal Stage 2 plan defaults (kCalcify 0.014, kBore 0.22, shelter gates 64/192). Reef persists across 1,000-step lags (r = 0.74 to 0.86 in 48 x 48 runs), while free-riding dwellers displace builders so steady-state reef settles at 0.8 to 1.4 percent of total matter.',
  },
  {
    id: 'S2_NO_SHELTER',
    value: 'E_S2_NO_SHELTER',
    stage: 2,
    label: 'Stage 2 · Reef without phage shelter (control): builders pay calcification tax with zero shielding',
    note: 'Same calcification and boring rules as strong-shelter reef, but phage diffusion and infection gates are switched off (0). In 128 x 128, 20,000-step GPU runs, all 4/4 seeds went extinct between steps 3,500 and 6,500.',
  },
  {
    id: 'S2_NO_BORER',
    value: 'E_S2_NO_BORER',
    stage: 2,
    label: 'Stage 2 · Reef without borers (control): dead mineral reef accumulates without enzymatic mining',
    note: 'Same strong-shelter reef, but enzymatic reef boring (R -> F) is turned off. Locked dead reef mass is 3 to 5 times higher (0.5 to 0.7 percent vs 0.1 to 0.2 percent) across 4/4 GPU seeds at 128 x 128.',
  },
  {
    id: 'S3_FULL',
    value: 'E_S3_FULL',
    stage: 3,
    label: 'Stage 3 · Uncapped modular cassettes + reef + phage transduction (full ecology)',
    note: 'Starts from a minimal length-1 SYN monoculture. Droplets evolve variable-length 8-cassette genomes (SYN, CALC, BORE, SHIELD, SWITCH, REPAIR, HARVEST, COMPETENCE; up to 3 copies each) with matter-paying gene overhead and phage-mediated horizontal cassette transfer. In 128 x 128, 20,000-step GPU runs (4/4 surviving), genome length expanded to L = 2.71 to 2.87 with 95.7 to 102.3 active genotypes and 3.4 to 3.7 percent reef.',
  },
  {
    id: 'S3_NO_TRANSDUCTION',
    value: 'E_S3_NO_TRANSDUCTION',
    stage: 3,
    label: 'Stage 3 · Vertical cassette mutation only (phage transduction switched off)',
    note: 'Identical to full Stage 3 ecology except horizontal phage cassette transfer is off (pTransduce = 0). In 128 x 128, 20,000-step GPU runs (4 seeds), genomes stayed half as long (L = 1.26 to 1.53 vs 2.71 to 2.87) with fewer active genotypes (64.3 to 73.2 vs 95.7 to 102.3) and 36 percent fewer cumulative novel genotypes.',
  },
  {
    id: 'S3_NO_SWITCH',
    value: 'E_S3_NO_SWITCH',
    stage: 3,
    label: 'Stage 3 · Inducible phage sensing disabled (no SWITCH cassette)',
    note: 'Identical to full Stage 3 ecology except the inducible SWITCH cassette is disallowed (switchEnabled = false). Across 4/4 128 x 128 GPU seeds, late living wall dropped (1.79M to 1.91M vs 1.95M to 2.00M) and active genotype richness fell (77.6 to 87.5 vs 95.7 to 102.3).',
  },
  {
    id: 'S3_FIXED_GENOME',
    value: 'E_S3_FIXED_GENOME',
    stage: 3,
    label: 'Stage 3 · Fixed minimal genome baseline (no cassette mutation or transduction)',
    note: 'Locked to the starter length-1 SYN genome with vertical gene mutation and phage transduction disabled. In 128 x 128, 20,000-step GPU runs, 3/4 seeds went extinct (steps 1,500, 11,500, 17,500) with late mean W of 0 to 1.37M vs 1.95M to 2.00M in full ecology.',
  },
  {
    id: 'S3_NO_PHAGE_NO_REEF',
    value: 'E_S3_NO_PHAGE_NO_REEF',
    stage: 3,
    label: 'Stage 3 · Anti-bloat control (no phage, no reef)',
    note: 'Phage infection and reef calcification/boring are disabled while matter-paying gene overhead stays active. In 128 x 128, 20,000-step GPU runs (4 seeds), genomes stayed lean (L = 1.59 to 1.76 vs 2.71 to 2.87 in full ecology) with zero reef.',
  },
];

export const isEcologyOptionValue = (v: string): boolean => v.startsWith('E_');
export const ecologyIdOfValue = (v: string): EcologyWorldId => v.slice(2) as EcologyWorldId;

export function ecologyOptionById(id: EcologyWorldId): EcologyWorldOption {
  const found = ECOLOGY_WORLD_OPTIONS.find((o) => o.id === id);
  if (!found) throw new Error(`Unknown ecology world: ${id}`);
  return found;
}

export type BuiltEcologyWorld =
  | {
      readonly stage: 2;
      readonly id: EcologyWorldId;
      readonly cfg: DropletKernelConfig;
      readonly ref: DropletKernelRef;
      readonly guildMeta: Pick<ReefConfig, 'kCalcify' | 'kBore'>;
    }
  | {
      readonly stage: 3;
      readonly id: EcologyWorldId;
      readonly cfg: CassetteKernelConfig;
      readonly ref: CassetteKernelRef;
    };

function seedStage2Arena(ref: DropletKernelRef, size: number): void {
  const gridN = Math.max(3, Math.floor(size / 22));
  let idx = 0;
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) {
      const cx = Math.floor(((gx + 0.5) / gridN) * size);
      const cy = Math.floor(((gy + 0.5) / gridN) * size);
      ref.seedDroplet(cx, cy, 3, idx % KERNEL_MOTIFS, 0.85);
      idx++;
    }
  }
}

function seedStage3Arena(ref: CassetteKernelRef, size: number): void {
  const gridN = Math.max(3, Math.floor(size / 22));
  for (let gy = 0; gy < gridN; gy++) {
    for (let gx = 0; gx < gridN; gx++) {
      const cx = Math.floor(((gx + 0.5) / gridN) * size);
      const cy = Math.floor(((gy + 0.5) / gridN) * size);
      ref.seedDroplet(cx, cy, 3, 0 % CASSETTE_SLOTS, 0.85, STARTER_SYN_GENOME);
    }
  }
}

export function buildEcologyWorld(id: EcologyWorldId, size: number, seed: number): BuiltEcologyWorld {
  const opt = ecologyOptionById(id);
  if (opt.stage === 2) {
    const strongReef = defaultReefConfig({
      kCalcify: [0.006, 0.006, 0, 0, 0, 0],
      kBore: [0, 0, 0, 0, 0.5, 0.5],
      kWeather: 0.0002,
      rCap: 768,
      reefPhageGateK: 16,
      reefInfectGateK: 16,
      reefLightShade: 0.15,
      kSynOverride: [1.0, 1.0, 1.0, 1.0, 0.96, 0.96],
    });
    const strongPhage = { kInfect: 0.4, kDecayP: 0.015, diffP: 0.22, mutMotif: 0.00002, mutPhage: 0.00001 };
    const specReef = defaultReefConfig();
    const specPhage = { kInfect: 0.34, kDecayP: 0.02, diffP: 0.22, mutMotif: 0.00002, mutPhage: 0.00001 };

    let reef: ReefConfig = strongReef;
    let ph = strongPhage;
    let guildMeta: Pick<ReefConfig, 'kCalcify' | 'kBore'> = { kCalcify: strongReef.kCalcify, kBore: strongReef.kBore };

    if (id === 'S2_REEF_SPEC') {
      reef = specReef;
      ph = specPhage;
      guildMeta = { kCalcify: specReef.kCalcify, kBore: specReef.kBore };
    } else if (id === 'S2_NO_SHELTER') {
      reef = { ...strongReef, reefPhageGateK: 0, reefInfectGateK: 0 };
    } else if (id === 'S2_NO_BORER') {
      reef = { ...strongReef, kBore: [0, 0, 0, 0, 0, 0] };
    }

    const cfg = defaultDropletKernelConfig({ width: size, height: size, seed, ...ph, reef });
    const ref = new DropletKernelRef(cfg);
    seedStage2Arena(ref, size);
    return { stage: 2, id, cfg, ref, guildMeta };
  }

  let ov: Partial<CassetteKernelConfig> = {};
  if (id === 'S3_NO_TRANSDUCTION') ov = { pTransduce: 0 };
  else if (id === 'S3_NO_SWITCH') ov = { switchEnabled: false };
  else if (id === 'S3_FIXED_GENOME') ov = { mutGene: 0, pTransduce: 0, switchEnabled: false };
  else if (id === 'S3_NO_PHAGE_NO_REEF') ov = { kInfect: 0, mutPhage: 0, reefEnabled: false, pTransduce: 0 };

  const cfg = defaultCassetteKernelConfig({ width: size, height: size, seed, ...ov });
  const ref = new CassetteKernelRef(cfg);
  seedStage3Arena(ref, size);
  return { stage: 3, id, cfg, ref };
}
