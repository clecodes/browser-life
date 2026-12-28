/**
 * What a Grapple body inherits: a growth plan and the wires in it.
 *
 * A body is squares of soft tissue. It grows from one mouth square: each kind of square says which kind to grow in
 * front, to its left and to its right, so a plan can repeat, branch and curl. Every square has a muscle along its left
 * edge and one along its right, and its kind's wires say what pulls them. Nobody lists body shapes or ways to move.
 */

/** What a wire can listen to. All of it is local to the square or to the square it grew from. */
export const SENSES = ['always', 'on the ground', 'touches another body', 'left side stretched', 'right side stretched', 'parent left muscle', 'parent right muscle', 'parent touches', 'left tired', 'right tired'] as const;
/** What a wire can pull. The grip does something only in the mouth square. */
export const ACTS = ['left muscle', 'right muscle', 'grip'] as const;

export interface Wire { from: number; to: number; w: number }
export interface Kind { /** Kind grown in front, left, right; -1 for none. */ kids: [number, number, number]; wires: Wire[] }
export interface Plan { size: number; kinds: Kind[] }

export interface Square {
  kind: number;
  /** Index of the square it grew from; -1 for the mouth. */
  parent: number;
  x: number; y: number;
  /** 0 right, 1 up, 2 left, 3 down. */
  heading: number;
}

export const MAX_SQUARES = 16;
export const MAX_KINDS = 6;
const MAX_WIRES = 6;
const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** A small seeded generator (mulberry32), so a world can be run again. */
export class Dice {
  private a: number;
  constructor(seed: number) { this.a = seed >>> 0; }
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  state(): number { return this.a; }
  int(n: number): number { return Math.floor(this.next() * n); }
}

/** Three squares in a row, mouth at one end, no wires: it lies where it falls. */
export const founder = (): Plan => ({ size: 3, kinds: [{ kids: [1, -1, -1], wires: [] }, { kids: [1, -1, -1], wires: [] }] });

export const clonePlan = (p: Plan): Plan => ({ size: p.size, kinds: p.kinds.map((k) => ({ kids: [...k.kids], wires: k.wires.map((w) => ({ ...w })) })) });

/** Grow a plan, nearest squares first, until it has its size or nothing more to add. */
export function grow(p: Plan): Square[] {
  const out: Square[] = [{ kind: 0, parent: -1, x: 0, y: 0, heading: 0 }];
  const taken = new Set(['0,0']);
  const size = Math.min(p.size, MAX_SQUARES);
  for (let i = 0; i < out.length && out.length < size; i++) {
    const s = out[i];
    for (let side = 0; side < 3 && out.length < size; side++) {
      const kind = p.kinds[s.kind].kids[side];
      if (kind < 0) continue;
      const heading = (s.heading + [0, 1, 3][side]) % 4;
      const x = s.x + STEP[heading][0], y = s.y + STEP[heading][1];
      if (taken.has(`${x},${y}`)) continue;
      taken.add(`${x},${y}`);
      out.push({ kind, parent: i, x, y, heading });
    }
  }
  return out;
}

const newWire = (d: Dice): Wire => ({ from: d.int(SENSES.length), to: d.int(ACTS.length), w: (d.next() * 2 - 1) * 4 });

/** One copying error. Every change is blind to what it does to the body. */
function slip(p: Plan, d: Dice): void {
  const k = p.kinds[d.int(p.kinds.length)];
  const what = d.next();
  if (what < 0.15) p.size = Math.max(1, Math.min(MAX_SQUARES, p.size + (d.next() < 0.5 ? -1 : 1)));
  else if (what < 0.35) k.kids[d.int(3)] = d.int(p.kinds.length + 1) - 1;
  else if (what < 0.45) {
    if (p.kinds.length >= MAX_KINDS) return;
    // A copied kind starts out identical and can then drift: the plan's way of getting longer.
    p.kinds.push({ kids: [...k.kids], wires: k.wires.map((w) => ({ ...w })) });
    p.kinds[d.int(p.kinds.length - 1)].kids[d.int(3)] = p.kinds.length - 1;
  } else if (what < 0.7) { if (k.wires.length < MAX_WIRES) k.wires.push(newWire(d)); }
  else if (what < 0.8) { if (k.wires.length) k.wires.splice(d.int(k.wires.length), 1); }
  else if (k.wires.length) {
    const w = k.wires[d.int(k.wires.length)];
    if (what < 0.93) w.w = Math.max(-4, Math.min(4, w.w + (d.next() * 2 - 1)));
    else if (what < 0.965) w.from = d.int(SENSES.length);
    else w.to = d.int(ACTS.length);
  }
}

/** A daughter's plan: usually the mother's, sometimes with one to three slips. */
export function copyPlan(p: Plan, chance: number, d: Dice): Plan {
  const q = clonePlan(p);
  if (d.next() < chance) for (let n = 1 + d.int(3); n > 0; n--) slip(q, d);
  return q;
}

/** The outline as text, the same for a body and its rotations and mirror image. */
export function outline(squares: readonly { x: number; y: number }[]): string {
  let best = '';
  for (let m = 0; m < 2; m++) for (let r = 0; r < 4; r++) {
    const t = squares.map(({ x, y }) => { let a = m ? -x : x, b = y; for (let i = 0; i < r; i++) [a, b] = [-b, a]; return [a, b]; });
    const x0 = Math.min(...t.map((c) => c[0])), y0 = Math.min(...t.map((c) => c[1]));
    const s = t.map(([a, b]) => `${a - x0}.${b - y0}`).sort().join(' ');
    if (!best || s < best) best = s;
  }
  return best;
}

export const describe = (p: Plan): string => `${p.size} squares; ${p.kinds.map((k, i) => `${i}[${k.kids.join(' ')}]${k.wires.map((w) => ` ${SENSES[w.from]}>${ACTS[w.to]}x${w.w.toFixed(1)}`).join(',')}`).join(' | ')}`;
