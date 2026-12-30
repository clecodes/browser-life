/**
 * Everything on the roads map that comes from growing plans alone (docs/roam-roads-2026-12-28/NOTE.md).
 *
 * Pure: the recorder (roads.ts) and experiments/test/roam-roads.test.ts both pass in seed2.json.
 */
import { ancestry, mutation, type Recording } from '../../../apps/lab/src/roam/history.ts';
import {
  bitsOf, countRoads, planAt,
  type Body, type Detour, type DetourStep, type Edge, type Edit, type Effect, type Node, type OutsideEdit, type Roads,
} from '../../../apps/lab/src/roam/roads.ts';
import { alone, art, type Cells, type Form, planKey, sameForm, type Setting } from '../climb/lib.ts';
import { neighbours } from './plans.ts';

export type Alone = Omit<Roads, 'made' | 'worlds'>;

const BRICK = 1, ARROWHEAD = 4682, MAX_BODY = 32, SHOWN = 6;
/** Growth seeds 1..ORDERS: each sets another order in which cells that are ready together divide (map.ts, 24 Dec). */
export const ORDERS = 30;
const GROW: Setting = { start: 'grown-blocks', overrides: { maxBody: MAX_BODY } };

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
/** True when exactly one of the three fields of one entry differs. */
export function oneField(a: readonly number[], b: readonly number[]): boolean {
  const at = a.flatMap((v, i) => (v === b[i] ? [] : [i]));
  if (at.length !== 1) return false;
  const x = a[at[0]] ^ b[at[0]];
  return [0xf, 0xf0, 0xf00].some((f) => (x & ~f) === 0);
}

interface Grown { id: number; key: string; plan: number[]; form: Form; art: string; breeds: boolean; stops: boolean; viable: boolean }

export function build(record: Recording): Alone {
  const brick = record.plans[BRICK].slice(2);
  const arrow = record.plans[ARROWHEAD].slice(2);
  const modes = brick.flatMap((v, i) => (v === arrow[i] ? [] : [i]));
  if (modes.length !== 6) throw new Error(`expected six differing entries, found ${modes.length}`);

  const cache = new Map<string, Grown>();
  const grow = (plan: readonly number[]): Grown => {
    const key = planKey(plan);
    let g = cache.get(key);
    if (!g) {
      const form = alone(GROW, plan);
      const breeds = form.released > 0, stops = form.settled && !form.capped;
      cache.set(key, (g = { id: cache.size, key, plan: [...plan], form, art: art(form.cells), breeds, stops, viable: breeds && stops }));
    }
    return g;
  };

  // The six edits, and evolution's order for them.
  const edits: Edit[] = modes.map((mode, bit) => {
    const only = brick.slice();
    only[mode] = arrow[mode];
    if (!oneField(brick, only)) throw new Error(`mode ${mode} differs in more than one field`);
    const m = mutation(brick, only);
    return { bit, mode, field: m.field, before: m.before, after: m.after, from: brick[mode], to: arrow[mode], evolved: 0, planId: 0, step: 0, effects: { silent: 0, reshapes: 0, breaks: 0, repairs: 0 } };
  });
  const base = { nodes: [{ plan: brick } as Node], edits };
  const plans = Array.from({ length: 64 }, (_, mask) => planAt(base, mask));
  if (!same(plans[63], arrow)) throw new Error('mask 63 is not the arrowhead');

  const planIds = ancestry(record, ARROWHEAD);
  const masks = planIds.map((id) => {
    const mask = plans.findIndex((p) => same(p, record.plans[id].slice(2)));
    if (mask < 0) throw new Error(`ancestor ${id} is not on the map`);
    return mask;
  });
  masks.slice(1).forEach((mask, i) => {
    const added = bitsOf(mask & ~masks[i]);
    if (added.length !== 1 || (masks[i] & ~mask) !== 0) throw new Error('evolution did not add one edit at a time');
    const e = edits[added[0]];
    e.evolved = i + 1;
    e.planId = planIds[i + 1];
    e.step = record.plans[planIds[i + 1]][1];
  });

  // The 64 plans.
  const bodies: Body[] = [];
  const bodyOf = new Map<number, number>();
  const brickCells: Cells = grow(brick).form.cells, arrowCells: Cells = grow(arrow).form.cells;
  const bodyIndex = (g: Grown): number => {
    let at = bodyOf.get(g.id);
    if (at === undefined) {
      bodyOf.set(g.id, (at = bodies.length));
      const f = g.form;
      bodies.push({
        key: g.key, plan: g.plan, art: g.art, cells: f.cells, released: f.released, settled: f.settled, capped: f.capped,
        breeds: g.breeds, stops: g.stops, viable: g.viable,
        kind: sameForm(f.cells, brickCells) ? 'brick' : sameForm(f.cells, arrowCells) ? 'arrowhead' : 'neither',
      });
    }
    return at;
  };
  const nodes: Node[] = plans.map((plan, mask) => ({ mask, edits: bitsOf(mask).length, plan, body: bodyIndex(grow(plan)), world: null }));
  const viable = nodes.map((n) => bodies[n.body].viable);

  const edges: Edge[] = [];
  for (let from = 0; from < 64; from++) for (let bit = 0; bit < 6; bit++) {
    if (from & (1 << bit)) continue;
    const to = from | (1 << bit);
    const effect: Effect = nodes[from].body === nodes[to].body ? 'silent' : viable[from] && !viable[to] ? 'breaks' : !viable[from] && viable[to] ? 'repairs' : 'reshapes';
    edges.push({ from, to, bit, effect });
    edits[bit].effects[effect]++;
  }

  // The 720 orderings.
  const orders: number[][] = [];
  const permute = (done: number[]) => {
    if (done.length === 6) { orders.push(done); return; }
    for (let b = 0; b < 6; b++) if (!done.includes(b)) permute([...done, b]);
  };
  permute([]);
  const crosses = (order: number[]) => {
    let mask = 0;
    return order.slice(0, 5).some((b) => !viable[(mask |= 1 << b)]);
  };
  const counts = countRoads(viable);
  const bit0 = modes.indexOf(0), bit15 = modes.indexOf(15);
  const ruled = bit0 >= 0 && bit15 >= 0 && orders.every((o) => crosses(o) === o.indexOf(bit15) < o.indexOf(bit0));
  const roads: Roads['roads'] = {
    ...counts,
    rule: ruled ? 'A road stays among bodies that breed and stop exactly when the mode 0 edit is made before the mode 15 edit.' : '',
    everyRoadCrosses: counts.clean === 0,
  };

  // One outside copy error on top of any of the 64.
  const lattice = new Set(plans.map((p) => p.join()));
  const outsidePlans = new Set<string>();
  const ringBodies = new Map<number, Grown>();
  for (const plan of plans) for (const q of neighbours(plan)) {
    const s = q.join();
    if (lattice.has(s) || outsidePlans.has(s)) continue;
    outsidePlans.add(s);
    const g = grow(q);
    ringBodies.set(g.id, g);
  }
  const ringList = [...ringBodies.values()];

  // The same plan under other orders of cell division. Seed 1 is what every body on the page is drawn with.
  const tried = new Map<string, Form>();
  const under = (g: Grown, seed: number): Form => {
    if (seed === 1) return g.form;
    const k = `${seed} ${g.id}`;
    let f = tried.get(k);
    if (!f) tried.set(k, (f = alone({ ...GROW, overrides: { ...GROW.overrides, seed } }, g.plan)));
    return f;
  };
  const viableUnder = (f: Form) => f.released > 0 && f.settled && !f.capped;
  const held = new Map<number, boolean>();
  const holds = (g: Grown): boolean => {
    let ok = held.get(g.id);
    if (ok === undefined) {
      ok = true;
      for (let seed = 1; ok && seed <= ORDERS; seed++) ok = viableUnder(under(g, seed));
      held.set(g.id, ok);
    }
    return ok;
  };
  const orderCheck: Roads['orders'] = { seeds: ORDERS, varying: 0, flips: 0 };
  for (const n of nodes) {
    const g = grow(n.plan);
    const forms = Array.from({ length: ORDERS }, (_, i) => under(g, i + 1));
    if (forms.some((f) => art(f.cells) !== g.art)) orderCheck.varying++;
    if (forms.some((f) => viableUnder(f) !== g.viable)) orderCheck.flips++;
  }
  const ring: Roads['ring'] = {
    plans: outsidePlans.size,
    bodies: ringList.length,
    viable: ringList.filter((g) => g.viable).length,
    sterile: ringList.filter((g) => !g.breeds).length,
    neverStops: ringList.filter((g) => g.breeds && !g.stops).length,
    outlines: new Set(ringList.filter((g) => g.viable).map((g) => g.art)).size,
  };

  /*
   * Longer roads. One outside edit (mode, value) is picked up after `up` of the six, carried across at least one of them,
   * and either dropped after `down` of them or overwritten by the real edit at its own mode. Only orderings whose direct
   * road crosses the valley, only bodies that breed and stop, every step one field.
   *
   * Choosing rule, fixed before any result was printed: fewest steps; then an outside edit that leaves the brick's outline
   * alone; then the smallest largest body; then lowest mode and value; then the earliest ordering and pick-up. Roads with
   * the same sequence of bodies count once. A condition added after review: every body must also breed and stop under
   * growth seeds 2..ORDERS, because four of the first six roads held a body that ran away under most of them. The borrowed
   * value stays fixed while carried; roads that change it on the way are not searched. One change after seeing the first list, which was one outside edit six times over
   * with the pick-up slid along: at most one road is now shown per outside edit (mode, value), and per run of distinct
   * outlines (repeats in a row written once).
   */
  const table = new Map<string, Grown>();
  const at = (mask: number, mode: number, value: number): Grown => {
    const k = `${mask} ${mode} ${value}`;
    let g = table.get(k);
    if (!g) {
      const p = plans[mask].slice();
      if (mode >= 0) p[mode] = value;
      table.set(k, (g = grow(p)));
    }
    return g;
  };
  const current = (mask: number, mode: number) => plans[mask][mode];
  const oneApart = (a: number, b: number) => a !== b && [0xf, 0xf0, 0xf00].some((f) => ((a ^ b) & ~f) === 0);
  const outside: { mode: number; value: number }[] = [];
  for (let mode = 0; mode < 16; mode++) {
    const values = new Set<number>();
    for (const b of [brick, arrow]) for (const q of neighbours(b)) if (q[mode] !== b[mode] && q[mode] !== brick[mode] && q[mode] !== arrow[mode]) values.add(q[mode]);
    for (const value of [...values].sort((a, b) => a - b)) outside.push({ mode, value });
  }
  const crossing = orders.filter(crosses);
  interface Found { rank: number[]; order: number[]; up: number; down: number; mode: number; value: number; over: boolean; grown: Grown[] }
  const found = new Map<string, Found>();
  const atOneOrder = new Set<string>();
  const less = (a: number[], b: number[]) => { const i = a.findIndex((v, k) => v !== b[k]); return i >= 0 && a[i] < b[i]; };
  crossing.forEach((order, o) => {
    const path = [0];
    for (const b of order) path.push(path[path.length - 1] | (1 << b));
    for (const { mode, value } of outside) {
      const own = order.findIndex((b) => edits[b].mode === mode);
      for (let up = 0; up < 6; up++) {
        if (!oneApart(current(path[up], mode), value)) continue;
        for (let down = up + 1; down <= 6; down++) {
          // The real edit at this mode comes while the outside value is carried: it overwrites it and the road goes on.
          const over = own >= 0 && own === down - 1 && own >= up;
          if (over && (own === up || !oneApart(value, edits[order[own]].to))) break;
          const grown: Grown[] = [];
          for (let k = 0; k <= up; k++) grown.push(at(path[k], -1, 0));
          grown.push(at(path[up], mode, value));
          for (let k = up + 1; k <= (over ? down - 1 : down); k++) grown.push(at(path[k], mode, value));
          grown.push(at(path[down], -1, 0));
          for (let k = down + 1; k <= 6; k++) grown.push(at(path[k], -1, 0));
          const key = grown.map((g) => g.id).join();
          const first = grown.every((g) => g.viable);
          if (first) atOneOrder.add(key);
          if (first && grown.every(holds)) {
            const rank = [grown.length, at(0, mode, value).art === grow(brick).art ? 0 : 1, Math.max(...grown.map((g) => g.form.cells.length)), mode, value, o, up, down];
            const was = found.get(key);
            if (!was || less(rank, was.rank)) found.set(key, { rank, order, up, down, mode, value, over, grown });
          }
          // Past its own mode the outside value is gone, so no later drop.
          if (own >= up && own === down - 1) break;
        }
      }
    }
  });

  const outlinesSeen = new Set<string>();
  const editsSeen = new Set<string>();
  const shown: Detour[] = [];
  for (const f of [...found.values()].sort((a, b) => (less(a.rank, b.rank) ? -1 : less(b.rank, a.rank) ? 1 : 0))) {
    if (shown.length === SHOWN) break;
    const outlines = f.grown.map((g) => g.art).filter((a, i, all) => a !== all[i - 1]).join(' ');
    const editKey = `${f.mode} ${f.value}`;
    if (outlinesSeen.has(outlines) || editsSeen.has(editKey)) continue;
    outlinesSeen.add(outlines);
    editsSeen.add(editKey);
    const before = plans[f.order.slice(0, f.up).reduce((m, b) => m | (1 << b), 0)];
    const after = before.slice();
    after[f.mode] = f.value;
    const m = mutation(before, after);
    const edit: OutsideEdit = { mode: f.mode, field: m.field, before: m.before, after: m.after, value: f.value };
    let mask = 0, carried: OutsideEdit | null = null, made = 0;
    const steps: DetourStep[] = [{ mask, outside: null, body: bodyIndex(f.grown[0]), move: 'start', bit: null }];
    const push = (move: DetourStep['move'], bit: number | null) => steps.push({ mask, outside: carried, body: bodyIndex(f.grown[steps.length]), move, bit });
    let picked = false, dropped = false;
    while (made < 6 || !dropped) {
      if (!picked && made === f.up) { picked = true; carried = edit; push('pick up', null); }
      else if (picked && !dropped && !f.over && made === f.down) { dropped = true; carried = null; push('drop', null); }
      else {
        const bit = f.order[made++];
        mask |= 1 << bit;
        if (f.over && made === f.down) { dropped = true; carried = null; }
        push('edit', bit);
      }
    }
    shown.push({ steps, order: f.order, extra: steps.length - 7 });
  }
  const needed = counts.clean === 0;
  const smallest = Math.min(...shown.flatMap((d) => d.steps.map((s) => bodies[s.body].cells.length)));
  const some = `${found.size.toLocaleString('en-US')} body sequences that borrow one outside value and keep it unchanged held under all ${ORDERS} division orders tried (${atOneOrder.size.toLocaleString('en-US')} with one order only); ${shown.length} are shown. Roads that change the borrowed value on the way were not searched. Viable does not mean ordinary-looking: the shown roads go down to ${smallest} cells.`;
  const note = shown.length === 0
    ? `No longer road with one unchanged outside value keeps every body breeding and stopping under all ${ORDERS} division orders.`
    : needed
      ? `Every direct road crosses the valley. These longer roads go round it. ${some}`
      : `No detour is needed: ${counts.clean} of the ${counts.total} direct roads never leave viable bodies. The longer roads below take some of the other orders round the valley. ${some}`;

  return {
    version: 1,
    source: { record: 'seed2.json', brick: 1, arrowhead: 4682, maxBody: MAX_BODY },
    edits, bodies, nodes, edges,
    evolved: { masks, planIds },
    roads, ring, orders: orderCheck,
    detours: { found: found.size, foundOneOrder: atOneOrder.size, needed, note, shown },
  };
}
