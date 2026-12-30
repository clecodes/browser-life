/** Every plan between the founder brick and the arrowhead of seed 2 (docs/roam-roads-2026-12-28/NOTE.md). Types and pure helpers. */

/** Bits of a node's mask, lowest first, are the six edits in order of mode number: 0, 3, 7, 12, 14, 15. Mask 0 is the brick, 63 the arrowhead. */
export type Kind = 'brick' | 'arrowhead' | 'neither';
/** What one edit does to the body grown alone, in one background. */
export type Effect = 'silent' | 'reshapes' | 'breaks' | 'repairs';

export interface Edit {
  bit: number;
  mode: number;
  /** Wording from history.ts mutation(). */
  field: string;
  before: string;
  after: string;
  /** Plan entry in the brick, and in the arrowhead. */
  from: number;
  to: number;
  /** 1..6: when evolution made this edit. */
  evolved: number;
  /** Plan id in seed2.json that first carried it, and the step that plan first appeared. */
  planId: number;
  step: number;
  /** Over the 32 backgrounds this edit can be made in. */
  effects: Record<Effect, number>;
}

/** One working plan (planKey) grown alone. Many nodes can share one body. */
export interface Body {
  key: string;
  /** One plan with this working part (16 entries). */
  plan: number[];
  /** Rows joined by '/', '#' is a cell. */
  art: string;
  /** [x, y] from alone(), same pose as art. */
  cells: number[][];
  released: number;
  settled: boolean;
  capped: boolean;
  breeds: boolean;
  stops: boolean;
  viable: boolean;
  kind: Kind;
}

export interface Node {
  mask: number;
  /** How many of the six it carries (column on the map). */
  edits: number;
  /** The exact 16 entries. */
  plan: number[];
  /** Index into bodies. */
  body: number;
  /** Living-world evidence. null: not tested. exact false: a plan with the same working part was the one run. */
  world: { test: number; exact: boolean } | null;
}

export interface Edge { from: number; to: number; bit: number; effect: Effect }

export interface RoadCounts {
  total: number;
  /** Every intermediate viable. */
  clean: number;
  /** At least one intermediate in the valley. */
  crossing: number;
  /** depth[k]: orderings with k valley intermediates, k = 0..5. */
  depth: number[];
  /** longest[k]: orderings whose longest unbroken stay in the valley is k steps. */
  longest: number[];
}

export interface OutsideEdit { mode: number; field: string; before: string; after: string; value: number }
export interface DetourStep {
  /** Lattice edits carried so far. */
  mask: number;
  /** The one outside edit carried at this step, if any. */
  outside: OutsideEdit | null;
  body: number;
  move: 'start' | 'edit' | 'pick up' | 'drop';
  /** Which of the six, when move is 'edit'. */
  bit: number | null;
}
export interface Detour { steps: DetourStep[]; order: number[]; extra: number }

export interface WorldRun {
  seed: number; given: number; handed: number; start: number;
  /** Guest's share of living cells at the end. */
  share: number;
  /** Share in bodies overlapping the outline grown alone by more than three quarters. */
  shaped: number;
  cells: number; endBodies: number;
  /** Every 1,000 steps after handing stopped. */
  shares: number[];
}
export interface WorldTest {
  name: string;
  /** True for the brick handed to bricks: what luck alone does. */
  sham: boolean;
  /** Lattice node whose exact plan was run; null for a detour body. */
  mask: number | null;
  plan: number[];
  body: number;
  runs: WorldRun[];
}

export interface Roads {
  version: 1;
  made: string;
  source: { record: 'seed2.json'; brick: 1; arrowhead: 4682; maxBody: number };
  /** 6, by bit. */
  edits: Edit[];
  /** The lattice's bodies first, then detour bodies. */
  bodies: Body[];
  /** 64, index = mask. */
  nodes: Node[];
  /** 192, from < to. */
  edges: Edge[];
  evolved: { masks: number[]; planIds: number[] };
  roads: RoadCounts & { rule: string; everyRoadCrosses: boolean };
  ring: { plans: number; bodies: number; viable: number; sterile: number; neverStops: number; outlines: number };
  /** The 64 plans grown under growth seeds 1..seeds: how many changed outline, and how many changed viability. */
  orders: { seeds: number; varying: number; flips: number };
  /** `found` held under every seed in `orders`; `foundOneOrder` counts those viable under seed 1 alone. */
  detours: { found: number; foundOneOrder: number; needed: boolean; note: string; shown: Detour[] };
  worlds: {
    ran: string;
    dropped: string[];
    seeds: number[]; settle: number; handing: number; after: number; wallSeconds: number;
    /** The Setting passed to release(). */
    setting: unknown;
    tests: WorldTest[];
  };
}

export function bitsOf(mask: number): number[] {
  return [0, 1, 2, 3, 4, 5].filter(bit => mask & (1 << bit));
}

export function planAt(data: Pick<Roads, 'nodes' | 'edits'>, mask: number, outside?: OutsideEdit | null): number[] {
  const plan = data.nodes[0].plan.slice();
  for (const bit of bitsOf(mask)) plan[data.edits[bit].mode] = data.edits[bit].to;
  if (outside) plan[outside.mode] = outside.value;
  return plan;
}

/** Walks all 720 orderings of the six edits. `viable[mask]` is 64 long. */
export function countRoads(viable: readonly boolean[]): RoadCounts {
  const out: RoadCounts = { total: 0, clean: 0, crossing: 0, depth: [0, 0, 0, 0, 0, 0], longest: [0, 0, 0, 0, 0, 0] };
  const walk = (mask: number, depth: number, run: number, longest: number) => {
    if (mask === 63) {
      out.total++;
      out.depth[depth]++;
      out.longest[longest]++;
      if (depth) out.crossing++; else out.clean++;
      return;
    }
    for (let bit = 0; bit < 6; bit++) {
      if (mask & (1 << bit)) continue;
      const next = mask | (1 << bit);
      // The two ends are not intermediates.
      const bad = next !== 63 && !viable[next];
      const now = bad ? run + 1 : 0;
      walk(next, depth + (bad ? 1 : 0), now, Math.max(longest, now));
    }
  };
  walk(0, 0, 0, 0);
  return out;
}

export function inValley(data: Roads, mask: number): boolean {
  return !data.bodies[data.nodes[mask].body].viable;
}

export function evidence(data: Roads, mask: number): { alone: true; world: 'this plan' | 'same working plan' | 'not tested'; test: WorldTest | null } {
  const w = data.nodes[mask].world;
  const test = w ? data.worlds.tests[w.test] ?? null : null;
  return { alone: true, world: !w || !test ? 'not tested' : w.exact ? 'this plan' : 'same working plan', test };
}
