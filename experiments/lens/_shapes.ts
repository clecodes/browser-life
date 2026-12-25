/**
 * Hand-made outlines for the assays. Nothing here is used by the world itself.
 */
import { type Genome, MAX_LEN, MIN_LEN } from '../../apps/lab/src/lens/kernel.ts';

/** An upright oval: `pieces` rim pieces, `tall` its half height in piece units, `flat` its width over its height.
 *  The spot sits `down` 16ths of the mean radius below the middle. Only the scratch bench uses this. */
export function oval(pieces: number, tall: number, flat: number, down: number): Genome {
  const wide = tall * flat;
  const rim = Array.from({ length: pieces }, (_, i) => {
    const t = (2 * Math.PI * i) / pieces, c = Math.cos(t) / wide, s = Math.sin(t) / tall;
    return Math.max(MIN_LEN, Math.min(MAX_LEN, Math.round(1 / Math.hypot(c, s))));
  });
  return { rim, sx: 0, sy: down };
}

/**
 * The planted variant, written out as whole numbers. It is an upright oval about three quarters as wide as it is
 * tall (`oval(16, 24, 0.745, 12)`). For jelly that bends light as glass does, light entering such an oval from above
 * is gathered near a point two thirds of the way from the middle to the bottom, and the spot is put there.
 */
export const plantGenome = (): Genome => ({ rim: [18, 18, 20, 23, 24, 23, 20, 18, 18, 18, 20, 23, 24, 23, 20, 18], sx: 0, sy: 12 });
