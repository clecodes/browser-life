// The three worlds the /canopy/ page and the headless tool start from. Only the gradient switches differ.
import { type CanopyConfig, defaultConfig } from './kernel.ts'

export type PresetKey = 'gradients' | 'control' | 'trophic'

export const PRESETS: Record<PresetKey, { label: string; say: string; make: () => CanopyConfig }> = {
  gradients: {
    label: 'Opposing Gradients (Roots & Leaves)',
    say: 'Nutrient only on the floor, light only from the top through murky water and the shade of cells above. A body must span both to divide.',
    make: () => defaultConfig(),
  },
  control: {
    label: 'Control: Uniform Matter & Light Everywhere',
    say: 'The same kernel with the gradients switched off: every site gets the same light with no shade, the same nutrient total is spread over every row, and the dead dissolve where they fall. The kill test: if tall bodies appear here too, the gradients are not what makes them.',
    make: () => ({ ...defaultConfig(), uniform: 1 }),
  },
  trophic: {
    label: 'With Epiphytes & Grazers',
    say: 'Opposing gradients, plus two rare copy errors: a hook, so a falling seed can latch onto a body below and drink from it, and a grazer bit, so a seed hatches as a swimmer that bites bodies.',
    make: () => ({ ...defaultConfig(), trophic: 1 }),
  },
}
