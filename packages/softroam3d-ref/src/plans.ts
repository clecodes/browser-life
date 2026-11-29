/**
 * Soft Roam 3D: growth plans and founder types, copied from Roam (apps/lab/src/roam/kernel.ts and roam/view.ts) so the
 * package does not import from the lab.
 *
 * A plan is 16 modes. A mode is a 16-bit entry: act (bits 0-3), the kept daughter's mode (4-7), the cell's own next
 * mode (8-11) and, with `kinds`, the daughter's kind (12-13). Acts 0-3 keep a daughter in front, to the right, behind or
 * to the left of the way the cell faces in its body's lattice; 4-7 put her there and let her go as a new body; 8 rests.
 * In 3D a cell carries its plan inline (eight words of two entries each, `plan0`..`plan7`), so a copy error changes the
 * daughter's own copy and nothing outside the cell arrays has to be kept or hashed.
 */

export const PLAN_MODES = 16;
export const PLAN_REST = 8;
export const KIND_PLAIN = 0;
export const KIND_SHELL = 1;
export const KIND_MOUTH = 2;

/** One mode of a plan as a number: act, then the kept daughter's mode, then the cell's own next mode, then the kind. */
export function planEntry(act: number, child: number, next: number, kind = 0): number {
  return (act | (child << 4) | (next << 8) | (kind << 12)) >>> 0;
}

/** Genes are whole numbers in [-R3_GENE_MAX, R3_GENE_MAX]. */
export const R3_GENE_MAX = 512;

const KF = 0, KR = 1, KB = 2, KL = 3, GF = 4, GR = 5, GL = 7, GB = 6;
const R = 15;

/** A plan from the modes that do something: mode -> [act, kept daughter's mode, own next mode]. The rest only rest. */
export function roam3dPlan(modes: Record<number, readonly [number, number, number]>): number[] {
  const plan = Array.from({ length: PLAN_MODES }, (_, m) => planEntry(PLAN_REST, 0, m));
  for (const [m, [act, child, next]] of Object.entries(modes)) plan[Number(m)] = planEntry(act, child, next);
  return plan;
}

/** Roam's planted plans, entry for entry. */
export const R3_PLANS = {
  /** Eight cells in a row; the last one lets daughters go ahead of it. */
  line: roam3dPlan({ 0: [KF, 1, R], 1: [KF, 2, R], 2: [KF, 3, R], 3: [KF, 4, R], 4: [KF, 5, R], 5: [KF, 6, R], 6: [KF, 7, R], 7: [GF, 0, 7] }),
  /** Three by three; the middle of the front row lets daughters go. */
  plate: roam3dPlan({ 0: [KF, 1, 2], 1: [KF, 6, 2], 2: [KR, R, 3], 3: [KL, R, R], 6: [KR, R, 7], 7: [KL, R, 8], 8: [GF, 0, 8] }),
  /** Four arms of two cells; each arm's end lets daughters go. */
  cross: roam3dPlan({ 0: [KF, 4, 1], 1: [KR, 4, 2], 2: [KL, 4, 3], 3: [KB, 4, R], 4: [KF, 5, R], 5: [GF, 0, 5] }),
  /** Two by four; one corner lets daughters go. */
  block: roam3dPlan({ 0: [KF, 1, 2], 1: [KF, 3, 2], 3: [KF, 5, 2], 2: [KR, R, R], 5: [KR, R, 6], 6: [GF, 0, 6] }),
  /** Never keeps a daughter: every body is one cell. */
  speck: roam3dPlan({ 0: [GF, 0, 1], 1: [GR, 0, 2], 2: [GL, 0, 3], 3: [GB, 0, 0] }),
  /** Every cell keeps a daughter ahead, right and left: it branches until there is no room. */
  bush: roam3dPlan({ 0: [KF, 0, 1], 1: [KR, 0, 2], 2: [KL, 0, R] }),
} as const;
export type Roam3dPlanId = keyof typeof R3_PLANS;
/**
 * The planted plans the default founders take in turn. `speck` is left out on purpose (2026-11-28): with speck among the
 * founders its one-cell family held 76-79% of the live cells by step 12,000 (seeds 1 and 2) and bodies of 3 or more fell
 * to a tenth of them. Phase A is meant to exercise bonded bodies. Measured at steps 3,000-4,000, speck cells almost never
 * rest (0.1-0.3% against 12-57% in the bodied families) and had the highest births per cell-step (0.00056-0.00057
 * against 0.00040-0.00054); near carrying capacity a small edge like that compounds. That is consistent with the
 * takeover, not a proof of its cause. Plan copy errors can still make a plan that lets every daughter go (and a later
 * copy error can bring a keep act back).
 */
export const R3_PLAN_ORDER: readonly Roam3dPlanId[] = ['line', 'plate', 'cross', 'block', 'bush'];

/** Roam's chaser genes: chase, drive, turn (lift is drawn per founder). */
export const R3_CHASER = { chase: 384, drive: 64, turn: -256 } as const;
