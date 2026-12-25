/**
 * Longshot (first look, 2026-12-24): a camera, not a world. No rule is added or changed.
 *
 * The host is the Parts world (`../parts/kernel.ts`), started the way its split test starts by default: sixty five-cell
 * walls and nothing else, the same settings, the founders on the same tiles. (The split test turns copy errors off at
 * step 30,000; nothing is switched here, so a run longer than that is the same world left alone.) This file only watches.
 *
 *  - Pass one runs the host and writes down every birth (the host gives each body its mother's id) and every death.
 *  - The line to follow is chosen backwards: the largest body alive at the end (lowest id on a tie), then its mother,
 *    her mother, and so on to a founder.
 *  - Pass two runs the same seed again from step 0 and keeps only a small window around the followed body. Each body on
 *    the line gets the same number of frames, from the state it first exists in to the state its followed daughter is
 *    budded from. Bodies here bud: the mother lives on, and the shot passes from her to the daughter.
 *
 * Three things are checked while this happens and each throws when it fails: the host's matter total is exact at every
 * step of both passes; the followed body is alive at every frame and each link's mother is the link before it; and the
 * second pass has the first pass's fingerprint at every checkpoint.
 *
 * The control is the host's own no-inheritance arm (`scramble`: a daughter's program is shuffled). It keeps the letters
 * a program is made of and loses their order, so what a body is made of is still inherited there and its build is not.
 */
import { KIND_PLAIN, PartsWorld, defaultPartsConfig, hash4, programFrom, programText, type Body, type PartsCensus, type PartsConfig } from '../parts/kernel.ts';

/** The film: frames a second, its longest length, and the frames that follow the shot (hold, fade, the closing pair). */
export const FILM_FPS = 30;
export const FILM_SECONDS = 60;
export const FILM_HOLD = 20;
export const FILM_FADE = 15;
export const FILM_PAIR = 85;
export const FILM_TAIL = FILM_HOLD + FILM_FADE + FILM_PAIR;

export interface LongshotConfig {
  seed: number;
  /** Length of the run in steps. */
  steps: number;
  /** Control: the host's `scramble` arm. Nothing else changes. */
  control: boolean;
  /** The host's split-test setup: founder program, how many, share of food that drifts, and its two follow-up rules. */
  founder: string;
  founders: number;
  driftShare: number;
  noSweep: boolean;
  /** Steps a body must sit still before it sips drift; -1 leaves the host's rule off. */
  still: number;
  /** Most frames the shot may take (the film's limit less its closing frames), and most frames one body on the line may take. */
  frameBudget: number;
  framesPerLink: number;
}

export function defaultLongshotConfig(seed = 1): LongshotConfig {
  return { seed, steps: 30000, control: false, founder: '<PPPP', founders: 60, driftShare: 240, noSweep: true, still: 12, frameBudget: FILM_FPS * FILM_SECONDS - FILM_TAIL, framesPerLink: 30 };
}

/** The host's settings for a run. The control adds the host's `scramble` key and nothing else. */
export function hostConfig(c: LongshotConfig): PartsConfig {
  const cfg: PartsConfig = { ...defaultPartsConfig(c.seed), driftShare: c.driftShare };
  if (c.noSweep) cfg.noSweep = true;
  if (c.still >= 0) cfg.still = c.still;
  if (c.control) cfg.scramble = true;
  return cfg;
}

/** A host world with its founders placed the way the host's own split test places them. */
export function makeHost(c: LongshotConfig): PartsWorld {
  const cfg = hostConfig(c);
  const w = new PartsWorld(cfg);
  const kinds = c.founder.split(',');
  for (let i = 0; i < c.founders; i++) w.found(hash4(c.seed, i, 1, 90) % cfg.size, hash4(c.seed, i, 2, 90) % cfg.size, programFrom(kinds[i % kinds.length]!));
  return w;
}

/** Throws unless the host's books balance. Returns the host's totals. */
export function assertExact(w: PartsWorld): PartsCensus {
  const c = w.census();
  if (c.residual !== 0) throw new Error(`longshot: the host's matter is off by ${c.residual} at step ${w.step}`);
  return c;
}

/** Two things the host keeps to itself and a fingerprint has to see: the next id it will hand out, and its id index. */
interface Hidden { nextId: number; byId: Map<number, Body> }

/**
 * A fingerprint of everything in the host that can change: its settings, every tile array, the reservoir, the
 * counters, the next id, and every field of every living body (the host's own `digest()` leaves out programs, scent and
 * what bodies have eaten). It throws if the host's id index does not hold exactly the living bodies. The three scratch
 * arrays the host overwrites before it reads them are left out.
 */
export function fingerprint(w: PartsWorld): string {
  const hidden = w as unknown as Hidden;
  if (typeof hidden.nextId !== 'number' || !(hidden.byId instanceof Map)) throw new Error('longshot: the host no longer keeps nextId and byId; the fingerprint must be brought up to date');
  if (hidden.byId.size !== w.bodies.length || w.bodies.some((q) => hidden.byId.get(q.id) !== q)) throw new Error(`longshot: the host's id index does not match its living bodies at step ${w.step}`);
  let a = 0x811c9dc5 | 0, b = 0x1b873593 | 0;
  const mix = (v: number) => {
    a = Math.imul(a ^ (v | 0), 0x01000193); a ^= a >>> 15;
    b = Math.imul(((b << 5) | (b >>> 27)) ^ (v | 0), 0x9e3779b1);
  };
  const text = (s: string | null) => { if (s === null) { mix(-1); return; } mix(s.length); for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i)); };
  const list = (v: ArrayLike<number>) => { mix(v.length); for (let i = 0; i < v.length; i++) mix(v[i]!); };
  const cfg = w.cfg as unknown as Record<string, number | boolean | undefined>;
  for (const key of Object.keys(cfg).sort()) { text(key); const v = cfg[key]; mix(v === undefined ? -2 : typeof v === 'boolean' ? (v ? 1 : 0) : v); }
  mix(w.step); mix(w.reservoir); mix(w.births); mix(w.deaths); mix(w.bodies.length); mix(hidden.nextId);
  list(w.ground); list(w.drift); list(w.slowed); list(w.scent); list(w.owner); list(w.kind);
  for (const q of w.bodies) {
    mix(q.id); mix(q.parent); mix(q.line); mix(q.born);
    list(q.cells); list(q.kinds); list(q.program);
    mix(q.undo.length);
    for (const u of q.undo) { mix(u.pc); mix(u.at); mix(u.dir); list(u.stack); }
    mix(q.pc); mix(q.at); mix(q.dir); list(q.stack); mix(q.wait); mix(q.store); list(q.intake);
    text(q.adultShape); text(q.motherShape);
    mix(q.exact ? 1 : 0); mix(q.buds); mix(q.moved);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/** Every body there has ever been, by id (index 0 is unused). `died` is the step a body died in, -1 while it lives. */
export interface Ledger {
  parent: number[];
  born: number[];
  died: number[];
  program: string[];
}

/** Pass one: the host, run plainly, with every birth and death written down and a fingerprint left every so often. */
export class FirstPass {
  readonly world: PartsWorld;
  readonly ledger: Ledger = { parent: [0], born: [0], died: [0], program: [''] };
  /** Fingerprints by step. */
  readonly prints = new Map<number, string>();
  readonly founders: number;
  /** The host's totals after the latest step. */
  census: PartsCensus;
  private lastId = 0;

  constructor(readonly cfg: LongshotConfig, readonly checkEvery = 500) {
    this.world = makeHost(cfg);
    this.world.onDeath = (b, step) => { this.ledger.died[b.id] = step; };
    this.founders = this.world.bodies.length;
    this.scan();
    this.census = assertExact(this.world);
    this.prints.set(0, fingerprint(this.world));
  }

  /** New bodies are at the end of the host's list, in id order, and a newborn cannot die in the step it is born in. */
  private scan(): void {
    const bs = this.world.bodies, L = this.ledger;
    let top = this.lastId;
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i]!;
      if (b.id <= this.lastId) break;
      L.parent[b.id] = b.parent; L.born[b.id] = b.born; L.died[b.id] = -1; L.program[b.id] = programText(b.program);
      if (b.id > top) top = b.id;
    }
    this.lastId = top;
  }

  stepOnce(): void {
    this.world.stepOnce();
    this.scan();
    this.census = assertExact(this.world);
    if (this.world.step % this.checkEvery === 0) this.prints.set(this.world.step, fingerprint(this.world));
  }

  /** Runs to `to` steps (the configured length by default) and leaves a last fingerprint. */
  run(to = this.cfg.steps): void {
    while (this.world.step < to) this.stepOnce();
    this.close();
  }

  /** Leaves the last fingerprint and checks that no birth was missed. */
  close(): void {
    this.prints.set(this.world.step, fingerprint(this.world));
    const seen = this.ledger.parent.length - 1;
    if (seen !== this.founders + this.world.births) throw new Error(`longshot: ${seen} bodies written down, the host made ${this.founders + this.world.births}`);
    for (let id = 1; id <= seen; id++) if (this.ledger.parent[id] === undefined) throw new Error(`longshot: body ${id} was never seen`);
  }
}

/** The largest living body, the lowest id on a tie. Null in an empty world. */
export function pickSurvivor(w: PartsWorld): Body | null {
  let best: Body | null = null;
  for (const b of w.bodies) if (best === null || b.cells.length > best.cells.length || (b.cells.length === best.cells.length && b.id < best.id)) best = b;
  return best;
}

/** One body on the followed line. It exists in states `from` to `to` of its turn: its turn ends as its followed daughter is budded. */
export interface Link {
  id: number;
  parent: number;
  born: number;
  program: string;
  /** The first state (steps completed) this body exists in, and the last state of its turn in front of the camera. */
  from: number;
  to: number;
}

/** Walks mother by mother from `id` back to a founder. The result runs founder first. */
export function walkBack(ledger: Ledger, id: number, endStep: number): Link[] {
  const ids: number[] = [];
  for (let at = id; at !== 0; at = ledger.parent[at]!) {
    if (ledger.parent[at] === undefined || ids.length > ledger.parent.length) throw new Error(`longshot: body ${at} is not in the ledger`);
    ids.push(at);
  }
  ids.reverse();
  return ids.map((at, k) => {
    const next = ids[k + 1];
    return {
      id: at, parent: ledger.parent[at]!, born: ledger.born[at]!, program: ledger.program[at]!,
      from: k === 0 ? 0 : ledger.born[at]! + 1,
      to: next === undefined ? endStep : ledger.born[next]!,
    };
  });
}

/**
 * Everything wrong with a chain, as sentences; an empty list means one unbroken line from a founder to a body alive
 * at the end. Checked against the ledger, which pass two then checks against the living bodies.
 */
export function chainFaults(chain: Link[], ledger: Ledger, endStep: number): string[] {
  const out: string[] = [];
  if (chain.length === 0) return ['the chain is empty'];
  const first = chain[0]!, last = chain[chain.length - 1]!;
  if (first.parent !== 0 || first.born !== 0 || first.from !== 0) out.push(`the first link (${first.id}) is not a founder`);
  if (ledger.died[last.id] !== -1) out.push(`the last link (${last.id}) is not alive at the end`);
  if (last.to !== endStep) out.push('the last turn does not run to the end');
  for (let k = 0; k < chain.length; k++) {
    const l = chain[k]!, died = ledger.died[l.id]!;
    if (ledger.parent[l.id] !== l.parent || ledger.born[l.id] !== l.born) out.push(`link ${k} (${l.id}) does not match the ledger`);
    if (l.from !== (k === 0 ? 0 : l.born + 1)) out.push(`link ${k} (${l.id}) does not start in the first state it exists in`);
    if (k + 1 < chain.length && l.to !== chain[k + 1]!.born) out.push(`link ${k} (${l.id}) does not end in the state its daughter is budded from`);
    if (l.to < l.from) out.push(`link ${k} (${l.id}) has no turn`);
    if (died !== -1 && died < l.to) out.push(`link ${k} (${l.id}) died at ${died}, before its turn ended at ${l.to}`);
    if (k === 0) continue;
    const m = chain[k - 1]!;
    if (l.parent !== m.id) out.push(`link ${k} (${l.id}) is not a daughter of link ${k - 1} (${m.id})`);
    if (l.from !== m.to + 1) out.push(`a gap or overlap between link ${k - 1} and link ${k}`);
    if (l.born < m.from) out.push(`link ${k} (${l.id}) was born before its mother existed`);
  }
  return out;
}

/** A fingerprint of the chain itself: who, born when, carrying which program. */
export function chainPrint(chain: { id: number; born: number; program: string }[]): string {
  let h = hash4(chain.length, 7, 7, 7);
  for (const l of chain) {
    h = hash4(h, l.id, l.born, l.program.length);
    for (let i = 0; i < l.program.length; i++) h = hash4(h, l.program.charCodeAt(i), i, 3);
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * Frames one link gets: the same for every link, as many as the budget allows. A turn needs two frames, its first
 * state and its last, so a line with more links than half the budget cannot be filmed and this throws.
 */
export function framesPerLink(links: number, c: LongshotConfig): number {
  const per = Math.min(c.framesPerLink, Math.floor(c.frameBudget / Math.max(1, links)));
  if (per < 2) throw new Error(`longshot: ${links} links do not fit ${c.frameBudget} frames at two frames each`);
  return per;
}

export interface FramePlan { step: number; link: number; /** True on the last frame of a link's turn. */ last: boolean }

/** The states to film, in order: each link's turn from its first state to its last, in the same number of frames. */
export function planFrames(chain: Link[], per: number): FramePlan[] {
  const out: FramePlan[] = [];
  chain.forEach((l, k) => {
    const span = l.to - l.from;
    for (let j = 0; j < per; j++) out.push({ step: l.from + Math.floor((j * span) / (per - 1)), link: k, last: j === per - 1 });
  });
  return out;
}

/**
 * The window kept around the followed body, in tiles. The host lets a body have 32 cells, so the window is tall enough
 * for 32 in a line with room to spare, and one tile wider than the world (the world is a torus 64 across).
 */
export const CROP_W = 65;
export const CROP_H = 39;
/** Two bytes a tile. The first is ground food. The second holds the part kind, "this cell is the followed body's", and drift food. */
export const TILE_BYTES = 2;
export const TILE_KIND = 3;
export const TILE_OURS = 4;
export const TILE_DRIFT_SHIFT = 3;

/** One frame: a window of the host around the followed body. */
export interface Frame {
  step: number;
  link: number;
  /** Where the camera sits inside the middle tile, -0.5 to 0.5 each way. */
  fx: number;
  fy: number;
  /** Cells the followed body has, and how many tiles it spans across and down. */
  cells: number;
  wide: number;
  tall: number;
  tiles: Uint8Array;
}

/** What is known about a link once its turn has been filmed. */
export interface LinkLook {
  id: number;
  born: number;
  from: number;
  to: number;
  program: string;
  /** Its outline when its program first ran out (the host's own record), null if it never did. As it looks: see `seenOutline`. */
  adult: string | null;
  /** Its outline in the last state of its turn: what the last frame of the turn shows. As it looks. */
  last: string;
  cells: number;
  motors: number;
}

/**
 * Pass two: the same seed again from step 0. Checks matter at every step, the fingerprint wherever pass one left one,
 * and each link against the living body, and keeps a window around the followed body.
 */
export class Replay {
  readonly world: PartsWorld;
  readonly looks: LinkLook[] = [];
  /** Fingerprints compared and found equal. */
  matched = 0;
  private camX = 0;
  private camY = 0;
  private offX = 0;
  private offY = 0;
  private lastLink = -1;
  /** The most tiles the followed body ever spanned in a frame, across and down: what sets a film's one scale. */
  wide = 1;
  tall = 1;

  constructor(readonly cfg: LongshotConfig, readonly chain: Link[], readonly prints: Map<number, string>) {
    this.world = makeHost(cfg);
    assertExact(this.world);
    this.compare();
  }

  private compare(): void {
    const want = this.prints.get(this.world.step);
    if (want === undefined) return;
    const got = fingerprint(this.world);
    if (got !== want) throw new Error(`longshot: the replay differs from the first pass at step ${this.world.step} (${got} against ${want})`);
    this.matched++;
  }

  advance(step: number): void {
    while (this.world.step < step) {
      this.world.stepOnce();
      assertExact(this.world);
      this.compare();
    }
  }

  private body(k: number): Body {
    const l = this.chain[k]!;
    const b = this.world.bodies.find((q) => q.id === l.id);
    if (!b || b.cells.length === 0) throw new Error(`longshot: link ${k} (body ${l.id}) is not alive at step ${this.world.step}`);
    return b;
  }

  private wrap(d: number): number {
    const s = this.world.cfg.size;
    return d - s * Math.round(d / s);
  }

  /** The middle of the box a body fits in, in tile units on the torus, and the box's size. */
  private box(b: Body): { x: number; y: number; wide: number; tall: number } {
    const s = this.world.cfg.size;
    const x0 = b.cells[0]! % s, y0 = Math.floor(b.cells[0]! / s);
    let ax = 0, bx = 0, ay = 0, by = 0;
    for (const t of b.cells) {
      const dx = this.wrap((t % s) - x0), dy = this.wrap(Math.floor(t / s) - y0);
      if (dx < ax) ax = dx; if (dx > bx) bx = dx;
      if (dy < ay) ay = dy; if (dy > by) by = dy;
    }
    return { x: x0 + (ax + bx) / 2, y: y0 + (ay + by) / 2, wide: bx - ax + 1, tall: by - ay + 1 };
  }

  /** Runs to the planned state and takes its frame. */
  capture(p: FramePlan): Frame {
    this.advance(p.step);
    const w = this.world, l = this.chain[p.link];
    if (!l) throw new Error(`longshot: there is no link ${p.link}`);
    // A frame must be of the state it says, inside its link's turn, and in order: the same link again or the next one.
    if (w.step !== p.step) throw new Error(`longshot: asked for state ${p.step} when the replay is already at ${w.step}`);
    if (p.step < l.from || p.step > l.to) throw new Error(`longshot: state ${p.step} is outside the turn of link ${p.link} (${l.from} to ${l.to})`);
    if (p.last && (p.step !== l.to || this.looks[p.link] !== undefined)) throw new Error(`longshot: the last frame of link ${p.link} must be state ${l.to}, once`);
    if (p.link !== this.lastLink && p.link !== this.lastLink + 1) throw new Error(`longshot: link ${p.link} filmed after link ${this.lastLink}`);
    if (p.link !== this.lastLink && p.link > 0 && this.looks[p.link - 1] === undefined) throw new Error(`longshot: link ${p.link - 1} was left before its last frame`);
    const b = this.body(p.link);
    if (p.link !== this.lastLink) {
      // The living body must be the one the ledger named: same mother, same birth step, same program.
      if (b.parent !== l.parent || b.born !== l.born || programText(b.program) !== l.program) throw new Error(`longshot: link ${p.link} (body ${l.id}) is not the body the first pass wrote down`);
      if (p.link > 0) {
        if (b.parent !== this.chain[p.link - 1]!.id) throw new Error(`longshot: link ${p.link} is not a daughter of link ${p.link - 1}`);
        // A daughter is handed her mother's grown outline at birth; that is the mother's adult outline.
        this.looks[p.link - 1]!.adult = b.motherShape === null ? null : seenOutline(b.motherShape);
      }
    }
    // The camera is locked on the body. When the shot passes to a daughter it glides from where it was.
    const box = this.box(b), mx = box.x, my = box.y;
    if (this.lastLink === -1) { this.offX = 0; this.offY = 0; }
    else if (p.link !== this.lastLink) { this.offX = this.wrap(this.camX - mx); this.offY = this.wrap(this.camY - my); }
    this.offX *= 0.6; this.offY *= 0.6;
    if (Math.abs(this.offX) < 0.02) this.offX = 0;
    if (Math.abs(this.offY) < 0.02) this.offY = 0;
    this.camX = mx + this.offX; this.camY = my + this.offY;
    this.lastLink = p.link;

    const ix = Math.round(this.camX), iy = Math.round(this.camY);
    const tiles = new Uint8Array(CROP_W * CROP_H * TILE_BYTES);
    const hw = (CROP_W - 1) / 2, hh = (CROP_H - 1) / 2;
    let ours = 0;
    for (let j = 0; j < CROP_H; j++) for (let i = 0; i < CROP_W; i++) {
      // The window is one tile wider than the world, so its last column repeats its first; the body is counted once.
      const t = w.tile(ix - hw + i, iy - hh + j), o = (j * CROP_W + i) * TILE_BYTES;
      const mine = w.owner[t] === b.id;
      if (mine && i < w.cfg.size) ours++;
      tiles[o] = Math.min(255, w.ground[t]!);
      tiles[o + 1] = (w.kind[t]! & TILE_KIND) | (mine ? TILE_OURS : 0) | (Math.min(31, w.drift[t]!) << TILE_DRIFT_SHIFT);
    }
    if (ours !== b.cells.length) throw new Error(`longshot: body ${b.id} does not fit the window at step ${w.step} (${ours} of ${b.cells.length} cells in it)`);
    if (box.wide > this.wide) this.wide = box.wide;
    if (box.tall > this.tall) this.tall = box.tall;
    if (p.last) {
      this.looks[p.link] = {
        id: l.id, born: l.born, from: l.from, to: l.to, program: l.program, adult: b.adultShape === null ? null : seenOutline(b.adultShape), last: seenOutline(w.shapeOf(b)),
        cells: b.cells.length, motors: b.kinds.filter((k) => k !== KIND_PLAIN).length,
      };
    }
    return { step: p.step, link: p.link, fx: this.camX - ix, fy: this.camY - iy, cells: b.cells.length, wide: box.wide, tall: box.tall, tiles };
  }

  /** Call after the last frame: runs to the end and checks the last fingerprint was reached and compared. */
  close(endStep: number): void {
    this.advance(endStep);
    if (!this.prints.has(0) || !this.prints.has(endStep)) throw new Error('longshot: the first pass left no fingerprint at the start or at the end');
    if (this.matched !== this.prints.size) throw new Error(`longshot: ${this.matched} of ${this.prints.size} fingerprints were compared`);
    if (this.looks.length !== this.chain.length || this.looks.some((q) => !q)) throw new Error('longshot: a link was never filmed');
    const live = this.looks.map((q) => ({ id: q.id, born: q.born, program: q.program }));
    if (chainPrint(live) !== chainPrint(this.chain)) throw new Error('longshot: the filmed chain is not the chain that was walked back');
  }
}

/** A frame as plain JSON (the tiles as base64), and back. */
export interface PackedFrame { s: number; l: number; x: number; y: number; n: number; w: number; h: number; d: string }
export function packFrame(f: Frame): PackedFrame {
  let bin = '';
  for (let i = 0; i < f.tiles.length; i += 4096) bin += String.fromCharCode(...f.tiles.subarray(i, i + 4096));
  return { s: f.step, l: f.link, x: Math.round(f.fx * 1000) / 1000, y: Math.round(f.fy * 1000) / 1000, n: f.cells, w: f.wide, h: f.tall, d: btoa(bin) };
}
export function unpackFrame(p: PackedFrame): Frame {
  const bin = atob(p.d);
  const tiles = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) tiles[i] = bin.charCodeAt(i);
  return { step: p.s, link: p.l, fx: p.x, fy: p.y, cells: p.n, wide: p.w, tall: p.h, tiles };
}

/** A daughter of the followed line who was not followed: when she was born, and how long anything of hers lasted. */
export interface SideLine { link: number; born: number; lastAlive: number; aliveAtEnd: boolean }

/** The lines that branch off the followed one. Most of them end. */
export function sideLines(ledger: Ledger, chain: Link[], endStep: number): SideLine[] {
  const n = ledger.parent.length;
  const last = new Int32Array(n);
  for (let id = 1; id < n; id++) last[id] = ledger.died[id] === -1 ? endStep : ledger.died[id]!;
  // A daughter's id is always larger than her mother's, so one pass from the youngest gathers every subtree.
  for (let id = n - 1; id >= 1; id--) { const p = ledger.parent[id]!; if (p > 0 && last[id]! > last[p]!) last[p] = last[id]!; }
  const on = new Map(chain.map((l, k) => [l.id, k]));
  const out: SideLine[] = [];
  // A sister is not on the line, so her subtree holds nobody on it: `last` of a sister is her own side line and no more.
  for (let id = 1; id < n; id++) {
    const k = on.get(ledger.parent[id]!);
    if (k === undefined || on.has(id)) continue;
    out.push({ link: k, born: ledger.born[id]!, lastAlive: last[id]!, aliveAtEnd: last[id]! >= endStep });
  }
  return out;
}

/** Cells of an outline string from the host's `shapeOf`: "x,y" then one letter for the part. */
export function shapeCells(shape: string): { x: number; y: number; k: string }[] {
  return shape.split(' ').filter((s) => s.length > 0).map((s) => {
    const m = /^(-?\d+),(-?\d+)(.)$/.exec(s);
    if (!m) throw new Error(`longshot: not an outline: "${s}"`);
    return { x: Number(m[1]), y: Number(m[2]), k: m[3]! };
  });
}

/**
 * An outline as it looks: moved so that its left-most column and its top row are 0. The host writes an outline from
 * the body's first cell, so two bodies that look the same on screen can have different strings there. These do not.
 * Which way a body faces is kept, because the current has a direction.
 */
export function seenOutline(shape: string): string {
  const cells = shapeCells(shape);
  const x0 = Math.min(...cells.map((c) => c.x)), y0 = Math.min(...cells.map((c) => c.y));
  return cells.map((c) => `${c.x - x0},${c.y - y0}${c.k}`).sort().join(' ');
}

/** How unlike two outlines look: cells in one and not the other, with their top-left corners together. */
export function shapeDistance(a: string, b: string): number {
  const A = new Set(seenOutline(a).split(' ')), B = new Set(seenOutline(b).split(' '));
  let d = 0;
  for (const t of A) if (!B.has(t)) d++;
  for (const t of B) if (!A.has(t)) d++;
  return d;
}

/**
 * The links whose last frames are the ordering stills: up to eight, evenly spaced from the founder to the last body,
 * and no link twice (a line shorter than eight gives fewer stills).
 */
export function stillLinks(links: number, n = 8): number[] {
  return [...new Set(Array.from({ length: n }, (_, j) => Math.round((j * (links - 1)) / (n - 1))))];
}

/**
 * A machine's stand-in for "can the stills be put in order". It lays the outlines out so that neighbours are as alike
 * as possible (trying every order), and asks how close each best layout is to the true order, forwards or backwards
 * (1 is exactly right, 0 is no relation). `score` is the mean over all best layouts; `chance` is the same number for a
 * layout picked blindly. Stills that are all alike score chance. This is not a person looking.
 */
export function orderScore(shapes: string[]): { score: number; chance: number; distinct: number } {
  const n = shapes.length;
  const distinct = new Set(shapes.map(seenOutline)).size;
  if (n < 2) return { score: 0, chance: 0, distinct };
  const d = shapes.map((a) => shapes.map((b) => shapeDistance(a, b)));
  const pairs = (n * (n - 1)) / 2;
  const perm = Array.from({ length: n }, (_, i) => i);
  let best = Infinity, sum = 0, count = 0, all = 0, total = 0;
  const visit = (k: number) => {
    if (k === n) {
      let cost = 0, agree = 0;
      for (let i = 0; i + 1 < n; i++) cost += d[perm[i]!]![perm[i + 1]!]!;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (perm[i]! < perm[j]!) agree++;
      const tau = Math.abs((2 * agree - pairs) / pairs);
      all += tau; total++;
      if (cost < best) { best = cost; sum = tau; count = 1; } else if (cost === best) { sum += tau; count++; }
      return;
    }
    for (let i = k; i < n; i++) {
      [perm[k], perm[i]] = [perm[i]!, perm[k]!];
      visit(k + 1);
      [perm[k], perm[i]] = [perm[i]!, perm[k]!];
    }
  };
  visit(0);
  return { score: sum / count, chance: all / total, distinct };
}

/** One end of the line as the film shows it: program, outline, cells and motors, all read in the same state. */
export interface EndLook { program: string; outline: string; cells: number; motors: number }

/**
 * The numbers that carry the claim for one filmed line. They describe the one line that was chosen, by working back
 * from the largest body alive at the end. They do not describe a typical line of that world.
 */
export interface LineReadout {
  links: number;
  /**
   * Links whose program is not their mother's. On the main arm these are copy errors. On the control arm every
   * shuffle that moves a letter counts too.
   */
  programChanges: number;
  /** Of the links after the founder: how many look the same at the end of their turn as their mother did at the end of hers. */
  sameAsMother: number;
  compared: number;
  /** Different outlines among the turn-end looks of the whole line. */
  distinct: number;
  /** The same three numbers from the host's own record of a grown body (kept when a program first runs out), where both are known. */
  grown: { same: number; compared: number; distinct: number; known: number };
  /** The founder at the end of its turn, and the last body at the end of the run. */
  founder: EndLook;
  descendant: EndLook;
  /** Cells that differ between the two, as they look. */
  founderToDescendant: number;
  /** Which links the ordering stills are, their outlines, and the machine ordering score for them. */
  stillLinks: number[];
  stills: string[];
  order: { score: number; chance: number; distinct: number };
  sideLines: number;
  sideLinesEnded: number;
}

export function lineReadout(looks: LinkLook[], sides: SideLine[]): LineReadout {
  const first = looks[0]!, last = looks[looks.length - 1]!;
  let programChanges = 0, same = 0, grownSame = 0, grownCompared = 0;
  for (let k = 1; k < looks.length; k++) {
    const a = looks[k - 1]!, b = looks[k]!;
    if (a.program !== b.program) programChanges++;
    if (a.last === b.last) same++;
    if (a.adult !== null && b.adult !== null) { grownCompared++; if (a.adult === b.adult) grownSame++; }
  }
  const known = looks.filter((q) => q.adult !== null);
  const picks = stillLinks(looks.length);
  const stills = picks.map((k) => looks[k]!.last);
  const end = (q: LinkLook): EndLook => ({ program: q.program, outline: q.last, cells: q.cells, motors: q.motors });
  return {
    links: looks.length, programChanges, sameAsMother: same, compared: looks.length - 1,
    distinct: new Set(looks.map((q) => q.last)).size,
    grown: { same: grownSame, compared: grownCompared, distinct: new Set(known.map((q) => q.adult)).size, known: known.length },
    founder: end(first), descendant: end(last),
    founderToDescendant: shapeDistance(first.last, last.last),
    stillLinks: picks, stills, order: orderScore(stills),
    sideLines: sides.length, sideLinesEnded: sides.filter((s) => !s.aliveAtEnd).length,
  };
}

export interface Shot {
  cfg: LongshotConfig;
  chain: Link[];
  per: number;
  frames: Frame[];
  /** The most tiles the followed body spanned in any frame, across and down. */
  extent: [number, number];
  looks: LinkLook[];
  sides: SideLine[];
  readout: LineReadout;
  /** The first pass's last fingerprint, which the replay matched, and how many fingerprints were compared. */
  finalPrint: string;
  hostDigest: number;
  compared: number;
  /** Every fingerprint the first pass left, by step. */
  prints: Map<number, string>;
  chainPrint: string;
  census: { bodies: number; births: number; deaths: number };
}

/**
 * Both passes in one call. Returns null when the world is empty at the end, so there is no line to follow. `watch` is
 * handed the host's own totals after every step of the first pass, as a copy: it is never handed the world.
 */
export function takeShot(cfg: LongshotConfig, opts: { keepFrames?: boolean; watch?: (c: PartsCensus) => void } = {}): Shot | null {
  const keepFrames = opts.keepFrames ?? true;
  const one = new FirstPass(cfg);
  opts.watch?.({ ...one.census });
  while (one.world.step < cfg.steps) { one.stepOnce(); opts.watch?.({ ...one.census }); }
  one.close();
  const end = one.world.step;
  const survivor = pickSurvivor(one.world);
  if (!survivor) return null;
  const chain = walkBack(one.ledger, survivor.id, end);
  const faults = chainFaults(chain, one.ledger, end);
  if (faults.length) throw new Error(`longshot: the chain is broken: ${faults.join('; ')}`);
  const per = framesPerLink(chain.length, cfg);
  const two = new Replay(cfg, chain, one.prints);
  const frames: Frame[] = [];
  for (const p of planFrames(chain, per)) { const f = two.capture(p); if (keepFrames) frames.push(f); }
  two.close(end);
  const sides = sideLines(one.ledger, chain, end);
  const c = one.world.census();
  return {
    cfg, chain, per, frames, extent: [two.wide, two.tall], looks: two.looks, sides, readout: lineReadout(two.looks, sides),
    finalPrint: one.prints.get(end)!, hostDigest: one.world.digest(), compared: two.matched, prints: one.prints, chainPrint: chainPrint(chain),
    census: { bodies: c.bodies, births: c.births, deaths: c.deaths },
  };
}
