/**
 * The forms of matter of Soft Roam's `forms` worlds and the one law of what a step yields (climb 5, docs/eukaryote-2026-12-25/PROMPT-5.md). All of it is ours: written by hand,
 * the same for every cell and every seed, and frozen by hash before the first scored run. Nothing in this file is a rule about a cell, a partner or a chain.
 *
 * Matter has grades. 0 is spent (the reservoir); 1 to top - 1 are forms that can lie about; `top` is what light makes of spent matter, and exists only inside the step that takes it
 * down. A step takes a form down by one or two grades. Of what it handles it keeps a quarter a grade as the cell's store and lets the rest out in the lower form. A full step (16
 * points) handles RATE[drop] units a step: a shallow drop handles so many more that it earns a fifth more while there is plenty, a deep one gets twice as much out of each unit. Light
 * lifts LIFT units for a full step, shallow or deep, so what is left of it by a deep one is poorer and pays the lifter twice as much. Store
 * is worth form FLESH: a dead cell lies as that form. Then no step raises the sum of grade times matter; only light does (softroam-forms.test.ts checks every step).
 */
export interface FormTable {
  /** The grade light lifts spent matter to. */
  readonly top: number;
  /** The most grades one step can drop. */
  readonly drop: number;
  /** The form a dead cell lies as. */
  readonly flesh: number;
  /** By form: the share (of 65536) that turns to spent matter each time it leaves an inside, and each step it lies on the ground. Its reach. */
  readonly fadeQ16: readonly number[];
  /** The founders' recipe: steps as [from, to, points]; what is left of the 16 points is for moving. */
  readonly founder: readonly (readonly [number, number, number])[];
}
/** Units a full step from light lifts in a step of time at full light, however far the cell then takes them: so much light lifts so much matter. */
export const LIFT = 12;
/** Units any other full step handles in a step of time, by grades dropped. */
export const RATE: readonly number[] = [0, 12, 5];
/** Of what a step handles it keeps one part in KEEP_PARTS as store for every grade dropped. It handles matter in whole lots, of which one unit is the part kept: four units for a shallow step,
 *  two for a deep one. So no unit is ever paid out before the matter it comes from is taken down. */
export const KEEP_PARTS = 4;
export const lotOf = (drop: number): number => KEEP_PARTS / drop;
/** Share (of 65536) of what lies in an inside that leaves it in a step of time. */
export const OUT_Q16 = 32768;
/** In `armReach` every form fades alike: this share. */
export const EVEN_FADE_Q16 = 4096;
export const FORM_TABLES = {
  /** Stage 1: what light makes, and what is left when a cell has used it. */
  two: { top: 2, drop: 1, flesh: 1, fadeQ16: [0, 4096], founder: [[2, 1, 14]] },
  /** Stage 2: five forms that can lie about. 5 fades by three quarters (little of it outlives leaving an inside), 2 by a quarter (survives a bond), 1 by a sixteenth, 3 and 4 by a sixty-fourth (they lie on the ground). */
  six: { top: 6, drop: 2, flesh: 3, fadeQ16: [0, 4096, 16384, 1024, 1024, 49152], founder: [[6, 4, 14]] },
} as const satisfies Record<string, FormTable>;
export type FormTableId = keyof typeof FORM_TABLES;
/** Every step a cell can inherit under a table, highest form first. All of these are ours; none counts as new. */
export function legalSteps(t: FormTable): [number, number][] {
  const out: [number, number][] = [];
  for (let a = t.top; a >= 1; a--) for (let b = a - 1; b >= 0 && a - b <= t.drop; b--) out.push([a, b]);
  return out;
}
