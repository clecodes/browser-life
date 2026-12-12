import { arc, members, type Entry, type Grain, type Tank } from "./matter.ts";
import { tick } from "./kernel.ts";
import { DAY, H, TIDE } from "./water.ts";

export function census(s: Tank) {
  const seen = new Set<Grain>(),
    loops = new Set<Grain>();
  let groups = 0,
    largest: Grain[] = [],
    pairs = 0,
    old = 0,
    high = 0;
  const layers = [0, 0, 0];
  for (const p of s.grains) {
    layers[Math.floor((3 * p.y) / H)]++;
    if (!seen.has(p)) {
      const group = members(p);
      if (group.size > largest.length) largest = [...group];
      let rings = 0;
      for (const g of group) {
        if (seen.has(g)) continue;
        const a = arc(g);
        if (a[0].prev) {
          rings++;
          loops.add(a[0]);
        }
        for (const q of a) seen.add(q);
      }
      if (rings >= 2) {
        groups++;
        high += rings;
      }
    }
    if (p.joint?.a === p) {
      pairs++;
      if (s.tick - p.joint.at >= TIDE) old++;
    }
  }
  return { largest, loops, groups, pairs, old, high, layers };
}

// A short rolling history, plus one retained example. Branches are never
// allowed to replay through a manual change to the physics.
export interface Clip {
  start: Tank;
  center: { x: number; y: number; z: number };
  event: Entry;
  first: Set<number>;
  second: Set<number>;
}
export function film() {
  let frames: Tank[] = [];
  let latest: Clip | null = null;
  function reset() {
    frames = [];
    latest = null;
  }
  function advance(s: Tank) {
    if (!frames.length || s.tick % 40 === 0) {
      frames.push(structuredClone(s));
      if (frames.length > 4) frames.shift();
    }
    const before = s.counts.docks;
    tick(s);
    if (s.counts.docks === before) return;
    const event = s.log.find(
      (e) =>
        e.at === s.tick && e.kind === "dock" && Math.min(e.left, e.right) >= 6,
    );
    if (!event) return;
    // Prefer smaller joins for a readable close-up. Refresh after one day.
    const prev = latest?.event;
    if (
      prev &&
      event.at - prev.at < DAY &&
      event.left + event.right >= prev.left + prev.right
    )
      return;
    const one = s.grains.find((g) => g.id === event.a),
      two = s.grains.find((g) => g.id === event.b);
    if (!one || !two || !arc(one)[0].prev || !arc(two)[0].prev) return;
    // Reconstruct exact membership from the pre-contact state. Same-tick
    // events can change it, so only keep an unambiguous encounter.
    const start = frames.findLast((f) => f.tick <= event.at - 48) ?? frames[0];
    const justBefore = structuredClone(start);
    while (justBefore.tick < event.at - 1) tick(justBefore);
    const ids = (id: number) => {
      const p = justBefore.grains.find((q) => q.id === id);
      return new Set(p ? [...members(p)].map((q) => q.id) : []);
    };
    const first = ids(event.a),
      second = ids(event.b);
    if (
      first.size !== event.left ||
      second.size !== event.right ||
      first.has(event.b)
    )
      return;
    if (
      one.joint?.b !== two ||
      members(one).size !== first.size + second.size ||
      [...members(one)].some((p) => !first.has(p.id) && !second.has(p.id))
    )
      return;
    const center = {
      x: (one.x + two.x) / 2,
      y: (one.y + two.y) / 2,
      z: (one.z + two.z) / 2,
    };
    latest = { event, start, first, second, center };
  }
  return {
    advance,
    reset,
    get latest() {
      return latest;
    },
  };
}
export function replay(clip: Clip, at: number) {
  const state = structuredClone(clip.start);
  while (state.tick < at) tick(state);
  return state;
}

// Follow the initiating grain through splits and later joins. Keep the
// first frame at each new record, including a jump over several counts.
export function milestones(clip: Clip, end: number) {
  const s = replay(clip, clip.event.at);
  const anchor = s.grains.find((p) => p.id === clip.event.a)!;
  const marks: { at: number; rings: number }[] = [];
  let high = 0;
  while (s.tick <= end && s.grains.includes(anchor)) {
    const group = members(anchor);
    let rings = 0;
    for (const p of group) if (p.prev && arc(p)[0] === p) rings++;
    if (!marks.length || rings > high) {
      marks.push({ at: s.tick, rings });
      high = rings;
    }
    if (s.tick === end) break;
    tick(s);
  }
  return marks;
}
