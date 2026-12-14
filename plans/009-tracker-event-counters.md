# Plan 009: The individual tracker counts life events instead of keeping every event forever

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
> (`git worktree add ../bl-plan-009 origin/main`), never in a checkout another
> session is using.
>
> **Drift check (run first)**:
> `git diff --stat 45840520..HEAD -- packages/metrics/src/tracker.ts`
> If the file changed, compare the "Current state" excerpts against the live
> code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug / perf
- **Planned at**: commit `45840520`, 2026-12-06

## Why this matters

`Tracker` (the class that follows individuals between censuses) pushes every
birth, death, fission and fusion onto an array called `history` and never
trims it. The only reader is `eventCounts()`, which walks the whole array to
produce four totals. The lab calls `eventCounts()` on every census it displays
and the runner calls it at every checkpoint. In a long lab session or a long
headless run, memory grows without bound and each call costs time proportional
to every event since the start.

After this plan the tracker keeps four running totals. The numbers it reports
and the state it serialises are identical, so no checkpoint digest, pinned
hash or recorded run output changes.

## Current state

- `packages/metrics/src/tracker.ts` — the tracker. The only file with logic to change.
- `apps/lab/src/execution.ts:503` — calls `t.eventCounts()` for each displayed census. Not changed.
- No test file imports `Tracker` directly for its event counts today; `packages/metrics/test/` has no `tracker.test.ts`.

`tracker.ts:68-78` today:

```ts
export class Tracker {
  readonly opt: CensusOptions;
  private prevLabels: Int32Array | null = null;
  /** prev component idx -> individual id */
  private prevIds = new Map<number, number>();
  private nextId = 1;
  readonly alive = new Map<number, Individual>();
  readonly history: LifeEvent[] = [];
  /** Completed (dead) individuals, kept for life-history statistics. */
  readonly dead: Individual[] = [];
  fissions = 0;
```

`tracker.ts:171-175` today (end of `update()`):

```ts
    this.prevLabels = c.labels;
    this.prevIds = curIds;
    for (const e of events) this.history.push(e);
    return events;
  }
```

`tracker.ts:216-228` today (`toJSON()` stores only the totals, never the array):

```ts
  toJSON(): TrackerState {
    return structuredClone({
      opt: this.opt,
      prevLabels: this.prevLabels ? b64(new Uint8Array(this.prevLabels.buffer, this.prevLabels.byteOffset, this.prevLabels.byteLength)) : null,
      prevIds: [...this.prevIds.entries()],
      nextId: this.nextId,
      alive: [...this.alive.values()],
      fissions: this.fissions,
      fusions: this.fusions,
      counts: this.eventCounts(),
    });
  }
```

`tracker.ts:250-266` today (end of `fromJSON()` and `eventCounts()`):

```ts
    t.fissions = s.fissions;
    t.fusions = s.fusions;
    t.carried = s.counts;
    return t;
  }

  /** Life-event counts including those carried over from earlier segments. */
  eventCounts(): Record<LifeEvent["kind"], number> {
    const c = { ...this.carried };
    for (const e of this.history) c[e.kind]++;
    return c;
  }

  private carried: Record<LifeEvent["kind"], number> = { birth: 0, death: 0, fission: 0, fusion: 0 };
```

Verified at planning time: `grep -rn "\.history\b" packages apps/lab/src apps/lab/test tools experiments tests` finds no reader of `Tracker.history` outside `tracker.ts` (the other hits are unrelated objects in `packages/search` and `apps/lab/src/ecosystem`). `update()` already returns the census's events to its caller, which is how the runner and lab consume individual events.

Conventions: TypeScript strict, `noUnusedLocals` on, double quotes and semicolons in `packages/metrics`, comments explain why. Tests are vitest; see `packages/metrics/test/collectives.test.ts` for the file's house style (imports from `@bl/metrics`, `describe`/`it`/`expect`).

## Commands you will need

Run from the repository root of your worktree.

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `pnpm install` | exit 0 |
| Typecheck | `pnpm typecheck` | exit 0, no errors |
| Package tests | `pnpm vitest run packages/metrics` | all pass |
| Tests that use the tracker | `pnpm vitest run packages/runner apps/lab/test/execution.test.ts` | all pass |
| Pinned hashes | `pnpm vitest run packages/sim-ref/test/golden-hashes.test.ts` | all pass |

If `pnpm` fails with a Node library error on this machine, prefix the command with `PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH`.

## Scope

**In scope** (the only files you should modify):

- `packages/metrics/src/tracker.ts`
- `packages/metrics/test/tracker.test.ts` (create)

**Out of scope** (do NOT touch):

- The `dead` array in the same class and its 50,000 cap. It is bounded already; leave it.
- `TrackerState` and the shape `toJSON()` returns. The serialised state is part of every checkpoint's observer and is under a digest. It must come out byte for byte as before.
- `packages/metrics/src/activity.ts` and its `extinctActivity` list. It also grows, but it is inside the digested state; changing it needs a metrics version bump and is not part of this plan.
- `apps/lab/src/execution.ts` and every caller.

## Git workflow

- This repository is jj-colocated and other agent sessions share working copies. Work only in your own worktree.
- **Do not commit, create bookmarks, push or open a PR.** Leave the changes uncommitted and report. The operator reviews (a Codex review comes before any commit in this repo) and commits.

## Steps

### Step 1: Write the characterization test first

Create `packages/metrics/test/tracker.test.ts`. It must pass against the code **before** any change, so it pins today's behaviour.

Feed `Tracker.update()` hand-built `Census` objects. The exemplar is `packages/metrics/test/stats.test.ts:216-225`, which does exactly this:

```ts
    const t = new Tracker();
    const labels = new Int32Array(300_000).map((_, i) => i);
    const comps = Array.from({ length: 300_000 }, (_, i) => ({ idx: i, cells: 1, mass: 1000, biomass: 1000, cx: i, cy: 0, tile: 0, lineage: "1:1", purity: 1, mu: 60, sigma: 20 }));
    // deno-lint-ignore no-explicit-any
    t.update({ step: 1, labels, components: comps, lineages: [], livingCells: 0 } as any);
    // deno-lint-ignore no-explicit-any
    expect(() => t.update({ step: 2, labels: new Int32Array(300_000).fill(-1), components: [], lineages: [], livingCells: 0 } as any)).not.toThrow();
    expect(t.eventCounts().death).toBe(300_000);
```

`labels[i]` is the component index of cell `i` (or -1 for background) and each component's `idx` is that index. Use the same shape with a handful of cells: a first census with components gives births, a second with all labels -1 gives deaths. A component of mass 1000 counts as an individual (the default minimum is 256). For a fission, give one component in census 1 covering cells 0–3 and two components in census 2 covering cells 0–1 and 2–3. `packages/metrics/test/census3.test.ts:86-92` shows `Tracker` fed by a real census if you prefer that route.

Cases:

1. A fresh tracker reports `{ birth: 0, death: 0, fission: 0, fusion: 0 }`.
2. After a sequence of updates, `eventCounts()` equals the tally of the events those `update()` calls returned (sum the returned arrays by `kind` in the test and compare).
3. `eventCounts()` returns a fresh object: mutating the returned object does not change the next call's result.
4. Round trip: `Tracker.fromJSON(t.toJSON()).eventCounts()` equals `t.eventCounts()`, and after one more identical update on both the original and the restored tracker, their `eventCounts()` and their `toJSON()` are deeply equal.
5. `toJSON().counts` equals `eventCounts()`.
6. `fromJSON` does not alias its input: after `const saved = t.toJSON(); const r = Tracker.fromJSON(saved);` and one update on `r`, `saved.counts` is unchanged.

**Verify**: `pnpm vitest run packages/metrics/test/tracker.test.ts` → all pass, with `tracker.ts` still unmodified (`git status --short packages/metrics/src` prints nothing).

### Step 2: Replace the array with running totals

In `packages/metrics/src/tracker.ts`:

1. Delete the line `readonly history: LifeEvent[] = [];`.
2. Delete the `private carried` field.
3. Add, where `history` was:

```ts
  /** Life events seen so far, by kind, including those carried over from earlier segments. */
  private counts: Record<LifeEvent["kind"], number> = { birth: 0, death: 0, fission: 0, fusion: 0 };
```

4. In `update()`, replace `for (const e of events) this.history.push(e);` with `for (const e of events) this.counts[e.kind]++;`.
5. In `fromJSON()`, replace `t.carried = s.counts;` with `t.counts = { ...s.counts };`.
6. Replace the body of `eventCounts()` with `return { ...this.counts };` and keep its doc comment.

Check `packages/metrics/src/index.ts` and the rest of `packages/metrics/src` for any mention of `history` on a tracker (`grep -n "history" packages/metrics/src/*.ts`). There should be none left that refers to this class.

**Verify**: `pnpm typecheck` → exit 0. `pnpm vitest run packages/metrics/test/tracker.test.ts` → all pass, unchanged from step 1.

### Step 3: Run the wider checks

**Verify**:

- `pnpm vitest run packages/metrics packages/runner apps/lab/test/execution.test.ts` → all pass.
- `pnpm vitest run packages/sim-ref/test/golden-hashes.test.ts` → all pass (physics pins are unrelated to this change; this confirms nothing else moved).
- `grep -rn "\.history\b" packages/metrics/src` → no matches.

## Test plan

The six cases in step 1, in `packages/metrics/test/tracker.test.ts`. Case 4 is the one that protects segmented runs: a tracker restored from a checkpoint must go on counting exactly as the original does.

**Verification**: `pnpm vitest run packages/metrics` → all pass, including 6 new tests.

## Done criteria

- [ ] `pnpm typecheck` exits 0.
- [ ] `pnpm vitest run packages/metrics packages/runner apps/lab/test/execution.test.ts` exits 0.
- [ ] `grep -n "history" packages/metrics/src/tracker.ts` returns no matches.
- [ ] `packages/metrics/test/tracker.test.ts` exists with the six cases and passes.
- [ ] `git status --short` lists only the two in-scope files.
- [ ] Your report states the status for this plan's row (the operator updates the index; see the header).

## STOP conditions

Stop and report back (do not improvise) if:

- The excerpts in "Current state" do not match the live code.
- `grep -rn "\.history\b" packages apps/lab/src tools experiments tests` finds a reader of a `Tracker`'s `history` outside `tracker.ts` (something like `tracker.history` or `execution.tracker.history`). The plan assumes there is none.
- The step 1 test cannot be made to pass against the unmodified code. That means the test, not the tracker, is wrong; if two attempts fail, stop.
- Any test that compares checkpoint bytes, observer digests or stitched output fails after step 2.

## Maintenance notes

- A reviewer should compare `toJSON()` before and after: same keys, same order, same values. The `counts` object keeps the key order `birth, death, fission, fusion` because it is created with that literal and copied by spread.
- If a future feature needs recent events (a debugging view, a replay panel), keep a bounded tail in the consumer. `update()` already returns each census's events.
- Deferred: `kill()` trims the `dead` array with `splice(0, …)` once it holds 50,000 entries, which moves the whole array on every death after that. A ring buffer would fix it; nothing reads `dead` outside the class today, so removing it may also be right. That needs its own check.
