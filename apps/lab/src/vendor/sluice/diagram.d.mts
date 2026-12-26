import type { NodeType, Program, Quantity } from './sluice.mjs';

/** x and y are the centre of the node's shape. */
export interface SceneNode { i: number; id: string; type: NodeType; mode: 'auto' | 'passive' | 'interactive' | 'start'; label: string; x: number; y: number }
/** Where a flow's label goes: x and y are its centre. */
export interface SceneFlow { i: number; id: string; label: string; x: number; y: number; labelWidth: number }
/** `d` is the path of an SVG line. Only a flow has `i` and `id`. */
export type SceneLine = { kind: 'flow'; i: number; id: string; d: string } | { kind: 'trigger' | 'dep'; i?: undefined; id?: undefined; d: string };
/** x and y are the top left corner. */
export interface SceneGroup { label: string; x: number; y: number; width: number; height: number }
export interface Scene { width: number; height: number; groups: SceneGroup[]; nodes: SceneNode[]; lines: SceneLine[]; flows: SceneFlow[] }

export const SHAPE: Readonly<Record<NodeType, { w: number; h: number }>>;
/** The text drawn on a flow: its label, or else its rate. */
export function flowLabel(flow: { label: string; hasRate: boolean; rateSrc: string }): string;
/** The part of dagre that is used: pass the default export of `@dagrejs/dagre`. */
export interface Dagre { graphlib: { Graph: new (options?: any) => any }; layout: (graph: any) => unknown }
export function scene(dagre: Dagre, program: Program, direction: 'LR' | 'TB'): Scene;
export function fmt(value: Quantity): string;
declare const diagram: { SHAPE: typeof SHAPE; flowLabel: typeof flowLabel; scene: typeof scene; fmt: typeof fmt };
export default diagram;
