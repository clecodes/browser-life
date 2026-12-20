import { pool, type Event } from "./pool";
import { dusk, inGrove, stripSide } from "./meadow";
import { DAY } from "../tidepool/water";

export type View = "retain" | "release" | "left" | "right";
export const isView = (s: string | null): s is View =>
  s === "retain" || s === "release" || s === "left" || s === "right";

type Mark = { x: number; y: number; tick: number };

// Both worlds run independently, including when hidden. Store the birthplace,
// since the cell can leave the patch before producing a bud of its own.
function run(seed: number, variant: View, observe: Event) {
  const shift = variant === "left" ? -480 : variant === "right" ? 480 : 0;
  const births: Mark[] = [];
  const waiting = new Map<number, Mark>();
  const counts = [0, 0];
  const record: Event = (action, a, tick, b, v) => {
    observe(action, a, tick, b, v);
    if (action !== "birth" || !b) return;
    if (!shift) {
      if (tick > dusk && inGrove(b)) births.push({ x: b.x, y: b.y, tick });
      return;
    }
    if (tick <= 16 * DAY) return;
    const parent = waiting.get(a.id);
    if (parent) {
      if (tick <= parent.tick + 2 * DAY) {
        counts[stripSide(parent)]++;
        births.push({ ...parent, tick });
      }
      waiting.delete(a.id);
    }
    if (tick <= 22 * DAY && stripSide(b) >= 0)
      waiting.set(b.id, { x: b.x, y: b.y, tick });
  };
  const tank = pool(
    61,
    seed,
    "live",
    record,
    false,
    false,
    false,
    false,
    Infinity,
    shift
      ? { shift }
      : {
          darkAfter: dusk,
          releaseAfter: variant === "release" ? dusk : Infinity,
        },
  );
  return { tank, variant, shift, births, counts };
}

export function compare(seed: number, view: View, observe: Event) {
  const moved = view === "left" || view === "right";
  const first = run(seed, moved ? "left" : "retain", observe);
  const second = run(seed, moved ? "right" : "release", observe);
  return {
    moved,
    first,
    second,
    active: view === first.variant ? first : second,
    from: moved ? 16 * DAY : dusk,
    end: moved ? 24 * DAY : dusk + DAY,
  };
}
