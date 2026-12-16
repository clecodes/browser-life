export function normalise(tscOutput: string, root?: string): string[];
export function globalErrors(tscOutput: string): string[];
export function compare(current: string[], baseline: string[]): { added: string[]; fixed: string[] };
