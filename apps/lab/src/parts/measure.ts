/** Readouts for the parts probe: how bodies make their living, what they look like, and whether a daughter grows like her mother. */

import { CHANNEL_NAMES, KIND_PLAIN, OPS, OP_MOTOR, OP_NOSE, PartsWorld, programText, type Body } from './kernel.ts';

/** A body counts toward a way of living once it has taken this much, and when one channel gave this share of it. */
export const LIVING_MIN_INTAKE = 40;
export const LIVING_SHARE = 0.6;

export type Living = (typeof CHANNEL_NAMES)[number] | 'mixed';

export function livingOf(b: Body): Living | null {
  const total = b.intake[0] + b.intake[1] + b.intake[2];
  if (total < LIVING_MIN_INTAKE) return null;
  for (let c = 0; c < 3; c++) if (b.intake[c]! >= LIVING_SHARE * total) return CHANNEL_NAMES[c]!;
  return 'mixed';
}

/** Draws a body's outline as rows of text: # plain, m motor, n nose motor. The current runs left to right. */
export function drawShape(shape: string): string[] {
  const cells = shape.split(' ').map((s) => {
    const m = /^(-?\d+),(-?\d+)(.)$/.exec(s)!;
    return { x: Number(m[1]), y: Number(m[2]), k: m[3]! };
  });
  const x0 = Math.min(...cells.map((c) => c.x)), x1 = Math.max(...cells.map((c) => c.x));
  const y0 = Math.min(...cells.map((c) => c.y)), y1 = Math.max(...cells.map((c) => c.y));
  const rows: string[] = [];
  for (let y = y0; y <= y1; y++) {
    let row = '';
    for (let x = x0; x <= x1; x++) {
      const c = cells.find((q) => q.x === x && q.y === y);
      row += c ? (c.k === 'p' ? '#' : c.k) : '.';
    }
    rows.push(row);
  }
  return rows;
}

/** True when the body has a tile that is empty and closed on +x, +y and -y by its own cells: a pocket for drift. */
export function hasPocket(w: PartsWorld, b: Body): boolean {
  const s = w.cfg.size;
  for (const t of b.cells) {
    const x = t % s, y = (t - x) / s;
    const u = w.tile(x - 1, y);
    if (w.owner[u] === b.id) continue;
    if (w.owner[w.tile(x - 1, y + 1)] === b.id && w.owner[w.tile(x - 1, y - 1)] === b.id) return true;
  }
  return false;
}

export interface Readout {
  step: number;
  bodies: number;
  cells: number;
  /** Bodies whose program has run out. */
  adults: number;
  meanCells: number;
  meanProgram: number;
  /** Adults by how they have made their living so far. */
  living: Record<Living, number>;
  /** Adults with at least one motor, and adults with a pocket. */
  motile: number;
  pocketed: number;
  /** Lines of descent (founders with living descendants). */
  lines: number;
  /** The commonest adult outlines: count, cells, how those bodies live, one program. */
  shapes: { n: number; cells: number; rows: string[]; living: string; program: string }[];
  /** Distinct adult outlines. */
  distinct: number;
  /** Mean cells of a grown body, and its mean extent across the current (y) and along it (x). */
  adultCells: number;
  across: number;
  along: number;
}

export function readout(w: PartsWorld, top = 4): Readout {
  const living: Record<Living, number> = { ground: 0, drift: 0, grip: 0, mixed: 0 };
  const shapes = new Map<string, { n: number; cells: number; living: Map<string, number>; program: string }>();
  let adults = 0, cells = 0, prog = 0, motile = 0, pocketed = 0, adultCells = 0, across = 0, along = 0;
  const lines = new Set<number>();
  for (const b of w.bodies) {
    cells += b.cells.length;
    prog += b.program.length;
    lines.add(b.line);
    if (b.adultShape === null) continue;
    adults++;
    adultCells += b.cells.length;
    const rows = drawShape(w.shapeOf(b));
    across += rows.length;
    along += rows[0]!.length;
    const l = livingOf(b);
    if (l) living[l]++;
    if (b.kinds.some((k) => k !== KIND_PLAIN)) motile++;
    if (hasPocket(w, b)) pocketed++;
    const key = w.shapeOf(b);
    const e = shapes.get(key) ?? { n: 0, cells: b.cells.length, living: new Map<string, number>(), program: programText(b.program) };
    e.n++;
    if (l) e.living.set(l, (e.living.get(l) ?? 0) + 1);
    shapes.set(key, e);
  }
  const ranked = [...shapes.entries()].sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1)).slice(0, top);
  return {
    step: w.step, bodies: w.bodies.length, cells, adults,
    meanCells: w.bodies.length ? cells / w.bodies.length : 0, meanProgram: w.bodies.length ? prog / w.bodies.length : 0,
    living, motile, pocketed, lines: lines.size, distinct: shapes.size,
    adultCells: adults ? adultCells / adults : 0, across: adults ? across / adults : 0, along: adults ? along / adults : 0,
    shapes: ranked.map(([key, e]) => ({
      n: e.n, cells: e.cells, rows: drawShape(key), program: e.program,
      living: [...e.living.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'too young to say',
    })),
  };
}

/** Counts, over a run, how often a daughter with an exact copy of her mother's program grew the same outline. */
export class HeredityTally {
  exactSame = 0;
  exactDiffer = 0;
  mutantSame = 0;
  mutantDiffer = 0;
  attach(w: PartsWorld): void {
    w.onAdult = (b) => {
      if (b.motherShape === null || b.adultShape === null) return;
      const same = b.adultShape === b.motherShape;
      if (b.exact) { if (same) this.exactSame++; else this.exactDiffer++; } else if (same) this.mutantSame++; else this.mutantDiffer++;
    };
  }
}

/** What a group of grown bodies holds and has eaten over their lives so far. */
export interface BuildCount { n: number; ground: number; drift: number; grip: number }

export interface BuildSplit {
  grown: number;
  /** Grown bodies with at least one motor cell, and grown bodies with none. */
  motor: BuildCount;
  sessile: BuildCount;
  /** Grown bodies with no motor cell whose program does ask for one: one program at two growth outcomes. */
  sessileWithMotorOp: number;
  /** Grown bodies by program, commonest first. */
  programs: (BuildCount & { program: string; motorOp: boolean; withMotor: number })[];
}

/** Splits grown bodies by build (a motor cell or none) and by program, so two builds can be told from one program seen twice. */
export function buildSplit(w: PartsWorld, top = 8): BuildSplit {
  const zero = (): BuildCount => ({ n: 0, ground: 0, drift: 0, grip: 0 });
  const add = (g: BuildCount, b: Body) => { g.n++; g.ground += b.intake[0]; g.drift += b.intake[1]; g.grip += b.intake[2]; };
  const out: BuildSplit = { grown: 0, motor: zero(), sessile: zero(), sessileWithMotorOp: 0, programs: [] };
  const by = new Map<string, BuildSplit["programs"][number]>();
  for (const b of w.bodies) {
    if (b.adultShape === null) continue;
    out.grown++;
    const hasMotor = b.kinds.some((k) => k !== KIND_PLAIN);
    const motorOp = b.program.some((op) => op % OPS === OP_MOTOR || op % OPS === OP_NOSE);
    add(hasMotor ? out.motor : out.sessile, b);
    if (!hasMotor && motorOp) out.sessileWithMotorOp++;
    const text = programText(b.program);
    const e = by.get(text) ?? { ...zero(), program: text, motorOp, withMotor: 0 };
    add(e, b);
    if (hasMotor) e.withMotor++;
    by.set(text, e);
  }
  out.programs = [...by.values()].sort((a, b) => b.n - a.n || (a.program < b.program ? -1 : 1)).slice(0, top);
  return out;
}
