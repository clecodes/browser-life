/**
 * What the untouched host gives for seed 5 after 3,000 steps, taken on 24 December 2026 before any long run.
 *
 * Longshot adds no rule, so these numbers belong to the Parts kernel. If `hostDigest` moves, the host's default history
 * has moved: a change in `apps/lab/src/parts/kernel.ts`, or a different copy of it on another machine. Do not re-pin to
 * make a test pass; find what changed in the host.
 *
 * `hostDigest` is the host's own `digest()` and has not changed since it was first taken. `fingerprint` is longshot's
 * wider hash of the same state. It was taken again once, the same day, when the code review had it also cover the
 * host's settings and its next id; the host digests beside it were the same before and after.
 */
export const PIN_SEED = 5;
export const PIN_STEPS = 3000;
export const PIN = {
  main: { fingerprint: '93c60d804b0dc629', hostDigest: 2729321216 },
  control: { fingerprint: '1d6e44a3a2084b78', hostDigest: 1377543415 },
} as const;
