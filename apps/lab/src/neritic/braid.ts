import type { Body, Mode } from "./model.ts";
import { DAY, key } from "../tidepool/water.ts";
export function distance(
  m: Body,
  round: number,
  arm: Mode,
  t: number,
  seed: number,
) {
  if (m.lobes.length < 2) return 1;
  if (round === 41 && t > 3840) {
    if (arm === "off") return 1;
    if (arm === "clone") return 1 + (key(seed, t, m.id + 72931) & 1);
  }
  if (round === 40 && arm === "clone") return 1;
  if (round === 33 && (t <= 4 * DAY || arm === "clone")) return 1;
  if (round === 32 && (t <= 4 * DAY || arm === "clone" || arm === "redraw"))
    return 1;
  if (round === 31) {
    if (t <= 4 * DAY || arm === "off") return 1;
    if (arm === "clone") return m.fabric!.at(-1)! > 2 ? 2 : 1;
    if (arm === "redraw") return 1 + (key(seed, t, m.id + 72931) & 1);
  }
  return 2;
}

import { cell, type Water } from "../tidepool/water.ts";
import type { Mote } from "../shallows/model.ts";
export type Grain = Mote & { loft?: boolean; density?: number; drift?: number };
export function garden(
  snow: Grain[],
  field: Water,
  arm: Mode,
  t: number,
  seed: number,
) {
  const groups: Grain[][] = [];
  for (const p of snow)
    if (p.source === "bloom") {
      const old = p.density ?? 0;
      p.density = old + field.light[cell(p)] - Math.round(old / 64);
      p.drift = arm === "clone" ? 7 : 7 - Math.round(p.density / 2048);
      if (arm === "redraw") {
        const i = (p.y >> 10) + 4 * Math.min(3, (t - p.born) >> 8);
        (groups[i] ??= []).push(p);
      }
    }
  for (const group of groups)
    if (group)
      for (let j = group.length - 1; j > 0; j--) {
        const other = group[key(seed, t, group[j].id + 3421) % (j + 1)];
        const old = other.drift;
        other.drift = group[j].drift;
        group[j].drift = old;
      }
}

import { clip } from "../tidepool/water.ts";
// The doubled lever arm avoids half-plate rounding on even chains.
export function trim(a: number[], offset = 0, gain = 6) {
  let moment = 0;
  for (let i = 0; i < a.length; i++)
    moment += (2 * i + 1 - a.length) * a[(i + offset) % a.length];
  return clip(-(gain / 2) * moment, -60, 60);
}
export function incline(m: Body, arm: Mode, t: number, seed: number) {
  const a = m.cargo!;
  const offset =
    arm === "redraw" ? key(seed, t >> 6, 13567 + m.id) % a.length : 0;
  let target = trim(a, offset, m.keel);
  if (arm === "clone") {
    m.momentSum = (m.momentSum ?? 0) + target;
    m.momentAge = (m.momentAge ?? 0) + 1;
    target = Math.round(m.momentSum / m.momentAge);
  }
  const prev = m.pitch ?? 0;
  m.pitch = prev + clip(target - prev, -2, 2);
}
