# Plan 011: Test code is typechecked against a recorded baseline, and one command runs every local check

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise.
>
> **The index is not in your worktree.** This plan and its index live at
> `/Users/nicholas/develop/browser-life/plans/README.md`, in a checkout on another
> branch. A worktree made from `origin/main` has an older `plans/README.md`
> without this plan's row. Do not edit either copy. When you finish or stop,
> report the status you would set (DONE, or BLOCKED with one line of reason)
> and the operator updates the row.
>
> **Where to work**: this plan was written against `origin/main` at commit
> `45840520`. The checkout that holds this `plans/` directory may be on an
> older branch. Work in a fresh git worktree created from `origin/main`
> (`git worktree add ../bl-plan-011 origin/main`), never in a checkout another
> session is using.
>
> **Drift check (run first)**:
> `git diff --stat 45840520..HEAD -- tsconfig.json vitest.config.ts package.json tools/ci bin CLAUDE.md`
> If `tsconfig.json` or `package.json` changed, compare against "Current
> state" before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx / tests
- **Planned at**: commit `45840520`, 2026-12-06

## Why this matters

`pnpm typecheck` covers package sources, the lab and `tests/`, but not the
tests under `packages/*/test`, `tools/test` and `experiments/test`: 333 test
files and the tool code they import. Vitest strips types without checking
them, so a test can pass a stale shape to a changed function and still go
green, or stop testing what it claims to. Measured at planning time, a
typecheck of those three trees reports **268 errors** today. Nobody sees them,
and nothing stops the number growing.

Fixing 268 errors in one go is not safe here: several test files are
hash-pinned by recorded experiments and must not be edited. So this plan does
two smaller things. It records today's errors as a baseline and adds a check
that fails only when a **new** error appears. And it adds one script that runs
every local check in order, so "does the codebase pass?" has one answer.

## Current state

- `tsconfig.json` — the root TypeScript config. Lines 28–29:

```json
  "include": ["packages/*/src", "apps/lab/src", "apps/lab/test", "tests"],
  "exclude": ["tests/deno"]
```

  Its `compilerOptions` include `"strict": true`, `"noEmit": true`, `"noUnusedLocals": true`, `"types": ["@webgpu/types", "vite/client"]` and the nine `@bl/*` path aliases.

- `vitest.config.ts` — the test run includes `apps/lab/test/**/*.test.ts`, `packages/*/test/**/*.test.ts`, `experiments/test/**/*.test.ts`, `tools/test/**/*.test.ts`.
- `package.json` scripts today: `typecheck` (`tsc -p tsconfig.json`), `test` (`vitest run`), `typecheck:capabilities` (`tsc -p tools/agent-capabilities/tsconfig.json`), and others.
- `tools/ci/` — holds one file, `verify-image-gate.mjs`. New CI-style helper scripts go here.
- `bin/` — holds POSIX `sh` launchers: `dev`, `garden-dev`, `garden-found`. They start with `#!/bin/sh` and `set -eu`.
- `tools/tsconfig.prediction.json` and `experiments/3d-rps/tsconfig.json` — two extra TypeScript configs that no script runs.

**`package.json` and `pnpm-lock.yaml` must not change by a single byte.** `tools/test/frozen-dependency-identity.test.ts` pins their SHA-256, because finished experiments recorded those hashes. Its header says: "keep the change out of those two files (run a tool by its command instead of adding a script …)". This is why this plan adds a `bin/` script and no `package.json` script.

The measured baseline (commit `45840520`, TypeScript from the repo's own `node_modules`, config: the root config extended with `"types": ["@webgpu/types", "vite/client", "node"]`, `"include": ["packages/*/test", "tools/test", "experiments/test"]`, `"exclude": []`):

- 268 errors in total. By code: TS2304 ×66 (almost all "Cannot find name 'Deno'", in Deno tool files that tests import), TS6133 ×63 (unused locals), TS2339 ×32, TS2740 ×20, TS2345 ×18, TS7006 ×11, others fewer.
- By directory: `tools/test` 118, `tools/lib` 35, `tools` 30, `experiments/3d-rps` 15, `packages/runner/test` 9, `experiments/recovery-accessibility` 8, and small counts elsewhere.

Your count may differ by a few if dependencies resolve slightly differently. That is expected; the baseline you record is the one from your run.

Conventions: `.mjs` Node scripts in `tools/ci` use plain ESM with `node:` imports and no dependencies. Tests are vitest; `tools/test/deno-no-lock.test.ts` is a good small exemplar of a test that reads repo files. Comments explain why.

## Commands you will need

Run from the repository root of your worktree.

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `pnpm install` | exit 0 |
| Root typecheck | `pnpm typecheck` | exit 0 |
| Test typecheck (raw) | `./node_modules/.bin/tsc -p tsconfig.tests.json --pretty false` | exits 1 today, prints the errors |
| One test file | `pnpm vitest run tools/test/typecheck-tests.test.ts` | all pass |
| Dependency pin guard | `pnpm vitest run tools/test/frozen-dependency-identity.test.ts` | all pass |

If `pnpm` fails with a Node library error on this machine, prefix commands with `PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH`.

## Scope

**In scope** (the only files you should create or modify):

- `tsconfig.tests.json` (create)
- `tools/ci/typecheck-tests.mjs` (create)
- `tools/ci/typecheck-tests.d.mts` (create; types for the two exported functions)
- `tools/ci/typecheck-tests-baseline.txt` (create, generated)
- `tools/test/typecheck-tests.test.ts` (create)
- `bin/verify` (create)
- `CLAUDE.md` (the Commands block only)
- `README.md` (one line, where it lists how to run tests)

**Out of scope** (do NOT touch):

- `package.json`, `pnpm-lock.yaml`, `deno.json`, `deno.lock` — pinned or lock-sensitive (see above).
- `tsconfig.json` — the root gate stays exactly as it is.
- Every existing test and tool file. **Do not fix any of the 268 errors in this plan.** Many test files are hash-pinned by recorded experiments (`vitest.config.ts` lines 7–13 name some). Fixing errors is follow-up work, file by file, after checking each file is not pinned.
- `vitest.config.ts`.
- GitHub workflows. Test CI is deliberately not on the public repository.

## Git workflow

- This repository is jj-colocated and other agent sessions share working copies. Work only in your own worktree.
- **Do not commit, create bookmarks, push or open a PR.** Leave the changes uncommitted and report. The operator reviews (a Codex review comes before any commit in this repo) and commits.

## Steps

### Step 1: Add the test TypeScript config

Create `tsconfig.tests.json` at the repository root:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "types": ["@webgpu/types", "vite/client", "node"] },
  "include": ["packages/*/test", "tools/test", "experiments/test"],
  "exclude": []
}
```

**Verify**: `./node_modules/.bin/tsc -p tsconfig.tests.json --pretty false | grep -c "error TS"` → prints a number between 150 and 400. Then `pnpm typecheck` → still exit 0 (the root config is untouched).

### Step 2: Write the baseline checker

Create `tools/ci/typecheck-tests.mjs`. It must:

1. Export two pure functions (so they can be unit-tested without running `tsc`):
   - `normalise(tscOutput: string): string[]` — for each output line of the form `path(line,col): error TSnnnn: message`, produce `path: TSnnnn: message` (drop the line and column, so moving code does not churn the baseline). Ignore lines that do not match that form (continuation lines of multi-line messages). Use forward slashes in paths. Return the entries sorted, **keeping duplicates** (the same file can have the same error twice).
   - `compare(current: string[], baseline: string[]): { added: string[]; fixed: string[] }` — a multiset difference in both directions: `added` holds entries that occur more times in `current` than in `baseline`, `fixed` the reverse.
2. When run as a program (`import.meta.url` is the entry point; guard so importing it from a test does not run it):
   - run `node_modules/.bin/tsc -p tsconfig.tests.json --pretty false` from the repository root with `child_process.spawnSync` (no shell; capture stdout; `tsc` exiting 1 or 2 with error lines is the normal case, a spawn failure is fatal);
   - with `--update`: write the normalised entries, one per line with a trailing newline, to `tools/ci/typecheck-tests-baseline.txt`, print the count, exit 0;
   - without flags: read the baseline, compare, and
     - if `added` is non-empty: print each added entry and a one-line explanation ("new type errors in test code; fix them, or if they are intended run with --update and say why in the commit"), exit 1;
     - otherwise exit 0, printing one summary line with the current count, and if `fixed` is non-empty the number fixed and a reminder to run `--update` so the baseline shrinks.
3. Start with a header comment that says what it is for, how to run it, and why the repo keeps a baseline instead of fixing everything (pinned test files).

No dependencies beyond Node's standard library. Resolve the repository root from `import.meta.url`, not from the current directory.

**Verify**: `node tools/ci/typecheck-tests.mjs --update` → exit 0, prints the count; `tools/ci/typecheck-tests-baseline.txt` exists and `wc -l` on it equals that count. Then `node tools/ci/typecheck-tests.mjs` → exit 0.

### Step 3: Prove the checker catches a new error

Do this by hand and undo it:

1. Create a scratch file `tools/test/zz-plan-011-probe.test.ts` containing `const x: number = "not a number"; export {};`.
2. `node tools/ci/typecheck-tests.mjs` → must exit 1 and name `tools/test/zz-plan-011-probe.test.ts: TS2322`.
3. Delete the scratch file. `node tools/ci/typecheck-tests.mjs` → exit 0.

**Verify**: `git status --short` shows no `zz-plan-011-probe` file.

### Step 4: Unit-test the pure functions

Create `tools/test/typecheck-tests.test.ts` (vitest), importing `normalise` and `compare` from `../ci/typecheck-tests.mjs`. Cases:

1. `normalise` drops line and column: two lines for the same file, code and message at different positions become two identical entries.
2. `normalise` ignores non-matching lines (a blank line, an indented continuation line, a "Found N errors" summary).
3. `normalise` returns entries sorted.
4. `compare` with identical lists → both empty.
5. `compare` counts duplicates: baseline has an entry twice, current has it three times → `added` has it once.
6. `compare` reports `fixed` when current has fewer.
7. The committed baseline file is well-formed: every line matches `^[^:]+: TS\d+: .+$`, the file is sorted, and it ends with a newline. (This reads the file; it does not run `tsc`.)

A `.ts` file that imports an `.mjs` file with no declaration gets error TS7016 under this config (it has no `allowJs`; five existing tests in `tools/test` have exactly that error in the baseline). So that the new test adds no error, create `tools/ci/typecheck-tests.d.mts` beside the script:

```ts
export function normalise(tscOutput: string): string[];
export function compare(current: string[], baseline: string[]): { added: string[]; fixed: string[] };
```

TypeScript resolves the import of `../ci/typecheck-tests.mjs` to that file. Do not use `// @ts-expect-error` or `any`. Create this file **before** recording the baseline if you can (redo `--update` after creating it otherwise), and confirm the baseline contains no entry for `tools/test/typecheck-tests.test.ts`.

**Verify**: `pnpm vitest run tools/test/typecheck-tests.test.ts` → 7 tests pass. Then `node tools/ci/typecheck-tests.mjs` → still exit 0, and `grep -c "typecheck-tests.test.ts" tools/ci/typecheck-tests-baseline.txt` → `0` (the new test file itself must add no type error; if it does, fix the test or the `.d.mts`, do not update the baseline for it).

### Step 5: Add `bin/verify`

Create `bin/verify` (`chmod +x`), a POSIX `sh` script in the style of `bin/dev` (`#!/bin/sh`, `set -eu`, a header comment). It runs, in this order, stopping at the first failure and printing a one-line heading before each:

1. `pnpm typecheck`
2. `node tools/ci/typecheck-tests.mjs`
3. `pnpm typecheck:capabilities`
4. `pnpm test`

It changes to the repository root first (derive it from the script's own location). It takes one optional flag, `--fast`, which skips step 4 (the vitest run builds the site several times and takes minutes). The header comment must say what is **not** included and how to run it: the GPU golden tests (`deno run -A --no-lock tests/deno/gpu_golden.ts`, needs a GPU), Playwright (`npx playwright test`), and the coordinator (`cd apps/coordinator && mix precommit`).

Before adding line 3, run `pnpm typecheck:capabilities` on its own. If it fails on untouched `origin/main`, leave it out of `bin/verify`, say so in the script's header comment and in your report, and continue.

**Verify**: `bin/verify --fast` → exit 0, with three (or two) headings printed. `sh -n bin/verify` → exit 0.

### Step 6: Document

In `CLAUDE.md`, in the Commands code block, add two lines after the `pnpm typecheck` line, matching the existing comment style:

```
node tools/ci/typecheck-tests.mjs   # typecheck packages/*/test, tools/test, experiments/test against a recorded baseline; fails on NEW errors only (--update re-records)
bin/verify               # typecheck, test-code typecheck, vitest in one go (--fast skips vitest); GPU, Playwright and mix stay separate
```

Also correct the existing comment on the `pnpm typecheck` line if it is inaccurate: at this commit the root config covers `packages/*/src`, `apps/lab/src`, `apps/lab/test` and `tests` (excluding `tests/deno`).

In `README.md`, find where it tells the reader how to run the tests (search for `pnpm test`) and add one sentence pointing at `bin/verify`. No em dashes.

**Verify**: `grep -n "bin/verify" CLAUDE.md README.md` → at least one match in each.

### Step 7: Confirm nothing pinned moved

**Verify**:

- `git status --short` → only the in-scope files; `package.json` and `pnpm-lock.yaml` are not listed.
- `pnpm vitest run tools/test/frozen-dependency-identity.test.ts tools/test/deno-no-lock.test.ts` → all pass.
- `bin/verify` (full) → exit 0. If the full vitest run fails on tests unrelated to this plan, rerun those tests on an untouched `origin/main` worktree; if they fail there too, record that in your report and treat this criterion as met by `bin/verify --fast` plus the two focused runs above.

## Test plan

- `tools/test/typecheck-tests.test.ts`: the seven cases in step 4, modelled on `tools/test/deno-no-lock.test.ts` for style.
- The hand check in step 3 (new error is caught, then gone).

## Done criteria

- [ ] `pnpm typecheck` exits 0.
- [ ] `node tools/ci/typecheck-tests.mjs` exits 0 and prints a count.
- [ ] `pnpm vitest run tools/test/typecheck-tests.test.ts` passes with 7 tests.
- [ ] `bin/verify --fast` exits 0.
- [ ] `git diff --stat 45840520 -- package.json pnpm-lock.yaml deno.json deno.lock tsconfig.json vitest.config.ts` prints nothing.
- [ ] `git status --short` lists only the in-scope files.
- [ ] The report states the baseline count and the five most common error codes.
- [ ] Your report states the status for this plan's row (the operator updates the index; see the header).

## STOP conditions

Stop and report back (do not improvise) if:

- `tsc -p tsconfig.tests.json` reports fewer than 150 or more than 400 errors, or crashes. The plan was written for about 268; a very different number means the configuration is not seeing what the plan measured.
- Any step would require changing `package.json`, `pnpm-lock.yaml`, `tsconfig.json` or an existing test or tool file.
- `pnpm typecheck` stops passing after step 1 (it should be unaffected).
- `tools/test/frozen-dependency-identity.test.ts` fails at any point.
- The baseline is not stable: two consecutive runs of `node tools/ci/typecheck-tests.mjs --update` produce different files.

## Maintenance notes

- The baseline is a ratchet. When someone fixes errors, `--update` shrinks it; it should never grow without a stated reason. A reviewer should treat any diff that adds lines to `tools/ci/typecheck-tests-baseline.txt` as a finding.
- The largest single group (about 66) is `Cannot find name 'Deno'` in Deno tool files that tests import. Those files are checked by Deno, not by `tsc`. A follow-up could add a narrow ambient declaration for the test config only, which would remove that group and make the remaining errors easier to read. It was left out here to keep this plan free of judgement calls.
- Second follow-up: a `deno check` over `tools/*.ts`, `tools/lib` and `tests/deno` (with `--no-lock`, so `deno.lock` is not rewritten) is the missing gate for the Deno CLIs. Its current error count is unknown; measure it before wiring it into `bin/verify`.
- Third follow-up: `tools/tsconfig.prediction.json` and `experiments/3d-rps/tsconfig.json` exist and nothing runs them. Either add them to `bin/verify` after checking they pass, or delete them.
- `bin/verify` is the place to add future local gates. Keep it honest about what it leaves out.
