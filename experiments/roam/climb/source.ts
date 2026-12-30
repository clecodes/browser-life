/** A short hash of everything a climb job's answer depends on. */
const root = new URL('../../../', import.meta.url).pathname;
export const hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
const of = (files: string[]) => async () => hex((await Promise.all(files.map((f) => Deno.readTextFile(root + f)))).join('\0'));
const rules = ['apps/lab/src/roam/kernel.ts', 'apps/lab/src/roam/view.ts', 'experiments/roam/climb/job.ts', 'experiments/roam/climb/spread.ts'];
/** The spreading test does not depend on the rest of the score. */
export const fingerprint = (kind: string) => of(kind === 'invade' ? rules : [...rules, 'apps/lab/src/roam/alone.ts', 'experiments/roam/climb/lib.ts'])();
