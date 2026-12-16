/**
 * The rewriting chemistry under the terms world. Molecules are binary trees over combinator atoms (S, K, I).
 * Free atoms in a well are counts per kind; every atom inside a tree is a leaf record that carries two labels no
 * rule reads (a neutral marker `fl` and a lineage tag `tag`).
 *
 * Rules, each one small event:
 *   I x     -> x                  the I atom goes back to the well
 *   K x y   -> x                  the K atom goes back, y is let go as a free molecule
 *   S x y z -> x z (y z')         the S atom goes back; z' is a second z that has to be ASSEMBLED: the redex turns
 *                                  into a frame that holds x, y, the template z and a half-made copy, and each later
 *                                  fill event takes ONE free atom of the kind the template asks for and puts it in
 *                                  place. With no such atom in the well the fill fails. When the copy has no holes
 *                                  left, the frame opens into x z (y z').
 * Nothing is ever duplicated in one call: a copy of a subtree with n atoms costs n fill events and n free atoms.
 */
import type { Rng } from '../rng.ts';

export const APP = 0, S = 1, K = 2, I = 3, FRAME = 4, HOLE = 5;
export const KINDS = 3;
export const NAME = ['@', 'S', 'K', 'I'];

/** One node. App: l, r. Atom: fl, tag. Frame: l = x, r = y, z = template, c = copy so far, h = open holes.
 *  Hole: z = the template node it stands for. `made` marks the root of a finished copy (observer only). */
export interface Node {
  t: number;
  l: Node | null;
  r: Node | null;
  z: Node | null;
  c: Node | null;
  h: number;
  fl: number;
  tag: number;
  made: number;
  /** 1 once this subtree is known to hold no site; a subtree never changes in place, so it stays inert. */
  q: number;
}

export const atom = (t: number, fl: number, tag: number): Node => ({ t, l: null, r: null, z: null, c: null, h: 0, fl, tag, made: 0, q: 0 });
export const app = (l: Node, r: Node): Node => ({ t: APP, l, r, z: null, c: null, h: 0, fl: 0, tag: 0, made: 0, q: 0 });
const hole = (src: Node): Node => ({ t: HOLE, l: null, r: null, z: src, c: null, h: 0, fl: 0, tag: 0, made: 0, q: 0 });

/** Variation settings for one world. `sub`, `ins`, `del` are per-fill chances out of 65536: a wrong kind, an extra
 *  atom, a skipped subtree. `mark` is the chance a placed atom gets a fresh marker instead of the template's. */
export interface Errors { sub: number; ins: number; del: number; mark: number }

/** A well: free atoms by kind, and free molecules (each with two or more atoms, or a frame). */
export interface Well { atoms: number[]; mols: Node[] }

/** Number of atoms in a tree, counting atoms placed so far in frames. */
export function size(n: Node): number {
  if (n.q) return n.h;
  switch (n.t) {
    case APP: return size(n.l!) + size(n.r!);
    case FRAME: return size(n.l!) + size(n.r!) + size(n.z!) + size(n.c!);
    case HOLE: return 0;
    default: return 1;
  }
}

/** Add every atom of a tree to `counts` (indexed by kind). */
export function countAtoms(n: Node, counts: number[]): void {
  switch (n.t) {
    case APP: countAtoms(n.l!, counts); countAtoms(n.r!, counts); return;
    case FRAME: countAtoms(n.l!, counts); countAtoms(n.r!, counts); countAtoms(n.z!, counts); countAtoms(n.c!, counts); return;
    case HOLE: return;
    default: counts[n.t]++;
  }
}

/** Canonical string of a finished tree (structure only; labels ignored). Frames print as their state. */
export function str(n: Node): string {
  switch (n.t) {
    case APP: return n.r!.t === APP || n.r!.t === FRAME ? `${str(n.l!)}(${str(n.r!)})` : `${str(n.l!)}${str(n.r!)}`;
    case FRAME: return `[${str(n.l!)}|${str(n.r!)}|${str(n.z!)}]`;
    case HOLE: return '_';
    default: return NAME[n.t];
  }
}

/** Parse a string like "S(SII)(SII)". */
export function parse(s: string, fl = 0, tag = 0): Node {
  let i = 0;
  function term(): Node {
    let acc: Node | null = null;
    while (i < s.length && s[i] !== ')') {
      let x: Node;
      if (s[i] === '(') { i++; x = term(); i++; } else { x = atom(NAME.indexOf(s[i]), fl, tag); i++; }
      acc = acc ? app(acc, x) : x;
    }
    return acc!;
  }
  return term();
}

/** Release a free tree into a well: a bare atom joins the counts, anything else becomes a free molecule. */
export function release(w: Well, n: Node): void {
  if (n.t >= S && n.t <= I) w.atoms[n.t]++;
  else w.mols.push(n);
}


// Sites: a redex root or an unfinished frame, with the slot that holds it so it can be replaced.
interface Site { n: Node; p: Node | null; side: number }

/** Collect sites (deterministic order). Nothing inside a frame's template or copy is a site, and an S step waits
 *  while its last argument still holds an unfinished frame (there is nothing settled to copy yet). Returns whether
 *  the subtree holds a frame. */
function sites(n: Node, p: Node | null, side: number, out: Site[]): boolean {
  if (n.t === FRAME) {
    out.push({ n, p, side });
    sites(n.l!, n, 0, out); sites(n.r!, n, 1, out);
    tally += size(n.z!) + size(n.c!);
    return true;
  }
  if (n.t !== APP) { tally++; return false; }
  const at = out.length;
  const fl = sites(n.l!, n, 0, out);
  const fr = sites(n.r!, n, 1, out);
  if (isRedex(n) && !(fr && isS(n))) out.splice(at, 0, { n, p, side });
  return fl || fr;
}
let tally = 0;

function isS(n: Node): boolean { return n.l!.t === APP && n.l!.l!.t === APP && n.l!.l!.l!.t === S; }

function isRedex(n: Node): boolean {
  const a = n.l!;
  if (a.t === I) return true;
  if (a.t !== APP) return false;
  if (a.l!.t === K) return true;
  return a.l!.t === APP && a.l!.l!.t === S;
}

function put(p: Node | null, side: number, n: Node): void {
  if (side === 0) p!.l = n; else p!.r = n;
}

/** Outcome of one action, for the observer. `born` is the finished copy when a frame closed, else null. */
export interface Act { did: number; born: Node | null; template: Node | null; gone: boolean }
export const NONE = 0, REDUCED = 1, FILLED = 2, CLOSED = 3;

/**
 * One action on molecule `m` (index `mi` in the well): pick one of its sites at random and advance it. Returns the
 * new root (it may change) via w.mols[mi], or removes it when it falls apart into an atom.
 */
const scratch: Site[] = [];

export function act(w: Well, mi: number, rng: Rng, err: Errors, cap: number, out: Act): void {
  out.did = NONE; out.born = null; out.template = null; out.gone = false;
  const root = w.mols[mi];
  if (root.q) return;
  const list = scratch;
  list.length = 0;
  tally = 0;
  sites(root, null, 0, list);
  const rootSize = tally;
  if (list.length === 0) { root.q = 1; root.h = rootSize; return; }
  const s = list[rng.int(list.length)];
  let repl: Node;
  const n = s.n;
  if (n.t === FRAME) {
    if (rootSize >= cap || !fill(w, n, rng, err)) return;
    if (n.h > 0) { out.did = FILLED; return; }
    n.c!.made = 1;
    out.did = CLOSED; out.born = n.c; out.template = n.z;
    repl = app(app(n.l!, n.z!), app(n.r!, n.c!));
  } else if (n.l!.t === I) {
    w.atoms[I]++;
    repl = n.r!;
    // Observer label only: a finished copy that was I x stays marked as a copy once it has rewritten to x.
    if (n.made) repl.made = 1;
    out.did = REDUCED;
  } else if (n.l!.l!.t === K) {
    w.atoms[K]++;
    release(w, n.r!);
    repl = n.l!.r!;
    out.did = REDUCED;
  } else {
    // S x y z: the S atom is spent now, the frame waits for its copy of z.
    w.atoms[S]++;
    const f: Node = { t: FRAME, l: n.l!.l!.r!, r: n.l!.r!, z: n.r!, c: hole(n.r!), h: 1, fl: 0, tag: 0, made: 0, q: 0 };
    repl = f;
    out.did = REDUCED;
  }
  if (s.p === null) {
    if (repl.t >= S && repl.t <= I) { w.atoms[repl.t]++; w.mols[mi] = w.mols[w.mols.length - 1]; w.mols.pop(); out.gone = true; }
    else w.mols[mi] = repl;
  } else put(s.p, s.side, repl);
}

/** One fill event on a frame: expand the first open hole down to a leaf and place one atom there. */
function fill(w: Well, f: Node, rng: Rng, err: Errors): boolean {
  // Find the first hole in pre-order.
  let p: Node | null = null, side = 0, n = f.c!;
  for (;;) {
    if (n.t === HOLE) break;
    if (holesIn(n.l!)) { p = n; side = 0; n = n.l!; } else { p = n; side = 1; n = n.r!; }
  }
  let src = n.z!;
  // Expand application holes on the way down. A skipped right half is a deletion.
  while (src.t === APP) {
    if (err.del && rng.int(65536) < err.del) { src = src.l!; continue; }
    const a = hole(src.l!), b = hole(src.r!);
    const ap = app(a, b);
    if (p === null) f.c = ap; else put(p, side, ap);
    f.h += 1;
    p = ap; side = 0; n = a; src = src.l!;
  }
  let kind = src.t;
  if (err.sub && rng.int(65536) < err.sub) kind = 1 + ((kind - 1 + 1 + rng.int(KINDS - 1)) % KINDS);
  if (w.atoms[kind] === 0) {
    // Nothing to place. Any expansion made on the way down stays (it costs no matter).
    if (n.z !== src) { const h2 = hole(src); if (p === null) f.c = h2; else put(p, side, h2); }
    return false;
  }
  w.atoms[kind]--;
  const fl = err.mark && rng.int(65536) < err.mark ? rng.int(256) : src.fl;
  let leaf: Node = atom(kind, fl, src.tag);
  if (err.ins && rng.int(65536) < err.ins) {
    const k2 = 1 + rng.int(KINDS);
    if (w.atoms[k2] > 0) { w.atoms[k2]--; leaf = app(leaf, atom(k2, rng.int(256), src.tag)); }
  }
  if (p === null) f.c = leaf; else put(p, side, leaf);
  f.h -= 1;
  return true;
}

function holesIn(n: Node): boolean {
  if (n.t === HOLE) return true;
  if (n.t !== APP) return false;
  return holesIn(n.l!) || holesIn(n.r!);
}
