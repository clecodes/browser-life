/**
 * The reading of the moves climb (docs/moves-2026-12-26/PROMPT.md, section 6): which ways of moving arose in a dish, in what order, whether each beat the
 * one before it, and what its cells really did. With moves-battery.ts it is frozen by hash before the first scored run and not changed after.
 *
 *   deno run -A --no-lock experiments/softroam/moves-reading.ts --one seed:arm --keep DIR [--steps 360000] [--stage 1] [--ov '{...}']   one dish from founders, a line of JSON
 *   deno run -A --no-lock experiments/softroam/moves-reading.ts --duels RUNS.jsonl --seed S --arm A [--arrival 1] [--mode sham,swap,back] [--first 101 --draws 400]
 *                                                                                              the duels of that dish's first two arrivals, lines of JSON
 *   deno run -A --no-lock experiments/softroam/moves-reading.ts --todo RUNS.jsonl --with SHAMS.jsonl          the swap and back parts still to run, a line each
 *   deno run -A --no-lock experiments/softroam/moves-reading.ts --blind RUNS.jsonl --out DIR --key KEYFILE     the unlabelled pairs of trail pictures; the key goes elsewhere
 *   deno run -A --no-lock experiments/softroam/moves-reading.ts --judge RUNS.jsonl [--with DUELS.jsonl] [--answers ANSWERS.jsonl --key KEYFILE]     MOVES READING
 *
 * THE DISH. MOVES_WORLD (inner.ts) at the stage asked for, from identical founders with the still network. Arms: `world`; `armStill` (networks cannot
 * change: movesMut 0); `armNumb` (networks change and nothing they ask is done); `armDeaf` (nothing from outside the body is sensed; reported, not in the bar).
 *
 * A READING is taken every 5,000 steps. ALIVE: 150 outer cells or more at every reading from step 40,000 on, matter residual 0 at every reading (30
 * founders take until then to fill a dish; the fewest from step 5,000 is printed beside it). Nothing before step 40,000 can be an arrival either.
 *
 * A WAY OF MOVING. Every outer cell's network has a profile (moves-battery.ts). A way is a centre, the network it was first seen as, and every network
 * whose profile lies within NEAR of that centre's. At a reading each distinct network goes to the nearest known way within NEAR (ties to the older way).
 * Of the rest, the commonest network (ties to the smaller weights, read as text) is tried as a new centre, then the next commonest, and so on: a new way
 * is made when the networks not yet in a way that lie within NEAR of the candidate make up 10% of outer cells or more. A centre never moves. The still
 * way and the hand-written food way (OURS) are known from the start. The outer cells counted to a way at a reading are its members there, kept by serial.
 * HOLDS: 10% of outer cells or more at two readings running and at each of the four checks between them (a check every 1,000 steps counts the known
 * ways and makes none), so over 5,000 steps. A hold is dated to the first of the two readings.
 * NEW: the centre's links (its answers to each sense by itself: `links` and `farness` in the battery) are FAR or more from each of OURS and from the centre of every way whose hold is dated
 * earlier in that dish, whether or not that way counted. An ARRIVAL is a way that holds, is new, and whose hold is dated at step 40,000 or later. Ways
 * whose holds have the same date are judged together against the earlier ones only, and of those that are new only the one with the most outer cells
 * at that reading is an arrival (ties to the older way): two arrivals are always one after the other. So finding the way to food counts for nothing,
 * two ways taking turns count once, always going faster or slower counts for nothing, and a way that creeps by single copy errors does not count
 * until it is far from everything that held.
 * WHAT ITS CELLS DID, kept for each way at each reading: over the 200 steps before the reading, for the outer cells of that way, the path a cell covers
 * (tiles per 1,000 steps) and how far it moves up each slope it reads (food, light, held, more, less; tiles per 1,000 steps along the slope as the cell
 * read it at the start of the step, over the steps where it read one; the number of such cell-steps is printed, and a step in which a cell moved more
 * than a tile, which only being let out of a host does, is left out; a cell swallowed and let out again within one step moves less than that and is
 * counted, a known small fault). Where a profile says one thing and this another, this is right.
 *
 * THE SWAP DUEL of an arrival. The dish kept at the reading its hold is dated to is woken with every copy error off. The EARLIER WAY of the second
 * arrival is the first arrival. The earlier way of the first arrival is, among the ways (OURS included) whose hold is dated before its own, the one with
 * the most outer cells at the reading the arrival's hold is dated to (ties to the one that had more at its own hold, then the later hold, then the
 * older way); the still way if none held before.
 * The members of the arriving way at that reading are put in an order by a draw on each cell's serial; every second one is given the earlier way's
 * centre network; nothing else about them changes and no other cell is touched. 20,000 steps. The living cells of the two halves and their
 * descendants are counted, wherever they are: the half that kept its network must end with 60% of them or more. The SHAM is the same draw with nobody's
 * network changed, and must end between 45 and 55%, or the duel says nothing.
 * Why many draws: in these dishes the cells of a way are, within 20,000 steps, nearly always the descendants of ONE of them (measured before the freeze
 * on the step 1.3 dishes, in the log: the kept half of one sham draw ends at 0% or 100%), so one draw of halves is one coin. A duel is DRAWS draws of
 * halves, the same draws for swap and sham. Its share is the mean over the draws of the kept half's share at step 20,000 of that draw. A draw in which
 * neither half has a living cell then is left out and counted in the print, and a duel where half the draws or more are left out says nothing: a way
 * whose cells are all gone 20,000 steps later cannot win. With nobody's network changed the dish runs the same whatever the draw, so the sham is one
 * run in which every member is numbered and each draw's halves are read from the count of the numbers. DRAWS = 400 was set from sham runs only,
 * before any swap was looked at: it puts the sham's own spread near 2.5 points, so by chance alone about one sham in twenty falls outside 45 to 55.
 * When the sham alone already says nothing (outside 45 to 55, or neither half left in half the draws or more), the arrival cannot win whatever the
 * swap would show, so its swap and back draws need not be run; the print says so. `--todo` lists the arrivals whose swaps are still to run.
 * EARLY, a side reading, never in the bar: the same shares taken at the first check (every 500 steps) at which one half has no living cell, or at
 * step 20,000. It says who was winning while both ways were still there, where the bar's reading only has what was left at the end.
 * WINS: swap 60% or more and sham inside 45 to 55%.
 * BACK, a side reading, never in the bar: the dish kept at the last reading before the arriving way was first seen; of the earlier way's members there
 * every second one is given the arriving way's centre; printed is the share the given half ends with (the mean of BACK_DRAWS draws), or that the
 * earlier way had no cells there. It says whether the later way is better anywhere or only where it arose.
 *
 * THE BAR (the /goal text of the brief), on seeds 1 to 4, 360,000 steps, one run of each arm:
 *   1 NEW WAYS      on 3 seeds or more the world has two arrivals.
 *   2 THEY WIN      on 3 seeds or more the world's first two arrivals both win their duels.
 *   3 SEEDS DIFFER  at the last reading, the four worlds' average profiles (over every outer cell) are not all within NEAR of each other. The same is
 *                   printed for the four armNumb dishes, to show what drift alone does.
 *   4 ARMS          in armStill 1 fails; in armNumb 2 fails.
 *   5 BLIND         on 3 seeds or more a fresh agent, given only the two unlabelled trail pictures of the world and its armNumb twin at the same step,
 *                   says in which one the creatures go somewhere and how the two differ, right on both of two pairs (steps 300,000 and 360,000). The
 *                   order in each pair is drawn at random when the pairs are made and kept in a key file outside the folder the agent is given.
 *                   Nothing counts unless all eight pairs have one answer each with a choice and a reason, and a reader who is not the answering
 *                   agent has marked every answer `read: true`: its reason is about how the creatures move, not a blank or a guess at labels.
 *   and every dish (four arms, four seeds) ALIVE.
 * Anything that is not exactly those sixteen runs, with the duels of the first two arrivals of every world and armNumb dish whole and made from these
 * runs' own kept dishes and members, begun after the log's `freeze` row under the two files as their hashes stand there, and under one engine (the
 * kernel, the dish settings, keeping and founding, by hash), prints SCREEN and scores nothing.
 */
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { foundSoftRoam } from '../../apps/lab/src/softroam/view.ts';
import { keepWorld, wakeWorld } from '../../apps/lab/src/softroam/keep.ts';
import { MOVES_IN, MOVES_W, roamHash, SOFT_U, type SoftRoamConfig, type SoftRoamWorld } from '../../apps/lab/src/softroam/kernel.ts';
import { innerCensus, MOVES_WORLD } from '../../apps/lab/src/softroam/inner.ts';
import { Trails } from '../../apps/lab/src/softroam/trails.ts';
import { encodePng } from '../bodies/png.ts';
import { distance, FAR, farness, links, NEAR, OURS, PROBES, profile, words } from './moves-battery.ts';

export const FULL = 360_000, EVERY = 5_000, CHECK = 1_000, WINDOW = 200, GRACE = 40_000, FLOOR = 150;
export const DUEL = 20_000, DUEL_CHECK = 500, DRAWS = 400, BACK_DRAWS = 40, FIRST_DRAW = 101;
const TRAIL_AT = [300_000, 360_000];
const SEEDS = [1, 2, 3, 4];
export const ARMS: Record<string, Partial<SoftRoamConfig>> = { world: {}, armStill: { movesMut: 0 }, armNumb: { armNumb: true }, armDeaf: { armDeaf: true } };
const SLOPES = ['food', 'light', 'held', 'more', 'less'] as const;
const FILES = ['experiments/softroam/moves-reading.ts', 'experiments/softroam/moves-battery.ts'];
const LOG = 'runs/softroam/moves/log.jsonl';
const ENGINE = ['apps/lab/src/softroam/kernel.ts', 'apps/lab/src/softroam/inner.ts', 'apps/lab/src/softroam/keep.ts', 'apps/lab/src/softroam/view.ts', 'apps/lab/src/roam/kernel.ts', 'apps/lab/src/roam/view.ts'];
const sha1 = (b: Uint8Array | string): string => createHash('sha1').update(b).digest('hex');
const sha = (f: string): string => sha1(readFileSync(f));
const stamp = (): Record<string, string> => Object.fromEntries(FILES.map((f) => [f, sha(f)]));
const engine = (): string => sha1(ENGINE.map(sha).join(' ')).slice(0, 16);
/** The first `freeze` row of the log: the hashes the two files were frozen at, and which row it is. */
function freezeRow(): { n: number; sha: Record<string, string> } | null {
  if (!existsSync(LOG)) return null;
  const rows = readFileSync(LOG, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as { kind?: string; sha?: Record<string, string> });
  const i = rows.findIndex((x) => x.kind === 'freeze' && x.sha !== undefined);
  return i < 0 ? null : { n: i, sha: rows[i].sha! };
}

export interface Did { cells: number; path: number; climb: number[]; n: number[] }
export interface Way { id: number; ours?: string; centre: number[]; first: number; heldAt?: number; far?: number; arrival?: number; beside?: number; early?: true; earlier?: number }
/** `count`: outer cells of each way (and of none, under -1). `between`: the ways that had 10% at every check since the reading before. */
export interface Reading { step: number; outer: number; joined: number; guests: number; inherited: number; jobs: number[]; residual: number; count: Record<string, number>; between: number[]; did: Record<string, Did>; dish?: string; cohort?: Record<string, string> }
interface Run { kind: 'run'; id: string; seed: number; arm: string; stage: number; steps: number; ov: string; settings: string; engine: string; began: Record<string, string>; frozen: boolean; keep: string; ways: Way[]; readings: Reading[]; mean: number[]; trails: Record<string, { path: string; sha: string }>; sha: Record<string, string> }
interface Duel { kind: 'duel'; run: string; engine: string; seed: number; arm: string; arrival: number; way: number; against: number; mode: 'swap' | 'sham' | 'back'; draw: number; step: number; ran: number; dish: string; cohort: string; start: [number, number]; end: [number, number]; early: [number, number]; residual: number; sha: Record<string, string> }

const keyOf = (w: SoftRoamWorld, c: number): string => String.fromCharCode(...Array.from(w.movesW.subarray(c * MOVES_W, (c + 1) * MOVES_W), (v) => v + 128));
const weightsOf = (key: string): number[] => Array.from(key, (ch) => ch.charCodeAt(0) - 128);
const profiles = new Map<string, number[]>();
const profileOf = (key: string): number[] => { let p = profiles.get(key); if (!p) { p = profile(weightsOf(key)); profiles.set(key, p); } return p; };
const outerCells = (w: SoftRoamWorld): number[] => { const out: number[] = []; for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0) out.push(c); return out; };
/** Ten per cent or more, in whole cells. */
export const tenth = (count: number, outer: number): boolean => outer > 0 && 10 * count >= outer;

/** The known way a network belongs to: the nearest centre within NEAR, ties to the older way; -1 for none. */
function claim(centres: readonly number[][], key: string): number {
  const p = profileOf(key);
  let best = -1, bestD = Infinity;
  for (let id = 0; id < centres.length; id++) { const d = distance(p, centres[id]); if (d <= NEAR && d < bestD) { best = id; bestD = d; } }
  return best;
}

/** One reading's ways: gives every distinct network its way, making new ways as the header says (`ways` grows). `counts` is cells by network. */
export function sortWays(ways: Way[], counts: Map<string, number>, outer: number, step: number): Map<string, number> {
  const of = new Map<string, number>();
  const centres = ways.map((y) => profile(y.centre));
  const loose: string[] = [];
  for (const key of counts.keys()) { const y = claim(centres, key); if (y >= 0) of.set(key, y); else loose.push(key); }
  loose.sort((a, b) => counts.get(b)! - counts.get(a)! || (a < b ? -1 : a > b ? 1 : 0));
  for (const cand of loose) {
    if (of.has(cand)) continue;
    const p = profileOf(cand);
    const near = loose.filter((k) => !of.has(k) && distance(p, profileOf(k)) <= NEAR);
    if (!tenth(near.reduce((s, k) => s + counts.get(k)!, 0), outer)) continue;
    const id = ways.length;
    ways.push({ id, centre: weightsOf(cand), first: step });
    for (const k of near) of.set(k, id);
  }
  return of;
}

/** Holds, what is new, arrivals and each arrival's earlier way, from a dish's ways and readings (see the header). Sets them on `ways`. */
export function settle(ways: Way[], readings: readonly Reading[]): void {
  for (const y of ways) { delete y.heldAt; delete y.far; delete y.arrival; delete y.beside; delete y.early; delete y.earlier; }
  const had = (r: Reading, id: number): boolean => tenth(r.count[id] ?? 0, r.outer);
  for (const y of ways) {
    for (let i = 1; i < readings.length; i++) {
      if (readings[i].step - readings[i - 1].step !== EVERY) continue;
      if (had(readings[i - 1], y.id) && had(readings[i], y.id) && readings[i].between.includes(y.id)) { y.heldAt = readings[i - 1].step; break; }
    }
  }
  const dates = [...new Set(ways.filter((y) => y.heldAt !== undefined).map((y) => y.heldAt!))].sort((a, b) => a - b);
  let arrivals = 0;
  let lastArrival: Way | undefined;
  for (const d of dates) {
    const before = ways.filter((o) => o.ours !== undefined || (o.heldAt !== undefined && o.heldAt < d));
    const now = ways.filter((y) => y.ours === undefined && y.heldAt === d);
    for (const y of now) y.far = Math.min(...before.map((o) => farness(links(y.centre), links(o.centre))));
    const fresh = now.filter((y) => y.far! >= FAR);
    if (d < GRACE) { for (const y of fresh) y.early = true; continue; }
    if (fresh.length === 0) continue;
    const at = readings.find((r) => r.step === d)!;
    fresh.sort((a, b) => (at.count[b.id] ?? 0) - (at.count[a.id] ?? 0) || a.id - b.id);
    const y = fresh[0];
    y.arrival = ++arrivals;
    for (const o of fresh.slice(1)) o.beside = y.arrival;
    if (lastArrival) y.earlier = lastArrival.id;
    else {
      const held = ways.filter((o) => o.heldAt !== undefined && o.heldAt < d);
      const own = (o: Way): number => readings.find((r) => r.step === o.heldAt)?.count[o.id] ?? 0;
      held.sort((a, b) => (at.count[b.id] ?? 0) - (at.count[a.id] ?? 0) || own(b) - own(a) || b.heldAt! - a.heldAt! || a.id - b.id);
      y.earlier = held.length > 0 ? held[0].id : 0;
    }
    lastArrival = y;
  }
}

function runOne(seed: number, arm: string, steps: number, stage: number, ov: Partial<SoftRoamConfig>, keep: string): Run {
  if (!(arm in ARMS)) throw new Error(`no arm called ${arm}`);
  if (!(seed >= 1 && seed <= 12)) throw new Error('seeds 1 to 12 only (13 and on are kept for a confirmation)');
  mkdirSync(keep, { recursive: true });
  // What the run began under: the two files, the engine, and whether the files were already frozen at these hashes.
  const began = stamp(), eng = engine(), fr = freezeRow();
  const frozen = fr !== null && FILES.every((f) => fr.sha[f] === began[f]);
  const w = foundSoftRoam({ seed, start: 'inner', overrides: { ...MOVES_WORLD, moves: stage as 1 | 2, ...ARMS[arm], ...ov } });
  const trails = new Trails(w);
  const ways: Way[] = OURS.map((o, id) => ({ id, ours: o.name, centre: o.weights, first: 0 }));
  const readings: Reading[] = [];
  const trailFiles: Run['trails'] = {};
  let mean: number[] = [];
  // What cells did, over the window before a reading: by slot, for the cell whose serial is `who`.
  const who = new Uint32Array(w.cap), n = new Float64Array(w.cap), path = new Float64Array(w.cap), climb = new Float64Array(w.cap * 5), climbN = new Float64Array(w.cap * 5);
  const before = new Uint32Array(w.cap), head = new Uint16Array(w.cap);
  let dipped = new Set<number>();
  while (w.step < steps) {
    const watching = EVERY - (w.step % EVERY) <= WINDOW;
    if (watching) {
      if (EVERY - (w.step % EVERY) === WINDOW) { who.fill(0); n.fill(0); path.fill(0); climb.fill(0); climbN.fill(0); }
      before.fill(0);
      for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.hostOf[c] < 0) { before[c] = w.cid[c]; head[c] = w.heading[c]; }
    }
    w.stepOnce();
    trails.observe(w);
    if (watching) {
      for (let c = 0; c < w.cap; c++) {
        if (!w.alive[c] || w.hostOf[c] >= 0 || before[c] !== w.cid[c]) continue;
        const dx = w.dlt(w.prevX[c], w.x[c]), dy = w.dlt(w.prevY[c], w.y[c]);
        if (Math.hypot(dx, dy) > SOFT_U) continue;
        if (who[c] !== w.cid[c]) { who[c] = w.cid[c]; n[c] = 0; path[c] = 0; for (let k = 0; k < 5; k++) { climb[c * 5 + k] = 0; climbN[c * 5 + k] = 0; } }
        const a = (head[c] / 1024) * 2 * Math.PI;
        const ahead = dx * Math.cos(a) + dy * Math.sin(a), side = dy * Math.cos(a) - dx * Math.sin(a);
        n[c]++;
        path[c] += Math.hypot(dx, dy);
        for (let k = 0; k < 5; k++) {
          const sa = w.movesSense[c * MOVES_IN + 8 + 2 * k], ss = w.movesSense[c * MOVES_IN + 9 + 2 * k];
          const m = Math.hypot(sa, ss);
          if (m === 0) continue;
          climb[c * 5 + k] += (ahead * sa + side * ss) / m;
          climbN[c * 5 + k]++;
        }
      }
    }
    if (w.step % CHECK !== 0) continue;
    const cells = outerCells(w);
    const keys = cells.map((c) => keyOf(w, c));
    const counts = new Map<string, number>();
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
    if (w.step % EVERY !== 0) {
      // A check between readings: count the known ways, make none.
      const centres = ways.map((y) => profile(y.centre));
      const got = new Map<number, number>();
      for (const [k, c] of counts) { const y = claim(centres, k); got.set(y, (got.get(y) ?? 0) + c); }
      for (const y of ways) if (!tenth(got.get(y.id) ?? 0, cells.length)) dipped.add(y.id);
      continue;
    }
    const known = ways.length;
    const of = sortWays(ways, counts, cells.length, w.step);
    const count: Record<string, number> = {};
    const members: Record<string, number[]> = {};
    const did: Record<string, Did> = {};
    const sums = new Map<number, { cells: number; n: number; path: number; climb: number[]; climbN: number[] }>();
    cells.forEach((c, i) => {
      const y = of.get(keys[i]) ?? -1;
      count[y] = (count[y] ?? 0) + 1;
      if (y >= 0) (members[y] ??= []).push(w.cid[c]);
      if (who[c] !== w.cid[c] || n[c] === 0) return;
      const s = sums.get(y) ?? { cells: 0, n: 0, path: 0, climb: [0, 0, 0, 0, 0], climbN: [0, 0, 0, 0, 0] };
      s.cells++; s.n += n[c]; s.path += path[c];
      for (let k = 0; k < 5; k++) { s.climb[k] += climb[c * 5 + k]; s.climbN[k] += climbN[c * 5 + k]; }
      sums.set(y, s);
    });
    for (const [y, s] of sums) did[y] = { cells: s.cells, path: (s.path / s.n / SOFT_U) * 1000, climb: s.climb.map((v, k) => (s.climbN[k] > 0 ? (v / s.climbN[k] / SOFT_U) * 1000 : 0)), n: s.climbN };
    let joined = 0;
    const jobs = [0, 0, 0, 0];
    for (const c of cells) { if (w.bodySize[w.body[c]] > 1) joined++; for (let k = 0; k < 4; k++) jobs[k] += w.job[c * 4 + k] / Math.max(1, cells.length); }
    const ic = innerCensus(w);
    // `between`: the ways known before this reading that never fell under 10% at a check since the reading before.
    const kept = gzipSync(keepWorld(w));
    readings.push({ step: w.step, outer: cells.length, joined, guests: ic.guests, inherited: ic.inherited, jobs, residual: w.census().residual, count, between: ways.slice(0, known).filter((y) => !dipped.has(y.id)).map((y) => y.id), did, dish: sha1(kept), cohort: Object.fromEntries(Object.entries(members).map(([id, cids]) => [id, cohortOf(cids)])) });
    dipped = new Set<number>();
    writeFileSync(`${keep}/s${w.step}.bin.gz`, kept);
    writeFileSync(`${keep}/m${w.step}.json`, JSON.stringify(members));
    if (TRAIL_AT.includes(w.step) || w.step === steps) {
      const png = encodePng(1024, 1024, trails.picture(w, 1024));
      writeFileSync(`${keep}/trail-${w.step}.png`, png);
      trailFiles[w.step] = { path: `${keep}/trail-${w.step}.png`, sha: sha1(png) };
    }
    // The average profile of the outer cells, for SEEDS DIFFER (the last reading's is the one kept).
    mean = [];
    for (const [k, c] of counts) { const p = profileOf(k); for (let i = 0; i < p.length; i++) mean[i] = (mean[i] ?? 0) + (p[i] * c) / cells.length; }
    if (cells.length === 0) break;
  }
  settle(ways, readings);
  const settings = JSON.stringify({ ...MOVES_WORLD, moves: stage, ...ARMS[arm] });
  return { kind: 'run', id: `${seed}:${arm}:${stage}:${w.step}:${(w.digest(true) >>> 0).toString(16)}`, seed, arm, stage, steps: w.step, ov: JSON.stringify(ov), settings, engine: eng === engine() ? eng : 'changed during the run', began, frozen, keep, ways, readings, mean, trails: trailFiles, sha: stamp() };
}

const OFF: Partial<SoftRoamConfig> = { mut: 0, jobMut: 0, traitMut: 0, planMut: 0, movesMut: 0 };
function cohortOf(cids: readonly number[]): string { return sha1([...cids].sort((a, b) => a - b).join(',')).slice(0, 12); }

/** A draw's halves: the serials in the order of the draw's hash, every second one given (1), the others kept (0). The halves differ by one cell at most. */
export function halves(cids: readonly number[], draw: number): Map<number, 0 | 1> {
  const order = [...cids].sort((a, b) => (roamHash(draw, 0, a, 1) >>> 0) - (roamHash(draw, 0, b, 1) >>> 0) || a - b);
  return new Map(order.map((cid, i) => [cid, (i & 1) as 0 | 1]));
}

interface Setting { step: number; cids: number[]; give: number[]; against: number; dish: string; world: SoftRoamWorld; slot: Map<number, number> }
/**
 * The dish, cohort and network of a duel, woken: for swap and sham the arriving way's members at its hold; for back the earlier way's members in the
 * dish before. Null when there is no such dish or fewer than two cells. The kept dish and the members must be the ones the reading recorded (by hash),
 * and every member must be a living outer cell of the dish.
 */
function setting(run: Run, y: Way, mode: Duel['mode']): Setting | null {
  const earlier = run.ways[y.earlier!];
  const step = mode === 'back' ? y.first - EVERY : y.heldAt!;
  const from = mode === 'back' ? earlier.id : y.id;
  const reading = run.readings.find((r) => r.step === step);
  if (step < EVERY || !reading || reading.cohort?.[from] === undefined) return null;
  const bytes = readFileSync(`${run.keep}/s${step}.bin.gz`);
  if (sha1(bytes) !== reading.dish) throw new Error(`${run.keep}/s${step}.bin.gz is not the dish this run kept`);
  const cids = (JSON.parse(readFileSync(`${run.keep}/m${step}.json`, 'utf8')) as Record<string, number[]>)[from] ?? [];
  if (cohortOf(cids) !== reading.cohort[from]) throw new Error(`${run.keep}/m${step}.json does not hold the members this run counted`);
  if (cids.length < 2) return null;
  const world = wakeWorld(new Uint8Array(gunzipSync(bytes)), OFF).world;
  const slot = new Map<number, number>();
  for (let c = 0; c < world.cap; c++) if (world.alive[c] && world.hostOf[c] < 0) slot.set(world.cid[c], c);
  for (const cid of cids) if (!slot.has(cid)) throw new Error('a member of the way is not a living outer cell of the kept dish');
  return { step, cids, give: mode === 'back' ? y.centre : earlier.centre, against: earlier.id, dish: reading.dish!, world, slot };
}

/** One draw of a swap (mode swap) or of the back reading (mode back): 20,000 steps, unless neither half has a living cell before that. */
function duelOnce(run: Run, y: Way, mode: 'swap' | 'back', draw: number): Duel | null {
  const set = setting(run, y, mode);
  if (!set) return null;
  const w = set.world;
  const half = halves(set.cids, draw);
  const start: [number, number] = [0, 0];
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) w.fam[c] = 3;
  for (const cid of set.cids) {
    const g = half.get(cid)!, c = set.slot.get(cid)!;
    w.fam[c] = g + 1;
    start[g]++;
    if (g === 1) w.setMoves(c, set.give);
  }
  const all: [number, number] = [0, 0];
  const count = (): void => {
    all[0] = all[1] = 0;
    for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.fam[c] !== 3) all[w.fam[c] - 1]++;
  };
  count();
  let early: [number, number] | null = null;
  const end = w.step + DUEL;
  while (w.step < end && all[0] + all[1] > 0) {
    for (let i = 0; i < DUEL_CHECK; i++) w.stepOnce();
    count();
    if (!early && (all[0] === 0 || all[1] === 0)) early = [all[0], all[1]];
  }
  return { kind: 'duel', run: run.id, engine: engine(), seed: run.seed, arm: run.arm, arrival: y.arrival!, way: y.id, against: set.against, mode, draw, step: set.step, ran: w.step - set.step, dish: set.dish, cohort: cohortOf(set.cids), start, end: [all[0], all[1]], early: early ?? [all[0], all[1]], residual: w.census().residual, sha: stamp() };
}

/** The shams of an arrival's duel, every draw from one run: nobody's network changes, each member carries a number, the numbers are counted at every check, and each draw's halves are read from the counts. */
function shams(run: Run, y: Way, draws: number[]): Duel[] {
  const set = setting(run, y, 'sham');
  if (!set) return [];
  const w = set.world;
  if (set.cids.length > 65_534) throw new Error('more cells of a way than can be numbered');
  for (let c = 0; c < w.cap; c++) if (w.alive[c]) w.fam[c] = 0;
  set.cids.forEach((cid, i) => { w.fam[set.slot.get(cid)!] = i + 1; });
  const checks: Uint32Array[] = [];
  let residual = 0;
  for (let k = 0; k < DUEL / DUEL_CHECK; k++) {
    for (let i = 0; i < DUEL_CHECK; i++) w.stepOnce();
    const all = new Uint32Array(set.cids.length + 1);
    for (let c = 0; c < w.cap; c++) if (w.alive[c] && w.fam[c] !== 0) all[w.fam[c]]++;
    checks.push(all);
    if (all.every((v) => v === 0)) break;
  }
  residual = w.census().residual;
  const ran = checks.length * DUEL_CHECK;
  return draws.map((draw): Duel => {
    const half = halves(set.cids, draw);
    const side = set.cids.map((cid) => half.get(cid)!);
    const start: [number, number] = [side.filter((s) => s === 0).length, side.filter((s) => s === 1).length];
    const at = (k: number): [number, number] => { const e: [number, number] = [0, 0]; for (let i = 0; i < side.length; i++) e[side[i]] += checks[k][i + 1]; return e; };
    let early: [number, number] | null = null;
    for (let k = 0; k < checks.length && !early; k++) { const e = at(k); if (e[0] === 0 || e[1] === 0) early = e; }
    const end = at(checks.length - 1);
    return { kind: 'duel', run: run.id, engine: engine(), seed: run.seed, arm: run.arm, arrival: y.arrival!, way: y.id, against: set.against, mode: 'sham', draw, step: set.step, ran, dish: set.dish, cohort: cohortOf(set.cids), start, end, early: early ?? end, residual, sha: stamp() };
  });
}

const lines = <T,>(path: string): T[] => readFileSync(path, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as T);
const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;
/** Every reading is there, one every 5,000 steps to the run's last step. */
const whole = (r: Run): boolean => r.readings.length > 0 && r.readings.length === r.steps / EVERY && r.readings.every((x, i) => x.step === (i + 1) * EVERY);
const alive = (r: Run): boolean => {
  const late = r.readings.filter((x) => x.step >= GRACE);
  return whole(r) && late.length > 0 && late.every((x) => x.outer >= FLOOR) && r.readings.every((x) => x.residual === 0);
};

/** The draws of one duel that belong to this run and arrival, one of each draw number, made from the dish and the members the reading recorded. `bad` says why rows were not taken. */
function drawsOf(duels: Duel[], r: Run, y: Way, mode: Duel['mode'], n: number): { got: Duel[]; bad: string[] } {
  const bad: string[] = [];
  const seen = new Map<number, Duel>();
  const step = mode === 'back' ? y.first - EVERY : y.heldAt!;
  const reading = r.readings.find((x) => x.step === step);
  const from = mode === 'back' ? y.earlier! : y.id;
  for (const d of duels) {
    if (d.seed !== r.seed || d.arm !== r.arm || d.arrival !== y.arrival || d.mode !== mode) continue;
    if (d.run !== r.id || d.engine !== r.engine || d.way !== y.id || d.against !== y.earlier || d.step !== step) { bad.push('a draw made from another run'); continue; }
    if (!reading || d.dish !== reading.dish || d.cohort !== reading.cohort?.[from]) { bad.push('a draw made from another dish or other cells'); continue; }
    if (!Number.isInteger(d.draw) || d.draw < FIRST_DRAW || d.draw >= FIRST_DRAW + n) { bad.push(`a draw numbered ${d.draw}`); continue; }
    if (!(d.ran === DUEL || (Number.isInteger(d.ran) && d.ran > 0 && d.ran < DUEL && d.ran % DUEL_CHECK === 0 && d.end[0] + d.end[1] === 0)) || ![...d.start, ...d.end].every((v) => Number.isInteger(v) && v >= 0) || d.start[0] !== Math.ceil(reading.count[String(from)] / 2) || d.start[1] !== Math.floor(reading.count[String(from)] / 2)) { bad.push(`draw ${d.draw} is not a whole duel of the recorded cells`); continue; }
    if (seen.has(d.draw)) { bad.push(`draw ${d.draw} twice`); continue; }
    seen.set(d.draw, d);
  }
  const got = [...seen.values()].sort((a, b) => a.draw - b.draw);
  if (got.some((d) => d.residual !== 0)) bad.push('residual not 0');
  if (got.some((d) => FILES.some((f) => d.sha[f] !== r.sha[f]))) bad.push('made under another file');
  return { got, bad: [...new Set(bad)] };
}

/** What keeps a set of runs from being a score. */
function faults(runs: Run[], duels: Duel[], rows: number): string[] {
  const out: string[] = [];
  const now = stamp();
  const fr = freezeRow();
  if (!fr) out.push('nothing is frozen in the log');
  else for (const f of FILES) if (fr.sha[f] !== now[f]) out.push(`${f.split('/').at(-1)} is not as it was frozen`);
  if (rows !== runs.length || runs.length !== SEEDS.length * Object.keys(ARMS).length) out.push(`${rows} rows in the runs file, not sixteen runs`);
  for (const seed of SEEDS) for (const arm of Object.keys(ARMS)) { const k = runs.filter((r) => r.seed === seed && r.arm === arm).length; if (k !== 1) out.push(`seed ${seed} ${arm}: ${k} runs`); }
  if (new Set(runs.map((r) => r.stage)).size > 1) out.push('runs of more than one stage');
  if (new Set(runs.map((r) => r.engine)).size > 1) out.push('runs under more than one engine');
  for (const r of runs) {
    const name = `seed ${r.seed} ${r.arm}`;
    if (!SEEDS.includes(r.seed) || !Object.hasOwn(ARMS, r.arm)) { out.push(`${name} is not a scored dish`); continue; }
    if (r.steps !== FULL) out.push(`${name}: ${r.steps} steps`);
    if (!whole(r)) out.push(`${name}: readings missing`);
    if (r.readings.some((x) => x.residual !== 0)) out.push(`${name}: residual not 0`);
    if (r.ov !== '{}') out.push(`${name}: settings changed with --ov`);
    if (r.settings !== JSON.stringify({ ...MOVES_WORLD, moves: r.stage, ...ARMS[r.arm] })) out.push(`${name}: not the settings MOVES_WORLD has now`);
    if (!r.frozen) out.push(`${name}: begun before the freeze`);
    for (const f of FILES) if (r.sha[f] !== now[f] || r.began?.[f] !== now[f]) out.push(`${name}: run under another ${f.split('/').at(-1)}`);
    if (r.arm !== 'world' && r.arm !== 'armNumb') continue;
    for (const st of TRAIL_AT) if (!(r.trails[st] && existsSync(r.trails[st].path) && sha(r.trails[st].path) === r.trails[st].sha)) out.push(`${name}: no trail picture of step ${st}`);
    // A duel that was not run, or was run from something else, must not read as a duel that was lost.
    for (const y of r.ways) {
      if (y.arrival === undefined || y.arrival > 2) continue;
      for (const mode of ['sham', 'swap'] as const) {
        const { got, bad } = drawsOf(duels, r, y, mode, DRAWS);
        // The swap is owed only where the sham can be heard: where it says nothing the arrival cannot win.
        if (mode === 'swap' && shamSays(duels, r, y) === 'nothing' && got.length === 0 && bad.length === 0) continue;
        if (got.length !== DRAWS) out.push(`${name} arrival ${y.arrival}: ${got.length} of ${DRAWS} ${mode} draws`);
        for (const b of bad) out.push(`${name} arrival ${y.arrival} ${mode}: ${b}`);
      }
    }
  }
  if (stray(runs, duels).length > 0) out.push('duel rows of no scored arrival or of no known kind');
  return [...new Set(out)];
}

/** Duel rows that belong to no scored arrival or are of no known kind: a sign of something mixed in. */
function stray(runs: Run[], duels: Duel[]): Duel[] {
  return duels.filter((d) => {
    const r = runs.find((x) => x.seed === d.seed && x.arm === d.arm);
    return !r || (r.arm !== 'world' && r.arm !== 'armNumb') || !['swap', 'sham', 'back'].includes(d.mode) || !r.ways.some((y) => y.arrival === d.arrival && y.arrival <= 2);
  });
}

type Which = 'end' | 'early';
// The half that kept its network is the first of each pair; for back the given half is the second. A draw with no cell of either half is left out.
const live = (ds: Duel[], w: Which): Duel[] => ds.filter((d) => d[w][0] + d[w][1] > 0);
const share = (ds: Duel[], i: 0 | 1, w: Which): number => { const l = live(ds, w); return l.length === 0 ? 0 : l.reduce((s, d) => s + d[w][i] / (d[w][0] + d[w][1]), 0) / l.length; };
const fell = (ds: Duel[], i: 0 | 1, w: Which): string => { const l = live(ds, w); return `of ${ds.length} draws ${l.filter((d) => d[w][1 - i] === 0).length} all its, ${l.filter((d) => d[w][i] === 0).length} none its, ${l.filter((d) => d[w][0] > 0 && d[w][1] > 0).length} both left, ${ds.length - l.length} neither left`; };
// The three limits are met when reached: a sum of 400 shares can fall a hair short of the number it stands for.
const EPS = 1e-9;
const inBand = (h: number): boolean => h >= 0.45 - EPS && h <= 0.55 + EPS;

/** What an arrival's sham says by itself: `missing` (not all draws, or draws not read), `nothing` (it cannot be heard: the arrival cannot win), or `heard`. */
function shamSays(duels: Duel[], r: Run, y: Way): 'missing' | 'nothing' | 'heard' {
  const sh = drawsOf(duels, r, y, 'sham', DRAWS);
  if (sh.got.length !== DRAWS || sh.bad.length > 0) return 'missing';
  return 2 * live(sh.got, 'end').length > DRAWS && inBand(share(sh.got, 0, 'end')) ? 'heard' : 'nothing';
}

interface Verdict { wins: boolean; clean: boolean; said: string }
function verdict(duels: Duel[], r: Run, y: Way): Verdict | null {
  const sw = drawsOf(duels, r, y, 'swap', DRAWS), sh = drawsOf(duels, r, y, 'sham', DRAWS), bk = drawsOf(duels, r, y, 'back', BACK_DRAWS);
  const swap = sw.got, sham = sh.got, back = bk.got;
  const says = shamSays(duels, r, y);
  if (says === 'missing') return null;
  const h = share(sham, 0, 'end');
  const shamSaid = `sham ${pct(h)} (${fell(sham, 0, 'end')})${inBand(h) ? '' : ' OUTSIDE 45 to 55: says nothing'}${2 * live(sham, 'end').length > DRAWS ? '' : ' | in half the draws or more neither half was left at step 20,000: says nothing'}`;
  const cells = sham[0].start[0] + sham[0].start[1];
  if (says === 'nothing' && swap.length === 0 && sw.bad.length === 0) return { wins: false, clean: true, said: `duel (${cells} cells): ${shamSaid} | swap not run: with a sham that says nothing the arrival cannot win | early: sham ${pct(share(sham, 0, 'early'))} | does not win` };
  if (swap.length !== DRAWS) return null;
  const s = share(swap, 0, 'end');
  const clean = sw.bad.length === 0;
  const heard = says === 'heard' && 2 * live(swap, 'end').length > DRAWS;
  const wins = clean && heard && s >= 0.6 - EPS;
  const backSaid = bk.bad.length > 0 ? `not read (${bk.bad[0]})` : back.length !== BACK_DRAWS ? 'not run, or the earlier way had no cells in the dish before' : live(back, 'end').length === 0 ? 'neither half left in any draw' : `given half ${pct(share(back, 1, 'end'))} (${fell(back, 1, 'end')})`;
  const earlySaid = `early: kept half ${pct(share(swap, 0, 'early'))} (${fell(swap, 0, 'early')}), sham ${pct(share(sham, 0, 'early'))}`;
  return { wins, clean, said: `duel (${cells} cells): kept half ${pct(s)} (${fell(swap, 0, 'end')}) | ${shamSaid}${2 * live(swap, 'end').length > DRAWS ? '' : ' | in half the swap draws or more neither half was left at step 20,000: says nothing'}${clean ? '' : ` | NOT READ (${sw.bad[0]})`} | ${earlySaid} | back: ${backSaid} | ${wins ? 'WINS' : 'does not win'}` };
}

/** The swap and back parts still to run: for each of the first two arrivals of the world and armNumb dishes whose sham can be heard. */
function todo(runsPath: string, duelsPath?: string): void {
  const runs = lines<Run>(runsPath).filter((r) => r.kind === 'run');
  const duels = duelsPath && existsSync(duelsPath) ? lines<Duel>(duelsPath).filter((d) => d.kind === 'duel') : [];
  let missing = false;
  for (const r of runs) {
    if (r.arm !== 'world' && r.arm !== 'armNumb') continue;
    settle(r.ways, r.readings);
    for (const y of r.ways) {
      if (y.arrival === undefined || y.arrival > 2) continue;
      const says = shamSays(duels, r, y);
      if (says === 'missing') { console.error(`seed ${r.seed} ${r.arm} arrival ${y.arrival}: its sham is missing or was not read`); missing = true; }
      if (says !== 'heard') continue;
      for (let first = FIRST_DRAW; first < FIRST_DRAW + DRAWS; first += 25) console.log(`${r.seed} ${r.arm} ${y.arrival} swap ${first} 25`);
      for (let first = FIRST_DRAW; first < FIRST_DRAW + BACK_DRAWS; first += 20) console.log(`${r.seed} ${r.arm} ${y.arrival} back ${first} 20`);
    }
  }
  if (missing) Deno.exit(1);
}

export interface KeyRow { pair: string; dir?: string; seed: number; step: number; world: 'a' | 'b'; a: string; b: string }
export interface Answer { pair: string; choice: string; why: string; read?: boolean }
/** BLIND, seed by seed: right when each of the seed's two pairs has exactly one answer, the answer picks the world's picture and says how the two differ. */
export function gradeBlind(key: KeyRow[], answers: Answer[], seeds: number[]): { right: number[]; said: string[] } {
  const right: number[] = [];
  const said: string[] = [];
  for (const seed of seeds) {
    const marks = TRAIL_AT.map((step) => {
      const ks = key.filter((k) => k.seed === seed && k.step === step);
      if (ks.length !== 1) return `step ${step} no pair`;
      const mine = answers.filter((x) => x.pair === ks[0].pair);
      if (mine.length !== 1) return `step ${step} ${mine.length === 0 ? 'not asked' : 'answered twice'}`;
      const x = mine[0];
      if (x.choice !== 'a' && x.choice !== 'b') return `step ${step} no choice`;
      if (typeof x.why !== 'string' || x.why.trim().length < 20) return `step ${step} no word on how they differ`;
      return `step ${step} ${x.choice === ks[0].world ? 'right' : 'wrong'}`;
    });
    said.push(`seed ${seed} ${marks.join(', ')}`);
    if (marks.every((m) => m.endsWith(' right'))) right.push(seed);
  }
  // Every pair of every seed must have been asked: three seeds right with the fourth left out is no pass.
  const good = (x: Answer): boolean => (x.choice === 'a' || x.choice === 'b') && typeof x.why === 'string' && x.why.trim().length >= 20 && x.read === true;
  const pairs = new Set(key.filter((k) => seeds.includes(k.seed) && TRAIL_AT.includes(k.step)).map((k) => k.pair));
  const asked = pairs.size === seeds.length * TRAIL_AT.length && seeds.every((seed) => TRAIL_AT.every((step) => { const ks = key.filter((k) => k.seed === seed && k.step === step); if (ks.length !== 1) return false; const mine = answers.filter((x) => x.pair === ks[0].pair); return mine.length === 1 && good(mine[0]); }));
  if (!asked) return { right: [], said: [...said, 'not every pair of every seed has one answer with a choice and a reason that a reader marked as read: nothing counts'] };
  return { right, said };
}

function judge(runsPath: string, duelsPath?: string, answersPath?: string, keyPath?: string): void {
  const rows = lines<Run>(runsPath);
  const runs = rows.filter((r) => r.kind === 'run');
  for (const r of runs) settle(r.ways, r.readings);
  const duels = duelsPath && existsSync(duelsPath) ? lines<Duel>(duelsPath).filter((d) => d.kind === 'duel') : [];
  const wrong = faults(runs, duels, rows.length);
  const stage = runs[0]?.stage ?? 0;
  console.log(`MOVES READING stage ${stage}: ${wrong.length === 0 ? 'SCORE' : `SCREEN, no score (${wrong.slice(0, 4).join('; ')}${wrong.length > 4 ? `; ${wrong.length - 4} more` : ''})`} | steps ${[...new Set(runs.map((r) => r.steps))].join(', ')} | NEAR ${NEAR} FAR ${FAR} | reading ${sha(FILES[0]).slice(0, 8)} battery ${sha(FILES[1]).slice(0, 8)}`);
  const seeds = [...new Set([...SEEDS, ...runs.map((r) => r.seed)])].sort((a, b) => a - b);
  const tally: Record<string, { two: number[]; win: number[] }> = {};
  for (const arm of Object.keys(ARMS)) tally[arm] = { two: [], win: [] };
  let allAlive = true, oneWins = false;
  const didSay = (d: Did | undefined, at: number): string => d ? `did at step ${at} (${d.cells} cells): path ${d.path.toFixed(1)} tiles per 1,000 steps, up the slope of ${SLOPES.map((s, k) => `${s} ${d.climb[k] >= 0 ? '+' : ''}${d.climb[k].toFixed(1)} (${d.n[k]})`).join(', ')}` : `did at step ${at}: no cell watched`;
  for (const seed of seeds) {
    for (const arm of Object.keys(ARMS)) {
      const r = runs.find((x) => x.seed === seed && x.arm === arm);
      if (!r || r.readings.length === 0) { console.log(`seed ${seed} ${arm}: no run`); allAlive = false; continue; }
      const late = r.readings.filter((x) => x.step >= GRACE);
      const ok = alive(r);
      if (!ok) allAlive = false;
      const lastR = r.readings.at(-1)!;
      console.log(`seed ${seed} ${arm}: ${ok ? 'ALIVE' : 'NOT ALIVE'} (fewest outer cells from step ${GRACE} ${late.length > 0 ? Math.min(...late.map((x) => x.outer)) : 'no reading'}, from step ${EVERY} ${Math.min(...r.readings.map((x) => x.outer))}${whole(r) ? '' : '; READINGS MISSING'}) residual ${r.readings.every((x) => x.residual === 0) ? 0 : 'NOT 0'} | at the end: outer ${lastR.outer}, joined ${pct(lastR.joined / Math.max(1, lastR.outer))}, with an inherited inner cell ${pct(lastR.inherited / Math.max(1, lastR.outer))}, split feed/light/recover/swim ${lastR.jobs.map((v) => v.toFixed(1)).join('/')}`);
      const held = r.ways.filter((y) => y.heldAt !== undefined).sort((a, b) => a.heldAt! - b.heldAt! || a.id - b.id);
      const arrivals = held.filter((y) => y.arrival !== undefined);
      let wins = 0;
      for (const y of held) {
        const at = r.readings.filter((x) => tenth(x.count[y.id] ?? 0, x.outer));
        const most = Math.max(...at.map((x) => (x.count[y.id] ?? 0) / x.outer));
        const hold = r.readings.find((x) => x.step === y.heldAt)!;
        const lastAt = at.at(-1)!;
        if (y.ours !== undefined) { console.log(`  OURS, ${y.ours} (way ${y.id}): held from step ${y.heldAt} (10% or more at ${at.length} readings, most ${pct(most)}, last at ${lastAt.step}) | ${didSay(lastAt.did[y.id], lastAt.step)}`); continue; }
        const probe = PROBES.map((q) => ({ q, d: distance(profile(y.centre), profile(q.weights)) })).sort((a, b) => a.d - b.d)[0];
        const what = y.arrival !== undefined ? `ARRIVAL ${y.arrival}` : y.beside !== undefined ? `new, but its hold has the date of arrival ${y.beside} and fewer cells: counted once` : y.early ? `new, but before step ${GRACE}: no arrival` : 'not new';
        console.log(`  way ${y.id} held from step ${y.heldAt} (10% or more at ${at.length} readings, most ${pct(most)}, last at ${lastAt.step}) | ${what}: ${y.far!.toFixed(0)} from the nearest of OURS and the ways held before, in its answers to senses | asks: ${words(profile(y.centre))} | nearest probe we wrote by hand: ${probe.q.name}, ${probe.d.toFixed(0)} away${probe.d <= NEAR ? ' (NEAR)' : ''} | ${didSay(hold.did[y.id], hold.step)}${lastAt.step !== hold.step ? ` | ${didSay(lastAt.did[y.id], lastAt.step)}` : ''}`);
        if (y.arrival === undefined) continue;
        const v = verdict(duels, r, y);
        const e = r.ways[y.earlier!];
        const eAt = hold.did[e.id] || e.heldAt === undefined ? hold : r.readings.find((x) => x.step === e.heldAt)!;
        console.log(`      against way ${e.id} (${e.ours ?? words(profile(e.centre))}; ${didSay(eAt.did[e.id], eAt.step)}), dish of step ${y.heldAt}: ${v ? v.said : 'duel not run'}`);
        if (y.arrival <= 2 && v?.wins) wins++;
        if (arm === 'world' && y.arrival <= 2 && v?.wins) oneWins = true;
      }
      console.log(`  seed ${seed} ${arm}: ways that held ${held.filter((y) => y.ours === undefined).length}, arrivals ${arrivals.length}, of the first two ${wins} win${arm === 'armDeaf' ? ' (reported, not in the bar)' : ''}`);
      if (arrivals.length >= 2) tally[arm].two.push(seed);
      if (arrivals.length >= 2 && wins === 2) tally[arm].win.push(seed);
    }
  }
  const c1 = tally.world.two.length >= 3, c2 = tally.world.win.length >= 3;
  const gaps = (arm: string): { said: string; apart: number; n: number } => {
    const got = SEEDS.map((s) => runs.find((r) => r.seed === s && r.arm === arm)).filter((r): r is Run => r !== undefined && r.mean.length > 0);
    const out: string[] = [];
    let apart = 0;
    for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) { const d = distance(got[i].mean, got[j].mean); out.push(`${got[i].seed}-${got[j].seed} ${d.toFixed(0)}`); if (d > NEAR) apart++; }
    return { said: out.join(', '), apart, n: got.length };
  };
  const gw = gaps('world'), gn = gaps('armNumb');
  const c3 = gw.n === 4 && gw.apart > 0;
  // A control counts only when its four dishes are whole and ALIVE and, for armNumb, every duel of its first two arrivals was read.
  const have = (arm: string): boolean => SEEDS.every((s) => { const r = runs.find((x) => x.seed === s && x.arm === arm); return r !== undefined && r.steps === FULL && r.ov === "{}" && alive(r) && r.ways.every((y) => y.arrival === undefined || y.arrival > 2 || arm !== 'armNumb' || verdict(duels, r, y)?.clean === true); });
  const c4a = have('armStill') && tally.armStill.two.length < 3, c4b = have('armNumb') && stray(runs, duels).length === 0 && tally.armNumb.win.length < 3;
  const c4 = c4a && c4b;
  let blind: { right: number[]; said: string[] } = { right: [], said: ['not asked'] };
  if (answersPath && keyPath && existsSync(answersPath) && existsSync(keyPath)) {
    const key = (JSON.parse(readFileSync(keyPath, 'utf8')) as KeyRow[]).filter((k) => {
      // A key row counts only if its pictures are these runs' pictures.
      const world = runs.find((r) => r.seed === k.seed && r.arm === 'world'), numb = runs.find((r) => r.seed === k.seed && r.arm === 'armNumb');
      const other = k.world === 'a' ? 'b' : 'a';
      // ... and the pictures the agent was given are still those.
      const given = k.dir !== undefined && existsSync(`${k.dir}/a.png`) && existsSync(`${k.dir}/b.png`) && sha(`${k.dir}/a.png`) === k.a && sha(`${k.dir}/b.png`) === k.b;
      return given && world?.trails[k.step]?.sha === k[k.world] && numb?.trails[k.step]?.sha === k[other];
    });
    const answers = lines<Answer>(answersPath);
    blind = gradeBlind(key, answers, SEEDS);
    for (const k of key) for (const x of answers.filter((q) => q.pair === k.pair)) console.log(`BLIND seed ${k.seed} step ${k.step}: the agent chose ${x.choice}, the world was ${k.world}; it said: ${String(x.why).slice(0, 300)}`);
  }
  const c5 = blind.right.length >= 3;
  for (const r of runs.filter((x) => x.arm === 'world' && x.mean.length > 0)) console.log(`end of seed ${r.seed} world, the average outer cell asks: ${words(r.mean, 6)}`);
  console.log(`1 NEW WAYS: two arrivals one after the other on seeds [${tally.world.two.join(', ')}] (3 or more needed): ${c1 ? 'PASS' : 'FAIL'}`);
  console.log(`2 THEY WIN: both of the first two arrivals win on seeds [${tally.world.win.join(', ')}] (3 or more needed): ${c2 ? 'PASS' : 'FAIL'}`);
  console.log(`3 SEEDS DIFFER: average profiles of the worlds apart by ${gw.said || 'no worlds'} (some pair beyond ${NEAR} needed) | of the armNumb dishes by ${gn.said || 'none'}: ${c3 ? 'PASS' : 'FAIL'}`);
  console.log(`4 ARMS: armStill has two arrivals on seeds [${tally.armStill.two.join(', ')}] (1 must fail there: ${c4a ? 'it fails' : have('armStill') ? 'IT DOES NOT FAIL' : 'its four dishes are not whole and ALIVE'}); armNumb has two winning arrivals on seeds [${tally.armNumb.win.join(', ')}] (2 must fail there: ${c4b ? 'it fails' : have('armNumb') ? 'IT DOES NOT FAIL' : 'its four dishes and their duels are not whole and ALIVE'}): ${c4 ? 'PASS' : 'FAIL'}`);
  console.log(`5 BLIND: ${blind.said.join(' | ')} | right on both pairs on seeds [${blind.right.join(', ')}] (3 or more needed): ${c5 ? 'PASS' : 'FAIL'}`);
  console.log(`ALIVE: ${allAlive ? 'every dish printed ALIVE' : 'NOT every dish is ALIVE'}`);
  const met = wrong.length === 0 && c1 && c2 && c3 && c4 && c5 && allAlive;
  const worldsAlive = SEEDS.every((s) => { const r = runs.find((x) => x.seed === s && x.arm === 'world'); return r !== undefined && alive(r); });
  console.log(`BAR (ending A): ${met ? 'MET' : 'NOT MET'}${wrong.length > 0 ? ' (a screen scores nothing)' : ''} | the dish's part of ending B: the world ALIVE on 4 seeds (${worldsAlive ? 'yes' : 'no'}) and an arrival that wins its duel on 1 seed or more (${wrong.length > 0 ? 'not judged on a screen' : oneWins ? 'yes' : 'no'})`);
}

/**
 * The pairs for BLIND: for each seed and trail step, the world's and its armNumb twin's trail pictures as a.png and b.png in a folder with a random
 * name, the order drawn at random here and now. The key (which is the world, and the pictures' hashes) goes to a file that must lie outside `out`.
 */
function blindPairs(runsPath: string, out: string, keyPath: string): void {
  if (resolve(keyPath).startsWith(resolve(out))) throw new Error('the key must lie outside the folder the pairs are in');
  const runs = lines<Run>(runsPath).filter((r) => r.kind === 'run');
  const key: KeyRow[] = [];
  const rand = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
  for (const seed of SEEDS) {
    const world = runs.find((r) => r.seed === seed && r.arm === 'world'), numb = runs.find((r) => r.seed === seed && r.arm === 'armNumb');
    if (!world || !numb) continue;
    for (const step of TRAIL_AT) {
      if (!world.trails[step] || !numb.trails[step]) continue;
      const first = crypto.getRandomValues(new Uint8Array(1))[0] & 1;
      const pair = `pair-${rand()}`;
      mkdirSync(`${out}/${pair}`, { recursive: true });
      // a.png is always written first, so that the order of writing says nothing.
      copyFileSync((first ? numb : world).trails[step].path, `${out}/${pair}/a.png`);
      copyFileSync((first ? world : numb).trails[step].path, `${out}/${pair}/b.png`);
      key.push({ pair, dir: `${out}/${pair}`, seed, step, world: first ? 'b' : 'a', a: (first ? numb : world).trails[step].sha, b: (first ? world : numb).trails[step].sha });
    }
  }
  // The key lists the pairs by their random names, so that its order says nothing either.
  key.sort((p, q) => (p.pair < q.pair ? -1 : 1));
  writeFileSync(keyPath, JSON.stringify(key, null, 1));
  console.log(`${key.length} pairs under ${out}; the key is ${keyPath} (not for the agent that answers)`);
}

if (import.meta.main) {
  const a: Record<string, string> = {};
  for (let i = 0; i < Deno.args.length; i += 2) a[Deno.args[i].replace(/^--/, '')] = Deno.args[i + 1];
  for (const k of Object.keys(a)) if (!['one', 'keep', 'steps', 'stage', 'ov', 'duels', 'seed', 'arm', 'draws', 'first', 'arrival', 'mode', 'blind', 'out', 'key', 'judge', 'todo', 'with', 'answers'].includes(k)) throw new Error(`unknown option --${k}`);
  if (a.judge) judge(a.judge, a.with, a.answers, a.key);
  else if (a.todo) todo(a.todo, a.with);
  else if (a.blind) blindPairs(a.blind, a.out, a.key);
  else if (a.duels) {
    const run = lines<Run>(a.duels).find((r) => r.kind === 'run' && r.seed === Number(a.seed) && r.arm === a.arm);
    if (!run) throw new Error('no such run');
    settle(run.ways, run.readings);
    // --first and --draws name a stretch of draws, so that a duel can be run in parts side by side; the sham is one run and wants them all at once.
    const first = Number(a.first ?? FIRST_DRAW), many = Number(a.draws ?? DRAWS);
    if (!Number.isInteger(first) || !Number.isInteger(many) || first < FIRST_DRAW || many < 1) throw new Error('--first and --draws are whole numbers, the first draw 101 or later');
    if (run.engine !== engine()) throw new Error('the engine is not the one this run was made under');
    const draws = Array.from({ length: many }, (_, i) => first + i);
    for (const y of run.ways) {
      if (y.arrival === undefined || y.arrival > 2 || (a.arrival && Number(a.arrival) !== y.arrival)) continue;
      const modes = (a.mode ?? 'sham,swap,back').split(',');
      if (modes.includes('sham')) for (const d of shams(run, y, draws)) console.log(JSON.stringify(d));
      if (modes.includes('swap')) for (const d of draws) { const got = duelOnce(run, y, 'swap', d); if (got) console.log(JSON.stringify(got)); }
      if (modes.includes('back')) for (const d of draws.filter((x) => x < FIRST_DRAW + BACK_DRAWS)) { const got = duelOnce(run, y, 'back', d); if (got) console.log(JSON.stringify(got)); }
    }
  } else {
    const [seed, arm] = a.one.split(':');
    console.log(JSON.stringify(runOne(Number(seed), arm, Number(a.steps ?? FULL), Number(a.stage ?? 1), JSON.parse(a.ov ?? '{}'), a.keep)));
  }
}
