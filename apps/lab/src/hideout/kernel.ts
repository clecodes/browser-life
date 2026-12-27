/**
 * Hideout: skins that evolve to escape a learning eye.
 *
 * The world is one picture in four greys. Its ground comes in three kinds, side by side. By default they are three weaves
 * of stripes that repeat exactly: upright, level and slanted. (The first design, still here as ground: 'rough', was bark in
 * uneven streaks, gravel in fine grain and lichen in soft blotches; there a plain grey disc was enough to fool the eye.)
 * Animals are declared things: each owns a 24 by 24 patch with a round body,
 * holds a fixed amount of flesh and sits still. What an animal inherits is a growth rule for its skin: a table of 125
 * entries that says which grey, or no skin at all, goes next to which left, upper and upper-left neighbours. The skin is
 * painted pixel by pixel from that table, so the pattern and the ragged outline both come out of the rule.
 *
 * One eye hunts. Each step it glances at some places, and at each it takes a 5 by 5 scrap of the picture. It scores the
 * scrap as unlike the ground it remembers and like the prey it remembers, and it strikes the best one. If the scrap it
 * strikes holds skin, it has caught that animal and remembers the scrap as prey. If not, it has missed and remembers the
 * scrap as ground. Nothing else kills. Nothing here measures how well a skin hides.
 *
 * A caught animal's flesh goes to the soil. When the soil holds enough for one animal, a survivor drawn by lot has a young
 * one close by with a copy of its rule, sometimes with one copy error. Flesh in animals plus soil never changes.
 *
 * Whole numbers only. Every draw is a hash of (seed, step, index, channel).
 */

export const PATCH = 24;
export const SCRAP = 5;
export const CLEAR = 4;
export const ENTRIES = 125;
/** Ground layouts: 0 is home, 1 and 2 move every band's ground one or two bands along, 3 is plain pale ground. */
export const PLAIN = 3;
const CELLS = SCRAP * SCRAP;
const AREA = PATCH * PATCH;
/** The coarse glance: 5 by 5 blocks of 4 by 4 pixels, centred on the same place. */
const BLOCK = 4;
const REACH_BACK = 8;
const FINE_WORST = CELLS * 3;
const COARSE_WORST = CELLS * 3 * BLOCK * BLOCK;

export interface HideoutConfig {
  seed: number;
  width: number;
  height: number;
  /**
   * How the three kinds of ground are drawn. 'rough': bark in uneven streaks, gravel in fine grain, lichen in soft blotches.
   * 'woven': three weaves of stripes that repeat exactly (upright, level and slanted), with greys and widths drawn from
   * the seed, so that no 5 by 5 scrap of ground is one plain grey.
   */
  ground: 'rough' | 'woven';
  /** How many animals the world starts with. Flesh is conserved, so it never holds more. */
  animals: number;
  /** Flesh in one animal. */
  flesh: number;
  /** Places the eye glances at before each strike. */
  glances: number;
  /** Scraps of empty ground the eye remembers. */
  groundScraps: number;
  /** Scraps of recent catches the eye remembers. */
  preyScraps: number;
  /** How much "unlike ground" and "like past prey" count in the eye's score. */
  groundWeight: number;
  preyWeight: number;
  /** Chance in 256 that a copied rule carries one error. */
  errorPer256: number;
  /** Of those errors, the chance in 256 that an entry is repeated into the next one rather than changed. */
  repeatPer256: number;
  /**
   * A rule that paints fewer pixels than this is not a skin, and that young one is not born. The body holds 448.
   * At 400 the outline can be ragged but the skin cannot be lace that shows the ground through.
   */
  minSkin: number;
  /** How far, in pixels, a young one settles from its parent, and how far a shuffle goes. */
  reach: number;
  /** Places tried for a young one before giving up for this step. */
  tries: number;
  /** Chance in 1024, each step, that one animal shuffles to a new spot close by. */
  shufflePer1024: number;
  /** The first repair named in the spec: a second, coarser glance at the same place. Off unless asked for. */
  coarse: boolean;
  /** The knock-out: the eye looks, scores and learns as before, but the animal that dies is drawn by lot. */
  control: boolean;
}

export function defaultHideoutConfig(): HideoutConfig {
  return {
    seed: 1, width: 512, height: 384, ground: 'woven', animals: 120, flesh: 64, glances: 100, groundScraps: 64, preyScraps: 32,
    groundWeight: 1, preyWeight: 1, errorPer256: 128, repeatPer256: 64, minSkin: 400, reach: 48, tries: 8,
    shufflePer1024: 16, coarse: false, control: false,
  };
}

const CH = {
  place: 1, gx: 2, gy: 3, victim: 4, parent: 5, bx: 6, by: 7, err: 8, entry: 9, kind: 10, value: 11, shuffle: 12, who: 13,
  sx: 14, sy: 15, eyeX: 16, eyeY: 17, barkRun: 20, barkGrey: 21, barkFleck: 22, gravel: 23, grain: 24, lichen: 25, weave: 26,
} as const;

function mix(h: number, k: number): number {
  k = Math.imul(k, 0xcc9e2d51); k = (k << 15) | (k >>> 17); k = Math.imul(k, 0x1b873593);
  h ^= k; h = (h << 13) | (h >>> 19);
  return (Math.imul(h, 5) + 0xe6546b64) | 0;
}

/** A whole number from 0 to 2^32 - 1 that depends only on its four inputs. */
export function hash(seed: number, a: number, b: number, c: number): number {
  let h = mix(mix(mix(mix(0x2545f491, seed), a), b), c);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

/** The round body inside the 24 by 24 patch. Outside it there is never skin. */
export const BODY: Uint8Array = (() => {
  const m = new Uint8Array(AREA);
  for (let y = 0; y < PATCH; y++) for (let x = 0; x < PATCH; x++) {
    const dx = 2 * x - (PATCH - 1), dy = 2 * y - (PATCH - 1);
    m[y * PATCH + x] = dx * dx + dy * dy <= PATCH * PATCH ? 1 : 0;
  }
  return m;
})();

/** Paint a skin from its rule, row by row from the top left. Returns the picture and how many pixels hold skin. */
export function paintSkin(rule: Uint8Array): { skin: Uint8Array; area: number } {
  const skin = new Uint8Array(AREA).fill(CLEAR);
  let area = 0;
  for (let y = 0; y < PATCH; y++) for (let x = 0; x < PATCH; x++) {
    const i = y * PATCH + x;
    if (!BODY[i]) continue;
    const left = x > 0 ? skin[i - 1] : CLEAR, up = y > 0 ? skin[i - PATCH] : CLEAR;
    const upLeft = x > 0 && y > 0 ? skin[i - PATCH - 1] : CLEAR;
    const v = rule[left * 25 + up * 5 + upLeft];
    skin[i] = v;
    if (v !== CLEAR) area++;
  }
  return { skin, area };
}

/** The founder's rule: every entry gives the palest grey, so the founder is a plain pale disc. */
export function founderRule(): Uint8Array {
  return new Uint8Array(ENTRIES).fill(3);
}

/** One copy error, from three draws: an entry is changed to a drawn value, or repeated into the entry after it. */
export function copyError(rule: Uint8Array, entryDraw: number, kindDraw: number, valueDraw: number, repeatPer256: number): Uint8Array {
  const out = rule.slice();
  const e = entryDraw % ENTRIES;
  if ((kindDraw & 255) < repeatPer256) out[(e + 1) % ENTRIES] = out[e];
  else out[e] = valueDraw % 5;
  return out;
}

const BARK = [0, 0, 0, 1, 1, 1, 1, 2];
const GRAVEL = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3];

/** Which kind of ground (0, 1, 2: bark, gravel, lichen, or the upright, level and slanted weaves; 3: plain) lies at column x under a layout. */
export function kindAt(cfg: HideoutConfig, layout: number, x: number): number {
  return layout === PLAIN ? PLAIN : (Math.floor((x * 3) / cfg.width) + layout) % 3;
}

/**
 * One weave, drawn from the seed: three different greys in stripes two, one and one or two pixels wide, starting anywhere.
 * Four or five pixels to a repeat, so a 5 by 5 scrap always holds at least two greys.
 */
export function weave(seed: number, kind: number): number[] {
  const greys = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) { const j = hash(seed, kind, i, CH.weave) % (i + 1); [greys[i], greys[j]] = [greys[j], greys[i]]; }
  const [a, b, c] = greys;
  const stripes = hash(seed, kind, 9, CH.weave) % 2 ? [a, a, b, c, c] : [a, a, b, c];
  const turn = hash(seed, kind, 8, CH.weave) % stripes.length;
  return stripes.map((_, i) => stripes[(i + turn) % stripes.length]);
}

/** The bare ground, made from the seed. */
export function makeGround(cfg: HideoutConfig, layout: number): Uint8Array {
  const { width: W, height: H, seed } = cfg;
  const g = new Uint8Array(W * H);
  if (cfg.ground === 'woven') {
    const weaves = [weave(seed, 0), weave(seed, 1), weave(seed, 2)];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const kind = kindAt(cfg, layout, x);
      // Upright stripes, level stripes, slanted stripes.
      g[y * W + x] = kind === PLAIN ? 3 : weaves[kind][(kind === 0 ? x : kind === 1 ? y : x + y) % weaves[kind].length];
    }
    return g;
  }
  const column = new Uint8Array(W + 1);
  let grey = BARK[hash(seed, 0, 1, CH.barkGrey) & 7];
  for (let x = 0; x <= W; x++) {
    if (hash(seed, x, 0, CH.barkRun) % 3 === 0) grey = BARK[hash(seed, x, 0, CH.barkGrey) & 7];
    column[x] = grey;
  }
  const knot = (ix: number, iy: number) => hash(seed, ix, iy, CH.lichen) & 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const kind = kindAt(cfg, layout, x);
    let v = 3;
    if (kind === 0) v = column[hash(seed, x, y >> 2, CH.barkFleck) % 10 === 0 ? x + 1 : x];
    else if (kind === 1) {
      const p = hash(seed, x, y, CH.grain);
      v = (p & 3) === 0 ? GRAVEL[(p >> 2) & 15] : GRAVEL[hash(seed, x >> 1, y >> 1, CH.gravel) & 15];
    } else if (kind === 2) {
      const ix = x >> 4, iy = y >> 4, fx = x & 15, fy = y & 15;
      const top = knot(ix, iy) * (16 - fx) + knot(ix + 1, iy) * fx, bottom = knot(ix, iy + 1) * (16 - fx) + knot(ix + 1, iy + 1) * fx;
      const level = (top * (16 - fy) + bottom * fy) >> 8;
      v = level < 112 ? 0 : level < 144 ? 1 : 2;
    }
    g[y * W + x] = v;
  }
  return g;
}

export interface Animal {
  id: number;
  x: number;
  y: number;
  rule: Uint8Array;
  skin: Uint8Array;
  /** Pixels of skin. */
  area: number;
  flesh: number;
  born: number;
  /** How many births lie between this animal and a founder. */
  depth: number;
  /** True only in the planting assay: the skin is a picture laid on by hand and copied whole, and the rule is not used. */
  painted: boolean;
}

/** What the eye remembers. Fine scraps are 25 greys; coarse scraps are 25 sums over 4 by 4 blocks. */
export interface Eye {
  ground: Uint8Array; groundCoarse: Uint16Array; groundCount: number; groundAt: number;
  prey: Uint8Array; preyCoarse: Uint16Array; preyCount: number; preyAt: number;
}

export interface Census {
  step: number; animals: number; fleshInAnimals: number; soil: number; total: number; residual: number;
  catches: number; misses: number; touches: number; births: number; stillborn: number; crowded: number;
}

interface SavedAnimal { id: number; x: number; y: number; rule: string; skin?: string; flesh: number; born: number; depth: number }
export interface Snapshot {
  v: 1; cfg: HideoutConfig; step: number; layout: number; soil: number; nextId: number;
  counts: number[]; slots: (SavedAnimal | null)[];
  eye: { ground: string; groundCoarse: number[]; groundCount: number; groundAt: number; prey: string; preyCoarse: number[]; preyCount: number; preyAt: number };
}

const digits = (a: Uint8Array) => Array.from(a).join('');
const undigits = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) - 48);

/** The smallest summed difference between one scrap and any of the first n remembered ones. */
function nearest(memory: Uint8Array | Uint16Array, n: number, scrap: Uint8Array | Uint16Array, worst: number): number {
  let best = worst;
  for (let k = 0, o = 0; k < n; k++, o += CELLS) {
    let d = 0;
    for (let r = 0; r < CELLS; r += SCRAP) {
      d += Math.abs(memory[o + r] - scrap[r]) + Math.abs(memory[o + r + 1] - scrap[r + 1]) + Math.abs(memory[o + r + 2] - scrap[r + 2])
        + Math.abs(memory[o + r + 3] - scrap[r + 3]) + Math.abs(memory[o + r + 4] - scrap[r + 4]);
      if (d >= best) break;
    }
    if (d < best) best = d;
  }
  return best;
}

export class HideoutWorld {
  readonly cfg: HideoutConfig;
  step = 0;
  layout = 0;
  soil = 0;
  nextId = 1;
  living = 0;
  catches = 0;
  misses = 0;
  /** Glances that held any skin. With `glances` glances a step, this over the two is what a blind eye would catch. */
  touches = 0;
  births = 0;
  stillborn = 0;
  crowded = 0;
  slots: (Animal | null)[];
  /** The bare ground, the picture the eye sees (ground with skins on it), and which slot owns each pixel of skin. */
  ground: Uint8Array;
  pic: Uint8Array;
  owner: Int16Array;
  eye: Eye;
  private readonly total: number;
  private readonly scrap = new Uint8Array(CELLS);
  private readonly blocks = new Uint16Array(CELLS);
  private bestX = 0;
  private bestY = 0;
  private lookTouches = 0;

  constructor(settings: Partial<HideoutConfig> = {}, saved?: Snapshot) {
    // A world saved before the ground could be chosen was on rough ground.
    const cfg = this.cfg = { ...defaultHideoutConfig(), ...(saved ? { ...saved.cfg, ground: saved.cfg.ground ?? 'rough' } : settings) };
    const whole = [cfg.seed, cfg.width, cfg.height, cfg.animals, cfg.flesh, cfg.glances, cfg.groundScraps, cfg.preyScraps, cfg.reach, cfg.tries, cfg.minSkin];
    whole.push(cfg.groundWeight, cfg.preyWeight, cfg.errorPer256, cfg.repeatPer256, cfg.shufflePer1024);
    if (cfg.ground !== 'rough' && cfg.ground !== 'woven') throw new Error('hideout: no such ground');
    if (whole.some((n) => !Number.isInteger(n) || n < 0)) throw new Error('hideout: settings must be whole numbers');
    // The limits keep every sum far inside whole-number range and keep the hash indexes of different draws apart.
    if (cfg.width < 96 || cfg.height < 96 || cfg.width > 4096 || cfg.height > 4096 || cfg.animals < 1 || cfg.animals > 30000 || cfg.flesh < 1 || cfg.flesh > 65536
      || cfg.glances < 1 || cfg.glances > 100000 || cfg.groundScraps < 1 || cfg.groundScraps > 4096 || cfg.preyScraps < 1 || cfg.preyScraps > 4096
      || cfg.groundWeight > 64 || cfg.preyWeight > 64 || cfg.tries > 256 || cfg.seed > 0xffffffff) throw new Error('hideout: settings out of range');
    this.total = cfg.animals * cfg.flesh;
    this.slots = new Array<Animal | null>(cfg.animals).fill(null);
    this.layout = saved ? saved.layout : 0;
    this.ground = makeGround(cfg, this.layout);
    this.pic = this.ground.slice();
    this.owner = new Int16Array(cfg.width * cfg.height).fill(-1);
    if (saved) {
      this.step = saved.step; this.soil = saved.soil; this.nextId = saved.nextId;
      [this.catches, this.misses, this.touches, this.births, this.stillborn, this.crowded] = saved.counts;
      if (saved.slots.length !== cfg.animals) throw new Error('hideout: a saved world with the wrong number of slots');
      saved.slots.forEach((s, i) => {
        if (!s) return;
        const rule = undigits(s.rule);
        const painted = s.skin !== undefined;
        const skin = painted ? undigits(s.skin!) : paintSkin(rule).skin;
        const inside = Number.isInteger(s.x) && Number.isInteger(s.y) && s.x >= 0 && s.y >= 0 && s.x <= cfg.width - PATCH && s.y <= cfg.height - PATCH;
        if (rule.length !== ENTRIES || skin.length !== AREA || rule.some((v) => v > CLEAR) || skin.some((v, k) => v > CLEAR || (!BODY[k] && v !== CLEAR)) || !inside || s.flesh !== cfg.flesh || !this.fits(s.x, s.y, -1)) throw new Error('hideout: a saved animal that cannot be');
        this.put(i, { id: s.id, x: s.x, y: s.y, rule, skin, area: skin.reduce((n, v) => n + (v !== CLEAR ? 1 : 0), 0), flesh: s.flesh, born: s.born, depth: s.depth, painted });
      });
      const e = saved.eye;
      this.eye = {
        ground: undigits(e.ground), groundCoarse: Uint16Array.from(e.groundCoarse), groundCount: e.groundCount, groundAt: e.groundAt,
        prey: undigits(e.prey), preyCoarse: Uint16Array.from(e.preyCoarse), preyCount: e.preyCount, preyAt: e.preyAt,
      };
      const lengths = [this.eye.ground.length, this.eye.groundCoarse.length, this.eye.prey.length, this.eye.preyCoarse.length];
      if (lengths[0] !== cfg.groundScraps * CELLS || lengths[1] !== lengths[0] || lengths[2] !== cfg.preyScraps * CELLS || lengths[3] !== lengths[2]) throw new Error('hideout: a saved eye of the wrong size');
      if (this.census().residual !== 0) throw new Error('hideout: a saved world whose flesh does not add up');
      return;
    }
    this.eye = this.freshEye();
    const rule = founderRule(), { skin, area } = paintSkin(rule);
    if (area < cfg.minSkin) throw new Error('hideout: the founder is not a skin under these settings');
    for (let i = 0; i < cfg.animals; i++) {
      let placed = false;
      for (let t = 0; t < 4000 && !placed; t++) {
        const x = hash(cfg.seed, i, t, CH.place) % (cfg.width - PATCH + 1), y = hash(cfg.seed, i, t, CH.place + 100) % (cfg.height - PATCH + 1);
        if (!this.fits(x, y, -1)) continue;
        this.put(i, { id: this.nextId++, x, y, rule, skin, area, flesh: cfg.flesh, born: 0, depth: 0, painted: false });
        placed = true;
      }
      if (!placed) throw new Error('hideout: no room for the founders');
    }
  }

  static restore(saved: Snapshot): HideoutWorld {
    return new HideoutWorld({}, saved);
  }

  /** An eye that has only ever seen the bare ground as it is laid out now: full ground memory, no prey memory. */
  freshEye(): Eye {
    const { cfg } = this, n = cfg.groundScraps;
    const eye: Eye = {
      ground: new Uint8Array(n * CELLS), groundCoarse: new Uint16Array(n * CELLS), groundCount: n, groundAt: 0,
      prey: new Uint8Array(cfg.preyScraps * CELLS), preyCoarse: new Uint16Array(cfg.preyScraps * CELLS), preyCount: 0, preyAt: 0,
    };
    for (let k = 0; k < n; k++) {
      const [gx, gy] = this.glanceAt(0, k, CH.eyeX, CH.eyeY);
      this.readScrap(this.ground, gx, gy);
      eye.ground.set(this.scrap, k * CELLS);
      if (cfg.coarse) { this.readBlocks(this.ground, gx, gy); eye.groundCoarse.set(this.blocks, k * CELLS); }
    }
    return eye;
  }

  /** Where glance number i of a step lands: the top left of its 5 by 5 scrap. The coarse glance needs room around it. */
  private glanceAt(key: number, i: number, chX: number, chY: number): [number, number] {
    const { cfg } = this, back = cfg.coarse ? REACH_BACK : 0, lost = cfg.coarse ? SCRAP * BLOCK - 1 : SCRAP - 1;
    return [back + hash(cfg.seed, key, i, chX) % (cfg.width - lost), back + hash(cfg.seed, key, i, chY) % (cfg.height - lost)];
  }

  /** Copy the 5 by 5 scrap at a place into `scrap`. Returns how many of its pixels are skin. */
  private readScrap(pic: Uint8Array, gx: number, gy: number): number {
    const W = this.cfg.width, s = this.scrap, own = this.owner;
    let skin = 0;
    for (let r = 0, k = 0; r < SCRAP; r++) for (let c = 0, i = (gy + r) * W + gx; c < SCRAP; c++, i++, k++) {
      s[k] = pic[i];
      if (own[i] >= 0) skin++;
    }
    return skin;
  }

  /** Copy the 5 by 5 blocks around a place into `blocks`: each is the sum of 16 pixels. */
  private readBlocks(pic: Uint8Array, gx: number, gy: number): void {
    const W = this.cfg.width, b = this.blocks;
    for (let r = 0, k = 0; r < SCRAP; r++) for (let c = 0; c < SCRAP; c++, k++) {
      let sum = 0;
      for (let y = 0; y < BLOCK; y++) for (let x = 0, i = (gy - REACH_BACK + r * BLOCK + y) * W + gx - REACH_BACK + c * BLOCK; x < BLOCK; x++, i++) sum += pic[i];
      b[k] = sum;
    }
  }

  /** One look: glance at `glances` places and keep the most suspicious. The first of equals wins. */
  private look(key: number, eye: Eye, chX: number, chY: number): void {
    const { cfg, pic } = this;
    let best = 0;
    this.lookTouches = 0;
    for (let i = 0; i < cfg.glances; i++) {
      const [gx, gy] = this.glanceAt(key, i, chX, chY);
      if (this.readScrap(pic, gx, gy)) this.lookTouches++;
      let unlikeGround = 16 * nearest(eye.ground, eye.groundCount, this.scrap, FINE_WORST);
      let unlikePrey = 16 * (eye.preyCount ? nearest(eye.prey, eye.preyCount, this.scrap, FINE_WORST) : FINE_WORST);
      if (cfg.coarse) {
        this.readBlocks(pic, gx, gy);
        unlikeGround += nearest(eye.groundCoarse, eye.groundCount, this.blocks, COARSE_WORST);
        unlikePrey += eye.preyCount ? nearest(eye.preyCoarse, eye.preyCount, this.blocks, COARSE_WORST) : COARSE_WORST;
      }
      const score = cfg.groundWeight * unlikeGround - cfg.preyWeight * unlikePrey;
      if (i === 0 || score > best) { best = score; this.bestX = gx; this.bestY = gy; }
    }
  }

  /** The slot of the animal with most skin in the 5 by 5 scrap at a place (the first met of equals), or -1. */
  private struck(gx: number, gy: number): number {
    const W = this.cfg.width, own = this.owner;
    const who: number[] = [], count: number[] = [];
    for (let r = 0; r < SCRAP; r++) for (let c = 0, i = (gy + r) * W + gx; c < SCRAP; c++, i++) {
      if (own[i] < 0) continue;
      const k = who.indexOf(own[i]);
      if (k < 0) { who.push(own[i]); count.push(1); } else count[k]++;
    }
    let best = -1;
    for (let k = 0; k < who.length; k++) if (best < 0 || count[k] > count[best]) best = k;
    return best < 0 ? -1 : who[best];
  }

  /** Would a patch at (x, y) overlap no other animal's patch? */
  fits(x: number, y: number, ignore: number): boolean {
    for (let i = 0; i < this.slots.length; i++) {
      const a = this.slots[i];
      if (a && i !== ignore && Math.abs(a.x - x) < PATCH && Math.abs(a.y - y) < PATCH) return false;
    }
    return true;
  }

  private paint(i: number, on: boolean): void {
    const a = this.slots[i]!, W = this.cfg.width;
    for (let y = 0; y < PATCH; y++) for (let x = 0; x < PATCH; x++) {
      const v = a.skin[y * PATCH + x];
      if (v === CLEAR) continue;
      const at = (a.y + y) * W + a.x + x;
      this.pic[at] = on ? v : this.ground[at];
      this.owner[at] = on ? i : -1;
    }
  }

  private put(i: number, a: Animal): void {
    if (this.slots[i]) throw new Error('hideout: slot in use');
    this.slots[i] = a;
    this.living++;
    this.paint(i, true);
  }

  private remove(i: number): void {
    const a = this.slots[i]!;
    this.paint(i, false);
    this.soil += a.flesh;
    a.flesh = 0;
    this.slots[i] = null;
    this.living--;
  }

  /** The slot of the k-th living animal, counting from 0. */
  kthLiving(k: number): number {
    for (let i = 0; i < this.slots.length; i++) if (this.slots[i] && k-- === 0) return i;
    throw new Error('hideout: no such animal');
  }

  private near(from: number, draw: number, most: number): number {
    const r = this.cfg.reach;
    return Math.min(most, Math.max(0, from + (draw % (2 * r + 1)) - r));
  }

  /** One try at a birth: a survivor drawn by lot copies its rule, and the young one settles close by if there is room. */
  private breed(attempt: number): void {
    const { cfg } = this, seed = cfg.seed, t = this.step;
    const parent = this.slots[this.kthLiving(hash(seed, t, attempt, CH.parent) % this.living)]!;
    let rule = parent.rule, skin = parent.skin, area = parent.area;
    if (!parent.painted && (hash(seed, t, attempt, CH.err) & 255) < cfg.errorPer256) {
      rule = copyError(parent.rule, hash(seed, t, attempt, CH.entry), hash(seed, t, attempt, CH.kind), hash(seed, t, attempt, CH.value), cfg.repeatPer256);
      ({ skin, area } = paintSkin(rule));
    }
    if (area < cfg.minSkin) { this.stillborn++; return; }
    const free = this.slots.indexOf(null);
    for (let k = 0; k < cfg.tries; k++) {
      const x = this.near(parent.x, hash(seed, t, attempt * 256 + k, CH.bx), cfg.width - PATCH);
      const y = this.near(parent.y, hash(seed, t, attempt * 256 + k, CH.by), cfg.height - PATCH);
      if (!this.fits(x, y, -1)) continue;
      this.soil -= cfg.flesh;
      this.put(free, { id: this.nextId++, x, y, rule, skin, area, flesh: cfg.flesh, born: t, depth: parent.depth + 1, painted: parent.painted });
      this.births++;
      return;
    }
    this.crowded++;
  }

  stepOnce(): void {
    const { cfg } = this, seed = cfg.seed, t = this.step;
    // The eye looks and strikes.
    this.look(t, this.eye, CH.gx, CH.gy);
    this.touches += this.lookTouches;
    const gx = this.bestX, gy = this.bestY, eye = this.eye;
    const caught = this.struck(gx, gy);
    this.readScrap(this.pic, gx, gy);
    if (cfg.coarse) this.readBlocks(this.pic, gx, gy);
    if (caught >= 0) {
      eye.prey.set(this.scrap, eye.preyAt * CELLS);
      if (cfg.coarse) eye.preyCoarse.set(this.blocks, eye.preyAt * CELLS);
      eye.preyAt = (eye.preyAt + 1) % cfg.preyScraps;
      eye.preyCount = Math.min(cfg.preyScraps, eye.preyCount + 1);
      this.catches++;
      this.remove(cfg.control ? this.kthLiving(hash(seed, t, 0, CH.victim) % this.living) : caught);
    } else {
      eye.ground.set(this.scrap, eye.groundAt * CELLS);
      if (cfg.coarse) eye.groundCoarse.set(this.blocks, eye.groundAt * CELLS);
      eye.groundAt = (eye.groundAt + 1) % cfg.groundScraps;
      this.misses++;
    }
    // The soil gives back what it can.
    for (let attempt = 0; attempt < 4 && this.soil >= cfg.flesh && this.living > 0; attempt++) this.breed(attempt);
    // Now and then one animal shuffles to a new spot close by.
    if (this.living > 0 && (hash(seed, t, 0, CH.shuffle) & 1023) < cfg.shufflePer1024) {
      const i = this.kthLiving(hash(seed, t, 0, CH.who) % this.living), a = this.slots[i]!;
      const x = this.near(a.x, hash(seed, t, 0, CH.sx), cfg.width - PATCH), y = this.near(a.y, hash(seed, t, 0, CH.sy), cfg.height - PATCH);
      if (this.fits(x, y, i)) { this.paint(i, false); a.x = x; a.y = y; this.paint(i, true); }
    }
    this.step++;
  }

  /** Swap the ground under the animals. The animals, and what the eye remembers, stay as they are. */
  setLayout(layout: number): void {
    if (![0, 1, 2, PLAIN].includes(layout)) throw new Error('hideout: no such layout');
    this.layout = layout;
    this.ground = makeGround(this.cfg, layout);
    this.pic = this.ground.slice();
    this.slots.forEach((a, i) => { if (a) this.paint(i, true); });
  }

  /**
   * A test that changes nothing: an eye that knows only the bare ground looks `rounds` times and learns nothing.
   * Returns how often its best glance held skin, and how many of all its glances did.
   */
  freshEyeTest(rounds: number): { rounds: number; hits: number; touches: number; glances: number } {
    const eye = this.freshEye();
    let hits = 0, touches = 0;
    for (let r = 0; r < rounds; r++) {
      this.look(r, eye, CH.gx + 200, CH.gy + 200);
      touches += this.lookTouches;
      if (this.struck(this.bestX, this.bestY) >= 0) hits++;
    }
    return { rounds, hits, touches, glances: rounds * this.cfg.glances };
  }

  /** Assay only: lay a hand-made picture on the animal in a slot. Its young inherit the picture whole. */
  plant(i: number, skin: Uint8Array): void {
    const a = this.slots[i];
    if (!a || skin.length !== AREA || skin.some((v) => v > CLEAR)) throw new Error('hideout: nothing to plant on, or not a picture in the four greys');
    this.paint(i, false);
    a.skin = skin.map((v, k) => (BODY[k] ? v : CLEAR));
    a.area = a.skin.reduce((n, v) => n + (v !== CLEAR ? 1 : 0), 0);
    a.painted = true;
    this.paint(i, true);
  }

  census(): Census {
    let animals = 0, fleshInAnimals = 0;
    for (const a of this.slots) if (a) { animals++; fleshInAnimals += a.flesh; }
    return {
      step: this.step, animals, fleshInAnimals, soil: this.soil, total: this.total, residual: fleshInAnimals + this.soil - this.total,
      catches: this.catches, misses: this.misses, touches: this.touches, births: this.births, stillborn: this.stillborn, crowded: this.crowded,
    };
  }

  snapshot(): Snapshot {
    const e = this.eye;
    return {
      v: 1, cfg: { ...this.cfg }, step: this.step, layout: this.layout, soil: this.soil, nextId: this.nextId,
      counts: [this.catches, this.misses, this.touches, this.births, this.stillborn, this.crowded],
      slots: this.slots.map((a) => a && { id: a.id, x: a.x, y: a.y, rule: digits(a.rule), ...(a.painted ? { skin: digits(a.skin) } : {}), flesh: a.flesh, born: a.born, depth: a.depth }),
      eye: {
        ground: digits(e.ground), groundCoarse: Array.from(e.groundCoarse), groundCount: e.groundCount, groundAt: e.groundAt,
        prey: digits(e.prey), preyCoarse: Array.from(e.preyCoarse), preyCount: e.preyCount, preyAt: e.preyAt,
      },
    };
  }

  /** Sixteen hex digits over the whole state: counters, every animal, the eye's memory and the picture. */
  digest(): string {
    let a = 0x811c9dc5, b = 0x01000193;
    const eat = (n: number) => { a = Math.imul(a ^ (n & 0xffff), 0x01000193); a = Math.imul(a ^ (n >>> 16), 0x01000193); b = (Math.imul(b, 31) + n + (a >>> 7)) | 0; };
    const e = this.eye;
    for (const n of [this.step, this.layout, this.soil, this.nextId, this.living, this.catches, this.misses, this.touches, this.births, this.stillborn, this.crowded, e.groundCount, e.groundAt, e.preyCount, e.preyAt]) eat(n);
    this.slots.forEach((s, i) => {
      if (!s) { eat(0xffff0000 + i); return; }
      for (const n of [i, s.id, s.x, s.y, s.area, s.flesh, s.born, s.depth, s.painted ? 1 : 0]) eat(n);
      for (const v of s.rule) eat(v);
      for (const v of s.skin) eat(v);
    });
    for (const list of [e.ground, e.groundCoarse, e.prey, e.preyCoarse, this.pic]) for (const v of list) eat(v);
    for (const v of this.owner) eat(v + 1);
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
}
