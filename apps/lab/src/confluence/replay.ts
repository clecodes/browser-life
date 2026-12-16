import { Tank, type Motif } from "./tank.ts";
import { END, type Trial } from "./start.ts";
import type { Event } from "../wake/watch.ts";
import { points, edges, X, Y, wrap } from "../wake/water.ts";

export const examples: Record<string, Trial> = {
  four: { seed: 2237, mode: "early", hazard: 0 },
  pair: { seed: 2110, mode: "once" },
  overlap: { seed: 2226, mode: "early" },
  storm: { seed: 4076, mode: "early", start: "none", stormNoise: true },
  trait: { seed: 2075, start: "mixed", mutate: true },
  loss: { seed: 2311 },
  loose: { seed: 3001, perLayer: 0, mutate: true },
};

export function scores(t: Tank) {
  const rows = [0, 1, 2].map((j) => t.motifs.filter((m) => m.stage === j));
  const full = rows[2].filter((m) => m.exact && m.joined);
  return {
    meetings: t.connections.filter((o) => o.separate && o.live).length,
    pay: t.film.adhesionCost,
    a: rows[0].length,
    b: rows[1].length,
    c: rows[2].length,
    exact: new Set(full.map((m) => m.event.id)).size,
    copied: rows[2].reduce((n, m) => n + m.inherited.length, 0),
  };
}

export class Replay {
  current: Tank;
  readonly scene: Event[] = [];
  readonly selected: Motif[] = [];
  readonly ids: number[] = [];
  readonly meetings: number[] = [];
  readonly stop: number;
  constructor(readonly cfg: Trial) {
    this.current = new Tank(cfg);
    this.stop = cfg.perLayer === 0 ? 6000 : END;
    if (!cfg.perLayer && cfg.perLayer !== undefined) return;
    // Look ahead only to select navigation points. Every displayed frame
    // and both counters are computed again from the original water.
    const full = new Tank(cfg).run(END, true);
    full.check();
    const size = (m: Motif) =>
      full.motifs.filter((n) => n.event === m.event && n.stage === m.stage)
        .length;
    const priority = (m: Motif) =>
      (m.joined && m.exact ? 100 : 0) +
      m.stage * 20 +
      size(m) +
      (m.inherited.length ? 5 : 0);
    const best = full.motifs
      .slice()
      .sort((a, b) => priority(b) - priority(a))[0];
    if (best) {
      for (let m: Motif | undefined = best; m; m = m.parent)
        this.scene.unshift(m.event);
      this.selected.push(
        ...full.motifs.filter((m) => this.scene[m.stage] === m.event),
      );
      this.ids.push(
        ...this.selected.filter((m) => m.stage === 0).map((m) => m.id),
      );
    }
    const meetings = full.connections.filter((o) => o.live && o.separate);
    const relevant = meetings.filter((o) =>
      o.pair.every((id) => this.ids.includes(id)),
    );
    this.meetings.push(
      ...new Set((relevant.length ? relevant : meetings).map((o) => o.tick)),
    );
  }
  seek(t: number) {
    if (t > this.stop || !Number.isInteger(t) || t < 0)
      throw Error("Invalid seek");
    if (t < this.current.now) this.current = new Tank(this.cfg);
    this.current.run(t);
    this.current.check();
  }
  layer() {
    const t = this.current;
    const colours = new Map<number, number>();
    this.ids.forEach((id, j) => {
      for (const k of t.founders[id].edges) colours.set(k, [0, 1, 2, 4][j % 4]);
    });
    for (const m of this.selected)
      if (m.stage && t.now < m.event.tick) {
        for (const k of m.links) {
          const b = t.w.bonds.get(k);
          if (b && b.born >= m.event.first && this.ids.includes(m.id))
            colours.set(k, [0, 1, 2, 4][this.ids.indexOf(m.id) % 4]);
        }
      }
    return colours;
  }
  focus() {
    const t = this.current.now;
    if (!this.scene.length) return;
    const centre = (e: Event) => {
      const sites = e.edges.flatMap((k) => [
        points[edges[k].a],
        points[edges[k].b],
      ]);
      const a = sites[0],
        n = sites.length;
      return {
        x: a.x + sites.reduce((x, b) => x + wrap(b.x - a.x, X), 0) / n,
        y: a.y + sites.reduce((y, b) => y + wrap(b.y - a.y, Y), 0) / n,
        h: sites.reduce((h, b) => h + b.h, 0) / n,
      };
    };
    const p = centre(this.scene[0]);
    for (let i = 1; i < this.scene.length; i++) {
      const other = centre(this.scene[i]);
      const v = Math.min(1, Math.max(0, (t - this.scene[i - 1].tick + 1) / 12));
      const u = v * v * (3 - 2 * v);
      p.x += wrap(other.x - p.x, X) * u;
      p.y += wrap(other.y - p.y, Y) * u;
      p.h += (other.h - p.h) * u;
    }
    return p;
  }
}
