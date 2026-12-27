/**
 * Trails (2026-12-26, docs/moves-2026-12-26/PROMPT.md): where each outer cell has been over its last 400 steps, so that movement can be read in a still.
 * Picture only: nothing here is read by the rules. Used by the lab page (over the dish, in a world with `moves`) and by experiments/softroam/moves-film.ts.
 */
import { SOFT_U, type SoftRoamWorld } from './kernel.ts';

/** Steps a trail goes back, and how many steps apart its points are. */
export const TRAIL_STEPS = 400;
export const TRAIL_EVERY = 4;
const POINTS = TRAIL_STEPS / TRAIL_EVERY;

export class Trails {
  /** Per slot: whose trail it is (a cell's serial; 0 for none), how many points it has, where the newest is in its ring, and the ring of places in units. */
  private readonly who: Uint32Array;
  private readonly count: Uint16Array;
  private readonly at: Uint16Array;
  private readonly xs: Int32Array;
  private readonly ys: Int32Array;

  constructor(world: SoftRoamWorld) {
    this.who = new Uint32Array(world.cap);
    this.count = new Uint16Array(world.cap);
    this.at = new Uint16Array(world.cap);
    this.xs = new Int32Array(world.cap * POINTS);
    this.ys = new Int32Array(world.cap * POINTS);
  }

  /** After a step: add a point for every outer cell, every TRAIL_EVERY steps. A cell that is swallowed or dies loses its trail; one set free starts a new one. */
  observe(world: SoftRoamWorld): void {
    const add = world.step % TRAIL_EVERY === 0;
    for (let c = 0; c < world.cap; c++) {
      // Every step: a slot whose cell died, was swallowed or was replaced loses its trail at once, so no path is ever joined across two cells or across a stay inside.
      const outer = world.alive[c] === 1 && !(world.jobsOn && world.hostOf[c] >= 0);
      if (!outer) { this.who[c] = 0; this.count[c] = 0; continue; }
      if (this.who[c] !== world.cid[c]) { this.who[c] = world.cid[c]; this.count[c] = 0; this.at[c] = 0; }
      if (!add) continue;
      const i = this.count[c] === 0 ? 0 : (this.at[c] + 1) % POINTS;
      this.at[c] = i;
      this.xs[c * POINTS + i] = world.x[c];
      this.ys[c * POINTS + i] = world.y[c];
      if (this.count[c] < POINTS) this.count[c]++;
    }
  }

  /**
   * Draw the trails into a square picture of the whole dish (`side` pixels, RGBA), over what is there: each path is faint where it is old and bright where
   * it is new. `strength` (0 to 1) scales the brightness. A path that crosses the edge of the dish is cut there.
   */
  paint(world: SoftRoamWorld, side: number, out: Uint8ClampedArray | Uint8Array, strength = 1, colour: readonly [number, number, number] = [255, 244, 214]): void {
    const span = world.size * SOFT_U;
    const k = side / span;
    const half = span / 2;
    const dot = (px: number, py: number, a: number): void => {
      if (px < 0 || py < 0 || px >= side || py >= side) return;
      const o = (py * side + px) * 4;
      for (let j = 0; j < 3; j++) out[o + j] = Math.min(255, out[o + j] + (colour[j] - out[o + j]) * a);
      out[o + 3] = 255;
    };
    for (let c = 0; c < world.cap; c++) {
      const n = this.count[c];
      if (n < 2 || world.alive[c] !== 1 || this.who[c] !== world.cid[c] || (world.jobsOn && world.hostOf[c] >= 0)) continue;
      const base = c * POINTS;
      for (let p = 1; p < n; p++) {
        // p counts back from the newest point: 0 is now.
        const i1 = (this.at[c] - (p - 1) + POINTS * 2) % POINTS;
        const i0 = (this.at[c] - p + POINTS * 2) % POINTS;
        const x0 = this.xs[base + i0], y0 = this.ys[base + i0], x1 = this.xs[base + i1], y1 = this.ys[base + i1];
        if (Math.abs(x1 - x0) > half || Math.abs(y1 - y0) > half) continue;
        const a = strength * (0.12 + 0.6 * (1 - p / POINTS) ** 2);
        const ax = x0 * k, ay = y0 * k, bx = x1 * k, by = y1 * k;
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
        for (let s = 0; s < steps; s++) dot(Math.floor(ax + ((bx - ax) * s) / steps), Math.floor(ay + ((by - ay) * s) / steps), a);
      }
    }
  }

  /**
   * A trail picture by itself: a dark dish, food as a faint haze, every path, and a dot where each outer cell is now (larger the more it holds). No legend,
   * no numbers: what it shows is where the cells went.
   */
  picture(world: SoftRoamWorld, side: number): Uint8Array {
    const out = new Uint8Array(side * side * 4);
    const tile = side / world.size;
    for (let y = 0; y < side; y++) {
      const ty = Math.min(world.size - 1, Math.floor(y / tile));
      for (let x = 0; x < side; x++) {
        const tx = Math.min(world.size - 1, Math.floor(x / tile));
        const f = Math.min(1, world.food[ty * world.size + tx] / 24);
        const o = (y * side + x) * 4;
        out[o] = 10 + 14 * f; out[o + 1] = 14 + 40 * f; out[o + 2] = 22 + 70 * f; out[o + 3] = 255;
      }
    }
    this.paint(world, side, out, 1);
    const k = side / (world.size * SOFT_U);
    for (let c = 0; c < world.cap; c++) {
      if (!world.alive[c] || (world.jobsOn && world.hostOf[c] >= 0)) continue;
      const r = Math.max(1.5, Math.min(0.45 * tile, 0.16 * tile * Math.sqrt(Math.max(1, world.store[c]) / Math.max(1, world.cfg.birthStore))));
      const cx = world.x[c] * k, cy = world.y[c] * k;
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 0 || y < 0 || x >= side || y >= side || (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > r * r) continue;
        const o = (y * side + x) * 4;
        out[o] = 255; out[o + 1] = 170; out[o + 2] = 90;
      }
    }
    return out;
  }
}
