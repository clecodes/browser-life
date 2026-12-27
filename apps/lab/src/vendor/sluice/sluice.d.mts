/** A model in the JSON interchange format. See docs/spec.md. */
export interface Model {
  sluice?: string;
  name?: string;
  step?: string;
  params?: Param[];
  nodes: { id: string; type: NodeType; label?: string; unit?: string; [option: string]: unknown }[];
  flows?: { from: string; to: string; id?: string; label?: string; [option: string]: unknown }[];
  triggers?: { from: string; to: string; when?: string }[];
  /** `when` is text. The label, or else `when`, is what `ended` holds. */
  ends?: { when: string; label?: string }[];
  groups?: { label: string; members: string[] }[];
  plots?: string[];
  bindings?: { node: string; key: string }[];
  [field: string]: unknown;
}
/** `min` and `max` are the range a slider would offer. The engine does not apply them. */
export interface Param { id: string; value: number; min?: number; max?: number; label?: string }
export type NodeType = 'source' | 'pool' | 'drain' | 'converter' | 'gate' | 'delay' | 'queue' | 'register';

/** A node of a compiled model. `label` is its id where the model gives none. Fields not listed are the engine's own. */
export interface ProgramNode {
  readonly i: number; readonly id: string; readonly type: NodeType; readonly label: string; readonly unit: string;
  readonly mode: 'auto' | 'passive' | 'interactive' | 'start';
  readonly [field: string]: unknown;
}
/** A flow of a compiled model. `from` and `to` are positions in `nodes`; `id` is the key of the flow in a view. */
export interface ProgramFlow {
  readonly i: number; readonly id: string; readonly from: number; readonly to: number;
  /** The label the model gives, or an empty text. `rateSrc` is the rate as written, if `hasRate`. */
  readonly label: string; readonly hasRate: boolean; readonly rateSrc: string;
  readonly [field: string]: unknown;
}
/** A compiled model. Fields not listed are the engine's own. */
export interface Program {
  readonly model: Model;
  readonly nodes: readonly ProgramNode[];
  readonly flows: readonly ProgramFlow[];
  /** The value the model declares for each parameter. */
  readonly params: Readonly<Record<string, number>>;
  /** Positions in `nodes` of what a chart shows. */
  readonly plots: readonly number[];
  /** Position in `nodes` by id. */
  readonly nodeIx: ReadonlyMap<string, number>;
  readonly triggers: readonly object[];
  /** What the dashed lines of a drawing show: which node an expression reads. */
  readonly deps: readonly object[];
  readonly [field: string]: unknown;
}
/** A running model. `step`, `setParam` and `observe` change it in place. Read it through `view`. */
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
/** `clicks` gives the ids of the interactive nodes fired by hand at a step, counted from 0. */
export interface RunOptions extends Options { steps?: number; ids?: string[]; clicks?: (step: number) => string[] | undefined }
export interface Band { p10: number[]; p50: number[]; p90: number[]; mean: number[] }

export const VERSION: string;
export const NODE_TYPES: readonly NodeType[];
export function parse(text: string): { model: Model; errors: ParseError[] };
export function print(model: Model): string;
export function compile(model: Model): { program: Program | null; errors: string[] };
export function load(text: string): { model: Model; program: Program | null; errors: ParseError[] };
export function init(program: Program, options?: Options): State;
export function clone(state: State): State;
export function step(program: Program, state: State, clicks?: string[]): State;
/** Changes a parameter for the steps that follow. Throws for a name the model does not declare and for NaN. */
export function setParam(program: Program, state: State, id: string, value: number): State;
export function read(program: Program, state: State): Record<string, number>;
export function view(program: Program, state: State, errors?: Report): View;
export function observe(program: Program, state: State, measured: Record<string, number>): Report;
export function held(program: Program, state: State): number;
export function run(program: Program, options?: RunOptions): {
  steps: number; ids: string[]; series: Record<string, number[]>; ended: string | null; state: State;
};
export function monteCarlo(program: Program, options?: RunOptions & { runs?: number }): {
  ids: string[]; steps: number; runs: number; bands: Record<string, Band>; endings: Record<string, number>; completed: number;
};
declare const sluice: {
  VERSION: typeof VERSION; NODE_TYPES: typeof NODE_TYPES; parse: typeof parse; print: typeof print; compile: typeof compile; load: typeof load; init: typeof init;
  clone: typeof clone; step: typeof step; setParam: typeof setParam; read: typeof read; view: typeof view; observe: typeof observe; held: typeof held;
  run: typeof run; monteCarlo: typeof monteCarlo;
};
export default sluice;
