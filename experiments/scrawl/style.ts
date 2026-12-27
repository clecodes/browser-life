/**
 * The style of a stretch of carpet, read from its ink alone. Nothing here knows about pens or their stretches, so the
 * same reading works on the world and on its control.
 *
 * For every inked square we note which of its eight neighbours are inked: 256 possible surroundings. A band of carpet
 * is summed up by how often each surrounding occurs. Two bands are `apart` by the share of squares that would have to
 * change their surroundings to turn one tally into the other (0 = the same mix, 1 = nothing in common).
 */

export interface Band {
  /** First row and one past the last. */
  rows: [number, number];
  ink: number;
  /** Of 1,000 squares of this band, how many are inked. */
  density: number;
  /** Of 1,000 inked squares: line ends, squares on a straight run along the grid, on a straight diagonal run, on a
   *  bend, and squares where lines touch or meet (three or more inked neighbours). */
  ends: number;
  straight: number;
  diagonal: number;
  bends: number;
  meets: number;
  hist: number[];
}

const per1000 = (a: number, b: number) => (b ? Math.round((1000 * a) / b) : 0);

export function bandOf(hist: ArrayLike<number>, from: number, to: number, width: number): Band {
  let ink = 0, ends = 0, straight = 0, diagonal = 0, bends = 0, meets = 0;
  for (let m = 0; m < 256; m++) {
    const n = hist[m];
    if (!n) continue;
    ink += n;
    let bits = 0;
    for (let k = 0; k < 8; k++) bits += (m >> k) & 1;
    if (bits === 1) ends += n;
    else if (bits >= 3) meets += n;
    else if (bits === 2) {
      // Neighbours are numbered round the square, so opposite ones are four apart.
      const first = 31 - Math.clz32(m & -m);
      if (((m >> (first + 4)) & 1) === 0) bends += n;
      else if (first % 2 === 0) straight += n;
      else diagonal += n;
    }
  }
  return {
    rows: [from, to], ink, density: per1000(ink, (to - from) * width),
    ends: per1000(ends, ink), straight: per1000(straight, ink), diagonal: per1000(diagonal, ink), bends: per1000(bends, ink), meets: per1000(meets, ink),
    hist: Array.from(hist),
  };
}

/** Half the summed difference between two tallies, each taken as shares. 0 to 1. */
export function apart(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let na = 0, nb = 0;
  for (let m = 0; m < 256; m++) { na += a[m]; nb += b[m]; }
  if (!na || !nb) return na === nb ? 0 : 1;
  let d = 0;
  for (let m = 0; m < 256; m++) d += Math.abs(a[m] / na - b[m] / nb);
  return d / 2;
}

export function pool(bands: { hist: ArrayLike<number> }[]): number[] {
  const sum = new Array<number>(256).fill(0);
  for (const b of bands) for (let m = 0; m < 256; m++) sum[m] += b.hist[m];
  return sum;
}

/** A window of carpet with fewer inked squares than this is too empty to have a style. */
export const MIN_INK = 500;

/**
 * The stretches the claim is about, for a run cut into equal bands of finished carpet. Bands that begin inside the
 * founding sheet (rows below `foundingRows`) are left out. Of the rest: `early` is the first five, `late` the last
 * five, `before` the five before those, `mid` the five that end half way.
 * `change` is how far late carpet is from early carpet; `wobble` how far late is from just before it; `second` how
 * far late is from the carpet before half way. A distance is null when either window is nearly empty (a world that
 * has died out has no style to compare), or when the run is too short to have the windows.
 */
export function styleOf(bands: { rows: [number, number]; hist: ArrayLike<number> }[], foundingRows: number) {
  const size = bands.length ? bands[0].rows[1] - bands[0].rows[0] : 0;
  const use = bands.filter((b) => b.rows[0] >= foundingRows && b.rows[1] - b.rows[0] === size);
  const n = use.length;
  if (n < 20) return { change: null, wobble: null, second: null, early: null, late: null };
  const window = (from: number) => { const h = pool(use.slice(from, from + 5)); return h.reduce((s, v) => s + v, 0) >= MIN_INK ? h : null; };
  const early = window(0), mid = window((n >> 1) - 5), before = window(n - 10), late = window(n - 5);
  const far = (a: number[] | null, b: number[] | null) => (a && b ? apart(a, b) : null);
  return { change: far(early, late), wobble: far(before, late), second: far(mid, late), early, late };
}

/** Reads rows in order, lowest first, and tallies surroundings band by band. */
export class StyleReader {
  readonly tallies: Uint32Array[] = [];
  private below: Uint8Array;
  private row: Uint8Array;
  private y = -1;
  /** Rows past the last of `bandCount` bands are read only as the neighbours of the rows below them. */
  constructor(readonly width: number, readonly bandRows: number, readonly bandCount = Infinity) {
    this.below = new Uint8Array(width);
    this.row = new Uint8Array(width);
  }

  private tally(above: Uint8Array): void {
    if (this.y < 0) return;
    const W = this.width, row = this.row, below = this.below;
    const band = Math.floor(this.y / this.bandRows);
    if (band >= this.bandCount) return;
    while (this.tallies.length <= band) this.tallies.push(new Uint32Array(256));
    const hist = this.tallies[band];
    for (let x = 0; x < W; x++) {
      if (!row[x]) continue;
      const l = x === 0 ? W - 1 : x - 1, r = x === W - 1 ? 0 : x + 1;
      hist[above[x] | (above[r] << 1) | (row[r] << 2) | (below[r] << 3) | (below[x] << 4) | (below[l] << 5) | (row[l] << 6) | (above[l] << 7)]++;
    }
  }

  /** The next row up. `y` must follow on from the last one. */
  push(y: number, next: Uint8Array): void {
    if (this.y >= 0 && y !== this.y + 1) throw new Error(`row ${y} after row ${this.y}`);
    this.tally(next);
    const spare = this.below;
    this.below = this.row;
    this.row = spare;
    this.row.set(next);
    this.y = y;
  }

  /** After the last row: the bands. Without a `bandCount` the last one is cut where the rows ran out. */
  finish(): Band[] {
    this.tally(new Uint8Array(this.width));
    const rows = this.y + 1;
    this.y = -1;
    return this.tallies.map((h, i) => bandOf(h, i * this.bandRows, Math.min(rows, (i + 1) * this.bandRows), this.width));
  }
}
