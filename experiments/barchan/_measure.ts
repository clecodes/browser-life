/** What the tools read off a desert. Shared by look.ts, plant.ts, mutants.ts and screen.ts. Changes nothing in the world. */
import { type BarchanWorld, FOUNDER } from '../../apps/lab/src/barchan/kernel.ts';
import { between, buildOf, byBuild, type Found, type Heap, Tracker } from '../../apps/lab/src/barchan/observe.ts';

/** The tracker looks every four sweeps of the desert. A dune moves less than its own length in that time. */
export const LOOK_SWEEPS = 4;
/** A calf is compared with what its parent was once it is this many sweeps old. */
export const CALF_SWEEPS = 150;

/** The founder and the four builds one slip away from it, each by one crust that has it. */
export const BUILDS: Record<string, number> = { founder: FOUNDER, sticky: FOUNDER ^ 1, loose: FOUNDER ^ 4, steep: FOUNDER ^ (1 << 8), flat: FOUNDER ^ (1 << 9) };

export const round = (v: number | null, places = 3): number | null => (v === null ? null : +v.toFixed(places));

export interface Point {
  step: number;
  sweeps: number;
  heaps: number;
  /** Squares of bare rock, and grains with a crust, as shares. */
  rock: number;
  crusted: number;
  /** Share of all sand that lies in heaps, and the biggest heap's share of the sand in heaps. */
  inHeaps: number;
  biggest: number;
  /** Heaps with horns (lee edge farther downwind at the sides than in the middle), as a share. */
  crescents: number;
  /** Share of crust variety that lies between heaps and not inside them: by crust, and by build. null if only one. */
  between: number | null;
  betweenBuilds: number | null;
  /** Heaps and their sand by build. A heap counts for a build that has at least half its crusted grains. */
  builds: ReturnType<typeof byBuild>;
  /** Builds that at least two heaps are made of. */
  herds: number;
  /** Mean share of a heap's crusted grains that carry its commonest crust. */
  purity: number;
  /** Counts since the start. */
  calvings: number;
  collisions: number;
  /** Calves that reached the age; how many had their parent's commonest crust, and how many would by luck. */
  grown: number; alike: number; luck: number;
  /** The same for calves whose parent was not of the desert's commonest crust. */
  telling: number; tellingAlike: number; tellingLuck: number;
  /** Squares a followed heap moved downwind per sweep since the last point, over all heaps and by build. */
  speed: number | null;
  speedBy: Record<string, number>;
}

export class Watcher {
  readonly tracker: Tracker;
  private moved = 0; private followed = 0;
  private by = new Map<string, { moved: number; n: number }>();
  last: Found | null = null;

  constructor(readonly w: BarchanWorld, minHigh = 3, minSquares = 12) {
    this.tracker = new Tracker(minHigh, minSquares, CALF_SWEEPS * w.cells);
  }

  /** Call every LOOK_SWEEPS sweeps. */
  look(): Found {
    const t = this.tracker;
    const m0 = t.moved, f0 = t.followed;
    const found = t.look(this.w);
    this.moved += t.moved - m0; this.followed += t.followed - f0;
    for (const [k, s] of t.speed) { const o = this.by.get(k) ?? { moved: 0, n: 0 }; o.moved += s.moved; o.n += s.n; this.by.set(k, o); }
    this.last = found;
    const s = this.w.census();
    if (s.residual !== 0) throw new Error(`grains were made or lost: residual ${s.residual} at step ${this.w.step}`);
    return found;
  }

  /** A point for the time series, from the last look. Resets the speed tally. */
  point(): Point {
    const w = this.w, t = this.tracker, heaps: Heap[] = this.last?.heaps ?? [];
    const s = w.census();
    const sandIn = heaps.reduce((p, d) => p + d.grains, 0);
    const builds = byBuild(heaps);
    const speedBy: Record<string, number> = {};
    for (const [k, o] of this.by) if (o.n >= 5) speedBy[k] = +(o.moved / o.n / LOOK_SWEEPS).toFixed(3);
    const p: Point = {
      step: w.step, sweeps: Math.round(w.step / w.cells), heaps: heaps.length,
      rock: +(s.rock / w.cells).toFixed(3), crusted: +(s.crusted / s.grains).toFixed(3),
      inHeaps: +(sandIn / s.grains).toFixed(3), biggest: sandIn ? +(Math.max(...heaps.map((d) => d.grains)) / sandIn).toFixed(3) : 0,
      crescents: heaps.length ? +(heaps.filter((d) => d.horns > 0).length / heaps.length).toFixed(2) : 0,
      between: round(between(heaps)), betweenBuilds: round(between(heaps, buildOf)),
      builds, herds: Object.entries(builds).filter(([k, o]) => k !== 'mixed' && k !== 'bare' && o.heaps >= 2).length,
      purity: heaps.length ? +(heaps.reduce((p, d) => p + d.topShare, 0) / heaps.length).toFixed(3) : 0,
      calvings: t.calvings, collisions: t.collisions,
      grown: t.grown, alike: t.alike, luck: +t.luck.toFixed(2),
      telling: t.telling, tellingAlike: t.tellingAlike, tellingLuck: +t.tellingLuck.toFixed(2),
      speed: this.followed ? +(this.moved / this.followed / LOOK_SWEEPS).toFixed(3) : null, speedBy,
    };
    this.moved = 0; this.followed = 0; this.by = new Map();
    return p;
  }
}

export const line = (p: Point): string =>
  `${p.sweeps} sweeps: ${p.heaps} heaps (${Math.round(p.crescents * 100)}% crescents, biggest ${Math.round(p.biggest * 100)}%), rock ${Math.round(p.rock * 100)}%, crusted ${Math.round(p.crusted * 100)}%, ` +
  `between ${p.between ?? '-'} builds ${p.betweenBuilds ?? '-'}, herds ${p.herds}, purity ${p.purity}, calved ${p.calvings} met ${p.collisions}, calves ${p.alike}/${p.grown} alike (luck ${p.luck}), telling ${p.tellingAlike}/${p.telling} (luck ${p.tellingLuck}), ` +
  `speed ${p.speed ?? '-'}; ${Object.entries(p.builds).map(([k, o]) => `${k}:${o.heaps}`).join(' ')}`;
