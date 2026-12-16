import {
  advance,
  changeBridge,
  triple,
  type World,
  type Event,
} from "./watch.ts";
import {
  editable,
  make,
  to,
  route,
  same,
  findLoose,
  follows,
  END,
  type Mode,
  type Setup,
} from "./measure.ts";
import { stack } from "./source.ts";

// Look ahead on a different simulation to identify actual events to
// navigate to. Only an explicitly selected intervention can modify a run.
export class Replay {
  horizon: number;
  scene: Event[] = [];
  baseline: Event | undefined;
  w: World;
  mode: Mode;
  fork = false;
  expected: Event | undefined;
  returned = false;
  private snapshots = new Map<number, World>();
  constructor(
    readonly setup: Setup,
    mode: Mode = "untouched",
  ) {
    const wild = setup.source === "sea";
    this.horizon = wild ? 2400 : END;
    this.mode = "untouched";
    this.w = make(setup);
    const all = to(make(setup), this.horizon).records;
    if (wild) {
      const { verified, pairs } = findLoose(all, true);
      this.scene =
        verified.sort((x, y) => y[0].edges.length - x[0].edges.length)[0] ??
        pairs.find(([a, b]) => b.parent === a.id) ??
        [];
      if (this.scene.length === 3 && setup.policy === "flow") {
        const [a, b, c] = this.scene;
        this.baseline = b;
        this.expected = c;
        this.returned = true;
        if (mode === "muted" || mode === "dispersed") {
          this.mode = mode;
          this.seek(Math.min(this.horizon, b.tick + 210));
          this.returned = this.w.records.some(
            (e) => e.tick === c.tick && e.complete && same(c.edges, e.edges),
          );
          this.scene = [a, b];
          const later = this.w.records.find(
            (r) => triple(a, b, r) && follows(b, r, true),
          );
          if (later) this.scene.push(later);
          this.seek(0);
        }
      }
      return;
    }
    const { a, bs, cs, fork } = route(all, setup.source);
    this.fork = fork;
    if (!a) return;
    this.scene = [a];
    // For viewing, show a verified relay when one exists. Interventions
    // in the survey prospectively take the first eligible B.
    const testable = setup.source === "22" && setup.policy === "flow";
    const b =
      (testable ? bs.find(editable) : undefined) ??
      bs.find((x) => cs.some((c) => c.parent === x.id)) ??
      bs[0];
    if (!b) return;
    this.scene.push(b);
    const c = cs.find((c) => c.parent === b.id);
    if (c) {
      this.scene.push(c);
      this.expected = c;
      this.returned = true;
    }
    if (!testable || !editable(b)) return;
    this.baseline = b;
    if (mode === "untouched") return;
    this.mode = mode;
    this.seek(this.horizon);
    this.returned =
      !!c &&
      this.w.records.some(
        (e) => e.complete && e.tick === c.tick && same(c.edges, e.edges),
      );
    const wanted = stack(mode === "edited" ? "23" : "22", b.centre).sort(
      (x, y) => x - y,
    );
    const middle = this.w.records.find(
      (e) => e.complete && e.tick === b.tick && same(wanted, e.edges),
    );
    this.scene = [a];
    if (middle) {
      this.scene.push(middle);
      const child = this.w.records.find(
        (e) => e.code === middle.code && triple(a, middle, e),
      );
      // A deliberate edit breaks the attribution from A to B.
      const editedChild =
        mode === "edited"
          ? this.w.records.find(
              (e) =>
                e.code === "23" &&
                e.parent === middle.id &&
                !a.grains.some((g) => e.grains.includes(g)),
            )
          : undefined;
      if (child ?? editedChild) this.scene.push((child ?? editedChild)!);
    }
    this.seek(0);
  }
  get now() {
    return this.w.sea.t;
  }
  seek(t: number) {
    t = Math.max(0, Math.floor(t));
    if (t < this.now) {
      let n = t - (t % 80);
      while (n > 0 && !this.snapshots.has(n)) n -= 80;
      this.w = n ? structuredClone(this.snapshots.get(n)!) : make(this.setup);
    }
    while (this.now < t) {
      const b = this.baseline;
      const cut =
        b &&
        this.now === b.tick - 1 &&
        (this.mode === "muted" || this.mode === "dispersed")
          ? {
              bonds: new Set(b.edges),
              mode:
                this.mode === "muted"
                  ? ("silent" as const)
                  : ("scatter" as const),
            }
          : undefined;
      advance(this.w, cut);
      if (
        b &&
        this.mode === "edited" &&
        this.now === b.tick - 1 &&
        !changeBridge(this.w, b.centre)
      )
        throw Error("Edit unavailable");
      if (this.now <= this.horizon && this.now % 80 === 0)
        this.snapshots.set(this.now, structuredClone(this.w));
      if (this.now > this.horizon && this.w.records.length > 1200)
        this.w.records.splice(0, 400);
      if (this.now > this.horizon && this.now % 480 === 0) {
        this.snapshots.set(this.now, structuredClone(this.w));
        const late = [...this.snapshots.keys()].filter((n) => n > this.horizon);
        if (late.length > 14) this.snapshots.delete(late[0]);
      }
    }
  }
}
