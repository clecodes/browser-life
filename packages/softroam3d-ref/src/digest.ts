/**
 * Soft Roam 3D: one digest of a whole world state. The CPU reference hashes its own arrays; the GPU twin reads its
 * buffers back into the same arrays and hashes them the same way, so equal digests mean equal bits in every slot.
 */

import { R3_RULE_VERSION, type Roam3dCells, type Roam3dFields } from './layout.ts';

/** The scalars of a state, in digest order. All are u32 bit patterns. */
export interface Roam3dScalars {
  step: number;
  /** The next serial to hand out. */
  nextCid: number;
  /** Matter held outside the world's fields and cells. */
  reservoir: number;
  /** Any further scalars the kernel keeps (for example a leaf pool), in a fixed order. */
  extra: readonly number[];
}

class Mix {
  private a = 0x811c9dc5;
  private b = 0x9e3779b9;
  word(w: number): void {
    w = w >>> 0;
    this.a = Math.imul(this.a ^ w, 0x01000193) >>> 0;
    let h = (this.b + w) >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h ^= h >>> 16;
    this.b = (h ^ (this.a << 7) ^ (this.a >>> 25)) >>> 0;
  }
  words(arr: Int32Array | Uint32Array): void {
    this.word(arr.length);
    for (let i = 0; i < arr.length; i++) this.word(arr[i]);
  }
  hex(): string {
    return this.a.toString(16).padStart(8, '0') + this.b.toString(16).padStart(8, '0');
  }
}

/**
 * Sixteen hex digits over the rule version, the scalars, every cell field in the order given (all `cap` slots, dead
 * ones included) and the three resource fields.
 */
export function roam3dDigest(scalars: Roam3dScalars, cellFields: readonly string[], cells: Roam3dCells, fields: Roam3dFields): string {
  const m = new Mix();
  m.word(R3_RULE_VERSION);
  m.word(scalars.step);
  m.word(scalars.nextCid);
  m.word(scalars.reservoir);
  m.word(scalars.extra.length);
  for (const e of scalars.extra) m.word(e);
  m.word(cellFields.length);
  for (const f of cellFields) {
    const arr = cells[f];
    if (!arr) throw new Error(`softroam3d digest: no cell field ${f}`);
    m.words(arr);
  }
  m.words(fields.floorFood);
  m.words(fields.waterFood);
  m.words(fields.scent);
  return m.hex();
}
