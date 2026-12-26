/** A model in the JSON interchange format. See docs/spec.md. */
export interface Model {
  sluice: string;
  name?: string;
  step?: string;
  params?: { id: string; value: number; min?: number; max?: number; label?: string }[];
  nodes: { id: string; type: NodeType; label?: string; unit?: string; [option: string]: unknown }[];
  flows?: { from: string; to: string; id?: string; label?: string; [option: string]: unknown }[];
  bindings?: { node: string; key: string }[];
  [field: string]: unknown;
}
export type NodeType = 'source' | 'pool' | 'drain' | 'converter' | 'gate' | 'delay' | 'queue' | 'register';

/** A compiled model. Its fields are the engine's own. */
export interface Program { readonly model: Model; readonly [field: string]: unknown }
/** A running model. `step` and `observe` change it in place. */
export interface State { step: number; ended: string | null; [field: string]: unknown }

/** A number, or the text JSON uses for infinity. */
export type Quantity = number | 'inf' | '-inf';
export interface NodeView {
  value: Quantity; in: Quantity; out: Quantity; fired: boolean;
  cap?: Quantity; waiting?: Quantity; busy?: Quantity; workers?: Quantity;
}
export interface View {
  step: number;
  ended: string | null;
  params: Record<string, Quantity>;
  nodes: Record<string, NodeView>;
  flows: Record<string, Quantity>;
  errors: Record<string, { predicted: Quantity; observed: Quantity; error: Quantity }>;
}
export type Report = Record<string, { predicted: number; observed: number; error: number }>;
export interface ParseError { message: string; line?: number; col?: number }
export interface Options { seed?: number; params?: Record<string, number> }
export interface Band { p10: number[]; p50: number[]; p90: number[]; mean: number[] }

export const VERSION: string;
export function parse(text: string): { model: Model; errors: ParseError[] };
export function print(model: Model): string;
export function compile(model: Model): { program: Program | null; errors: string[] };
export function load(text: string): { model: Model; program: Program | null; errors: ParseError[] };
export function init(program: Program, options?: Options): State;
export function clone(state: State): State;
export function step(program: Program, state: State, clicks?: string[]): State;
export function read(program: Program, state: State): Record<string, number>;
export function view(program: Program, state: State, errors?: Report): View;
export function observe(program: Program, state: State, measured: Record<string, number>): Report;
export function held(program: Program, state: State): number;
export function run(program: Program, options?: Options & { steps?: number; ids?: string[] }): {
  steps: number; ids: string[]; series: Record<string, number[]>; ended: string | null; state: State;
};
export function monteCarlo(program: Program, options?: Options & { steps?: number; runs?: number; ids?: string[] }): {
  ids: string[]; steps: number; runs: number; bands: Record<string, Band>; endings: Record<string, number>; completed: number;
};
declare const sluice: {
  VERSION: typeof VERSION; parse: typeof parse; print: typeof print; compile: typeof compile; load: typeof load; init: typeof init;
  clone: typeof clone; step: typeof step; read: typeof read; view: typeof view; observe: typeof observe; held: typeof held;
  run: typeof run; monteCarlo: typeof monteCarlo;
};
export default sluice;
