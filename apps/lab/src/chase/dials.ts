// The /chase/ page's dials: every number a viewer can set, with what it means in plain words.
import type { ChaseConfig } from './kernel.ts'

export interface ChaseDial {
  key: keyof ChaseConfig
  group: string
  label: string
  min: number
  max: number
  step: number
  /** The world starts again when this changes (the others apply while it runs). */
  restart?: boolean
  say: (v: number, c: ChaseConfig) => string
}

const n = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 1 })
const of8 = (v: number) => (v <= 0 ? 'never' : v >= 8 ? 'every step' : `${v} steps in 8`)

export const CHASE_DIALS: readonly ChaseDial[] = [
  { key: 'sight', group: 'Hunters', label: 'How far hunters see', min: 0, max: 24, step: 1,
    say: (v) => (v === 0 ? 'blind: a hunter that did not eat steps at random' : `a hunter that did not eat steps toward the side with the most grazers within ${v} sites`) },
  { key: 'hMove', group: 'Hunters', label: 'How often hunters step', min: 0, max: 8, step: 1,
    say: (v) => `a hunter that did not eat steps ${of8(v)}` },
  { key: 'hPasses', group: 'Hunters', label: 'Hunter speed', min: 1, max: 4, step: 1,
    say: (v) => (v === 1 ? 'one bite or step each step, the same as grazers' : `${v} bites or steps each step: ${v} times as fast as a grazer`) },
  { key: 'win2', group: 'Hunters', label: 'Range of prey sizes', min: 1, max: 12, step: 1,
    say: (v) => `a hunter swallows only creatures near a set share of its own mass; this is how wide "near" is (${n(v / 2)} times the mouth gene). Narrow: prey can escape by size. Wide: almost anything smaller is food` },
  { key: 'upHunter', group: 'Hunters', label: 'Hunter hunger', min: 0, max: 40, step: 1,
    say: (v) => `a hunter burns an extra ${n((v / 512) * 100)}% of its mass each step: higher means it starves sooner when prey runs out` },
  { key: 'gut', group: 'Hunters', label: 'Lost from each meal', min: 0, max: 12, step: 1,
    say: (v) => `${n((v / 16) * 100)}% of a swallowed creature falls to the ground instead of feeding the hunter` },

  { key: 'gMove', group: 'Grazers', label: 'How often grazers step', min: 0, max: 8, step: 1,
    say: (v) => `a grazer steps to a richer empty neighbour ${of8(v)}. Low: herds spread only by splitting, so their edges are sharp` },
  { key: 'flee', group: 'Grazers', label: 'How far grazers see hunters', min: 0, max: 12, step: 1,
    say: (v) => (v === 0 ? 'grazers never flee' : `a grazer steps away from the side with the most hunters within ${v} sites`) },
  { key: 'bite', group: 'Grazers', label: 'Grazer bite', min: 1, max: 6, step: 1,
    say: (v) => `a grazer takes up to ${v} food a step from the ground it stands on` },

  { key: 'rotDen', group: 'The ground', label: 'How slowly the dead become food', min: 0, max: 3000, step: 50,
    say: (v) => (v === 0 ? 'at once: prey can regrow anywhere straight away (the original probe; gives steady speckle)' : `what creatures lose and leave is litter first (brown); a unit of litter becomes food after about ${n(v)} steps. Longer: ground stays bare behind a hunt, and herds have to travel`) },
  { key: 'diffShift', group: 'The ground', label: 'Food spreading', min: 0, max: 8, step: 1,
    say: (v) => (v < 2 ? 'food stays where it is' : `each step a site passes 1/${2 ** v} of its food to each neighbour`) },
  { key: 'nut0', group: 'The ground', label: 'Matter in the world', min: 8, max: 96, step: 4, restart: true,
    say: (v) => `${v} units per site at the start, all as food; nothing is ever added or lost` },

  { key: 'deathDen', group: 'Lives', label: 'Length of life', min: 0, max: 4000, step: 50,
    say: (v) => (v === 0 ? 'no death from age, only hunger and hunters' : `each step a creature dies of age with chance 1 in ${n(v)}`) },
  { key: 'mutDen', group: 'Lives', label: 'Copy errors', min: 0, max: 512, step: 8,
    say: (v) => (v === 0 ? 'none: children are exact copies' : `at a split each of the three genes changes by one step with chance 1 in ${v}. A grazer's child can become a hunter this way, and back`) },
  { key: 'upBase', group: 'Lives', label: 'Upkeep', min: 1, max: 32, step: 1,
    say: (v) => `every creature burns ${n((v / 512) * 100)}% of its mass each step, plus a little for its mouth and aim genes` },

  { key: 'hunters', group: 'The start', label: 'Founding hunters', min: 0, max: 2000, step: 20, restart: true,
    say: (v) => `${v} per 192 x 192 sites` },
  { key: 'grazerPct', group: 'The start', label: 'Founding grazers', min: 1, max: 50, step: 1, restart: true,
    say: (v) => `on ${v}% of sites` },
]
