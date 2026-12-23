/** A short hash of everything a climb job's answer depends on. */
const root = new URL('../../../', import.meta.url).pathname;
export const hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
export const fingerprint = async () => hex((await Promise.all(['apps/lab/src/roam/kernel.ts', 'apps/lab/src/roam/view.ts', 'experiments/roam/climb/lib.ts', 'experiments/roam/climb/job.ts'].map((f) => Deno.readTextFile(root + f)))).join('\0'));
