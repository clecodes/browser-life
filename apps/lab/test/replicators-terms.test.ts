import { describe, expect, it } from 'vitest';
import { Rng } from '../src/replicators/rng.ts';
import { CLOSED, FILLED, FRAME, I, K, REDUCED, S, type Act, type Well, act, countAtoms, parse, str } from '../src/replicators/terms/chem.ts';
import def, { CAP, FOUNDER_UNIT, TermsWorld } from '../src/replicators/terms/model.ts';
import { trial } from '../src/replicators/terms/search.ts';

const none = { sub: 0, ins: 0, del: 0, mark: 0 };
const fresh = (): Act => ({ did: 0, born: null, template: null, gone: false });
const total = (w: Well) => { const c = [0, 0, 0, 0]; c[S] += w.atoms[S]; c[K] += w.atoms[K]; c[I] += w.atoms[I]; for (const m of w.mols) countAtoms(m, c); return c; };

describe('terms: rewriting rules', () => {
  it('I x -> x gives the I atom back to the well', () => {
    const w: Well = { atoms: [0, 0, 0, 0], mols: [parse('I(SK)')] };
    const o = fresh();
    act(w, 0, new Rng(1), none, CAP, o);
    expect(o.did).toBe(REDUCED);
    expect(str(w.mols[0])).toBe('SK');
    expect(w.atoms[I]).toBe(1);
  });

  it('K x y -> x lets y go as a free molecule and gives K back', () => {
    const w: Well = { atoms: [0, 0, 0, 0], mols: [parse('K(SS)(SK)')] };
    act(w, 0, new Rng(1), none, CAP, fresh());
    expect(w.mols.map(str).sort()).toEqual(['SK', 'SS']);
    expect(w.atoms[K]).toBe(1);
  });

  it('S x y z opens a frame; the copy of z takes one free atom per fill and stalls without one', () => {
    const w: Well = { atoms: [0, 0, 0, 0], mols: [parse('SKK(SI)')] };
    const rng = new Rng(1), o = fresh();
    act(w, 0, rng, none, CAP, o);
    expect(w.mols[0].t).toBe(FRAME);
    expect(w.atoms[S]).toBe(1); // the spent S
    // The well holds one S but no I: the first fill places S, the second cannot happen.
    act(w, 0, rng, none, CAP, o);
    expect(o.did).toBe(FILLED);
    expect(w.atoms[S]).toBe(0);
    for (let i = 0; i < 5; i++) { act(w, 0, rng, none, CAP, o); expect(o.did).toBe(0); }
    expect(w.mols[0].t).toBe(FRAME);
    w.atoms[I] = 1;
    act(w, 0, rng, none, CAP, o);
    expect(o.did).toBe(CLOSED);
    expect(str(o.born!)).toBe('SI');
    expect(str(w.mols[0])).toBe('K(SI)(K(SI))');
  });

  it('a copy of an n-atom argument takes n fill events', () => {
    const z = 'S(KI)(SKI)';
    const w: Well = { atoms: [0, 50, 50, 50], mols: [parse(`SII(${z})`)] };
    const rng = new Rng(2), o = fresh();
    act(w, 0, rng, none, CAP, o); // the S step itself
    let fills = 0;
    while (o.did !== CLOSED) { act(w, 0, rng, none, CAP, o); fills++; }
    expect(fills).toBe(6);
    expect(str(o.born!)).toBe(z);
  });

  it('with no slips every finished copy equals its template', () => {
    for (const condition of ['nomut', 'neutral'] as const) {
      const w: Well = { atoms: [0, 400, 400, 400], mols: [parse(`${FOUNDER_UNIT}(${FOUNDER_UNIT})`)] };
      const rng = new Rng(5), o = fresh();
      const err = condition === 'neutral' ? { ...none, mark: 4000 } : none;
      let closed = 0;
      for (let a = 0; a < 2000 && w.mols.length; a++) {
        act(w, rng.int(w.mols.length), rng, err, CAP, o);
        if (o.did === CLOSED) { closed++; expect(str(o.born!)).toBe(str(o.template!)); }
      }
      expect(closed).toBeGreaterThan(20);
    }
  });
});

describe('terms: world', () => {
  it('conserves every kind of atom on every step in evolve (slips included)', () => {
    const world = new TermsWorld(9, 'evolve');
    const count = () => { const c = [0, 0, 0, 0]; for (const w of world.wells) { const t = total(w); for (let k = S; k <= I; k++) c[k] += t[k]; } return c; };
    const start = count();
    for (let i = 0; i < 400; i++) { world.step(); expect(count()).toEqual(start); }
  });

  it('the founder passes the search under the model constants', () => {
    expect(trial(parse(FOUNDER_UNIT), 60).alive).toBeGreaterThanOrEqual(8);
  });

  it('rendering and the census do not change the run', () => {
    const a = def.create(2, 'evolve'), b = def.create(2, 'evolve');
    const px = new Uint8ClampedArray(a.w * a.h * 4);
    for (let i = 0; i < 200; i++) { a.step(); b.step(); if (i % 20 === 0) { a.render(px); a.census(); } }
    expect(a.digest()).toBe(b.digest());
  });

  it('founders are the same in every condition', () => {
    const d = (c: 'evolve' | 'nomut' | 'neutral') => new TermsWorld(4, c).wells.map((w) => w.mols.map(str).join(',')).join('|');
    expect(d('evolve')).toBe(d('nomut'));
    expect(d('evolve')).toBe(d('neutral'));
  });
});
