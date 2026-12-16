import { edges, shift, link } from "./water.ts";
import {
  advance,
  triple,
  experiment,
  changeBridge,
  type World,
  type Event,
} from "./watch.ts";
import { stack, type Source } from "./source.ts";
import { RANGE, type Policy } from "./physics.ts";

export const END = 460;
export const same = (a: number[], b: number[]) =>
  a.length === b.length && a.every((k, i) => k === b[i]);
export function root(events: Event[], code: string) {
  const initial = stack(code).sort((a, b) => a - b);
  return events.find(
    (r) =>
      r.first === 0 &&
      r.last === 0 &&
      r.complete &&
      r.code === code &&
      same(r.edges, initial),
  );
}
export const children = (all: Event[], a: Event, code = a.code) =>
  all.filter((r) => r.parent === a.id && r.code === code);
export function editable(b: Event) {
  return (
    b.centre >= 0 &&
    same(
      stack("22", b.centre).sort((x, y) => x - y),
      b.edges,
    )
  );
}
export function route(all: Event[], code: string) {
  const a = root(all, code);
  const bs = a ? children(all, a) : [];
  const cs = a
    ? bs.flatMap((b) => children(all, b).filter((c) => triple(a, b, c)))
    : [];
  const fork = bs.some((b) =>
    bs.some(
      (d) =>
        b !== d &&
        !b.grains.some((g) => d.grains.includes(g)) &&
        !b.edges.some((k) => d.edges.includes(k)),
    ),
  );
  return { a, bs, cs, fork };
}
export interface Setup {
  seed: number;
  source: Source;
  policy: Policy;
  phase: number;
}
export function make({ seed, source, policy, phase }: Setup) {
  return experiment(seed, source, policy, phase);
}
export function to(w: World, t: number) {
  while (w.sea.t < t) advance(w);
  return w;
}
export type Mode = "untouched" | "muted" | "dispersed" | "edited";
export function intervene(w: World, b: Event, mode: Mode) {
  if (b.tick !== w.sea.t + 1 || !b.edges.every((k) => w.sea.voltage[k]))
    throw Error("Wrong intervention frame");
  if (mode === "edited" && !changeBridge(w, b.centre))
    throw Error("Cannot move bridge");
  return advance(
    w,
    mode === "muted" || mode === "dispersed"
      ? {
          bonds: new Set(b.edges),
          mode: mode === "muted" ? "silent" : "scatter",
        }
      : undefined,
  );
}
export function translate(list: number[], d: number) {
  return list
    .map((e) => {
      const { a, b } = edges[e];
      return link(shift(a, d, RANGE), shift(b, d, RANGE));
    })
    .sort((a, b) => a - b);
}
// This test ignores provenance. It checks complete physical discharges
// at the range of a packet, regardless of what originally excited them.
const allDirections = [0, 1, 2, 3, 4, 5];
export function follows(p: Event, q: Event, anyHeading = false) {
  return (
    p.complete &&
    q.complete &&
    p.edges.length === q.edges.length &&
    q.tick - p.tick > 44 &&
    q.tick - p.tick <= 210 &&
    q.first > p.tick &&
    !p.grains.some((g) => q.grains.includes(g)) &&
    (anyHeading ? allDirections : p.directions).some((d) =>
      same(translate(p.edges, d), q.edges),
    )
  );
}
export function findLoose(all: Event[], anyHeading = false) {
  const groups = all.filter((a) => a.complete && a.edges.length >= 3);
  const pairs: [Event, Event][] = [],
    triples: [Event, Event, Event][] = [];
  const past = new Map<number, Event[]>();
  for (let i = 0; i < groups.length; i++) {
    const b = groups[i];
    for (
      let j = i + 1;
      j < groups.length && groups[j].tick <= b.tick + 210;
      j++
    ) {
      const c = groups[j];
      if (!follows(b, c, anyHeading)) continue;
      pairs.push([b, c]);
      if (!past.has(c.id)) past.set(c.id, []);
      past.get(c.id)!.push(b);
      for (const a of past.get(b.id) ?? [])
        if (!c.grains.some((g) => a.grains.includes(g)))
          triples.push([a, b, c]);
    }
  }
  return {
    groups,
    pairs,
    triples,
    verified: triples.filter(([a, b, c]) => triple(a, b, c)),
  };
}
