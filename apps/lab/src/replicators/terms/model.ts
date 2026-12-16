/**
 * Terms: a rewriting chemistry (after Fontana's AlChemy and Kruszewski and Mikolov's combinatory chemistry).
 * Molecules are expressions over the combinators S, K, I, living in a 16 x 16 lattice of wells. Chemistry is
 * rewriting (see ./chem.ts): I and K reductions let atoms and parts go, and an S reduction needs a second copy of its
 * last argument, which is assembled atom by atom from free atoms by later fill events. Atoms are conserved exactly.
 *
 * Nothing here names a replicator. The observer marks the root of every finished copy (a label no rule reads) and
 * counts, per kind (canonical string), the copies alive.
 */
import { Rng, fnv } from '../rng.ts';
import type { AssayResult, Condition, Sim, SimDef } from '../types.ts';
import {
  APP, FRAME, I, K, S, CLOSED, type Act, type Errors, type Node, type Well,
  act, app, atom, countAtoms, parse, release, size, str,
} from './chem.ts';

export const G = 16;          // wells per side
const CELL = 24;              // pixels per well
export const CAP = 160;              // no molecule can grow past this many atoms (a fill that would do so fails)
export const UNIT = 4;               // a finished copy whose kind has at least this many atoms is replicator-size
export const ACTIONS = 3;            // actions per molecule per step
export const CLEAVE = 4096;          // a molecule of n atoms splits at its top with chance (n*n + 64)/CLEAVE per step
const DRIFT = 24;             // out of 256: chance a small molecule hops to a neighbour per step
const CONDENSE = 16;          // out of 256: chance per well per step that two free things join
const FOOD = 4;               // only pairs this small (in atoms, together) may join, in every condition
const ATOMS = [0, 80, 24, 56]; // free atoms per well at the start, by kind (S, K, I)

/** The founder, found by ./search.ts (see experiments/replicators/terms.md). */
export const FOUNDER_UNIT = 'S(SII)(SII)';
export const FOUNDER = `${FOUNDER_UNIT}(${FOUNDER_UNIT})`;

/** A founder molecule X X. Both halves are marked as copies for the observer (a label no rule reads). */
function founder(tag: number): Node {
  const m = parse(FOUNDER, 0, tag);
  m.l!.made = 1; m.r!.made = 1;
  return m;
}

/** Per-fill slip chances out of 65536. `evolve`: wrong kind, extra atom, skipped right half, and a fresh marker.
 *  `neutral`: the same total chance, all of it a fresh marker (heritable, read by no rule). `nomut`: none. */
function errorsFor(condition: Condition): Errors {
  const sub = 200, ins = 80, del = 80, mark = 200;
  if (condition === 'evolve') return { sub, ins, del, mark };
  if (condition === 'neutral') return { sub: 0, ins: 0, del: 0, mark: mark + sub + ins + del };
  return { sub: 0, ins: 0, del: 0, mark: 0 };
}

function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** The observer's view of a copy: I-redexes (I x, which will rewrite to x) are read through, so a copy that still
 *  carries a leading I counts as the kind it is about to become. Read only; builds a new tree, changes nothing. */
function core(n: Node): Node {
  if (n.t !== APP) return n;
  if (n.l!.t === I) return core(n.r!);
  return app(core(n.l!), core(n.r!));
}

/** True when no frame is open anywhere inside (a copy in the middle of rewriting is not counted until it settles). */
function settled(n: Node): boolean { return n.t !== FRAME && (n.t !== APP || (settled(n.l!) && settled(n.r!))); }

/** A finished copy found by the observer. `size` counts its atoms; `core`, `s`, `k` count its kind's. */
interface Unit { kind: string; size: number; core: number; s: number; k: number; tag: number; tag0: number; fl: number; well: number }

export class TermsWorld implements Sim {
  readonly w = G * CELL;
  readonly h = G * CELL;
  t = 0;
  wells: Well[] = [];
  births = 0;
  private rng: Rng;
  private err: Errors;
  private out: Act = { did: 0, born: null, template: null, gone: false };

  constructor(seed: number, condition: Condition, plant = true, atoms: number[] = ATOMS) {
    this.rng = new Rng(seed * 7919 + 17);
    this.err = errorsFor(condition);
    for (let i = 0; i < G * G; i++) this.wells.push({ atoms: atoms.slice(), mols: [] });
    if (!plant) return;
    // Founders: one founder molecule in a quarter of the wells, chosen by a setup stream that only the seed sets.
    const setup = new Rng(seed * 104729 + 3);
    for (let i = 0; i < G * G; i++) if (setup.int(4) === 0) this.plant(i, founder(0));
  }

  /** Put a molecule in a well, taking its atoms out of that well's free atoms so totals stay the same. */
  plant(i: number, m: Node): void {
    const c = [0, 0, 0, 0];
    countAtoms(m, c);
    const w = this.wells[i];
    for (let k = S; k <= I; k++) {
      // Take any shortfall from the neighbours in a fixed order; the world total never changes.
      let need = c[k], j = 0;
      while (need > 0) {
        const src = this.wells[(i + j) % (G * G)];
        const take = Math.min(need, src.atoms[k]);
        src.atoms[k] -= take; need -= take; j++;
        if (j > G * G) throw new Error('not enough atoms to plant');
      }
    }
    w.mols.push(m);
  }

  step(): void {
    const rng = this.rng, out = this.out;
    const moves: { to: number; m: Node }[] = [];
    const atomMoves: number[] = [];
    for (let i = 0; i < G * G; i++) {
      const w = this.wells[i];
      // Rewriting: each molecule that was here at the start of the step gets ACTIONS tries, each at one of its
      // sites picked at random. Molecules let go during the step wait for the next one.
      for (let j = w.mols.length - 1; j >= 0; j--) {
        for (let a = 0; a < ACTIONS && j < w.mols.length; a++) {
          const m = w.mols[j];
          if (m.q) break;
          act(w, j, rng, this.err, CAP, out);
          if (out.did === CLOSED && size(core(out.born!)) >= UNIT) this.births++;
          if (out.gone) break;
        }
      }
      // Cleave: a molecule splits at its top; bigger ones far more often. A frame that splits lets its half-made
      // copy fall apart into free atoms. Drift: otherwise a molecule may hop to a neighbour, smaller ones more often.
      for (let j = w.mols.length - 1; j >= 0; j--) {
        const m = w.mols[j];
        const n = size(m);
        if (rng.int(CLEAVE) < n * n + 64) {
          w.mols[j] = w.mols[w.mols.length - 1]; w.mols.pop();
          if (m.t === APP) { release(w, m.l!); release(w, m.r!); }
          else { release(w, m.l!); release(w, m.r!); release(w, m.z!); countAtoms(m.c!, w.atoms); }
        } else if (rng.int(256 * (8 + n)) < DRIFT * 8 * 3) {
          w.mols[j] = w.mols[w.mols.length - 1]; w.mols.pop();
          moves.push({ to: this.neighbour(i, rng.int(4)), m });
        }
      }
      // Condense: two free things (atoms or molecules) join into an application.
      if (rng.int(256) < CONDENSE) this.condense(w);
      // Free atoms spread.
      for (let k = S; k <= I; k++) {
        const n = w.atoms[k] >> 3;
        if (n === 0) continue;
        w.atoms[k] -= n;
        atomMoves.push(this.neighbour(i, rng.int(4)), k, n);
      }
    }
    for (const mv of moves) this.wells[mv.to].mols.push(mv.m);
    for (let j = 0; j < atomMoves.length; j += 3) this.wells[atomMoves[j]].atoms[atomMoves[j + 1]] += atomMoves[j + 2];
    this.t++;
  }

  private neighbour(i: number, d: number): number {
    const x = i % G, y = (i / G) | 0;
    if (d === 0) return y * G + (x + 1) % G;
    if (d === 1) return y * G + (x + G - 1) % G;
    if (d === 2) return ((y + 1) % G) * G + x;
    return ((y + G - 1) % G) * G + x;
  }

  private condense(w: Well): void {
    const rng = this.rng;
    const free = w.atoms[S] + w.atoms[K] + w.atoms[I];
    const total = free + w.mols.length;
    if (total < 2) return;
    const pick = (): Node | null => {
      const r = rng.int(free + w.mols.length);
      if (r < w.mols.length) { const m = w.mols[r]; return m.t === FRAME ? null : m; }
      let q = r - w.mols.length;
      for (let k = S; k <= I; k++) { if (q < w.atoms[k]) return atom(k, 0, 2); q -= w.atoms[k]; }
      return null;
    };
    const a = pick(), b = pick();
    if (!a || !b || a === b) return;
    if (size(a) + size(b) > FOOD) return;
    if (a.t !== APP && b.t === a.t && w.atoms[a.t] < 2) return;
    for (const x of [a, b]) {
      if (x.t === APP) { const j = w.mols.indexOf(x); w.mols[j] = w.mols[w.mols.length - 1]; w.mols.pop(); }
      else w.atoms[x.t]--;
    }
    w.mols.push(app(a, b));
  }

  /** Every finished copy of replicator size alive, with its well. Observer only. */
  units(): Unit[] {
    const out: Unit[] = [];
    const visit = (n: Node, well: number) => {
      if (n.t === APP) { visit(n.l!, well); visit(n.r!, well); }
      else if (n.t === FRAME) { visit(n.l!, well); visit(n.r!, well); visit(n.z!, well); }
      else return;
      if (!n.made || !settled(n)) return;
      const k = core(n);
      const cc = [0, 0, 0, 0];
      countAtoms(k, cc);
      if (cc[S] + cc[K] + cc[I] < UNIT) return;
      const sz = size(n);
      let tag = 0, tag0 = 0, fl = 0;
      const lab = (x: Node) => { if (x.t === APP) { lab(x.l!); lab(x.r!); } else if (x.t >= S && x.t <= I) { tag += x.tag === 1 ? 1 : 0; tag0 += x.tag === 0 ? 1 : 0; fl = Math.imul(fl ^ x.fl, 0x01000193) >>> 0; } };
      lab(n);
      out.push({ kind: str(k), size: sz, core: cc[S] + cc[K] + cc[I], s: cc[S], k: cc[K], tag, tag0, fl, well });
    };
    this.wells.forEach((w, i) => { for (const m of w.mols) visit(m, i); });
    return out;
  }

  /** The observer's view (I-redexes read through) of every replicator-size copy whose kind has two or more copies
   *  alive. Fresh trees that share atom leaves with the world; used by the assay to sample the end-of-run stock. */
  unitNodes(): Node[] {
    const found: Node[] = [];
    const visit = (n: Node) => {
      if (n.t === APP) { visit(n.l!); visit(n.r!); if (n.made && settled(n)) { const k = core(n); if (size(k) >= UNIT) found.push(k); } }
      else if (n.t === FRAME) { visit(n.l!); visit(n.r!); visit(n.z!); }
    };
    for (const w of this.wells) for (const m of w.mols) visit(m);
    const count = new Map<string, number>();
    const kinds = found.map(str);
    for (const k of kinds) count.set(k, (count.get(k) ?? 0) + 1);
    return found.filter((_, i) => (count.get(kinds[i]) ?? 0) > 1);
  }

  census(): Record<string, number> {
    const us = this.units();
    const byKind = new Map<string, number>();
    const byVariant = new Map<string, number>();
    for (const u of us) { byKind.set(u.kind, (byKind.get(u.kind) ?? 0) + 1); const v = `${u.kind}#${u.fl}`; byVariant.set(v, (byVariant.get(v) ?? 0) + 1); }
    const reps = us.filter((u) => (byKind.get(u.kind) ?? 0) > 1);
    let mass = 0, coreAtoms = 0, sAtoms = 0, kAtoms = 0, founder = 0;
    for (const u of reps) { mass += u.size; coreAtoms += u.core; sAtoms += u.s; kAtoms += u.k; if (u.kind === FOUNDER_UNIT) founder++; }
    let simpson = 0;
    for (const c of byVariant.values()) simpson += c * c;
    const atoms = [0, 0, 0, 0];
    for (const w of this.wells) for (let k = S; k <= I; k++) atoms[k] += w.atoms[k];
    const n = reps.length;
    return {
      replicators: n,
      births: this.births,
      kinds: [...byKind.values()].filter((c) => c > 1).length,
      unitSize: n ? coreAtoms / n : 0,
      sShare: coreAtoms ? sAtoms / coreAtoms : 0,
      kShare: coreAtoms ? kAtoms / coreAtoms : 0,
      founderShare: n ? founder / n : 0,
      variants: simpson ? (us.length * us.length) / simpson : 0,
      boundAtoms: mass,
      freeS: atoms[S],
      freeI: atoms[I],
    };
  }

  conserved(): number {
    const c = [0, 0, 0, 0];
    for (const w of this.wells) { for (let k = S; k <= I; k++) c[k] += w.atoms[k]; for (const m of w.mols) countAtoms(m, c); }
    return c[S] + c[K] * 100003 + c[I] * 10000019;
  }

  digest(): number {
    const words: number[] = [this.t, this.births];
    const enc = (n: Node) => {
      words.push(n.t * 256 + (n.t >= S && n.t <= I ? n.fl : n.t === FRAME ? n.h : 0));
      if (n.t === APP) { enc(n.l!); enc(n.r!); }
      else if (n.t === FRAME) { enc(n.l!); enc(n.r!); enc(n.z!); enc(n.c!); }
    };
    for (const w of this.wells) { words.push(w.atoms[S], w.atoms[K], w.atoms[I], w.mols.length); for (const m of w.mols) enc(m); }
    words.push(...this.rng.state());
    return fnv(words);
  }

  render(px: Uint8ClampedArray): void {
    const us = this.units();
    const perWell: Map<string, number>[] = this.wells.map(() => new Map());
    const mass = new Array(G * G).fill(0);
    const count = new Map<string, number>();
    for (const u of us) count.set(u.kind, (count.get(u.kind) ?? 0) + 1);
    for (const u of us) {
      if ((count.get(u.kind) ?? 0) < 2) continue;
      perWell[u.well].set(u.kind, (perWell[u.well].get(u.kind) ?? 0) + 1);
      mass[u.well] += u.size;
    }
    for (let i = 0; i < G * G; i++) {
      let top = '', best = 0;
      for (const [k, c] of perWell[i]) if (c > best || (c === best && k < top)) { best = c; top = k; }
      const [r, g, b] = top ? kindColour(top) : [0, 0, 0];
      const lum = Math.min(255, Math.round((mass[i] * 255) / 48));
      const x0 = (i % G) * CELL, y0 = ((i / G) | 0) * CELL;
      const free = this.wells[i].atoms;
      const dim = Math.min(40, (free[S] + free[K] + free[I]) >> 2);
      for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
        const o = ((y0 + y) * this.w + x0 + x) * 4;
        const edge = x === 0 || y === 0;
        const f = edge ? 0 : top ? 40 + (lum * 215) / 255 : 0;
        px[o] = edge ? 0 : top ? Math.round((r * f) / 255) : dim >> 1;
        px[o + 1] = edge ? 0 : top ? Math.round((g * f) / 255) : dim >> 1;
        px[o + 2] = edge ? 0 : top ? Math.round((b * f) / 255) : dim;
        px[o + 3] = 255;
      }
    }
  }
}

/** Kind to colour: the founder is fixed pale gold; every other kind gets a hue from its hash. */
export function kindColour(kind: string): [number, number, number] {
  if (kind === FOUNDER_UNIT) return [255, 214, 120];
  const hue = hashStr(kind) % 360;
  return hsv(hue, 0.85);
}

function hex(c: [number, number, number]): string { return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''); }

function hsv(h: number, s: number): [number, number, number] {
  const c = s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = 1 - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

const MOVIE = 3000;
const CONTEST = 150;

/** Head-to-head. Run the condition from the seed for the movie length; take the copied expressions alive at the end
 *  (kinds with two or more copies, sampled by abundance) and plant each as a self-application U U, the founder's own
 *  form, in alternate wells (a checkerboard); the founder X X goes in the other wells, matched in atoms per well.
 *  Variation off (the nomut rules). Every atom carries a hidden origin tag (1 = end-of-run side, 0 = founder side);
 *  no rule reads it, and a fill writes the template atom's tag onto the atom it places, so tags follow descent, not
 *  the free atoms a copy happens to eat. Share = tag-1 atoms among tag-0 and tag-1 atoms in replicator-size copies
 *  alive at the end of the contest. */
function assay(seed: number, condition: Condition): AssayResult {
  return headToHead(seed, condition, [CONTEST])[0];
}

/** The assay, reporting the share after each number of contest steps in `at` (ascending). */
export function headToHead(seed: number, condition: Condition, at: number[]): AssayResult[] {
  const run = new TermsWorld(seed, condition);
  for (let i = 0; i < MOVIE; i++) run.step();
  const stock = run.unitNodes();
  if (stock.length === 0) return at.map(() => ({ share: 0, note: 'no replicators left at the end of the run' }));
  const byKind = new Map<string, Node[]>();
  for (const u of stock) { const k = str(u); const list = byKind.get(k); if (list) list.push(u); else byKind.set(k, [u]); }
  const pick = new Rng(seed * 31 + 5);
  // One planting: a copy drawn from the stock (so kinds come in proportion to their abundance), applied to a
  // second, different copy of the same kind.
  const evolved = (): Node => {
    const u = stock[pick.int(stock.length)];
    const same = byKind.get(str(u))!;
    let v = same[pick.int(same.length)];
    while (v === u) v = same[pick.int(same.length)];
    return pair(u, v, 1);
  };
  const kinds = byKind.size;
  return contest(seed, evolved, () => founder(0), at, ATOMS).map((r) => ({
    share: r.share,
    note: `${stock.length} end-of-run copies of ${kinds} kinds, planted against the founder; ${r.note}`,
  }));
}

/** Two copies joined as u v, rebuilt with a fresh origin tag on every atom (markers kept). Assay setup only. */
function pair(u: Node, v: Node, tag: number): Node {
  const retag = (n: Node): Node => n.t === APP ? app(retag(n.l!), retag(n.r!)) : atom(n.t, n.fl, tag);
  const m = app(retag(u), retag(v));
  m.l!.made = 1; m.r!.made = 1;
  return m;
}

/** A contest world with no founders planted: side A (tag 1) in alternate wells of a checkerboard, side B (tag 0)
 *  in the others, each well filled to PER atoms of planted molecules; nomut rules. Returns the tag-1 share of
 *  tagged atoms in replicator-size copies after each number of steps in `at`. */
function contest(seed: number, a: () => Node, b: () => Node, at: number[], atoms: number[]): AssayResult[] {
  const world = new TermsWorld(seed + 1000, 'nomut', false, atoms);
  const PER = 28;
  let planted = 0;
  for (let i = 0; i < G * G; i++) {
    const sideA = ((i % G) + ((i / G) | 0)) % 2 === 0;
    for (let mass = 0; mass < PER; planted++) { const m = sideA ? a() : b(); world.plant(i, m); mass += size(m); }
  }
  const out: AssayResult[] = [];
  for (const end of at) {
    while (world.t < end) world.step();
    let one = 0, zero = 0;
    for (const u of world.units()) { one += u.tag; zero += u.tag0; }
    out.push({ share: one + zero ? one / (one + zero) : 0.5, note: `${planted} molecules planted; after ${end} contest steps ${one + zero} tagged atoms in copies` });
  }
  return out;
}

/** Two named kinds head to head (each planted as X X), for the md's supply experiment. */
export function duel(a: string, b: string, seed: number, at: number[], atoms: number[] = ATOMS): AssayResult[] {
  const mk = (x: string, tag: number) => () => { const m = parse(`${x}(${x})`, 0, tag); m.l!.made = 1; m.r!.made = 1; return m; };
  return contest(seed, mk(a, 1), mk(b, 0), at, atoms);
}

const def: SimDef = {
  key: 'terms',
  title: 'Terms',
  summary: 'Molecules are expressions over three combinators, S, K and I, that rewrite one small step at a time; an S step needs a second copy of its last argument, assembled atom by atom from free atoms in the well. The founder S(SII)(SII), applied to itself, rewrites into more copies of itself. Copying slips (a wrong atom, an extra atom, a skipped piece), the slipped copies are copied in turn, and which expressions spread depends on their size, their atoms and how they rewrite.',
  legend: [
    { colour: '#ffd678', label: 'pale gold: the founder S(SII)(SII) is the commonest copied kind in the well' },
    { colour: hex(kindColour('SI(SII)')), label: 'any other kind gets a hue from its canonical string; this one is SI(SII)' },
    { colour: hex(kindColour('S(SI)I')), label: 'and this one is S(SI)I' },
    { colour: '#606060', label: 'brightness: atoms bound in copied expressions in the well (brighter = more)' },
    { colour: '#08081a', label: 'near black, faint blue: no copies, only free atoms and small food' },
  ],
  traits: ['unitSize', 'sShare', 'kShare', 'founderShare'],
  movieSteps: MOVIE,
  stepsPerFrame: 2,
  create: (seed, condition) => new TermsWorld(seed, condition),
  assay,
};

export default def;
