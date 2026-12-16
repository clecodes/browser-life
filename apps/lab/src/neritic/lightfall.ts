import { cell, key, type Water } from "../tidepool/water.ts";
import type { Body } from "./model.ts";

// Carry the fractional part across plates sharing a cell. A common phase
// rounds the total once, even if several bodies intercept the same ray.
export function optics(field: Water, seed: number) {
  const area = new Int32Array(field.light.length),
    residue = area.slice();
  const index: number[] = [],
    groups: Body[][] = Array.from({ length: 5 }, () => []);
  const slots: number[][] = groups.map(() => []);
  const total = {
    cells: 0,
    crowded: 0,
    potential: 0,
    clipped: 0,
    capped: 0,
    visits: 0,
    remote: 0,
    green: 0,
  };
  function locate(bodies: Body[], at: (m: Body, j: number) => number) {
    index.length = 0;
    area.fill(0);
    for (const m of bodies) {
      const front = cell(m);
      for (let j = 0; j < m.lobes.length; j++) {
        const i = at(m, j),
          units = m.lobes[j];
        index.push(i);
        area[i] += units;
        total.green += units;
        if (i !== front) total.remote += units;
      }
    }
  }
  function shade() {
    for (let i = 0; i < area.length; i++) field.shade[i] += 6 * area[i];
  }
  function divide(bodies: Body[], t: number, shuffle: boolean) {
    for (let i = 0; i < area.length; i++)
      if (area[i]) {
        total.cells++;
        total.crowded += +(area[i] > 16);
        residue[i] = key(seed, t, i + 38591) % (Math.max(16, area[i]) * 128);
      }
    let cursor = 0;
    for (const m of bodies) {
      const rays = m.rays!;
      for (let j = 0; j < m.lobes.length; j++) {
        const i = index[cursor++],
          u = m.lobes[j],
          denominator = Math.max(16, area[i]) * 128;
        const num = residue[i] + field.light[i] * u;
        rays[j] = Math.floor(num / denominator);
        residue[i] = num % denominator;
        total.potential += rays[j];
        if (shuffle && u) {
          groups[u].push(m);
          slots[u].push(j);
        }
      }
    }
    if (shuffle)
      for (let u = 1; u <= 4; u++) {
        const a = groups[u],
          b = slots[u];
        for (let j = a.length - 1; j > 0; j--) {
          const k = key(seed, t, 71007 + u + 5 * j) % (j + 1);
          const temp = a[k].rays![b[k]];
          a[k].rays![b[k]] = a[j].rays![b[j]];
          a[j].rays![b[j]] = temp;
        }
        a.length = b.length = 0;
      }
  }
  // Interception precedes contact. A plate lost during contact forfeits
  // its award. The front gets first use of limited storage space.
  function accept(m: Body) {
    let gain = 0;
    for (let j = 0; j < m.rays!.length; j++) {
      const raw = m.rays![j];
      const received = Math.min(raw, 1400 - m.energy - gain);
      total.clipped += raw - received;
      gain += received;
      m.rays![j] = received;
    }
    total.visits++;
    total.capped += +(m.energy + gain === 1400);
    return gain;
  }
  return { locate, shade, divide, accept, total };
}
