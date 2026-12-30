/**
 * The small living tank of /roam/roads/: bricks only for a short settle, then each of the bricks' newborns gets the chosen
 * plan on a one-in-two chance, until its grown bodies hold a twentieth of the cells, then left alone. The steps of `invade` in
 * experiments/roam/climb/spread.ts, taken one slice at a time in a smaller world with a shorter settle. A picture to
 * watch, not a measurement.
 */
import { roamHash, RoamWorld } from './kernel.ts';
import { ROAM_TYPES, roamConfig, type RoamOptions } from './view.ts';

export interface TankOptions {
  /** The bricks' plan and the plan handed in. */
  resident: ArrayLike<number>;
  guest: ArrayLike<number>;
  seed: number;
  size?: number;
  settle?: number;
  /** Most steps of handing out. */
  handing?: number;
}

export interface TankState {
  step: number;
  phase: 'settling' | 'handing' | 'alone';
  cells: number;
  /** Share of all living cells that carry the handed-in plan. */
  share: number;
  /** Newborns handed the plan so far. */
  given: number;
}

export const TANK = { size: 64, settle: 3000, handing: 8000, rare: 0.05 };

/** Setting c3t02 of seed 2 (experiments/roam/record-history.ts), with copy errors off. */
function setting(seed: number, size: number): Omit<RoamOptions, never> {
  return {
    seed, size, start: 'grown-blocks', drain: 2,
    overrides: {
      leakSide: 0.0078125, leakCell: 0.001953125, moveCost: 0.03125, patchRadius: 3, patchFood: 4000,
      // The recorded tank drops a patch every 20 steps on 128 x 128; a smaller one gets the same per tile.
      patchEvery: Math.round((20 * 128 * 128) / (size * size)),
      maxBody: 32, ahead: true, openBite: 0.5,
    },
  };
}

export class Tank {
  readonly world: RoamWorld;
  readonly settle: number;
  private readonly handing: number;
  private readonly seed: number;
  private readonly home: number;
  private readonly guestId: number;
  private handed = 0;
  private done = false;
  given = 0;

  constructor(o: TankOptions) {
    const size = o.size ?? TANK.size;
    this.seed = o.seed;
    this.settle = o.settle ?? TANK.settle;
    this.handing = o.handing ?? TANK.handing;
    const w = new RoamWorld({ ...roamConfig(setting(o.seed, size)), mut: 0, planMut: 0 });
    this.world = w;
    // Two plan numbers even when the plans are the same, so the brick handed to bricks can still be counted.
    this.home = w.addPlan(o.resident);
    this.guestId = w.addPlan(o.guest);
    const founders = Math.round((48 * w.n) / (128 * 128));
    for (let tries = 0, placed = 0; placed < founders && tries < 20 * w.n; tries++) {
      if (w.found(roamHash(o.seed, 0, tries, 41) % w.n, ROAM_TYPES.block.genes, 1, undefined, this.home)) placed++;
    }
  }

  private grownShare(): number {
    const w = this.world;
    let mine = 0, cells = 0;
    for (let i = 0; i < w.n; i++) if (w.alive[i]) { cells++; if (w.pid[i] === this.guestId && w.grew[i]) mine++; }
    return cells ? mine / cells : 0;
  }

  advance(steps: number): void {
    const w = this.world;
    for (let s = 0; s < steps; s++) {
      const handingNow = w.step >= this.settle && !this.done;
      w.stepOnce();
      if (!handingNow) continue;
      // A body let go in the step just taken is one cell that has never divided.
      for (let i = 0; i < w.n; i++) {
        if (!w.alive[i] || w.grew[i] !== 0 || w.pid[i] !== this.home || w.since[i] !== w.step - 1) continue;
        if (roamHash(this.seed ^ 0x5bd1e995, 0, w.cid[i], 77) % 2 === 0) { w.pid[i] = this.guestId; this.given++; }
      }
      this.handed++;
      if (this.handed >= this.handing || (this.handed % 50 === 0 && this.grownShare() >= TANK.rare)) this.done = true;
    }
  }

  state(): TankState {
    const w = this.world;
    let mine = 0, cells = 0;
    for (let i = 0; i < w.n; i++) if (w.alive[i]) { cells++; if (w.pid[i] === this.guestId) mine++; }
    return { step: w.step, phase: this.done ? 'alone' : w.step >= this.settle ? 'handing' : 'settling', cells, share: cells ? mine / cells : 0, given: this.given };
  }

  /** A byte a tile: 0 to 3 is food; a cell is 8, plus 1 and 2 when tied east and south, plus 4 for a guest. */
  picture(): Uint8Array {
    const w = this.world;
    const b = new Uint8Array(w.n);
    for (let i = 0; i < w.n; i++) b[i] = w.alive[i] ? 8 + (w.bondE[i] ? 1 : 0) + (w.bondS[i] ? 2 : 0) + (w.pid[i] === this.guestId ? 4 : 0) : Math.min(3, Math.ceil(w.food[i] / 15));
    return b;
  }
}
