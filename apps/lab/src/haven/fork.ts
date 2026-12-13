import { Tank, Founder } from "./tank.ts";
import { Lee, WaterEffects, junctions, channel } from "./lee.ts";
import type { Event } from "../wake/watch.ts";
// Clone state and preserve shared references (in particular the medium's
// Water and Lee). No re-roll, recomputation of the prefix or new launch.
export function copy(t: Tank): Tank {
  const clone = structuredClone(t);
  Object.setPrototypeOf(clone, Tank.prototype);
  Object.setPrototypeOf(clone.effects, WaterEffects.prototype);
  Object.setPrototypeOf(clone.bed, Lee.prototype);
  if (clone.effects.preserved)
    Object.setPrototypeOf(clone.effects.preserved.intact, Lee.prototype);
  for (const f of clone.writers) Object.setPrototypeOf(f, Founder.prototype);
  return clone;
}
export function intervene(
  t: Tank,
  e: Event,
  move = false,
  mask: number = channel.all,
) {
  if (!e.complete || e.tick !== t.w.sea.t) throw Error("Wrong branch point");
  if (mask !== channel.all) {
    const intact = structuredClone(t.bed);
    Object.setPrototypeOf(intact, Lee.prototype);
    t.effects.preserved = { intact, mask };
  }
  return t.bed.erase(new Set(junctions(e.edges)), e.last, move);
}
