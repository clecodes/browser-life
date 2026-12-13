import { Tank } from "../../apps/lab/src/confluence/tank.ts";
import { END, MIX, type Trial } from "../../apps/lab/src/confluence/start.ts";
import { measure } from "./survey.ts";

export function challenge(seed: number, changes: Partial<Trial>, prune = true) {
  const r = new Tank({
    seed,
    start: "none",
    stormNoise: true,
    mode: "early",
    ...changes,
  });
  if (r.founders.some((f) => f.edges.some((e) => r.film.bit[e])))
    throw Error("Adhesive founder");
  r.run(MIX);
  const flips = r.film.mutations;
  if (r.connections.some((c) => c.separate && !c.mutant))
    throw Error("Unmarked contact between inert founders");
  r.run(END, prune);
  r.check();
  if (r.film.mutations !== flips || r.connections.some((c) => c.tick > MIX))
    throw Error("Post-storm change");
  const {
    c,
    represented,
    strict,
    meet,
    paidA,
    exactB,
    exactC,
    exactRims,
    bitsC,
  } = measure(r);
  const variants = r.motifs.filter(
    (m) =>
      m.stage === 2 &&
      m.joined &&
      m.exact &&
      m.inherited.some((v) => m.parent!.inherited.includes(v)),
  );
  const verified = new Set(
    variants
      .filter((m) =>
        variants.some((n) => m.id !== n.id && m.event.id === n.event.id),
      )
      .map((m) => m.event.id),
  );
  const donors = [...verified].filter((id) => {
    const rims = variants.filter((m) => m.event.id === id);
    const root = rims[0].parent!.parent!.event.id;
    const offers = r.acquisitions.get(root) ?? [];
    return offers.some((o) =>
      o.pair.every((i, j) => {
        const m = rims.find((v) => v.id === i),
          v = o.donors[j];
        return (
          m &&
          v > 0 &&
          m.inherited.includes(v) &&
          m.parent!.inherited.includes(v)
        );
      }),
    );
  });
  return {
    donors: donors.length,
    flips,
    meet,
    paidA,
    exactB,
    exactC,
    exactRims,
    c,
    strict,
    represented,
    bitsC,
    withBoth: verified.size,
    ticks: [...verified].map(
      (id) => r.w.records.find((e) => e.id === id)!.tick,
    ),
  };
}
if (import.meta.main)
  for (let seed = +Deno.args[0]; seed <= +Deno.args[1]; seed++) {
    console.log(
      JSON.stringify({
        seed,
        on: challenge(seed, {}),
        off: challenge(seed, { mode: "off" }),
        inert: challenge(seed, { mode: "earlyInert" }),
        reset: challenge(seed, { redraw: true }),
        quiet: challenge(seed, { stormNoise: false }),
      }),
    );
  }
