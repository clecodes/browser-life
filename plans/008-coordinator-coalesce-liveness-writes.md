# Plan 008: Joins, idle polls and heartbeats no longer rewrite the coordinator's whole state file each time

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
> older branch. Work in a fresh git worktree created from the commit that
> contains plan 007's changes (ask the operator which commit that is; if 007
> has not landed, STOP).
>
> **Drift check (run first)**:
> `git diff --stat 45840520..HEAD -- apps/coordinator/lib/coordinator/queue.ex apps/coordinator/config/config.exs apps/coordinator/config/test.exs`
> Plan 007 changes two lines of `queue.ex` (the `Store.put` and `Store.put_blob`
> calls become `Store.place` and `Store.place_blob`) and adds an
> `upload_target` call. Any other difference from the excerpts below is a STOP
> condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: MED
- **Depends on**: plans/007-coordinator-lease-before-upload.md (same file; land 007 first)
- **Category**: security / perf
- **Planned at**: commit `45840520`, 2026-12-06

## Why this matters

`Coordinator.Queue` is one GenServer that every island request passes through.
After almost every request it calls `persist/1`, which serialises the whole
state (every experiment, segment, attempt and island) and writes it to
`state.bin`. Three of those requests change nothing that must survive a crash
immediately: a join, an idle poll for work, and a heartbeat. Joining needs no
credentials, so one script in a loop makes the Queue write its whole state per
request and every other island's call waits behind it (calls time out after
5 s). Idle islands poll every 5 to 10 s and busy ones heartbeat every 60 s, so
the same cost is paid constantly and grows with history.

After this plan those three requests mark the state as needing a write, and one
write happens at most every two seconds. Every real state transition still
writes before it replies, exactly as today.

## Current state

Files (all under `apps/coordinator/`):

- `lib/coordinator/queue.ex` — the GenServer. `persist/1` is at lines 3219–3238. The three call sites this plan changes are lines 947, 964 and 3084.
- `config/config.exs` — default settings. The island settings block is at lines 248–262.
- `config/test.exs` — test settings (line 44 onward sets island limits for tests).
- `test/coordinator/queue_test.exs` — Queue tests. Many read `state.bin` straight after a call and expect it written.
- `test/coordinator/config_check_test.exs` — line 101 holds a list of known config keys.

`queue.ex:3216-3238` today:

```elixir
  defp persist_drops(_s),
    do: [:dir, :index, :food_hands, :meteor_hands, :leaders_tasks, :leaders_waiting]

  defp persist(s) do
    # Resetting downstream segments can discard attempts. Keep the adapter
    # archive bounded by surviving history, including across restart.
    history = Map.get(s, :historical_islands, %{})

    s =
      if map_size(history) == 0 do
        s
      else
        referenced =
          for {_, seg} <- s.segments, a <- seg.attempts, into: MapSet.new(), do: a.island

        Map.put(s, :historical_islands, Map.take(history, MapSet.to_list(referenced)))
      end

    path = Path.join(s.dir, "state.bin")
    tmp = path <> ".tmp"
    File.write!(tmp, :erlang.term_to_binary(Map.drop(s, persist_drops(s))))
    File.rename!(tmp, path)
    s
  end
```

`queue.ex:931-947` today (every `next`, idle or not, ends in `persist`):

```elixir
  def handle_call({:next, island_id, capabilities}, _from, s) do
    now = now()

    s =
      %{s | segments: Segment.reclaim_stale(s.segments, now, lease_ms())}
      |> put_in([:islands, island_id, :last_seen], now)
      # For the operator page only (`status/0`): gating below reads the
      # request's own list, never this copy.
      |> update_in([:islands, island_id], &record_capabilities(&1, capabilities))
      |> release_gardens(now)

    {task, s} =
      if at_pending_cap?(s, island_id),
        do: {%{kind: "idle"}, s},
        else: pick_task(s, island_id, capabilities, now)

    {:reply, {:ok, task}, persist(s)}
  end
```

`queue.ex:949-969` today (heartbeat):

```elixir
      s =
        s
        |> put_in([:segments, seg_id], seg)
        |> put_in([:islands, island, :last_seen], now)

      {:reply, :ok, persist(s)}
```

`queue.ex:3083-3084` today (end of the join handler):

```elixir
    s = put_in(s, [:islands, id], island)
    {:reply, {:ok, %{id: id, token: token}}, persist(s)}
```

`queue.ex:664-671` today (the catch-all `handle_info`; a new clause must be placed **before** it):

```elixir
  def handle_info(other, s) do
    Logger.warning("queue: ignoring an unexpected message #{inspect(other, limit: 5)}")
    {:noreply, s}
  end
```

Facts to keep:

- An idle `next` computes three things that are pure functions of the stored state and the clock: reclaiming stale leases (`Segment.reclaim_stale/3`), `last_seen`, and garden releases (`release_gardens/2`, which calls the pure module `Coordinator.Garden`). If the process dies before the delayed write, the next `next` recomputes them. Losing them loses no work.
- A heartbeat only moves `heartbeat_at` and `last_seen` forward. Losing up to two seconds of that is harmless: leases expire after minutes (`lease_ms()`).
- A lost join means that island's token stops authenticating after a crash. The island client treats a 401 as "fresh" and joins again (`packages/runner/src/island.ts:274-290`).
- A `next` that **assigns** a task must still write before replying, as today. So must every other `persist(s)` call site in the file (there are 17 in total; this plan changes three).
- `pick_task/4` returns a task map. An idle result is `%{kind: "idle"}`.
- Conventions for this app are in `apps/coordinator/AGENTS.md`. Read it before editing.

## Commands you will need

Run from `apps/coordinator/` in your worktree.

| Purpose | Command | Expected on success |
|---|---|---|
| Fetch deps (fresh worktree) | `mix deps.get` | exit 0 |
| Queue tests | `mix test test/coordinator/queue_test.exs` | 0 failures |
| Full gate | `mix precommit` | exit 0 |

## Scope

**In scope** (the only files you should modify):

- `apps/coordinator/lib/coordinator/queue.ex`
- `apps/coordinator/config/config.exs`
- `apps/coordinator/config/test.exs`
- `apps/coordinator/test/coordinator/queue_test.exs`
- `apps/coordinator/lib/coordinator/config_check.ex` (register the new key, step 1)
- `apps/coordinator/test/coordinator/config_check_test.exs` (only if a test there needs the new key named)
- `apps/coordinator/README.md` (one paragraph, step 5)
- `deploy/README.md` (one sentence, step 5)

**Out of scope** (do NOT touch):

- Every other `persist(s)` call site. Assign, complete, reject, fail, publish, leave, create and the garden calls keep writing before they reply.
- The body of `persist/1` beyond the timer bookkeeping in step 2. No append log, no format change, no fsync (a separate finding).
- `pick_task/4`, `reclaim_stale`, `at_pending_cap?` and their per-call scans. Indexing them is a separate, larger change.
- `Process.flag(:trap_exit, true)` and `terminate/2`. The Queue monitors tasks and trapping exits would change which messages reach `handle_info`. Do not add either.
- `lib/coordinator/soup.ex`, `discovery.ex` and their own persistence.

## Git workflow

- This repository is jj-colocated and other agent sessions share working copies. Work only in your own worktree.
- **Do not commit, create bookmarks, push or open a PR.** Leave the changes uncommitted and report. The operator reviews (a Codex review comes before any commit in this repo) and commits.

## Steps

### Step 1: Add the setting

In `config/config.exs`, in the island settings block (lines 248–262), add a commented key:

```elixir
# How long joins, idle polls and heartbeats may wait before the queue writes
# state.bin (they change only liveness, which a restart recomputes or the
# island repeats). 0 writes at once, as every other event does.
config :coordinator, queue_persist_interval_ms: 2_000
```

In `config/test.exs`, add `queue_persist_interval_ms: 0` so every existing test keeps today's behaviour (a write before each reply):

```elixir
# Liveness-only events write at once in tests, so a test may read state.bin
# straight after a call; tests of the delay set the interval themselves.
config :coordinator, queue_persist_interval_ms: 0
```

Register the key. `lib/coordinator/config_check.ex` validates numeric settings at boot, and `test/coordinator/config_check_test.exs` scans `lib/` for every `:coordinator` config key the code reads and fails when one is neither checked by `ConfigCheck` nor listed in the test's `@not_limits`. The new key is a duration where 0 is meaningful, so add it to the `@non_negative` list in `config_check.ex` (lines 68–69 today):

```elixir
  @non_negative ~w(island_prune_after_ms island_prune_grace_ms public_status_wait_ms
                   garden_cache_wait_ms garden_letters_per_address garden_refusals_per_address)a
```

Read how `@non_negative` keys are checked in that module before adding it, and confirm 0 is accepted. If `runtime.exs` maps environment variables onto the other keys in that list, do **not** add an environment variable for this one; a config key is enough.

**Verify**: `mix test test/coordinator/config_check_test.exs` → 0 failures (after step 3 as well, since the scan only sees the key once the code reads it).

### Step 2: Add `persist_soon/1` and the flush message

In `queue.ex`:

1. Add `:flush_ref` to `persist_drops/1`'s list.
2. At the top of `persist/1`, cancel a pending flush so an immediate write is not followed by a redundant one:

```elixir
  defp persist(s) do
    s =
      case Map.pop(s, :flush_ref) do
        {nil, s} ->
          s

        {ref, s} ->
          Process.cancel_timer(ref)
          s
      end

    # (the existing body follows unchanged)
```

3. Add, directly above `persist/1`:

```elixir
  # For events that change only liveness (a join, an idle poll, a heartbeat):
  # the state is written once, at most `queue_persist_interval_ms` later,
  # however many such events arrive meanwhile. Anything a restart could not
  # recompute and an island could not repeat goes through `persist/1`.
  defp persist_soon(s) do
    case Application.get_env(:coordinator, :queue_persist_interval_ms, 2_000) do
      ms when is_integer(ms) and ms > 0 ->
        if Map.get(s, :flush_ref),
          do: s,
          else: Map.put(s, :flush_ref, Process.send_after(self(), :flush, ms))

      _ ->
        persist(s)
    end
  end
```

4. Add a `handle_info` clause **above** the catch-all at line 668, next to `handle_info(:expire_hands, s)`:

```elixir
  # The delayed write `persist_soon/1` asked for. A `:flush` that arrives after
  # an immediate write already covered it writes once more, which is harmless.
  def handle_info(:flush, s), do: {:noreply, persist(s)}
```

**Verify**: `mix compile --warnings-as-errors` → exit 0 (an "unused function persist_soon" warning is expected until step 3; if warnings-as-errors fails only for that reason, continue to step 3 and verify there).

### Step 3: Use it at the three liveness sites

1. Join (line 3084): change `persist(s)` to `persist_soon(s)`.
2. Heartbeat (line 964): change `persist(s)` to `persist_soon(s)`.
3. `next` (line 947): replace the last line of the handler with:

```elixir
    # An assignment is written before the island hears of it. An idle answer
    # changed only what the next poll recomputes: stale leases, garden
    # releases, when this island was last seen.
    s = if task.kind == "idle", do: persist_soon(s), else: persist(s)
    {:reply, {:ok, task}, s}
```

Check how `pick_task/4` shapes its result before relying on `task.kind`: read the function and confirm every return is a map with a `:kind` atom key. If a result can lack `:kind`, use `Map.get(task, :kind)`.

**Verify**: `mix test test/coordinator/queue_test.exs` → 0 failures, with no edits to existing tests (the test interval is 0, so behaviour is unchanged there).

### Step 4: Test the delay

Add a `describe "delayed writes for liveness events"` block to `test/coordinator/queue_test.exs`. In its `setup`, save the current `queue_persist_interval_ms`, set it to `60_000` (so the timer never fires during a test), and restore it in `on_exit`, following the pattern of the existing `describe "pending cap"` setup (around line 2418). Use these two helpers:

```elixir
    defp flush do
      send(Process.whereis(Queue), :flush)
      # Any call is handled after the message above, so this waits for the write.
      :sys.get_state(Queue)
      :ok
    end

    defp on_disk(dir) do
      case File.read(Path.join(dir, "state.bin")) do
        {:ok, bin} -> :erlang.binary_to_term(bin)
        _ -> nil
      end
    end
```

Tests (each uses the `dir` from the file's top-level `setup`, and `@spec_ok`):

1. **A join is not written at once, and is written by the flush.** `Queue.create_experiment(@spec_ok)` (this writes). `{:ok, a} = Queue.join(%{})`. Assert `on_disk(dir).islands` has no key `a.id`. `flush()`. Assert it now has the key.
2. **An idle poll is not written at once.** Create no experiment. Join, `flush()`, record `File.read!` of `state.bin`. Call `Queue.next_task(a.id)` and assert `{:ok, %{kind: "idle"}}`. Assert the file bytes are identical.
3. **An assignment is written at once.** Create the experiment, join, `{:ok, %{kind: "run"} = task} = Queue.next_task(a.id)`. Without flushing, assert the segment `task.segment.id` on disk has an attempt for `a.id`.
4. **A heartbeat is not written at once.** After test 3's setup, record the file bytes, call `Queue.heartbeat(task.segment.id, a.id, task.lease)`, assert `:ok` and identical bytes; `flush()`, assert the bytes changed. The Queue reads time through `Coordinator.Clock` (`queue.ex:3206`), and some tests install `Coordinator.TestClock`: if the heartbeat lands in the same millisecond as the assignment the bytes would not change, so advance time first the way the existing tests do (`Coordinator.TestClock.install/1` in a setup, then `Coordinator.TestClock.advance(1_000)` before the heartbeat; see the describe block near line 2267 for the pattern).
5. **Many liveness events make one timer.** Join three islands without flushing; assert `:sys.get_state(Queue).flush_ref` is a reference and that `Process.read_timer/1` on it returns an integer.
6. **An immediate write cancels the pending flush.** Join (pending flush), then `Queue.create_experiment(@spec_ok)`; assert `Map.get(:sys.get_state(Queue), :flush_ref)` is `nil` and the joined island is on disk.
7. **`flush_ref` is never on disk.** After test 1's flush, assert `on_disk(dir)` has no `:flush_ref` key.
8. **State survives a restart after a flush.** Join, `flush()`, `stop_supervised!(Queue)`, `start_supervised!({Queue, data_dir: dir})`, assert `Queue.authenticate(a.id, a.token)`. Model the restart on the existing test `"island tokens authenticate and state survives a restart"` (line 488).

**Verify**: `mix test test/coordinator/queue_test.exs` → 0 failures, including 8 new tests.

### Step 5: Document it

- `apps/coordinator/README.md`: where the file describes `state.bin` or island limits, add a short paragraph: joins, idle polls and heartbeats are written within `queue_persist_interval_ms` (2 s by default) instead of at once; every assignment, upload, completion and administrative change is written before the reply; after a crash an island whose join was not yet written joins again.
- `deploy/README.md`: in the paragraph "Limits that hold regardless of the proxy" (search for that phrase), add one sentence saying the same in brief.

Plain present tense, no em dashes.

**Verify**: `grep -n "queue_persist_interval_ms" apps/coordinator/README.md` → at least one match.

## Test plan

Covered in step 4. The existing suite is the regression net for unchanged behaviour: it runs with the interval at 0 and must pass without edits.

**Verification**: `mix precommit` → exit 0.

## Done criteria

- [ ] `cd apps/coordinator && mix precommit` exits 0.
- [ ] `grep -c "persist_soon(s)" apps/coordinator/lib/coordinator/queue.ex` prints `3` or `4` (three call sites, plus the definition line if it matches).
- [ ] `git diff 45840520 -- apps/coordinator/test/coordinator/queue_test.exs` shows only added lines (no existing test edited), apart from changes plan 007 made.
- [ ] The 8 new tests exist and pass.
- [ ] `git status --short` lists only files in the in-scope list.
- [ ] Your report states the status for this plan's row (the operator updates the index; see the header).

## STOP conditions

Stop and report back (do not improvise) if:

- Plan 007 has not landed in the commit you were given.
- Any excerpt in "Current state" does not match the live code (beyond plan 007's two-line change).
- An existing test fails with the test interval at 0. That means behaviour changed somewhere it should not have.
- `release_gardens/2` or `Segment.reclaim_stale/3` turns out to have an effect outside the returned state (a message sent, a file written, a cast). The plan assumes both are pure.
- `pick_task/4` can assign work and still return `%{kind: "idle"}`.
- You find you need `terminate/2` or `trap_exit` to make a test pass.

## Maintenance notes

- A reviewer should confirm that only the three named sites use `persist_soon/1`, and question any future use: the rule is "a restart recomputes it or the island repeats it".
- On a graceful stop, up to two seconds of joins, `last_seen` and heartbeats are not written. That is accepted here. If it ever matters, the fix is a deliberate shutdown hook, reviewed on its own.
- This plan removes the write, not the scans: an idle `next` still walks every segment (`reclaim_stale`, `at_pending_cap?`, the sort in `pick_task`). Indexing runnable segments is the natural follow-up and is larger.
- Also deferred from the same audit: an upper bound on an attempt's lifetime, a bound on attempts kept per segment, fsync of `state.bin`, and unpredictable choice of which segments are re-run.
