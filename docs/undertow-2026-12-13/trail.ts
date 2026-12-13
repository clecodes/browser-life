import {
  measure,
  Study,
  witnessed,
} from "../../apps/lab/src/undertow/study.ts";
import { SWITCH } from "../../apps/lab/src/undertow/tide.ts";
const [first, last] = Deno.args.map(Number);
if (!first || !last || first > last) throw Error("trail.ts firstSeed lastSeed");
for (let seed = first; seed <= last; seed++) {
  const run = new Study({ seed }).run(SWITCH);
  if (run.rims.some((m) => m.stage >= 4)) throw Error("Early deep discharge");
  const r = measure(run.run()), t = run.tide;
  const versions = new Map<number, number>();
  const transmissions = t.copies.map(([tick, e, id, code, event]) => {
    versions.set(id, code);
    return [tick, e, id, event];
  });
  const actions = t.actions.map(
    (a) => [
      a.tick,
      a.kind,
      a.edge,
      a.from ?? 0,
      +a.rough,
      ...a.donors.map((d) => d.label),
    ],
  );
  const traced = [...witnessed(run)].map((
    [j, p],
  ) => [j.paid, j.edge, p.first.donor.label, j.event.tick, j.next?.tick ?? 0]);
  const same = run.decisions.same.map(({ first: a, second: b }) => {
    const d = a.donor;
    if (
      versions.get(d.label) !== d.code ||
      !t.copies.some(([t, e, k]) =>
        k === d.label && e === d.edge && t === a.born
      )
    ) throw Error("Switch missing a copy");
    return [
      d.label,
      a.born,
      d.edge,
      a.port,
      a.tick,
      +a.rough,
      d.choice,
      b.tick,
    ];
  });
  console.log(
    JSON.stringify({
      seed,
      rims: r.rims,
      versions: [...versions],
      transmissions,
      actions,
      same,
      traced,
    }),
  );
}
