/** The pure parts of /roam/roads/: where nodes sit, how roads are walked and addressed, and what each label says. */
import { bitsOf, evidence, inValley, type Body, type Effect, type Roads, type WorldTest } from './roads.ts';

export type WorldEvidence = ReturnType<typeof evidence>['world'];

/** Node centres as shares of the map, by mask: one column per number of edits; viable plans above, look-alikes together. */
export function layout(data: Roads): { x: number; y: number }[] {
  const at: { x: number; y: number }[] = [];
  for (let col = 0; col <= 6; col++) {
    const column = data.nodes.filter(n => n.edits === col).sort((a, b) =>
      Number(inValley(data, a.mask)) - Number(inValley(data, b.mask)) || a.body - b.body || a.mask - b.mask);
    column.forEach((n, row) => { at[n.mask] = { x: (col + 0.5) / 7, y: (row + 0.5) / column.length }; });
  }
  return at;
}

/** A road is the edits in the order made; `at` is how many of them the selected plan carries. */
export interface State {
  order: number[]; at: number; detour: number | null;
  /** The last step was an undo: we came from the plan one further along the road. */
  back?: boolean;
}

/** Take one edit back out of the plan `mask`. It stays next on the road, so the step shown is the removal. */
export function undo(state: State, mask: number, bit: number): State {
  const kept = walkTo(state.detour === null ? state.order.slice(0, state.at) : [], mask & ~(1 << bit));
  return { order: [...kept, bit], at: kept.length, detour: null, back: true };
}

export const START: State = { order: [], at: 0, detour: null };

export function maskOf(order: readonly number[], at = order.length): number {
  return order.slice(0, at).reduce((mask, bit) => mask | (1 << bit), 0);
}

/** The road from `order` to the plan `mask`: what both share stays in order, what is missing is added at the end. */
export function walkTo(order: readonly number[], mask: number): number[] {
  const kept = order.filter(bit => mask & (1 << bit));
  return [...kept, ...bitsOf(mask).filter(bit => !kept.includes(bit))];
}

/** Choose a node: stay on the road if it is on it, else walk there from where we are. */
export function choose(state: State, mask: number): State {
  if (state.detour === null) {
    for (let at = 0; at <= state.order.length; at++) if (maskOf(state.order, at) === mask) return { order: state.order, at, detour: null };
  }
  const order = walkTo(state.detour === null ? state.order.slice(0, state.at) : [], mask);
  return { order, at: order.length, detour: null };
}

export function parseHash(hash: string, data: Roads): State {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const whole = (name: string) => {
    const raw = q.get(name);
    return raw && /^\d+$/.test(raw) ? Number(raw) : null;
  };
  const detour = whole('detour');
  const row = detour !== null ? data.detours.shown[detour] : undefined;
  const order = row ? [] : [...new Set((q.get('road') ?? '').split('.').filter(s => /^[0-5]$/.test(s)).map(Number))];
  const length = row ? row.steps.length - 1 : order.length;
  const at = whole('at');
  const state: State = { order, at: at !== null && at <= length ? at : length, detour: row ? detour : null };
  if (!row && q.get('undo') === '1' && state.at < length) state.back = true;
  return state;
}

export function formatHash(state: State): string {
  if (state.detour !== null) return '#detour=' + state.detour + '&at=' + state.at;
  if (!state.order.length) return '';
  return '#road=' + state.order.join('.') + '&at=' + state.at + (state.back ? '&undo=1' : '');
}

/** Evolution's order of the six edits, from the plans it passed through. */
export function evolvedOrder(data: Roads): number[] {
  return data.evolved.masks.slice(1).map((mask, i) => Math.log2(mask ^ data.evolved.masks[i]));
}

/** The road that stays longest among plans that are not viable: the first one found with the most of them. */
export function valleyRoad(data: Roads): number[] | null {
  let best: number[] | null = null;
  let most = 0;
  const walk = (order: number[], mask: number, bad: number) => {
    if (order.length === 6) {
      if (bad > most) { most = bad; best = order; }
      return;
    }
    for (let bit = 0; bit < 6; bit++) {
      const next = mask | (1 << bit);
      if (next !== mask) walk([...order, bit], next, bad + (next !== 63 && inValley(data, next) ? 1 : 0));
    }
  };
  walk([], 0, 0);
  return best;
}

export function trouble(body: Body): 'fine' | 'runaway' | 'sterile' {
  return body.viable ? 'fine' : body.stops ? 'sterile' : 'runaway';
}

export function aloneLabel(body: Body, maxBody: number): string {
  if (body.viable) return 'Grown alone: breeds, stops at ' + body.cells.length + ' cells';
  if (!body.stops) return 'Grown alone: never stops by itself' + (body.breeds ? '' : ', and cannot breed')
    + ' (still growing at our ' + maxBody + '-cell limit)';
  return 'Grown alone: cannot breed, stops at ' + body.cells.length + ' cells';
}

export function worldLabel(world: WorldEvidence): string {
  if (world === 'this plan') return 'Tested in a living world: this plan';
  if (world === 'same working plan') return 'Tested in a living world: a plan with the same working part';
  return 'Not tested in a living world';
}

/** Living-world evidence for any plan, on the map or off it. */
export function worldFor(data: Roads, plan: readonly number[], body: number, mask: number | null): { world: WorldEvidence; test: WorldTest | null } {
  if (mask !== null) return evidence(data, mask);
  const exact = data.worlds.tests.find(t => t.plan.join() === plan.join());
  if (exact) return { world: 'this plan', test: exact };
  const same = data.worlds.tests.find(t => t.body === body);
  return same ? { world: 'same working plan', test: same } : { world: 'not tested', test: null };
}

/** What a step from one body to the next did, told in the direction walked. */
export function stepWords(data: Roads, from: number, to: number): { effect: Effect; words: string } {
  const a = data.bodies[from], b = data.bodies[to];
  if (from === to) return { effect: 'silent', words: 'Nothing changes here. Same working plan, same body.' };
  if (a.viable && !b.viable) {
    return { effect: 'breaks', words: b.stops ? 'Into the valley: this body cannot breed.' : 'Into the valley: this body never stops growing by itself.' };
  }
  if (!a.viable && b.viable) return { effect: 'repairs', words: 'Out of the valley: this body breeds and stops again.' };
  const same = a.art === b.art;
  return {
    effect: 'reshapes',
    words: (same ? 'The working plan changes but the outline does not.' : 'The outline changes.') + (b.viable ? '' : ' Still in the valley.'),
  };
}

/** The mask of every plan along a road, from the brick. */
export function roadMasks(order: readonly number[]): number[] {
  return Array.from({ length: order.length + 1 }, (_, at) => maskOf(order, at));
}

/** One sentence on whether the road walked so far stayed viable. */
export function roadLine(data: Roads, bodies: readonly number[]): string {
  const bad = bodies.filter(body => !data.bodies[body].viable).length;
  if (bodies.length === 1) return 'At the brick. No steps taken yet.';
  const steps = bodies.length - 1;
  const n = steps + (steps === 1 ? ' step' : ' steps');
  return bad === 0 ? n + '. Viable all the way, grown alone.' : n + '. ' + bad + (bad === 1 ? ' plan' : ' plans') + ' on the way fell in the valley.';
}
