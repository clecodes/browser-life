import type { PresetId } from "./kernel.ts";

export const presets: Record<PresetId, { name: string; description: string }> = {
  stream: {
    name: "Evolving Stream (Darcy Flow + Strain)",
    description: "The current runs east. Cells grow local bonds, share reserves, and shed links under pressure. Older cells return their matter to the stream.",
  },
  assay: {
    name: "Assay: Slotted Cup vs. Open Comb",
    description: "The cup sits above the comb. Toggle its one-cell inlet and follow the teal plume past the two collectors and their downstream neighbors.",
  },
  uniform: {
    name: "Control: Uniform Conductance (Shape-Blind Flow)",
    description: "Every grid face has the same conductance. Cell growth, uptake, bonding, and recycling still run.",
  },
  tidal: {
    name: "Tidal Reversal (Alternating Current)",
    description: "The pressure heads swap every 720 steps. Both end strips hold recycled matter, so the next tide has a food source.",
  },
};
