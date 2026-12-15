/** File helpers for the growable-network runners (Deno). Reuses the confirmation's helpers unchanged. */

import { argOf, exists, parseSeeds, sha256File, writeRun } from '../confirm/io.ts';
import { arms, CENSUS, CONFIRM_SEEDS, DEL_RATE, DUP_RATE, E_HIDDEN, SEEN_MAX_SEED, STEPS } from './settings.ts';

export { argOf, exists, writeRun };

const ROOT = new URL('../../', import.meta.url);
const FROZEN_PATH = 'experiments/reefgrow/FROZEN.json';
const PLAN_PATH = 'docs/reef-growable-network-2026-11-21/PLAN.md';

/** Files whose bytes decide a run's numbers. */
export const CODE_FILES = [
  'apps/lab/src/reefgrow/model.ts',
  'apps/lab/src/reefgrow/observe.ts',
  'apps/lab/src/reef/observe.ts',
  'experiments/reefgrow/settings.ts',
  'experiments/reefgrow/assay.ts',
  'experiments/reefgrow/rule.ts',
  'experiments/reefgrow/io.ts',
  'experiments/reefgrow/run.ts',
  'experiments/reefgrow/run-assay.ts',
  'experiments/reefgrow/analyze.ts',
  'experiments/confirm/io.ts',
] as const;

export async function codeHashes(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const rel of CODE_FILES) out[rel] = await sha256File(rel);
  return out;
}

/**
 * Calibration runs (seeds 1-12) may use any code. A run on an unseen seed needs `--confirm`, a written plan,
 * and code that matches FROZEN.json byte for byte.
 */
export async function guardSeeds(seeds: readonly number[], confirm: boolean): Promise<Record<string, string>> {
  const hashes = await codeHashes();
  const unseen = seeds.filter((s) => s > SEEN_MAX_SEED);
  if (unseen.length === 0 && !confirm) return hashes;
  if (seeds.some(s => !CONFIRM_SEEDS.some(c => c === s))) throw new Error('confirmation uses only seeds 13-20');
  if (!confirm) throw new Error(`seeds ${unseen.join(',')} are unseen: pass --confirm after the plan is frozen`);
  if (!(await exists(new URL(PLAN_PATH, ROOT).pathname))) throw new Error(`no ${PLAN_PATH}: write the plan before a confirmation run`);
  const frozen: Record<string, string> = JSON.parse(await Deno.readTextFile(new URL(FROZEN_PATH, ROOT)));
  for (const rel of CODE_FILES) {
    if (frozen[rel] !== hashes[rel]) throw new Error(`frozen file changed: ${rel}\n  want ${frozen[rel]}\n  got  ${hashes[rel]}`);
  }
  frozen[PLAN_PATH] ??= '';
  const planHash = await sha256File(PLAN_PATH);
  if (frozen[PLAN_PATH] !== planHash) throw new Error(`plan changed since the freeze: ${PLAN_PATH}`);
  return { ...hashes, [PLAN_PATH]: planHash };
}

/** Writes FROZEN.json from the files as they are now (code and plan). */
export async function writeFrozen(): Promise<void> {
  const hashes: Record<string, string> = await codeHashes();
  hashes[PLAN_PATH] = await sha256File(PLAN_PATH);
  await Deno.writeTextFile(new URL(FROZEN_PATH, ROOT), JSON.stringify(hashes, null, 2) + '\n');
}

export async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await Deno.readTextFile(path)) as T;
}

/** Writes JSON to a temporary file and renames it, so a finished path is always whole. */
export async function writeJson(path: string, value: unknown): Promise<void> {
  if (path.lastIndexOf('/') > 0) await Deno.mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  const tmp = `${path}.tmp-${Deno.pid}`;
  await Deno.writeTextFile(tmp, JSON.stringify(value) + '\n');
  await Deno.rename(tmp, path);
}

export async function readRun<T>(path: string): Promise<{ meta: Record<string, unknown>; rows: T[] }> {
  const lines = (await Deno.readTextFile(path)).trim().split('\n');
  return { meta: JSON.parse(lines[0]), rows: lines.slice(1).map((l) => JSON.parse(l) as T) };
}

/** All three stages take the same run specification, including calibration overrides. */
export async function studyOptions(analyzing = false) {
  const confirm = Deno.args.includes('--confirm');
  const spec = argOf('seeds', confirm ? '13-20' : '1-4');
  if (!spec.split(',').every(part => {
    if (!/^([1-9]|1\d|20)(-([1-9]|1\d|20))?$/.test(part)) return false;
    const [a, b = a] = part.split('-').map(Number);
    return a <= b;
  })) throw new Error('expected seed numbers or ranges within 1-20');
  const seeds = parseSeeds(spec);
  if (new Set(seeds).size !== seeds.length) throw new Error('duplicate seeds');
  if (analyzing && confirm && seeds.length !== CONFIRM_SEEDS.length) throw new Error('analysis requires all eight confirmation seeds');
  const dup = Number(argOf('dup', String(DUP_RATE)));
  const del = Number(argOf('del', String(DEL_RATE)));
  const cost = Number(argOf('ehidden', String(E_HIDDEN)));
  const steps = Number(argOf('steps', String(STEPS)));
  const only = argOf('arms', '').split(',').filter(Boolean);
  if (seeds.some(s => s > SEEN_MAX_SEED) &&
      (dup !== DUP_RATE || del !== DEL_RATE || cost !== E_HIDDEN || steps !== STEPS || only.length)) {
    throw new Error('a run on unseen seeds takes the frozen settings and every arm: no overrides');
  }
  if (!Number.isInteger(steps) || steps < CENSUS || steps > STEPS || steps % CENSUS) {
    throw new Error(`steps must be a multiple of ${CENSUS} through ${STEPS}`);
  }
  const selected = arms(dup, del, cost).filter(a => !only.length || only.includes(a.name));
  if (only.length && selected.length !== only.length) throw new Error('unknown or duplicate arm');
  const out = argOf('out');
  return { out, steps, seeds, selected, confirm, code: await guardSeeds(seeds, confirm) };
}

export type Study = Awaited<ReturnType<typeof studyOptions>>;

export async function digest(value: unknown): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
}
