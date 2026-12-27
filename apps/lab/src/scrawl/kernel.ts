/**
 * Scrawl: pens that inherit their accidents.
 *
 * A sheet of paper `width` squares across. Only `rows` rows are kept: every `scrollEvery` steps the oldest row (the
 * lowest) leaves and a fresh blank row arrives at the top. Rows are numbered from 0 upwards for ever, so a square keeps
 * its (x, y) for as long as it is on the sheet. The sheet wraps sideways.
 *
 * A pen has a place, one of eight headings and a stretch: its own last `stretch` turns (each -1, 0 or +1 eighths of a
 * circle), replayed for ever. Each step it makes the turn it made one stretch ago and inks the square in front of it.
 * If it may not go there it takes the nearest turn it may take and stores that turn in place of the old one. If it may
 * take none of the three, it stops for good. Nothing else ever changes a stretch: there is no copying error.
 *
 * A pen may not go onto ink, and may not slip diagonally between two inked squares (that would cross a line).
 * Paper that has not arrived yet is not ink: a pen that would go above the top row waits for the paper (setting
 * `edge: 'wait'`). A pen that goes below the bottom row has left the sheet. A pen whose row leaves goes with it.
 *
 * A pen that finishes a stretch without one swerve forks: a second pen starts on the same square, heading off at a
 * right angle, with the same stretch. The grain of the paper names the side. If the square straight ahead of the branch
 * on that side is shut it leaves on the other side, and if both are shut there is no fork. It forks only while the
 * bottle holds at least `forkAbove` ink.
 *
 * Conserved exactly: ink in the bottle plus ink on the sheet. A square costs one ink; a row gives its ink back when it
 * leaves. With the bottle empty every pen waits: it does not move, turn, stop or leave until there is ink.
 *
 * Where two turns are equally near, and for the side a branch leaves on, the choice is read off the square the pen
 * stands on (a fixed hash of seed and place, the paper's "grain"). There is no random draw after the start.
 *
 * The control is `remember: false`: a pen still swerves, but the swerve is not stored. Nothing else differs.
 *
 * Whole numbers only. No imports.
 */

export interface ScrawlConfig {
  seed: number;
  /** Squares across. The sheet wraps sideways. */
  width: number;
  /** Rows kept. */
  rows: number;
  /** A row leaves, and a fresh one arrives, every this many steps. */
  scrollEvery: number;
  /** How many turns a pen replays. */
  stretch: number;
  /** Pens at the start, at places and headings set by the seed. */
  pens: number;
  /** How many turns of each founder's stretch are bends at the start, at that many different seed-set places and to
   *  seed-set sides. 0 gives every founder the same straight stretch. */
  founderTurns: number;
  /** All the ink there is: bottle plus sheet. */
  ink: number;
  /** A pen forks only while the bottle holds at least this much. */
  forkAbove: number;
  /** Store a swerve in the stretch. `false` is the control. */
  remember: boolean;
  /** What paper that has not arrived yet is to a pen: something to wait for, or a wall like ink. */
  edge: 'wait' | 'wall';
}

export function defaultScrawlConfig(): ScrawlConfig {
  return { seed: 1, width: 384, rows: 512, scrollEvery: 4, stretch: 96, pens: 60, founderTurns: 0, ink: 60_000, forkAbove: 20_000, remember: true, edge: 'wait' };
}

export interface Pen {
  /** Order of making. Pens act in this order. */
  id: number;
  x: number;
  /** Row, counted from the first row for ever. */
  y: number;
  /** 0 is up the sheet (towards fresh paper), then clockwise in eighths. */
  h: number;
  /** Which turn of the stretch comes next. */
  phase: number;
  /** No swerve since the stretch last began. */
  clean: boolean;
  tape: Int8Array;
  /** A label for measuring, copied to branches. No rule reads it. */
  mark: number;
  /** Forks between this pen and a founder. No rule reads it. */
  gen: number;
  gone: boolean;
}

export interface ScrawlSnapshot {
  cfg: ScrawlConfig;
  step: number;
  base: number;
  bottle: number;
  nextId: number;
  tally: Record<string, number>;
  /** The kept rows as they lie in memory, one hex digit for four squares. */
  sheet: string;
  pens: { id: number; x: number; y: number; h: number; phase: number; clean: boolean; mark: number; gen: number; tape: string }[];
}

export const DX: readonly number[] = Object.freeze([0, 1, 1, 1, 0, -1, -1, -1]);
export const DY: readonly number[] = Object.freeze([1, 1, 0, -1, -1, -1, 0, 1]);
const MAX = 0x7fffffff;

/** A stretch as text: one of - 0 + for each turn. */
export function tapeText(tape: Int8Array): string {
  let s = '';
  for (let i = 0; i < tape.length; i++) s += tape[i] < 0 ? '-' : tape[i] > 0 ? '+' : '0';
  return s;
}

export function tapeFrom(text: string): Int8Array {
  const t = new Int8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c !== '-' && c !== '0' && c !== '+') throw new Error(`not a turn: ${c}`);
    t[i] = c === '-' ? -1 : c === '+' ? 1 : 0;
  }
  return t;
}

function mix(a: number, b: number, c: number, d: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15) ^ b, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13) ^ c, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 16) ^ d, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 12)) >>> 0;
}

function tallyZero() {
  return { moves: 0, bends: 0, swerves: 0, stops: 0, carried: 0, left: 0, forks: 0, waits: 0, dry: 0 };
}

export class ScrawlWorld {
  readonly cfg: ScrawlConfig;
  step = 0;
  /** The lowest row still on the sheet. */
  base = 0;
  bottle: number;
  nextId = 0;
  private sheet: Uint8Array;
  private live: Pen[] = [];
  /** Running counts since the start: squares inked, of those made with a turn, swerves, pens stopped, pens carried off
   *  with their row, pens that ran off the bottom, forks, steps spent waiting for paper, steps spent waiting for ink. */
  tally = tallyZero();
  /** Called with a copy of each row after it has left. For stitching the carpet. Not part of the state. */
  onRow: ((y: number, row: Uint8Array) => void) | null = null;
  /** Called when a pen stores a swerve (with the place in its stretch) and when a branch is made (with the branch's
   *  id; `at` is then -1), each time with the stretch as text. For counting. Not part of the state. */
  watch: ((what: 'store' | 'fork', id: number, at: number, tape: string) => void) | null = null;

  constructor(over: Partial<ScrawlConfig> = {}, place = true) {
    const cfg = (this.cfg = { ...defaultScrawlConfig(), ...over });
    for (const k of ['seed', 'width', 'rows', 'scrollEvery', 'stretch', 'pens', 'founderTurns', 'ink', 'forkAbove'] as const) {
      if (!Number.isInteger(cfg[k]) || cfg[k] < 0 || cfg[k] > MAX) throw new Error(`${k} must be a whole number, not ${cfg[k]}`);
    }
    if (cfg.width < 3 || cfg.rows < 3 || cfg.scrollEvery < 1 || cfg.stretch < 1) throw new Error('sheet too small');
    if (cfg.width * cfg.rows > MAX || cfg.pens > cfg.ink || cfg.pens * 2 > cfg.width * cfg.rows) throw new Error('too many pens, or too big a sheet');
    if (cfg.founderTurns > cfg.stretch) throw new Error('more bends than turns in a stretch');
    if (typeof cfg.remember !== 'boolean') throw new Error('remember is true or false');
    if (cfg.edge !== 'wait' && cfg.edge !== 'wall') throw new Error('edge is wait or wall');
    this.sheet = new Uint8Array(cfg.width * cfg.rows);
    this.bottle = cfg.ink;
    if (!place) return;
    // A seeded generator used in a fixed order, at the start only.
    let s = cfg.seed >>> 0;
    const next = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
    for (let i = 0; i < cfg.pens; i++) {
      let x: number, y: number;
      do { x = next() % cfg.width; y = next() % cfg.rows; } while (this.inked(x, y));
      const h = next() & 7, tape = new Int8Array(cfg.stretch);
      for (let k = 0; k < cfg.founderTurns; k++) {
        let at: number;
        do at = next() % cfg.stretch; while (tape[at] !== 0);
        tape[at] = next() & 1 ? 1 : -1;
      }
      this.addPen(x, y, h, tape);
    }
  }

  /** The paper's grain at a square: a fixed bit. `channel` 1 settles which way to swerve, 2 which side to branch. */
  grain(x: number, y: number, channel: number): boolean {
    return (mix(this.cfg.seed, x, y, channel) & 1) === 1;
  }

  inked(x: number, y: number): boolean {
    const { width, rows } = this.cfg;
    return y >= this.base && y < this.base + rows && this.sheet[(y % rows) * width + x] === 1;
  }

  /** Pens still drawing, in order of making. To read: a tool changes pens only through `addPen`, `replant`, `clearPens`. */
  get pens(): readonly Pen[] {
    return this.live;
  }

  /** A copy of one kept row. */
  rowAt(y: number): Uint8Array {
    const { width, rows } = this.cfg;
    if (y < this.base || y >= this.base + rows) throw new Error(`row ${y} is not on the sheet`);
    return this.sheet.slice((y % rows) * width, (y % rows) * width + width);
  }

  private static checkTape(tape: Int8Array, stretch: number): void {
    if (tape.length !== stretch) throw new Error('wrong stretch length');
    for (let i = 0; i < tape.length; i++) if (tape[i] < -1 || tape[i] > 1) throw new Error(`not a turn: ${tape[i]}`);
  }

  /** Before the first step only: give a pen another stretch and mark. For planting a hand-made habit. */
  replant(id: number, tape: Int8Array, mark: number): void {
    if (this.step !== 0) throw new Error('replant before the first step only');
    if (!Number.isInteger(mark) || mark < 0 || mark > MAX) throw new Error('mark is a whole number');
    ScrawlWorld.checkTape(tape, this.cfg.stretch);
    const p = this.live.find((q) => q.id === id);
    if (!p) throw new Error(`no pen ${id}`);
    p.tape.set(tape);
    p.mark = mark;
  }

  /** Take every pen off the sheet, leaving its ink. For building test scenes. */
  clearPens(): void {
    this.live = [];
  }

  /** Ink one blank square from the bottle. The only place ink goes onto the sheet. */
  private put(x: number, y: number): void {
    const { width, rows } = this.cfg;
    if (x < 0 || x >= width || y < this.base || y >= this.base + rows) throw new Error(`off the sheet: ${x},${y}`);
    const at = (y % rows) * width + x;
    if (this.sheet[at] !== 0) throw new Error(`already inked: ${x},${y}`);
    if (this.bottle < 1) throw new Error('the bottle is empty');
    this.sheet[at] = 1;
    this.bottle--;
  }

  /** Start a pen on a blank square, which it inks. */
  addPen(x: number, y: number, h: number, tape: Int8Array, mark = 0): Pen {
    ScrawlWorld.checkTape(tape, this.cfg.stretch);
    if (!Number.isInteger(h) || h < 0 || h > 7) throw new Error('heading is 0 to 7');
    if (!Number.isInteger(mark) || mark < 0 || mark > MAX) throw new Error('mark is a whole number');
    this.put(x, y);
    const pen: Pen = { id: this.nextId++, x, y, h, phase: 0, clean: true, tape: tape.slice(), mark, gen: 0, gone: false };
    this.live.push(pen);
    return pen;
  }

  /** May a pen on (x, y) not go one square along heading h? */
  private shut(x: number, y: number, h: number): boolean {
    const { width, rows } = this.cfg;
    const nx = (x + DX[h] + width) % width, ny = y + DY[h];
    if (ny >= this.base + rows) return this.cfg.edge === 'wall';
    if (this.inked(nx, ny)) return true;
    return (h & 1) === 1 && this.inked(nx, y) && this.inked(x, ny);
  }

  private act(p: Pen): void {
    const { width, rows, stretch } = this.cfg;
    if (this.bottle < 1) { this.tally.dry++; return; }
    const t = p.tape[p.phase];
    // Nearest first. From straight on, the two sides are equally near and the grain settles it.
    const second = t !== 0 ? 0 : this.grain(p.x, p.y, 1) ? 1 : -1;
    const third = t !== 0 ? -t : -second;
    let c = t;
    if (this.shut(p.x, p.y, (p.h + c) & 7)) {
      c = second;
      if (this.shut(p.x, p.y, (p.h + c) & 7)) {
        c = third;
        if (this.shut(p.x, p.y, (p.h + c) & 7)) { p.gone = true; this.tally.stops++; return; }
      }
    }
    const h = (p.h + c) & 7;
    const nx = (p.x + DX[h] + width) % width, ny = p.y + DY[h];
    if (ny >= this.base + rows) { this.tally.waits++; return; }
    if (ny < this.base) { p.gone = true; this.tally.left++; return; }
    this.put(nx, ny);
    this.tally.moves++;
    if (c !== 0) this.tally.bends++;
    if (c !== t) {
      this.tally.swerves++;
      p.clean = false;
      if (this.cfg.remember) {
        p.tape[p.phase] = c;
        if (this.watch) this.watch('store', p.id, p.phase, tapeText(p.tape));
      }
    }
    p.h = h; p.x = nx; p.y = ny;
    if (++p.phase === stretch) {
      p.phase = 0;
      if (p.clean && this.bottle >= this.cfg.forkAbove) this.fork(p);
      p.clean = true;
    }
  }

  private fork(p: Pen): void {
    const first = this.grain(p.x, p.y, 2) ? 2 : 6;
    for (const turn of [first, 8 - first]) {
      const h = (p.h + turn) & 7;
      if (this.shut(p.x, p.y, h)) continue;
      this.live.push({ id: this.nextId++, x: p.x, y: p.y, h, phase: 0, clean: true, tape: p.tape.slice(), mark: p.mark, gen: p.gen + 1, gone: false });
      this.tally.forks++;
      if (this.watch) this.watch('fork', this.nextId - 1, -1, tapeText(p.tape));
      return;
    }
  }

  private scroll(): void {
    const { width, rows } = this.cfg;
    const at = (this.base % rows) * width;
    const row = this.sheet.subarray(at, at + width);
    const gone = this.onRow ? row.slice() : null;
    let n = 0;
    for (let x = 0; x < width; x++) n += row[x];
    row.fill(0);
    this.bottle += n;
    this.base++;
    let kept = 0;
    for (const p of this.live) {
      if (p.y >= this.base) this.live[kept++] = p;
      else this.tally.carried++;
    }
    this.live.length = kept;
    if (gone && this.onRow) this.onRow(this.base - 1, gone);
  }

  stepOnce(): void {
    const n = this.live.length;
    let lost = false;
    for (let i = 0; i < n; i++) {
      this.act(this.live[i]);
      if (this.live[i].gone) lost = true;
    }
    if (lost) this.live = this.live.filter((p) => !p.gone);
    this.step++;
    if (this.step % this.cfg.scrollEvery === 0) this.scroll();
  }

  /** Totals, with the sheet counted square by square. `residual` is 0 while no ink has been made or lost. */
  census() {
    let onSheet = 0;
    for (let i = 0; i < this.sheet.length; i++) onSheet += this.sheet[i];
    return { step: this.step, base: this.base, bottle: this.bottle, onSheet, total: this.cfg.ink, ...this.tally, residual: this.bottle + onSheet - this.cfg.ink, pens: this.live.length };
  }

  snapshot(): ScrawlSnapshot {
    let sheet = '';
    for (let i = 0; i < this.sheet.length; i += 4) {
      sheet += ((this.sheet[i] << 3) | ((this.sheet[i + 1] ?? 0) << 2) | ((this.sheet[i + 2] ?? 0) << 1) | (this.sheet[i + 3] ?? 0)).toString(16);
    }
    return {
      cfg: { ...this.cfg }, step: this.step, base: this.base, bottle: this.bottle, nextId: this.nextId, tally: { ...this.tally }, sheet,
      pens: this.live.map((p) => ({ id: p.id, x: p.x, y: p.y, h: p.h, phase: p.phase, clean: p.clean, mark: p.mark, gen: p.gen, tape: tapeText(p.tape) })),
    };
  }

  /** Rebuild a world from a snapshot. Refuses one that is malformed or whose ink does not add up. */
  static restore(snap: ScrawlSnapshot): ScrawlWorld {
    const w = new ScrawlWorld(snap.cfg, false);
    const { width, stretch, scrollEvery } = w.cfg;
    const whole = (v: unknown, name: string): number => {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX) throw new Error(`snapshot: ${name} is not a whole number`);
      return v;
    };
    w.step = whole(snap.step, 'step'); w.base = whole(snap.base, 'base'); w.bottle = whole(snap.bottle, 'bottle'); w.nextId = whole(snap.nextId, 'nextId');
    if (w.base !== Math.floor(w.step / scrollEvery)) throw new Error('snapshot: step and base disagree');
    for (const k of Object.keys(w.tally) as (keyof typeof w.tally)[]) w.tally[k] = whole(snap.tally[k], k);
    if (typeof snap.sheet !== 'string' || snap.sheet.length !== Math.ceil(w.sheet.length / 4) || !/^[0-9a-f]*$/.test(snap.sheet)) throw new Error('snapshot: bad sheet');
    let onSheet = 0;
    for (let i = 0; i < w.sheet.length; i++) onSheet += w.sheet[i] = (parseInt(snap.sheet[i >> 2], 16) >> (3 - (i & 3))) & 1;
    if (w.bottle + onSheet !== w.cfg.ink) throw new Error('snapshot: the ink does not add up');
    let before = -1;
    w.live = snap.pens.map((p) => {
      const pen: Pen = { id: whole(p.id, 'id'), x: whole(p.x, 'x'), y: whole(p.y, 'y'), h: whole(p.h, 'h'), phase: whole(p.phase, 'phase'), clean: p.clean === true, mark: whole(p.mark, 'mark'), gen: whole(p.gen, 'gen'), tape: tapeFrom(p.tape), gone: false };
      if (typeof p.clean !== 'boolean' || pen.id <= before || pen.id >= w.nextId || pen.x >= width || pen.h > 7 || pen.phase >= stretch || pen.tape.length !== stretch) throw new Error('snapshot: bad pen');
      if (!w.inked(pen.x, pen.y)) throw new Error('snapshot: a pen is not on its own ink');
      before = pen.id;
      return pen;
    });
    return w;
  }

  /** A fingerprint of the whole state, settings included. */
  digest(): string {
    let a = 0x811c9dc5, b = 0x01000193;
    const eat = (v: number) => {
      a = Math.imul(a ^ (v & 0xff), 0x01000193); a = Math.imul(a ^ ((v >>> 8) & 0xff), 0x01000193);
      a = Math.imul(a ^ ((v >>> 16) & 0xff), 0x01000193); a = Math.imul(a ^ (v >>> 24), 0x01000193);
      b = Math.imul(b ^ v, 0x9e3779b1); b = (b << 13) | (b >>> 19);
    };
    const c = this.cfg;
    for (const v of [c.seed, c.width, c.rows, c.scrollEvery, c.stretch, c.pens, c.founderTurns, c.ink, c.forkAbove, c.remember ? 1 : 0, c.edge === 'wait' ? 0 : 1]) eat(v);
    for (const v of [this.step, this.base, this.bottle, this.nextId, ...Object.values(this.tally)]) eat(v);
    for (let i = 0; i < this.sheet.length; i += 32) {
      let v = 0;
      for (let k = 0; k < 32 && i + k < this.sheet.length; k++) v |= this.sheet[i + k] << k;
      eat(v);
    }
    for (const p of this.live) {
      for (const v of [p.id, p.x, p.y, p.h, p.phase, p.clean ? 1 : 0, p.mark, p.gen]) eat(v);
      for (let i = 0; i < p.tape.length; i++) eat(p.tape[i] + 1);
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
}
