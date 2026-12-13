import { Study, firstDecision } from "./study.ts";
import { edges, points, other } from "../wake/water.ts";
import {
  END,
  FORK,
  SWITCH,
  type Vote,
  type Settings,
  type Action,
} from "./tide.ts";

export const examples = {
  decision: [29, 719],
  move: [89, 2184],
  brace: [4, 1844],
  release: [12, 614],
  loss: [209, END],
  single: [9015, 567],
} as const;
export type Story = keyof typeof examples;
export interface Stop {
  tick: number;
  name: string;
  text: string;
  port?: number;
  gap?: number;
  vote?: Vote;
  decisionTick?: number;
  cue?: boolean;
  upkeep?: boolean;
}
const descriptions: Record<Action["kind"], [string, string]> = {
  join: [
    "Connect",
    "Both ends agree. They spend 16 charge each on a new bridge.",
  ],
  dissolve: [
    "Let go",
    "A local link withdraws the bridge. Its remaining charge is lost.",
  ],
  redirect: [
    "Redirect",
    "A link releases a bridge and moves the connection one port along the two sides. Both sides pay.",
  ],
  failed: [
    "Move fails",
    "The old bridge is withdrawn. The proposed move fails. Neither side pays for a replacement.",
  ],
  brace: [
    "Reinforce",
    "One donor spends 16 charge for up to 48 ticks of protection against the current.",
  ],
  hit: [
    "Protected",
    "A brace absorbs a blow that would have taken this bridge.",
  ],
  shear: [
    "Shear",
    "The current tears out a bridge. Ordinary binding can still replace it.",
  ],
};
function mark(a: Action): Stop {
  const [name, text] = descriptions[a.kind];
  return {
    tick: a.tick,
    name,
    text,
    port: a.kind === "failed" ? a.from : a.edge,
    gap:
      a.from ?? (["dissolve", "shear"].includes(a.kind) ? a.edge : undefined),
    vote: a.donors[0],
    cue: a.cue,
    upkeep: a.kind !== "join",
  };
}
function story(id: Story, u: Study): Stop[] {
  const at = (tick: number, edge: number) => {
    const a = u.tide.actions.find((a) => a.tick === tick && a.edge === edge);
    if (!a) throw Error("Missing recorded action at " + tick);
    return mark(a);
  };
  switch (id) {
    case "decision": {
      const p = u.decisions.same.find(
        (p) => p.first.tick === 672 && p.second.tick === 719,
      )!;
      const port = p.first.port;
      return [
        {
          tick: 672,
          port,
          gap: port,
          vote: p.first.donor,
          cue: p.first.cue,
          name: "Refuse",
          text: "The upper link has enough charge. Its partner offers to join. In rough water the upper link refuses.",
        },
        {
          tick: 719,
          port,
          vote: p.second.donor,
          cue: p.second.cue,
          name: "Accept",
          text: "The same upper link now senses smooth water. Both ends pay and the gold bridge closes. Go back one event to see it refuse.",
        },
        {
          tick: 801,
          port,
          name: "Together",
          text: "Two rings from different founders are still connected. Step once to see them fire.",
        },
        {
          tick: 802,
          port,
          name: "Release signals",
          text: "Both complete rings discharge together. Their signals travel to fresh grains.",
        },
        {
          tick: 951,
          port: 1863,
          name: "Next generation",
          text: "New grains have assembled both rings. Step once to see this pair discharge.",
        },
        {
          tick: 952,
          port: 1863,
          name: "Joint transfer",
          text: "The two descendants fire together. Each has six links traced to the discharge at tick 802.",
        },
      ];
    }
    case "move":
      return [
        {
          tick: 2183,
          port: 2139,
          name: "Old position",
          text: "Watch the circled vertical bridge. The port beside it is open.",
        },
        at(2184, 2135),
        {
          tick: 2185,
          port: 2139,
          name: "Another bid",
          text: "One tick later, a separate paid connection occupies the old port again.",
        },
        {
          tick: 2254,
          port: 2135,
          name: "Before discharge",
          text: "The replacement survives. The two rims fire together at tick 2,255.",
        },
      ];
    case "brace":
      return [
        at(1822, 1735),
        at(1826, 1735),
        at(1833, 1735),
        at(1841, 1735),
        {
          ...at(1844, 1735),
          decisionTick: 1841,
          cue: at(1841, 1735).cue,
          vote: at(1841, 1735).vote,
          text: "The brace bought three ticks ago absorbs the hit. The violet bridge survives.",
        },
      ];
    case "release":
      return [
        {
          tick: 613,
          port: 2031,
          name: "Before release",
          text: "This bridge holds 258 units of charge. Watch the next tick.",
        },
        at(614, 2031),
        at(653, 2031),
      ];
    case "loss":
    case "single":
      return [];
  }
}
export class Replay {
  current: Study;
  readonly first;
  readonly stops: Stop[] = [];
  constructor(
    readonly cfg: Settings,
    id?: Story,
  ) {
    const preview = new Study(cfg).run();
    preview.tank.check();
    this.first = firstDecision(preview);
    const list = this.stops;
    list.push(
      {
        tick: 0,
        name: "Start",
        text: "Eight separate loops drift. The two responses on each link begin identical and inactive.",
      },
      {
        tick: 72,
        name: "Mixing ends",
        text: "Temporary adhesion ends. Signals can copy and mutate the instructions before they take effect.",
      },
      {
        tick: SWITCH,
        name: "First decisions",
        text: "From tick 481 the new rules take effect. Ordinary assembly continues.",
      },
    );
    const tour = id ? story(id, preview) : [];
    if (tour.length) list.push(...tour);
    else {
      const ticks = new Set<number>();
      const add = (m: Stop) => {
        if (!ticks.has(m.tick)) {
          ticks.add(m.tick);
          list.push(m);
        }
      };
      if (cfg.fork)
        add({
          tick: FORK,
          name: "Freeze",
          text: "Mutations stop after this tick. The two worlds have had exactly the same history so far.",
        });
      if (id === "single") {
        const b = cfg.misread
          ? preview.tide.votes.find(
              (v) =>
                v.tick === cfg.misread!.tick &&
                v.port === cfg.misread!.port &&
                v.donor.edge === cfg.misread!.edge,
            )
          : this.first;
        if (b)
          add({
            tick: b.tick,
            port: b.port,
            gap: b.donor.choice ? undefined : b.port,
            cue: b.cue,
            vote: b.donor,
            name: cfg.misread ? "Changed reading" : "Original reading",
            text:
              (cfg.misread
                ? "The sensor reads the opposite signal once. "
                : "The sensor reads the local water. ") +
              (b.donor.choice ? "The bridge forms." : "The donor refuses.") +
              " Compare the other world at this tick, then jump to the end.",
          });
      }
      for (const { first, second } of preview.decisions.same) {
        for (const b of [first, second])
          add({
            tick: b.tick,
            port: b.port,
            gap: b.donor.choice ? undefined : b.port,
            cue: b.cue,
            vote: b.donor,
            name: b.donor.choice ? "Accept" : "Refuse",
            text: b.donor.choice
              ? "Both links agree and the bridge forms."
              : "This inherited response declines a willing partner. Both had enough charge.",
          });
      }
      for (const a of preview.tide.actions)
        if (a.kind !== "shear") add(mark(a));
      for (const a of preview.tide.actions)
        if (a.kind === "shear" && list.length < 25) add(mark(a));
      for (const m of preview.rims)
        if (m.stage >= 4)
          add({
            tick: m.event.tick - 1,
            port: m.links[0],
            name: "Ring copy",
            text:
              "A complete ring at transfer " +
              m.stage +
              " fires at tick " +
              m.event.tick.toLocaleString("en-US") +
              ".",
          });
    }
    const ending =
      id === "loss"
        ? "The inherited world made 13 late ring copies. Blocking paid actions yielded 18 from the same starting water."
        : "Final counts cover every sampled lineage in this world.";
    const last = list.find((m) => m.tick === END);
    if (last) last.text += " " + ending;
    else list.push({ tick: END, name: "End", text: ending });
    list.sort((a, b) => a.tick - b.tick);
    this.current = new Study(cfg);
  }
  get now() {
    return this.current.now;
  }
  get index() {
    return this.stops.findLastIndex((m) => m.tick <= this.now);
  }
  get stop() {
    return this.stops[this.index];
  }
  seek(t: number) {
    if (t < this.now) this.current = new Study(this.cfg);
    this.current.run(t);
  }
  overlay() {
    const { port, gap } = this.stop,
      { tide } = this.current;
    const colours = new Map<number, number>();
    const missing =
      gap !== undefined &&
      !tide.s.voltage[gap] &&
      this.now - this.stop.tick < 64
        ? [gap]
        : [];
    if (port === undefined) return { colours, missing };
    const { a, b } = edges[port];
    // Only follow lateral contacts present in the live water. Neither
    // the camera nor the replay annotations feed back into the solver.
    for (const [i, start] of [a, b].entries()) {
      const seen = new Set([start]);
      for (const p of seen)
        for (const k of points[p].edges) {
          if (!tide.s.voltage[k] || edges[k].axis === 3) continue;
          colours.set(k, i);
          seen.add(other(k, p));
        }
    }
    const p = points[a];
    return {
      colours,
      missing,
      focus: { x: p.x, y: p.y, h: p.h + 0.5 },
      selected: port,
    };
  }
}
