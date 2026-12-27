/**
 * Jar Works probes: the worker behind /jars/. It owns a row of CPU jars, steps them together, runs a pipe from each jar
 * to the next (`tapBodies`, `inlet`) and pours each outlet jar's food where the player put its outlet (`pourOutlet`).
 * A dev probe: nothing is saved and every start founds the jars again.
 */

import type { Roam3dWorld } from '@bl/softroam3d-ref';
import { inlet, JAR_TILE, pourOutlet, tapBodies } from './pipe.ts';
import { ARRIVAL_FAMILY, foundJar, jarHasOutlet, OUTLET_AMOUNT, OUTLET_EVERY, REFUGE_EDGE, refugeMask, type JarKind } from './setup.ts';

export type ToWorker =
  | { type: 'start'; jars: { kind: JarKind; seed: number; refuge?: boolean }[]; pipes: boolean }
  /** Where jar `jar`'s refuge ends, in tiles from the left wall. */
  | { type: 'refuge'; jar: number; edge: number }
  /** The depth band jar `jar`'s pipe takes from, in tiles from the floor. */
  | { type: 'band'; jar: number; lo: number; hi: number }
  /** Where jar `jar`'s outlet is, in tiles. */
  | { type: 'outlet'; jar: number; x: number; y: number }
  /** The pipe out of jar `jar`. */
  | { type: 'pipe'; jar: number; open: boolean }
  | { type: 'rate'; max: number }
  | { type: 'speed'; stepsPerTick: number }
  | { type: 'pause'; paused: boolean };

export interface JarFrame {
  /** Per live cell: x, y, z in units, then family. */
  cells: Int32Array;
  /** Food in the water summed along z, fx by fy, row 0 at the floor. */
  food: Uint32Array;
  fx: number;
  fy: number;
  spanXZ: number;
  spanY: number;
  count: number;
  bodies: number;
  largest: number;
  matter: number;
  residual: number;
  /** Where the matter is: in the water, on the floor, in cells, waiting in the reservoir. */
  waterFood: number;
  floorFood: number;
  held: number;
  reservoir: number;
  /** Cells whose family crossed one pipe, and two. */
  crossedOne: number;
  crossedTwo: number;
  /** The pipe out of this jar, so far: bodies taken, arrivals founded in the next jar, arrivals turned away. */
  sent: number;
  founded: number;
  refused: number;
}

export interface Frame {
  type: 'frame';
  step: number;
  jars: JarFrame[];
  /** Since the last frame: [jar, x, y] in units for each body that left a jar and each arrival that landed in one. */
  left: number[];
  landed: number[];
  stepsPerSecond: number;
}

const scope = self as unknown as DedicatedWorkerGlobalScope;
const PIPE_EVERY = 100;

interface Jar {
  world: Roam3dWorld;
  kind: JarKind;
  band: { lo: number; hi: number };
  outlet: { x: number; y: number };
  open: boolean;
  sent: number;
  founded: number;
  refused: number;
}

let jars: Jar[] = [];
let max = 2;
let stepsPerTick = 2;
let paused = false;
let left: number[] = [];
let landed: number[] = [];
let rate = 0;
let generation = 0;
let pipesOn = true;
// What the page asked for before or between starts, kept so a restart does not lose it.
const bands = new Map<number, { lo: number; hi: number }>();
const outlets = new Map<number, { x: number; y: number }>();
const pipes = new Map<number, boolean>();
const edges = new Map<number, number>();

function jarFrame(j: Jar): JarFrame {
  const w = j.world;
  const c = w.cells;
  const d = w.dims;
  const cs = w.census();
  const out = new Int32Array(cs.cells * 4);
  let n = 0, crossedOne = 0, crossedTwo = 0;
  for (let s = 0; s < d.cap; s++) {
    if (!c.alive[s]) continue;
    out[n++] = c.x[s]; out[n++] = c.y[s]; out[n++] = c.z[s]; out[n++] = c.fam[s];
    if (c.fam[s] > 2 * ARRIVAL_FAMILY) crossedTwo++;
    else if (c.fam[s] > ARRIVAL_FAMILY) crossedOne++;
  }
  const food = new Uint32Array(d.fx * d.fy);
  const wf = w.fields.waterFood;
  // Field voxels are laid out y, then z, then x (layout.ts `fieldIndex`); summing over z gives the side view.
  for (let y = 0; y < d.fy; y++) for (let z = 0; z < d.fz; z++) {
    const base = (y * d.fz + z) * d.fx;
    for (let x = 0; x < d.fx; x++) food[y * d.fx + x] += wf[base + x];
  }
  return {
    cells: out, food, fx: d.fx, fy: d.fy, spanXZ: d.spanXZ, spanY: d.spanY, count: cs.cells, bodies: cs.bodies, largest: cs.largest,
    matter: w.params.matter, residual: cs.residual, waterFood: cs.waterFood, floorFood: cs.floorFood, held: cs.held, reservoir: cs.reservoir,
    crossedOne, crossedTwo, sent: j.sent, founded: j.founded, refused: j.refused,
  };
}

function post(): void {
  if (jars.length === 0) return;
  const frames = jars.map(jarFrame);
  const msg: Frame = { type: 'frame', step: jars[0].world.step, jars: frames, left, landed, stepsPerSecond: rate };
  left = [];
  landed = [];
  scope.postMessage(msg, frames.flatMap((f) => [f.cells.buffer, f.food.buffer]));
}

/** Every pipe, last one first, so a body cannot cross two pipes in one go. */
function runPipes(): void {
  for (let i = jars.length - 2; i >= 0; i--) {
    const from = jars[i], to = jars[i + 1];
    if (!from.open) continue;
    const out = tapBodies(from.world, { yLo: from.band.lo * JAR_TILE, yHi: from.band.hi * JAR_TILE, max });
    for (const [k, p] of out.entries()) {
      from.sent++;
      left.push(i, p.x, p.y);
      const slot = inlet(to.world, p, { familyOffset: ARRIVAL_FAMILY, salt: k });
      if (slot >= 0) {
        from.founded++;
        landed.push(i + 1, to.world.cells.x[slot], to.world.cells.y[slot]);
      } else from.refused++;
    }
  }
}

function stepAll(): void {
  for (const j of jars) {
    j.world.stepOnce();
    if (jarHasOutlet(j.kind) && j.world.step % OUTLET_EVERY === 0) pourOutlet(j.world, j.outlet.x * JAR_TILE, j.outlet.y * JAR_TILE, OUTLET_AMOUNT);
  }
  if (pipesOn && jars[0].world.step % PIPE_EVERY === 0) runPipes();
}

function tick(gen: number): void {
  if (gen !== generation) return;
  if (jars.length > 0 && !paused) {
    const t0 = performance.now();
    for (let i = 0; i < stepsPerTick; i++) stepAll();
    const dt = performance.now() - t0;
    if (dt > 0) rate = rate * 0.9 + ((stepsPerTick * 1000) / dt) * 0.1;
  }
  post();
  setTimeout(() => tick(gen), paused ? 100 : 0);
}

scope.onmessage = (event: MessageEvent<ToWorker>) => {
  const m = event.data;
  if (m.type === 'start') {
    generation++;
    jars = m.jars.map((spec, i) => ({
      world: foundJar(spec.kind, spec.seed), kind: spec.kind,
      band: bands.get(i) ?? { lo: 20, hi: 28 }, outlet: outlets.get(i) ?? { x: 64, y: 24 }, open: pipes.get(i) ?? true,
      sent: 0, founded: 0, refused: 0,
    }));
    pipesOn = m.pipes;
    for (const [i, spec] of m.jars.entries()) if (spec.refuge) jars[i].world.refuge = refugeMask(jars[i].world, edges.get(i) ?? REFUGE_EDGE);
    left = [];
    landed = [];
    tick(generation);
  } else if (m.type === 'band') {
    bands.set(m.jar, { lo: m.lo, hi: m.hi });
    if (jars[m.jar]) jars[m.jar].band = { lo: m.lo, hi: m.hi };
  } else if (m.type === 'outlet') {
    outlets.set(m.jar, { x: m.x, y: m.y });
    if (jars[m.jar]) jars[m.jar].outlet = { x: m.x, y: m.y };
  } else if (m.type === 'pipe') {
    pipes.set(m.jar, m.open);
    if (jars[m.jar]) jars[m.jar].open = m.open;
  } else if (m.type === 'refuge') {
    edges.set(m.jar, m.edge);
    const w = jars[m.jar]?.world;
    if (w && w.refuge !== null) w.refuge = refugeMask(w, m.edge);
  } else if (m.type === 'rate') max = m.max;
  else if (m.type === 'speed') stepsPerTick = m.stepsPerTick;
  else if (m.type === 'pause') paused = m.paused;
};
