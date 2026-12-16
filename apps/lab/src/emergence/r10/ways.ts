// How round 10 reads a body. Shared by the page, the panel and the tests,
// so that all three count the same thing.
import { fits, gape, width, type Body, type Genome } from "./model.ts";

// The oil a body has itself kept, leaving out its own young.
export const keptOf = (b: Body) => b.life[0] + b.life[1] + b.life[2] + b.life[3] - b.own;
// Its way of living, read from that, as round 9's panel read it: 1 a
// hunter (a fifth or more from bodies not its own young), 3 a sipper (more
// than four fifths from particles and scraps), 4 mixed, 0 not yet grown or
// under 8 units kept. No body catches light in this world, so there is no 2.
export const way = (b: Body) => {
  const all = keptOf(b);
  if (!b.kids || all < 8) return 0;
  if (5 * (b.life[3] - b.own) >= all) return 1;
  if (5 * (b.life[0] + b.life[1]) > 4 * all) return 3;
  return 4;
};
// Can two bodies with these inherited numbers, at any two sizes between
// starving (a quarter of the adult size) and one unit short of dividing, be
// eater and eaten? A body at its dividing size divides before it feeds, so
// that size is left out, as the model's own `feeding` leaves it out. Read
// from the model's tables of width and gape.
const memo = new Map<number, boolean>();
export const eatsKin = (g: Pick<Genome, "adult" | "mouth">) => {
  const key = g.adult * 16 + g.mouth;
  let v = memo.get(key);
  if (v === undefined) {
    v = false;
    for (let h = g.adult >> 2; h < g.adult && !v; h++) for (let p = g.adult >> 2; p < h; p++) if (fits(gape(h, g.mouth), width(p))) v = true;
    memo.set(key, v);
  }
  return v;
};
