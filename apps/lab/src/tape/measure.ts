/**
 * Readouts for the tape probe. Nothing here is read by the world.
 *
 * A "build" is a grown body's outline: where its cells were when its program first ran out, and which are motors,
 * direction kept (the current runs left to right). It is what the program builds, not what hunger has left of it.
 * Two bodies that look the same have the same outline wherever they started growing. Which way a motor pulls is not
 * part of it. Program letters are not used to tell tanks apart, because letters that build nothing differ freely.
 */

import { KIND_PLAIN, programText, type PartsWorld } from '../parts/kernel.ts';
import { buildSplit } from '../parts/measure.ts';

/** What a tank holds, in the words of the Parts split test. */
export type TankKind = 'split' | 'motor' | 'sessile' | 'both' | 'empty';

export interface TankRead {
  bodies: number;
  /** Bodies whose program has run out. Every count below is of these. */
  grown: number;
  /** Founder families with a living member. */
  lines: number;
  withMotor: number;
  meanCells: number;
  kind: TankKind;
  /** Every outline among grown bodies with its count, commonest first (ties in outline order). */
  outlines: [string, number][];
  programs: number;
  topProgram: string;
  topProgramN: number;
  births: number;
  deaths: number;
}

/**
 * An outline as `PartsWorld.shapeOf` writes it (cells counted from the first one built), moved so its left column
 * and top row are 0. Bodies built from opposite ends then read the same when they look the same.
 */
export function outlineKey(shape: string): string {
  const cells = shape.split(' ').map((s) => {
    const m = /^(-?\d+),(-?\d+)(.)$/.exec(s);
    if (!m) throw new Error(`tape: not an outline: "${shape}"`);
    return { x: Number(m[1]), y: Number(m[2]), k: m[3]! };
  });
  const x0 = Math.min(...cells.map((c) => c.x)), y0 = Math.min(...cells.map((c) => c.y));
  return cells.map((c) => `${c.x - x0},${c.y - y0}${c.k}`).sort().join(' ');
}

/**
 * The Parts split rule (NOTE-3): grown bodies with a motor and without are each 5 or more and 15% or more, the ones
 * without took 60% or more of their food from drift, and the ones with a motor 60% or more from the ground. A tank
 * that is not split is "motor" at 85% or more with a motor, "sessile" at 15% or fewer, and "both" between.
 */
export function kindOf(w: PartsWorld): TankKind {
  const s = buildSplit(w, 1);
  if (s.grown === 0) return 'empty';
  const share = (n: number) => n / s.grown;
  const from = (g: { ground: number; drift: number; grip: number }, part: number) => part / Math.max(1, g.ground + g.drift + g.grip);
  if (s.motor.n >= 5 && s.sessile.n >= 5 && share(s.motor.n) >= 0.15 && share(s.sessile.n) >= 0.15
    && from(s.sessile, s.sessile.drift) >= 0.6 && from(s.motor, s.motor.ground) >= 0.6) return 'split';
  if (share(s.motor.n) >= 0.85) return 'motor';
  if (share(s.motor.n) <= 0.15) return 'sessile';
  return 'both';
}

export function readTank(w: PartsWorld): TankRead {
  const outlines = new Map<string, number>(), programs = new Map<string, number>(), lines = new Set<number>();
  let grown = 0, withMotor = 0, cells = 0;
  for (const b of w.bodies) {
    lines.add(b.line);
    const p = programText(b.program);
    programs.set(p, (programs.get(p) ?? 0) + 1);
    if (b.adultShape === null) continue;
    grown++;
    cells += b.cells.length;
    if (b.kinds.some((k) => k !== KIND_PLAIN)) withMotor++;
    const key = outlineKey(b.adultShape);
    outlines.set(key, (outlines.get(key) ?? 0) + 1);
  }
  const ranked = <T extends [string, number]>(m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) as T[];
  const top = ranked(programs)[0] ?? ['', 0];
  return {
    bodies: w.bodies.length, grown, lines: lines.size, withMotor, meanCells: grown ? cells / grown : 0, kind: kindOf(w),
    outlines: ranked(outlines), programs: programs.size, topProgram: top[0], topProgramN: top[1], births: w.births, deaths: w.deaths,
  };
}

/** The tank's commonest grown outline, or '' when nothing is grown. */
export const topOutline = (r: TankRead): string => r.outlines[0]?.[0] ?? '';

/**
 * How unlike two tanks are, from 0 to 1: one minus the share of grown bodies that could be paired off, outline for
 * outline. 0 is the same mix of outlines; 1 is no outline in common.
 */
export function mixDistance(a: TankRead, b: TankRead): number {
  if (a.grown === 0 || b.grown === 0) return a.grown === b.grown ? 0 : 1;
  const other = new Map(b.outlines);
  // In whole numbers, so two tanks with the same mix are at exactly 0.
  let shared = 0;
  for (const [key, n] of a.outlines) shared += Math.min(n * b.grown, (other.get(key) ?? 0) * a.grown);
  return 1 - shared / (a.grown * b.grown);
}

export interface SheetRead {
  /** Different commonest outlines among the tanks: 1 when all agree, 16 when no two do. */
  distinctTop: number;
  /** Tanks in the largest group that share a commonest outline. */
  largestGroup: number;
  /** Mean and least `mixDistance` over all pairs of tanks. */
  meanDistance: number;
  minDistance: number;
  /** Tanks by kind. */
  kinds: Record<TankKind, number>;
}

export function readSheet(tanks: TankRead[]): SheetRead {
  const groups = new Map<string, number>();
  const kinds: Record<TankKind, number> = { split: 0, motor: 0, sessile: 0, both: 0, empty: 0 };
  for (const t of tanks) { groups.set(topOutline(t), (groups.get(topOutline(t)) ?? 0) + 1); kinds[t.kind]++; }
  let sum = 0, min = 1, pairs = 0;
  for (let i = 0; i < tanks.length; i++) for (let j = i + 1; j < tanks.length; j++) {
    const d = mixDistance(tanks[i]!, tanks[j]!);
    sum += d; pairs++;
    if (d < min) min = d;
  }
  return { distinctTop: groups.size, largestGroup: Math.max(0, ...groups.values()), meanDistance: pairs ? sum / pairs : 0, minDistance: pairs ? min : 0, kinds };
}

export interface EndRule {
  /** Different commonest outlines among the tanks at the end. A tank with nothing grown has none and is not counted. */
  distinctEnd: number;
  largestGroup: number;
  /** Tanks whose commonest outline at the end is the one the fork state had. */
  stillForkBuild: number;
  /** Pairs of tanks that end with the same commonest outline, and pairs that do not. */
  pairsSame: number;
  pairsDifferent: number;
  /**
   * Of the pairs that end different: pairs where one tank's end outline is not the fork's and was the other tank's
   * commonest outline at some read after the fork. These are "the same build at different times". A build held only
   * between two reads is missed.
   */
  pairsSameBuildOtherTime: number;
  /** Of the pairs that end different: pairs where one tank still has the fork's outline and the other has moved on. */
  pairsOneStayed: number;
}

/**
 * The rule for "different builds, or the same build at different times", fixed before the long runs.
 * `tops[r][i]` is tank i's commonest grown outline at read r; read 0 is the fork state and the last read is the end.
 */
export function endRule(tops: string[][]): EndRule {
  const last = tops[tops.length - 1]!, forkBuild = tops[0]![0]!;
  const n = last.length;
  // '' is a tank with nothing grown. It is not a build: two such tanks do not share one, at the same time or another.
  const ever = Array.from({ length: n }, (_, i) => new Set(tops.slice(1).map((row) => row[i]!).filter((t) => t !== '')));
  const groups = new Map<string, number>();
  for (const t of last) if (t !== '') groups.set(t, (groups.get(t) ?? 0) + 1);
  const out: EndRule = { distinctEnd: groups.size, largestGroup: Math.max(0, ...groups.values()), stillForkBuild: last.filter((t) => t === forkBuild && t !== '').length, pairsSame: 0, pairsDifferent: 0, pairsSameBuildOtherTime: 0, pairsOneStayed: 0 };
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = last[i]!, b = last[j]!;
    if (a === b && a !== '') { out.pairsSame++; continue; }
    out.pairsDifferent++;
    if ((a !== forkBuild && ever[j]!.has(a)) || (b !== forkBuild && ever[i]!.has(b))) out.pairsSameBuildOtherTime++;
    else if ((a === forkBuild || b === forkBuild) && forkBuild !== '') out.pairsOneStayed++;
  }
  return out;
}
