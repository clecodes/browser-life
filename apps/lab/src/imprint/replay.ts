import type { Action } from "../undertow/tide.ts";
import { late } from "../succession/study.ts";
import {
  END,
  SWITCH,
  FORK,
  type Settings,
  type Probe,
  type Birth,
} from "./memory.ts";
import { id, Study, witnesses, type Witness } from "./study.ts";

// The examples are development seeds. Only the address and tick identify an
// example. All positions, forecasts, traces, scores and labels come from replay.
export const examples = {
  early: { seed: 85, edge: 2345, born: 580 },
  build: { seed: 45, edge: 1678, born: 619 },
  lesson: { seed: 1, edge: 3181, born: 568 },
  bridge: { seed: 1, edge: 2069, born: 780 },
  wrong: { seed: 3, edge: 1140, born: 1205 },
} as const;
export type Example = keyof typeof examples;
export function preset(name: Example): Settings {
  const seed = examples[name].seed;
  return name === "wrong"
    ? { seed, mode: "copy", fork: true, convention: "reverse", relearn: true }
    : { seed, mode: "copy" };
}
type Kind =
  | "build"
  | "loss"
  | "pulse"
  | "sample"
  | "refusal"
  | "bridge"
  | "brace"
  | "failed"
  | "hit"
  | "dissolve"
  | "shear"
  | "redirect";
export type Mark = { kind: Kind; tick: number; edge: number; weight?: number };
export type Score = {
  first: number;
  hits: number;
  carriers: number;
  paid: number;
  lost: number;
  rims: number;
  updates: number;
  changed: number;
};
export const signed = (v: number) => (v > 0 ? "+" + v : String(v));
export type Stop = { tick: number; title: string };
// Reconstruct the intervention from its own run. A reset is not an
// inherited-memory witness, so it cannot enter witnesses() or the survey.
function resetStory(run: Study, w: Witness): Witness {
  const { tide: t } = run;
  const b = t.births.find((b) => b.tick === w.b.tick && b.edge === w.b.edge);
  const parent = run.rims.find(
    (m) => m.event.id === b?.source && m.links.includes(b.parent),
  );
  const child = run.rims.find(
    (m) =>
      m.parent === parent &&
      m.strict &&
      m.links.includes(w.b.edge) &&
      run.emitted.get(id(w.b.edge, m.event.tick)) === w.b.tick,
  );
  const bid = t.bids.find(
    (v) =>
      v.tick === w.bid?.tick &&
      v.port === w.bid.port &&
      v.edge === w.b.edge &&
      v.born === w.b.tick,
  );
  const initial = t.probes.find(
    (p) => p.edge === w.b.edge && p.born === w.b.tick && p.age === 1,
  );
  if (
    !parent ||
    !child ||
    !b ||
    b.received !== 0 ||
    b.weight !== w.b.weight ||
    !initial ||
    !bid ||
    bid.choice !== w.bid?.alternative ||
    bid.choice === w.bid.choice
  )
    throw Error("Unmatched decision after clearing");
  const obs = t.probes.filter(
    (p) => p.edge === b.parent && p.born === b.parentBorn && p.learned,
  );
  return { b, parent, child, bid, obs, initial };
}
export const portNames: Record<Action["kind"], string> = {
  join: "Both sides agree to join",
  brace: "A donor reinforces the bridge",
  hit: "The brace holds",
  shear: "The current breaks the bridge",
  dissolve: "A donor removes the bridge",
  redirect: "A connection moves here",
  failed: "Redirection fails",
};
export class Tape {
  readonly portEvents: Action[] = [];
  readonly run: Study;
  readonly marks: Mark[][] = Array.from({ length: END + 1 }, () => []);
  readonly births = new Map<number, Birth>();
  readonly samples = new Map<number, Probe[]>();
  readonly scores: Score[] = [];
  readonly story?: Witness;
  readonly stops: Stop[] = [];
  constructor(
    readonly cfg: Settings,
    example?: Example,
    baseline?: Witness,
    // A later experiment may provide its own fresh detailed simulation and
    // a retrospective selection. Tape still reads events in tick order.
    source?: { run: Study; select: () => Witness | undefined; stops: Stop[] },
  ) {
    const run = (this.run = source?.run ?? new Study({ ...cfg, detail: true })),
      t = run.tide;
    let first = 0,
      hits = 0,
      carriers = 0,
      rims = 0,
      changed = 0;
    const score = () =>
      this.scores.push({
        first,
        hits,
        carriers,
        paid: t.counts.joined + t.counts.redirected,
        lost: t.missed,
        rims,
        updates: t.updates,
        changed,
      });
    score();
    while (run.now < END) {
      const births = t.births.length,
        actions = t.actions.length,
        motifs = run.tank.motifs.length,
        bids = t.bids.length;
      run.step();
      const tick = run.now,
        log = t.lastChange!,
        marks = this.marks[tick];
      const add = (kind: Kind, edge: number, weight?: number) =>
        marks.push({ kind, edge, tick, weight });
      for (const k of log.joined) add("build", k);
      for (const k of log.broken) add("loss", k);
      for (const { e } of log.flashes) add("pulse", e);
      for (const a of t.actions.slice(actions))
        add(a.kind === "join" ? "bridge" : a.kind, a.edge);
      // Two refusals on the same port are one failed opportunity.
      const refusals = new Set(
        t.choices.filter((d) => !d.upkeep && !d.choice).map((d) => d.port),
      );
      for (const k of refusals) add("refusal", k);
      for (const b of t.births.slice(births))
        this.births.set(id(b.edge, b.tick), b);
      for (const p of t.recent) {
        const key = id(p.edge, p.born);
        if (p.learned) add("sample", p.edge, p.after);
        if (p.age === 1 || p.due) {
          if (!this.samples.has(key)) this.samples.set(key, []);
          this.samples.get(key)!.push(p);
        }
        if (p.age === 1 && p.born > run.start && this.births.has(key)) {
          first++;
          hits += +(p.predicted === p.rough);
          carriers += +(p.weight !== 0);
        }
      }
      for (const b of t.bids.slice(bids))
        changed += +(b.choice !== b.alternative);
      for (const m of run.tank.motifs.slice(motifs))
        if (m.sampled && late(m)) rims++;
      score();
    }
    run.tank.check();
    const found = source ? [] : witnesses(run);
    if (source) {
      this.story = source.select();
      this.stops.push(...source.stops);
    } else if (baseline) this.story = resetStory(run, baseline);
    else if (example) {
      const selected = examples[example];
      this.story = found.find(
        (w) => w.b.edge === selected.edge && w.b.tick === selected.born,
      );
      if (!this.story) throw Error("Could not verify the selected handoff");
    } else
      this.story =
        found.find((w) => w.b.tick > run.start && w.bid) ??
        found.find((w) => w.b.tick > run.start);
    const add = (tick: number, title: string) =>
      this.stops.push({ tick, title });
    add(0, "Eight founding rings");
    add(SWITCH + 1, "First colour cues");
    if (cfg.fork)
      add(
        FORK + 1,
        cfg.convention === "reverse"
          ? "Colours reverse"
          : "Colours become random",
      );
    if (this.story) {
      const { b, obs, initial, child, bid } = this.story;
      for (const p of obs)
        add(
          p.tick,
          "Parent learns  " + signed(p.weight) + " → " + signed(p.after),
        );
      add(b.launch, "Parent discharges");
      add(b.launch + 2, "Signal in flight");
      add(b.arrival, "Signal lands");
      add(
        b.tick,
        b.received
          ? "New link inherits " + signed(b.received)
          : "Memory cleared at birth",
      );
      add(initial.tick, "First forecast");
      if (bid) {
        add(
          bid.tick,
          bid.choice
            ? bid.pivotal
              ? "Bridge accepted"
              : "Offered to join"
            : "Bridge refused",
        );
        for (const a of t.actions) {
          if (
            a.edge !== bid.port ||
            a.tick <= bid.tick ||
            a.tick >= child.event.tick
          )
            continue;
          this.portEvents.push(a);
          add(a.tick, portNames[a.kind]);
        }
      }
      for (const p of this.samples.get(id(b.edge, b.tick)) ?? [])
        if (p.learned)
          add(
            p.tick,
            "Child learns  " + signed(p.weight) + " → " + signed(p.after),
          );
      add(child.event.tick, "Child discharges");
    } else {
      for (const a of t.actions)
        if (
          a.tick > run.start &&
          ["join", "brace", "redirect", "shear", "dissolve"].includes(a.kind)
        ) {
          this.portEvents.push(a);
          add(a.tick, "Port " + a.edge + " · " + a.kind);
        }
    }
    add(END, "Final census");
    this.stops.sort((a, b) => a.tick - b.tick);
    const groups = new Map<number, string[]>();
    for (const { tick, title } of this.stops) {
      if (!groups.has(tick)) groups.set(tick, []);
      groups.get(tick)!.push(title);
    }
    this.stops = Array.from(groups, ([tick, titles]) => ({
      tick,
      title: titles.join(" · "),
    }));
  }
  atPort(tick: number) {
    return this.portEvents.filter((a) => a.tick === tick);
  }
  recent(tick: number) {
    return this.marks.slice(Math.max(0, tick - 15), tick + 1).flat();
  }
}
