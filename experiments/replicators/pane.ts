/**
 * Drawing for the headless lineage movies (no canvas in Node): an RGBA picture with rectangles, a 3 x 5 bitmap font
 * and small charts, and the panes the movies are made of. See run.ts --triptych and --race.
 */
import { drawText, fillRect } from '../../apps/lab/src/replicators/glyphs.ts';
import { River } from '../../apps/lab/src/replicators/lineage.ts';
import type { Condition, Sim } from '../../apps/lab/src/replicators/types.ts';

export const INK = 0xd8dce4, DIM = 0x7b8494, PAPER = 0x0a0c10;

export class Picture {
  readonly px: Uint8Array;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number, bg = PAPER) {
    this.w = w; this.h = h;
    this.px = new Uint8Array(w * h * 4);
    this.rect(0, 0, w, h, bg);
  }
  rect(x0: number, y0: number, w: number, h: number, rgb: number): void { fillRect(this.px, this.w, x0, y0, w, h, rgb); }
  /** Copy an RGBA picture in at (x0, y0). */
  blit(src: Uint8Array | Uint8ClampedArray, sw: number, sh: number, x0: number, y0: number): void {
    for (let y = 0; y < sh; y++) this.px.set(src.subarray(y * sw * 4, (y + 1) * sw * 4), ((y0 + y) * this.w + x0) * 4);
  }
  /** Upper-case text in the 3 x 5 font. Returns the x after the text. */
  text(x: number, y: number, s: string, rgb = INK, scale = 2): number { return drawText(this.px, this.w, x, y, s, rgb, scale); }
}

export const CONDITION_LABEL: Record<Condition, string> = {
  evolve: 'COPY MISTAKES MATTER',
  nomut: 'CONTROL: NO COPY MISTAKES',
  neutral: 'CONTROL: MISTAKES CHANGE NOTHING',
};

const HEAD = 30, CAP = 14, RIVER_H = 100, TRAIT_H = 80;
export const familyPaneHeight = (sim: Sim) => HEAD + sim.h + CAP + RIVER_H + CAP + TRAIT_H + 6;

/** One world in family colours, with its river of family shares and one trait over time beneath. */
export class FamilyPane {
  readonly river = new River();
  private ts: number[] = [];
  private bins: number[][] = [];
  private now = NaN;
  private buf: Uint8ClampedArray;
  readonly sim: Sim; readonly title: string; readonly sub: string; readonly trait: { label: string; bins: number[] };
  readonly tMax: number;
  constructor(sim: Sim, title: string, sub: string, trait: { label: string; bins: number[] }, tMax: number) {
    this.sim = sim; this.title = title; this.sub = sub; this.trait = trait; this.tMax = tMax;
    if (!sim.lineage) throw new Error('this world has no family view');
    this.buf = new Uint8ClampedArray(sim.w * sim.h * 4);
  }
  /** Take a sample (call once per frame). */
  sample(): void {
    this.river.push(this.sim.t, this.sim.lineage!.counts());
    this.ts.push(this.sim.t); this.bins.push(this.sim.lineage!.traitBins()); this.now = this.sim.lineage!.traitMean();
  }
  /** Mean of the headline trait over the replicators now (NaN if there are none). */
  mean(): number { return this.bins.at(-1)!.some((v) => v > 0) ? this.now : NaN; }
  draw(pic: Picture, x0: number): void {
    const { sim } = this, w = sim.w;
    pic.text(x0 + 2, 3, this.title, INK); pic.text(x0 + 2, 17, this.sub, DIM);
    sim.lineage!.render(this.buf); pic.blit(this.buf, w, sim.h, x0, HEAD);
    let y = HEAD + sim.h + 3;
    const fams = this.river.cols.at(-1)?.size ?? 0;
    pic.text(x0 + 2, y, `SHARE OF EACH FAMILY OVER TIME (${fams} NOW)`, DIM); y += CAP - 3;
    pic.rect(x0, y, w, RIVER_H, PAPER);
    this.river.draw(pic.px, pic.w, x0, y, w, RIVER_H, sim.lineage!.tree, this.tMax);
    y += RIVER_H + 3;
    // The same replicators sorted by the headline trait: a stacked band per value, low values at the bottom.
    const nb = this.trait.bins.length, m = this.mean();
    let x = pic.text(x0 + 2, y, `${this.trait.label}${Number.isNaN(m) ? '' : ` (MEAN ${m.toFixed(2)})`}: `, DIM);
    for (let b = 0; b < nb; b++) x = pic.text(x, y, `${b}${b === nb - 1 ? '+' : ''} `, this.trait.bins[b]);
    y += CAP - 3;
    pic.rect(x0, y, w, TRAIT_H, PAPER);
    for (let i = 0; i < this.ts.length; i++) {
      const xa = Math.round((this.ts[i] / this.tMax) * (w - 1)), xb = i + 1 < this.ts.length ? Math.round((this.ts[i + 1] / this.tMax) * (w - 1)) : xa + 1;
      const tot = this.bins[i].reduce((s, v) => s + v, 0);
      if (!tot) continue;
      let acc = 0;
      for (let b = 0; b < nb; b++) {
        const ya = Math.round((acc / tot) * TRAIT_H); acc += this.bins[i][b]; const yb = Math.round((acc / tot) * TRAIT_H);
        pic.rect(x0 + xa, y + TRAIT_H - yb, Math.max(1, xb - xa), yb - ya, this.trait.bins[b]);
      }
    }
  }
}

const SHARE_H = 90;
export const racePaneHeight = (sim: Sim) => HEAD + sim.h + CAP + SHARE_H + 6;

/** One race world painted by origin, with the evolved half's share over time beneath. */
export class RacePane {
  private ts: number[] = [];
  private ys: number[] = [];
  private buf: Uint8ClampedArray;
  readonly sim: Sim; readonly title: string; readonly sub: string; readonly tMax: number;
  constructor(sim: Sim, title: string, sub: string, tMax: number) {
    this.sim = sim; this.title = title; this.sub = sub; this.tMax = tMax;
    this.buf = new Uint8ClampedArray(sim.w * sim.h * 4);
  }
  sample(): void { this.ts.push(this.sim.t); this.ys.push(this.sim.census().evolvedShare); }
  draw(pic: Picture, x0: number): void {
    const { sim } = this, w = sim.w;
    let tx = pic.text(x0 + 2, 3, 'RACE: ', INK); tx = pic.text(tx, 3, 'END-OF-RUN STOCK', 0xf59e0b); tx = pic.text(tx, 3, ' AGAINST ', INK); pic.text(tx, 3, 'FOUNDER STOCK', 0x38bdf8);
    pic.text(x0 + 2, 17, this.sub, DIM);
    sim.render(this.buf); pic.blit(this.buf, w, sim.h, x0, HEAD);
    let y = HEAD + sim.h + 3;
    pic.text(x0 + 2, y, `ORANGE SHARE ${(this.ys.at(-1)! * 100).toFixed(0)}%  (50% = NO ADVANTAGE)`, DIM); y += CAP - 3;
    pic.rect(x0, y, w, SHARE_H, 0x12151b);
    for (let i = 0; i < this.ts.length; i++) {
      const xa = Math.round((this.ts[i] / this.tMax) * (w - 1)), xb = i + 1 < this.ts.length ? Math.round((this.ts[i + 1] / this.tMax) * (w - 1)) : xa + 1;
      const o = Math.round(this.ys[i] * SHARE_H);
      pic.rect(x0 + xa, y, Math.max(1, xb - xa), SHARE_H - o, 0x38bdf8);
      pic.rect(x0 + xa, y + SHARE_H - o, Math.max(1, xb - xa), o, 0xf59e0b);
    }
    for (let x = 0; x < w; x += 6) pic.rect(x0 + x, y + (SHARE_H >> 1), 3, 1, 0xffffff);
  }
}

/** Anything with its own picture (a close-up), under a two-line header. */
export class ViewPane {
  private buf: Uint8ClampedArray;
  readonly sim: Sim; readonly view: { w: number; h: number; render(out: Uint8ClampedArray): void }; readonly title: string; readonly sub: string;
  constructor(sim: Sim, view: { w: number; h: number; render(out: Uint8ClampedArray): void }, title: string, sub: string) {
    this.sim = sim; this.view = view; this.title = title; this.sub = sub;
    this.buf = new Uint8ClampedArray(view.w * view.h * 4);
  }
  sample(): void {}
  draw(pic: Picture, x0: number): void {
    pic.text(x0 + 2, 3, this.title, INK); pic.text(x0 + 2, 17, this.sub, DIM);
    this.view.render(this.buf); pic.blit(this.buf, this.view.w, this.view.h, x0, HEAD);
  }
}
export const viewPaneHeight = (view: { h: number }) => HEAD + view.h + 4;
