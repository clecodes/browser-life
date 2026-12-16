/** Seeded integer PRNG (sfc32). All arithmetic is 32-bit integer, so every engine gives the same stream. */
export class Rng {
  private a: number; private b: number; private c: number; private d: number;
  constructor(seed: number) {
    this.a = 0x9e3779b9 ^ seed; this.b = 0x243f6a88 ^ Math.imul(seed, 0x85ebca6b); this.c = 0xb7e15162 ^ (seed >>> 16); this.d = 1;
    for (let i = 0; i < 16; i++) this.u32();
  }
  /** Uniform 32-bit unsigned integer. */
  u32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }
  /** Uniform integer in [0, n). n must be in 1..2^31. */
  int(n: number): number { return Math.floor((this.u32() / 4294967296) * n); }
  /** True with probability num/den (integers). */
  chance(num: number, den: number): boolean { return this.int(den) < num; }
  /** State words, for digests and for cloning a stream. */
  state(): [number, number, number, number] { return [this.a, this.b, this.c, this.d]; }
}

/** FNV-1a over 32-bit words. */
export function fnv(words: ArrayLike<number>, h = 0x811c9dc5): number {
  for (let i = 0; i < words.length; i++) { h ^= words[i] & 0xffff; h = Math.imul(h, 0x01000193); h ^= (words[i] >>> 16) & 0xffff; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
