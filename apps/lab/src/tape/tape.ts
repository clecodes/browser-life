/**
 * Replay the tape (first look, 2026-12-24). No new world: the host is the Parts world, unchanged.
 *
 * One Parts world is run to a fork step. Sixteen copies of that exact state are then run on, and the only thing that
 * differs between them is `copySalt`, a number mixed into the copy-error draws (whether a daughter's program differs
 * from her mother's, and how). Food, wear, movement and where a daughter lands all use the same draws in every copy.
 *
 * Sheet A is those sixteen tanks. Sheet B is the same sixteen salts with descent cut: after every step, each body born
 * in that step is given the program of a living body picked at random in place of her mother's (a copy error can
 * still fall on it: the very one the kernel drew for that birth). The cut is made here, from outside the kernel, by
 * swapping the newborn's program before she has run it.
 */

import { OPS, PartsWorld, defaultPartsConfig, hash4, mutateProgram, programFrom, programText, type Body, type PartsConfig, type PartsSnapshot } from '../parts/kernel.ts';

export const TANKS = 16;
export const FOUNDERS = 60;
/** The founder of the Parts split test: a wall of five plain cells. */
export const FOUNDER = '<PPPP';
/** Channels for the draws made here. The kernel uses 1 to 11, 20 to 25, 30 to 33 and 40 to 87; founders use 90. */
const CH_DONOR = 120;

/** The Parts settings of the split test (walls alone, nearly all food as drift, sipping needs stillness), copy errors on throughout. */
export function hostConfig(seed: number, over: Partial<PartsConfig> = {}): PartsConfig {
  return { ...defaultPartsConfig(seed), driftShare: 240, noSweep: true, still: 12, ...over };
}

/** A world of sixty wall founders, placed as the Parts page and tools place them. */
export function foundWorld(cfg: PartsConfig, founder = FOUNDER): PartsWorld {
  const w = new PartsWorld(cfg);
  const programs = founder.split(',').map((p) => programFrom(p.trim()));
  for (let i = 0; i < FOUNDERS; i++) w.found(hash4(cfg.seed, i, 1, 90) % cfg.size, hash4(cfg.seed, i, 2, 90) % cfg.size, programs[i % programs.length]!);
  return w;
}

/** One tank of a sheet: the snapshot's state, run on under the same settings with copy-error salt `salt`. */
export function fork(cfg: PartsConfig, at: PartsSnapshot, salt: number): PartsWorld {
  return PartsWorld.restore({ ...cfg, copySalt: salt }, at);
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/** Which of `pool` bodies a newborn takes her program from. Drawn without the salt, so it is the same draw in every tank. */
export const donorIndex = (seed: number, step: number, childId: number, pool: number): number => hash4(seed, step, childId, CH_DONOR) % pool;

/**
 * Cuts descent for the step just run: every body born in it gets the program of a random living body that was not
 * born in it (when every older body died in that step, of a random newborn as the kernel made her).
 *
 * The copy error is the one the kernel drew for this birth, read again here: the same draws, keyed on the mother and
 * the step, salted the same way. So a newborn whose donor carries her mother's program gets exactly the program the
 * kernel gave her, and sheet B parts from sheet A only where the donor's program is not the mother's.
 * Returns how many newborns were given a program.
 */
export function cutDescent(w: PartsWorld): number {
  const c = w.cfg, at = w.step - 1, all = w.bodies;
  if (c.scramble) throw new Error('tape: the descent cut is not written for the scramble control');
  // Newborns are added at the end of the list, and no body made in a step is stepped in it.
  let first = all.length;
  while (first > 0 && all[first - 1]!.born === at && all[first - 1]!.parent !== 0) first--;
  if (first === all.length) return 0;
  // The programs to draw from, copied before any swap.
  const pool = (first > 0 ? all.slice(0, first) : all).map((b) => b.program);
  const mothers = new Map(all.slice(0, first).map((b) => [b.id, b.program]));
  // As `PartsWorld.rndCopy` and the birth in `grow` draw them: channel 30 for whether, 31 on for what.
  const copySeed = c.copySalt === undefined ? c.seed : hash4(c.seed, c.copySalt, 0x7a9e, 0xc0de);
  for (let i = first; i < all.length; i++) {
    const child = all[i]!;
    const donor = pool[donorIndex(c.seed, at, child.id, pool.length)]!;
    let program: Uint8Array = donor.slice();
    if ((hash4(copySeed, at, child.parent, 30) & 255) < c.mut) program = mutateProgram(donor, c.maxProgram, (j) => hash4(copySeed, at, child.parent, 31 + j));
    // `exact` says the program is her mother's, byte for byte. A mother who died in this step is known only through
    // the kernel's own copy: when that was exact it stands in for her, and when it was not the flag is left false.
    const mother = mothers.get(child.parent) ?? (child.exact ? child.program : null);
    child.exact = mother !== null && sameBytes(program, mother);
    child.program = program;
  }
  return all.length - first;
}

/** One step of a tank. `cut` is sheet B. */
export function stepTank(w: PartsWorld, cut: boolean): void {
  w.stepOnce();
  if (cut) cutDescent(w);
}

// --- Saving a state as text, exactly ---

const b64 = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
const packInts = (a: Int32Array): string => {
  const out = new Uint8Array(a.length * 4), view = new DataView(out.buffer);
  for (let i = 0; i < a.length; i++) view.setInt32(i * 4, a[i]!, true);
  return b64(out);
};
const unpackInts = (text: string): Int32Array => {
  const bytes = unb64(text), view = new DataView(bytes.buffer), out = new Int32Array(bytes.length >> 2);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt32(i * 4, true);
  return out;
};

type PackedBody = Omit<Body, 'program'> & { program: string };
/** A `PartsSnapshot` as plain JSON: tile arrays in base64 (little-endian), programs as letters. */
export interface PackedSnapshot {
  step: number; reservoir: number; nextId: number; births: number; deaths: number;
  ground: string; drift: string; scent: string; slowed: string;
  bodies: PackedBody[];
}

export function pack(s: PartsSnapshot): PackedSnapshot {
  return {
    step: s.step, reservoir: s.reservoir, nextId: s.nextId, births: s.births, deaths: s.deaths,
    ground: packInts(s.ground), drift: packInts(s.drift), scent: packInts(s.scent), slowed: b64(s.slowed),
    bodies: s.bodies.map((b) => {
      // Letters stand for instructions 0 to 7 only; any other byte would not come back as it was.
      if (b.program.some((op) => op >= OPS)) throw new Error('tape: a program holds a byte that is not an instruction');
      return { ...b, program: programText(b.program) };
    }),
  };
}

export function unpack(p: PackedSnapshot): PartsSnapshot {
  return {
    step: p.step, reservoir: p.reservoir, nextId: p.nextId, births: p.births, deaths: p.deaths,
    ground: unpackInts(p.ground), drift: unpackInts(p.drift), scent: unpackInts(p.scent), slowed: unb64(p.slowed),
    bodies: p.bodies.map((b) => ({ ...b, program: programFrom(b.program) })),
  };
}

/** Everything that decides a world's future, as one text. Two worlds with the same text have the same future under the same settings. */
export const stateText = (w: PartsWorld): string => JSON.stringify(pack(w.snapshot()));

/** A 64-bit hash of a text, as sixteen hex digits. */
export function textHash(text: string): string {
  let a = 0x1234567, b = 0x89abcdef | 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = hash4(a, ch, i, 1);
    b = hash4(b, i, ch, 2);
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export const stateHash = (w: PartsWorld): string => textHash(stateText(w));
