/**
 * The worker behind /fold/. It owns one FoldWorld, steps it in short time slices (yielding between them so pause,
 * speed and dial messages are seen at once), and posts a compact frame at most about 30 times a second.
 *
 * Back-pressure: at most one frame is ever in flight. The worker posts a frame only after the page has acknowledged
 * the previous one (the page acks after drawing it, and hands the frame's buffer back for reuse), so frames never
 * queue up on a slow page: the world keeps stepping and the page simply sees fewer frames.
 *
 * Frame layout: one ArrayBuffer, slots 0..n-1 of x, y (Float32), next, prev, side (Int32), mat, sideDir (Int8) and
 * genes (n * G bytes), in that order (`frameViews` in live.ts, which the page reads it with).
 */

import { findLoops } from './measure.ts';
import type { FoldWorld } from './model.ts';
import { paint, type PaintMode, type View } from './paint.ts';
import { A, B, G, P, W, type Snapshot } from './types.ts';
import { frameBytes, frameViews } from './live.ts';
import { liveDial, makeWorld, worldSpec } from './worlds.ts';

export type ToWorker =
  | { type: 'start'; world: string; seed: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'step' }
  /** Steps per displayed frame at 30 frames a second; 0 runs as fast as the machine allows. */
  | { type: 'speed'; stepsPerFrame: number }
  /** Rate dials to set on the running world (structural dials need a restart, see `liveDial` in worlds.ts). */
  | { type: 'dials'; params: Record<string, number> }
  /** The page has drawn the last frame of run `run`; `buffer` is a spent frame buffer the worker may reuse. */
  | { type: 'ack'; run: number; buffer?: ArrayBuffer }
  /** Paint the current state with paint.ts at this size and view. */
  | { type: 'still'; width: number; height: number; view: View; mode: PaintMode };

export interface FrameCounts { W: number; A: number; B: number; P: number; food: number; waste: number }

export interface FoldFrame {
  type: 'frame';
  /** Bumped on every start: frames from an older run are dropped by the page. */
  run: number;
  step: number; n: number;
  buffer: ArrayBuffer;
  matter: number; matter0: number;
  counts: FrameCounts;
  /** Bodies: closed wall rings (findLoops), the census's definition of a body. */
  rings: number;
  /** Mean of each of the G bytes over every live wall bead (null when there is no wall). */
  wallBytes: number[] | null;
  events: Record<string, number>;
  /** Lit food-grid cells this step (only when the light comes in patches). */
  lit: Uint8Array | null;
  running: boolean;
  /** Steps per second over the last second of running, measured here. */
  stepsPerSecond: number;
}

export interface WorldInfo {
  type: 'world';
  run: number; id: string; seed: number;
  W: number; H: number; l0: number; cell: number; gw: number; gh: number; G: number;
  /** Every numeric dial the world runs with, after the world's own params. */
  params: Record<string, number>;
  /** The world's own dials copy bytes with mistakes (mut > 0), so bytes can drift between bodies. */
  mutates: boolean;
}

export type FromWorker = FoldFrame | WorldInfo
  | { type: 'still'; run: number; width: number; height: number; rgba: Uint8ClampedArray; step: number }
  | { type: 'error'; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const FRAME_MS = 1000 / 30, SLICE_MS = 12;

let world: FoldWorld | null = null;
/** The made world's own dial values: a live dial may move up to ten times away from these. */
let params0: Record<string, number> = {};
let run = 0, matter0 = 0, running = false, stepsPerFrame = 10;
/** The page has drawn the last frame (or none was sent yet). */
let acked = true;
/** Something changed that the page has not seen. */
let dirty = false;
let lastPost = 0, spare: ArrayBuffer | null = null;
/** Steps owed by the pacing clock. */
let owed = 0, lastSlice = 0;
let rateSteps = 0, rateT0 = 0, rate = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

// A MessageChannel ping yields to the event loop without setTimeout's clamping.
const ping = new MessageChannel();
ping.port1.onmessage = () => loop();
const soon = () => ping.port2.postMessage(0);

function post(msg: FromWorker, transfer: Transferable[] = []): void { scope.postMessage(msg, transfer); }

function sendFrame(): void {
  const w = world!, n = w.hi, bytes = frameBytes(n);
  const buffer = spare && spare.byteLength >= bytes ? spare : new ArrayBuffer(Math.max(bytes, 1024) * 1.25 | 0);
  spare = null;
  const v = frameViews(buffer, n);
  v.x.set(w.x.subarray(0, n)); v.y.set(w.y.subarray(0, n));
  v.next.set(w.next.subarray(0, n)); v.prev.set(w.prev.subarray(0, n)); v.side.set(w.side.subarray(0, n));
  v.mat.set(w.mat.subarray(0, n)); v.sideDir.set(w.sideDir.subarray(0, n)); v.genes.set(w.genes.subarray(0, n * G));
  const counts: FrameCounts = { W: 0, A: 0, B: 0, P: 0, food: 0, waste: 0 };
  const sums = new Float64Array(G), genes = w.genes;
  for (let i = 0; i < n; i++) {
    const m = w.mat[i];
    if (m === W) { counts.W++; for (let g = 0, o = i * G; g < G; g++) sums[g] += genes[o + g]; }
    else if (m === A) counts.A++; else if (m === B) counts.B++; else if (m === P) counts.P++;
  }
  const wallBytes = counts.W ? Array.from(sums, (v) => v / counts.W) : null;
  for (let c = 0; c < w.food.length; c++) { counts.food += w.food[c]; counts.waste += w.waste[c]; }
  const s = w.snapshot();
  const lit = (w.p.lightPatches ?? 0) > 0 && w.p.kLight > 0 ? w.litMask.slice() : null;
  const events: Record<string, number> = {};
  for (const [k, val] of Object.entries(w.events)) if (typeof val === 'number') events[k] = val;
  const frame: FoldFrame = {
    type: 'frame', run, step: w.step, n, buffer, matter: w.matter(), matter0, counts, rings: findLoops(s).length, wallBytes, events, lit,
    running, stepsPerSecond: running ? rate : 0,
  };
  acked = false; dirty = false; lastPost = performance.now();
  post(frame, lit ? [buffer, lit.buffer] : [buffer]);
}

function maybeSend(): void {
  if (!world || !acked || !dirty) return;
  const wait = FRAME_MS - (performance.now() - lastPost);
  if (wait > 0) { if (!running && !timer) timer = setTimeout(() => { timer = null; maybeSend(); }, wait); return; }
  sendFrame();
}

function loop(): void {
  if (!world || !running) return;
  const t0 = performance.now();
  // pacing: stepsPerFrame steps per 1/30 s; never owe more than two frames' worth (no burst after a stall)
  if (stepsPerFrame > 0) {
    owed = Math.min(owed + ((t0 - lastSlice) * stepsPerFrame) / FRAME_MS, 2 * stepsPerFrame);
  }
  lastSlice = t0;
  let done = 0;
  try {
    while ((stepsPerFrame === 0 || owed >= 1) && performance.now() - t0 < SLICE_MS) {
      world.tick(); done++;
      if (stepsPerFrame > 0) owed--;
    }
  } catch (e) {
    running = false; dirty = true;
    post({ type: 'error', message: `The world stopped at step ${world.step}: ${(e as Error).message}` });
    maybeSend();
    return;
  }
  if (done) dirty = true;
  if (done && !ledgerHolds()) { maybeSend(); return; }
  rateSteps += done;
  const now = performance.now();
  if (now - rateT0 >= 1000) { rate = (rateSteps * 1000) / (now - rateT0); rateSteps = 0; rateT0 = now; }
  maybeSend();
  if (stepsPerFrame > 0 && owed < 1) {
    // ahead of the clock: sleep until the next step is owed
    const ms = Math.max(1, ((1 - owed) * FRAME_MS) / stepsPerFrame);
    setTimeout(loop, Math.min(ms, FRAME_MS));
  } else soon();
}

/** Matter is conserved exactly by the rules. If the count ever moves (a dial set outside what the rules can take),
 *  stop and say so; the world must be restarted. */
function ledgerHolds(): boolean {
  if (!world || world.matter() === matter0) return true;
  running = false; dirty = true;
  post({ type: 'error', message: `The matter count changed at step ${world.step} (a dial is outside what the rules allow). The world has stopped: restart it.` });
  return false;
}

function setRunning(on: boolean): void {
  if (on === running) return;
  running = on; dirty = true;
  if (on) { lastSlice = performance.now(); owed = 0; rateSteps = 0; rateT0 = lastSlice; rate = 0; soon(); }
  maybeSend();
}

function start(id: string, seed: number): void {
  const spec = worldSpec(id);
  world = makeWorld(spec.id, seed);
  run++; matter0 = world.matter();
  const params: Record<string, number> = {};
  for (const [k, v] of Object.entries(world.p)) if (typeof v === 'number') params[k] = v;
  params0 = { ...params };
  const w = world;
  post({ type: 'world', run, id: spec.id, seed, W: w.p.W, H: w.p.H, l0: w.p.l0, cell: w.p.cell, gw: w.gw, gh: w.gh, G, params, mutates: Number(spec.params.mut ?? 0) > 0 });
  // a frame of the new world goes out at once, whatever the page still holds of the old one
  acked = true; dirty = true; lastPost = 0;
  maybeSend();
}

function still(width: number, height: number, view: View, mode: PaintMode): void {
  if (!world) return;
  const s: Snapshot = world.snapshot();
  const rgba = paint(s, { width, height, view, mode });
  post({ type: 'still', run, width, height, rgba, step: s.step }, [rgba.buffer]);
}

scope.onmessage = (event: MessageEvent<ToWorker>) => {
  const m = event.data;
  try {
    switch (m.type) {
      case 'start': { const was = running; running = false; start(m.world, m.seed); setRunning(was); break; }
      case 'pause': setRunning(false); break;
      case 'resume': setRunning(true); break;
      case 'step': if (world) { setRunning(false); world.tick(); ledgerHolds(); dirty = true; maybeSend(); } break;
      case 'speed': stepsPerFrame = Math.max(0, Math.floor(m.stepsPerFrame)); owed = 0; break;
      case 'dials':
        // a live dial stays between 0 and ten times the world's own value (at least 1); the matter count is checked after
        // every slice all the same (ledgerHolds), so a value the rules cannot take stops the world instead of running on
        if (world) for (const [k, v] of Object.entries(m.params)) if (liveDial(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= Math.max(1, 10 * Math.abs(params0[k] ?? 0)) && !(k === 'shadeN0' && v <= 0) && !(k === 'shadeFloor' && v > 1) && k in world.p) (world.p as unknown as Record<string, number>)[k] = v;
        break;
      case 'ack': if (m.buffer) spare = m.buffer; if (m.run === run) { acked = true; maybeSend(); } break;
      case 'still': still(m.width, m.height, m.view, m.mode); break;
    }
  } catch (e) {
    post({ type: 'error', message: (e as Error).message });
  }
};
