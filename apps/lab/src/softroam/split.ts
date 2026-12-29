import { defaultSoftRoamConfig, roamHash, SoftRoamWorld } from './kernel.ts';
import { ROAM_PLANS } from '../roam/view.ts';

/** Equal weights in every instruction to begin with. No imposed time or place of separation. */
export type Growth = 'original' | 'fast' | 'bite';
export function splitWorld(seed: number, equal: boolean, growth: Growth = 'original') {
  const w = new SoftRoamWorld({
    ...defaultSoftRoamConfig(), seed, size: 40, maxCells: 1024, matter: 48000,
    patchRadius: 3, patchFood: 1600, patchEvery: 32, startPatches: 9, life: 6000,
    birthStore: growth === 'original' ? 64 : 32, bite: growth === 'bite' ? 8 : 2,
    planMut: 0.4, flow: 1 / 16, bondStretch: 64,
    ...(equal ? { equalBonds: true } : {}),
  });
  const plan = w.addPlan(ROAM_PLANS.line.map(entry => entry | (7 << 12)));
  for (let i = 0, n = 0; n < 24; i++) {
    if (i > 1000) throw new Error('Could not place founders');
    const x = roamHash(seed, 0, i, 41) % w.span;
    const y = roamHash(seed, 0, i, 42) % w.span;
    if (w.found(x, y, [384, 64, -256, 0, 0], n + 1, undefined, plan) >= 0) n++;
  }
  return w;
}

interface Dot { id: number; x: number; y: number; parent: number; weight: number }
type Frame = { step: number; cells: Dot[]; phase?: 'break' | 'rebuilt' | 'growth' };
type Cut = SoftRoamWorld['events']['breaks'][number];

function frame(w: SoftRoamWorld): Frame {
  const cells: Dot[] = [];
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) {
    const m = w.mother[c];
    cells.push({ id: w.cid[c], x: w.x[c], y: w.y[c], parent: m < 0 ? 0 : w.cid[m], weight: w.bondWeight(c) });
  }
  return { step: w.step, cells };
}

/** Before separation, include the entire connected body even if a third piece
 * came off or an intervening cell died. Never change the tank history in place. */
function originalBody(shot: Frame, sides: Map<number, number>): Frame {
  const byId = new Map(shot.cells.map(c => [c.id, c]));
  const root = (c: Dot) => {
    while (c.parent) c = byId.get(c.parent)!;
    return c.id;
  };
  const roots = new Set(shot.cells.filter(c => sides.has(c.id)).map(root));
  return { step: shot.step, cells: shot.cells.filter(c => roots.has(root(c))) };
}

interface Branch {
  side: number;
  generation: number;
  initial: number;
  ids: Set<number>;
}

export interface Film {
  step: number;
  end: number;
  cut: Cut;
  a: number;
  b: number;
  mode: number;
  plan: number;
  rebuilt?: { step: number; daughter: number; broke?: number };
  later: (Branch & { step: number; daughter: number; cut: Cut })[];
  sides: Map<number, number>;
  shots: Frame[];
}

/** Follow cells by serial number. Only daughters born attached inherit the colour of a piece.
 * A saved frame is a picture, never written back into the world. */
export class SplitWatch {
  private past: Frame[] = [];
  private intact = new Set<Branch>();
  film?: Film;
  breaks = 0;
  joined = 0;
  readonly world: SoftRoamWorld;
  constructor(world: SoftRoamWorld) {
    this.world = world;
    this.past.push(frame(world));
  }

  live() { return frame(this.world); }

  // Split the membership by connected component before counting same-step births.
  // Colour records ancestry, while each intact piece gets an independent history.
  private track(cut: Cut, generation: number, colour?: number) {
    const w = this.world;
    for (const [slot, initial, side] of [[cut.mother, cut.left, 1], [cut.daughter, cut.right, 2]]) {
      const ids = new Set<number>();
      for (let c = 0; c < w.cap; c++) {
        if (w.alive[c] && w.body[c] === w.body[slot] && w.bornStep[c] !== w.step) ids.add(w.cid[c]);
      }
      if (ids.size !== initial) throw new Error('Split membership mismatch');
      this.intact.add({ side: colour ?? side, generation, initial, ids });
    }
  }

  private follow(film: Film) {
    const w = this.world;
    if (!w.events.deaths.length && !w.events.breaks.length) return;
    for (const branch of [...this.intact]) {
      if (w.events.deaths.some(d => branch.ids.has(d.cid))) {
        this.intact.delete(branch);
        continue;
      }
      const cuts = w.events.breaks.filter(c => branch.ids.has(w.cid[c.daughter]));
      if (!cuts.length) continue;
      this.intact.delete(branch);
      const cut = cuts[0];
      if (cuts.length === 1 && cut.left >= 2 && cut.right >= 2 && branch.ids.size > branch.initial) {
        if (cut.left + cut.right !== branch.ids.size) throw new Error('Lost a tracked cell');
        film.later.push({ ...branch, step: w.step, daughter: w.cid[cut.daughter], cut });
        this.track(cut, branch.generation + 1, branch.side);
      }
    }
  }

  tick(seek: boolean, weakOnly: boolean, target?: { step: number; duration: number; daughter?: number }) {
    const w = this.world;
    const record = seek && (!target || w.step + 1 === target.step || !!this.film);
    const before = record && this.past.at(-1)?.step !== w.step ? frame(w) : undefined;
    w.stepOnce();
    if (record && this.film) this.follow(this.film);
    for (const cut of w.events.breaks) {
      this.breaks++;
      if (cut.left < 2 || cut.right < 2) continue;
      this.joined++;
      if (!record || this.film || (weakOnly && cut.limit >= w.cfg.bondStretch!)) continue;
      if (target?.daughter !== undefined && w.cid[cut.daughter] !== target.daughter) continue;
      const sides = new Map<number, number>();
      for (let c = 0; c < w.cap; c++) if (w.alive[c]) {
        if (w.body[c] === w.body[cut.mother]) sides.set(w.cid[c], 1);
        if (w.body[c] === w.body[cut.daughter]) sides.set(w.cid[c], 2);
      }
      const shots = this.past.slice();
      if (before) shots.push(before);
      this.film = { step: w.step, end: w.step + (target?.duration ?? 240), later: [], cut, a: w.cid[cut.mother], b: w.cid[cut.daughter],
        mode: w.made[cut.daughter], plan: w.pid[cut.mother], sides, shots: shots.map(s => originalBody(s, sides)) };
      // Keep other fragments of the original body in view, but never count a
      // multi-way break as the start of a two-sided repeat.
      const concurrent = w.events.breaks.some(b => b !== cut && (sides.has(w.cid[b.mother]) || sides.has(w.cid[b.daughter])));
      this.intact.clear();
      if (!concurrent) this.track(cut, 2);
      for (const cell of this.film.shots.at(-1)!.cells) if (!sides.has(cell.id)) sides.set(cell.id, 0);
    }
    const film = seek ? this.film : undefined;
    // Follow the first replacement made by the same cell with the same instruction.
    // A later loss of that daughter to starvation or wear is not a second tear.
    const rebuilt = film?.rebuilt;
    if (rebuilt && w.events.breaks.some(cut => w.cid[cut.daughter] === rebuilt.daughter)) rebuilt.broke = w.step;
    if (film) for (const c of w.events.births) {
      const m = w.mother[c];
      const side = m >= 0 ? film.sides.get(w.cid[m]) : undefined;
      if (side !== undefined) film.sides.set(w.cid[c], side);
      if (side) for (const branch of this.intact) {
        if (branch.ids.has(w.cid[m])) branch.ids.add(w.cid[c]);
      }
      if (m >= 0 && w.cid[m] === film.a && w.made[c] === film.mode && !film.rebuilt) {
        film.rebuilt = { step: w.step, daughter: w.cid[c] };
      }
    }
    const split = film && (w.step === film.step || film.later.at(-1)?.step === w.step);
    const milestone = film && (split || w.step === film.end
      || w.step === film.rebuilt?.step || w.step === film.rebuilt?.broke);
    if (w.step % 3 === 0 || milestone) {
      const shot = frame(w);
      this.past.push(shot);
      if (this.past.length > 24) this.past.shift();
      if (film) {
        const tracked = (s: Frame): Frame => ({ step: s.step, cells: s.cells.filter(c => film.sides.has(c.id)) });
        const current = tracked(shot);
        if (split) {
          if (before && w.step > film.step) film.shots.push(tracked(before));
          // Breaks precede division. A new daughter can otherwise hide the sizes at separation.
          const newborn = new Set(w.events.births.map(c => w.cid[c]));
          const cells = current.cells.filter(c => !newborn.has(c.id));
          film.shots.push({ step: w.step, phase: 'break', cells });
          if (cells.length < current.cells.length) film.shots.push({ ...current,
            phase: w.step === film.rebuilt?.step ? 'rebuilt' : 'growth' });
        } else film.shots.push(current);
      }
    }
    if (w.step % 100 === 0) w.checkInvariants();
    return film && w.step >= film.end;
  }
}
