import { Bath, HAIR, PULP, THREAD, UNIT, WALL, hash, type Mechanics } from "../filaments/engine.ts";

export interface Settings extends Mechanics {
  grain: number;
  wall: number;
  stitch: number;
  fringe: number;
}

export const recipes = {
  embroidery: { grain: 64, wall: 12, stitch: 68, fringe: 56, bend: 75, pressure: 16, affinity: 82 },
  differential: { grain: 53, wall: 55, stitch: 0, fringe: 0, bend: 85, pressure: 65, affinity: 58 },
} satisfies Record<string, Settings>;

export const STOCK = 12000;

// The only authored shape is a small ring in a well-mixed bath. The initial
// grains are unconnected. No targets, silhouette masks or global area forces.
export function inoculate(seed: number) {
  const m = new Bath(seed, STOCK);
  const r = 12 * UNIT;
  const n = 76;
  for (let i = 0; i < n; i++) {
    const angle = (2 * Math.PI * i) / n;
    const b = m.add(WALL, 0, Math.round(r * Math.cos(angle)), Math.round(r * Math.sin(angle)));
    if (i) m.link(b - 1, b);
  }
  m.link(n, 1);
  for (let i = 0; i < 345; i++) {
    const x = (hash(seed, 0, i, 2) % (2 * r)) - r;
    const y = (hash(seed, 0, i, 3) % (2 * r)) - r;
    if (x * x + y * y < (r - 1500) ** 2) m.add(PULP, hash(seed, 0, i, 4) % 4, x, y);
  }
  return m;
}

function extend(m: Bath, i: number, a: number) {
  const dx = m.x[i] - m.x[a],
    dy = m.y[i] - m.y[a];
  const d = Math.max(1, m.distance(i, a));
  const b = m.add(m.kind[i], m.pigment[i], m.x[i] + Math.trunc((320 * dx) / d), m.y[i] + Math.trunc((320 * dy) / d));
  if (b) {
    m.link(i, b);
    if (m.kind[i] === HAIR) m.root[b] = m.root[i];
  }
}

export function step(m: Bath, p: Settings) {
  m.advance(p);
  const { high, tick, kind, crowd, next, prev, x, y, pigment, born } = m;
  // A common dilution factor slows uptake as stock runs out. Separate random
  // channels keep the same candidates available in matched interventions.
  const supply = Math.min(100, Math.ceil(m.reserve / 20));
  for (let i = 1; i <= high; i++) {
    if (!kind[i] || born[i] === tick) continue;
    const age = tick - born[i];
    const chance = hash(m.seed, tick, i, 5) % 1000000;
    const b = next[i],
      a = prev[i];
    if (kind[i] === PULP) {
      if (age > 300 && hash(m.seed, tick, i, 6) % 3000 === 0) {
        m.release(i);
      } else if (m.unlike[i] && (hash(m.seed, tick, i, 7) % 10000000) * 8 < p.stitch * supply) {
        // Precipitate a two-bead nucleus at a contact between unlike grains.
        // It grows at the tip and by insertion, and erodes at its old end.
        // Sample a disk so neither tip has a preferred growth direction.
        let dx,
          dy,
          radius2,
          channel = 20;
        do {
          const r = hash(m.seed, tick, i, channel++);
          dx = (r & 1023) - 512;
          dy = ((r >> 10) & 1023) - 512;
          radius2 = dx * dx + dy * dy;
        } while (radius2 < 300 ** 2 || radius2 > 511 ** 2);
        const j = m.add(THREAD, pigment[i], x[i] + dx, y[i] + dy);
        if (j) {
          kind[i] = THREAD;
          born[i] = tick;
          m.link(i, j);
        }
      } else if (crowd[i] < 7 && chance < p.grain * supply * 2) {
        const r = hash(m.seed, tick, i, 8);
        m.add(PULP, pigment[i], x[i] + (r & 1023) - 512, y[i] + ((r >> 10) & 1023) - 512);
      }
    } else if (kind[i] === WALL) {
      // Stretched bonds take up material even at low excess growth.
      const d = m.distance(i, b);
      if (d > 915 && chance < supply * (p.wall + Math.max(0, d - 1190) * 6)) m.split(i);
      if (hash(m.seed, tick, i, 9) % 10000000 < p.fringe * supply) {
        const j = m.add(HAIR, chance % 4, x[i] + ((y[b] - y[a]) >> 1), y[i] - ((x[b] - x[a]) >> 1));
        if (j) m.anchor[j] = i;
      }
    } else {
      const hair = kind[i] === HAIR;
      const rate = hair ? p.fringe : p.stitch;
      if (!hair && b && age > 1050 && hash(m.seed, tick, i, 10) % 4500 === 0) {
        // An old strand can fray, exposing a new end to erosion.
        m.cut(i);
      } else if (!a && !m.anchor[i] && age > 460 && chance < 42000) {
        m.release(i);
      } else if (!b && hair && tick - born[m.root[i]] > 500 && chance < 900 * supply) {
        m.release(i);
      } else if (!b && (a || m.anchor[i]) && crowd[i] <= 6 && chance < rate * supply * (hair ? 4 : 8)) {
        extend(m, i, a || m.anchor[i]);
      } else if (b && !hair && chance * 100 < rate * supply * 55 && m.distance(i, b) > 880) {
        m.split(i);
      }
    }
  }
}
