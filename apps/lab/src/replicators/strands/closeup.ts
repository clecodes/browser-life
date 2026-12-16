/**
 * Strands close-up: one strand drawn letter by letter while its copy pairs up along it, bonds and melts off. An
 * observer's picture only: it reads the world, follows one chain, and counts the births the world reports for it.
 * It never writes to the world, and nothing in the rules reads it.
 */
import { drawText, fillRect } from '../glyphs.ts';
import type { CloseupView } from '../types.ts';
import { COLD, type Chain, NONE, PERIOD, REP_MIN, type StrandWorld } from './model.ts';

const W = 384, H = 384, BG = 0x0a0c10, INK = 0xd8dce4, DIM = 0x7b8494;
/** A and U pair weakly (blues); G and C pair strongly (oranges). */
export const LETTER_RGB = [0x3b82f6, 0x93c5fd, 0xea580c, 0xfdba74];
const NAMES = 'AUGC';

export class Closeup implements CloseupView {
  readonly w = W;
  readonly h = H;
  /** Full copies the followed strand has released. */
  copies = 0;
  private focus: Chain | null = null;
  private newborn: Chain | null = null;
  private flashAt = -1000;
  private world: StrandWorld;

  /** `twin`, if given, is a second world at exactly the same state as `world`. It is run ahead here to find which
   *  strand will release the most copies over the next twelve tides, so the close-up starts on a strand worth
   *  watching. (The two runs are identical, so a chain's place in the list names the same chain in both.) */
  constructor(world: StrandWorld, twin?: StrandWorld) {
    this.world = world;
    world.onBirth = (template, copy) => {
      // Follow a strand until it has gone three tides without a copy; then move to the next strand seen copying.
      if (template !== this.focus && world.t - this.flashAt > 3 * PERIOD) { this.focus = template; this.copies = 0; }
      if (template === this.focus) { this.copies++; this.newborn = copy; this.flashAt = world.t; }
    };
    if (!twin) return;
    const index = new Map(twin.chains.map((c, i) => [c, i] as const)), made = new Map<number, number>();
    twin.onBirth = (template) => { const i = index.get(template); if (i !== undefined) made.set(i, (made.get(i) ?? 0) + 1); };
    for (let s = 0; s < 12 * PERIOD; s++) twin.step();
    let best = -1, n = 0;
    for (const [i, v] of made) if (v > n || (v === n && i < best)) { best = i; n = v; }
    if (best >= 0) { this.focus = world.chains[best]; this.flashAt = world.t; }
  }

  /** Keep following the same chain; when it is gone (a bond wore through), take the longest replicator at its site,
   *  or failing that the first replicator in the world. */
  private follow(): Chain | null {
    const chains = this.world.chains;
    if (this.focus && !this.focus.dead && chains.includes(this.focus)) return this.focus;
    const site = this.focus?.site ?? -1;
    let best: Chain | null = null;
    for (const c of chains) if (c.seq.length >= REP_MIN && c.site === site && (!best || c.seq.length > best.seq.length)) best = c;
    if (!best) for (const c of chains) if (c.seq.length >= REP_MIN) { best = c; break; }
    if (best !== this.focus) { this.copies = 0; this.newborn = null; }
    return (this.focus = best);
  }

  private strand(out: Uint8ClampedArray, c: Chain, x0: number, y0: number, s: number, glyphs: boolean): void {
    // Big cells leave a wide gap between letters so a bond (a thick bar across the gap) or its absence is plain.
    const L = c.seq.length, big = s >= 14, t = big ? s - 10 : Math.max(2, s - 2), gap = Math.max(2, s >> 2), bar = big ? 4 : 2;
    for (let i = 0; i < L; i++) {
      const x = x0 + i * s;
      fillRect(out, W, x, y0, t, t, LETTER_RGB[c.seq[i]]);
      if (i < L - 1) fillRect(out, W, x + t, y0 + (t >> 1) - (bar >> 1), s - t, bar, INK); // the strand's own bonds
      if (glyphs) drawText(out, W, x + (t >> 1) - 3, y0 + (t >> 1) - 5, NAMES[c.seq[i]], BG, 2);
      if (c.dock[i] === NONE) continue;
      const y = y0 + t + gap, wrong = c.dock[i] !== (c.seq[i] ^ 1);
      if (wrong) fillRect(out, W, x - 1, y - 1, t + 2, t + 2, 0xff2d55); // a wrong letter that stayed: a copying mistake
      fillRect(out, W, x, y, t, t, LETTER_RGB[c.dock[i]]);
      fillRect(out, W, x + (t >> 1) - 1, y0 + t, 2, gap, DIM); // the pairing between strand and docked letter
      if (i < L - 1 && c.join[i]) fillRect(out, W, x + t, y + (t >> 1) - (bar >> 1), s - t, bar, 0xffffff); // docked letters bonded: the copy
      if (glyphs) drawText(out, W, x + (t >> 1) - 3, y + (t >> 1) - 5, NAMES[c.dock[i]], BG, 2);
    }
  }

  render(out: Uint8ClampedArray): void {
    const world = this.world, phase = world.t % PERIOD, cold = phase < COLD;
    fillRect(out, W, 0, 0, W, H, BG);
    // The tide.
    drawText(out, W, 6, 6, cold ? 'COLD: LOOSE LETTERS PAIR ALONG THE STRAND' : 'WARM: WHATEVER HAS BONDED MELTS OFF', cold ? 0x93c5fd : 0xfb923c);
    const bar = W - 12, split = Math.round((COLD / PERIOD) * bar);
    fillRect(out, W, 6, 22, split, 5, 0x1e3a8a); fillRect(out, W, 6 + split, 22, bar - split, 5, 0x7c2d12);
    fillRect(out, W, 6 + Math.round((phase / PERIOD) * bar) - 1, 19, 3, 11, 0xffffff);
    const f = this.follow();
    if (!f) { drawText(out, W, 6, 60, 'NO STRAND LONG ENOUGH TO COPY IS LEFT', DIM); return; }
    const L = f.seq.length;
    drawText(out, W, 6, 40, `FOLLOWED STRAND: ${L} LETTERS, ${this.copies} ${this.copies === 1 ? 'COPY' : 'COPIES'} MADE`, INK);
    const s = Math.min(34, Math.floor((W - 12) / L));
    this.strand(out, f, 6, 58, s, s >= 14);
    if (this.copies > 0 && world.t - this.flashAt < 10) drawText(out, W, 6, 58 + 2 * s + 8, 'A WHOLE COPY CAME OFF: A NEW STRAND', 0x4ade80);
    // The rest of the site.
    let y = 58 + 2 * s + 26;
    drawText(out, W, 6, y, 'OTHER STRANDS AT THE SAME SPOT (NEWEST FIRST)', DIM); y += 16;
    const here = world.chains.filter((c) => c.site === f.site && c !== f && !c.dead).reverse();
    for (const c of here) {
      if (y + 22 > H - 34) { drawText(out, W, 6, y, `AND ${here.length - here.indexOf(c)} MORE`, DIM); break; }
      if (c === this.newborn && world.t - this.flashAt < PERIOD) fillRect(out, W, 3, y - 2, 2, 20, 0x4ade80);
      this.strand(out, c, 8, y, 10, false);
      y += 24;
    }
    // Loose letters at the site.
    let x = drawText(out, W, 6, H - 20, 'LOOSE LETTERS HERE: ', DIM);
    for (let k = 0; k < 4; k++) {
      fillRect(out, W, x, H - 22, 12, 12, LETTER_RGB[k]); drawText(out, W, x + 3, H - 21, NAMES[k], BG, 2);
      x = drawText(out, W, x + 16, H - 20, `${world.loose[f.site * 4 + k]}  `, INK);
    }
  }
}
