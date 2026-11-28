/**
 * STAND-IN world generator for Soft Roam 3D (/softroam3d/).
 *
 * Clearly labelled temporary stand-in: this is NOT the real integer physics kernel
 * (`packages/softroam3d-ref/src/kernel.ts`). It generates a deterministic miniature 3D aquarium
 * (~400 cells in bonded multi-cell bodies of several kinds, drifting across the torus, plus
 * suspended marine-snow waterFood blobs and floorFood patches) and packs it into the exact
 * `Roam3dRenderSource` contract via `packRenderCells` so the WebGPU renderer and page can be
 * developed and verified independently before swapping in the real kernel worker.
 */

import {
  makeCells,
  makeFields,
  packRenderCells,
  R3_CORE_FIELDS,
  R3_NONE,
  R3_RENDER_STRIDE,
  R3_U,
  roam3dDims,
  roamHash,
  wrapPos,
  type Roam3dCells,
  type Roam3dDims,
  type Roam3dFields,
  type Roam3dGeometry,
} from '@bl/softroam3d-ref';
import type { Roam3dPacked, Roam3dProvider, Roam3dStats } from './provider.ts';

export const DEMO_DEFAULT_GEOMETRY: Roam3dGeometry = {
  size: 128,
  height: 32,
  cap: 4096,
};

const KIND_PLAIN = 0;
const KIND_SHELL = 1;
const KIND_MOUTH = 2;
const KIND_LEAF = 3;

const OFF_FLOOR_Y = 2 * R3_U;

interface DemoBody {
  rootSlot: number;
  slots: number[];
  /** Local offset of each cell relative to the body centre, in units. */
  offsets: [number, number, number][];
  /** Centre position in units (integer-snapped on write). */
  cx: number;
  cy: number;
  cz: number;
  /** Velocity in units per step. */
  vx: number;
  vy: number;
  vz: number;
  /** Vertical home height in units and gentle oscillation parameters. */
  homeY: number;
  phase: number;
  swayAmp: number;
  benthic: boolean;
}

interface FoodBlob {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  peak: number;
  sinkSpeed: number;
  driftX: number;
  driftZ: number;
}

function hashFloat(seed: number, step: number, key: number, ch: number): number {
  return (roamHash(seed, step, key, ch) & 0xffffff) / 0x1000000;
}

function clampInt(v: number, lo: number, hi: number): number {
  const n = Math.round(v) | 0;
  return n < lo ? lo : n > hi ? hi : n;
}

/**
 * Deterministic stand-in `Roam3dProvider` (to be replaced by the real Phase A kernel worker).
 */
export class DemoRoam3dProvider implements Roam3dProvider {
  readonly dims: Roam3dDims;
  private readonly cellState: Roam3dCells;
  private readonly fields: Roam3dFields;
  private readonly packedCells: Int32Array;
  private bodies: DemoBody[] = [];
  private blobs: FoodBlob[] = [];
  private seed = 1;
  private currentStep = 0;

  constructor(geometry: Roam3dGeometry = DEMO_DEFAULT_GEOMETRY) {
    this.dims = roam3dDims(geometry);
    this.cellState = makeCells(R3_CORE_FIELDS, this.dims.cap);
    this.fields = makeFields(this.dims);
    this.packedCells = new Int32Array(this.dims.cap * R3_RENDER_STRIDE);
    this.start(1);
  }

  start(seed: number): void {
    this.seed = seed >>> 0;
    this.currentStep = 0;
    this.bodies = [];
    this.blobs = [];

    for (const key of R3_CORE_FIELDS) {
      this.cellState[key].fill(0);
    }
    this.fields.floorFood.fill(0);
    this.fields.waterFood.fill(0);
    this.fields.scent.fill(0);

    const d = this.dims;
    const bodyCount = Math.min(42, Math.max(8, Math.floor(d.cap / 96)));
    let nextSlot = 0;
    let nextCid = 1;

    for (let b = 0; b < bodyCount; b++) {
      const archetype = b % 4; // 0 swimmer, 1 coral/leaf bush, 2 benthic grazer, 3 pelagic drifter
      const len = archetype === 0 ? 11 : archetype === 1 ? 13 : archetype === 2 ? 9 : 8;
      if (nextSlot + len > d.cap) break;

      const rootSlot = nextSlot;
      const benthic = archetype === 2;
      const coral = archetype === 1;

      // Place a couple of bodies near the x/z wrap seams on purpose so seam handling is exercised immediately.
      let cx = Math.floor(hashFloat(this.seed, 0, b, 1) * d.spanXZ);
      let cz = Math.floor(hashFloat(this.seed, 0, b, 2) * d.spanXZ);
      if (b === 0) cx = d.spanXZ - 2 * R3_U;
      if (b === 1) cz = d.spanXZ - 2 * R3_U;

      let homeY: number;
      if (benthic) {
        homeY = Math.round((0.5 + hashFloat(this.seed, 0, b, 3) * 1.1) * R3_U);
      } else if (coral) {
        homeY = Math.round((1.2 + hashFloat(this.seed, 0, b, 3) * 2.5) * R3_U);
      } else if (archetype === 0) {
        homeY = Math.round((0.28 + hashFloat(this.seed, 0, b, 3) * 0.52) * d.spanY);
      } else {
        homeY = Math.round((0.55 + hashFloat(this.seed, 0, b, 3) * 0.35) * d.spanY);
      }
      homeY = clampInt(homeY, Math.round(R3_U * 0.5), d.spanY - R3_U);

      const heading = hashFloat(this.seed, 0, b, 4) * Math.PI * 2;
      const speed = coral ? 18 : benthic ? 95 : archetype === 0 ? 165 : 70;
      const vx = Math.cos(heading) * speed;
      const vz = Math.sin(heading) * speed;
      const vy = (hashFloat(this.seed, 0, b, 5) - 0.5) * (benthic ? 6 : 24);

      const slots: number[] = [];
      const offsets: [number, number, number][] = [];

      const fwdX = Math.cos(heading);
      const fwdZ = Math.sin(heading);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      const spacing = Math.round(R3_U * 1.08);

      for (let k = 0; k < len; k++) {
        const slot = nextSlot++;
        slots.push(slot);

        let ox = 0;
        let oy = 0;
        let oz = 0;
        let mother = k === 0 ? R3_NONE : slots[k - 1]!;
        let kind = KIND_PLAIN;

        if (archetype === 0) {
          // Pelagic swimmer: mouth at head, plain spine, shell side fins on middle segments.
          if (k < 7) {
            ox = -fwdX * k * spacing;
            oz = -fwdZ * k * spacing;
            oy = Math.sin(k * 0.7) * spacing * 0.35;
            mother = k === 0 ? R3_NONE : slots[k - 1]!;
            kind = k === 0 ? KIND_MOUTH : KIND_PLAIN;
          } else {
            const finIdx = k - 7;
            const spine = 1 + (finIdx >> 1) * 2;
            const side = finIdx % 2 === 0 ? 1 : -1;
            const base = offsets[spine]!;
            ox = base[0] + rightX * side * spacing * 0.95;
            oy = base[1] + spacing * 0.2;
            oz = base[2] + rightZ * side * spacing * 0.95;
            mother = slots[spine]!;
            kind = KIND_SHELL;
          }
        } else if (archetype === 1) {
          // Branching 3D leaf bush rising toward the surface.
          if (k < 5) {
            ox = Math.sin(k * 0.6) * spacing * 0.25;
            oy = k * spacing * 0.95;
            oz = Math.cos(k * 0.6) * spacing * 0.25;
            mother = k === 0 ? R3_NONE : slots[k - 1]!;
            kind = k === 4 ? KIND_LEAF : KIND_PLAIN;
          } else {
            const branch = k - 5;
            const stem = 1 + (branch % 4);
            const ang = (branch * 2.39996) + heading;
            const base = offsets[stem]!;
            ox = base[0] + Math.cos(ang) * spacing * 1.05;
            oy = base[1] + spacing * 0.55;
            oz = base[2] + Math.sin(ang) * spacing * 1.05;
            mother = slots[stem]!;
            kind = KIND_LEAF;
          }
        } else if (archetype === 2) {
          // Armoured benthic grazer hugging the floor.
          if (k < 5) {
            ox = -fwdX * k * spacing;
            oz = -fwdZ * k * spacing;
            oy = 0;
            mother = k === 0 ? R3_NONE : slots[k - 1]!;
            kind = k === 0 ? KIND_MOUTH : KIND_PLAIN;
          } else {
            const flank = k - 5;
            const spine = 1 + (flank >> 1);
            const side = flank % 2 === 0 ? 1 : -1;
            const base = offsets[spine]!;
            ox = base[0] + rightX * side * spacing * 0.95;
            oy = spacing * 0.15;
            oz = base[2] + rightZ * side * spacing * 0.95;
            mother = slots[spine]!;
            kind = KIND_SHELL;
          }
        } else {
          // Upper-water drifter: bell + trailing tendrils.
          if (k === 0) {
            ox = 0; oy = 0; oz = 0;
            mother = R3_NONE;
            kind = KIND_LEAF;
          } else if (k <= 4) {
            const ang = ((k - 1) * Math.PI) / 2 + heading;
            ox = Math.cos(ang) * spacing;
            oy = -spacing * 0.35;
            oz = Math.sin(ang) * spacing;
            mother = slots[0]!;
            kind = k % 2 === 0 ? KIND_SHELL : KIND_PLAIN;
          } else {
            const parent = 1 + ((k - 5) % 3);
            const base = offsets[parent]!;
            ox = base[0] * 1.1;
            oy = base[1] - spacing * 1.05;
            oz = base[2] * 1.1;
            mother = slots[parent]!;
            kind = KIND_MOUTH;
          }
        }

        offsets.push([ox, oy, oz]);
        this.cellState.alive[slot] = 1;
        this.cellState.cid[slot] = nextCid++;
        this.cellState.kind[slot] = kind;
        this.cellState.mother[slot] = mother;
        this.cellState.root[slot] = rootSlot;
        this.cellState.store[slot] = 350 + Math.floor(hashFloat(this.seed, 0, slot, 9) * 950);
      }

      this.bodies.push({
        rootSlot,
        slots,
        offsets,
        cx,
        cy: homeY,
        cz,
        vx,
        vy,
        vz,
        homeY,
        phase: hashFloat(this.seed, 0, b, 6) * Math.PI * 2,
        swayAmp: benthic ? 0.2 * R3_U : 0.7 * R3_U,
        benthic,
      });
    }

    // Seed suspended marine-snow food blobs in the water column.
    const blobCount = 14;
    for (let i = 0; i < blobCount; i++) {
      this.blobs.push({
        x: hashFloat(this.seed, 1, i, 1) * d.cx,
        y: (0.15 + hashFloat(this.seed, 1, i, 2) * 0.8) * d.cy,
        z: hashFloat(this.seed, 1, i, 3) * d.cz,
        rx: 2.5 + hashFloat(this.seed, 1, i, 4) * 5.5,
        ry: 1.5 + hashFloat(this.seed, 1, i, 5) * 3.0,
        rz: 2.5 + hashFloat(this.seed, 1, i, 6) * 5.5,
        peak: 420 + Math.floor(hashFloat(this.seed, 1, i, 7) * 680),
        sinkSpeed: 0.015 + hashFloat(this.seed, 1, i, 8) * 0.035,
        driftX: (hashFloat(this.seed, 1, i, 9) - 0.5) * 0.04,
        driftZ: (hashFloat(this.seed, 1, i, 10) - 0.5) * 0.04,
      });
    }

    this.syncPositions();
    this.rebuildFields();
  }

  step(n: number): void {
    const steps = Math.max(0, Math.floor(n));
    if (steps === 0) return;
    const d = this.dims;

    for (let s = 0; s < steps; s++) {
      this.currentStep++;
      const t = this.currentStep * 0.04;

      for (const body of this.bodies) {
        body.cx = wrapPos(Math.round(body.cx + body.vx), d.spanXZ);
        body.cz = wrapPos(Math.round(body.cz + body.vz), d.spanXZ);
        const targetY = body.homeY + Math.sin(t + body.phase) * body.swayAmp;
        body.cy = clampInt(body.cy + (targetY - body.cy) * 0.08 + body.vy * 0.15, Math.round(R3_U * 0.45), d.spanY - R3_U);
        // Gentle curved steering so bodies arc through the tank.
        const turn = 0.008 * Math.sin(t * 0.35 + body.phase);
        const ct = Math.cos(turn);
        const st = Math.sin(turn);
        const nvx = body.vx * ct - body.vz * st;
        const nvz = body.vx * st + body.vz * ct;
        body.vx = nvx;
        body.vz = nvz;
      }

      for (const blob of this.blobs) {
        blob.x = (blob.x + blob.driftX + d.cx) % d.cx;
        blob.z = (blob.z + blob.driftZ + d.cz) % d.cz;
        blob.y -= blob.sinkSpeed;
        if (blob.y < -1.5) blob.y = d.cy + 0.5;
      }
    }

    this.syncPositions();
    this.rebuildFields();
  }

  private syncPositions(): void {
    const d = this.dims;
    const t = this.currentStep * 0.09;
    const marginY = Math.round(R3_U * 0.45);
    const maxY = d.spanY - Math.round(R3_U * 0.45);

    for (const body of this.bodies) {
      for (let k = 0; k < body.slots.length; k++) {
        const slot = body.slots[k]!;
        const off = body.offsets[k]!;
        const wiggle = k === 0 ? 0 : Math.sin(t + body.phase + k * 0.65) * (body.benthic ? 60 : 120);
        const x = wrapPos(Math.round(body.cx + off[0] + wiggle), d.spanXZ);
        const y = clampInt(body.cy + off[1] + wiggle * 0.35, marginY, maxY);
        const z = wrapPos(Math.round(body.cz + off[2] - wiggle * 0.5), d.spanXZ);
        this.cellState.x[slot] = x;
        this.cellState.y[slot] = y;
        this.cellState.z[slot] = z;
        // Gently pulse store so cell brightness shimmers subtly.
        const baseStore = 420 + ((slot * 137) % 780);
        this.cellState.store[slot] = Math.max(120, Math.round(baseStore + Math.sin(t * 0.5 + k) * 180));
      }
    }
  }

  private rebuildFields(): void {
    const d = this.dims;
    const water = this.fields.waterFood;
    const floor = this.fields.floorFood;
    water.fill(0);
    floor.fill(0);

    // Paint suspended waterFood blobs onto the 2-tile coarse voxel grid.
    for (const blob of this.blobs) {
      const rxi = Math.ceil(blob.rx * 1.5);
      const ryi = Math.ceil(blob.ry * 1.5);
      const rzi = Math.ceil(blob.rz * 1.5);
      const bx = Math.floor(blob.x);
      const by = Math.floor(blob.y);
      const bz = Math.floor(blob.z);
      for (let dy = -ryi; dy <= ryi; dy++) {
        const vy = by + dy;
        if (vy < 0 || vy >= d.cy) continue;
        const ny = (vy + 0.5 - blob.y) / blob.ry;
        const ny2 = ny * ny;
        if (ny2 > 2.25) continue;
        for (let dz = -rzi; dz <= rzi; dz++) {
          const vz = (bz + dz + d.cz * 4) & (d.cz - 1);
          const nz = (dz + 0.5 - (blob.z - bz)) / blob.rz;
          const nyz = ny2 + nz * nz;
          if (nyz > 2.25) continue;
          for (let dx = -rxi; dx <= rxi; dx++) {
            const vx = (bx + dx + d.cx * 4) & (d.cx - 1);
            const nx = (dx + 0.5 - (blob.x - bx)) / blob.rx;
            const r2 = nyz + nx * nx;
            if (r2 > 2.25) continue;
            const amt = Math.floor(blob.peak * Math.exp(-r2 * 1.6));
            if (amt > 0) {
              const idx = (vy * d.cz + vz) * d.cx + vx;
              water[idx] = (water[idx]! + amt) >>> 0;
            }
          }
        }
      }
    }

    // Paint soft benthic detritus patches onto the floorFood grid (1-tile resolution).
    const patchCount = 18;
    const drift = this.currentStep * 0.015;
    for (let p = 0; p < patchCount; p++) {
      const px = (hashFloat(this.seed, 2, p, 1) * d.size + Math.sin(drift + p) * 1.5 + d.size) % d.size;
      const pz = (hashFloat(this.seed, 2, p, 2) * d.size + Math.cos(drift + p * 0.7) * 1.5 + d.size) % d.size;
      const rad = 4 + hashFloat(this.seed, 2, p, 3) * 9;
      const peak = 260 + Math.floor(hashFloat(this.seed, 2, p, 4) * 520);
      const ri = Math.ceil(rad * 1.6);
      const cx = Math.floor(px);
      const cz = Math.floor(pz);
      for (let dz = -ri; dz <= ri; dz++) {
        const tz = (cz + dz + d.size * 4) & (d.size - 1);
        const nz = (dz + 0.5 - (pz - cz)) / rad;
        const nz2 = nz * nz;
        if (nz2 > 2.5) continue;
        for (let dx = -ri; dx <= ri; dx++) {
          const tx = (cx + dx + d.size * 4) & (d.size - 1);
          const nx = (dx + 0.5 - (px - cx)) / rad;
          const r2 = nz2 + nx * nx;
          if (r2 > 2.5) continue;
          const amt = Math.floor(peak * Math.exp(-r2 * 1.5));
          if (amt > 0) {
            const idx = tz * d.size + tx;
            floor[idx] = (floor[idx]! + amt) >>> 0;
          }
        }
      }
    }
  }

  pack(): Roam3dPacked {
    packRenderCells(this.cellState, this.dims.cap, this.packedCells);

    let liveCells = 0;
    let offFloor = 0;
    const roots = new Set<number>();
    for (let i = 0; i < this.dims.cap; i++) {
      if (this.cellState.alive[i] === 0) continue;
      liveCells++;
      if (this.cellState.y[i]! > OFF_FLOOR_Y) offFloor++;
      roots.add(this.cellState.root[i]!);
    }

    const stats: Roam3dStats = {
      step: this.currentStep,
      liveCells,
      bodies: roots.size,
      offFloorShare: liveCells > 0 ? offFloor / liveCells : 0,
    };

    return {
      cells: this.packedCells,
      floorFood: this.fields.floorFood,
      waterFood: this.fields.waterFood,
      stats,
    };
  }
}

export function createDemoProvider(geometry: Roam3dGeometry = DEMO_DEFAULT_GEOMETRY): Roam3dProvider {
  return new DemoRoam3dProvider(geometry);
}
