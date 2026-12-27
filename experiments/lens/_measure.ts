/**
 * Shared by the tools: the one measure of an outline, and summaries of the living outlines.
 * Nothing here is used by the world itself.
 */
import { type Catch, catchOf, cloneGenome, type Genome, type LensConfig, type LensWorld, MAX_LEN, MAX_PIECES, MIN_LEN, MIN_PIECES, SPOT_REACH } from '../../apps/lab/src/lens/kernel.ts';

const keyOf = (g: Genome) => `${g.rim.join(',')}|${g.sx},${g.sy}`;

/**
 * The bench in the kernel (`catchOf`), remembered per outline: alone, at a standard size, across the sun's swing.
 * `bent / casts` is how many packets land on its own spot per cast with the light bending, and `straight / casts`
 * the same with straight rays, which is the same for every outline that holds its spot (ten, for a spot five cells
 * wide and two packets a cell). `share` is the bent catch as a part of the light that entered the drop; it also
 * rises when a drop merely gets narrower, so the catch is the main number and the straight catch is always beside it.
 * It is measured the same way in the control, whose drops are fed by straight rays.
 */
export function bench(cfg: LensConfig): (g: Genome) => Catch {
  const own = { ...cfg }, seen = new Map<string, Catch>();
  return (g) => {
    const k = keyOf(g);
    let v = seen.get(k);
    if (!v) { v = catchOf(g, own); seen.set(k, v); }
    return v;
  };
}

/** The middle of a list (of two middle ones, the upper). */
export const middle = (a: number[]): number => { const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
/** The value nine tenths of the way up a list (the largest, when there are fewer than ten). */
export const upper = (a: number[]): number => { const s = [...a].sort((p, q) => p - q); return s[Math.min(s.length - 1, Math.floor(s.length * 0.9))]; };

/** What the living outlines are like. Null when nothing is alive. */
export function outlines(w: LensWorld, measure: (g: Genome) => Catch) {
  if (!w.drops.length) return null;
  const got = w.drops.map(measure);
  const kinds = new Map<string, number>();
  for (const d of w.drops) kinds.set(keyOf(d), (kinds.get(keyOf(d)) ?? 0) + 1);
  const per = (c: Catch) => c.bent / c.casts;
  return {
    // What a spot catches per cast, alone, with the light bending: what selection can act on.
    catch: middle(got.map(per)), catchTop: upper(got.map(per)), catchLow: Math.min(...got.map(per)),
    // What bending adds: each outline's own catch less its own catch with straight rays, then the middle of those.
    added: middle(got.map((c) => (c.bent - c.straight) / c.casts)), addedTop: upper(got.map((c) => (c.bent - c.straight) / c.casts)),
    // The catch with straight rays, and how much enters the drop at all.
    straightCatch: middle(got.map((c) => c.straight / c.casts)), entered: middle(got.map((c) => c.entered / c.casts)),
    share: middle(got.map((c) => c.share)), straightShare: middle(got.map((c) => c.straightShare)),
    pieces: middle(w.drops.map((d) => d.rim.length)), kinds: kinds.size, commonest: Math.max(...kinds.values()), generation: middle(w.drops.map((d) => d.gen)),
  };
}

/** A small seeded generator of 32 random bits, used in a fixed order. */
export function rng(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };
}

/** Every outline one copy error away (the errors the kernel's `copyGenome` makes, one at a time). */
export function neighbours(g: Genome): { what: string; g: Genome }[] {
  const out: { what: string; g: Genome }[] = [];
  g.rim.forEach((len, i) => {
    for (const by of [1, -1]) if (len + by >= MIN_LEN && len + by <= MAX_LEN) { const m = cloneGenome(g); m.rim[i] = len + by; out.push({ what: `piece ${i} ${by > 0 ? 'longer' : 'shorter'}`, g: m }); }
    if (g.rim.length < MAX_PIECES) { const m = cloneGenome(g); m.rim.splice(i, 0, len); out.push({ what: `piece ${i} repeated`, g: m }); }
    if (g.rim.length > MIN_PIECES) { const m = cloneGenome(g); m.rim.splice(i, 1); out.push({ what: `piece ${i} lost`, g: m }); }
  });
  for (const [dx, dy, what] of [[1, 0, 'spot right'], [-1, 0, 'spot left'], [0, 1, 'spot down'], [0, -1, 'spot up']] as const) {
    if (Math.abs(g.sx + dx) <= SPOT_REACH && Math.abs(g.sy + dy) <= SPOT_REACH) out.push({ what, g: { ...cloneGenome(g), sx: g.sx + dx, sy: g.sy + dy } });
  }
  return out;
}
