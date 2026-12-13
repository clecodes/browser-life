import {
  Race,
  END,
  LATE,
  type Trial,
} from "../../apps/lab/src/endowment/tank.ts";
import type { Event } from "../../apps/lab/src/wake/watch.ts";
import { edges } from "../../apps/lab/src/wake/water.ts";
import policies from "./policies.json" with { type: "json" };

export function measure(cfg: Trial, prune = true) {
  const r = new Race(cfg).run(END, prune);
  const scores = [0, 1].map((i) => {
    const lines = r.lines.filter((l) => l.side === i);
    const a = lines.flatMap((l) => (l.root ? [l.root.e] : []));
    const b = lines.flatMap((l) => l.b.map((x) => x.e)),
      c = lines.flatMap((l) => l.c);
    const seen = (e: Event) => r.signals.get(e.id)!;
    const short = lines.reduce(
      (n, l) =>
        n +
        l.c.filter((e) =>
          l.b.some(
            (x) =>
              x.e.id === e.parent &&
              x.e.tick - l.root!.e.tick <= 210 &&
              e.tick - x.e.tick <= 210,
          ),
        ).length,
      0,
    );
    return {
      grains: new Set(
        lines.flatMap((l) =>
          l.initial.flatMap((k) => [edges[k].a, edges[k].b]),
        ),
      ).size,
      a: a.length,
      b: b.length,
      c: c.length,
      starts: lines.filter((l) => l.c.length > 0).length,
      short,
      coveredB: lines.reduce((n, l) => n + l.coveredB.length, 0),
      coveredC: lines.reduce((n, l) => n + l.coveredC.length, 0),
      physicalB: lines.reduce((n, l) => n + l.physicalB.length, 0),
      physicalC: lines.reduce((n, l) => n + l.physicalC.length, 0),
      time: a.reduce((n, e) => n + e.tick, 0),
      split: a.filter((e) => seen(e).split).length,
      power: a.reduce((n, e) => n + seen(e).power, 0),
      ...r.film.bills[i + 1],
      traits: [b, c].map((list) =>
        list.map((e) => [seen(e).sum, seen(e).mutant, seen(e).repeated]),
      ),
      lateB: 0,
      lateC: 0,
    };
  });
  if (!prune || r.pending()) r.run(LATE, prune);
  for (const l of r.lines) {
    scores[l.side].lateB += l.b.length;
    scores[l.side].lateC += l.c.length;
  }
  r.check();
  return scores;
}
const [first, last, mode] = Deno.args;
if (import.meta.main)
  for (let seed = +first; seed <= +last; seed++) {
    const arms: object[] = [];
    for (const q of [45, 72] as const)
      for (const swap of [false, true]) {
        const selected = policies[q];
        const test = (name: string, changes: Partial<Trial> = {}) => {
          const cfg = { seed, q, swap, ...selected, ...changes };
          arms.push({
            q,
            swap,
            name,
            stack: cfg.stack,
            loop: cfg.loop,
            scores: measure(cfg),
          });
        };
        if (mode === "challenge") {
          for (const loop of [0, 1, 2, 3, 4])
            test("alone" + loop, { layout: "single", loop });
          for (const loop of [2, 3, 4])
            test("spread" + loop, { layout: "spread", loop });
          for (const loop of [5, 6]) test("extra" + loop, { loop });
        } else if (mode === "mixture") {
          // Same initial rate on both sides. Each of five rates occurs 24 times.
          const rate = (seed - 1301) % 5,
            pair = { stack: rate, loop: rate };
          test("faithful", pair);
          test("variation", { ...pair, mutate: true });
          test("reset", { ...pair, reset: true });
          if (q === 45) test("calm", { ...pair, hazard: 0, mutate: true });
        } else {
          test("paid");
          for (let loop = 0; loop < 5; loop++)
            if (loop !== selected.loop) test("loop" + loop, { loop });
          test("off", { mode: "off" });
          test("discard", { mode: "discard" });
          test("reset", { reset: true });
          test("variation", { mutate: true });
          if (q === 45) test("wake", { mode: "off", hazard: 0 });
          if (seed <= 1124) {
            test("noSplit", { noSplit: true });
            test("local", { mode: "local" });
            test("mild", { hazard: 100 });
            test("responsive", { mode: "responsive" });
            test("single", { layout: "single" });
            test("stack", { layout: "stack" });
            test("rings", { layout: "rings" });
            test("alternate", { code: "33" });
            if (q === 45)
              test("isotropic", {
                mode: "isotropic",
                q: 185,
                stack: 4,
                loop: 4,
              });
          }
        }
      }
    console.log(JSON.stringify({ seed, arms }));
  }
