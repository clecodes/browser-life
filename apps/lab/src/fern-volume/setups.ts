/** The settings worth watching, chosen by eye from headless runs on seed 1 (docs/fern-volume-2026-12-22.md). */
import { FERN_VOLUME_DEFAULTS, type FernVolumeSettings } from "./model.ts";

export interface FernVolumeSetup { label: string; why: string; settings: FernVolumeSettings }

const base: FernVolumeSettings = { ...FERN_VOLUME_DEFAULTS, size: 96, depth: 64, reach: 6, mu: 120, sigma: 80, food: 32, biomass: 256, radius: 6, pull: 204, spread: 1 };

export const SETUPS: Record<string, FernVolumeSetup> = {
  coral: { label: "Coral", why: "Plenty of food and a loose hold. One spore sends out fingers that branch and fold, and fills the box by about step 2,000. Cut it open to see the fingers from inside.", settings: { ...base, hold: 8, food: 64 } },
  fins: { label: "Fins", why: "The same with half the food: slower and smaller. Give it 2,000 steps: ribs spread over the outside, and cutting it open shows leaflets branching off a middle line.", settings: { ...base, hold: 8 } },
  ribs: { label: "Tight ribs", why: "The same food as Fins. Polymer holds old tissue more firmly: a solid heart, with short ribs and arms round it.", settings: { ...base, hold: 2 } },
};
