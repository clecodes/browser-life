/**
 * Measures of a dance meadow. Nothing in the world reads these.
 *
 * Two dances are compared the way a long photograph would show them: as the figures they trace, each centred on its own
 * middle, whichever way round and from whichever beat they are flown. The distance is in squares: how far, on average,
 * a point of one figure is from the nearest point of the other.
 */
import { DANCE, type DanceConfig, type DanceWorld, founderDance, tracePath, UNIT } from './kernel.ts';

export interface Figure { x: Float64Array; y: Float64Array }

/** The figure a dance settles into: a point every second step of a round (every step if the round is short or odd),
 *  in squares, centred on its own middle. */
export function figureOf(c: DanceConfig, dance: number[]): Figure {
  const p = tracePath(c, dance);
  const stride = p.x.length >= 96 && p.x.length % 2 === 0 ? 2 : 1;
  const m = p.x.length / stride;
  const x = new Float64Array(m), y = new Float64Array(m);
  let sx = 0, sy = 0;
  for (let k = 0; k < m; k++) { x[k] = p.x[stride * k]! / UNIT; y[k] = p.y[stride * k]! / UNIT; sx += x[k]!; sy += y[k]!; }
  for (let k = 0; k < m; k++) { x[k]! -= sx / m; y[k]! -= sy / m; }
  return { x, y };
}

const oneWay = (a: Figure, b: Figure): number => {
  let sum = 0;
  for (let i = 0; i < a.x.length; i++) {
    let least = Infinity;
    for (let j = 0; j < b.x.length; j++) {
      const dx = a.x[i]! - b.x[j]!, dy = a.y[i]! - b.y[j]!, d = dx * dx + dy * dy;
      if (d < least) least = d;
    }
    sum += Math.sqrt(least);
  }
  return sum / a.x.length;
};
/** How far apart two figures are, in squares. 0 for the same figure. */
export const apart = (a: Figure, b: Figure): number => (oneWay(a, b) + oneWay(b, a)) / 2;

/** How wide a figure is: twice the mean distance of its points from its middle. */
export const width = (a: Figure): number => {
  let s = 0;
  for (let i = 0; i < a.x.length; i++) s += Math.hypot(a.x[i]!, a.y[i]!);
  return (2 * s) / a.x.length;
};

/**
 * Rings and the rest. Added on 24 December AFTER the pictures of seeds 1 to 4 were seen, so by itself it proves nothing.
 * Some figures in those pictures are hollow rings and some are strokes through their own middle. This is the share of
 * a figure's round spent within 3 squares of its own middle; a ring is a figure for which that is under a twentieth.
 */
export const throughMiddle = (f: Figure): number => {
  let n = 0;
  for (let k = 0; k < f.x.length; k++) if (f.x[k]! ** 2 + f.y[k]! ** 2 < 9) n++;
  return n / f.x.length;
};
export const isRing = (f: Figure): boolean => throughMiddle(f) < 0.05;
/** A figure's long axis: its direction in degrees (0 to 180, 0 is east-west) and its length against the short axis. */
export const longAxis = (f: Figure): { angle: number; long: number } => {
  let xx = 0, yy = 0, xy = 0;
  for (let k = 0; k < f.x.length; k++) { xx += f.x[k]! ** 2; yy += f.y[k]! ** 2; xy += f.x[k]! * f.y[k]!; }
  const t = Math.atan2(2 * xy, xx - yy) / 2, tr = xx + yy, det = Math.sqrt(((xx - yy) / 2) ** 2 + xy ** 2);
  return { angle: ((t * 180) / Math.PI + 180) % 180, long: Math.sqrt((tr / 2 + det) / Math.max(1e-9, tr / 2 - det)) };
};

/** Figures are worked out once for each distinct dance. */
export class Figures {
  private seen = new Map<string, Figure>();
  constructor(readonly cfg: DanceConfig) {}
  of(dance: number[]): Figure {
    const key = dance.join(',');
    let f = this.seen.get(key);
    if (!f) { f = figureOf(this.cfg, dance); this.seen.set(key, f); if (this.seen.size > 4000) this.seen.delete(this.seen.keys().next().value!); }
    return f;
  }
  founder(): Figure { return this.of(founderDance(this.cfg.beats)); }
}

/**
 * For comparing a new dance with its teacher's and with a stranger's: the perch of a settled flyer that is not the
 * pupil, its teacher, another pupil of that teacher, or the teacher's own teacher. The first such in a fixed order from
 * the teacher's perch, or -1. In a meadow that has come down to one teaching line every flyer is distant kin; this only
 * keeps out the nearest.
 */
export function strangerTo(w: DanceWorld, pupil: number, teacher: number): number {
  const t = w.flyers[teacher]!;
  for (let k = 1; k < w.n; k++) {
    const o = (teacher + k * 29) % w.n, f = w.flyers[o]!;
    if (o !== pupil && o !== teacher && f.mode === DANCE && f.teacherId !== t.id && f.id !== t.teacherId) return o;
  }
  return -1;
}

/**
 * Two figures nearer than this are called the same style. Set on 24 December from the hand-over assay
 * (experiments/dance/mutants.ts), before any run on seeds 1 to 4: nine in ten single hand-overs land within 1.32
 * squares of the teacher, and unrelated dances are about 3.4 apart on average. See docs/dance-2026-12-24/NOTE.md.
 */
export const SAME_STYLE = 1.3;

export interface Look {
  step: number;
  /** Flyers with a settled dance. */
  dancers: number;
  /** Mean distance of the dances from the plain circle, and their mean width, in squares. */
  fromCircle: number;
  width: number;
  /** Mean distance between dances on neighbouring perches, and between dances at least three perches apart. null when
   *  there is no such pair. */
  neighbours: number | null;
  strangers: number | null;
  /** Connected groups: dances joined, directly or through a chain of others, by being nearer than SAME_STYLE. How many
   *  groups hold three or more flyers, and the size of the largest. A chain of in-betweens joins two distant figures. */
  styles: number;
  largest: number;
  /** Share of dances that are farther than SAME_STYLE from every dance at the last look. null at the first look. */
  fresh: number | null;
  /** First flyers whose teaching line is still flown, dances whose line is not known, and the middle number of
   *  hand-overs. */
  lines: number;
  unknownLine: number;
  handovers: number;
  /** Added after seeds 1 to 4 were seen (see throughMiddle). How many of the dances are rings. For the rest: the mean
   *  direction of the long axis in degrees and how far they agree on it (0 none, 1 all the same). And whether flyers of
   *  one kind sit together: the share of neighbouring pairs that are of the same kind, and of far pairs. */
  rings: number;
  restAxis: number | null;
  restAgree: number | null;
  sameKindNeighbours: number | null;
  sameKindStrangers: number | null;
}

/** One look at a meadow. `before` is the dances at the previous look. */
export function lookAt(w: DanceWorld, figs: Figures, before: Figure[] | null): { look: Look; figures: Figure[] } {
  const c = w.cfg;
  const who: number[] = [];
  for (let i = 0; i < w.n; i++) if (w.flyers[i]!.mode === DANCE) who.push(i);
  const fig = who.map((i) => figs.of(w.flyers[i]!.dance));
  const m = who.length;
  const founder = figs.founder();
  const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
  const d: number[][] = who.map(() => new Array<number>(m).fill(0));
  const near: number[] = [], far: number[] = [];
  const ring = fig.map(isRing);
  const nearKind: number[] = [], farKind: number[] = [];
  const group = who.map((_, k) => k);
  const find = (k: number): number => { while (group[k] !== k) k = group[k] = group[group[k]!]!; return k; };
  const torus = (a: number, b: number, span: number) => { const t = Math.abs(a - b) % span; return Math.min(t, span - t); };
  for (let a = 0; a < m; a++) {
    for (let b = a + 1; b < m; b++) {
      const dist = fig[a] === fig[b] ? 0 : apart(fig[a]!, fig[b]!);
      d[a]![b] = d[b]![a] = dist;
      const px = torus(w.perchX(who[a]!), w.perchX(who[b]!), c.field), py = torus(w.perchY(who[a]!), w.perchY(who[b]!), c.field);
      const sep = Math.hypot(px, py) / c.spacing;
      if (sep < 1.5) { near.push(dist); nearKind.push(ring[a] === ring[b] ? 1 : 0); } else if (sep >= 3) { far.push(dist); farKind.push(ring[a] === ring[b] ? 1 : 0); }
      if (dist < SAME_STYLE) group[find(a)] = find(b);
    }
  }
  const sizes = new Map<number, number>();
  for (let k = 0; k < m; k++) sizes.set(find(k), (sizes.get(find(k)) ?? 0) + 1);
  const fresh = before?.length && m ? fig.filter((f) => before.every((g) => f !== g && apart(f, g) >= SAME_STYLE)).length / m : null;
  const gens = who.map((i) => w.flyers[i]!.gen).sort((a, b) => a - b);
  // Directions repeat every half turn, so they are averaged as doubled angles.
  const axes = fig.filter((_, k) => !ring[k]).map((f) => (longAxis(f).angle * Math.PI) / 90);
  const ac = mean(axes.map(Math.cos)), as = mean(axes.map(Math.sin));
  return {
    figures: fig,
    look: {
      step: w.step, dancers: m,
      fromCircle: mean(fig.map((f) => (f === founder ? 0 : apart(f, founder)))) ?? 0, width: mean(fig.map(width)) ?? 0,
      neighbours: mean(near), strangers: mean(far),
      styles: [...sizes.values()].filter((s) => s >= 3).length, largest: Math.max(0, ...sizes.values()),
      fresh, lines: new Set(who.map((i) => w.flyers[i]!.root).filter((r) => r >= 0)).size, unknownLine: who.filter((i) => w.flyers[i]!.root < 0).length,
      handovers: gens[gens.length >> 1] ?? 0,
      rings: ring.filter(Boolean).length,
      restAxis: ac === null || as === null ? null : ((Math.atan2(as, ac) * 90) / Math.PI + 180) % 180, restAgree: ac === null || as === null ? null : Math.hypot(ac, as),
      sameKindNeighbours: mean(nearKind), sameKindStrangers: mean(farKind),
    },
  };
}
