/**
 * Observers for the growable-network Reef. Pure: none of them changes world state.
 *
 * The matter, body, niche and digest observers are the frozen ones from `../reef/observe.ts`, called unchanged.
 * They read only public fields that the sandbox world shares with the frozen world, so the cast below is the
 * whole adapter.
 */

import type { ReefWorld } from '../reef/model.ts';
import {
  type BodySummary,
  type MatterReport,
  type NicheReport,
  observeBodies as frozenBodies,
  observeDigest as frozenDigest,
  observeMatter as frozenMatter,
  observeNiches as frozenNiches,
} from '../reef/observe.ts';
import { HID_MAX, type Net, type ReefCell, type ReefGrowWorld } from './model.ts';

const asFrozen = (world: ReefGrowWorld): ReefWorld => world as unknown as ReefWorld;

export const observeMatter = (world: ReefGrowWorld): MatterReport => frozenMatter(asFrozen(world));
export const observeBodies = (world: ReefGrowWorld): BodySummary => frozenBodies(asFrozen(world));
export const observeNiches = (world: ReefGrowWorld): NicheReport => frozenNiches(asFrozen(world));
export const observeDigest = (world: ReefGrowWorld): string => frozenDigest(asFrozen(world));

export interface HiddenReport {
  cells: number;
  /** Mean hidden units per cell in the expressed network. */
  meanHid: number;
  minHid: number;
  maxHid: number;
  /** Cells by hidden-unit count, index = count (0..HID_MAX). */
  histHid: number[];
  /** The same for the shadow network (zeros when the world has none). */
  meanShadowHid: number;
  histShadowHid: number[];
  /** Mean divisions between a living cell and its seeded founder. */
  meanGen: number;
  /** Mean number of founder families (of six) with at least one unit in the expressed network. */
  meanFamilies: number;
}

function familiesPresent(family: Uint8Array): number {
  let mask = 0;
  for (let h = 0; h < family.length; h++) mask |= 1 << family[h];
  let n = 0;
  for (let f = 0; f < 6; f++) if (mask & (1 << f)) n++;
  return n;
}

export function observeHidden(world: ReefGrowWorld): HiddenReport {
  const n = world.cells.length;
  const histHid = new Array<number>(HID_MAX + 1).fill(0);
  const histShadowHid = new Array<number>(HID_MAX + 1).fill(0);
  let sum = 0;
  let sumShadow = 0;
  let sumGen = 0;
  let sumFam = 0;
  let minHid = n > 0 ? HID_MAX : 0;
  let maxHid = 0;
  for (let i = 0; i < n; i++) {
    const c = world.cells[i];
    sum += c.nHid;
    histHid[c.nHid]++;
    if (c.nHid < minHid) minHid = c.nHid;
    if (c.nHid > maxHid) maxHid = c.nHid;
    if (c.shadow) {
      sumShadow += c.shadow.nHid;
      histShadowHid[c.shadow.nHid]++;
    }
    sumGen += c.gen;
    sumFam += familiesPresent(c.family);
  }
  const d = n > 0 ? n : 1;
  return {
    cells: n,
    meanHid: sum / d,
    minHid,
    maxHid,
    histHid,
    meanShadowHid: sumShadow / d,
    histShadowHid,
    meanGen: sumGen / d,
    meanFamilies: sumFam / d,
  };
}

/** The expressed network of a cell, copied. */
export function netOf(cell: ReefCell): Net {
  return { nHid: cell.nHid, genome: new Int8Array(cell.genome), family: new Uint8Array(cell.family) };
}

/**
 * Every number the frozen kernel's dynamics read or write, as one flat list, so two worlds can be compared
 * exactly (not through a 32-bit digest). Works on the frozen world and the sandbox world alike, including the
 * private PRNG state. Sandbox-only fields (hidden count, shadow, gen, kids, strain) are left out on purpose.
 */
export function fullState(world: ReefWorld | ReefGrowWorld): number[] {
  // deno-lint-ignore no-explicit-any
  const w = world as any;
  const out: number[] = [
    w.stepCount,
    w.nextCellId,
    w.nextLineageId,
    w.totalDivisions,
    w.totalDeaths,
    w.totalBondsBroken,
    w.totalBites,
    w.totalMassGrazed,
    w.initialMatter,
    w.rng.state,
    w.cells.length,
    w.bonds.length,
  ];
  for (let i = 0; i < w.nut.length; i++) out.push(w.nut[i], w.det[i], w.lightGrid[i]);
  for (const c of w.cells) {
    out.push(
      c.id, c.lineageId, c.founderId, c.age, c.x, c.y, c.vx, c.vy, c.theta, c.omega, c.mass, c.nut, c.energy,
      c.light, c.pigment, c.armor, c.digest, c.anchor, c.contract, c.bondKeep, c.divAngle, c.morph0, c.morph1,
      c.morph0Target, c.morph1Target, c.bondCount, c.dead ? 1 : 0, c.photoEarned, c.detEarned, c.grazeEarned,
      c.genome.length,
    );
    for (let k = 0; k < c.genome.length; k++) out.push(c.genome[k]);
  }
  for (const b of w.bonds) out.push(b.a.id, b.b.id, b.restLen, b.phiA, b.phiB, b.age);
  return out;
}

/** Index of the first difference between two state lists, or -1 when they are identical (NaN equals NaN, +0 differs from -0). */
export function firstDifference(a: readonly number[], b: readonly number[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (!Object.is(a[i], b[i])) return i;
  return a.length === b.length ? -1 : n;
}
