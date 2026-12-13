import { Study } from "./study.ts";
import { MIX } from "../confluence/start.ts";
import {
  END,
  FIRST,
  PERIOD,
  SWITCH,
  type Arm,
  type Settings,
} from "./weather.ts";
import type { Event } from "../wake/watch.ts";
import { edges, points, wrap, X, Y } from "../wake/water.ts";
import type { Motif } from "../confluence/tank.ts";

export type Stop = [number, string, string];
export const examples = {
  family: { seed: 6 },
  port: { seed: 12 },
  loss: { seed: 115 },
  late: { seed: 117 },
};
const track: Stop[] = [
  [
    785,
    "Before shear",
    "Two rings are connected. Watch the vertical link as the current changes.",
  ],
  [
    786,
    "Break",
    "The current breaks the link. The two sets of grains stay in place.",
  ],
  [801, "Repair", "The same two grains reconnect. Both sides spent 16 charge."],
  [
    920,
    "A third ring",
    "The next assembly takes in a third lineage. It fires with all three rings at tick 981.",
  ],
  [
    1189,
    "Two branches",
    "Two copies form on fresh grains. One fires now. Follow the second branch, which fires at tick 1,190.",
  ],
  [
    1244,
    "A second loss",
    "The storm cuts the connection between descendants of rings 4 and 5.",
  ],
  [1248, "Rejoin", "The pair restores its link. They fire together at 1,402."],
  [
    1473,
    "Another storm",
    "A new generation loses the same partnership. This gap lasts 68 ticks.",
  ],
  [
    1541,
    "Repair again",
    "The two descendants reconnect and fire together at 1,612.",
  ],
  [
    1768,
    "Later repair",
    "A further generation repairs the damage from tick 1,702.",
  ],
  [
    2106,
    "Still together",
    "The pair is together again on new grains. At 2,107 both rings fire.",
  ],
];
const reroute: Stop[] = [
  [
    897,
    "Parent",
    "A two-ring assembly is about to send signals in two directions.",
  ],
  [
    1014,
    "Before shear",
    "These daughter rings are still connected. Watch where their link meets each rim.",
  ],
  [
    1015,
    "Break",
    "Shear opens a gap. The dashed line marks the connection that broke.",
  ],
  [
    1032,
    "New port",
    "The two rims reconnect at a different pair of grains. The dashed line shows the old location.",
  ],
  [
    1093,
    "Release",
    "The new connection survives until this assembly fires at tick 1,094.",
  ],
];

function switchNote(arm: Arm = "inherit") {
  switch (arm) {
    case "blocked":
      return "Paid joining stays off. Ordinary assembly continues.";
    case "inert":
      return "From tick 481, donors can spend charge but their payments cannot form a bond.";
    case "fixed":
      return "From tick 481, every link can pay for a bond if its charge allows.";
    case "freeze":
      return "From tick 481, active links can pay for bonds. Copying continues without new mutations.";
    case "transient":
      return "Paid joining opens at tick 481. New signal-built links mutate from zero each time.";
    case "redraw":
      return "Paid joining opens at tick 481. New signal-built links get a fresh random trait.";
    default:
      return "From tick 481, two active links can pay for a bond. Ordinary assembly continues.";
  }
}

export function stormTimes(cfg: Settings) {
  const ticks = [];
  if (!cfg.calm)
    for (let t = FIRST; t <= END; t += cfg.period ?? PERIOD) ticks.push(t);
  return ticks;
}

export class Replay {
  current: Study;
  readonly path: Motif[] = [];
  readonly scenes: Event[] = [];
  readonly stops: Stop[] = [];
  readonly highlights = new Map<Event, Motif[]>();
  readonly missing: { edge: number; from: number; until: number }[] = [];
  readonly intro: number;
  constructor(readonly cfg: Settings) {
    const full = new Study(cfg).run();
    full.tank.check();
    const ms = full.rims,
      h = full.history;
    const standard =
      !cfg.arm &&
      !cfg.shared &&
      !cfg.full &&
      (cfg.period ?? PERIOD) === PERIOD &&
      !cfg.noSplit &&
      !cfg.calm;
    const family = standard && cfg.seed === 6,
      port = standard && cfg.seed === 12;
    const best =
      h.repeats.at(-1) ??
      h.extensions.find((b) => b.next) ??
      h.rediscoveries.find((b) => b.next) ??
      h.repairs.at(-1);
    const selected = family
      ? ms.find((m) => m.id === 3 && m.event.tick === 2107)
      : port
        ? ms.find((m) => m.id === 4 && m.event.tick === 1094)
        : (best?.rims[0] ??
          ms.reduce<Motif | undefined>(
            (a, m) => (!a || m.stage > a.stage ? m : a),
            undefined,
          ));
    for (let m = selected; m; m = m.parent) this.path.unshift(m);
    for (const m of this.path) {
      this.scenes.push(m.event);
      this.highlights.set(
        m.event,
        ms.filter((n) => n.event === m.event),
      );
    }
    const add = (t: number, label: string, hint: string) =>
      this.stops.push([t, label, hint]);
    add(
      0,
      "Start",
      "Eight separate loops drift. Their adhesion genes all start off.",
    );
    add(
      MIX,
      "Mixing ends",
      "Temporary adhesion ends here. Ordinary assembly continues.",
    );
    add(SWITCH, "Switch", switchNote(cfg.arm));
    if (family || port) this.stops.push(...(family ? track : reroute));
    else {
      if (best) {
        const gap = best.shear ?? best.lost;
        if (gap)
          add(gap, "Break", "A connector between the two rims has been lost.");
        add(
          best.paid,
          best.extension ? "Extend" : best.repair ? "Repair" : "Join",
          "Two previously separate components pay for a connection.",
        );
      }
      if (selected)
        add(
          selected.event.tick - 1,
          "Release",
          "Transfer " +
            selected.stage +
            " of the selected rim fires at " +
            selected.event.tick +
            ".",
        );
    }
    add(END, "End", "Final counts include every traced lineage in this tank.");
    this.stops.sort((a, b) => a[0] - b[0]);
    this.intro = family
      ? 948
      : port
        ? 1032
        : Math.max(0, (best?.paid ?? selected?.event.tick ?? 1) - 1);
    for (const r of h.joins) {
      if (!this.highlights.has(r.event)) continue;
      const edge = r.shearEdge ?? r.edge,
        from = r.shear ?? r.lost;
      if (from)
        this.missing.push({
          edge,
          from,
          until: edge === r.edge ? r.paid : r.event.tick,
        });
    }
    this.current = new Study(cfg);
  }
  seek(t: number) {
    if (t < this.current.now) this.current = new Study(this.cfg);
    this.current.run(t);
  }
  // The preview chooses only a route for the camera. A coloured link
  // must actually be bound now and belong to the displayed discharge.
  overlay(bits: boolean) {
    const { tank, now, water } = this.current;
    const colours = new Map<number, number>();
    const palette = [1, 2, 4, 0, 1, 2, 4, 0];
    if (bits)
      for (const k of tank.w.sea.bonded) colours.set(k, water.bit[k] ? 0 : 1);
    else {
      for (const [i, f] of tank.founders.entries())
        for (const k of f.edges) colours.set(k, palette[i]);
      for (const [e, ms] of this.highlights)
        if (e.tick > now && e.first <= now)
          for (const m of ms)
            for (const k of m.links) {
              const bond = tank.w.bonds.get(k);
              if (bond && bond.born >= e.first) colours.set(k, palette[m.id]);
            }
    }
    return {
      colours,
      missing: this.missing
        .filter(
          (g) => g.from <= now && now < g.until && !tank.w.sea.voltage[g.edge],
        )
        .map((g) => g.edge),
    };
  }
  focus() {
    if (!this.scenes.length) return;
    const now = this.current.now;
    const centre = (e: Event) => {
      const sites = e.edges.flatMap((k) => [
        points[edges[k].a],
        points[edges[k].b],
      ]);
      const a = sites[0],
        n = sites.length;
      return {
        x: a.x + sites.reduce((s, b) => s + wrap(b.x - a.x, X), 0) / n,
        y: a.y + sites.reduce((s, b) => s + wrap(b.y - a.y, Y), 0) / n,
        h: sites.reduce((s, b) => s + b.h, 0) / n,
      };
    };
    const p = centre(this.scenes[0]);
    for (let i = 1; i < this.scenes.length; i++) {
      const u = Math.max(0, Math.min(1, (now - this.scenes[i - 1].tick) / 14));
      if (!u) break;
      const q = centre(this.scenes[i]),
        f = u * u * (3 - 2 * u);
      p.x += wrap(q.x - p.x, X) * f;
      p.y += wrap(q.y - p.y, Y) * f;
      p.h += (q.h - p.h) * f;
    }
    return p;
  }
}
