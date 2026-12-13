import { Tape, type Stop } from "../imprint/replay.ts";
import { id } from "../imprint/study.ts";
import { FORK } from "../imprint/memory.ts";
import { start } from "./population.ts";
import { flips, trustStudy, type Settings, type Transfer } from "./trust.ts";
import { traces, type Trace } from "./traces.ts";

export const stories = {
  conflict: { seed: 118, edge: 2430, born: 881, tick: 937, port: 1635 },
  inherit: { seed: 28, edge: 1884, born: 939, tick: 1088, port: 1023 },
  forget: { seed: 28, edge: 1746, born: 937, tick: 1066, port: 951 },
} as const;
export type Story = keyof typeof stories;
export function settings(name: Story): Settings {
  const { seed } = stories[name];
  return { seed, regime: "shifting", ...start(seed) };
}
export class Dive {
  readonly tape: Tape;
  readonly run;
  readonly turns: number[];
  readonly transfers = new Map<number, Transfer>();
  path?: Trace;
  constructor(
    readonly cfg: Settings,
    readonly example?: Story,
  ) {
    const run = (this.run = trustStudy({ ...cfg, detail: true }));
    this.turns = cfg.regime === "shifting" ? flips(cfg.seed) : [];
    const stops: Stop[] = this.turns.map((tick) => ({
      tick,
      title: "Colours reverse",
    }));
    const select = () => {
      const paths = traces(run);
      for (const b of run.tide.transfers)
        this.transfers.set(id(b.edge, b.tick), b);
      if (example) {
        const { edge, born, tick, port } = stories[example];
        const p = paths.find((p) => p.b.edge === edge && p.b.tick === born);
        const bid = p?.bids.find((v) => v.tick === tick && v.port === port);
        if (!p || !bid || !bid.pivotal || p.b.code !== p.b.parentCode)
          throw Error("Unverified handoff");
        this.path = { ...p, bid };
      } else {
        // The comparison dashboard is retrospective. No solver sees stops.
        stops.push({ tick: FORK + 1, title: "Migrant pool opens" });
        this.path =
          paths.find((p) => p.b.gene !== p.b.parentGene && p.bid) ??
          paths.find((p) => p.bid) ??
          paths.find((p) => p.b.gene !== p.b.parentGene) ??
          paths[0];
      }
      // A bid can explain a paid connection only with a consenting partner.
      const vote = this.path?.bid;
      if (
        vote &&
        (!vote.pivotal ||
          !!vote.choice !==
            run.tank.connections.some(
              (c) => c.tick === vote.tick && c.edge === vote.port,
            ))
      )
        throw Error("Unmatched vote and bridge payment");
      return this.path;
    };
    this.tape = new Tape(cfg, undefined, undefined, { run, select, stops });
  }
}
export function paired(name: Story) {
  const cfg = settings(name),
    real = new Dive(cfg, name);
  const b = real.path!.b;
  const diff = b.gene ^ b.parentGene;
  if (!diff || diff & (diff - 1))
    throw Error("Expected a single trust mutation");
  const undone = new Dive(
    {
      ...cfg,
      overrideRule: { tick: b.tick, edge: b.edge, gene: b.parentGene },
    },
    name,
  );
  const alt = undone.path!;
  if (
    alt.b.weight !== b.weight ||
    alt.b.gene !== b.parentGene ||
    alt.bid!.choice === real.path!.bid!.choice
  )
    throw Error("Decision did not change");
  return [real, undone];
}
