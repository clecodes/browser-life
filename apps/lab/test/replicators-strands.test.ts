import { describe, expect, it } from 'vitest';
import { StrandWorld, createStrands, founderSeq } from '../src/replicators/strands/model.ts';

const str = (q: Uint8Array) => Array.from(q, (x) => 'AUGC'[x]).join('');
/** Every contiguous piece of the founder or of its complement (what wear can make from exact copies). */
function pieces(f: Uint8Array): Set<string> {
  const out = new Set<string>();
  for (const q of [f, f.map((x) => x ^ 1)]) for (let a = 0; a < q.length; a++) for (let b = a + 2; b <= q.length; b++) out.add(str(q.slice(a, b)));
  return out;
}

describe('strands: own rules', () => {
  it('nomut: every chain is the founder, its complement, or a worn piece of one (copying is exact)', () => {
    const w = createStrands(5, 'nomut'), ok = pieces(founderSeq(5));
    for (let i = 0; i < 1500; i++) w.step();
    expect(w.births).toBeGreaterThan(200);
    for (const c of w.chains) expect(ok.has(str(c.seq))).toBe(true);
  });

  it('neutral: sequences stay as in nomut, but hidden marks arise and are inherited', () => {
    const w = createStrands(5, 'neutral'), ok = pieces(founderSeq(5));
    for (let i = 0; i < 1500; i++) w.step();
    let marked = 0;
    for (const c of w.chains) { expect(ok.has(str(c.seq))).toBe(true); for (const x of c.hid) if (x & 2) marked++; }
    expect(marked).toBeGreaterThan(50);
  });

  it('evolve: wrong letters make chains that are not pieces of the founder', () => {
    const w = createStrands(5, 'evolve'), ok = pieces(founderSeq(5));
    for (let i = 0; i < 1500; i++) w.step();
    let other = 0;
    for (const c of w.chains) if (!ok.has(str(c.seq))) other++;
    expect(other).toBeGreaterThan(20);
  });

  it('neutral is nomut plus hidden marks: same chains, sites and loose pool', () => {
    const a = createStrands(4, 'nomut'), b = createStrands(4, 'neutral');
    for (let i = 0; i < 1500; i++) { a.step(); b.step(); }
    expect(b.chains.map((c) => str(c.seq) + ':' + c.site)).toEqual(a.chains.map((c) => str(c.seq) + ':' + c.site));
    expect(Array.from(b.loose)).toEqual(Array.from(a.loose));
    expect(b.births).toBe(a.births);
  });

  it('a bonded piece that covers part of its template: a chain in evolve, loose letters in nomut, loose plus a mark in neutral', () => {
    const seq = Uint8Array.from([2, 2, 2, 0, 0, 0]); // G G G A A A
    for (const errors of ['on', 'off', 'mark'] as const) {
      const w = new StrandWorld(1, errors, [{ seq, tag: 0 }], 1);
      const c = w.chains[0];
      c.dock.set([3, 3, 3], 0); c.join[0] = 1; c.join[1] = 1; // C C C docked and bonded on the first three letters
      w.t = 24; // first warm step: the run holds 15 and melts for certain
      const before = w.conserved();
      w.step();
      const pieces = w.chains.filter((x) => str(x.seq) === 'CCC').length;
      expect(w.conserved()).toBe(before);
      expect(pieces).toBe(errors === 'on' ? 1 : 0);
      const template = w.chains.find((x) => str(x.seq) === 'GGGAAA');
      expect(template).toBeDefined();
      expect((template!.hid[0] & 2) !== 0).toBe(errors === 'mark');
    }
  });

  it('chains have many lengths: wear breaks one bond at a time', () => {
    const w = createStrands(2, 'nomut');
    for (let i = 0; i < 1500; i++) w.step();
    const lengths = new Set(w.chains.map((c) => c.seq.length));
    expect(lengths.size).toBeGreaterThan(4);
  });

  it('the hidden tags and marks are read by no rule', () => {
    const f = founderSeq(2);
    const w0 = new StrandWorld(3, 'on', Array.from({ length: 200 }, () => ({ seq: f, tag: 0 })), 8);
    const w1 = new StrandWorld(3, 'on', Array.from({ length: 200 }, (_, i) => ({ seq: f, tag: i & 1 })), 8);
    for (const c of w1.chains) c.hid[0] |= 2;
    for (let i = 0; i < 1500; i++) { w0.step(); w1.step(); }
    expect(w0.chains.map((c) => str(c.seq) + c.site)).toEqual(w1.chains.map((c) => str(c.seq) + c.site));
    expect(Array.from(w0.loose)).toEqual(Array.from(w1.loose));
  });

  it('half-made copies exist: docked letters still waiting for their bonds, over one cold phase', () => {
    const w = createStrands(1, 'evolve');
    for (let i = 0; i < 1800; i++) w.step();
    let unbonded = 0;
    for (let i = 0; i < 24; i++) {
      w.step();
      for (const c of w.chains) {
        let d = 0, b = 0;
        for (const x of c.dock) if (x !== 255) d++;
        for (const x of c.join) b += x;
        if (d > 0 && b < c.seq.length - 1) unbonded++;
      }
    }
    expect(unbonded).toBeGreaterThan(10);
  });
});
