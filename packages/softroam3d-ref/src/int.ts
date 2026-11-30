/**
 * Soft Roam 3D: the 32-bit integer helpers the CPU reference and the WGSL twin share.
 *
 * Every function here has to give the same bits in TypeScript and in WGSL, which has no 64-bit integers. So nothing may
 * lean on JS doubles: every multiply is `Math.imul`, every result is brought back with `| 0` (signed) or `>>> 0`
 * (unsigned), division guards a zero divisor and INT_MIN / -1, and the square root is a fixed 16-round integer method,
 * never `Math.sqrt`. The WGSL twin of each helper is in `@bl/softroam3d-gpu` and is tested against these.
 */

/** Units in one tile, and the diameter of a cell. */
export const R3_U = 1024;
export const R3_U_SHIFT = 10;
export const R3_D = 1024;
/** One in Q14, the scale of the sine table and of every unit vector. */
export const R3_ONE = 16384;
/** The widest per-axis delta whose three squares still sum below 2^31: 3 * 16383^2 = 805,208,067. */
export const R3_MAX_DELTA = 16383;
/** `nearSq` returns this for a pair too far apart to square. */
export const R3_FAR = 0xffffffff;
/** The cap on a scent value, so that a value times a 10-bit weight stays below 2^31. */
export const R3_SCENT_MAX = (1 << 20) - 1;

/** Counter-based hash of (seed, step, key, channel): the mixer Roam and Soft Roam use, bit for bit. */
export function roamHash(seed: number, step: number, key: number, ch: number): number {
  let h = (seed ^ Math.imul(step, 0x9e3779b1) ^ Math.imul(key, 0x85ebca6b) ^ Math.imul(ch, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** A hash of an unordered pair of serials, the same whichever comes first. */
export function pairHash(seed: number, step: number, cidA: number, cidB: number, ch: number): number {
  const lo = (cidA >>> 0) < (cidB >>> 0) ? cidA : cidB;
  const hi = (cidA >>> 0) < (cidB >>> 0) ? cidB : cidA;
  return roamHash(roamHash(seed, step, lo, ch), step, hi, ch);
}

/** floor(sqrt(n)) for any u32 n, by sixteen rounds of the bitwise method (no float, the same loop in WGSL). */
export function isqrt32(n: number): number {
  let rem = n >>> 0;
  let root = 0;
  let bit = 0x40000000;
  for (let i = 0; i < 16; i++) {
    const trial = (root + bit) >>> 0;
    if (rem >= trial) {
      rem = (rem - trial) >>> 0;
      root = ((root >>> 1) + bit) >>> 0;
    } else {
      root = root >>> 1;
    }
    bit = bit >>> 2;
  }
  return root >>> 0;
}

/** Signed 32-bit divide that truncates toward zero, with the two cases WGSL leaves open pinned: x / 0 = 0, INT_MIN / -1 = INT_MIN. */
export function idiv(a: number, b: number): number {
  a = a | 0;
  b = b | 0;
  if (b === 0) return 0;
  if (a === -0x80000000 && b === -1) return -0x80000000;
  return Math.trunc(a / b) | 0;
}

/** Unsigned 32-bit divide; x / 0 = 0. */
export function udiv(a: number, b: number): number {
  a = a >>> 0;
  b = b >>> 0;
  if (b === 0) return 0;
  return Math.floor(a / b) >>> 0;
}

/** Unsigned 32-bit remainder; x % 0 = 0. */
export function umod(a: number, b: number): number {
  a = a >>> 0;
  b = b >>> 0;
  if (b === 0) return 0;
  return (a % b) >>> 0;
}

/** Absolute value of an i32 as a u32 (so INT_MIN gives 2^31). */
export function iabs(a: number): number {
  a = a | 0;
  return (a < 0 ? 0 - a : a) >>> 0;
}

/**
 * The shortest signed step from b to a on a ring of `span` units (`span` a power of two), in [-span/2, span/2). Both
 * positions must already be inside [0, span). Exact for any span up to 2^30 (a - b + span/2 stays under 2^31 in
 * magnitude); the widest world's ring is 2^19 units.
 */
export function wrapDelta(a: number, b: number, span: number): number {
  const half = span >> 1;
  return ((((a - b + half) | 0) & (span - 1)) - half) | 0;
}

/** A position brought back onto the ring [0, span), `span` a power of two. */
export function wrapPos(p: number, span: number): number {
  return (p | 0) & (span - 1);
}

/**
 * The squared distance of a delta, or R3_FAR when any axis is over R3_MAX_DELTA. Every pair test that only cares about
 * near pairs (touch, repulsion, sight, a blocked birth spot) goes through this, so no square can wrap.
 */
export function nearSq(dx: number, dy: number, dz: number): number {
  const ax = iabs(dx);
  const ay = iabs(dy);
  const az = iabs(dz);
  if (ax > R3_MAX_DELTA || ay > R3_MAX_DELTA || az > R3_MAX_DELTA) return R3_FAR;
  return (Math.imul(ax, ax) + Math.imul(ay, ay) + Math.imul(az, az)) >>> 0;
}

/**
 * How far the three magnitudes must be shifted right before all are at most R3_MAX_DELTA: 0 inside it, 4 for the
 * longest delta of a 128-tile world (2^17 units), 6 for a 512-tile column (2^19), at most 18 for any i32.
 */
export function stretchShift(dx: number, dy: number, dz: number): number {
  let m = iabs(dx);
  const ay = iabs(dy);
  const az = iabs(dz);
  if (ay > m) m = ay;
  if (az > m) m = az;
  let s = 0;
  while ((m >>> s) > R3_MAX_DELTA) s++;
  return s;
}

/**
 * The length of any delta (a stretched bond can pass 16 tiles, and a 512-tile column holds one of 2^19 units): the
 * magnitudes are shifted right by `stretchShift` (s) before squaring and the root is shifted back. Never longer than the
 * true length L. With no shift it is floor(L), short by under 1 unit. With a shift two errors add: each component loses
 * under 2^s units to the shift (the shifted vector is under sqrt(3) 2^s short of L / 2^s, scaled back), and the floored
 * root loses under one more shifted unit (2^s); so it is short by under (1 + sqrt(3)) 2^s, under 3 * 2^s units. For
 * example (16385, 16385, 16385): s = 1, 28376 against L = 28379.65. The shift has no ceiling, so the bound holds for
 * every i32 delta (the result is at most L < 2^32); the three holds below can no longer bind and stay as a guard.
 */
export function stretchLen(dx: number, dy: number, dz: number): number {
  const s = stretchShift(dx, dy, dz);
  let ax = iabs(dx) >>> s;
  let ay = iabs(dy) >>> s;
  let az = iabs(dz) >>> s;
  if (ax > R3_MAX_DELTA) ax = R3_MAX_DELTA;
  if (ay > R3_MAX_DELTA) ay = R3_MAX_DELTA;
  if (az > R3_MAX_DELTA) az = R3_MAX_DELTA;
  const sq = (Math.imul(ax, ax) + Math.imul(ay, ay) + Math.imul(az, az)) >>> 0;
  return (isqrt32(sq) << s) >>> 0;
}

/** a + ((b - a) * f >> 10) for values up to R3_SCENT_MAX and a weight f in 0..1024: the product stays below 2^31. */
export function lerp10(a: number, b: number, f: number): number {
  return (a + (Math.imul((b - a) | 0, f) >> 10)) | 0;
}

/**
 * Trilinear read of eight corner values (each at most R3_SCENT_MAX), one axis at a time, shifting after each stage.
 * Corners are named c[z][y][x]; fx, fy, fz are weights 0..1024.
 */
export function trilerp10(
  c000: number, c001: number, c010: number, c011: number,
  c100: number, c101: number, c110: number, c111: number,
  fx: number, fy: number, fz: number,
): number {
  const c00 = lerp10(c000, c001, fx);
  const c01 = lerp10(c010, c011, fx);
  const c10 = lerp10(c100, c101, fx);
  const c11 = lerp10(c110, c111, fx);
  const c0 = lerp10(c00, c01, fy);
  const c1 = lerp10(c10, c11, fy);
  return lerp10(c0, c1, fz);
}

/** A quarter of a sine wave in Q14, 257 entries (Soft Roam's table, bit for bit). The WGSL twin embeds these numbers. */
export const SIN_QUARTER: readonly number[] = [
  0,101,201,302,402,503,603,704,804,904,1005,1105,1205,1306,1406,1506,1606,1706,1806,1906,2006,2105,2205,2305,2404,2503,2603,2702,2801,2900,2999,3098,3196,3295,3393,3492,3590,3688,3786,3883,3981,4078,4176,4273,4370,4467,4563,4660,4756,4852,4948,5044,5139,5235,5330,5425,5520,5614,5708,5803,5897,5990,6084,6177,6270,6363,6455,6547,6639,6731,6823,6914,7005,7096,7186,7276,7366,7456,7545,7635,7723,7812,7900,7988,8076,8163,8250,8337,8423,8509,8595,8680,8765,8850,8935,9019,9102,9186,9269,9352,9434,9516,9598,9679,9760,9841,9921,10001,10080,10159,10238,10316,10394,10471,10549,10625,10702,10778,10853,10928,11003,11077,11151,11224,11297,11370,11442,11514,11585,11656,11727,11797,11866,11935,12004,12072,12140,12207,12274,12340,12406,12472,12537,12601,12665,12729,12792,12854,12916,12978,13039,13100,13160,13219,13279,13337,13395,13453,13510,13567,13623,13678,13733,13788,13842,13896,13949,14001,14053,14104,14155,14206,14256,14305,14354,14402,14449,14497,14543,14589,14635,14680,14724,14768,14811,14854,14896,14937,14978,15019,15059,15098,15137,15175,15213,15250,15286,15322,15357,15392,15426,15460,15493,15525,15557,15588,15619,15649,15679,15707,15736,15763,15791,15817,15843,15868,15893,15917,15941,15964,15986,16008,16029,16049,16069,16088,16107,16125,16143,16160,16176,16192,16207,16221,16235,16248,16261,16273,16284,16295,16305,16315,16324,16332,16340,16347,16353,16359,16364,16369,16373,16376,16379,16381,16383,16384,16384,
];

/** Sine of a 10-bit angle (1024 steps a turn) in Q14. */
export function sin10(a: number): number {
  const k = a & 1023;
  const q = k >>> 8;
  const r = k & 255;
  return q === 0 ? SIN_QUARTER[r] : q === 1 ? SIN_QUARTER[256 - r] : q === 2 ? 0 - SIN_QUARTER[r] : 0 - SIN_QUARTER[256 - r];
}

/** Cosine of a 10-bit angle in Q14. */
export function cos10(a: number): number {
  return sin10((a & 1023) + 256);
}

/**
 * The Q14 unit vector of a heading. Yaw (0..1023) turns in the horizontal x–z plane, 0 toward +x and 256 toward +z;
 * pitch (-256..256, the kernel keeps it inside its own narrower limit) lifts it toward +y. Each component is a product
 * of two Q14 values shifted back by 14, so it stays within ±16384 and no product passes 2^28.
 */
export function headingVec(yaw: number, pitch: number): [number, number, number] {
  const cp = cos10(pitch);
  const sp = sin10(pitch);
  return [Math.imul(cos10(yaw), cp) >> 14, sp, Math.imul(sin10(yaw), cp) >> 14];
}

/**
 * Sheltered wear (contract section 4.8): the wear draw limit of a cell with `e` bare sides (0 to 4) under shift `shelter`
 * (1 to 4), for q = wearQ32 (at most 2^31): base + floor((q - base) * e / 4) with base = q >>> shelter. The product is
 * split so nothing passes 2^32: (span >>> 2) * e is at most span, and ((span & 3) * e) >>> 2 is at most 3.
 */
export function r3WearThreshold(q: number, shelter: number, e: number): number {
  const base = q >>> shelter;
  const span = q - base;
  return base + (span >>> 2) * e + (((span & 3) * e) >>> 2);
}
