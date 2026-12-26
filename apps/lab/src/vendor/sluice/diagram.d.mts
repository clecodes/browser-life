// Types for diagram.mjs, which the Sluice repository does not ship yet. Written here; only what the site uses.
import type { Program } from "./sluice.mjs";
export interface SceneNode { i: number; id: string; type: string; mode: string; label: string; x: number; y: number }
export interface SceneFlow { i: number; id: string; label: string; x: number; y: number; labelWidth: number }
export interface SceneLine { kind: string; i?: number; id?: string; d: string }
export interface SceneGroup { label: string; x: number; y: number; width: number; height: number }
export interface Scene { width: number; height: number; groups: SceneGroup[]; nodes: SceneNode[]; lines: SceneLine[]; flows: SceneFlow[] }
export const SHAPE: Record<string, { w: number; h: number }>;
export function flowLabel(flow: unknown): string;
export function scene(dagre: unknown, program: Program, direction: "LR" | "TB"): Scene;
export function fmt(value: number | "inf" | "-inf"): string;
