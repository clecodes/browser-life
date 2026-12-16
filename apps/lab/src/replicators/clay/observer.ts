/**
 * Crystal genes: the observer. It reads the world and never writes to it. A replicator is a piece with at least
 * NREP complete layers; a birth is a snap that leaves two such pieces. A pattern family is a layer's cross-ways
 * pattern, read either way round (a ribbon flipped over is the same crystal).
 */
import { FOUNDER, K, SIDE_TABLE, W, World } from './world.ts';

export const NREP = 4;

export function familyOf(row: ArrayLike<number>): number {
  let f = 0, r = 0;
  for (let j = 0; j < W; j++) { f = f * K + row[j]; r = r * K + row[W - 1 - j]; }
  return f < r ? f : r;
}
export const FOUNDER_FAMILY = familyOf(FOUNDER);

export class Observer {
  births = 0;
  snaps = 0;
  attachTo(world: World): void {
    world.onSnap = (left, right) => { this.snaps++; if (left >= NREP && right >= NREP) this.births++; };
  }

  census(world: World): Record<string, number> {
    let reps = 0, pieces = 0, layers = 0, founder = 0, newKinds = 0, sideSum = 0, used = 0;
    const fam = new Map<number, number>();
    for (const p of world.pieces) {
      if (!p) continue;
      pieces++;
      const [a, b] = World.core(p);
      if (b - a + 1 < NREP) continue;
      reps++;
      for (let i = a; i <= b; i++) {
        const row = p.kinds[i];
        const f = familyOf(row);
        fam.set(f, (fam.get(f) ?? 0) + 1);
        if (f === FOUNDER_FAMILY) founder++;
        let seen = 0;
        for (let j = 0; j < W; j++) {
          if (row[j] >= 3) newKinds++;
          seen |= 1 << row[j];
          if (j + 1 < W) sideSum += SIDE_TABLE[row[j] * K + row[j + 1]];
        }
        for (let k = 0; k < K; k++) if (seen & (1 << k)) used++;
        layers++;
      }
    }
    let sq = 0, top = 0;
    for (const n of fam.values()) { sq += n * n; if (n > top) top = n; }
    const L = layers || 1;
    return {
      replicators: reps,
      births: this.births,
      pieces,
      loose: world.looseTotal(),
      families: layers ? (L * L) / sq : 0,
      topShare: top / L,
      founderShare: founder / L,
      newKinds: newKinds / (L * W),
      sideBond: sideSum / (L * (W - 1)),
      kindsUsed: used / L,
    };
  }
}
