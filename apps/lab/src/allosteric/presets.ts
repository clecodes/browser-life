import { DEFAULT_CONFIG, FOUNDER_RECIPE, type AllostericConfig } from "./kernel.ts";

export type PresetId =
  | "evolve"
  | "evolve-tidal"
  | "evolve-uniform"
  | "neutral"
  | "nomut"
  | "full"
  | "no-allostery"
  | "uniform-flow"
  | "ghost-wake"
  | "no-erosion"
  | "tidal"
  | "tidal-no-erosion"
  | "dock-anywhere"
  | "no-reef-ports";

export interface AllostericPreset {
  readonly id: PresetId;
  readonly name: string;
  readonly summary: string;
  readonly config: Partial<AllostericConfig>;
}

const EVOLVE_BASE: Partial<AllostericConfig> = {
  ...DEFAULT_CONFIG,
  count: 720,
  maxParticles: 1650,
  initNutrient: 6,
  heredity: true,
  mutation: true,
  neutral: false,
  mutRate: 0.28,
  founderRecipe: { ...FOUNDER_RECIPE },
};

export const PRESETS: readonly AllostericPreset[] = [
  {
    id: "full",
    name: "Physics only: Full stack (no turnover)",
    summary: "Rings, then ring-cap-ring modules, then reefs of modules docked cap to cap in calm water, then colonies: a reef that reaches 3 modules stops docking and opens weak Tier-4 ports on its free rim arcs (at most two links per reef). Only docking seams feel the flow, so jets shed whole modules and reefs. Steady flow at 45,000 steps: 11-14 reefs, 0-2 colonies.",
    config: { ...DEFAULT_CONFIG },
  },
  {
    id: "no-allostery",
    name: "Physics control: No allostery",
    summary: "All ports open from step 0, including the Tier-4 rim ports. It closes fewer rings (76-95 at 45,000 steps), makes 6-7 reefs, and wires about 290 loose Tier-4 links into a web holding up to 29% of all particles instead of clean colonies.",
    config: { ...DEFAULT_CONFIG, allostery: false },
  },
  {
    id: "ghost-wake",
    name: "Physics control: Ghost wake",
    summary: "Obstacles still bend the stream, but each is drawn mirrored and half a world away, so the flow keeps its wakes and jets while no assembly sits in its own shelter. With calm-water docking this starves reefs: 4-8 at 45,000 steps against 11-14 for the full stack.",
    config: { ...DEFAULT_CONFIG, ghostWake: true },
  },
  {
    id: "uniform-flow",
    name: "Physics control: Uniform flow",
    summary: "Current ignores obstacles, so there are no calm pockets: rings and modules form (93-110 rings, 29-38 modules at 45,000 steps) but calm-water docking never fires, so no reefs and no colonies.",
    config: { ...DEFAULT_CONFIG, baffleFlow: false },
  },
  {
    id: "no-erosion",
    name: "Physics control: No shear erosion",
    summary: "Docking seams and anchors never snap in fast jets. Steady flow at 45,000 steps: 8-12 reefs and no colonies, a little below the full stack; the tidal pair shows erosion's effect more clearly.",
    config: { ...DEFAULT_CONFIG, shearErosion: false },
  },
  {
    id: "tidal",
    name: "Physics only: Tidal reef",
    summary: "Full stack under a reversing tide every 1,600 steps. Each reversal loads docking seams from the other side, shedding whole modules and reefs that re-dock in new shelter. The richest preset: at 45,000 steps 16-21 reefs holding 38-52 modules, and 1-3 colonies on every seed.",
    config: { ...DEFAULT_CONFIG, tidal: true },
  },
  {
    id: "tidal-no-erosion",
    name: "Physics control: Tidal, no erosion",
    summary: "The same reversing tide with erosion off: 9-14 reefs holding 19-29 modules and no colonies at 45,000 steps. Against the tidal preset this is where shedding earns its keep.",
    config: { ...DEFAULT_CONFIG, tidal: true, shearErosion: false },
  },
  {
    id: "dock-anywhere",
    name: "Physics control: Dock anywhere",
    summary: "Full stack, but Tier-3 and Tier-4 docking form in any water, not just calm pockets. In steady flow this makes more, not fewer, structure (14-17 reefs, 1-3 colonies at 45,000 steps): calm docking decides where reefs grow (see ghost wake) at some cost in count.",
    config: { ...DEFAULT_CONFIG, calmDocking: false },
  },
  {
    id: "no-reef-ports",
    name: "Physics control: No reef ports",
    summary: "Reefs never saturate and never open Tier-4 ports, so the stack stops at Level 3. Reefs grow bigger (up to 5 modules) and a little more numerous in steady flow (14-16 at 45,000 steps): capping reefs at 3 modules costs some Level 3 to buy Level 4.",
    config: { ...DEFAULT_CONFIG, reefPorts: false },
  },
  {
    id: "evolve",
    name: "Untested · Evolving Reef (chamber heredity)",
    summary: "Closed pockets catalyze new monomers out of conserved nutrient A, inheriting and mutating ring angle, bridge curve, and Arc/Joint/Cap mix. Unbonded dust corrodes back into A while anchored reefs bud intact Level-2 propagules downstream.",
    config: { ...EVOLVE_BASE },
  },
  {
    id: "evolve-tidal",
    name: "Untested · Evolving Tidal Reef (reversing tide)",
    summary: "Chamber-catalyzed evolution under a periodic tide that flips every 1,600 steps, selecting reef geometries that withstand stress from both directions.",
    config: { ...EVOLVE_BASE, tidal: true },
  },
  {
    id: "evolve-uniform",
    name: "Untested · Evolution control: Uniform flow (no baffle)",
    summary: "Identical chamber catalysis and mutation, but the stream ignores obstacles. Tests whether Darcy wakes select a different monomer geometry and Cap share than flat open water.",
    config: { ...EVOLVE_BASE, baffleFlow: false },
  },
  {
    id: "neutral",
    name: "Untested · Evolution control: Neutral drift",
    summary: "Same catalysis, wear, and mutation rate, but every monomer expresses the fixed founder geometry while recipes drift neutrally. Separates true physical selection from mutation bias.",
    config: { ...EVOLVE_BASE, neutral: true },
  },
  {
    id: "nomut",
    name: "Untested · Evolution control: Clonal (no mutation)",
    summary: "Chamber catalysis and corrosion turnover with mutation off. Shows pure ecological growth and turnover of the founder recipe.",
    config: { ...EVOLVE_BASE, mutation: false },
  },
];

export function presetById(id: string): AllostericPreset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}
