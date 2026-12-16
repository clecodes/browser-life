import { world } from "../../dividend/world.ts";
import {
  propagate,
  water,
  tick,
  type Water,
  type Pulse,
} from "../../wake/physics.ts";
import { observe } from "../../wake/watch.ts";
import { audit } from "../../wake/audit.ts";
import { key, edges } from "../../wake/water.ts";
import type { Spec, Sim } from "../measure.ts";

export const short = (s: Water, wave: Map<number, Pulse>) =>
  propagate(s, wave, 1);
export function shuffled(s: Water, wave: Map<number, Pulse>) {
  const limited = new Map(wave),
    initial = new Set(wave.keys());
  short(s, limited);
  propagate(s, wave);
  const rank = (k: number) => key(s.seed, s.t, 1090000 + k);
  const list = [...wave.keys()]
    .filter((k) => !initial.has(k))
    .sort((a, b) => rank(a) - rank(b) || a - b);
  for (const e of list.slice(limited.size - initial.size)) wave.delete(e);
  if (wave.size !== limited.size) throw Error("Mismatched wave");
}
export function loose(seed: number, end = 9600): Sim {
  const w = observe(water(seed));
  // Census and viewer require bond identity, not Wake's expensive retrospective
  // search for whole discharge histories. No observation feeds the solver.
  return {
    w,
    end,
    step() {
      const s = w.sea,
        log = tick(s);
      for (const e of log.broken) w.bonds.delete(e);
      for (const f of log.flashes) w.bonds.delete(f.e);
      for (const e of log.joined) {
        const { a, b } = edges[e];
        w.bonds.set(e, { born: s.t, parent: 0, u: s.grain[a], v: s.grain[b] });
      }
      return log;
    },
    check() {
      audit(w.sea);
      if (w.sea.bonded.size !== w.bonds.size) throw Error("Missing bond");
    },
  };
}
export function seeded(seed: number): Sim {
  const g = world({ seed, mode: "open", route: "contact" });
  return {
    w: g.tank.w,
    end: 2400,
    step() {
      g.step();
      return g.tide.lastChange!;
    },
    check() {
      g.tank.check();
    },
  };
}
export const spec: Spec = {
  name: "Reach",
  question: "Can a shorter flash leave a foundation for new construction?",
  arms: ["short", "full", "shuffled", "wildShort", "wildFull", "wildShuffled"],
  contrasts: [
    ["short", "full"],
    ["short", "shuffled"],
    ["wildShort", "wildFull"],
    ["wildShort", "wildShuffled"],
  ],
  first: 22001,
  n: 32,
  create(seed, arm) {
    const sim = arm.startsWith("wild") ? loose(seed) : seeded(seed);
    const name = arm.toLowerCase();
    sim.w.sea.waveLaw = name.endsWith("short")
      ? short
      : name.endsWith("shuffled")
        ? shuffled
        : undefined;
    return sim;
  },
};
