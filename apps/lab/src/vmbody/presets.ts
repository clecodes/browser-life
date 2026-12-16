// The three vmbody presets: identical worlds that differ only in what a virus matches.
import { defaultConfig, type VmConfig } from './kernel.ts'

export interface Preset { key: 'plan' | 'off' | 'coat'; label: string; blurb: string; config: (seed: number) => VmConfig }

export const PRESETS: Preset[] = [
  {
    key: 'plan',
    label: 'Morphological Red Queen (VM Bodies + Plan Viruses)',
    blurb: 'Viruses enter a cell only through two consecutive instructions it has actually run. To escape, a lineage has to change code it uses.',
    config: (seed) => ({ ...defaultConfig(seed), virus: 'plan' }),
  },
  {
    key: 'off',
    label: 'Control: Viruses Off (VM Bodies Alone)',
    blurb: 'The same world with no viruses: what the bodies and their code do on their own.',
    config: (seed) => ({ ...defaultConfig(seed), virus: 'off' }),
  },
  {
    key: 'coat',
    label: 'Control: Coat-Ring Virus (Cosmetic Tag Only — Archive g2-opus-3 Baseline)',
    blurb: 'Same viruses, same rates, but they match a neutral 16-bit coat that mutates as often as code and does nothing. Escape is free.',
    config: (seed) => ({ ...defaultConfig(seed), virus: 'coat' }),
  },
]

export const presetByKey = (k: string) => PRESETS.find((p) => p.key === k) ?? PRESETS[0]
