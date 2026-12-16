import { Tank, type Motif } from "../../apps/lab/src/confluence/tank.ts";
import { END, MIX, type Trial } from "../../apps/lab/src/confluence/start.ts";
type Options = Omit<Trial, "seed">;
const mix: Options = { start: "mixed", mutate: true };
export const arms: Record<string, Options> = {
  on: {},
  off: { mode: "off" },
  inert: { mode: "inert" },
  early: { mode: "early" },
  once: { mode: "once" },
  sham: { mode: "sham" },
  pin: { mode: "pin" },
  mix,
  neutral: { ...mix, mode: "off" },
  reset: { start: "mixed", redraw: true },
  noSplit: { noSplit: true },
  noSplitOff: { noSplit: true, mode: "off" },
  calm: { hazard: 0 },
  calmOff: { hazard: 0, mode: "off" },
  hard: { q: 72 },
  hardOff: { q: 72, mode: "off" },
  still: { still: true },
  noFilm: { noFilm: true },
  noFilmOff: { noFilm: true, mode: "off" },
  zero: { start: "none", mutate: true },
};
const distinct = (a: Motif[]) => new Set(a.map((m) => m.event.id)).size;
const total = (a: number[]) => a.reduce((x, y) => x + y, 0);
export function measure(r: Tank) {
  const a = r.motifs.filter((m) => m.stage === 0),
    b = r.motifs.filter((m) => m.stage === 1),
    c = r.motifs.filter((m) => m.stage === 2);
  const joined = (rows: Motif[]) => rows.filter((m) => m.joined && m.exact);
  const first = r.connections[0];
  const early = r.connections.filter((x) => x.tick <= MIX);
  const meetings = early.filter((x) => x.separate);
  const pair = first?.separate ? first.pair : [];
  const on = (rows: Motif[]) => rows.filter((m) => r.founders[m.id].bit).length;
  const changes = (rows: Motif[]) => total(rows.map((m) => m.variants.length));
  const bits = (rows: Motif[]) => total(rows.map((m) => m.bits));
  const exact = joined(c);
  const size = (rows: Motif[]) =>
    Math.max(
      0,
      ...rows.map((m) => rows.filter((n) => m.event.id === n.event.id).length),
    );
  return {
    a: a.length,
    b: b.length,
    c: c.length,
    distinct: distinct(c),
    represented: new Set(c.map((m) => m.id)).size,
    strict: c.filter((m) => m.strict).length,
    sampled: c.filter((m) => m.sampled).length,
    paidA: distinct(joined(a)),
    exactB: distinct(joined(b)),
    exactC: distinct(exact),
    exactRims: exact.length,
    largest: size(exact),
    time: first?.separate ? first.tick : 0,
    pair,
    ports: r.film.contacts,
    ready: r.film.ready,
    offers: early.length,
    meet: meetings.length,
    handoffs: a.filter((m) => m.joined).map((m) => m.id),
    cMut: c.filter((m) => m.variants.length).length,
    retained: c.filter((m) => m.inherited.length > 0).length,
    hits: c.map((m) => m.id),
    joint:
      pair.length === 2 &&
      c.some(
        (m) =>
          m.id === pair[0] &&
          c.some((n) => n.event.id === m.event.id && n.id === pair[1]),
      ),
    aOn: on(a),
    bOn: on(b),
    cOn: on(c),
    bitsB: bits(b),
    bitsC: bits(c),
    variantsB: changes(b),
    variantsC: changes(c),
    copied: total(c.map((m) => m.inherited.length)),
    contested: r.contested,
  };
}

export function run(seed: number, name: string, prune = true, until = END) {
  const r = new Tank({ seed, ...arms[name] }).run(until, prune);
  r.check();
  return measure(r);
}
if (import.meta.main) {
  const [lo, hi, ...subset] = Deno.args;
  for (let seed = +lo; seed <= +hi; seed++) {
    const names = subset.length ? subset : Object.keys(arms);
    const runs: Record<string, ReturnType<typeof measure>> = {};
    for (const name of names) {
      if (!Object.hasOwn(arms, name)) throw Error("Unknown arm");
      runs[name] = run(seed, name);
    }
    console.log(JSON.stringify({ seed, runs }));
  }
}
