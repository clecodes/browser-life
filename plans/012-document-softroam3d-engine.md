# Plan 012: CLAUDE.md and README describe the Soft Roam 3D engine, and stop sending agents to the lattice's rules for it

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
> (`git worktree add ../bl-plan-012 origin/main`), never in a checkout another
> session is using.
>
> **Drift check (run first)**:
> `git diff --stat 45840520..HEAD -- CLAUDE.md README.md docs/plan.md packages/softroam3d-ref/src/layout.ts tests/deno/softroam3d_golden.ts`
> If `CLAUDE.md` or `README.md` changed, compare the "Current state" excerpts
> against the live text before proceeding; on a mismatch, treat it as a STOP
> condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: docs
- **Planned at**: commit `45840520`, 2026-12-06

## Why this matters

`CLAUDE.md` is loaded into every agent session in this repository. It describes
one simulation engine, the integer lattice (`packages/sim-ref` and
`packages/sim-gpu`), and one set of rules for changing it. The work has since
moved to a second engine, Soft Roam 3D, which has its own CPU and GPU twins,
its own rule version, its own pinned digests, its own golden test and its own
rules document. None of that is mentioned in `CLAUDE.md` or `README.md`. An
agent that edits the 3D kernel today is told to run the lattice's golden test
and to bump the lattice's `RULE_VERSION`, neither of which governs the code it
changed. Two smaller errors ride along: the README names the wrong environment
variable for the coordinator port, and both files present a plan document from
October as the current research goal.

This plan corrects those documents. It changes no code.

## Current state

Files to edit:

- `CLAUDE.md` — agent guidance. Commands block (lines 13–27) and Architecture section (line 35 onward).
- `README.md` — project overview. Layout block (lines 6–18), page list (line 30), dev proxy paragraph (line 32).
- `docs/plan.md` — the lattice line's research plan. Gets a dated banner at the top only.

Facts about the 3D engine, each verified in the tree at planning time. **Re-verify each one with the command given before you write it down.**

| Fact | Where | Check |
|---|---|---|
| CPU reference package: `packages/softroam3d-ref` (`src/kernel.ts` is the reference; helpers in `int.ts`, `layout.ts`, `digest.ts`, `render-layout.ts`, `plans.ts`, `presets.ts`, `label-check.ts`) | `ls packages/softroam3d-ref/src` | lists those files |
| WebGPU twin package: `packages/softroam3d-gpu` (`src/gpu.ts`, `passes.ts`, `wgsl.ts`, `selftest.ts`) | `ls packages/softroam3d-gpu/src` | lists those files |
| Its own rule version: `export const R3_RULE_VERSION = 2;` and "part of every digest" | `packages/softroam3d-ref/src/layout.ts:26-30` | `grep -n "R3_RULE_VERSION =" packages/softroam3d-ref/src/layout.ts` |
| Pinned digests: `packages/softroam3d-ref/test/pins.test.ts`; its header says an intended rule change bumps `R3_RULE_VERSION` and re-pins deliberately, and a change not meant to alter dynamics leaves the pins | lines 4–12 of that file | read the header |
| Golden test, GPU against CPU after every step: `deno run -A --no-lock tests/deno/softroam3d_golden.ts [name-substring ...] [--per-stage] [--helpers-only]`; it also asserts the pinned digests | `tests/deno/softroam3d_golden.ts:1-8` | read the header |
| Rules and arithmetic-bounds document: `docs/softroam-2026-11-25/CONTRACT-3D.md`; its line 8 says "Where it and the code disagree, the code is the specification and this document is wrong." | that file, lines 1–8 | read them |
| Headless tool: `tools/softroam3d.ts` | file exists | `ls tools/softroam3d.ts` and read its header comment for usage |
| Public page: `apps/lab/softroam3d/` with code in `apps/lab/src/softroam3d/` | directories exist | `ls apps/lab/softroam3d apps/lab/src/softroam3d` |
| Both packages are in all four `@bl/*` alias maps | `tsconfig.json`, `vitest.config.ts`, `deno.json`, `apps/lab/vite.config.ts` | `grep -n "softroam3d" tsconfig.json vitest.config.ts deno.json apps/lab/vite.config.ts` → two lines in each |

`CLAUDE.md:39-45` today (the section that needs a sibling):

```markdown
**Two implementations of one rule set.**
- `packages/sim-ref/src/step.ts` is the executable specification (CPU).
- `packages/sim-gpu/src/shaders.ts` (WGSL) must match it bit for bit. `packages/sim-gpu/src/golden.ts` defines golden cases and runs on any WebGPU host (Deno, browser `/selftest.html`, Playwright).
- `packages/sim-ref/test/golden-hashes.test.ts` pins state hashes per `RULE_VERSION` (in `packages/schema/src/config.ts`). ...

**Packages.** `schema` (config, presets, layout, genome, worlds, checkpoint encoding, migration/exchange, M3 founder set) → `sim-ref`, `sim-gpu` → `metrics` (...) → `runner` (...) and `search` (MAP-Elites, gates). `lineage` (schema, sim-ref) is the lineage inspector's genotype core: ... `runner` code runs unchanged in browsers and Deno.
```

`CLAUDE.md:7` today presents `docs/plan.md` as the research goal ("Research goal and milestones (M3 bootstrap → M4/M5 ensembles): `docs/plan.md`").

`CLAUDE.md:20` and `:25` today:

```
deno run -A tests/deno/gpu_golden.ts    # GPU vs CPU reference, bit for bit (native WebGPU)
...
pnpm gen:prereg          # regenerate experiments/preregistration.md generated sections
```

while `CLAUDE.md:53` says the pre-registration is frozen (2026-09-27) and `pnpm gen:prereg` "now refuses to rewrite the generated sections".

`README.md:8-18` today (the layout block lists six packages; `packages/lineage`, `packages/softroam3d-ref` and `packages/softroam3d-gpu` are missing, and the last line reads `experiments/        pre-registration (draft)`).

`README.md:32` today:

> The Vite development and preview servers forward `/api/*` to the local coordinator at `PORT` (4000 by default).

but `apps/lab/vite.config.ts:11-13` reads a different variable, on purpose:

```ts
// Not PORT: hosts that launch Vite (preview tools, PaaS) set PORT to Vite's own
// port, which would make /api proxy to itself. bin/dev sets COORDINATOR_PORT.
const coordinatorUrl = `http://localhost:${process.env.COORDINATOR_PORT ?? "4000"}`;
```

`README.md:30` lists the site's pages as `/lab/`, `/how-it-works/`, `/research/`, `/about/`, `/privacy/`, `/participate/`, `/status/`. The site's navigation is defined in `apps/lab/src/site-chrome.ts` (around lines 13–24); read it for the current top-level pages.

`docs/plan.md` describes only the lattice line (north star at lines 1–15, milestones M0–M7 around lines 102–115); its newest dated content is from early October 2026. The current direction is recorded in two source files the site is generated from: `apps/lab/src/story/ladder.ts` (the ladder of rungs) and `apps/lab/src/experiments/ledger.ts` (the results ledger).

Writing conventions for these files: plain declarative present tense, short sentences, backticks around paths and commands, no em dashes, British spelling as already used in the files ("honour", "behaviour"). Match the surrounding paragraph style: bold lead-in phrase followed by prose or a short bullet list.

## Commands you will need

Run from the repository root of your worktree.

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `pnpm install` | exit 0 |
| Tests that read these docs | the `grep` in step 6 lists them; run each with `pnpm vitest run <file>` | all pass |
| Pre-registration sync guard | `pnpm vitest run experiments/test/prereg-sync.test.ts` | all pass |

If `pnpm` fails with a Node library error on this machine, prefix commands with `PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH`.

## Scope

**In scope** (the only files you should modify):

- `CLAUDE.md`
- `README.md`
- `docs/plan.md` (add a banner at the very top; change nothing below it)

**Out of scope** (do NOT touch):

- Any code, test or config file.
- `docs/softroam-2026-11-25/**` — dated study records, including `CONTRACT-3D.md`. Link to them; do not edit them.
- `docs/rules.md` — the lattice's rules. Correct as it stands.
- `experiments/preregistration.md`, `experiments/endpoints.ts`, `experiments/FROZEN` — frozen.
- `apps/lab/src/story/ladder.ts` and `apps/lab/src/experiments/ledger.ts` — public wording is the owner's call.
- `PRODUCT.md`, `DESIGN.md`, `CONTEXT.md`, `deploy/README.md`, `apps/coordinator/AGENTS.md`.
- Any link to `/roam/`. Do not add one anywhere. Links to `/softroam/` and `/softroam3d/` are fine.

## Git workflow

- This repository is jj-colocated and other agent sessions share working copies. Work only in your own worktree.
- **Do not commit, create bookmarks, push or open a PR.** Leave the changes uncommitted and report. The operator reviews and commits.

## Steps

### Step 1: Re-verify the facts

Run every check in the table in "Current state". Write down, for your own use, the exact values you see (rule version number, the golden command line, file names).

**Verify**: every check matches the table. `grep -n "R3_RULE_VERSION =" packages/softroam3d-ref/src/layout.ts` prints one line; note the number. If it is no longer `2`, use the number you see everywhere below.

### Step 2: Add the 3D engine to CLAUDE.md's Architecture section

Directly after the bullet list under "**Two implementations of one rule set.**" and before "**Packages.**", insert a new paragraph block. Target content (adapt wording to match the file's voice; every path must be one you verified):

```markdown
**A second engine with its own rule set: Soft Roam 3D.** The rules above govern the lattice only. The 3D engine is separate code under a separate version.
- `packages/softroam3d-ref/src/kernel.ts` is its executable specification (CPU). `packages/softroam3d-gpu` (WGSL in `src/wgsl.ts`, passes in `src/passes.ts`) must match it bit for bit.
- Its version is `R3_RULE_VERSION` in `packages/softroam3d-ref/src/layout.ts`, part of every digest. `packages/softroam3d-ref/test/pins.test.ts` pins state digests: an intended rule change bumps `R3_RULE_VERSION` and re-pins deliberately; any other change must leave every pin untouched. The lattice's `RULE_VERSION` and `golden-hashes.test.ts` say nothing about this engine.
- `deno run -A --no-lock tests/deno/softroam3d_golden.ts` compares GPU and CPU after every step and asserts the same pins (`--per-stage` narrows a mismatch to a stage).
- Rules and arithmetic bounds are stated in `docs/softroam-2026-11-25/CONTRACT-3D.md`. Where it and the code disagree the code is the specification, so a rule change updates that document in the same change.
- `tools/softroam3d.ts` runs it headless; the page is `apps/lab/softroam3d/` (code in `apps/lab/src/softroam3d/`).
```

Then, in the "**Packages.**" paragraph, add one sentence at the end of the dependency chain naming the two packages, for example: "`softroam3d-ref` and `softroam3d-gpu` are the Soft Roam 3D engine's CPU and WebGPU twins; they stand apart from the chain above." Before writing "stand apart", check it: `grep -rn "from \"@bl/\|from '@bl/" packages/softroam3d-ref/src packages/softroam3d-gpu/src`. If either package imports another `@bl/*` package, say which instead.

**Verify**: `grep -c "softroam3d" CLAUDE.md` → 8 or more. Every path in the new text exists: for each backticked path you added, `ls <path>` succeeds.

### Step 3: Fix CLAUDE.md's Commands block and opening line

1. After the `deno run -A tests/deno/gpu_golden.ts` line, add:

```
deno run -A --no-lock tests/deno/softroam3d_golden.ts   # Soft Roam 3D: GPU twin vs CPU reference, every step, plus its pinned digests
```

2. Change the comment on the `pnpm gen:prereg` line so it no longer reads as a routine step. Target: `# frozen since 2026-09-27: refuses to rewrite the generated sections (see Pre-registration below)`.
3. In the opening section (line 7), change the sentence that calls `docs/plan.md` the research goal. Target meaning: `docs/plan.md` is the record of the lattice line's goal and milestones (M3 bootstrap → M4/M5 ensembles) through October 2026; the current direction is the ladder in `apps/lab/src/story/ladder.ts` and the results ledger in `apps/lab/src/experiments/ledger.ts`. Keep the sentence about `docs/rules.md` and add that the 3D engine's rules are in `docs/softroam-2026-11-25/CONTRACT-3D.md`.

Do not reorder or rewrap other lines in the file.

**Verify**: `grep -n "softroam3d_golden" CLAUDE.md` → one match in the Commands block. `grep -n "frozen since 2026-09-27" CLAUDE.md` → one match. `grep -n "ladder.ts" CLAUDE.md` → at least one match.

### Step 4: Fix README.md

1. **Layout block** (lines 8–18): add three lines in the same aligned style, and correct the last line:

```
packages/lineage          lineage inspector core: keys, ancestry, mutation replay
packages/softroam3d-ref   Soft Roam 3D: CPU reference = the specification of its rules
packages/softroam3d-gpu   Soft Roam 3D: WebGPU twin, bit for bit with the reference
...
experiments/        pre-registration (frozen 2026-09-27), endpoints, dated studies
```

Keep the column alignment consistent within the block (widen the first column for all lines if needed).

2. **Opening paragraph** (line 3): it links `docs/plan.md` "for the research goal". Reword in one sentence to match step 3: the plan is the lattice line's record; point also at `docs/softroam-2026-11-25/CONTRACT-3D.md` for the 3D engine's rules.

3. **Dev proxy** (line 32): replace `PORT` with `COORDINATOR_PORT` and add that `bin/dev` sets it. Leave line 34 (about `bin/dev`'s own `PORT` and `LAB_PORT` overrides) as it is: check `bin/dev` to confirm it still reads `PORT` and `LAB_PORT` and sets `COORDINATOR_PORT` (`grep -n "COORDINATOR_PORT\|LAB_PORT" bin/dev`).

4. **Page list** (line 30): read `apps/lab/src/site-chrome.ts` for the navigation entries and update the sentence so it names the pages the navigation leads with, plus `/softroam3d/`. Confirm each page you name has a directory: `ls apps/lab/<name>/index.html`. Do not name `/roam/`.

5. **Golden test**: where the README shows `tests/deno/gpu_golden.ts` (search for it), add the 3D golden command on the next line with a short comment.

**Verify**: `grep -n "COORDINATOR_PORT" README.md` → at least one match. `grep -c "softroam3d" README.md` → 4 or more. `grep -n "pre-registration (draft)" README.md` → no matches. `grep -n "/roam/" README.md CLAUDE.md` → no matches.

### Step 5: Banner on docs/plan.md

Insert at the very top of `docs/plan.md`, above the existing first line, a short dated block quote. Target:

```markdown
> **Record, not the current plan (noted 2026-12-06).** This document is the plan of the lattice line (packages `sim-ref` and `sim-gpu`, milestones M0 to M7) as it stood through October 2026. It is kept as written. The current direction is the ladder in `apps/lab/src/story/ladder.ts`, with results in `apps/lab/src/experiments/ledger.ts`.

```

Change nothing else in the file.

**Verify**: `git diff --stat -- docs/plan.md` → one file, insertions only, 0 deletions.

### Step 6: Run the guards

Some tests read these documents as text. Find and run them:

```
grep -rln "CLAUDE.md\|README.md\|docs/plan.md" tools/test apps/lab/test experiments/test packages/*/test
```

Run every file that command lists with `pnpm vitest run <file> ...`.

**Verify**: all pass. If one fails because it pins text you changed, read the test: if it protects a sentence this plan told you to change, STOP and report which test and which sentence; do not edit the test.

## Test plan

No new tests. This plan changes prose only. The guards in step 6 are the regression check.

## Done criteria

- [ ] `git status --short` lists exactly `CLAUDE.md`, `README.md`, `docs/plan.md`.
- [ ] `grep -c "softroam3d" CLAUDE.md` is 8 or more, and `grep -n "CONTRACT-3D.md" CLAUDE.md README.md` matches in both files.
- [ ] `grep -n "COORDINATOR_PORT" README.md` matches; `grep -n "pre-registration (draft)" README.md` does not.
- [ ] `git diff --stat -- docs/plan.md` shows insertions only.
- [ ] Every path added to the three files exists in the tree (list them in your report with the `ls` result).
- [ ] `grep -n "—" <(git diff -- CLAUDE.md README.md docs/plan.md | grep "^+")` prints nothing (no em dashes in added lines).
- [ ] The tests found in step 6 pass.
- [ ] Your report states the status for this plan's row (the operator updates the index; see the header).

## STOP conditions

Stop and report back (do not improvise) if:

- Any fact in the table fails its check (a file moved, the golden command changed, the rule version constant is elsewhere).
- `CLAUDE.md` already has a Soft Roam 3D section (someone landed one since this plan was written). Report the overlap instead of adding a second.
- A test pins text this plan changes.
- You find the README or CLAUDE.md claims something else about the 3D engine that contradicts the table. Report it; do not pick a side.
- You feel the need to edit `ladder.ts`, `ledger.ts` or any file under `docs/softroam-2026-11-25/`.

## Maintenance notes

- A reviewer should check each new sentence against the tree, not against this plan: paths, the command line, the version number.
- When `R3_RULE_VERSION` changes, `CLAUDE.md` does not need editing (it names the constant, not its value). Keep it that way.
- Not done here, offered as follow-ups: a one-page `docs/README.md` that says which of the roughly 2,600 files under `docs/` are live specifications (`rules.md`, `CONTRACT-3D.md`, the garden opening checklist) and which are closed dated records; a correction to the comment at the top of `apps/lab/src/story/ladder.ts`, which names a test file `apps/lab/test/story-ladder.test.ts` that does not exist (the checks are in `apps/lab/test/story.test.ts`); and the release check in `deploy/README.md`, which still expects homepage links called "Research" and "Participate".
- The public story's ladder says nothing in the current world is confirmed on unseen seeds, while the ledger records a Soft Roam 3D measurement on four unseen seeds dated 28 Nov. Whether and how to reconcile that wording is the owner's decision and was deliberately left out.
