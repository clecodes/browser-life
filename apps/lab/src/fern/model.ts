/**
 * The fern probe's world (docs/rules.md "Fern probe"; exploratory, CPU reference only): one compact founder in the
 * middle of one tile of the jar's Flow-Lenia rules, with the two optional keys `abioShadeK` (shaded recycling) and
 * `polyPinK` (polymer pinning). Shared by the dev page /fern/ (its worker) and the headless tools/fern.ts. Pure: no
 * DOM, no Deno.
 */

import { CH, G, M3_FOUNDERS, MOT_ZERO, buildWorld, defaultConfig, founderGenome, generalistGenome, validateState, type WorldConfig, type WorldState } from "@bl/schema";

export interface FernSettings {
  /** Tile side (one tile). */
  size: number;
  kernelRadius: number;
  /** Nutrient A quanta per cell at the start. */
  nutrient: number;
  /** WorldConfig.abioShadeK, or undefined for RULE_VERSION 1 recycling. */
  shadeK?: number;
  /** WorldConfig.polyPinK, or undefined for unpinned flow. */
  pinK?: number;
  /** WorldConfig.polyPinGene (mutation slots of the heritable pin offset), only with `pinK`; undefined = one K for all. */
  pinGene?: number;
  /** WorldConfig.shapeReach (heritable kernel rings, the far ring out to this radius), or undefined for the fixed kernel. */
  shapeReach?: number;
  /** WorldConfig.mutRate override (default 429,497), to make the pin gene vary within a watchable run. */
  mutRate?: number;
  /** WorldConfig.kAbio override (default 400). */
  kAbio?: number;
  /** WorldConfig.diffA override (default 200): slower nutrient diffusion, a deviation from the probe's grid. */
  diffA?: number;
  seed: number;
  /** "generalist" (the spots preset's genome at mu, sigma) or an index into M3_FOUNDERS. */
  founder: "generalist" | number;
  /** Lenia growth centre and width (the spots regime is 60, 20). */
  mu: number;
  sigma: number;
  /** Founder disc radius. */
  radius: number;
  /** Mean founder biomass per cell (energy is twice it, as in generalistWorld). */
  biomass: number;
  /** WorldConfig.scales (2 or 3 octaves, radii R, 2R, 4R; docs/rules.md "Scales probe"), or undefined for one kernel. */
  scales?: number;
  /** WorldConfig.scaleWeights (one byte per octave, the first >= 1), only with `scales`; undefined = 64 each. */
  scaleWeights?: number[];
  /**
   * Uneven food (docs/fern-2026-12-22/NOTE.md), a harness act and not a rule: nutrient per cell at the start on the
   * right half of the tile, with `nutrient` on the left half. The founder sits on the seam. Undefined = even food.
   */
  nutrientThin?: number;
  /** How `tendFood` keeps the food uneven: false/undefined = laid afresh, even within each side; true = only carried across. */
  carry?: boolean;
}

/**
 * The page default (chosen from runs/fern, 2026-12-03): the spots preset's physics and generalist founder at kernel
 * radius 9 on a 128 tile, half the preset's food, shade 16, pin 2, and nutrient diffusion slowed from 200 to 50 (a
 * deviation from the jar, applied to both panes). Later runs (runs/fern/scarce, 2026-12-04, 20,000 steps, seeds 1 and 2) separated
 * the keys: pin alone gives the stirred core, rings and fingers and the unstirred stripe blocks; shade alone looks like
 * no keys. By step 6,000 it hollows into an open, curling band rather than branching, and the keys-off control
 * at the same settings does too; stirring the food keeps it a filled disc.
 */
export const FERN_DEFAULTS: FernSettings = {
  size: 128, kernelRadius: 9, nutrient: 16, shadeK: 16, pinK: 2, diffA: 50, seed: 1, founder: "generalist", mu: 60, sigma: 20, radius: 12, biomass: 64,
};

/** The spots preset's uniform light and regime, one tile, plus the probe keys that are set. */
export function fernConfig(s: FernSettings): WorldConfig {
  return defaultConfig({
    seed: s.seed, tileW: s.size, tileH: s.size, kernelRadius: s.kernelRadius, defaultMu: s.mu, defaultSigma: s.sigma,
    lightMode: "uniform", lightBase: 40, lightAmp: 160,
    ...(s.kAbio === undefined ? {} : { kAbio: s.kAbio }),
    ...(s.diffA === undefined ? {} : { diffA: s.diffA }),
    ...(s.shadeK === undefined ? {} : { abioShadeK: s.shadeK }),
    ...(s.pinK === undefined ? {} : { polyPinK: s.pinK }),
    // Passed through even without pinK, so validateConfig refuses the pair instead of the run silently dropping the gene.
    ...(s.pinGene === undefined ? {} : { polyPinGene: s.pinGene }),
    ...(s.mutRate === undefined ? {} : { mutRate: s.mutRate }),
    ...(s.shapeReach === undefined ? {} : { shapeReach: s.shapeReach }),
    ...(s.scales === undefined ? {} : { scales: s.scales }),
    ...(s.scales === undefined || s.scaleWeights === undefined ? {} : { scaleWeights: s.scaleWeights.slice(0, s.scales) }),
  });
}

export function fernWorld(s: FernSettings): WorldState {
  const cfg = fernConfig(s);
  const genome = s.founder === "generalist" ? generalistGenome(s.mu, s.sigma) : founderGenome(M3_FOUNDERS[s.founder]);
  const c = s.size >> 1;
  // Uneven food is filled in below and the finished world checked: buildWorld would judge the matter of an even one.
  const st = buildWorld(cfg, { nutrient: s.nutrientThin === undefined ? s.nutrient : 0, founders: [{ x: c, y: c, radius: s.radius, genome, biomass: s.biomass, energy: 2 * s.biomass }] });
  if (s.nutrientThin !== undefined) {
    checkParts(s.nutrient, s.nutrientThin);
    const n = s.size * s.size;
    for (let i = 0; i < n; i++) st.cells[CH.A * n + i] = i % s.size < s.size >> 1 ? s.nutrient : s.nutrientThin;
    checkWorld(st);
  }
  return st;
}

/**
 * "Stir the food": the harness (not the rules) spreads the tile's total nutrient A evenly over its cells, the
 * remainder one quantum each to the first cells in index order. Matter is exactly conserved and A carries no energy
 * difference between cells, so the ledger is untouched. One tile only (the probe's worlds have one).
 */
export function stirFood(state: WorldState): void {
  const n = state.cfg.tileW * state.cfg.tileH;
  const a = state.cells.subarray(CH.A * n, (CH.A + 1) * n);
  let total = 0;
  for (let i = 0; i < n; i++) total += a[i];
  const each = Math.floor(total / n);
  const rem = total - each * n;
  for (let i = 0; i < n; i++) a[i] = each + (i < rem ? 1 : 0);
}

/** floor(part * total / whole), exact: the product must stay a safe integer (total <= MATTER_MAX = 2^26). */
function share(part: number, total: number, whole: number): number {
  const p = part * total;
  if (!Number.isSafeInteger(p)) throw new Error("food share: numbers too large to split exactly");
  return (p - (p % whole)) / whole;
}

function checkWorld(st: WorldState): void {
  const errs = validateState(st);
  if (errs.length) throw new Error(`invalid world: ${errs.join("; ")}`);
}

/** Two sides' food: whole numbers 0..65535, at least one of them above 0. */
function checkParts(left: number, right: number): void {
  if (![left, right].every((v) => Number.isInteger(v) && v >= 0 && v <= 65535) || left + right < 1)
    throw new Error("uneven food needs whole numbers from 0 to 65535 on each side, at least one side above 0");
}

/**
 * "Lay the food unevenly": the harness (not the rules) redistributes the tile's total nutrient A so each cell of the
 * left half holds `left` parts to `right` parts in each cell of the right half, even within each side. The total is
 * split between the halves first (the left half's share rounded down), then each cell gets the difference of two
 * running floors over its own half, so the parts add up exactly, the split holds however little food is left, and odd
 * quanta are spread out instead of piling up at the top. One tile only.
 */
export function layFood(state: WorldState, left: number, right: number): void {
  const W = state.cfg.tileW, H = state.cfg.tileH, n = W * H, half = W >> 1;
  const a = state.cells.subarray(CH.A * n, (CH.A + 1) * n);
  checkParts(left, right);
  let total = 0;
  for (let i = 0; i < n; i++) total += a[i];
  const toLeft = share(left * half, total, left * half + right * (W - half));
  const sum = [toLeft, total - toLeft], cells = [H * half, H * (W - half)], k = [0, 0], given = [0, 0];
  for (let i = 0; i < n; i++) {
    const h = i % W < half ? 0 : 1;
    const upTo = share(++k[h], sum[h], cells[h]);
    a[i] = upTo - given[h];
    given[h] = upTo;
  }
}

/**
 * "Carry the food across": restores the same left : right split of the total, but moves only what one side has too much
 * of. It is taken from that side's cells in proportion to what each holds and added evenly over the other side, so food
 * eaten near a colony stays eaten there. Exact, like layFood. Returns the quanta moved (positive: into the left half).
 */
export function carryFood(state: WorldState, left: number, right: number): number {
  const W = state.cfg.tileW, H = state.cfg.tileH, n = W * H, half = W >> 1;
  const a = state.cells.subarray(CH.A * n, (CH.A + 1) * n);
  checkParts(left, right);
  let L = 0, R = 0;
  for (let i = 0; i < n; i++) {
    if (i % W < half) L += a[i];
    else R += a[i];
  }
  const partsL = left * half, partsR = right * (W - half);
  const move = share(partsL, L + R, partsL + partsR) - L;
  if (move === 0) return 0;
  const amount = Math.abs(move), toLeft = move > 0;
  const from = toLeft ? R : L, cellsTo = H * (toLeft ? half : W - half);
  let seen = 0, taken = 0, k = 0, given = 0;
  for (let i = 0; i < n; i++) {
    if (i % W < half === toLeft) {
      const upTo = share(++k, amount, cellsTo);
      a[i] += upTo - given;
      given = upTo;
    } else {
      seen += a[i];
      const upTo = share(seen, amount, from);
      a[i] -= upTo - taken;
      taken = upTo;
    }
  }
  return move;
}

/** What the harness does to the food every N steps: stir it evenly, or, with `nutrientThin`, keep it uneven. */
export function tendFood(state: WorldState, s: Pick<FernSettings, "nutrient" | "nutrientThin" | "carry">): void {
  if (s.nutrientThin === undefined) stirFood(state);
  else if (s.carry) carryFood(state, s.nutrient, s.nutrientThin);
  else layFood(state, s.nutrient, s.nutrientThin);
}

const isLiving = (st: WorldState, n: number, i: number) => (st.genome[G.LIN_HI * n + i] | st.genome[G.LIN_LO * n + i]) !== 0;

/** Bound mass B + P at which a cell counts as part of a body in `formOf` (tools/fern.ts's component threshold). */
export const SOLID = 64;

/** The living cell with B + P >= `solid` nearest (x, y), wrapping, among those `allow` lets through, or -1. */
export function nearestLiving(st: WorldState, x: number, y: number, solid = 0, allow: (x: number, y: number) => boolean = () => true): number {
  const W = st.cfg.tileW, H = st.cfg.tileH, n = W * H;
  let best = -1, bestD = Infinity;
  for (let i = 0; i < n; i++) {
    if (!isLiving(st, n, i) || st.cells[CH.B * n + i] + st.cells[CH.P * n + i] < solid || !allow(i % W, Math.floor(i / W))) continue;
    const dx = Math.abs((i % W) - x), dy = Math.abs(Math.floor(i / W) - y);
    const d = Math.min(dx, W - dx) ** 2 + Math.min(dy, H - dy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/**
 * The transplant (docs/fern-2026-12-22/NOTE.md): a new world with even food `s.nutrient` holding only a cutting, the disc
 * `s.radius` of `source` round (cx, cy). "spore": the standard founder body (the same B and E for every cutting, no
 * polymer) with each cell's genome taken from the source, or from the nearest living cell where the source is empty, so
 * only what is inherited differs. "body": the living cells as they stand, polymer and momentum included. A new world,
 * not a conserved move: neither the rest of the source nor its food comes along. `allow` limits which source cells may
 * give (one side of the tile); a cell outside it counts as empty. The new world must be the source's size, because
 * lineage ids name the cell they were born in.
 */
export function cuttingWorld(s: FernSettings, source: WorldState, cx: number, cy: number, as: "spore" | "body", allow: (x: number, y: number) => boolean = () => true): WorldState {
  if (s.nutrientThin !== undefined) throw new Error("cuttingWorld grows in even food");
  if (source.cfg.tileW !== s.size || source.cfg.tileH !== s.size) throw new Error(`cuttingWorld: the new world must be the source's size (${source.cfg.tileW})`);
  if (nearestLiving(source, cx, cy, 0, allow) < 0) throw new Error("cuttingWorld: nothing living to cut");
  const st = fernWorld(s);
  const n = s.size * s.size, c = s.size >> 1, r = s.radius;
  const SW = source.cfg.tileW, SH = source.cfg.tileH, sn = SW * SH;
  const channels = st.genome.length / n;
  // Lineage ids name the step they were born at, so the new world's clock goes on from the source's.
  st.step = source.step;
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const i = (c + dy) * s.size + c + dx;
      const sx = (((cx + dx) % SW) + SW) % SW, sy = (((cy + dy) % SH) + SH) % SH;
      let j = sy * SW + sx;
      const living = isLiving(source, sn, j) && allow(sx, sy);
      if (as === "spore" && !living) j = nearestLiving(source, sx, sy, 0, allow);
      const keep = as === "spore" || living;
      for (let g = 0; g < channels; g++) st.genome[g * n + i] = keep ? source.genome[g * sn + j] : 0;
      if (as === "body") {
        for (const ch of [CH.B, CH.P, CH.E, CH.S]) st.cells[ch * n + i] = living ? source.cells[ch * sn + j] : 0;
        st.cells[CH.MOT * n + i] = living ? source.cells[CH.MOT * sn + j] : MOT_ZERO;
      }
    }
  checkWorld(st);
  return st;
}

export interface Form {
  /** Cells with B + P >= SOLID. */
  area: number;
  /** Their free sides (4-neighbour, wrapping) per cell: a compact body is low, thin or broken fronds are high. */
  edge: number;
  /** Radius of gyration squared over that of a filled disc of the same area: 1 = a disc, higher = reaching out. */
  spread: number;
  /** Bound mass per solid cell. */
  thick: number;
  /** Mass-weighted means over living cells of mu, sigma and the three ring weights (near, middle, far). */
  genes: number[];
}

/** One form reading of the columns x0 <= x < x1 (no wrap in the centroid). */
export function formOf(st: WorldState, x0 = 0, x1 = st.cfg.tileW): Form {
  const W = st.cfg.tileW, H = st.cfg.tileH, n = W * H;
  const m = (i: number) => st.cells[CH.B * n + i] + st.cells[CH.P * n + i];
  const s8 = (v: number) => ((v & 0xff) > 127 ? (v & 0xff) - 256 : v & 0xff);
  let area = 0, sides = 0, sx = 0, sy = 0, sq = 0, solidMass = 0, mass = 0;
  const g = [0, 0, 0, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * W + x, mi = m(i);
      if (mi > 0 && isLiving(st, n, i)) {
        const p0 = st.genome[G.PARAM0 * n + i], w = st.genome[G.PARAM1 * n + i] >>> 8;
        [p0 & 0xffff, p0 >>> 16, Math.max(0, 64 + s8(w)), Math.max(0, 64 + s8(w >>> 8)), Math.max(0, s8(w >>> 16))].forEach((v, k) => (g[k] += mi * v));
        mass += mi;
      }
      if (mi < SOLID) continue;
      area++;
      solidMass += mi;
      sx += x;
      sy += y;
      sq += x * x + y * y;
      for (const j of [y * W + ((x + 1) % W), y * W + ((x + W - 1) % W), ((y + 1) % H) * W + x, ((y + H - 1) % H) * W + x]) if (m(j) < SOLID) sides++;
    }
  const rg2 = area ? sq / area - (sx / area) ** 2 - (sy / area) ** 2 : 0;
  return { area, edge: area ? sides / area : 0, spread: area ? (2 * Math.PI * rg2) / area : 0, thick: area ? solidMass / area : 0, genes: g.map((v) => (mass ? v / mass : 0)) };
}

export interface Census {
  /** Total bound mass B + P. */
  bound: number;
  /** Cells holding any B + P. */
  occupied: number;
  /** Centroid of B + P (no wrap; the colony starts in the middle). */
  cx: number;
  cy: number;
  /** Bound mass within each radius of the centroid, for `radii`. */
  massIn: number[];
  /** Radius of gyration of B + P. */
  rg: number;
}

export const RADII = [4, 8, 16, 32, 64] as const;

export function census(state: WorldState, radii: readonly number[] = RADII): Census {
  const W = state.cfg.tileW, H = state.cfg.tileH, n = W * H;
  const cells = state.cells;
  let bound = 0, occupied = 0, sx = 0, sy = 0;
  for (let i = 0; i < n; i++) {
    const m = cells[CH.B * n + i] + cells[CH.P * n + i];
    if (m === 0) continue;
    bound += m;
    occupied++;
    sx += m * (i % W);
    sy += m * Math.floor(i / W);
  }
  const cx = bound ? sx / bound : W / 2, cy = bound ? sy / bound : H / 2;
  const massIn = radii.map(() => 0);
  let r2sum = 0;
  for (let i = 0; i < n; i++) {
    const m = cells[CH.B * n + i] + cells[CH.P * n + i];
    if (m === 0) continue;
    const d2 = (i % W - cx) ** 2 + (Math.floor(i / W) - cy) ** 2;
    r2sum += m * d2;
    radii.forEach((r, k) => {
      if (d2 <= r * r) massIn[k] += m;
    });
  }
  return { bound, occupied, cx, cy, massIn, rg: bound ? Math.sqrt(r2sum / bound) : 0 };
}

/**
 * Least-squares slope of log M(r) on log r over the radii with r < rMax (inside the colony; a saturated radius
 * fakes a low dimension). NaN with fewer than two usable radii. A filled disc gives about 2, a branched cluster less.
 */
export function massSlope(c: Census, rMax: number, radii: readonly number[] = RADII): number {
  const pts = radii.map((r, k) => [Math.log(r), Math.log(c.massIn[k])]).filter(([lr, lm], k) => radii[k] < rMax && Number.isFinite(lm) && Number.isFinite(lr));
  if (pts.length < 2) return NaN;
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  let num = 0, den = 0;
  for (const [x, y] of pts) {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  }
  return num / den;
}

export type FernView = "biomass" | "nutrient" | "polymer" | "pin" | "rings";

/** RGB (3 bytes per cell, row-major) of one channel, scaled by `scale` (the quantity shown at full brightness). */
export function paint(state: WorldState, view: FernView, out: Uint8Array | Uint8ClampedArray, stride = 3, scale?: number): void {
  const n = state.cfg.tileW * state.cfg.tileH;
  const cells = state.cells;
  if (view === "rings") {
    // Each cell's kernel ring weights (WorldConfig.shapeReach) as colour: red = near ring, green = middle ring,
    // blue = far ring (0 in the founder), each from 0 to 127; brightness is biomass. The founder is olive.
    for (let i = 0; i < n; i++) {
      const b = Math.min(1, Math.sqrt(cells[CH.B * n + i] / (scale ?? 1024)));
      // Without shapeReach those bytes are not ring weights (under polyPinGene byte 1 is the pin offset): show the founder's.
      const w = state.cfg.shapeReach === undefined ? 0 : state.genome[G.PARAM1 * n + i] >>> 8;
      const s8 = (v: number) => ((v & 0xff) > 127 ? (v & 0xff) - 256 : v & 0xff);
      const o = i * stride;
      out[o] = 16 + b * 239 * Math.min(1, Math.max(0, 64 + s8(w)) / 127);
      out[o + 1] = 20 + b * 235 * Math.min(1, Math.max(0, 64 + s8(w >>> 8)) / 127);
      out[o + 2] = 28 + b * 227 * Math.min(1, Math.max(0, s8(w >>> 16)) / 127);
    }
    return;
  }
  if (view === "pin") {
    // Each cell's own pin constant K (WorldConfig.polyPinGene) as colour, blue = small K (strongly pinned) through
    // green (the base K) to orange = large K (weakly pinned), on a log scale from a quarter of the base K to four times
    // it; brightness is biomass.
    const base = state.cfg.polyPinK ?? 0, gene = state.cfg.polyPinGene !== undefined;
    for (let i = 0; i < n; i++) {
      const b = Math.min(1, Math.sqrt(cells[CH.B * n + i] / (scale ?? 1024)));
      const byte = gene ? (state.genome[G.PARAM1 * n + i] >>> 8) & 0xff : 0;
      const K = Math.max(1, base + (byte > 127 ? byte - 256 : byte));
      const t = Math.min(1, Math.max(0, 0.5 + Math.log2(K / Math.max(1, base)) / 4));
      const o = i * stride;
      out[o] = 16 + b * 239 * Math.min(1, 2 * t);
      out[o + 1] = 20 + b * (90 + 140 * (1 - Math.abs(2 * t - 1)));
      out[o + 2] = 28 + b * 227 * Math.min(1, 2 - 2 * t);
    }
    return;
  }
  const ch = view === "nutrient" ? CH.A : view === "polymer" ? CH.P : CH.B;
  const full = scale ?? (view === "nutrient" ? 64 : view === "polymer" ? 512 : 1024);
  for (let i = 0; i < n; i++) {
    const v = Math.min(1, Math.sqrt(cells[ch * n + i] / full));
    const o = i * stride;
    if (view === "biomass") {
      out[o] = 20 + 200 * v; out[o + 1] = 24 + 220 * v; out[o + 2] = 30 + 60 * v;
    } else if (view === "nutrient") {
      out[o] = 16 + 40 * v; out[o + 1] = 20 + 120 * v; out[o + 2] = 30 + 220 * v;
    } else {
      out[o] = 24 + 220 * v; out[o + 1] = 20 + 120 * v; out[o + 2] = 30 + 40 * v;
    }
  }
}
