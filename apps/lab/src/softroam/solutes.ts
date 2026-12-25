/** A decomposition of store, never additional matter. A unit gets its
 * tag on intake. Solubility limits new intake from each source, while
 * digestion always transfers the original tags. Upkeep spends the most
 * abundant stock first. No source has priority in a tie over time.
 * Nothing here reads occupancy, genes, age, ancestry or cell identity. */
export class Solutes {
  readonly pools: Uint32Array;

  constructor(cap: number) {
    this.pools = new Uint32Array(3 * cap);
  }

  init(c: number, amount: number): void {
    const q = Math.floor(amount / 3);
    this.pools.set([q, q, amount - 2 * q], 3 * c);
  }

  room(c: number, j: number, volume: number): number {
    return Math.max(0, Math.floor(volume * 46 / 100) - this.pools[c * 3 + j]);
  }

  split(c: number, to: number, amount: number, start: number): void {
    const a = this.pools;
    for (let j = 0; j < 3; j++) {
      const q = a[c * 3 + j] >>> 1;
      a[to * 3 + j] = q;
      a[c * 3 + j] -= q;
      amount -= q;
    }
    // At most one extra unit among the odd stocks.
    if (amount) for (let k = 0; k < 3; k++) {
      const j = (k + start) % 3;
      if (a[c * 3 + j] === a[to * 3 + j]) continue;
      a[c * 3 + j]--;
      a[to * 3 + j]++;
      return;
    }
  }

  spend(c: number, n: number, start: number, into = -1): void {
    const a = this.pools, base = c * 3;
    for (let k = 0; k < n; k++) {
      let j = (start + k) % 3;
      const u = (j + 1) % 3, v = (j + 2) % 3;
      if (a[base + u] > a[base + j]) j = u;
      if (a[base + v] > a[base + j]) j = v;
      if (!a[base + j]) throw new Error('Empty solute stock');
      a[base + j]--;
      if (into >= 0) a[3 * into + j]++;
    }
  }

  /** Relax each stock toward equal concentration, bounded by the
   * outgoing pore budget in each direction. Volumes <= 1024, total matter
   * < 2^20. The products and differences are exact. Return net flow to b. */
  exchange(a: number, b: number, va: number, vb: number, ab: number, ba: number, start: number, channels = false): number {
    let net = 0;
    for (let k = 0; k < 3; k++) {
      const j = (k + start) % 3, x = 3 * a + j, y = 3 * b + j;
      const delta = Math.trunc((this.pools[x] * vb - this.pools[y] * va) / (va + vb));
      const moved = Math.max(-ba, Math.min(ab, delta));
      // Independent pores can carry all three substances concurrently.
      if (!channels) {
        if (moved > 0) ab -= moved;
        else ba += moved;
      }
      this.pools[x] -= moved;
      this.pools[y] += moved;
      net += moved;
    }
    return net;
  }
}
