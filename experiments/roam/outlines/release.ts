/**
 * Let one drawn body into a living world of bricks (docs/roam-outlines-2026-12-24/RELEASE.md).
 *
 * release-job.ts runs it. The same steps as `invade` in the climb's spread.ts, which hides its world: a test holds the two
 * to the same answer. This one also follows the outline, which a plan can lose in a crowd, and can film.
 */
import { roamHash, RoamWorld } from '../../../apps/lab/src/roam/kernel.ts';
import { ROAM_STARTS, ROAM_TYPES, roamConfig } from '../../../apps/lab/src/roam/view.ts';
import { type Cells, overlap } from '../climb/lib.ts';
import { type Setting, SETTLE } from '../climb/spread.ts';

const RARE = 0.05;
const HANDING = 8000;
export const AFTER = 30_000;
/** The film: every third step at first, then every hundredth. */
export const SLOW = { frames: 240, every: 3 };
export const FAST = 100;

export interface Release {
  seed: number; salt: number; start: number; given: number; handed: number; cells: number; share: number;
  /** Bodies with the guest's plan that had divided, when handing stopped. */
  startBodies: number;
  /** Guest cells in bodies with the drawn outline: share of all cells when handing stopped and at the end. */
  startShaped: number; shaped: number; endBodies: number; endShapedBodies: number;
  /** Every 1,000 steps from the end of handing: guest's share of cells, and the share in the drawn outline. */
  shares: number[]; shapes: number[];
}

export function release(s: Setting, resident: number[], guest: number[], outline: Cells, seed: number, salt = 0, frame?: (bytes: Uint8Array) => void): Release {
  const type = ROAM_STARTS[s.start ?? 'chasers'][0];
  const w = new RoamWorld({ ...roamConfig({ ...s, seed }), mut: 0, planMut: 0 });
  const home = w.addPlan(resident);
  const id = w.addPlan(guest);
  const founders = Math.round((48 * w.n) / (128 * 128));
  for (let tries = 0, placed = 0; placed < founders && tries < 20 * w.n; tries++) if (w.found(roamHash(seed, 0, tries, 41) % w.n, ROAM_TYPES[type].genes, 1, undefined, home)) placed++;
  w.advance(SETTLE);

  const label = new Int32Array(w.n);
  const seen = new Map<string, boolean>();
  const near = (d: number) => ((d + w.size + w.size / 2) % w.size) - w.size / 2;
  const hasOutline = (at: number[]): boolean => {
    if (at.length < 0.75 * outline.length || outline.length < 0.75 * at.length) return false;
    const x0 = at[0] % w.size, y0 = Math.floor(at[0] / w.size);
    const pts = at.map((c) => [near((c % w.size) - x0), near(Math.floor(c / w.size) - y0)]);
    const mx = Math.min(...pts.map((p) => p[0])), my = Math.min(...pts.map((p) => p[1]));
    const placed = pts.map(([x, y]) => [x - mx, y - my]);
    const key = placed.map(([x, y]) => x * 128 + y).sort((a, b) => a - b).join();
    let v = seen.get(key);
    if (v === undefined) seen.set(key, (v = overlap(placed, outline) > 0.75));
    return v;
  };
  const look = () => {
    const at: number[][] = w.bodySizes(label).map(() => []);
    let cells = 0;
    for (let i = 0; i < w.n; i++) if (w.alive[i]) { cells++; if (w.pid[i] === id) at[label[i] - 1].push(i); }
    const mine = at.filter((a) => a.length > 0);
    const shaped = mine.filter(hasOutline);
    const sum = (l: number[][]) => (cells ? l.reduce((a, b) => a + b.length, 0) / cells : 0);
    return { cells, share: sum(mine), shaped: sum(shaped), bodies: mine.length, grownBodies: mine.filter((a) => a.length > 1).length, shapedBodies: shaped.length };
  };
  const grownShare = () => {
    let mine = 0, cells = 0;
    for (let i = 0; i < w.n; i++) if (w.alive[i]) { cells++; if (w.pid[i] === id && w.grew[i]) mine++; }
    return cells ? mine / cells : 0;
  };

  let given = 0, start = 0, handed = 0;
  for (; handed < HANDING && start < RARE; handed++) {
    w.stepOnce();
    for (let i = 0; i < w.n; i++) {
      if (!w.alive[i] || w.grew[i] !== 0 || w.pid[i] !== home || w.since[i] !== w.step - 1) continue;
      if (roamHash(seed ^ 0x5bd1e995, salt, w.cid[i], 77) % 2 === 0) { w.pid[i] = id; given++; }
    }
    if (handed % 50 === 49) start = grownShare();
  }
  /** A byte a tile: 0 to 3 is food; a cell is 8, plus 1 and 2 when tied east and south, plus 4 for a guest. */
  const shoot = () => {
    const b = new Uint8Array(w.n);
    for (let i = 0; i < w.n; i++) b[i] = w.alive[i] ? 8 + (w.bondE[i] ? 1 : 0) + (w.bondS[i] ? 2 : 0) + (w.pid[i] === id ? 4 : 0) : Math.min(3, Math.ceil(w.food[i] / 15));
    frame!(b);
  };
  const first = look();
  const shares = [+first.share.toFixed(4)], shapes = [+first.shaped.toFixed(4)];
  let end = first;
  if (frame) shoot();
  for (let t = 1; t <= AFTER; t++) {
    w.stepOnce();
    if (frame && (t <= SLOW.frames * SLOW.every ? t % SLOW.every === 0 : t % FAST === 0)) shoot();
    if (t % 1000 === 0) { end = look(); shares.push(+end.share.toFixed(4)); shapes.push(+end.shaped.toFixed(4)); }
  }
  if (w.census().residual !== 0) throw new Error('matter not conserved');
  return { seed, salt, start, given, handed, cells: end.cells, share: end.share, startBodies: first.grownBodies, startShaped: first.shaped, shaped: end.shaped, endBodies: end.bodies, endShapedBodies: end.shapedBodies, shares, shapes };
}
