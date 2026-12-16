/**
 * Founder search for the terms world. Run: node apps/lab/src/replicators/terms/search.ts
 *
 * Enumerates every normal-form expression X over S, K, I with up to 6 atoms, and those over S and I with 7, and
 * drops one X X into a single well with plenty of free atoms, under the world's own rules for one well (see trial;
 * no copying slips, no condense, no drift). X counts as a replicator when at least 8 finished copies equal to X,
 * made by fill events, are alive after 60 steps (net growth, not a cycle that makes one and spends one). Prints every hit with its copy count and the free atoms it
 * used per copy, smallest first. Deterministic (fixed seed).
 */
import { Rng } from '../rng.ts';
import { APP, FRAME, I, K, S, type Act, type Node, type Well, act, app, atom, countAtoms, release, size, str } from './chem.ts';
import { ACTIONS, CAP, CLEAVE } from './model.ts';

function trees(n: number, kinds: number[]): Node[] {
  if (n === 1) return kinds.map((k) => atom(k, 0, 0));
  const out: Node[] = [];
  for (let a = 1; a < n; a++) for (const l of trees(a, kinds)) for (const r of trees(n - a, kinds)) out.push(app(l, r));
  return out;
}

function normal(n: Node): boolean {
  if (n.t !== APP) return true;
  const a = n.l!;
  if (a.t === I) return false;
  if (a.t === APP && (a.l!.t === K || (a.l!.t === APP && a.l!.l!.t === S))) return false;
  return normal(n.l!) && normal(n.r!);
}

/** A fresh tree of the same shape (the search builds its own test molecules). */
function build(n: Node): Node { return n.t === APP ? app(build(n.l!), build(n.r!)) : atom(n.t, 0, 0); }

export interface Hit { x: string; size: number; copies: number; alive: number; atomsPerCopy: number }

/** Drop one X X into a single well with plenty of food and run it under the world's own step rules for one well
 *  (ACTIONS tries per molecule per step, top cleave with the world's chance, the world's size cap; no condense, no
 *  drift, no slips). Count copies of X made, and copies of X alive at the end. */
export function trial(x: Node, steps: number, seed = 1): Hit {
  const rng = new Rng(seed);
  const food = 4000;
  const w: Well = { atoms: [0, food, food, food], mols: [app(build(x), build(x))] };
  const err = { sub: 0, ins: 0, del: 0, mark: 0 };
  const out: Act = { did: 0, born: null, template: null, gone: false };
  const want = str(x);
  let copies = 0;
  for (let t = 0; t < steps; t++) {
    for (let j = w.mols.length - 1; j >= 0; j--) {
      for (let a = 0; a < ACTIONS && j < w.mols.length; a++) {
        if (w.mols[j].q) break;
        act(w, j, rng, err, CAP, out);
        if (out.born && str(out.born) === want) copies++;
        if (out.gone) break;
      }
    }
    for (let j = w.mols.length - 1; j >= 0; j--) {
      const m = w.mols[j], n = size(m);
      if (rng.int(CLEAVE) >= n * n + 64) continue;
      w.mols[j] = w.mols[w.mols.length - 1]; w.mols.pop();
      if (m.t === APP) { release(w, m.l!); release(w, m.r!); }
      else { release(w, m.l!); release(w, m.r!); release(w, m.z!); countAtoms(m.c!, w.atoms); }
    }
  }
  let alive = 0;
  const visit = (n: Node) => { if (n.t === APP) { if (n.made && str(n) === want) alive++; visit(n.l!); visit(n.r!); } else if (n.t === FRAME) { visit(n.l!); visit(n.r!); visit(n.z!); } };
  for (const m of w.mols) visit(m);
  const c = [0, 0, 0, 0];
  countAtoms(x, c);
  const used = 3 * food - (w.atoms[S] + w.atoms[K] + w.atoms[I]);
  return { x: want, size: c[S] + c[K] + c[I], copies, alive, atomsPerCopy: copies ? used / copies : 0 };
}

function main() {
  const hits: Hit[] = [];
  for (let n = 1; n <= 7; n++) {
    const kinds = n <= 6 ? [S, K, I] : [S, I];
    for (const x of trees(n, kinds)) {
      if (!normal(x)) continue;
      if (trial(x, 10).copies === 0) continue;
      const h = trial(x, 60);
      if (h.alive >= 8) hits.push(h);
    }
  }
  for (const h of hits) console.log(`${h.x.padEnd(14)} atoms ${h.size}  copies made ${String(h.copies).padStart(4)}, alive at the end ${String(h.alive).padStart(4)},  free atoms used per copy ${h.atomsPerCopy.toFixed(1)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
