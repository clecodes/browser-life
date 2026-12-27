/** The settings worth watching, chosen by eye from headless runs on seed 1 (docs/fern-volume-2026-12-22.md). */
import { FERN_VOLUME_DEFAULTS, type FernVolumeSettings } from "./model.ts";

export interface FernVolumeSetup { label: string; why: string; settings: FernVolumeSettings }

const base: FernVolumeSettings = { ...FERN_VOLUME_DEFAULTS, size: 96, depth: 64, reach: 6, mu: 120, sigma: 80, food: 32, biomass: 256, radius: 6, pull: 204, spread: 1 };

/** Food in an upright sheet that gets richer toward the top, and the longer sensing distance. */
const rising: FernVolumeSettings = { ...base, size: 96, tall: 240, depth: 32, stride: 2, reach: 4, hold: 8, sheet: 8, footFood: 96, food: 384, diffA: 100 };

export const SETUPS: Record<string, FernVolumeSetup> = {
  frond: { label: "Frond", why: "Food lies in a thin upright sheet and gets richer toward the top. One spore at the foot climbs toward it as a flat frond with a midrib and pairs of leaflets. Give it 6,000 steps, then cut it open to see the veins.", settings: { ...rising, tall: 288, depth: 64, reach: 6, sheet: 12, radius: 9, diffA: 225 } },
  quick: { label: "Frond, coarser grid", why: "The same kind of frond with a third fewer cells across every leaflet: rougher, and several times as fast. Give it 4,500 steps.", settings: rising },
  fan: { label: "Sea fan", why: "The same sheet with twice the food at the foot, and tissue that packs more loosely. It spreads sideways as fast as it climbs: a fan of small branches. It meets the sides of the box by about step 4,000.", settings: { ...rising, size: 128, footFood: 192, mu: 100, sigma: 60 } },
  coral: { label: "Coral", why: "Plenty of food and a loose hold. One spore sends out fingers that branch and fold, and fills the box by about step 2,000. Cut it open to see the fingers from inside.", settings: { ...base, hold: 8, food: 64 } },
  fins: { label: "Fins", why: "The same with half the food: slower and smaller. Give it 2,000 steps: ribs spread over the outside, and cutting it open shows leaflets branching off a middle line.", settings: { ...base, hold: 8 } },
  ribs: { label: "Tight ribs", why: "The same food as Fins. Polymer holds old tissue more firmly: a solid heart, with short ribs and arms round it.", settings: { ...base, hold: 2 } },
};
