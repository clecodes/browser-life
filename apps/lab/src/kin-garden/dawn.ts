import { tankOf } from "../emergence/r10/arms.ts";
import { resumeTank, type State, type Tank } from "../emergence/r10/model.ts";
import { way } from "../emergence/r10/ways.ts";
import { DAY } from "../tidepool/water.ts";
import type { Recorder } from "./history.ts";

// One previously observed Kin history. Bump this key when changing rules or records.
export const seed = 1106;
export const edition = "narrow-1106-v1";
export const days = 10;

export function census(tank: Tank) {
  let hunters = 0, sippers = 0;
  for (const body of tank.bodies) {
    const diet = way(body);
    if (diet === 1) hunters++;
    if (diet === 3) sippers++;
  }
  return { day: tank.t / DAY, total: tank.bodies.length, hunters, sippers };
}
type Count = ReturnType<typeof census>;
export type Fate = {
  divisions: number;
  death?: "starved" | "eaten";
  descendants: number[];
};
export type Dawn = {
  edition: string;
  number: number;
  state: State;
  hash: string;
  counts: Count[];
  fates: Record<number, Fate>;
};

export function founders(): Dawn {
  const tank = tankOf(seed, "narrow");
  return { edition, number: 0, state: tank.state, hash: tank.hash(), counts: [census(tank)], fates: {} };
}

// JSON is used only for local server snapshots. Restore the typed water buffers.
export function encode(dawn: Dawn | State[]) {
  return JSON.stringify(dawn, (_, v) => v instanceof Int32Array ? Array.from(v) : v);
}
export function decode(json: string, number?: number): Dawn {
  const dawn: Dawn = JSON.parse(json);
  restoreWater(dawn.state);
  if (dawn.edition !== edition || (number !== undefined && number !== dawn.number) ||
      dawn.state.seed !== seed || dawn.state.t !== dawn.number * days * DAY ||
      resumeTank(dawn.state).hash() !== dawn.hash) throw Error("This dawn does not match the Kin record.");
  return dawn;
}

export function restoreWater(state: State) {
  const field = state.field;
  for (const key of Object.keys(field) as (keyof typeof field)[]) field[key] = new Int32Array(field[key]);
}

// Disjoint cohorts. Each newborn belongs to the nearest ancestor that was alive
// at the starting dawn. A child already present at that dawn has its own cohort.
export async function advance(from: Dawn, yieldFrame?: () => Promise<void>, record?: Recorder): Promise<Dawn> {
  const fates: Record<number, Fate> = {};
  const roots = new Map<number, number>();
  for (const b of from.state.bodies) {
    fates[b.id] = { divisions: 0, descendants: [] };
    roots.set(b.id, b.id);
  }
  const tank = resumeTank(structuredClone(from.state), {
    birth(parent, child) {
      record?.birth(parent, child);
      roots.set(child.id, roots.get(parent.id)!);
      if (fates[parent.id]) fates[parent.id].divisions++;
    },
    death(b, cause) {
      record?.death(b, cause, tank.t);
      if (fates[b.id]) fates[b.id].death = cause;
      roots.delete(b.id);
    },
    bite(b, _kind, _at, _amount, victim) {
      if (victim) record?.bite(b, victim, tank.t);
    },
  });
  const counts = [census(tank)];
  for (let d = 0; d < days; d++) {
    record?.frame(tank.state);
    for (let i = 0; i < DAY; i++) {
      tank.step();
      if (yieldFrame && i % 32 === 31) await yieldFrame();
    }
    tank.check();
    counts.push(census(tank));
  }
  for (const b of tank.bodies) {
    const root = roots.get(b.id)!;
    if (root !== b.id) fates[root].descendants.push(b.id);
  }
  return { edition, number: from.number + 1, state: tank.state, hash: tank.hash(), counts, fates };
}
