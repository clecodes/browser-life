// Identify two disconnected cyclic graphs immediately before a paid link.
import { Tank, sentOn } from "../../apps/lab/src/confluence/tank.ts";
import { edges, points, other } from "../../apps/lab/src/wake/water.ts";
import { same, translate } from "../../apps/lab/src/wake/measure.ts";
import type { Event } from "../../apps/lab/src/wake/watch.ts";

function trial(seed: number, mode: "on" | "off") {
  const r = new Tank({ seed, perLayer: 0, mutate: true, mode });
  let independent = 0,
    twoCycles = 0,
    twoRings = 0;
  const s = r.w.sea;
  const routes = new Map<number, number[]>();
  for (let t = 0; t < 6000; t++) {
    const start = r.connections.length;
    const prior = r.w.records.length;
    r.step();
    for (let j = prior; j < r.w.records.length; j++) {
      const e = r.w.records[j];
      if (e.complete && e.edges.length >= 3)
        routes.set(
          e.id,
          e.directions.filter((d) =>
            e.edges.every(sentOn(r.film.lastChange!, d)),
          ),
        );
    }
    if (r.connections.length === start) continue;
    const now = r.connections.slice(start);
    const pending = new Set(now.map((x) => x.edge));
    const graph = (i: number) => {
      const sites = new Set([i]),
        bonds = new Set<number>();
      for (const p of sites)
        for (const k of points[p].edges) {
          if (!s.voltage[k] || pending.has(k)) continue;
          sites.add(other(k, p));
          bonds.add(k);
        }
      return {
        sites,
        cyclic: bonds.size >= sites.size,
        ring:
          sites.size === 6 &&
          bonds.size === 6 &&
          [...bonds].every((k) => edges[k].axis !== 3) &&
          [...sites].every(
            (p) => points[p].edges.filter((k) => bonds.has(k)).length === 2,
          ),
      };
    };
    for (const o of now) {
      const { a, b } = edges[o.edge];
      const l = graph(a),
        h = graph(b);
      pending.delete(o.edge);
      if (l.sites.has(b)) continue;
      independent++;
      if (l.cyclic && h.cyclic) twoCycles++;
      if (l.ring && h.ring) twoRings++;
    }
  }
  r.check();
  const map = new Map(r.w.records.map((e) => [e.id, e]));
  const exact = (p: Event, e: Event) =>
    routes.get(p.id)?.some((d) => same(translate(p.edges, d), e.edges));
  let pairs = 0,
    triples = 0,
    maxLinks = 0,
    cyclicTriples = 0;
  for (const c of r.w.records) {
    if (!c.complete || c.edges.length < 3) continue;
    const b = map.get(c.parent);
    if (!b || !exact(b, c)) continue;
    pairs++;
    const a = map.get(b.parent);
    if (!a || !exact(a, b) || a.grains.some((g) => c.grains.includes(g)))
      continue;
    triples++;
    if (c.cycles) cyclicTriples++;
    maxLinks = Math.max(maxLinks, c.edges.length);
  }
  return {
    offers: r.connections.length,
    independent,
    twoCycles,
    twoRings,
    pairs,
    triples,
    cyclicTriples,
    maxLinks,
  };
}
for (let seed = +Deno.args[0]; seed <= +Deno.args[1]; seed++)
  console.log(
    JSON.stringify({ seed, on: trial(seed, "on"), off: trial(seed, "off") }),
  );
