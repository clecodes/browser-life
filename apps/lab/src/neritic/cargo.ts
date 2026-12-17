import { key } from "../tidepool/water.ts";
import type { Body } from "./model.ts";

// The last pocket remains as inert matter after loss of the final plate.
export function erode(m: Body) {
  m.mass--;
  const a = m.cargo;
  if (!a) return;
  if (a[a.length - 1] > 0) {
    a[a.length - 1]--;
    return;
  }
  a.pop();
  m.sails -= m.lobes.pop()!;
  m.fabric!.pop();
  m.rays?.pop();
  if (!a.length) a.push(0);
  a[a.length - 1] += 3;
}
export function exchange(
  m: Body,
  t: number,
  seed: number,
  swap = false,
  random = false,
) {
  const a = m.cargo!;
  if (t % 4 || a.length < 2) return 0;
  const order = random ? a.map((_, i) => i) : null;
  if (order)
    for (let k = order.length - 1; k > 0; k--) {
      const j = key(seed, t, m.id * 9 + k + 2213) % (k + 1);
      [order[k], order[j]] = [order[j], order[k]];
    }
  let moves = 0;
  for (let j = ((t >> 2) + Number(swap)) & 1; j + 1 < a.length; j += 2) {
    const side = key(seed, t, m.id * 11 + j + 3377) & 1;
    const p = j + side,
      q = j + 1 - side;
    const from = order?.[p] ?? p,
      to = order?.[q] ?? q;
    if (a[from]) {
      a[from]--;
      a[to]++;
      moves++;
    }
  }
  return moves;
}
export function accounted(m: Body) {
  const a = m.cargo;
  return (
    !a ||
    (a.length === Math.max(1, m.lobes.length) &&
      a.every((n) => Number.isInteger(n) && n >= 0) &&
      a.reduce((x, y) => x + y, 0) + 4 * m.lobes.length === m.mass)
  );
}
