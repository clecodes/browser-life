import { history, remember } from "./history.ts";
import {
  BLANK, COST, FADE, SIDE, SIZE, clockKey, compose, create as plant,
  index, mix, pair,
} from "../recursive/cascade/kernel.ts";

export { BLANK, COST, FADE, SIDE, SIZE, index, label } from "../recursive/cascade/kernel.ts";
export const EMPTY = 65535;
export const SLOTS = 2 * SIZE;
export type Mode = "live" | "local" | "fixed" | "decay" | "turned" | "lateral";

// Signed shortest offset, including a fixed choice at the antipode.
export function delta(a: number, b: number) {
  return (b - a + SIDE * 1.5) % SIDE - SIDE / 2;
}
export function span(i: number, j: number) {
  return Math.max(Math.abs(delta(i % SIDE, j % SIDE)),
                  Math.abs(delta(Math.floor(i / SIDE), Math.floor(j / SIDE))));
}
export function turn(i: number, j: number) {
  const x = i % SIDE, y = Math.floor(i / SIDE);
  return index(x - delta(y, Math.floor(j / SIDE)), y + delta(x, j % SIDE));
}

function sockets() {
  return {
    to: new Uint16Array(SLOTS).fill(EMPTY),
    until: new Float64Array(SLOTS),
    // The remaining columns are for observation. They cannot affect proposals.
    born: new Float64Array(SLOTS),
    length: new Uint8Array(SLOTS),
    depth: new Uint32Array(SLOTS),
    writer: new Uint16Array(SLOTS),
    donor: new Uint16Array(SLOTS),
    inputs: new Uint8Array(SLOTS),
    parents: new Uint8Array(SLOTS),
    widest: new Uint8Array(SLOTS),
    uses: new Uint32Array(SLOTS),
    firstUse: new Float64Array(SLOTS),
    fired: new Float64Array(SLOTS),
    paid: new Float64Array(SLOTS),
    // A driven twin can record traffic without changing the graph it reads.
    observed: new Float64Array(SLOTS),
    firingRule: new Uint8Array(SLOTS),
  };
}
function counters() {
  return {
    attempts: 0, remoteLight: 0, enabled: 0, collisions: 0, cuts: 0,
    writes: 0, changes: 0, products: 0, reused: 0, mutations: 0, fades: 0,
    draws: 0, carried: 0, far: 0, funded: 0, built: 0, expired: 0, extended: 0,
    joined: 0, proven: 0, peak: 0,
  };
}
export function create(seed: number, record = false) {
  const { current, next, marked } = plant(seed);
  return {
    seed, tick: 0, lastReach: 0, current, next, marked, wires: sockets(), totals: counters(),
    history: record ? history(SLOTS) : undefined,
    // One winning proposal per source. Only touched indices are reset.
    claims: new Uint16Array(SIZE).fill(EMPTY),
    candidates: new Uint16Array(SIZE),
    offers: new Uint16Array(SIZE),
    adopted: new Uint8Array(SIZE),
  };
}
export type World = ReturnType<typeof create>;
export type Wires = World["wires"];

export function lifetime(length: number) {
  return Math.floor(120000 / (32 + length));
}
export function bridge(g: Wires, slot: number) {
  return g.parents[slot] === 2 && g.length[slot] > g.widest[slot];
}

// Only changes which use a real, unmutated composition distinct from both
// inputs earn a construction opportunity. Paid inputs can extend their lease.
function pay(w: World, g: Wires, s: number, t: number, renew: boolean) {
  const log = w.wires;
  log.paid[s] = t;
  if (log.observed[s] !== g.born[s]) {
    log.observed[s] = g.born[s];
    if (bridge(g, s)) w.totals.proven++;
    log.uses[s] = 0;
    log.firstUse[s] = t;
  }
  log.uses[s]++;
  if (renew) {
    const duration = lifetime(span(s >> 1, g.to[s]));
    const until = Math.min(t + duration, g.until[s] + Math.floor(duration / 8));
    if (until > g.until[s]) w.totals.extended++;
    g.until[s] = until;
  }
}

function install(w: World, source: number, clock: number, lateral: boolean) {
  const i = w.claims[source], donor = w.offers[source], g = w.wires;
  let j = donor;
  if (lateral) {
    j = turn(source,donor);
    if (mix(clock ^ i ^ 0xf196e39b) & 1) j = turn(source,turn(source,j));
  }
  w.claims[source] = EMPTY;
  const s = 2 * source;
  if (g.to[s] === j || g.to[s+1] === j) return;
  const slot = g.to[s] === EMPTY ? s : s + 1;
  if (g.to[slot] !== EMPTY) return;
  const length = span(source, j);
  const used = w.adopted[i];
  const a = 2 * i, b = a + 1;
  const left = (used & 1) !== 0, right = (used & 2) !== 0;
  g.to[slot] = j;
  g.born[slot] = w.tick;
  g.until[slot] = w.tick + lifetime(length);
  g.length[slot] = length;
  g.writer[slot] = i;
  g.donor[slot] = donor;
  const x = w.next.table[source], y = w.next.table[donor];
  g.inputs[slot] = mix(clock ^ i ^ 0xaab4d9a1) & 1 ? (x << 4) | y : (y << 4) | x;
  g.parents[slot] = +left + +right;
  g.depth[slot] = 1 + Math.max(left ? g.depth[a] : 0, right ? g.depth[b] : 0);
  g.widest[slot] = Math.max(left ? g.length[a] : 0, right ? g.length[b] : 0);
  g.firstUse[slot] = g.observed[slot] = g.fired[slot] = g.paid[slot] = g.uses[slot] = 0;
  if (w.history) remember(w.history,slot,j,i,used,w.tick);
  w.totals.built++;
  if (bridge(g, slot)) w.totals.joined++;
}

// "turned" is an externally driven comparison. It reads the live graph before
// its owner steps and never pays into that graph. Fixed holds the graph at fork.
export function step(w: World, mode: Mode = "live", mutate = true, driver?: World, sideways = false) {
  if (mode === "turned" && (!driver || driver === w || driver.tick !== w.tick)) {
    throw Error("A turned comparison needs its unadvanced twin");
  }
  const t = w.tick + 1, clock = clockKey(w.seed, t);
  const { table, age, origin } = w.current, next = w.next;
  const g = mode === "turned" ? driver!.wires : w.wires;
  const renew = mode === "live" || mode === "lateral";
  const build = renew || mode === "decay";
  const totals = w.totals;
  let marked = 0, candidates = 0, reach = 0;
  for (let i = 0; i < SIZE; i++) {
    const k = mix(clock ^ i);
    let out = table[i], witness = origin[i], elapsed = Math.min(FADE, age[i] + 1);
    let used = 0, attempts = 0;
    const s = i * 2;
    const local = pair(i, k, false, true);
    let p = local >>> 16, q = local & 65535;
    if (mode !== "local") {
      // Draws are independent of site state, so the turned twin sees the
      // same schedule of opportunities even after charge histories diverge.
      const choose = mix(k ^ 0xa93cd315);
      if (g.to[s] !== EMPTY && (choose & 255) < 248) {
        attempts++;
        p = mode === "turned" ? turn(i,g.to[s]) : g.to[s];
        if (table[p] !== BLANK) used |= 1;
        else p = local >>> 16;
      }
      if (g.to[s+1] !== EMPTY && ((choose >>> 8) & 255) < 248) {
        attempts++;
        q = mode === "turned" ? turn(i,g.to[s+1]) : g.to[s+1];
        if (table[q] !== BLANK) used |= 2;
        else q = local & 65535;
      }
      if (attempts) totals.attempts++;
      if (used) totals.draws++;
      if (p === q) totals.collisions++;
    }
    const first = table[p], second = table[q], result = compose(first, second);
    if (p !== q && result !== BLANK && age[i] >= COST &&
        (age[p] < 3 || age[q] < 3 || !(k & 0x1ff0))) {
      const draw = mix(k ^ 0x94d049bb);
      const mutated = mutate && (draw & 0xff00) === 0;
      out = result;
      if (mutated) {
        out ^= (1 + (draw >>> 16) % 3) << (draw & 4 ? 2 : 0);
        totals.mutations++;
      }
      elapsed = 0;
      witness = 0;
      totals.writes++;
      if (out !== table[i]) totals.changes++;
      if (used & 1) {
        w.wires.fired[s] = t;
        w.wires.firingRule[s] = first;
      }
      if (used & 2) {
        w.wires.fired[s+1] = t;
        w.wires.firingRule[s+1] = second;
      }
      if (out !== table[i] && !mutated && out !== first && out !== second) {
        totals.products++;
        witness = origin[p] || origin[q] ? 2 : 1;
        if (witness === 2) totals.reused++;
        if (used) {
          const distance = Math.max(used & 1 ? g.length[s] : 0, used & 2 ? g.length[s+1] : 0);
          reach = Math.max(reach,distance);
          totals.carried++;
          if (distance >= 8) totals.far++;
          if (totals.peak < distance) totals.peak = distance;
          // Same receiver and random draws, substituting its local pair
          // for this one write only. This diagnostic changes no dynamics.
          const u = local >>> 16, v = local & 65535;
          if (compose(table[u],table[v]) !== result ||
              (age[u] >= 3 && age[v] >= 3 && (k & 0x1ff0))) totals.enabled++;
          if ((k & 0x1ff0) && ((used & 1) || age[p] >= 3) &&
              ((used & 2) || age[q] >= 3)) totals.remoteLight++;
          if (used & 1) pay(w,g,s,t,renew);
          if (used & 2) pay(w,g,s+1,t,renew);
        }
        if (build) {
          const forward = mix(clock ^ i ^ 0xaab4d9a1) & 1;
          const owner = forward ? p : q, peer = forward ? q : p;
          if (span(owner,peer) > 1) {
            totals.funded++;
            const other = w.claims[owner];
            if (other === EMPTY) w.candidates[candidates++] = owner;
            if (other === EMPTY || mix(clock ^ i ^ 0x6ef7e456) < mix(clock ^ other ^ 0x6ef7e456)) {
              w.claims[owner] = i;
              w.offers[owner] = peer;
              w.adopted[i] = used;
            }
          }
        }
      }
    } else if (age[i] >= FADE && out !== BLANK) {
      totals.fades++;
      out = BLANK;
      witness = 0;
    }
    next.table[i] = out;
    next.age[i] = elapsed;
    next.origin[i] = witness;
    if (out !== BLANK) marked++;
  }
  w.lastReach = reach;
  w.tick = t;
  w.next = w.current;
  w.current = next;
  w.marked = marked;
  if (build) {
    // Installation cannot overwrite a live parent, even on its final tick.
    for (let n = 0; n < candidates; n++) install(w, w.candidates[n], clock, sideways || mode === "lateral");
    for (let s = 0; s < SLOTS; s++) {
      if (g.to[s] !== EMPTY && g.until[s] <= t) {
        g.to[s] = EMPTY;
        totals.expired++;
      }
    }
  }
}

export function inside(i: number, centre: number, radius: number) {
  const dx = delta(i % SIDE, centre % SIDE);
  const dy = delta(Math.floor(i / SIDE), Math.floor(centre / SIDE));
  return dx*dx + dy*dy <= radius*radius;
}

export type Tool = "cut" | "erase" | "spark";
export function edit(w: World, tool: Tool, centre: number, radius = 4) {
  if (!Number.isInteger(centre) || centre < 0 || centre >= SIZE || !Number.isInteger(radius) ||
      radius < 0 || radius >= SIDE/2) throw Error("Invalid brush");
  const g = w.wires;
  let changed = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx*dx + dy*dy > radius*radius) continue;
      const i = index(centre % SIDE + dx, Math.floor(centre / SIDE) + dy);
      if (tool === "cut") {
        for (let s = 2*i; s < 2*i + 2; s++) {
          if (g.to[s] === EMPTY) continue;
          g.to[s] = EMPTY;
          w.totals.cuts++;
          changed++;
        }
      } else if (w.current.table[i] !== BLANK) {
        if (tool === "erase") {
          w.current.table[i] = BLANK;
          w.current.origin[i] = 0;
          w.marked--;
          changed++;
        } else if (tool === "spark" && w.current.age[i] >= COST) {
          w.current.age[i] = 0;
          changed++;
        }
      }
    }
  }
  return changed;
}
