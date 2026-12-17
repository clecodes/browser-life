import {
  tank,
  type Body,
  type Mode,
} from "../../apps/lab/src/neritic/model.ts";
import { pattern } from "./retention.ts";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const seed = +process.argv[2],
  day = 960;
const digest = (x: unknown) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
function item(m: Body, t: number) {
  return {
    id: m.id,
    parent: m.parent,
    t,
    k: pattern(m),
    bits: m.fabric!.map((x) => +(x > 2)).join(""),
    plates: m.serials!.slice(),
    y: m.y,
    born: m.born,
  };
}
type R = ReturnType<typeof item>;
function run(arm: Mode) {
  const events: R[] = [],
    cohort: R[] = [],
    census: number[][] = [];
  let state = "",
    built = 0;
  const g = tank(41, seed, arm, {
    built() {
      built++;
    },
    strip(m, c, t) {
      events.push(item(c, t));
    },
  });
  const initial = g.matter(),
    charge = g.energy();
  for (let t = 1; t <= 12 * day; t++) {
    g.step();
    g.check();
    if (t === day * 4) {
      state = digest([g.movers, g.snow, g.field, g.sites, g.sediment]);
      cohort.push(...g.movers.map((m) => item(m, t)));
    }
    const ids = new Set<number>();
    for (const m of g.movers) {
      assert.equal(m.serials!.length, m.lobes.length);
      for (const p of m.serials!) {
        assert(p > 0 && p <= built && !ids.has(p));
        ids.add(p);
      }
    }
    if (!(t % day))
      census.push([
        t / day,
        g.movers.length,
        g.births,
        g.deaths,
        ids.size,
        built,
      ]);
  }
  function score(list: R[]) {
    const starts = list.filter((a) => new Set(a.k).size > 1);
    const next = (a: R) =>
      events.filter(
        (b) => b.parent === a.id && b.t > a.t && b.t <= a.t + 3 * day,
      );
    const match = (a: R, b: R) => a.k === b.k && a.bits === b.bits;
    const fresh = (a: R, b: R) => b.plates.every((x) => !a.plates.includes(x));
    const total = (fn: (a: R, b: R) => boolean) =>
      starts.filter((a) => next(a).some((b) => fn(a, b))).length;
    const wins = starts.filter((a) =>
      next(a).some(
        (b) =>
          match(a, b) &&
          fresh(a, b) &&
          next(b).some((c) => match(b, c) && fresh(b, c)),
      ),
    );
    const reachable = starts.filter(
      (a) =>
        [2, 3, 4].includes(a.k.length) &&
        [...a.k].every(
          (k, j) => k === a.k[j % 2] && a.bits[j] === a.bits[j % 2],
        ),
    );
    return [
      starts.length,
      total(() => true),
      total(fresh),
      total(match),
      total((a, b) => match(a, b) && fresh(a, b)),
      wins.length,
      reachable.length,
      reachable.filter((a) => next(a).length > 0).length,
    ];
  }
  return {
    seed,
    arm,
    state,
    initial,
    charge,
    spent: g.spent,
    fixed: g.fixed,
    remaining: g.energy(),
    matter: g.matter(),
    census,
    entries: score(events.filter((e) => e.t > day * 4 && e.t <= day * 6)),
    fixedStarts: score(cohort),
    cohort,
    events,
    end: digest(g.movers),
  };
}
const row = (["live", "off", "clone", "redraw"] as Mode[]).map(run);
assert.equal(new Set(row.map((r) => r.state)).size, 1);
console.log(JSON.stringify(row));
