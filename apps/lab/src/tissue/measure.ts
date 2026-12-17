// Tissue gate measures (cells rung). Everything is computed from a Snapshot alone: no kernel internals.
// Definitions are SPEC.md section 4. GATES holds every threshold and is hashed into each report.
import { HEIGHT, WIDTH, N, type Snapshot } from "./kernel.ts";

export const SNAP_EVERY = 100;

export const GATES = Object.freeze({
  droplet: Object.freeze({ mask: 5, minSize: 20, minCore: 16, minH: 24, bothMin: 8, coreMask: 5, coreCompMin: 3, divisionParentMin: 40 }),
  overlap: 0.3,
  cells: Object.freeze({
    steps: 12000,
    lastThirdFrom: 8000,
    dropletsMin: 12,
    bothCoresMedian: 0.6,
    wrapMedian: 0.8,
    purityMedian: 0.8,
    divisionsMin: 6,
    stableRatio: 0.9,
    noFoodRatio: 0.5,
  }),
  clusters: Object.freeze({
    steps: 20000,
    aliveMin: 12,
    clusterSizeMin: 3,
    clustersMin: 2,
    persistRatio: 0.8,
    lumensMin: 2,
    entombedMax: 0.15,
    mortarFractionMax: 0.15,
    divisionsLastThirdMin: 2,
    netMergeFractionMax: 0.25,
    lockBeatsFusionRatio: 0.5,
    lockBeatsFusionMinRef: 4,
  }),
  vessels: Object.freeze({
    steps: 30000,
    phiMedianMin: 0.35,
    phiMinMin: 0.2,
    minOpenMin: 0.1,
    spreadMin: 4,
    scalesMin: 2,
    chanAreaMin: 0.05,
    ablationFactor: 2,
    ablationMargin: 0.02,
    erosionPhiMargin: 0.1,
  }),
});

export function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function gatesHash(): string {
  return fnv(JSON.stringify(GATES));
}

export interface Components {
  label: Uint16Array;
  count: number;
  sizes: number[]; // index by label (0 unused)
}

/** Connected components of `mask`: y periodic, x not; 4- or 8-connected. */
export function labelComponents(mask: Uint8Array, eight = false): Components {
  const label = new Uint16Array(N);
  const sizes: number[] = [0];
  const stack = new Int32Array(N);
  let count = 0;
  for (let s = 0; s < N; s++) {
    if (!mask[s] || label[s]) continue;
    count++;
    let sp = 0;
    stack[sp++] = s;
    label[s] = count;
    let size = 0;
    while (sp > 0) {
      const i = stack[--sp];
      size++;
      const x = i & (WIDTH - 1);
      const y = i >> 7;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (!eight && dx !== 0 && dy !== 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= WIDTH) continue;
          const j = ((y + dy + HEIGHT) & (HEIGHT - 1)) * WIDTH + nx;
          if (mask[j] && !label[j]) {
            label[j] = count;
            stack[sp++] = j;
          }
        }
      }
    }
    sizes.push(size);
  }
  return { label, count, sizes };
}

export interface Droplet {
  id: number; // component label
  size: number;
  coreUnits: number;
  hUnits: number;
  c1: number;
  c2: number;
  both: boolean;
  /** undefined wrap (no core-mask site with an outside neighbour) is stored as -1 */
  wrap: number;
  purity: number;
  /** raw tallies for the pooled (non-gating) variants */
  outsideNeighbours: number;
  hNeighbours: number;
  coreSiteUnits: number;
  coreSiteAll: number;
}

export interface SnapDroplets {
  step: number;
  label: Uint16Array;
  droplets: Droplet[];
  byId: Map<number, Droplet>;
}

/** Shell droplets of one snapshot, with their core statistics (SPEC 4.0). */
export function shellDroplets(s: Snapshot): SnapDroplets {
  const G = GATES.droplet;
  const D = new Uint8Array(N);
  const core = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const c = s.C1[i] + s.C2[i];
    if (c + s.H[i] >= G.mask) D[i] = 1;
    if (c >= G.coreMask) core[i] = 1;
  }
  const comps = labelComponents(D);
  const coreComps = labelComponents(core);
  const nL = comps.count + 1;
  const coreU = new Float64Array(nL);
  const hU = new Float64Array(nL);
  const c1 = new Float64Array(nL);
  const c2 = new Float64Array(nL);
  for (let i = 0; i < N; i++) {
    const l = comps.label[i];
    if (!l) continue;
    coreU[l] += s.C1[i] + s.C2[i];
    hU[l] += s.H[i];
    c1[l] += s.C1[i];
    c2[l] += s.C2[i];
  }
  const isShell = new Uint8Array(nL);
  for (let l = 1; l < nL; l++) if (comps.sizes[l] >= G.minSize && coreU[l] >= G.minCore && hU[l] >= G.minH) isShell[l] = 1;
  // core components that hold both cores, grouped by droplet
  const cc1 = new Uint8Array(coreComps.count + 1);
  const cc2 = new Uint8Array(coreComps.count + 1);
  const ccDrop = new Uint16Array(coreComps.count + 1);
  for (let i = 0; i < N; i++) {
    const l = coreComps.label[i];
    if (!l) continue;
    if (s.C1[i] > 0) cc1[l] = 1;
    if (s.C2[i] > 0) cc2[l] = 1;
    ccDrop[l] = comps.label[i];
  }
  const goodCore = new Uint8Array(nL);
  for (let l = 1; l <= coreComps.count; l++) if (coreComps.sizes[l] >= G.coreCompMin && cc1[l] && cc2[l]) goodCore[ccDrop[l]] = 1;
  // wrap and purity per droplet
  const outN = new Float64Array(nL);
  const hN = new Float64Array(nL);
  const cu = new Float64Array(nL);
  const ca = new Float64Array(nL);
  for (let i = 0; i < N; i++) {
    if (!core[i]) continue;
    const l = comps.label[i];
    if (!isShell[l]) continue;
    cu[l] += s.C1[i] + s.C2[i];
    ca[l] += s.C1[i] + s.C2[i] + s.H[i] + s.M[i];
    const x = i & (WIDTH - 1);
    const y = i >> 7;
    for (let k = 0; k < 4; k++) {
      let nx = x;
      let ny = y;
      if (k === 0) nx--;
      else if (k === 1) nx++;
      else if (k === 2) ny--;
      else ny++;
      if (nx < 0 || nx >= WIDTH) continue;
      const j = ((ny + HEIGHT) & (HEIGHT - 1)) * WIDTH + nx;
      if (core[j]) continue;
      outN[l]++;
      if (s.H[j] >= 4) hN[l]++;
    }
  }
  const droplets: Droplet[] = [];
  const byId = new Map<number, Droplet>();
  for (let l = 1; l < nL; l++) {
    if (!isShell[l]) continue;
    const d: Droplet = {
      id: l,
      size: comps.sizes[l],
      coreUnits: coreU[l],
      hUnits: hU[l],
      c1: c1[l],
      c2: c2[l],
      both: c1[l] >= G.bothMin && c2[l] >= G.bothMin && goodCore[l] === 1,
      wrap: outN[l] > 0 ? hN[l] / outN[l] : -1,
      purity: ca[l] > 0 ? cu[l] / ca[l] : 0,
      outsideNeighbours: outN[l],
      hNeighbours: hN[l],
      coreSiteUnits: cu[l],
      coreSiteAll: ca[l],
    };
    droplets.push(d);
    byId.set(l, d);
  }
  return { step: s.step, label: comps.label, droplets, byId };
}

// ---- tracking ----

type Overlap = Map<number, Map<number, number>>; // a -> b -> |a ∩ b|

function overlapOf(a: SnapDroplets, b: SnapDroplets): { fwd: Overlap; bwd: Overlap } {
  const fwd: Overlap = new Map();
  const bwd: Overlap = new Map();
  for (let i = 0; i < N; i++) {
    const la = a.label[i];
    const lb = b.label[i];
    if (!la || !lb || !a.byId.has(la) || !b.byId.has(lb)) continue;
    let m = fwd.get(la);
    if (!m) fwd.set(la, (m = new Map()));
    m.set(lb, (m.get(lb) ?? 0) + 1);
    let n = bwd.get(lb);
    if (!n) bwd.set(lb, (n = new Map()));
    n.set(la, (n.get(la) ?? 0) + 1);
  }
  return { fwd, bwd };
}

export interface EventSummary {
  /** confirmed divisions, one entry per k-1 counted, with the snapshot index t of the parent */
  divisions: { t: number; step: number; count: number; parentSize: number; parentId: number; daughterSizes: number[] }[];
  mergesRaw: number;
  mergesNet: number;
  /** non-gating alternative: divisions with condition (b) relaxed to "ancestor exists" */
  divisionsLoose: number;
}

/** Division and merge events over a series of snapshots taken SNAP_EVERY steps apart (SPEC 4.0). */
export function trackEvents(series: SnapDroplets[]): EventSummary {
  const T = series.length;
  const th = GATES.overlap;
  const ov: { fwd: Overlap; bwd: Overlap }[] = [];
  for (let t = 0; t + 1 < T; t++) ov.push(overlapOf(series[t], series[t + 1]));
  const size = (t: number, id: number) => series[t].byId.get(id)!.size;
  /** shell droplets Q at t+1 overlapping P (at t) by >= th*|Q| */
  const children = (t: number, p: number): number[] => {
    const m = ov[t].fwd.get(p);
    const out: number[] = [];
    if (m) for (const [q, n] of m) if (n >= th * size(t + 1, q)) out.push(q);
    return out;
  };
  /** shell droplets P at t overlapping Q (at t+1) by >= th*|P| */
  const parents = (t: number, q: number): number[] => {
    const m = ov[t].bwd.get(q);
    const out: number[] = [];
    if (m) for (const [p, n] of m) if (n >= th * size(t, p)) out.push(p);
    return out;
  };
  /** the droplet at t carrying most of Q (at t+1), requiring >= th*|Q| */
  const ancestor = (t: number, q: number): number | null => {
    const m = ov[t].bwd.get(q);
    let best = 0;
    let bestN = 0;
    if (m) for (const [p, n] of m) if (n > bestN) {
      bestN = n;
      best = p;
    }
    return best && bestN >= th * size(t + 1, q) ? best : null;
  };
  /** the droplet at t+1 carrying most of P (at t), requiring >= th*|Q| */
  const successor = (t: number, p: number): number | null => {
    const m = ov[t].fwd.get(p);
    let best = 0;
    let bestN = 0;
    if (m) for (const [q, n] of m) if (n > bestN) {
      bestN = n;
      best = q;
    }
    return best && bestN >= th * size(t + 1, best) ? best : null;
  };
  // merge flags: createdByMerge[t+1] holds droplet ids at t+1 that have >= 2 parents
  const merged: Set<number>[] = Array.from({ length: T }, () => new Set<number>());
  let mergesRaw = 0;
  const mergeEvents: { t: number; q: number; k: number }[] = [];
  for (let t = 0; t + 1 < T; t++) {
    for (const q of series[t + 1].byId.keys()) {
      const ps = parents(t, q);
      if (ps.length >= 2) {
        merged[t + 1].add(q);
        mergesRaw += ps.length - 1;
        mergeEvents.push({ t, q, k: ps.length - 1 });
      }
    }
  }
  // net merges: a merge followed within 5 snapshots by a split of the descendant is a contact flicker
  // Each split can cancel at most (children - 1) merges in total (Amendment 2026-12-09: a later split used to cancel every
  // earlier merge that led to it, so three->two->one->two netted zero). Latest merges claim a split first.
  let cancelled = 0;
  const splitUsed = new Map<number, number>();
  for (const e of mergeEvents.slice().reverse()) {
    let cur = e.q;
    let tt = e.t + 1;
    for (let step = 0; step < 5 && tt + 1 < T; step++, tt++) {
      const ch = children(tt, cur);
      if (ch.length >= 2) {
        const key = tt * 65536 + cur;
        const free = ch.length - 1 - (splitUsed.get(key) ?? 0);
        const take = Math.max(0, Math.min(e.k, free));
        splitUsed.set(key, (splitUsed.get(key) ?? 0) + take);
        cancelled += take;
        break;
      }
      const nx = successor(tt, cur);
      if (nx === null) break;
      cur = nx;
    }
  }
  // confirmed divisions
  const divisions: EventSummary["divisions"] = [];
  let loose = 0;
  for (let t = 0; t + 1 < T; t++) {
    for (const p of series[t].droplets) {
      if (p.size < GATES.droplet.divisionParentMin) continue;
      // each daughter holds >= 0.3 of ITSELF in P (children) and no OTHER droplet of t overlaps it by >= 0.3 of that droplet
      const qs = children(t, p.id).filter((q) => parents(t, q).every((x) => x === p.id));
      if (qs.length < 2) continue;
      if (!qs.every((q) => series[t + 1].byId.get(q)!.both)) continue;
      // (b) P was a single component at t-1 and t-2: the chain exists and each link had P's line as its only child
      let ok = t >= 2;
      let cur = p.id;
      let chainOk = true;
      const chain: number[] = [p.id]; // chain[k] = ancestor at t-k
      for (let k = 1; k <= 5 && t - k >= 0; k++) {
        const a = ancestor(t - k, cur);
        if (a === null) break;
        chain.push(a);
        cur = a;
      }
      if (chain.length < 3) {
        chainOk = false;
      } else {
        for (let k = 1; k <= 2; k++) {
          const kids = children(t - k, chain[k]);
          if (!(kids.length === 1 && kids[0] === chain[k - 1])) chainOk = false;
        }
      }
      if (chain.length >= 2) loose += qs.length - 1;
      if (!ok || !chainOk) continue;
      // (c) not created by a merge in the 5 snapshots before t
      let fresh = true;
      for (let k = 0; k < chain.length && k <= 4; k++) if (merged[t - k].has(chain[k])) fresh = false;
      if (!fresh) continue;
      // (d) at t+2 the daughters' successors are still distinct
      if (t + 2 >= T) continue;
      const succ = qs.map((q) => successor(t + 1, q));
      if (succ.some((x) => x === null) || new Set(succ).size !== succ.length) continue;
      divisions.push({ t, step: series[t].step, count: qs.length - 1, parentSize: p.size, parentId: p.id, daughterSizes: qs.map((q) => series[t + 1].byId.get(q)!.size) });
    }
  }
  return { divisions, mergesRaw, mergesNet: mergesRaw - cancelled, divisionsLoose: loose };
}

// ---- per-snapshot summary and the cells report ----

export interface SnapSummary {
  step: number;
  shell: number;
  both: number;
  wrapMean: number;
  purityMean: number;
  wrapPooled: number;
  purityPooled: number;
  A: number;
  F: number;
}

export function summarize(s: Snapshot, sd: SnapDroplets): SnapSummary {
  let wrap = 0;
  let pur = 0;
  let out = 0;
  let hn = 0;
  let cu = 0;
  let ca = 0;
  let both = 0;
  for (const d of sd.droplets) {
    wrap += d.wrap < 0 ? 0 : d.wrap;
    pur += d.purity;
    out += d.outsideNeighbours;
    hn += d.hNeighbours;
    cu += d.coreSiteUnits;
    ca += d.coreSiteAll;
    if (d.both) both++;
  }
  const n = sd.droplets.length;
  let A = 0;
  let F = 0;
  for (let i = 0; i < N; i++) {
    A += s.A[i];
    F += s.F[i];
  }
  return {
    step: s.step,
    shell: n,
    both,
    wrapMean: n ? wrap / n : 0,
    purityMean: n ? pur / n : 0,
    wrapPooled: out ? hn / out : 0,
    purityPooled: ca ? cu / ca : 0,
    A,
    F,
  };
}

export function median(v: number[]): number {
  if (!v.length) return 0;
  const a = v.slice().sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length & 1 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export interface Conservation {
  steps: number;
  maxAbsResidual: number;
  siteInvariantOk: boolean;
  pass: boolean;
}

export interface RunSummary {
  seed: number;
  arm: string;
  steps: number;
  snaps: SnapSummary[];
  events: EventSummary;
  conservation: Conservation;
}

export interface Criterion {
  value: number | string | boolean;
  need: string;
  pass: boolean;
}

export function cellsSeedReport(run: RunSummary, control: RunSummary): { criteria: Record<string, Criterion>; conservationPass: boolean; seedPass: boolean; foodMatters: boolean } {
  const G = GATES.cells;
  const at = (r: RunSummary, step: number) => r.snaps.find((s) => s.step === step);
  const last = run.snaps.filter((s) => s.step >= G.lastThirdFrom);
  const fin = at(run, G.steps);
  const mid = at(run, G.lastThirdFrom);
  const ctl = at(control, G.steps);
  const bothFrac = last.map((s) => (s.shell ? s.both / s.shell : 0));
  const wrap = median(last.map((s) => s.wrapMean));
  const pur = median(last.map((s) => s.purityMean));
  const divs = run.events.divisions.reduce((a, d) => a + d.count, 0);
  const c: Record<string, Criterion> = {
    droplets: { value: fin?.shell ?? 0, need: `>= ${G.dropletsMin}`, pass: (fin?.shell ?? 0) >= G.dropletsMin },
    bothCores: { value: median(bothFrac), need: `>= ${G.bothCoresMedian}`, pass: median(bothFrac) >= G.bothCoresMedian },
    wrap: { value: wrap, need: `>= ${G.wrapMedian}`, pass: wrap >= G.wrapMedian },
    purity: { value: pur, need: `>= ${G.purityMedian}`, pass: pur >= G.purityMedian },
    divisions: { value: divs, need: `>= ${G.divisionsMin}`, pass: divs >= G.divisionsMin },
    stable: { value: `${fin?.shell ?? 0} vs ${mid?.shell ?? 0}`, need: `>= ${G.stableRatio} x step ${G.lastThirdFrom}`, pass: !!fin && !!mid && fin.shell >= G.stableRatio * mid.shell },
    conservation: { value: run.conservation.maxAbsResidual, need: "0 every step", pass: run.conservation.pass && control.conservation.pass },
    foodMatters: { value: `${ctl?.shell ?? "?"} (NO_FOOD) vs ${fin?.shell ?? 0}`, need: `NO_FOOD <= ${G.noFoodRatio} x RUNG1`, pass: !!ctl && !!fin && ctl.shell <= G.noFoodRatio * fin.shell },
  };
  const dyn = ["droplets", "bothCores", "wrap", "purity", "divisions", "stable"].every((k) => c[k].pass);
  return { criteria: c, conservationPass: c.conservation.pass, seedPass: dyn && c.foodMatters.pass, foodMatters: c.foodMatters.pass };
}

export function cellsVerdict(seeds: { seedPass: boolean; conservationPass: boolean; foodMatters: boolean; criteria: Record<string, Criterion> }[]): "PASS" | "FAIL" | "INCONCLUSIVE" {
  const cons = seeds.every((s) => s.conservationPass);
  const passes = seeds.filter((s) => s.seedPass).length;
  if (cons && passes >= 2) return "PASS";
  const dynOnly = seeds.filter((s) => ["droplets", "bothCores", "wrap", "purity", "divisions", "stable"].every((k) => s.criteria[k].pass)).length;
  const foodFail = seeds.filter((s) => !s.foodMatters).length;
  if (cons && dynOnly >= 2 && foodFail >= 2) return "INCONCLUSIVE";
  return "FAIL";
}

// ---- rung 2 measures: mortar blobs, bonded clusters, lumens, entombed (SPEC 4.0, sitting 2b) ----
// The numeric constants of 4.0 live here, NOT in GATES, so that gatesHash() (hashed into the cells reports already written) is unchanged.
export const CLUSTER_DEFS = Object.freeze({
  blobMMin: 2, // blob site: M >= 2
  blobSum: 6, // blob: sum M >= 6, 8-connected
  contactMin: 3, // distinct D sites of a droplet within contactDist of the blob
  contactDist: 2,
  nearDist: 6, // nearest D sites of the two droplets (Chebyshev)
  matMinSize: 12, // mat: cluster larger than max(12, 0.5 * shell droplets)
  matFrac: 0.5,
  lumenAreaMin: 12,
  lumenAreaMax: 600,
  lumenShellMin: 3,
  lumenOverlap: 0.5,
  lumenPersistSnaps: 2,
  entombRing: 2,
  entombFrac: 0.4,
});

/** Index of the site at Chebyshev offset (dx, dy) from (x, y): y periodic, x not (-1 outside). */
function at(x: number, y: number, dx: number, dy: number): number {
  const nx = x + dx;
  if (nx < 0 || nx >= WIDTH) return -1;
  return ((y + dy + HEIGHT) & (HEIGHT - 1)) * WIDTH + nx;
}

export interface ClusterStats {
  step: number;
  shell: number;
  blobs: number;
  bonds: number;
  /** sizes (droplets) of every cluster with >= 2 droplets, descending */
  sizes: number[];
  /** clusters of size >= 3 that are not mats */
  clusters3: number;
  mats: number;
  matFlag: boolean;
  /** droplet ids per counted (size >= 2) cluster, for tracking the same cells across snapshots */
  members: number[][];
}

/** Bonded clusters of shell droplets (SPEC 4.0): blobs are 8-connected M >= 2 components with sum M >= 6; a blob bonds two droplets that each
 * have >= 3 contact sites (D sites within Chebyshev 2 of a blob site) and whose contact sites lie within Chebyshev 6 of each other.
 * (Nearest-D-sites distance is measured between the contact sites of the two droplets to this blob, the local reading of "nearest D sites".) */
export function clusters(s: Snapshot, sd: SnapDroplets): ClusterStats {
  const C = CLUSTER_DEFS;
  const mask = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (s.M[i] >= C.blobMMin) mask[i] = 1;
  const blobs = labelComponents(mask, true);
  const bsum = new Float64Array(blobs.count + 1);
  for (let i = 0; i < N; i++) if (blobs.label[i]) bsum[blobs.label[i]] += s.M[i];
  const contacts: Map<number, Set<number>>[] = Array.from({ length: blobs.count + 1 }, () => new Map());
  for (let i = 0; i < N; i++) {
    const b = blobs.label[i];
    if (!b || bsum[b] < C.blobSum) continue;
    const x = i & (WIDTH - 1);
    const y = i >> 7;
    for (let dy = -C.contactDist; dy <= C.contactDist; dy++) {
      for (let dx = -C.contactDist; dx <= C.contactDist; dx++) {
        const j = at(x, y, dx, dy);
        if (j < 0) continue;
        const l = sd.label[j];
        if (!l || !sd.byId.has(l)) continue;
        let set = contacts[b].get(l);
        if (!set) contacts[b].set(l, (set = new Set()));
        set.add(j);
      }
    }
  }
  const parent = new Map<number, number>();
  const find = (a: number): number => {
    let r = a;
    while (parent.get(r) !== r) r = parent.get(r)!;
    while (parent.get(a) !== r) {
      const n = parent.get(a)!;
      parent.set(a, r);
      a = n;
    }
    return r;
  };
  for (const d of sd.droplets) parent.set(d.id, d.id);
  let nBlobs = 0;
  let bonds = 0;
  for (let b = 1; b <= blobs.count; b++) {
    if (bsum[b] < C.blobSum) continue;
    nBlobs++;
    const ok = [...contacts[b].entries()].filter(([, set]) => set.size >= C.contactMin);
    for (let p = 0; p < ok.length; p++) {
      for (let q = p + 1; q < ok.length; q++) {
        let near = false;
        for (const a of ok[p][1]) {
          const ax = a & (WIDTH - 1);
          const ay = a >> 7;
          for (let dy = -C.nearDist; dy <= C.nearDist && !near; dy++) {
            for (let dx = -C.nearDist; dx <= C.nearDist; dx++) {
              const j = at(ax, ay, dx, dy);
              if (j >= 0 && sd.label[j] === ok[q][0]) {
                near = true;
                break;
              }
            }
          }
          if (near) break;
        }
        if (!near) continue;
        bonds++;
        const ra = find(ok[p][0]);
        const rb = find(ok[q][0]);
        if (ra !== rb) parent.set(ra, rb);
      }
    }
  }
  const groups = new Map<number, number[]>();
  for (const d of sd.droplets) {
    const r = find(d.id);
    let g = groups.get(r);
    if (!g) groups.set(r, (g = []));
    g.push(d.id);
  }
  const matLimit = Math.max(C.matMinSize, C.matFrac * sd.droplets.length);
  const members: number[][] = [];
  const sizes: number[] = [];
  let clusters3 = 0;
  let mats = 0;
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    members.push(g);
    sizes.push(g.length);
    if (g.length > matLimit) mats++;
    else if (g.length >= 3) clusters3++;
  }
  sizes.sort((a, b) => b - a);
  return { step: s.step, shell: sd.droplets.length, blobs: nBlobs, bonds, sizes, clusters3, mats, matFlag: mats > 0, members };
}

/** A lumen candidate that passed every static test (persistence is judged across snapshots). `sites` are site indices. */
export interface LumenCandidate {
  sites: Int32Array;
}

/** Static lumen candidates of one snapshot (SPEC 4.0): area 12..600, a full 3x3 free block, not touching x = 0 or 127, >= 3 distinct shell
 * droplets among the 8-neighbouring barrier sites, and mortar-closed (the same sites lie in the background or a > 600 component of the
 * complement of D alone). Barrier = D (the whole D mask) union (M >= 2). */
export function lumenCandidates(s: Snapshot, sd: SnapDroplets): LumenCandidate[] {
  const C = CLUSTER_DEFS;
  const D = new Uint8Array(N);
  const free = new Uint8Array(N);
  const free0 = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const d = s.C1[i] + s.C2[i] + s.H[i] >= GATES.droplet.mask;
    D[i] = d ? 1 : 0;
    free0[i] = d ? 0 : 1;
    free[i] = d || s.M[i] >= C.blobMMin ? 0 : 1;
  }
  const comp = labelComponents(free);
  const comp0 = labelComponents(free0);
  let bg = 0;
  for (let l = 1; l <= comp.count; l++) if (comp.sizes[l] > (comp.sizes[bg] ?? 0)) bg = l;
  let bg0 = 0;
  for (let l = 1; l <= comp0.count; l++) if (comp0.sizes[l] > (comp0.sizes[bg0] ?? 0)) bg0 = l;
  const sitesOf: number[][] = Array.from({ length: comp.count + 1 }, () => []);
  for (let i = 0; i < N; i++) if (comp.label[i]) sitesOf[comp.label[i]].push(i);
  const out: LumenCandidate[] = [];
  for (let l = 1; l <= comp.count; l++) {
    if (l === bg) continue;
    const area = comp.sizes[l];
    if (area < C.lumenAreaMin || area > C.lumenAreaMax) continue;
    const sites = sitesOf[l];
    let touchesWall = false;
    let block = false;
    const shells = new Set<number>();
    for (const i of sites) {
      const x = i & (WIDTH - 1);
      const y = i >> 7;
      if (x === 0 || x === WIDTH - 1) touchesWall = true;
      if (!block && x + 2 < WIDTH) {
        block = true;
        for (let dy = 0; dy < 3 && block; dy++) for (let dx = 0; dx < 3; dx++) if (comp.label[at(x, y, dx, dy)] !== l) { block = false; break; }
      }
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = at(x, y, dx, dy);
          if (j < 0 || free[j]) continue;
          const lb = sd.label[j];
          if (lb && sd.byId.has(lb)) shells.add(lb);
        }
      }
    }
    if (touchesWall || !block || shells.size < C.lumenShellMin) continue;
    const l0 = comp0.label[sites[0]];
    if (!(l0 === bg0 || comp0.sizes[l0] > C.lumenAreaMax)) continue;
    out.push({ sites: Int32Array.from(sites) });
  }
  return out;
}

/** Lumens counted at snapshot t: candidates at t that overlap (by >= 50% of THIS lumen's area) a candidate at each of the previous two snapshots. */
export function persistentLumens(cur: LumenCandidate[], prev: LumenCandidate[][]): number {
  if (prev.length < CLUSTER_DEFS.lumenPersistSnaps) return 0;
  const last = prev.slice(-CLUSTER_DEFS.lumenPersistSnaps);
  let n = 0;
  for (const c of cur) {
    const mine = new Set<number>(c.sites);
    const ok = last.every((cands) => cands.some((p) => {
      let k = 0;
      for (const i of p.sites) if (mine.has(i)) k++;
      return k >= CLUSTER_DEFS.lumenOverlap * c.sites.length;
    }));
    if (ok) n++;
  }
  return n;
}

/** Entombed shell droplets (ids): the ring (non-D sites within Chebyshev 2 of the droplet) has >= 40% sites with M >= 2. */
export function entombedIds(s: Snapshot, sd: SnapDroplets): number[] {
  const C = CLUSTER_DEFS;
  const D = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (s.C1[i] + s.C2[i] + s.H[i] >= GATES.droplet.mask) D[i] = 1;
  const stamp = new Int32Array(N);
  const ringN = new Map<number, number>();
  const ringM = new Map<number, number>();
  for (let i = 0; i < N; i++) {
    const l = sd.label[i];
    if (!l || !sd.byId.has(l)) continue;
    const x = i & (WIDTH - 1);
    const y = i >> 7;
    for (let dy = -C.entombRing; dy <= C.entombRing; dy++) {
      for (let dx = -C.entombRing; dx <= C.entombRing; dx++) {
        const j = at(x, y, dx, dy);
        if (j < 0 || D[j] || stamp[j] === l) continue;
        stamp[j] = l;
        ringN.set(l, (ringN.get(l) ?? 0) + 1);
        if (s.M[j] >= C.blobMMin) ringM.set(l, (ringM.get(l) ?? 0) + 1);
      }
    }
  }
  const out: number[] = [];
  for (const d of sd.droplets) {
    const n = ringN.get(d.id) ?? 0;
    if (n > 0 && (ringM.get(d.id) ?? 0) >= C.entombFrac * n) out.push(d.id);
  }
  return out;
}

/** SigmaM / T where T = sum of C1+C2+H+M+A+F (conserved, equal to T0). */
export function mortarFraction(s: Snapshot): { sumM: number; frac: number } {
  let m = 0;
  let t = 0;
  for (let i = 0; i < N; i++) {
    m += s.M[i];
    t += s.C1[i] + s.C2[i] + s.H[i] + s.M[i] + s.A[i] + s.F[i];
  }
  return { sumM: m, frac: t ? m / t : 0 };
}

export interface ClusterSnap {
  step: number;
  shell: number;
  clusters3: number;
  matFlag: boolean;
  mats: number;
  sizes: number[];
  blobs: number;
  bonds: number;
  lumens: number;
  lumenCandidates: number;
  entombed: number;
  entombedFrac: number;
  sumM: number;
  mFrac: number;
  /** droplet ids per cluster of >= 2 droplets (ids are this snapshot's D-component labels) */
  members: number[][];
}

/** Streaming helper: feed snapshots in order; keeps the two previous lumen-candidate sets. */
export class ClusterTracker {
  private prevCands: LumenCandidate[][] = [];
  feed(s: Snapshot, sd: SnapDroplets): ClusterSnap {
    const cl = clusters(s, sd);
    const cands = lumenCandidates(s, sd);
    const lumens = persistentLumens(cands, this.prevCands);
    this.prevCands.push(cands);
    if (this.prevCands.length > CLUSTER_DEFS.lumenPersistSnaps) this.prevCands.shift();
    const ent = entombedIds(s, sd);
    const mf = mortarFraction(s);
    return { step: s.step, shell: sd.droplets.length, clusters3: cl.clusters3, matFlag: cl.matFlag, mats: cl.mats, sizes: cl.sizes, blobs: cl.blobs, bonds: cl.bonds, lumens, lumenCandidates: cands.length, entombed: ent.length, entombedFrac: sd.droplets.length ? ent.length / sd.droplets.length : 0, sumM: mf.sumM, mFrac: mf.frac, members: cl.members };
  }
}

export interface ClustersRunSummary extends RunSummary {
  cl: ClusterSnap[];
}

/** Rung 2 criteria for the RUNG2 arm against the RUNG1 comparator (SPEC 4.2). Medians over the last third (steps 13,334..20,000) and the middle third (6,667..13,333). */
export function clustersSeedReport(run: ClustersRunSummary, comparator: RunSummary): { criteria: Record<string, Criterion & { byConstruction?: string }>; conservationPass: boolean; seedPass: boolean; inconclusive7: boolean } {
  const G = GATES.clusters;
  const T = run.steps;
  const lastFrom = Math.ceil((T * 2) / 3);
  const midFrom = Math.ceil(T / 3);
  const fin = run.snaps.find((x) => x.step === T);
  const finCl = run.cl.find((x) => x.step === T);
  const last = run.cl.filter((x) => x.step >= lastFrom);
  const mid = run.cl.filter((x) => x.step >= midFrom && x.step < lastFrom);
  const cLast = median(last.map((x) => x.clusters3));
  const cMid = median(mid.map((x) => x.clusters3));
  const divLast = run.events.divisions.filter((d) => d.step >= lastFrom).reduce((a, d) => a + d.count, 0);
  const initial = 36;
  const netMax = G.netMergeFractionMax * initial;
  const refNet = comparator.events.mergesNet;
  const inconclusive7 = refNet < G.lockBeatsFusionMinRef;
  const c: Record<string, Criterion & { byConstruction?: string }> = {
    alive: { value: fin?.shell ?? 0, need: `>= ${G.aliveMin}`, pass: (fin?.shell ?? 0) >= G.aliveMin },
    clusters: { value: `last-third median ${cLast}, middle-third median ${cMid}, matFlag at end ${finCl?.matFlag}`, need: `last >= ${G.clustersMin}, last >= ${G.persistRatio} x middle, no mat at end`, pass: cLast >= G.clustersMin && cLast >= G.persistRatio * cMid && !finCl?.matFlag },
    lumens: { value: finCl?.lumens ?? 0, need: `>= ${G.lumensMin} at end`, pass: (finCl?.lumens ?? 0) >= G.lumensMin },
    entombed: { value: `entombed ${(finCl?.entombedFrac ?? 0).toFixed(3)}, max SigmaM/T0 in last third ${Math.max(0, ...last.map((x) => x.mFrac)).toFixed(3)}`, need: `<= ${G.entombedMax} and <= ${G.mortarFractionMax}`, pass: (finCl?.entombedFrac ?? 1) <= G.entombedMax && Math.max(0, ...last.map((x) => x.mFrac)) <= G.mortarFractionMax },
    dividing: { value: divLast, need: `>= ${G.divisionsLastThirdMin} in the last third`, pass: divLast >= G.divisionsLastThirdMin },
    smear: { value: run.events.mergesNet, need: `net merges <= ${netMax}`, pass: run.events.mergesNet <= netMax },
    lockBeatsFusion: { value: inconclusive7 ? `INCONCLUSIVE (comparator net merges ${refNet} < ${G.lockBeatsFusionMinRef})` : `${run.events.mergesNet} vs ${refNet}`, need: `<= ${G.lockBeatsFusionRatio} x comparator net merges`, pass: inconclusive7 ? true : run.events.mergesNet <= G.lockBeatsFusionRatio * refNet },
    conservation: { value: run.conservation.maxAbsResidual, need: "0 every step", pass: run.conservation.pass && comparator.conservation.pass },
  };
  const seedPass = ["alive", "clusters", "lumens", "entombed", "dividing", "smear", "lockBeatsFusion"].every((k) => c[k].pass);
  return { criteria: c, conservationPass: c.conservation.pass, seedPass, inconclusive7 };
}

// ---- non-gating questions of the mortar probe (defined in SPEC Amendment 2026-12-09 pass 3, sitting 2b, before the probe run) ----

/** SAME CELLS: for each cluster (>= 2 droplets) at snapshot t and the snapshot `lag` later, follow every member to its best-overlap droplet at t+lag
 * (overlap >= 0.3 of that later droplet, the same rule as trackEvents). A cluster PERSISTS if at least 2 of its members have distinct successors that
 * all lie in one cluster at t+lag. `kept` is the mean fraction of members with a successor. Reported over all t with t+lag in the run. */
export function clusterPersistence(series: SnapDroplets[], cl: ClusterSnap[], lag: number): { clusters: number; persist: number; keptMean: number } {
  let total = 0;
  let persist = 0;
  let kept = 0;
  const th = GATES.overlap;
  for (let t = 0; t + lag < series.length; t++) {
    if (!cl[t].members.length) continue;
    const a = series[t];
    const b = series[t + lag];
    const succ = new Map<number, number>();
    const cnt = new Map<number, Map<number, number>>();
    for (let i = 0; i < N; i++) {
      const la = a.label[i];
      const lb = b.label[i];
      if (!la || !lb || !a.byId.has(la) || !b.byId.has(lb)) continue;
      let m = cnt.get(la);
      if (!m) cnt.set(la, (m = new Map()));
      m.set(lb, (m.get(lb) ?? 0) + 1);
    }
    for (const [la, m] of cnt) {
      let best = 0;
      let bn = 0;
      for (const [lb, n] of m) if (n > bn) {
        bn = n;
        best = lb;
      }
      if (best && bn >= th * b.byId.get(best)!.size) succ.set(la, best);
    }
    const clusterOf = new Map<number, number>();
    cl[t + lag].members.forEach((g, k) => g.forEach((id) => clusterOf.set(id, k)));
    for (const g of cl[t].members) {
      total++;
      const ss = g.map((id) => succ.get(id)).filter((x): x is number => x !== undefined);
      kept += ss.length / g.length;
      const byCluster = new Map<number, Set<number>>();
      for (const s of ss) {
        const k = clusterOf.get(s);
        if (k === undefined) continue;
        let set = byCluster.get(k);
        if (!set) byCluster.set(k, (set = new Set()));
        set.add(s);
      }
      if ([...byCluster.values()].some((set) => set.size >= 2)) persist++;
    }
  }
  return { clusters: total, persist, keptMean: total ? kept / total : 0 };
}

/** DIVIDES INSIDE A CLUSTER: confirmed divisions (trackEvents) whose parent droplet was a member of a cluster (>= 2 droplets) at its snapshot. */
export function divisionsInClusters(ev: EventSummary, cl: ClusterSnap[]): { inCluster: number; total: number } {
  let inC = 0;
  let total = 0;
  for (const d of ev.divisions) {
    total += d.count;
    if (cl[d.t]?.members.some((g) => g.includes(d.parentId))) inC += d.count;
  }
  return { inCluster: inC, total };
}
