/** File helpers for the growable-network runners (Deno). Reuses the confirmation's helpers unchanged. */

import { argOf, exists, parseSeeds, sha256File, writeRun } from '../confirm/io.ts';
import { SEEN_MAX_SEED } from './settings.ts';

export { argOf, exists, parseSeeds, sha256File, writeRun };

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
  if (unseen.length === 0) return hashes;
  if (!confirm) throw new Error(`seeds ${unseen.join(',')} are unseen: pass --confirm after the plan is frozen`);
  if (!(await exists(new URL(PLAN_PATH, ROOT).pathname))) throw new Error(`no ${PLAN_PATH}: write the plan before a confirmation run`);
  const frozen: Record<string, string> = JSON.parse(await Deno.readTextFile(new URL(FROZEN_PATH, ROOT)));
  for (const rel of CODE_FILES) {
    if (frozen[rel] !== hashes[rel]) throw new Error(`frozen file changed: ${rel}\n  want ${frozen[rel]}\n  got  ${hashes[rel]}`);
  }
  frozen[PLAN_PATH] ??= '';
  const planHash = await sha256File(PLAN_PATH);
  if (frozen[PLAN_PATH] !== planHash) throw new Error(`plan changed since the freeze: ${PLAN_PATH}`);
  return hashes;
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
  await Deno.mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  const tmp = `${path}.tmp-${Deno.pid}`;
  await Deno.writeTextFile(tmp, JSON.stringify(value) + '\n');
  await Deno.rename(tmp, path);
}

/** First line of a run file must equal this header exactly, or the file is from other settings. */
export async function assertHeader(path: string, want: unknown): Promise<void> {
  const text = await Deno.readTextFile(path);
  const got = text.slice(0, text.indexOf('\n'));
  if (got !== JSON.stringify(want)) throw new Error(`run header mismatch: ${path}\n  want ${JSON.stringify(want)}\n  got  ${got}`);
}

export async function readRun<T>(path: string): Promise<{ meta: Record<string, unknown>; rows: T[] }> {
  const lines = (await Deno.readTextFile(path)).trim().split('\n');
  return { meta: JSON.parse(lines[0]), rows: lines.slice(1).map((l) => JSON.parse(l) as T) };
}
