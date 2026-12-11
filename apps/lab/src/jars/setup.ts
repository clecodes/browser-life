/**
 * Jar Works probes (docs/builder-game-plan-2026-12-10.md): the jars and the layouts the /jars/ page offers. Every jar is
 * the tank with the page's default size rules (engulf and sheltered wear).
 * - `rich`: the page's default food, eight feeding grounds.
 * - `lean`: snow anywhere, half as often. A harder place to make a living.
 * - `outlet`: the kernel's own snow all but off (one patch every million steps); the food comes from an outlet the
 *   player places (`pourOutlet`), at the lean jar's rate.
 * - `empty`: an outlet jar with no founders. Life only gets there through a pipe.
 */

import { foundRoam3d, roam3dWorldPreset, type Roam3dConfig, type Roam3dWorld } from '@bl/softroam3d-ref';
import { roam3dPageConfig } from '../softroam3d/worker-protocol.ts';

export type JarKind = 'rich' | 'lean' | 'outlet' | 'empty';

export const jarHasOutlet = (kind: JarKind): boolean => kind === 'outlet' || kind === 'empty';

export function jarConfig(kind: JarKind, seed: number): Roam3dConfig {
  if (kind === 'rich') return roam3dPageConfig('tank', seed, false, 'both', 'grounds');
  const cfg = roam3dPageConfig('tank', seed, false, 'both', 'everywhere');
  if (kind === 'lean') return { ...cfg, patchEvery: cfg.patchEvery * 2 };
  return { ...cfg, patchEvery: 1_000_000, startPatches: kind === 'empty' ? 0 : cfg.startPatches };
}

export function foundJar(kind: JarKind, seed: number): Roam3dWorld {
  return foundRoam3d(jarConfig(kind, seed), { founders: kind === 'empty' ? 0 : roam3dWorldPreset('tank').founders });
}

/** What an outlet pours and how often: the lean jar's snow (the tank's patch, every 12 steps). */
export const OUTLET_AMOUNT = 3000;
export const OUTLET_EVERY = 12;

/** Each pipe crossed adds this to a family, so arrivals and their descendants can be told from residents. */
export const ARRIVAL_FAMILY = 100;

export type JarLayoutId = 'two' | 'outlet' | 'three';

export interface JarSpec {
  kind: JarKind;
  name: string;
  /** What is different about this jar, in a few words. */
  note: string;
  seed: number;
}

/** A layout: its jars in order, with a pipe from each jar to the next. */
export const JAR_LAYOUTS: Record<JarLayoutId, { title: string; lede: string; jars: JarSpec[] }> = {
  two: {
    title: 'Two jars, one pipe',
    lede: 'Each jar is sealed: its matter never changes. The pipe carries only heredity. A body taken from the band in the top jar dissolves back into that jar, and one cell with its genes and growth plan is founded in the next jar, paid for by that jar.',
    jars: [
      { kind: 'rich', name: 'Jar A · rich', note: 'eight feeding grounds', seed: 3 },
      { kind: 'lean', name: 'Jar B · lean', note: 'snow anywhere, half as often', seed: 4 },
    ],
  },
  outlet: {
    title: 'One jar, one outlet',
    lede: 'This jar gets no snow of its own. All its food pours from the outlet, a curtain running front to back through the jar. Drag the outlet to move where, and how deep, the food comes in.',
    jars: [{ kind: 'outlet', name: 'Jar · fed by its outlet', note: 'the lean jar’s amount of food, where you put it', seed: 9 }],
  },
  three: {
    title: 'Three jars, two pipes',
    lede: 'Three sealed jars in a row. Pipes carry heredity from each jar to the next. The last jar starts with no life at all: whatever lives there crossed a pipe you opened, and eats where you put its outlet.',
    jars: [
      { kind: 'rich', name: 'Jar A · rich', note: 'eight feeding grounds', seed: 3 },
      { kind: 'lean', name: 'Jar B · lean', note: 'snow anywhere, half as often', seed: 4 },
      { kind: 'empty', name: 'Jar C · empty', note: 'no life of its own, fed by its outlet', seed: 5 },
    ],
  },
};
