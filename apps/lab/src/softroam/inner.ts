/**
 * Cells inside cells (2026-12-24): the settings of the `inner` start of Soft Roam, and what the page, the probes and the score read from such a
 * world. The rules are in kernel.ts ("Cells inside cells"); the climb that chose these numbers is docs/eukaryote-2026-12-25/. Nothing here is
 * read by the rules.
 */
import { J_LIGHT, J_RECOVER, type SoftRoamConfig, type SoftRoamWorld } from './kernel.ts';

/** The physics of the `inner` start, over the page's usual world. Every founder is alike: 4 points a job, gulp 1, digest 15, leak 0, share 0. */
export const INNER_WORLD = {
  size: 64, matter: 90_000, day: 300,
  patchFood: 500, patchEvery: 22, startPatches: 60, foodSpread: 0.5, compost: true,
  life: 3000, birthStore: 30, minStore: 3, bite: 16, leakSide: 0, leakCell: 0.4, moveCost: 0.02,
  mut: 0.05, planMut: 0,
  jobs: true, jobMix: 12, jobMut: 0.3, jobStep: 16, traitMut: 0.5,
  jobLight: 2.5, jobLightTile: 64, jobLightK: 1000, jobRecover: 0.8, jobRecoverRate: 1.2, jobSwim: 16,
  digestMax: 10, gulpRate: 0.05, gulpCost: 0.4, leakMax: 1, shareMax: 4, seep: true, room: 24, carry: 0.02,
} as const satisfies Partial<SoftRoamConfig>;

/**
 * The same dish with danger in it, where bodies of joined cells pay (climb 2, docs/eukaryote-2026-12-25/CLIMB-2.md): growth plans change by copy errors, a cell can
 * swallow one that holds up to `gulpShare` of its own store and tries more often, and a joined cell can swallow too. It was never possible to swallow a joined cell.
 */
export const BODIES_WORLD = { ...INNER_WORLD, planMut: 0.2, gulpRate: 0.2, gulpShare: 0.95, gulpJoined: true } as const satisfies Partial<SoftRoamConfig>;

/**
 * The dangerous dish with two more rules (climb 3, docs/eukaryote-2026-12-25/CLIMB-3.md): a cell carries two splits of work and the inherited growth plan says which one a
 * daughter works by, and upkeep paid anywhere in a body can be recovered by any cell of it.
 */
export const MIXED_WORLD = { ...BODIES_WORLD, roles: true, bodyWaste: true } as const satisfies Partial<SoftRoamConfig>;

/**
 * The dangerous dish with two splits of work a cell and no shared waste (climb 4, docs/eukaryote-2026-12-25/CLIMB-4.md): the growth plan says which split a daughter
 * works by, and a split that no cell of the plan works by is carried as a copy of the one worked by, so a second kind of cell starts as a copy of the first.
 */
export const COPY_WORLD = { ...BODIES_WORLD, roles: true, rolesCopy: true } as const satisfies Partial<SoftRoamConfig>;

/**
 * The dish of `COPY_WORLD` in which the four jobs are gone and a cell lives by inherited steps between forms of matter (climb 5, docs/eukaryote-2026-12-25/PRINCIPLES-5.md).
 * Two steps in one cell get in each other's way in full (`jobMix` 16). `FORMS2_WORLD` has two grades of matter, `FORMS_WORLD` the full set (forms.ts). No patches fall: only light lifts matter, so a night must be short enough to live through (`day` 100: a newborn's store lasts one).
 */
export const FORMS_WORLD = { ...COPY_WORLD, forms: 'six', jobMix: 16, stepMut: 0.1, carry: 0, day: 100 } as const satisfies Partial<SoftRoamConfig>;
/** The same with a cell taking up what lies under the whole of it. */
export const MOUTH_WORLD = { ...FORMS_WORLD, mouth: true } as const satisfies Partial<SoftRoamConfig>;
/** And with every step as fast as its form is plentiful. */
export const PLENTY_WORLD = { ...MOUTH_WORLD, half: 32 } as const satisfies Partial<SoftRoamConfig>;
/** And with a current over the ground. */
export const STIR_WORLD = { ...PLENTY_WORLD, stir: 4 } as const satisfies Partial<SoftRoamConfig>;
/** And with a cell keeping what it has taken up until there is a whole lot to work on. */
export const GUT_WORLD = { ...STIR_WORLD, gut: true } as const satisfies Partial<SoftRoamConfig>;
/** And with the current twice as fast. */
export const BROOK_WORLD = { ...GUT_WORLD, stir: 8 } as const satisfies Partial<SoftRoamConfig>;
/** And with the current slowly sinking and rising again. */
export const TIDE_WORLD = { ...BROOK_WORLD, tide: 180_000, ebb: 2 } as const satisfies Partial<SoftRoamConfig>;
/** The steady current, with every step slowing as what it makes piles up. */
export const CHOKE_WORLD = { ...BROOK_WORLD, choke: 128 } as const satisfies Partial<SoftRoamConfig>;
/** The slower current, with a step going by how thick matter lies, an inside being a small place. */
export const DENSE_WORLD = { ...GUT_WORLD, dense: true } as const satisfies Partial<SoftRoamConfig>;
/** And with the current twice as fast. */
export const SWIFT_WORLD = { ...DENSE_WORLD, stir: 8 } as const satisfies Partial<SoftRoamConfig>;
/** And with an inherited number for how much of what is bound for the ground a cell holds back inside. */
export const SKIN_WORLD = { ...SWIFT_WORLD, skin: true } as const satisfies Partial<SoftRoamConfig>;
export const FORMS2_WORLD = { ...FORMS_WORLD, forms: 'two' } as const satisfies Partial<SoftRoamConfig>;

export interface InnerCensus {
  cells: number;
  outer: number;
  hosts: number;
  guests: number;
  /** Outer cells holding a guest that has been inside 1,000 steps or was born inside (level 1). */
  kept: number;
  /** ... a guest whose line passed 5 host divisions without a break (level 2). */
  inherited: number;
  /** ... such a guest whose split is SPLIT_GAP points or more from the host's, both at least FOUNDER_GAP from the founders' (level 3). */
  divided: number;
  /** ... two such guests (level 2) whose main jobs differ, their splits SPLIT_GAP points or more apart (level 5). */
  twoKinds: number;
  /** Mean splits (4) and trading numbers (4) of outer cells without guests, of hosts, and of guests. */
  free: number[];
  host: number[];
  guest: number[];
}

/** Points moved between two splits: half the sum of the differences. */
export function splitGap(w: SoftRoamWorld, a: number, b: number): number {
  let d = 0;
  for (let k = 0; k < 4; k++) d += Math.abs(w.job[a * 4 + k] - w.job[b * 4 + k]);
  return d / 2;
}
/** Points moved since the founders' even split. */
export function splitFromFounder(w: SoftRoamWorld, a: number): number {
  let d = 0;
  for (let k = 0; k < 4; k++) d += Math.abs(w.job[a * 4 + k] - 4);
  return d / 2;
}
/** The job with most points, -1 when two share the lead (a mixed cell). */
export function mainJob(w: SoftRoamWorld, a: number): number {
  let m = 0;
  for (let k = 1; k < 4; k++) if (w.job[a * 4 + k] > w.job[a * 4 + m]) m = k;
  for (let k = 0; k < 4; k++) if (k !== m && w.job[a * 4 + k] === w.job[a * 4 + m]) return -1;
  return m;
}
export const KEPT_STEPS = 1000;
export const LINE_PASSES = 5;
export const SPLIT_GAP = 6;
export const FOUNDER_GAP = 1;

export function innerCensus(w: SoftRoamWorld): InnerCensus {
  const zero = (): number[] => new Array<number>(8).fill(0);
  const out: InnerCensus = { cells: 0, outer: 0, hosts: 0, guests: 0, kept: 0, inherited: 0, divided: 0, twoKinds: 0, free: zero(), host: zero(), guest: zero() };
  let freeN = 0;
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c]) continue;
    out.cells++;
    const inside = w.hostOf[c] >= 0;
    const row = inside ? out.guest : w.guestN[c] > 0 ? out.host : out.free;
    for (let k = 0; k < 4; k++) { row[k] += w.job[c * 4 + k]; row[4 + k] += w.trait[c * 4 + k]; }
    if (inside) { out.guests++; continue; }
    out.outer++;
    if (w.guestN[c] === 0) { freeN++; continue; }
    out.hosts++;
    let kept = false;
    let inherited = false;
    let divided = false;
    let two = false;
    const lines: number[] = [];
    for (let g = w.gHead[c]; g >= 0; g = w.gNext[g]) {
      if (w.inBorn[g] || w.step - w.inSince[g] >= KEPT_STEPS) kept = true;
      if (w.passes[g] < LINE_PASSES) continue;
      inherited = true;
      for (const o of lines) if (mainJob(w, g) >= 0 && mainJob(w, o) >= 0 && mainJob(w, g) !== mainJob(w, o) && splitGap(w, g, o) >= SPLIT_GAP) two = true;
      lines.push(g);
      if (splitGap(w, c, g) >= SPLIT_GAP && splitFromFounder(w, c) >= FOUNDER_GAP && splitFromFounder(w, g) >= FOUNDER_GAP) divided = true;
    }
    if (kept) out.kept++;
    if (inherited) out.inherited++;
    if (divided) out.divided++;
    if (two) out.twoKinds++;
  }
  for (let k = 0; k < 8; k++) { out.free[k] /= freeN || 1; out.host[k] /= out.hosts || 1; out.guest[k] /= out.guests || 1; }
  return out;
}

/** The colour of a cell by its split: feed amber, light green, recover rose, swim blue, mixed by the square of the points so that a main job shows. */
export const JOB_COLOURS: readonly (readonly [number, number, number])[] = [[235, 170, 70], [90, 210, 90], [235, 90, 130], [90, 150, 245]];
export function splitColour(w: SoftRoamWorld, c: number): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  let s = 0;
  for (let k = 0; k < 4; k++) {
    const q = w.job[c * 4 + k] ** 2;
    r += q * JOB_COLOURS[k][0];
    g += q * JOB_COLOURS[k][1];
    b += q * JOB_COLOURS[k][2];
    s += q;
  }
  return [Math.round(r / s), Math.round(g / s), Math.round(b / s)];
}

/** Guests by main job: light, recover, and the rest. */
export function guestTrades(w: SoftRoamWorld): { light: number; recover: number; other: number } {
  const o = { light: 0, recover: 0, other: 0 };
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c] || w.hostOf[c] < 0) continue;
    const m = mainJob(w, c);
    if (m === J_LIGHT) o.light++;
    else if (m === J_RECOVER) o.recover++;
    else o.other++;
  }
  return o;
}

/**
 * What the bodies are made of. `mixed` counts outer cells in bodies of 4 or more in which each of two main jobs is held by a quarter of the cells or more, their splits
 * SPLIT_GAP points apart; `byRole` those of them whose main job is the commonest of their role in their body; `unlike` the bonds between a mother and a
 * daughter with different main jobs, of `links`; `jobs` outer cells by main job, the last for a tie.
 */
export function makeup(w: SoftRoamWorld): { outer: number; inBody: number; big: number; mixed: number; mixedBodies: number; byRole: number; links: number; unlike: number; largest: number; jobs: number[] } {
  const bodies = new Map<number, number[]>();
  const r = { outer: 0, inBody: 0, big: 0, mixed: 0, mixedBodies: 0, byRole: 0, links: 0, unlike: 0, largest: 0, jobs: [0, 0, 0, 0, 0] };
  for (let c = 0; c < w.cap; c++) {
    if (!w.alive[c] || w.hostOf[c] >= 0) continue;
    r.outer++;
    r.jobs[mainJob(w, c) < 0 ? 4 : mainJob(w, c)]++;
    const l = bodies.get(w.body[c]); if (l) l.push(c); else bodies.set(w.body[c], [c]);
    const m = w.mother[c];
    if (m >= 0 && mainJob(w, m) >= 0 && mainJob(w, c) >= 0) { r.links++; if (mainJob(w, m) !== mainJob(w, c)) r.unlike++; }
  }
  for (const l of bodies.values()) {
    r.largest = Math.max(r.largest, l.length);
    if (l.length > 1) r.inBody += l.length;
    if (l.length < 4) continue;
    r.big += l.length;
    const by = [0, 1, 2, 3].map((j) => l.filter((c) => mainJob(w, c) === j)).filter((x) => x.length * 4 >= l.length);
    if (by.length < 2 || !by.some((x, i) => by.slice(i + 1).some((y) => x.some((a) => y.some((b) => splitGap(w, a, b) >= SPLIT_GAP))))) continue;
    r.mixed += l.length; r.mixedBodies++;
    if (w.rolesOn) for (const role of [0, 1]) {
      const n = [0, 0, 0, 0, 0];
      for (const c of l) if (w.role[c] === role) n[mainJob(w, c) < 0 ? 4 : mainJob(w, c)]++;
      r.byRole += Math.max(...n.slice(0, 4));
    }
  }
  return r;
}
