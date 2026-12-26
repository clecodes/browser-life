/**
 * Ways of living and chains in a world of forms (climb 5, docs/eukaryote-2026-12-25/PROMPT-5.md, section 7), counted from matter that in fact moved and never from genes. Reads
 * the world and never writes to it. Used by experiments/softroam/rung4-reading.ts (frozen by hash with this file) and by the page.
 *
 * The world must be `watching`: each pool of matter then carries one maker, redrawn in proportion to what comes in, so over a spell the matter a cell takes up is credited to the
 * cells that let it out in the right shares on average. Who made any one unit is a draw, so units by maker are an estimate. A spell is SPELL steps; at its end:
 *
 *  - A cell's **way of living** is the form it took up most of from outside itself and the form it let out most of, what it let out and took up again itself left out of both. Light
 *    counts as a form (the table's top one), and spent matter as what is let out (0). A cell that took up fewer than LEAST units in the spell has no way.
 *  - A **link** goes from one maker cell to one taker cell: the form the maker lets out most of is the form the taker takes most of, and LEAST_LINK units or more of it went from that maker to
 *    that taker. A taker's supplier is the one such maker that gave it most (of several it has only this one is followed). A maker that has died since can still be the supplier; it is not
 *    counted as a member.
 *  - How the two sat (SEATS) is noted at each meal, most units deciding: `in` the taker inside the maker, `on` the maker inside the taker, `by` both inside one cell, `to` in different outer
 *    cells of one body, the matter having come along a bond, `gr` the matter was taken off open ground, wherever they sat. Matter whose maker is dead or gone from the inside it was taken
 *    out of makes no link.
 *  - A **chain** is what is found by going from a cell to its supplier, to the supplier's supplier and so on, to the first cell that lives on light or, for half or more of its main form, on the dead.
 *    A walk that ends anywhere else, or comes back to a cell met before, has found no chain. It counts from two links (three cells). Its name is its ways and seats from the light down. A cell belongs to a chain when it is one of the
 *    cells of a found one, so a cell can belong to several, and the first part of a long chain is counted as a chain itself. The share of a chain is its living cells over all living cells.
 *  - A chain **holds** at the end of a spell when, over the last WINDOW spells, its share is HOLD or more on average and in at least half of them.
 */
import type { SoftRoamWorld } from './kernel.ts';

export const SPELL = 1000;
export const LEAST = 20;
export const LEAST_LINK = 20;
export const WINDOW = 10;
export const HOLD = 0.05;
export const SEATS = ['in', 'on', 'by', 'to', 'gr'] as const;
export type Seat = (typeof SEATS)[number];
/** Numbers a meal in `meals`. */
export const MEAL = 7;

/** Whether a share, or a mean of WINDOW shares, is at least so much. The 1e-12 takes in only the rounding of a sum of ten: 5% exactly is 5%, and nothing a dish can count under it is. */
export const atLeast = (share: number, much: number): boolean => share >= much - 1e-12;

/** Whether a chain holds, by its shares in the last spells (the last WINDOW of them are read; with fewer it does not). */
export function holding(shares: readonly number[]): boolean {
  if (shares.length < WINDOW) return false;
  let sum = 0, n = 0;
  for (let i = shares.length - WINDOW; i < shares.length; i++) { sum += shares[i]; if (atLeast(shares[i], HOLD)) n++; }
  return atLeast(sum / WINDOW, HOLD) && 2 * n >= WINDOW;
}

/** What one cell did in a spell. */
export interface Living {
  cid: number;
  /** Units taken up by form (from others, light and the dead; index: form), and let out by form, both without what it took of its own. */
  took: number[];
  out: number[];
  /** Units taken up of what the dead left, by form. */
  dead: number[];
  /** All units its steps handled, and those of them that it had let out itself. */
  handled: number;
  own: number;
  /** Main intake and main output; from is 0 when it has no way. */
  from: number;
  to: number;
  /** Units taken by maker and form: key maker * 8 + form, one number a seat. */
  makers: Map<number, number[]>;
}
export interface Supply { way: string; seat: Seat; units: number; maker: number; /** The maker lives on light or on the dead. */ root: boolean }
export interface Chain { name: string; links: number; cells: number; share: number; /** Units that crossed its links in the spell, each link of each found chain once. */ crossed: number }
export interface Spell {
  step: number;
  cells: number;
  outer: number;
  /** Living cells by way ("6>4"), and those with none. */
  ways: Record<string, number>;
  chains: Chain[];
  /** Units handled by all cells; those handled by cells that live on light, let out spent matter in the main and had a tenth or less of what they handled from anybody else. */
  moved: number;
  alone: number;
}

export const wayName = (l: Living): string => (l.from === 0 ? '' : `${l.from}>${l.to}`);
const most = (v: readonly number[], first: number): number => { let best = -1; for (let i = first; i < v.length; i++) if (v[i] > 0 && (best < 0 || v[i] > v[best])) best = i; return best; };

export class ChainLedger {
  private now = new Map<number, Living>();
  private before = new Map<number, Living>();
  private top = 0;
  /** Set at the end of a spell. */
  suppliers = new Map<number, Supply>();

  /** Call after each step of a watching world. */
  observe(w: SoftRoamWorld): void {
    if (!w.watching) throw new Error('a ledger needs a watching world');
    const m = w.meals;
    for (let i = 0; i < m.length; i += MEAL) {
      const cid = m[i];
      const maker = m[i + 1], from = m[i + 2], to = m[i + 3], units = m[i + 4], left = m[i + 5], seat = m[i + 6];
      let l = this.now.get(cid);
      if (l === undefined) { const zero = (): number[] => new Array<number>(8).fill(0); l = { cid, took: zero(), out: zero(), dead: zero(), handled: 0, own: 0, from: 0, to: 0, makers: new Map() }; this.now.set(cid, l); }
      l.handled += units;
      l.out[to] += left;
      if (maker === cid) { l.own += units; l.out[from] -= units; continue; }
      l.took[from] += units;
      if (maker === 0) { l.dead[from] += units; continue; }
      if (seat >= SEATS.length) continue;
      const key = maker * 8 + from;
      let s = l.makers.get(key);
      if (s === undefined) { s = [0, 0, 0, 0, 0]; l.makers.set(key, s); }
      s[seat] += units;
    }
  }

  /** What the cell with this serial number did in the last whole spell. */
  living(cid: number): Living | undefined { return this.before.get(cid); }

  /** In the last whole spell: the cell, its supplier, the supplier's supplier and so on, and the name of what was found from the light (or the dead) down; null when the walk ends elsewhere. */
  trace(cid: number): { name: string; path: number[]; crossed: number } | null {
    const me = this.before.get(cid);
    if (me === undefined || me.from === 0) return null;
    const path = [cid];
    let name = wayName(me);
    let crossed = 0;
    let root = this.rooted(me);
    while (!root) {
      const at = this.suppliers.get(path[path.length - 1]);
      if (at === undefined || path.includes(at.maker)) return null;
      name = `${at.way} ${at.seat} ${name}`;
      crossed += at.units;
      path.push(at.maker);
      root = at.root;
    }
    return { name, path, crossed };
  }

  private rooted(l: Living): boolean { return l.from === this.top || 2 * l.dead[l.from] >= l.took[l.from]; }

  /** Close the spell: what it found. Starts the next. */
  close(w: SoftRoamWorld): Spell {
    this.top = w.formN + 1;
    for (const l of this.now.values()) {
      const total = l.took.reduce((s, v) => s + v, 0);
      const from = most(l.took, 1), to = most(l.out, 0);
      if (total >= LEAST && from > 0 && to >= 0) { l.from = from; l.to = to; }
    }
    // A maker that did nothing in this spell (it had died) is known by what it did in the last.
    const known = (cid: number): Living | undefined => { const l = this.now.get(cid); return l !== undefined && l.from > 0 ? l : this.before.get(cid) ?? l; };
    const suppliers = new Map<number, Supply>();
    for (const l of this.now.values()) {
      if (l.from === 0) continue;
      let best: Supply | null = null;
      for (const [key, seats] of l.makers) {
        if (key % 8 !== l.from) continue;
        const maker = Math.floor(key / 8);
        const units = seats.reduce((n, v) => n + v, 0);
        if (units < LEAST_LINK || (best !== null && (units < best.units || (units === best.units && maker > best.maker)))) continue;
        const k = known(maker);
        if (k === undefined || k.from === 0 || k.to !== l.from) continue;
        best = { way: wayName(k), seat: SEATS[most(seats, 0)], units, maker, root: this.rooted(k) };
      }
      if (best !== null) suppliers.set(l.cid, best);
    }
    let moved = 0, alone = 0;
    for (const l of this.now.values()) {
      moved += l.handled;
      const others = l.took.reduce((s, v, f) => (f === this.top ? s : s + v), 0);
      if (l.from === this.top && l.to === 0 && others * 10 <= l.handled) alone += l.handled;
    }
    this.suppliers = suppliers;
    this.before = this.now;
    this.now = new Map();
    const cells: number[] = [];
    let outer = 0;
    const ways: Record<string, number> = {};
    for (let c = 0; c < w.cap; c++) {
      if (!w.alive[c]) continue;
      cells.push(w.cid[c]);
      if (w.hostOf[c] < 0) outer++;
      const l = this.before.get(w.cid[c]);
      const name = l === undefined ? '' : wayName(l);
      ways[name] = (ways[name] ?? 0) + 1;
    }
    const alive = new Set(cells);
    const found = new Map<string, { links: number; members: Set<number>; crossed: number; seen: Set<number> }>();
    for (const cid of cells) {
      const t = this.trace(cid);
      if (t === null || t.path.length < 3) continue;
      let f = found.get(t.name);
      if (f === undefined) { f = { links: t.path.length - 1, members: new Set(), crossed: 0, seen: new Set() }; found.set(t.name, f); }
      for (const p of t.path) if (alive.has(p)) f.members.add(p);
      for (const p of t.path.slice(0, -1)) if (!f.seen.has(p)) { f.seen.add(p); f.crossed += suppliers.get(p)!.units; }
    }
    const chains = [...found].map(([name, f]) => ({ name, links: f.links, cells: f.members.size, share: cells.length === 0 ? 0 : f.members.size / cells.length, crossed: f.crossed }));
    chains.sort((a, b) => b.cells - a.cells || (a.name < b.name ? -1 : 1));
    return { step: w.step, cells: cells.length, outer, ways, chains, moved, alone };
  }
}
