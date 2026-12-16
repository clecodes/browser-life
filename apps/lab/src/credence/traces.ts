import { id } from "../imprint/study.ts";
import { cap, update, type Lesson, type TrustStudy } from "./trust.ts";
import { row } from "../undertow/tide.ts";

// Follow addresses only for the lifetime of the actual bond. Retrospective
// sampling requires all six unique winners and disjoint parent/child grains.
export function traces(run: TrustStudy) {
  const t = run.tide;
  const births = new Map(t.transfers.map((b) => [id(b.edge, b.tick), b]));
  const samples = new Map<number, Lesson[]>();
  for (const p of t.lessons) {
    const k = id(p.edge, p.born);
    if (!samples.has(k)) samples.set(k, []);
    samples.get(k)!.push(p);
  }
  return run.rims.flatMap((child) => {
    const parent = child.parent;
    if (!child.strict || !parent) return [];
    return child.links.flatMap((edge) => {
      const born = run.emitted.get(id(edge, child.event.tick));
      if (born === undefined) return [];
      const k = id(edge, born),
        b = births.get(k);
      if (
        !b ||
        b.source !== parent.event.id ||
        !parent.links.includes(b.parent) ||
        !b.weight ||
        b.launch !== parent.event.tick
      )
        return [];
      const obs =
        samples
          .get(id(b.parent, b.parentBorn))
          ?.filter((p) => p.learned && p.tick <= b.launch) ?? [];
      const readings = samples.get(k) ?? [],
        initial = readings[0],
        lessons = readings.filter((p) => p.learned);
      if (
        !initial ||
        initial.age !== 1 ||
        !obs.length ||
        !lessons.length ||
        obs.at(-1)!.after !== b.weight
      )
        return [];
      const bids = t.bids.filter((v) => v.edge === edge && v.born === born);
      return [
        {
          parent,
          child,
          b,
          obs,
          lessons,
          initial,
          bids,
          bid: bids.find((v) => v.choice !== v.localChoice),
        },
      ];
    });
  });
}
export type Trace = ReturnType<typeof traces>[number];
export const evidence = (p: Lesson) => (p.colour === p.rough ? 1 : -1);

// Same realised observations as the selected link, using a different rule.
// Stopping strictly before the vote prevents same-tick feedback leakage.
export function alternative(path: Trace, code: number, tick: number) {
  let weight = cap(code, path.b.weight),
    sample = 0;
  for (const p of path.lessons) {
    if (p.tick >= tick) break;
    weight = update(code, weight, evidence(p), ++sample);
  }
  const v = path.bids.find((x) => x.tick === tick);
  if (!v) return { weight };
  const high = weight === 0 ? v.zero : weight > 0 ? v.colour : !v.colour;
  return { weight, choice: row(path.b.code, high) & 1 };
}
