import type { Event } from "../wake/watch.ts";
import { matches } from "../haven/tank.ts";
import { Race, END, type Trial } from "./tank.ts";

// Only navigation looks ahead. The visible tank is always a fresh simulation.
export class Replay {
  readonly finish: number;
  readonly paths: Event[][] = [];
  readonly markers: { tick: number; side: number; stage: number }[] = [];
  readonly loose: boolean;
  current: Race;
  readonly scene: Event[] = [];
  constructor(
    readonly config: Trial,
    readonly intervention?: "rinse" | "drain",
  ) {
    this.loose = config.layout === "loose";
    this.finish = this.loose ? 2000 : END;
    const full = new Race(config);
    this.advance(full, this.finish, !this.loose);
    full.check();
    if (this.loose) {
      const events = new Map(full.w.records.map((e) => [e.id, e]));
      for (const c of full.w.records) {
        const b = events.get(c.parent),
          a = b && events.get(b.parent);
        if (
          a &&
          b &&
          c.edges.length >= 3 &&
          matches(a, b) &&
          matches(b, c) &&
          !c.grains.some((g) => a.grains.includes(g)) &&
          c.edges.length > (this.scene[0]?.edges.length ?? 0)
        )
          this.scene.splice(0, 3, a, b, c);
      }
      this.paths.push(this.scene);
      this.scene.forEach((e, stage) =>
        this.markers.push({ tick: e.tick, side: 0, stage }),
      );
    } else {
      for (const side of [0, 1]) {
        const lines = full.lines.filter((l) => l.side === side);
        const path: Event[] = [];
        for (const l of lines) {
          const a = l.root?.e;
          if (!a) continue;
          const c = l.c[0],
            b = (c ? l.b.find((x) => x.e.id === c.parent) : l.b[0])?.e;
          const attempt = [a, ...(b ? [b] : []), ...(c ? [c] : [])];
          if (attempt.length > path.length)
            path.splice(0, path.length, ...attempt);
          for (const [stage, list] of [[a], l.b.map((x) => x.e), l.c].entries())
            for (const e of list)
              if (e.tick <= this.finish)
                this.markers.push({ tick: e.tick, side, stage });
        }
        this.paths.push(path);
      }
    }
    this.current = new Race(config);
  }
  private advance(r: Race, t: number, prune = false) {
    if (this.intervention && !this.loose) {
      const original = r.lines[0];
      while (
        r.now < t &&
        !original.root &&
        original.initial.every((k) => r.w.bonds.get(k)?.born === 0)
      ) {
        r.step();
        if (original.root) {
          if (this.intervention === "rinse") r.film.rinse();
          else r.film.drainNew = true;
        }
      }
    }
    r.run(t, prune);
  }
  get now() {
    return this.current.now;
  }
  seek(t: number) {
    if (!Number.isInteger(t) || t < 0 || t > this.finish)
      throw Error("Invalid tick");
    if (t < this.now) this.current = new Race(this.config);
    this.advance(this.current, t);
    this.current.check();
  }
  layer() {
    const { w, lines } = this.current;
    const colours = new Map<number, number>();
    if (!this.loose) {
      const family = new Map<number, number>();
      for (const l of lines) {
        for (const k of l.initial)
          if (w.bonds.get(k)?.born === 0) colours.set(k, l.side);
        if (l.root) family.set(l.root.e.id, l.side);
        for (const x of l.b) family.set(x.e.id, l.side);
      }
      for (const [k, b] of w.bonds)
        if (family.has(b.parent)) colours.set(k, family.get(b.parent)!);
    }
    return colours;
  }
  stats(side: number) {
    const r = this.current;
    const lines = r.lines.filter((l) => l.side === side);
    const sum = (f: (l: (typeof lines)[number]) => number) =>
      lines.reduce((n, l) => n + f(l), 0);
    return {
      ...r.film.bills[side + 1],
      a: sum((l) => Number(!!l.root)),
      b: sum((l) => l.b.length),
      c: sum((l) => l.c.length),
      physical: sum((l) => l.physicalC.length),
      repeated: sum((l) =>
        l.c.reduce((n, e) => n + r.signals.get(e.id)!.repeated, 0),
      ),
    };
  }
}
