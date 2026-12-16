import { X, Z, key, type Point, type Water } from "../tidepool/water.ts";
export const patch = (p: Point) => (p.x >> 9) + X * (p.z >> 9);
export function bed(seed: number, total: number) {
  const n = X * Z,
    stock = new Int32Array(n),
    change = new Int32Array(n),
    recovered = new Int32Array(n);
  for (let j = 0; j < total; j++) stock[(j + seed) % n]++;
  let moved = 0;
  function add(i: number, k = 1) {
    if (k > 0 && !stock[i]) recovered[i]++;
    stock[i] += k;
  }
  function tide(t: number, f: Water) {
    change.fill(0);
    for (let i = 0; i < n; i++) {
      if (!stock[i]) continue;
      const r = key(seed, t, i + 5510),
        x = i % X,
        u = f.u[i],
        w = f.w[i];
      const a = Math.abs(u) + 2,
        b = Math.abs(w) + 2;
      const k = Math.min(stock[i], (stock[i] * (a + b) + (r & 1023)) >> 10);
      if (!k) continue;
      const horizontal = (r >>> 12) % (a + b) < a;
      const sign = Math.sign(horizontal ? u : w) || (r & 2048 ? 1 : -1);
      const j = i + (horizontal ? 1 : X) * sign;
      if (j < 0 || j >= n || (horizontal && (x + sign < 0 || x + sign >= X)))
        continue;
      change[i] -= k;
      change[j] += k;
      moved += k;
    }
    for (let i = 0; i < n; i++) add(i, change[i]);
  }
  return {
    stock,
    tide,
    add,
    recovered,
    get moved() {
      return moved;
    },
  };
}
