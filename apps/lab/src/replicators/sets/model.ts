/**
 * Collectively autocatalytic sets (key `sets`). No molecule copies itself and there is no template: a group of
 * polymer kinds that catalyse each other's formation from food is the replicator. It spreads through the lattice of
 * wells as a patch, molecule by molecule, and its heritable record is which self-sustaining set of kinds it runs.
 * Physics in world.ts, chemistry in chem.ts; this file is the observer, picture, census and assay.
 */
import type { AssayResult, Condition, Sim, SimDef } from '../types.ts';
import { FOOD_KINDS, LEN, NK, chemistry, kindId } from './chem.ts';
import { FOOD_PER_WELL, World, type WorldOpts } from './world.ts';

export const SIDE = 24;
const PX = 16;
const OBS = 25;          // observer cadence, steps
const CORE_FRAC = 10;    // a non-food kind belongs to a well's core when it holds >= 1/CORE_FRAC of the well's polymer units
const POLY_MIN = 64;     // and the well holds at least this many polymer units
const HOLD = 3;          // a new core must persist this many observations before it counts
const NEUTRAL_MARKS = 8;
const MOVIE = 6000;

/** The founder set, found by survey.ts on this chemistry (see experiments/replicators/sets.md): kinds as bit
 *  strings, with how many of each go into a founder well. */
export const FOUNDER: [string, number][] = [['0101', 8], ['01010', 35]];
const FOUNDER_WELLS = 4;

/** evolve: chemical novelty. nomut: none. neutral: no chemical novelty; the same number of novelty events instead
 *  give a molecule a new mark, which is inherited and read by no rule (so its chemistry is exactly nomut's). */
const opts = (condition: Condition, W: number): WorldOpts => ({
  W, H: W, novelty: condition === 'evolve',
  marks: condition === 'neutral' ? NEUTRAL_MARKS : 0, markNovelty: condition === 'neutral',
});

function founderKinds(): [number, number][] {
  return FOUNDER.map(([s, c]) => [kindId(s.length, parseInt(s, 2)), c]);
}
const FOUNDER_KIND = new Uint8Array(NK);
for (const [k] of founderKinds()) FOUNDER_KIND[k] = 1;

/** Seeded world: food everywhere, founder set in a few wells. Identical in every condition for one seed. */
export function seedWorld(seed: number, o: WorldOpts): World {
  const w = new World(seed, chemistry(), o);
  w.fillFood();
  const r = w.rng, fk = founderKinds();
  const used = new Set<number>();
  for (let i = 0; i < FOUNDER_WELLS; i++) {
    // Distinct wells: a second planting in one well would ask for more monomers than it holds.
    let at = r.int(w.N);
    while (used.has(at)) at = r.int(w.N);
    used.add(at);
    for (const [k, c] of fk) w.plant(at, k, c);
  }
  return w;
}

/** Read-only observer. A well's core is the set of non-food kinds that each hold at least 1/CORE_FRAC of its
 *  polymer units, averaged over the last few observations (bit mask lo/hi), plus, when the world carries marks, the commonest mark on those molecules. A core
 *  becomes the well's held core once it has been seen HOLD observations in a row; a birth is a well taking up a held
 *  core it did not hold before (a set spreading into a well, or a new set arising there). */
class Observer {
  readonly N: number; readonly W: number;
  candLo: Int32Array; candHi: Int32Array; candMk: Int32Array; candAge: Int32Array;
  heldLo: Int32Array; heldHi: Int32Array; heldMk: Int32Array;   // the well's established core
  births = 0; novel = 0;
  seen = new Set<string>();
  constructor(W: number) {
    this.W = W; this.N = W * W;
    const z = () => new Int32Array(this.N);
    this.candLo = z(); this.candHi = z(); this.candMk = z(); this.candAge = z(); this.heldLo = z(); this.heldHi = z(); this.heldMk = z();
    this.avg = new Int32Array(this.N * NK);
  }
  avg: Int32Array;
  observe(world: World): void {
    const n = world.n, mk = world.mk, M = world.M, tally = new Int32Array(Math.max(1, M)), avg = this.avg;
    for (let w = 0; w < this.N; w++) {
      let lo = 0, hi = 0, poly = 0, mark = 0; const b = w * NK;
      // smoothed polymer units per kind (x16, integer moving average over about four observations)
      for (let k = FOOD_KINDS; k < NK; k++) { avg[b + k] += (n[b + k] * LEN[k] * 16 - avg[b + k]) >> 2; poly += avg[b + k]; }
      if (poly >= POLY_MIN * 16) {
        tally.fill(0);
        for (let k = FOOD_KINDS; k < NK; k++) if (avg[b + k] * CORE_FRAC >= poly) {
          const i = k - FOOD_KINDS; if (i < 31) lo |= 1 << i; else hi |= 1 << (i - 31);
          if (mk) for (let v = 0; v < M; v++) tally[v] += mk[(b + k) * M + v];
        }
        if (mk) for (let v = 1; v < M; v++) if (tally[v] > tally[mark]) mark = v;
      }
      if (lo === this.candLo[w] && hi === this.candHi[w] && mark === this.candMk[w]) this.candAge[w]++;
      else { this.candLo[w] = lo; this.candHi[w] = hi; this.candMk[w] = mark; this.candAge[w] = 1; }
      if (this.candAge[w] === HOLD && (lo !== this.heldLo[w] || hi !== this.heldHi[w] || mark !== this.heldMk[w])) {
        this.heldLo[w] = lo; this.heldHi[w] = hi; this.heldMk[w] = mark;
        if (lo | hi) {
          this.births++;
          const key = `${lo}:${hi}:${mark}`;
          if (!this.seen.has(key)) { this.seen.add(key); this.novel++; }
        }
      }
    }
  }
}

function hueRgb(h: number, s: number, v: number): [number, number, number] {
  // integer-ish HSV, h in 0..359, s and v in 0..1 (only used for drawing)
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
const RAD = Math.PI / 180;
/** Picture only: a fixed hue per kind (golden-angle steps, so related ids are far apart on the wheel). */
const KIND_HUE = Array.from({ length: NK }, (_, k) => (k * 137.508) % 360);
const HUE_COS = KIND_HUE.map((h) => Math.cos(h * RAD)), HUE_SIN = KIND_HUE.map((h) => Math.sin(h * RAD));

/** Mean table rate constant of each kind's catalysis edges (0 if it catalyses nothing). From the real table in
 *  every condition, so in `neutral` it is an unused label that can only drift. */
const TABLE_K = (() => {
  const ch = chemistry(), out = new Float64Array(NK);
  for (let c = 0; c < NK; c++) {
    let s = 0, m = 0;
    for (let r = ch.joinStart[c]; r < ch.joinStart[c + 1]; r++) { s += ch.join[r * 4 + 3]; m++; }
    for (let r = ch.cutStart[c]; r < ch.cutStart[c + 1]; r++) { s += ch.cut[r * 4 + 3]; m++; }
    out[c] = m ? s / m : 0;
  }
  return out;
})();

class SetsSim implements Sim {
  readonly w = SIDE * PX; readonly h = SIDE * PX;
  world: World; obs: Observer;
  get t() { return this.world.t; }
  constructor(seed: number, condition: Condition) {
    this.world = seedWorld(seed, opts(condition, SIDE));
    this.obs = new Observer(SIDE);
    this.obs.observe(this.world);
  }
  step(): void {
    this.world.step();
    if (this.world.t % OBS === 0) this.obs.observe(this.world);
  }
  conserved(): number { return this.world.units(); }
  digest(): number { return this.world.digest(); }
  /** Each kind has a fixed hue (and in neutral each mark turns it further round the wheel); a well's colour is the
   *  mass-weighted mix of its polymers' hues, so a well running one set has that set's colour, a mixed well is paler,
   *  and a takeover shows as a change of colour. Brightness is polymer mass; dark blue is food without polymer. */
  render(out: Uint8ClampedArray): void {
    const n = this.world.n, mk = this.world.mk, M = this.world.M;
    for (let wy = 0; wy < SIDE; wy++) for (let wx = 0; wx < SIDE; wx++) {
      const w = wy * SIDE + wx, b = w * NK;
      let poly = 0, food = 0, cx = 0, cy = 0;
      for (let k = 0; k < NK; k++) {
        const m = n[b + k] * LEN[k]; if (!m) continue;
        if (k < FOOD_KINDS) { food += m; continue; }
        poly += m;
        if (mk) for (let v = 0; v < M; v++) { const u = mk[(b + k) * M + v] * LEN[k], h = KIND_HUE[k] + (v * 360) / M; cx += u * Math.cos(h * RAD); cy += u * Math.sin(h * RAD); }
        else { cx += m * HUE_COS[k]; cy += m * HUE_SIN[k]; }
      }
      let rgb: [number, number, number];
      if (poly < POLY_MIN) {
        const f = Math.min(1, food / FOOD_PER_WELL), p = poly / POLY_MIN;
        rgb = [Math.round(12 + 18 * p), Math.round(14 + 18 * p), Math.round(30 + 40 * f + 18 * p)];
      } else {
        const hue = ((Math.atan2(cy, cx) / RAD) + 360) % 360, purity = Math.hypot(cx, cy) / poly;
        rgb = hueRgb(hue, 0.25 + 0.7 * purity, 0.35 + 0.65 * Math.min(1, poly / (FOOD_PER_WELL / 2)));
      }
      for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
        const i = ((wy * PX + y) * this.w + wx * PX + x) * 4;
        out[i] = rgb[0]; out[i + 1] = rgb[1]; out[i + 2] = rgb[2]; out[i + 3] = 255;
      }
    }
  }
  census(): Record<string, number> {
    const n = this.world.n, o = this.obs, N = SIDE * SIDE, mk = this.world.mk, M = this.world.M;
    let food = 0, poly = 0, lenMass = 0, kMass = 0, occupied = 0, sizeSum = 0, foreign = 0, remarked = 0;
    const counts = new Map<string, number>();
    for (let w = 0; w < N; w++) {
      const b = w * NK;
      for (let k = 0; k < NK; k++) {
        const m = n[b + k]; if (!m) continue;
        if (k < FOOD_KINDS) { food += m * LEN[k]; continue; }
        poly += m * LEN[k]; lenMass += m * LEN[k] * LEN[k]; kMass += m * LEN[k] * TABLE_K[k];
        if (!FOUNDER_KIND[k]) foreign += m * LEN[k];
        if (mk) remarked += (m - mk[(b + k) * M]) * LEN[k];
      }
      const lo = o.heldLo[w], hi = o.heldHi[w];
      if (lo | hi) {
        occupied++;
        let s = 0; for (let x = lo; x; x &= x - 1) s++; for (let x = hi; x; x &= x - 1) s++;
        sizeSum += s;
        const key = `${lo}:${hi}:${o.heldMk[w]}`; counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    // replicators: connected patches (4-neighbour, torus) of wells holding the same established core, size >= 2
    const seen = new Uint8Array(N); let patches = 0;
    const stack: number[] = [];
    for (let s0 = 0; s0 < N; s0++) {
      if (seen[s0] || !(o.heldLo[s0] | o.heldHi[s0])) continue;
      seen[s0] = 1; stack.push(s0); let size = 0;
      while (stack.length) {
        const w = stack.pop()!; size++;
        const x = w % SIDE, y = (w - x) / SIDE;
        for (const v of [y * SIDE + (x + 1) % SIDE, y * SIDE + (x + SIDE - 1) % SIDE, ((y + 1) % SIDE) * SIDE + x, ((y + SIDE - 1) % SIDE) * SIDE + x])
          if (!seen[v] && o.heldLo[v] === o.heldLo[w] && o.heldHi[v] === o.heldHi[w] && o.heldMk[v] === o.heldMk[w]) { seen[v] = 1; stack.push(v); }
      }
      if (size >= 2) patches++;
    }
    let top = 0, cores = 0;
    for (const c of counts.values()) { if (c > top) top = c; if (c >= 3) cores++; }
    return {
      replicators: patches,
      births: o.births,
      novel: o.novel,
      cores,
      topShare: occupied ? top / occupied : 0,
      occupied: occupied / N,
      food: food / N,
      tableK: poly ? kMass / poly : 0,
      coreSize: occupied ? sizeSum / occupied : 0,
      meanLen: poly ? lenMass / poly : 0,
      foreign: poly ? foreign / poly : 0,
      remarked: poly ? remarked / poly : 0,
    };
  }
}

/** Polymer units in the founder's kinds (for the assay note). */
function founderUnits(w: World): number {
  let u = 0; for (let i = 0; i < w.N; i++) for (let k = FOOD_KINDS; k < NK; k++) if (FOUNDER_KIND[k]) u += w.n[i * NK + k] * LEN[k];
  return u;
}

/** Run a condition to the end and return its world. */
function runTo(seed: number, condition: Condition, steps: number): World {
  const s = new SetsSim(seed, condition);
  for (let i = 0; i < steps; i++) s.step();
  return s.world;
}

const ASSAY_STEPS = 3000;

/** Left half: the end-of-run stock of `condition` (its polymers, well by well, from the left half of the run's
 *  lattice). Right half: founder stock, the same seed run for as long with variation off (nomut), from the right
 *  half, so both halves are mature and equally spread. Food is refreshed to a sea of monomers (each well topped up to
 *  FOOD_PER_WELL units). Every left-half polymer carries hidden mark 1, every right-half one mark 0; marks pass to
 *  products as world.ts describes (a polymer descends from the polymer it was built on, or from its catalyst when it
 *  was built from food alone); variation is off. Share = mark-1 polymer units / all polymer units at the end. In neutral the end-of-run chemistry is exactly nomut's, so this measures what the assay does with no
 *  heritable difference at all. */
export function assayWorlds(seed: number, condition: Condition, steps = MOVIE, assaySteps = ASSAY_STEPS): AssayResult {
  const evolved = runTo(seed, condition, steps);
  const founder = runTo(seed, 'nomut', steps);
  const a = new World(seed ^ 0x55aa, chemistry(), { W: SIDE, H: SIDE, novelty: false, marks: 2, markNovelty: false });
  let leftPoly = 0, rightPoly = 0;
  for (let w = 0; w < a.N; w++) {
    const left = w % SIDE < SIDE / 2, src = left ? evolved.n : founder.n, b = w * NK;
    let poly = 0;
    for (let k = FOOD_KINDS; k < NK; k++) {
      a.n[b + k] = src[b + k]; poly += src[b + k] * LEN[k];
      a.mk![(b + k) * 2 + (left ? 1 : 0)] = src[b + k];
    }
    const fresh = Math.max(0, FOOD_PER_WELL - poly);
    a.n[b] = fresh >> 1; a.n[b + 1] = fresh - (fresh >> 1);
    if (left) leftPoly += poly; else rightPoly += poly;
  }
  for (let i = 0; i < assaySteps; i++) a.step();
  let tagged = 0, all = 0;
  const mk = a.mk!;
  for (let w = 0; w < a.N; w++) for (let k = FOOD_KINDS; k < NK; k++) { all += a.n[w * NK + k] * LEN[k]; tagged += mk[(w * NK + k) * 2 + 1] * LEN[k]; }
  const share = all ? tagged / all : 0.5;
  const start = leftPoly / Math.max(1, leftPoly + rightPoly);
  return { share, note: `share at planting ${start.toFixed(3)} (polymer units ${leftPoly} end-of-run vs ${rightPoly} founder); founder kinds ${(founderUnits(a) / Math.max(1, all)).toFixed(3)} of polymer at the end` };
}

const def: SimDef = {
  key: 'sets',
  title: 'Sets that make each other',
  summary: 'Short binary polymers join and break in a lattice of wells fed with monomers. No molecule copies itself: a polymer only forms fast when another kind catalyses that join, so what persists is a set of kinds that make each other from food, and it spreads to neighbouring wells as its molecules drift there. Rare uncatalysed joins and cuts make new kinds; one that closes a new loop can change which set a patch runs, and that set is what its neighbours inherit.',
  legend: [
    { colour: '#4ecc0a', label: 'the founder set: kinds 0101 and 01010 making each other' },
    { colour: '#9ff5ee', label: 'stronger sets grown on the founder core (101, 110, 1110, 10000 and more); every kind has its own hue and a well shows the mix of its polymers, so mixed wells are pale' },
    { colour: '#ff78e0', label: 'other sets, for example one rich in 100 and 00100 (same rule: the hue says which kinds)' },
    { colour: '#0c0e46', label: 'food (monomers and dimers) with little or no polymer; brighter wells hold more polymer' },
  ],
  traits: ['food', 'tableK', 'foreign', 'meanLen'],
  movieSteps: MOVIE,
  stepsPerFrame: 6,
  create: (seed, condition) => new SetsSim(seed, condition),
  assay: (seed, condition) => assayWorlds(seed, condition),
};
export default def;
