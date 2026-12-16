import {
  link,
  shift,
  above,
  points,
  heat,
  current,
  key,
  N,
} from "../../wake/water.ts";
import { water, type Change } from "../../wake/physics.ts";
import { observe } from "../../wake/watch.ts";
import type { Spec, Sim } from "../measure.ts";

const steps = points.map(({ h }, i) => [
  ...Array.from({ length: 6 }, (_, d) => shift(i, d)),
  above(i, h + 1),
  above(i, h - 1),
]);
const address = points.map((_, i) =>
  [0, 6, 7].map((d) => link(i, steps[i][d])),
);
type Line = { depth: number; seen: Set<number>; release: number };
type Dock = {
  mom: number[];
  kid: number[];
  born: number;
  history: Line;
  exact: boolean;
};
export type Copy = {
  ids: number[];
  sequences: string[];
  formed: number;
  first?:number;
  released: number;
  previous: number;
  depth: number;
};
export type Frame = {
  t: number;
  east: Int32Array;
  west: Int32Array;
  birth: Int32Array;
  pair: Int32Array;
  via: Int32Array;
  sourceBorn: Int32Array;
  types: Uint8Array;
  recent: number[];
  apart: (a: number, p: number[]) => boolean;
};
// Optional boundary for Relay. The core retains ownership of all particle
// motion and bond draws. No observer or copy history is exposed here.
export type Contacts = {
  east: Int32Array;
  west: Int32Array;
  birth: Int32Array;
  pair: Int32Array;
  weak: Int32Array;
  pos: Int32Array;
  grid: Int32Array;
};
export type Surface = {
  init: (c: Contacts) => void;
  start: (t: number) => void;
  drop: (u: number) => void;
  held: (u: number) => boolean;
  accept: (u: number, v: number, draw: number, rate: number) => boolean;
  joined: (u: number, template: number) => void;
  // Once all breaks and joins have settled, before any observer sees them.
  finish?: (apart: Frame["apart"]) => void;
};
export type Rules = {
  surface?: Surface;
  // Numerical runs need display buffers only on census ticks.
  displayEvery?: number;
  audit?: { tick: number; snapshot: (state: string) => void };
  loss?: (
    t: number,
    east: Int32Array,
    west: Int32Array,
    types: Uint8Array,
  ) => Uint8Array;
  inspect?: (f: Frame) => void;
  onCopy?: (record: Copy) => void;
  blind?: boolean;
  plain?: boolean;
  n?: number;
  end?: number;
  rung?: (temp: number, t: number, u: number) => number;
  backbone?: (
    u: number,
    v: number,
    paired: boolean,
    t: number,
    types: Uint8Array,
  ) => number;
};
export function mobile(seed: number, rule: Rules = {}): Sim {
  const n = rule.n ?? 384,
    end = rule.end ?? 4800,
    s = water(seed),
    w = observe(s);
  s.free.fill(0);
  s.next.fill(0);
  const types = new Uint8Array(n + 1),
    arr = () => new Int32Array(n + 1),
    pos = arr(),
    east = arr(),
    west = arr(),
    pair = arr(),
    birth = arr(),
    weak = arr(),
    via = arr(),
    sourceBorn = arr();
  const grid = new Int32Array(N);
  const order = Array.from({ length: N }, (_, i) => i).sort(
    (a, b) => key(seed, 0, a) - key(seed, 0, b) || a - b,
  );
  for (let u = 1; u <= n; u++) {
    types[u] = u % 2;
    grid[(pos[u] = order[u - 1])] = u;
    s.free[pos[u]] = u;
  }
  const surface = rule.surface;
  surface?.init({ east, west, birth, pair, weak, pos, grid });
  const counter: Record<string, number> = {};
  for (const k of [
    "docked",
    "eligible",
    "released",
    "exact",
    "serial",
    "rungs",
    "moved",
    "formed",
    "lost",
  ])
    for (const p of ["", "early_"]) counter[p + k] = 0;
  let depth = 0,
    total = 0,
    last = "No separated copy yet.",
    stock = 0;
  let copy: Copy | undefined;
  const pending: Dock[] = [],
    line = new Map<number, Line>();
  const count = (k: string, x = 1) => {
    counter[(s.t <= end / 2 ? "early_" : "") + k] += x;
  };
  // Rigid motion through empty space only. No rotation or overlap.
  const visit = arr(),
    queue = arr();
  let stamp = 0;
  function flood(start: number) {
    stamp++;
    let size = 1;
    visit[start] = stamp;
    queue[0] = start;
    for (let i = 0; i < size; i++) {
      const u = queue[i];
      for (const v of [west[u], east[u], pair[u]])
        if (v && visit[v] !== stamp) {
          visit[v] = stamp;
          queue[size++] = v;
        }
    }
    return size;
  }
  function apart(a: number, p: number[]) {
    flood(a);
    return p.every((x) => visit[x] !== stamp);
  }
  function translate(start: number, d: number) {
    const size = flood(start);
    for (let j = 0; j < size; j++) {
      if (surface?.held(queue[j])) return;
      const k = steps[pos[queue[j]]][d];
      if (k < 0 || (grid[k] && visit[grid[k]] !== stamp)) return;
    }
    for (let j = 0; j < size; j++) grid[pos[queue[j]]] = 0;
    for (let j = 0; j < size; j++) {
      const u = queue[j];
      grid[(pos[u] = steps[pos[u]][d])] = u;
    }
    count("moved", size);
  }
  const word = (ids: number[]) =>
    ids.map((i) => (types[i] ? "B" : "A")).join("");
  function complete(a: number) {
    const b = east[a],
      c = east[b];
    if (!a || !c) return;
    const x = pair[a],
      y = pair[b],
      z = pair[c],
      t = s.t;
    if (
      !x ||
      !y ||
      !z ||
      east[x] !== y ||
      east[y] !== z ||
      birth[x] >= t ||
      birth[y] >= t
    )
      return;
    count("docked");
    if (
      via[a] !== x ||
      via[b] !== y ||
      sourceBorn[a] !== birth[x] ||
      sourceBorn[b] !== birth[y]
    )
      return;
    const mom = [x, y, z],
      kid = [a, b, c];
    const history = line.get(x) ?? { depth: 0, seen: new Set(mom), release: 0 };
    if (
      history.release >= Math.min(birth[a], birth[b]) ||
      kid.some((g) => history.seen.has(g))
    )
      return;
    count("eligible");
    const exact =
      (types[x] !== types[y] || types[y] !== types[z]) &&
      mom.every((u, i) => types[u] !== types[kid[i]]);
    pending.push({ mom, kid, born: t, history, exact });
  }
  function settle() {
    let j = 0;
    for (const rec of pending) {
      const { mom, kid, history } = rec,
        [a, b, c] = kid;
      if (
        east[a] !== b ||
        east[b] !== c ||
        birth[a] > rec.born ||
        birth[b] > rec.born
      )
        continue;
      flood(a);
      if (mom.some((x) => visit[x] === stamp)) {
        pending[j++] = rec;
        continue;
      }
      count("released");
      if (!rec.exact) continue;
      count("exact");
      if (history.depth) count("serial");
      const level = history.depth + 1;
      line.set(a, {
        depth: level,
        release: s.t,
        seen: new Set([...history.seen, ...kid]),
      });
      const ids = [...history.seen, ...kid];
      if (ids.length !== (level + 1) * 3 || new Set(ids).size !== ids.length)
        throw Error("Reused material");
      const sequences = Array.from({ length: level + 1 }, (_, i) =>
        word(ids.slice(i * 3, i * 3 + 3)),
      );
      copy = {
        depth: level,
        ids,
        sequences,
        formed: rec.born,
        first:Math.min(birth[a],birth[b]),
        released: s.t,
        previous: history.release,
      };
      rule.onCopy?.(copy);
      total++;
      depth = Math.max(depth, level);
      if (level >= depth)
        last =
          sequences.join(" → ") +
          " · tick " +
          s.t +
          " · grains " +
          ids.join(", ");
    }
    pending.length = j;
  }
  const side = (u: number, v: number) =>
    points[pos[v]].h > points[pos[u]].h ? 1 : 2;
  function step() {
    const t = ++s.t,
      temp = heat(t),
      d = current(t);
    const log: Change = {
      joined: [],
      broken: [],
      flashes: [],
      emitted: [],
      lit: new Set(),
    };
    const toss = (u: number, k: number) => key(seed, t, k * 4096 + u) & 1023;
    const loss = rule.loss?.(t, east, west, types);
    // Snapshot all outgoing deposits before any same-step contact is cut.
    if (surface) {
      surface.start(t);
      for (let u = 1; u <= n; u++) {
        if (east[u] && toss(u, 11) < (loss?.[u] ?? 2)) surface.drop(u);
      }
    }
    function lose(e: number) {
      log.broken.push(e);
      stock--;
    }
    for (let u = 1; u <= n; u++) {
      const v = east[u],
        r = pair[u];
      if (v && toss(u, 11) < (loss?.[u] ?? 2)) {
        lose(address[pos[u]][0]);
        line.delete(u);
        line.delete(west[u]);
        east[u] = west[v] = 0;
      }
      if (r > u && toss(u, 12) < (rule.rung?.(temp, t, u) ?? 3 + (temp >> 5))) {
        lose(address[pos[u]][side(u, r)]);
        pair[u] = pair[r] = 0;
      }
    }
    for (let i = 0; i < 48; i++) {
      const r = key(seed, t, i + 75000);
      translate(1 + (r % n), r >>> 29 === 0 ? d : (r >>> 20) & 7);
    }
    const form = (e: number) => {
      stock++;
      log.joined.push(e);
    };
    // Only the lower endpoint attempts each vertical pair.
    for (let u = 1; u <= n; u++)
      if (!pair[u]) {
        const v = grid[steps[pos[u]][6]];
        if (
          v &&
          !pair[v] &&
          (rule.blind || types[u] !== types[v]) &&
          toss(u, 13) < (rule.blind ? 80 : 160)
        ) {
          pair[u] = v;
          pair[v] = u;
          weak[u] = weak[v] = t;
          form(address[pos[u]][1]);
        }
      }
    const recent: number[] = [];
    for (let u = 1; u <= n; u++)
      if (!east[u]) {
        const v = grid[steps[pos[u]][0]];
        if (!v || west[v]) continue;
        const x = pair[u],
          y = pair[v],
          paired = !!x && !!y && side(u, x) === side(v, y);
        const rate =
          rule.backbone?.(u, v, paired, t, types) ??
          (paired && !rule.plain ? 192 : 1);
        const draw = toss(u, 14);
        if (surface ? !surface.accept(u, v, draw, rate) : draw >= rate) {
          continue;
        }
        east[u] = v;
        west[v] = u;
        birth[u] = t;
        via[u] = paired && east[x] === y && birth[x] < t ? x : 0;
        sourceBorn[u] = birth[x];
        surface?.joined(u, via[u]);
        recent.push(u);
        form(address[pos[u]][0]);
      }
    surface?.finish?.(apart);
    const triples = new Set<number>();
    for (const u of recent) {
      triples.add(u);
      triples.add(west[u]);
    }
    for (const u of triples) complete(u);
    settle();
    // Derived display buffers refresh below. The independent audit compares
    // mobile physics and pending lineage records before any fork action.
    if (rule.audit?.tick === t) {
      rule.audit.snapshot(
        JSON.stringify(
          { t, pos, grid, east, west, pair, birth, weak, via, sourceBorn, types,
            pending, line, counter, depth, total, last, stock, copy },
          (_, v) => v instanceof Set || v instanceof Map ? [...v] : v,
        ),
      );
    }
    rule.inspect?.({
      t,
      east,
      west,
      birth,
      pair,
      via,
      sourceBorn,
      types,
      recent,
      apart,
    });
    if (rule.displayEvery && t % rule.displayEvery) {
      let rungs = 0, links = 0;
      for (let u = 1; u <= n; u++) {
        if (pair[u] > u) rungs++;
        if (east[u]) links++;
      }
      if (stock !== rungs + links) throw Error("Contact ledger");
      count("rungs", rungs / (end / 2));
      count("formed", log.joined.length);
      count("lost", log.broken.length);
      return log;
    }
    for (const e of s.bonded) s.voltage[e] = 0;
    s.bonded.clear();
    w.bonds.clear();
    s.degree.fill(0);
    s.grain.fill(0);
    s.free.fill(0);
    let rungs = 0;
    function show(u: number, v: number, e: number, born: number) {
      s.voltage[e] = 1;
      s.bonded.add(e);
      w.bonds.set(e, { born, parent: 0, u, v });
    }
    for (let u = 1; u <= n; u++) {
      const i = pos[u],
        v = east[u],
        r = pair[u];
      if (v) show(u, v, address[i][0], birth[u]);
      if (r > u) {
        show(u, r, address[i][side(u, r)], weak[u]);
        rungs++;
      }
      s.degree[i] = +!!v + +!!west[u] + +!!r;
      if (s.degree[i]) s.grain[i] = u;
      else s.free[i] = u;
    }
    count("rungs", rungs / (end / 2));
    count("formed", log.joined.length);
    count("lost", log.broken.length);
    if (stock !== s.bonded.size) throw Error("Contact ledger");
    return log;
  }
  function check() {
    if (grid.filter(Boolean).length !== n) throw Error("Missing mass");
    for (let i = 1; i <= n; i++)
      if (
        grid[pos[i]] !== i ||
        (east[i] && west[east[i]] !== i) ||
        (pair[i] && pair[pair[i]] !== i)
      )
        throw Error("Port mismatch");
  }
  return {
    w,
    end,
    step,
    check,
    types,
    extras: () => ({ ...counter, depth }),
    copy: () => copy,
    trail: () => last,
    caption: () => total + " exact nonuniform releases · deepest line " + depth,
  };
}
export const spec: Spec = {
  name: "Shuttle",
  question: "Can a moving strand pass its sequence to fresh material twice?",
  arms: ["paired", "blind", "plain"],
  contrasts: [
    ["paired", "blind"],
    ["paired", "plain"],
  ],
  first: 26001,
  n: 24,
  create: (seed, arm) =>
    mobile(seed, { blind: arm === "blind", plain: arm === "plain" }),
};
