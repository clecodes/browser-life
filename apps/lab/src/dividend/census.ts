import { id } from "../imprint/study.ts";
import { FORK } from "../imprint/memory.ts";
import { edges } from "../wake/water.ts";
import { late, FINAL } from "../succession/study.ts";
import { world, type Config, type Game, type Party } from "./world.ts";

export const roleKeys = ["donor", "recipient"] as const;
export type Role = (typeof roleKeys)[number];
export const uid = (p: { edge: number; born: number }) => id(p.edge, p.born);
export function component(start: number, live: (e: number) => boolean) {
  const group = new Set([start]);
  for (const k of group)
    for (const j of edges[k].near) if (live(j)) group.add(j);
  return group;
}
function relation(a: Party, b: Party) {
  if (!a.root || !b.root) return "unknown";
  return Math.floor((a.root - 1) / 6) === Math.floor((b.root - 1) / 6)
    ? "same"
    : "different";
}
export interface Line {
  role: Role;
  depth: number;
  intact: boolean;
  born: number;
  edge: number;
  parent?: number;
  launch?: number;
}
export function lineage(g: Game) {
  const a = g.tide.acts[0],
    lines = new Map<number, Line>();
  if (a) {
    for (const role of roleKeys) {
      const { edge, born } = a[role];
      lines.set(uid(a[role]), { role, depth: 0, intact: true, born, edge });
    }
    for (const b of g.tide.transfers) {
      if (b.launch < a.tick) continue;
      const parent = id(b.parent, b.parentBorn),
        p = lines.get(parent);
      if (!p) continue;
      const k = id(b.edge, b.tick);
      if (lines.has(k)) throw Error("Reused birth ID");
      lines.set(k, {
        edge: b.edge,
        born: b.tick,
        role: p.role,
        depth: p.depth + 1,
        intact: p.intact && !b.flip,
        parent,
        launch: b.launch,
      });
    }
  }
  return lines;
}
export function focal(g: Game, moment?: Moment) {
  const a = g.tide.acts[0];
  const out: Record<string, number> = {
    act: +!!a,
    same: 0,
    different: 0,
    unknown: 0,
    together: 0,
    weak: 0,
    both: 0,
    rims: g.rims.filter(late).length,
  };
  for (const role of roleKeys)
    for (const suffix of ["", "All", "Direct", "Deep", "Late", "Flash"])
      out[role + suffix] = 0;
  if (!a) return out;
  if (g.tide.acts.length !== 1 || a.tick > FORK || !moment)
    throw Error("Unexpected single transfer");
  out[relation(a.donor, a.recipient)] = 1;
  out.weak = +(a.donor.charge < 448);
  Object.assign(out, moment);
  out.both = out.donorFlash * out.recipientFlash;
  for (const p of lineage(g).values()) {
    if (!p.depth) continue;
    out[p.role + "All"]++;
    if (!p.intact) continue;
    out[p.role]++;
    out[p.role + (p.depth === 1 ? "Direct" : "Deep")]++;
    if (p.born > FINAL) out[p.role + "Late"]++;
  }
  return out;
}
type Moment = { together: number; donorFlash: number; recipientFlash: number };
// Rebuild precisely the pre-step graph from previous bonds plus this
// tick's removals, excluding assembly on the same tick.
export function advance(g: Game): Moment | undefined {
  const before = g.tide.acts.length;
  g.step();
  if (before || !g.tide.acts.length) return;
  const a = g.tide.acts[0],
    log = g.tide.lastChange!;
  const removed = new Set([...log.broken, ...log.flashes.map((f) => f.e)]);
  const together = component(
    a.donor.edge,
    (k) => removed.has(k) || (g.tank.w.bonds.get(k)?.born ?? Infinity) < a.tick,
  ).has(a.recipient.edge);
  const flash = (p: Party) => +log.flashes.some((x) => x.e === p.edge);
  return {
    together: +together,
    donorFlash: flash(a.donor),
    recipientFlash: flash(a.recipient),
  };
}
export function competition(g: Game) {
  const t = g.tide;
  const o = {
    on: 0,
    off: 0,
    onAll: 0,
    offAll: 0,
    nowOn: 0,
    late: 0,
    acts: t.acts.length,
    same: 0,
    different: 0,
    unknown: 0,
    rims: g.rims.filter(late).length,
    weak: 0,
    flips: 0,
    births: t.transfers.length,
  };
  for (const a of t.acts) {
    o[relation(a.donor, a.recipient)]++;
    o.weak += +(a.donor.charge < 448);
  }
  for (const b of t.transfers) {
    o.flips += +b.flip;
    if (b.tick <= FINAL) continue;
    o.late++;
    o.nowOn += b.help;
    if (!b.root) continue;
    const on = t.initialHelp[b.root];
    if (on) o.onAll++;
    else o.offAll++;
    if (!b.intact) continue;
    if (on !== b.help) throw Error("False inheritance");
    if (on) o.on++;
    else o.off++;
  }
  return o;
}

export function row(seed: number) {
  const group = (route: Config["route"], mode: "open" | "silent") => {
    function pair(layout: Config["layout"]) {
      const run = (invert: boolean) => {
        const g = world({ seed, route, mode, layout, invert }).run();
        g.tank.check();
        return competition(g);
      };
      return [run(false), run(true)] as [
        ReturnType<typeof competition>,
        ReturnType<typeof competition>,
      ];
    }
    return { whole: pair("whole"), mixed: pair("mixed") };
  };
  const arm = (route: Config["route"]) => {
    let check: string | undefined;
    function run(mode: "give" | "burn" | "hold") {
      const g = world({ seed, route, mode });
      let moment: Moment | undefined;
      while (g.now < FORK && !g.tide.acts.length) moment = advance(g);
      const event = JSON.stringify(g.tide.acts);
      if (check !== undefined && check !== event)
        throw Error("Mismatched pre-payment states");
      check = event;
      g.run();
      g.tank.check();
      return focal(g, moment);
    }
    return {
      give: run("give"),
      burn: run("burn"),
      hold: run("hold"),
      ...group(route, "open"),
    };
  };
  return {
    seed,
    contact: arm("contact"),
    gap: arm("gap"),
    silent: group("contact", "silent"),
  };
}
