import { key, sin } from "../tidepool/water.ts";
import { faces, links, peer, sites } from "./lattice.ts";

export const LIFE = 132,
  STOCK = 460;
export type Regime = "print" | "drain" | "read" | "stand" | "sea";
export interface Bed {
  seed: number;
  time: number;
  units: number;
  salt: Uint16Array;
  bonds: Uint16Array;
  degree: Uint8Array;
  trace: Uint16Array;
  born: number;
  lost: number;
}
export function bath(seed: number, units = 0) {
  const s: Bed = {
    seed,
    time: 0,
    units,
    born: 0,
    lost: 0,
    salt: new Uint16Array(sites.length),
    bonds: new Uint16Array(links.length),
    degree: new Uint8Array(sites.length),
    trace: new Uint16Array(faces.length),
  };
  for (let i = 0; i < units; i++) s.salt[key(seed, 0, i) % sites.length]++;
  return s;
}
export function liquid(s: Bed) {
  let amount = 0;
  for (const count of s.salt) amount += count;
  return amount;
}
export function solid(s: Bed) {
  let amount = 0;
  for (const count of s.degree) if (count) amount++;
  return amount;
}
export const balance = (s: Bed) => liquid(s) + solid(s) - s.units;

export function tie(s: Bed, index: number) {
  const { a, b } = links[index];
  if (
    s.bonds[index] ||
    !(s.degree[a] || s.salt[a]) ||
    !(s.degree[b] || s.salt[b])
  )
    return false;
  if (s.degree[a]++ === 0) s.salt[a]--;
  if (s.degree[b]++ === 0) s.salt[b]--;
  s.bonds[index] = 1;
  s.born++;
  return true;
}
export function release(s: Bed, e: number) {
  const { a, b } = links[e];
  if (!s.bonds[e]) return;
  s.bonds[e] = 0;
  if (--s.degree[a] === 0) s.salt[a]++;
  if (--s.degree[b] === 0) s.salt[b]++;
  s.lost++;
}

function fluid(s: Bed, tide: number) {
  const flow = new Int16Array(s.salt.length);
  for (let i = 0; i < sites.length; i++) {
    const { edges, h } = sites[i];
    if (!s.salt[i]) continue;
    // At most one soluble unit leaves a site. Reversing vertical bias
    // changes who can arrive together. All reads precede the transfers.
    const r = key(s.seed, s.time, i);
    let j = peer(edges[r % edges.length], i);
    if (((r >>> 16) & 31) < 5) {
      const v = edges.find(
        (e) => links[e].vertical && (sites[peer(e, i)].h - h) * tide > 0,
      );
      if (v !== undefined) j = peer(v, i);
    }
    flow[i]--;
    flow[j]++;
  }
  for (let i = 0; i < flow.length; i++) s.salt[i] += flow[i];
}

function vacant(s: Bed, i: number, e: number) {
  // One axial contact and up to two lateral contacts per grain.
  // Acute bends are excluded to avoid three-site cliques.
  if (s.degree[i] >= 3) return false;
  if (!s.degree[i]) return true;
  const vertical = links[e].vertical,
    tail = sites[peer(e, i)];
  let lateral = 0;
  for (const j of sites[i].edges)
    if (s.bonds[j]) {
      if (links[j].vertical) {
        if (vertical) return false;
      } else if (!vertical) {
        if (++lateral >= 2) return false;
        const q = sites[peer(j, i)],
          x = q.q - tail.q,
          y = q.r - tail.r;
        if (x * x + x * y + y * y < 3) return false;
      }
    }
  return true;
}

export function light(t: number) {
  return 512 + (sin(Math.floor(((t % 320) * 360) / 320)) >> 1);
}
export function tide(t: number) {
  return sin(Math.floor(((t % 157) * 360) / 157));
}

// Each link excites the triangular and rectangular hollows touching it.
// Sites, types and contact identities are never written to the medium.
function expose(s: Bed, wild: boolean) {
  for (let e = 0; e < links.length; e++)
    if (s.bonds[e]) {
      const f = links[e].faces;
      if (
        wild &&
        (s.bonds[e] < 6 || key(s.seed, s.time, e + 4000) % 2048 > light(s.time))
      )
        continue;
      for (const j of f)
        s.trace[j] = Math.min(LIFE, s.trace[j] + (wild ? 9 : 10));
    }
}

function assemble(s: Bed, wild: boolean, glass: boolean) {
  const start = key(s.seed, s.time, 3771) % links.length;
  const lamp = light(s.time);
  for (let n = 0; n < links.length; n++) {
    const e = (n + start) % links.length;
    if (s.bonds[e]) continue;
    const { a, b, faces: f, vertical } = links[e];
    if (!(s.degree[a] || s.salt[a]) || !(s.degree[b] || s.salt[b])) continue;
    let hot = 0;
    for (const j of f) if (s.trace[j] >= 16) hot++;
    const full = glass ? f.length : vertical ? 6 : 4;
    const both = s.degree[a] && s.degree[b];
    // Independent collision, not a shape lookup. Missing one patch makes
    // the reaction much slower. A bare collision remains possible.
    const chance =
      hot === full
        ? 6800 + lamp * 3
        : hot === full - 1
          ? 42
          : wild
            ? both
              ? 560
              : s.degree[a] || s.degree[b]
                ? 98
                : 5
            : 0;
    const roll = key(s.seed, s.time, e + 1000);
    if (chance ? (roll & 65535) >= chance : (roll & 0xfffff) !== 0) continue;
    if (vacant(s, a, e) && vacant(s, b, e)) tie(s, e);
  }
}

function erode(s: Bed, wild: boolean) {
  const shear = Math.abs(tide(s.time));
  for (let e = 0; e < links.length; e++)
    if (s.bonds[e]) {
      const { a, b } = links[e];
      const end = s.degree[a] === 1 || s.degree[b] === 1;
      const wear = wild ? 45 + (end ? 230 : 0) + (shear >> 4) : 2;
      if (
        (key(s.seed, s.time, e + 6000) & 65535) < wear ||
        (wild && s.bonds[e] > 540)
      )
        release(s, e);
      else if (s.bonds[e] < 65535) s.bonds[e]++;
    }
}
export function step(s: Bed, phase: Regime, glass = false) {
  s.time++;
  for (let j = 0; j < s.trace.length; j++) if (s.trace[j]) s.trace[j]--;
  if (phase === "print") {
    expose(s, false);
    return;
  }
  if (phase === "drain") return;
  const wild = phase === "sea";
  fluid(s, tide(s.time));
  erode(s, wild);
  if (phase !== "stand") assemble(s, wild, glass);
  if (wild) expose(s, true);
}
