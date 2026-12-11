/**
 * Jar Works, probe 2 (docs/builder-game-plan-2026-12-10.md): a pipe between two Soft Roam 3D jars, as host edits between
 * steps on the CPU reference. No rule of the world changes and nothing here is in a snapshot.
 *
 * A jar's matter is fixed (`restore` refuses a state that does not add up to its configured total), so what crosses a
 * pipe is heredity, not matter:
 * - `tapBodies` takes whole bodies out of a depth band. Each body's stores go to its own jar's reservoir and the body
 *   leaves as a propagule: the genes, plan and family of one of its cells.
 * - `inlet` founds a propagule as one cell in another jar, paid from that jar's reservoir (`Roam3dWorld.found`).
 * Both jars stay exactly conserved: `residual()` is 0 before and after either edit.
 */

import { CELL_FIELDS, R3_NONE, R3_RADIUS, R3_U_SHIFT, type Roam3dSnapshot, type Roam3dWorld } from '@bl/softroam3d-ref';

/** What a tapped body sends down a pipe. */
export interface Propagule {
  chase: number;
  drive: number;
  turn: number;
  lift: number;
  /** 16 plan entries, as `Roam3dFounder.plan` takes them. */
  plan: number[];
  family: number;
  /** The body it was: its cell count, the matter it held (now in the source reservoir) and its mean height in units. */
  cells: number;
  matter: number;
  y: number;
  /** Where its sending cell was, in units. */
  x: number;
  z: number;
}

/** One tile in units. */
export const JAR_TILE = 1 << R3_U_SHIFT;

/**
 * The bodies of a snapshot: live slots joined by mother links and braces. The kernel's own `root` field is only fresh
 * at the start of a step, so this is worked out from the links. Returns the slots of each body, lowest cid first within
 * a body, bodies in order of their lowest cid.
 */
export function bodiesOf(snap: Roam3dSnapshot): number[][] {
  const c = snap.cells;
  const cap = snap.cap;
  const parent = new Int32Array(cap);
  for (let s = 0; s < cap; s++) parent[s] = s;
  const find = (s: number): number => {
    while (parent[s] !== s) { parent[s] = parent[parent[s]]; s = parent[s]; }
    return s;
  };
  const join = (a: number, b: number): void => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  const braces = [c.brace0, c.brace1, c.brace2, c.brace3];
  for (let s = 0; s < cap; s++) {
    if (!c.alive[s]) continue;
    if (c.mother[s] !== R3_NONE) join(s, c.mother[s]);
    for (const b of braces) if (b[s] !== R3_NONE) join(s, b[s]);
  }
  const by = new Map<number, number[]>();
  for (let s = 0; s < cap; s++) {
    if (!c.alive[s]) continue;
    const r = find(s);
    const l = by.get(r);
    if (l) l.push(s); else by.set(r, [s]);
  }
  const out = [...by.values()];
  for (const l of out) l.sort((a, b) => c.cid[a] - c.cid[b]);
  out.sort((a, b) => c.cid[a[0]] - c.cid[b[0]]);
  return out;
}

/** The 16 plan entries of a cell. */
export function planOf(snap: Roam3dSnapshot, slot: number): number[] {
  const c = snap.cells;
  const words = [c.plan0, c.plan1, c.plan2, c.plan3, c.plan4, c.plan5, c.plan6, c.plan7];
  const plan: number[] = [];
  for (const w of words) plan.push(w[slot] & 0xffff, w[slot] >>> 16);
  return plan;
}

export interface TapOptions {
  /**
   * The depth band, in units from the floor: a body is in it when the mean height of its cells is at least `yLo` and
   * under `yHi`. A band that reaches the top of the jar also takes bodies resting exactly at the top.
   */
  yLo: number;
  yHi: number;
  /** Bodies to take at most. */
  max: number;
  /** Only bodies of at least this many cells (default 1: every body). */
  minCells?: number;
}

/**
 * Take up to `max` bodies out of a depth band. Which bodies is a fixed function of the state (a mix of each body's
 * lowest cid and the step), blind to size. Returns what each sends on; the world is left conserved.
 */
export function tapBodies(world: Roam3dWorld, opt: TapOptions): Propagule[] {
  if (opt.max <= 0) return [];
  const snap = world.snapshot();
  const c = snap.cells;
  const minCells = opt.minCells ?? 1;
  const yHi = opt.yHi >= world.dims.spanY ? Infinity : opt.yHi;
  const inBand: { slots: number[]; y: number; key: number }[] = [];
  for (const slots of bodiesOf(snap)) {
    if (slots.length < minCells) continue;
    let sum = 0;
    for (const s of slots) sum += c.y[s];
    const y = Math.floor(sum / slots.length);
    if (y < opt.yLo || y >= yHi) continue;
    inBand.push({ slots, y, key: (Math.imul(c.cid[slots[0]] ^ snap.step, 0x9e3779b1) >>> 0) });
  }
  if (inBand.length === 0) return [];
  inBand.sort((a, b) => a.key - b.key);
  const out: Propagule[] = [];
  const gone = new Uint8Array(snap.cap);
  for (const b of inBand.slice(0, opt.max)) {
    // The sender is the body's oldest cell with no mother (its root); a body always has one, the fallback is its oldest cell.
    const root = b.slots.find((s) => c.mother[s] === R3_NONE) ?? b.slots[0];
    let matter = 0;
    for (const s of b.slots) matter += c.store[s];
    out.push({
      chase: c.gChase[root], drive: c.gDrive[root], turn: c.gTurn[root], lift: c.gLift[root],
      plan: planOf(snap, root), family: c.fam[root], cells: b.slots.length, matter, y: b.y, x: c.x[root], z: c.z[root],
    });
    snap.reservoir += matter;
    for (const s of b.slots) { gone[s] = 1; for (const f of CELL_FIELDS) c[f][s] = 0; }
  }
  // The cached `root` of a cell can be stale and name a cell of another body (the kernel relabels only at the start of a
  // step). Where that cell was just taken, point the survivors at the lowest cid of their own body, which is what the
  // next step's labelling would write anyway.
  for (const slots of bodiesOf(snap)) for (const s of slots) if (gone[c.root[s]]) c.root[s] = slots[0];
  world.restore(snap);
  return out;
}

export interface InletOptions {
  /** Added to the propagule's family, so arrivals and their descendants can be told from residents (0: keep it). */
  familyOffset?: number;
  /** Height to arrive at, in units. Default: the propagule's own neutral height (from its lift gene). */
  y?: number;
  /** Places to try before giving up (a founder too near a live cell is refused). Default 12. */
  tries?: number;
  /** Any whole number; with the world's step it picks the places tried. */
  salt?: number;
}

/**
 * Found a propagule as one cell, paid from this jar's reservoir. Returns its slot, or -1 when every place tried was too
 * near a live cell, or the reservoir could not pay, or no slot was free.
 */
export function inlet(world: Roam3dWorld, p: Propagule, opt: InletOptions = {}): number {
  const d = world.dims;
  const family = ((p.family + (opt.familyOffset ?? 0) - 1) % 0xffff) + 1;
  const home = Math.imul(p.lift + 512, d.spanY) >> 10;
  const y = Math.min(d.spanY - R3_RADIUS, Math.max(R3_RADIUS, opt.y ?? home));
  const tries = opt.tries ?? 12;
  let h = (Math.imul((world.step ^ 0x51ed270b) + (opt.salt ?? 0), 0x85ebca6b) ^ Math.imul(family, 0xc2b2ae35)) >>> 0;
  for (let k = 0; k < tries; k++) {
    h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    const x = h % d.spanXZ;
    h = (Math.imul(h ^ (h >>> 13), 0x297a2d39) + 0x7f4a7c15) >>> 0;
    const z = h % d.spanXZ;
    const [slot] = world.found([{ x, y, z, chase: p.chase, drive: p.drive, turn: p.turn, lift: p.lift, plan: p.plan, family }]);
    if (slot >= 0) return slot;
  }
  return -1;
}

/** One depth band of a jar, for reading who lives where. */
export interface BandRow {
  yLo: number;
  yHi: number;
  cells: number;
  bodies: number;
  /** Mean cells a body (0 with none), and the largest. */
  meanSize: number;
  largest: number;
  /** Mean genes of the band's cells. */
  chase: number;
  drive: number;
  turn: number;
  lift: number;
  /** Cells by family. */
  families: Record<number, number>;
}

/** Who lives at which depth: `bands` equal slices of the column, floor first; a body counts where its mean height is. */
export function bandTable(snap: Roam3dSnapshot, bands: number): BandRow[] {
  const c = snap.cells;
  const spanY = snap.height << R3_U_SHIFT;
  const rows: BandRow[] = Array.from({ length: bands }, (_, k) => ({
    yLo: Math.floor((k * spanY) / bands), yHi: Math.floor(((k + 1) * spanY) / bands),
    cells: 0, bodies: 0, meanSize: 0, largest: 0, chase: 0, drive: 0, turn: 0, lift: 0, families: {},
  }));
  for (const slots of bodiesOf(snap)) {
    let sum = 0;
    for (const s of slots) sum += c.y[s];
    const k = Math.min(bands - 1, Math.floor(((sum / slots.length) * bands) / spanY));
    const r = rows[k];
    r.bodies++;
    r.cells += slots.length;
    r.largest = Math.max(r.largest, slots.length);
    for (const s of slots) {
      r.chase += c.gChase[s]; r.drive += c.gDrive[s]; r.turn += c.gTurn[s]; r.lift += c.gLift[s];
      r.families[c.fam[s]] = (r.families[c.fam[s]] ?? 0) + 1;
    }
  }
  for (const r of rows) {
    if (r.cells === 0) continue;
    r.meanSize = r.cells / r.bodies;
    r.chase /= r.cells; r.drive /= r.cells; r.turn /= r.cells; r.lift /= r.cells;
  }
  return rows;
}

/**
 * An outlet: move `amount` of this jar's own reservoir into the water as a curtain, one field voxel wide and one deep,
 * running the whole way through the jar at (x, y), so a side view shows all of it. Every voxel of the line gets an equal
 * share and the remainder goes to the first. Returns false, changing nothing, when the reservoir cannot pay. The jar's
 * matter is unchanged: this is the kernel's own snow, placed by hand.
 */
export function pourOutlet(world: Roam3dWorld, x: number, y: number, amount: number): boolean {
  const d = world.dims;
  if (!Number.isSafeInteger(amount) || amount <= 0 || world.reservoir < amount) return false;
  const vx = (x >> d.fieldShift) & (d.fx - 1);
  const vy = Math.min(d.fy - 1, Math.max(0, y >> d.fieldShift));
  const water = world.fields.waterFood;
  const each = Math.floor(amount / d.fz);
  for (let vz = 0; vz < d.fz; vz++) water[(vy * d.fz + vz) * d.fx + vx] += each;
  water[vy * d.fz * d.fx + vx] += amount - each * d.fz;
  world.reservoir -= amount;
  return true;
}
