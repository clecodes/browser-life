/** Look for uninterrupted regrowth on both sides. Run with node experiments/softroam/split-again.ts.
 * Add --bite for faster feeding or --original for the original division threshold.
 * No free daughter, slot reuse, death
 * or intervening fragmentation can stand in for a grown piece.
 */
import { splitWorld } from '../../apps/lab/src/softroam/split.ts';

interface Side {
  size: number;
  ids: Set<number>;
  born: number[];
  next?: { step: number; daughter: number; sizes: number[]; limit: number; mode: number };
}

const growth = process.argv.includes('--original') ? 'original' : process.argv.includes('--bite') ? 'bite' : 'fast';
for (const equal of [false, true]) for (const seed of [1, 2]) {
  const w = splitWorld(seed, equal, growth);
  const active = new Map<number, Side>();
  const events: { step: number; daughter: number; limit: number; mode: number; sides: Side[] }[] = [];
  function close(side: Side) {
    for (const id of side.ids) active.delete(id);
  }
  let cells = w.bodySizes().reduce((a, b) => a + b, 0), peak = cells;
  while (w.step < 10_000) {
    w.stepOnce();
    if (w.step % 100 === 0) w.checkInvariants();
    for (const death of w.events.deaths) {
      const side = active.get(death.cid);
      if (side) close(side);
    }
    // Count only a single cut in a tracked piece. Concurrent cuts can make three or more pieces.
    const cuts = new Map<Side, typeof w.events.breaks>();
    for (const cut of w.events.breaks) {
      const side = active.get(w.cid[cut.daughter]);
      if (!side) continue;
      if (!cuts.has(side)) cuts.set(side, []);
      cuts.get(side)!.push(cut);
    }
    for (const [side, list] of cuts) {
      const { left, right, limit, daughter } = list[0];
      if (list.length === 1 && left >= 2 && right >= 2 && side.born.length) {
        if (left + right !== side.ids.size) throw new Error('lost a cell');
        side.next = { step: w.step, daughter: w.cid[daughter], sizes: [left, right], limit, mode: w.made[daughter] };
      }
      close(side);
    }
    for (const cut of w.events.breaks) {
      const { left, right, limit, mother, daughter } = cut;
      if (left < 2 || right < 2) continue;
      const labels = [w.body[mother], w.body[daughter]];
      if (w.events.breaks.some(b => b !== cut && (labels.includes(w.body[b.mother]) || labels.includes(w.body[b.daughter])))) continue;
      const sides: Side[] = [left, right].map(size => ({ size, ids: new Set(), born: [] }));
      for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.bornStep[c] !== w.step) {
        const side = sides[labels.indexOf(w.body[c])];
        if (!side) continue;
        side.ids.add(w.cid[c]);
        active.set(w.cid[c], side);
      }
      if (sides.some(side => side.ids.size !== side.size)) throw new Error('initial side size mismatch');
      events.push({ step: w.step, daughter: w.cid[daughter], limit, mode: w.made[daughter], sides });
    }
    for (const c of w.events.births) {
      const m = w.mother[c];
      if (m < 0) continue;
      const side = active.get(w.cid[m]);
      if (!side) continue;
      side.ids.add(w.cid[c]);
      side.born.push(w.step);
      active.set(w.cid[c], side);
    }
    cells += w.events.births.length - w.events.deaths.length;
    peak = Math.max(peak, cells);
  }
  const both = events.filter(e => e.sides.every(s => s.next));
  const one = events.filter(e => e.sides.some(s => s.next));
  const weak = one.filter(e => e.limit < 64 || e.sides.some(s => s.next && s.next.limit < 64));
  // A daughter loses its one mother link only once. Same-step cuts elsewhere
  // have distinct serial numbers, even if a dead cell's slot is reused.
  const byDaughter = new Map(events.map(event => [event.daughter, event]));
  const third = one.flatMap(first => {
    const second = first.sides.map(s => s.next && byDaughter.get(s.next.daughter));
    if (!second.some(e => e?.sides.some(s => s.next))) return [];
    return [{ first: first.step, daughter: first.daughter, second }];
  });
  console.log(JSON.stringify({ seed, equal, growth, peak, pairs: events.length, one: one.length, both, third, weak,
    example: one[0], digest: w.digest() }, (k, v) => k === 'ids' ? undefined : v));
}
