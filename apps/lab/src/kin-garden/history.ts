import type { Body, Genome, State } from "../emergence/r10/model.ts";
import { DAY } from "../tidepool/water.ts";

export const genes: Record<keyof Genome, string> = {
  mouth: "Mouth", adult: "Division size", pace: "Tail power", food: "Food steering",
  small: "Smaller fish", large: "Larger fish", up: "Upward steering", roam: "Roaming",
  mark: "Mark", share: "Birth share", mock: "Neutral trait",
};
export const keys = Object.keys(genes) as (keyof Genome)[];
export const changed = (a: Genome, b: Genome) => keys.filter(k => a[k] !== b[k]);
export const dayOf = (tick: number) => Math.ceil(tick / DAY);
export type Fish = Pick<Body, "id" | "parent" | "gen" | "born" | "founder"> & Genome;
export type Death = { tick: number; cause: "eaten" | "starved"; eater?: number };
export type Moment = { tick: number; focus: number; child?: number; victim?: number; text: string };
export type History = {
  births: Fish[];
  deaths: Record<number, Death>;
  moments: Moment[];
};

function fish(b: Body): Fish {
  const { id, parent, born, gen, founder } = b;
  const genome = {} as Genome;
  for (const k of keys) genome[k] = b[k];
  return { id, parent, born, gen, founder, ...genome };
}

// Record actual events at the model boundary. Keep only one highlight of
// each kind per interval, but preserve every edge and death for the tree.
export class Recorder {
  readonly history: History = { births: [], deaths: {}, moments: [] };
  readonly frames: State[] = [];
  private families = new Map<number, number>();
  private seen = new Set<string>();
  private eaters = new Map<number, number>();

  constructor(start: State) {
    for (const b of start.bodies) {
      if (!start.t) this.history.births.push(fish(b));
      this.count(b.founder, 1);
    }
  }

  private count(id: number, change: number) {
    const n = (this.families.get(id) ?? 0) + change;
    this.families.set(id, n);
    return n;
  }

  private highlight(kind: string, event: Moment) {
    if (this.seen.has(kind)) return;
    this.seen.add(kind);
    this.history.moments.push(event);
  }

  frame(state: State) {
    this.frames.push(structuredClone(state));
  }

  birth(parent: Body, b: Body) {
    this.history.births.push(fish(b));
    this.count(b.founder, 1);
    const key = changed(parent, b).find(k => k === "mouth" || k === "adult" || k === "pace");
    if (key) {
      this.highlight(key, { tick: b.born, focus: parent.id, child: b.id,
        text: `#${b.id} inherited a change in ${genes[key].toLowerCase()} · ${parent[key]} → ${b[key]}` });
    }
  }

  bite(b: Body, victim: Body, tick: number) {
    this.eaters.set(victim.id, b.id);
    if (victim.parent !== b.id) {
      this.highlight("hunt", { tick, focus: b.id, victim: victim.id, text: `#${b.id} swallowed #${victim.id}` });
    }
  }

  death(b: Body, cause: Death["cause"], tick: number) {
    this.history.deaths[b.id] = { tick, cause, eater: this.eaters.get(b.id) };
    this.eaters.delete(b.id);
    if (!this.count(b.founder, -1)) {
      this.highlight("end", { tick, focus: b.id, text: `Line ${b.founder} ended when #${b.id} ${cause === "starved" ? "starved" : "was swallowed"}` });
    }
  }
}

// Descendants are counted at the viewed dawn. Children born earlier than the
// selected interval remain in the tree, unlike the single-dawn tag cohorts.
export function familyTree(parts: History[], living: Body[]) {
  const fish = new Map<number, Fish>();
  const deaths = new Map<number, Death>();
  const children = new Map<number, Fish[]>();
  const survivors = new Map(living.map(b => [b.id, b]));
  for (const part of parts) {
    for (const b of part.births) {
      fish.set(b.id, b);
      if (!children.has(b.parent)) children.set(b.parent, []);
      children.get(b.parent)!.push(b);
    }
    for (const [id, death] of Object.entries(part.deaths)) deaths.set(Number(id), death);
  }
  const descendants = new Map<number, number>();
  for (const b of Array.from(fish.values()).reverse()) {
    const n = (descendants.get(b.id) ?? 0) + Number(survivors.has(b.id));
    descendants.set(b.parent, (descendants.get(b.parent) ?? 0) + n);
  }
  function path(id: number) {
    const line: Fish[] = [];
    for (let b = fish.get(id); b; b = fish.get(b.parent)) line.push(b);
    return line.reverse();
  }
  return { fish, deaths, children, survivors, descendants, path };
}
export type Tree = ReturnType<typeof familyTree>;

// Sample the strict descendants at the end of each day. Birth and death
// deltas on the same day cancel, but the individual still belongs to the
// branch and can be its last member. Include the ancestor in that last check.
export function branchHistory(tree: Tree, id: number, throughDay: number) {
  const root = tree.fish.get(id)!;
  const start = Math.max(0, dayOf(root.born) - 1);
  const counts = new Array<number>(throughDay - start + 1).fill(0);
  let last = root;
  let youngest: Fish | undefined;
  const stack = [...(tree.children.get(id) ?? [])];
  while (stack.length) {
    const b = stack.pop()!;
    stack.push(...tree.children.get(b.id) ?? []);
    counts[dayOf(b.born) - start]++;
    const death = tree.deaths.get(b.id);
    if (death) {
      counts[dayOf(death.tick) - start]--;
      // On a tie, offer the descendant's replay alongside the root's death.
      if (death.tick >= (tree.deaths.get(last.id)?.tick ?? 0)) last = b;
    } else if (!youngest || b.born > youngest.born) youngest = b;
  }
  let peak = 0;
  for (let i = 1; i < counts.length; i++) {
    counts[i] += counts[i - 1];
    if (counts[i] > counts[peak]) peak = i;
  }
  const ended = !youngest && tree.deaths.has(id) ? last : undefined;
  return { start, counts, peak, youngest, ended };
}
