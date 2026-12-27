import type { JigsawConfig } from './kernel.ts';

/**
 * The one setting the liveness screen picked on seeds 5 and 6 (12 tried, all alive; the rule was "most generations").
 * The full runs on seeds 1 to 4, the knock-outs and the page all use it. The kernel's own defaults are the first
 * setting tried and are left as they were, so that the screen can be run again as it was.
 */
export const CHOSEN: Partial<JigsawConfig> = { kill: 16, pullHi: 400 };
