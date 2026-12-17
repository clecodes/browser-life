# Plan 007: The coordinator checks the lease before it accepts an upload, and never re-hashes stored objects inside the Queue process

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
> (`git worktree add ../bl-plan-007 origin/main`), never in a checkout another
> session is using.
>
> **Drift check (run first)**:
> `git diff --stat 45840520..HEAD -- apps/coordinator/lib/coordinator_web/controllers/api_controller.ex apps/coordinator/lib/coordinator/queue.ex apps/coordinator/lib/coordinator/store.ex apps/coordinator/lib/coordinator/segment.ex`
> If any of these files changed, compare the "Current state" excerpts against
> the live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `45840520`, 2026-12-06

## Why this matters

The coordinator's island API is reachable from the public internet (the site's
Caddy forwards `/api/*`), and anyone can join as an island. Today a joined
island can `PUT` a 256 MB body to **any** existing segment id without holding
its lease: the coordinator streams the body to disk, reads it all into memory
and digests it, and only then discovers the lease is wrong. A few dozen
parallel requests can exhaust memory or disk. Separately, when a lease holder
re-uploads an object that is already stored, the single `Coordinator.Queue`
process re-reads and re-digests the stored copy while every other island waits.

After this plan: an upload without the segment's current run lease is refused
before one byte is staged, and the Queue process only does an existence check
and a rename.

## Current state

Files (all under `apps/coordinator/`):

- `lib/coordinator_web/controllers/api_controller.ex` — the island HTTP API. `put_checkpoint/2` (lines 277–303) and `put_file/2` (lines 315–343) are the two upload actions; `with_staged/3` (line 539) streams the body to `<data dir>/tmp/<random>`.
- `lib/coordinator/queue.ex` — the single GenServer every island call goes through. `handle_call({:publish_checkpoint, ...})` (line 970) and `handle_call({:publish_file, ...})` (line 996) check the lease and store the object.
- `lib/coordinator/segment.ex` — pure segment state transitions. `find_attempt/4` (private, line 216) finds the attempt an island/lease owns.
- `lib/coordinator/store.ex` — content-addressed storage. `put/3` (line 29) and `put_blob/3` (line 59).
- `lib/coordinator/soup.ex` and `lib/coordinator_web/controllers/soup_controller.ex` — the **exemplar**: this plane already checks the lease first.

`api_controller.ex:277-296` today (lease checked only inside `Queue.publish_checkpoint`, after staging and validation):

```elixir
  def put_checkpoint(conn, %{"id" => id, "lease" => lease}) when is_binary(lease) do
    case Queue.segment(id) do
      nil ->
        conn |> put_status(404) |> json(%{error: "unknown segment"})

      seg ->
        with_staged(conn, @max_checkpoint, fn staged ->
          with {:ok, info} <-
                 Checkpoint.validate(File.read!(staged), seg.start_step + seg.steps, seg.seed),
               digest = Checkpoint.artifact_digest(info),
               state_hash = Checkpoint.state_digest(info),
               :ok <-
                 Queue.publish_checkpoint(
                   id,
                   conn.assigns.island,
                   lease,
                   staged,
                   digest,
                   state_hash
                 ) do
            {:ok, %{ok: true, digest: digest}}
          else
            {:error, why} -> {:error, "invalid checkpoint or lease: #{why}"}
          end
        end)
    end
  end
```

`api_controller.ex:315-336` today:

```elixir
  def put_file(conn, %{"id" => id, "name" => name, "lease" => lease}) when is_binary(lease) do
    cond do
      not Regex.match?(~r/^[a-z0-9_-]{1,64}\.(jsonl|tsv|json)$/, name) ->
        conn |> put_status(409) |> json(%{error: "bad file name"})

      Queue.segment(id) == nil ->
        conn |> put_status(404) |> json(%{error: "unknown segment"})

      true ->
        max = if name == "manifest.json", do: @max_manifest, else: @max_file

        with_staged(conn, max, fn staged ->
          with {:ok, metrics_version} <- manifest_metrics_version(name, staged) do
            case Queue.publish_file(
                   id,
                   conn.assigns.island,
                   lease,
                   staged,
                   name,
                   Store.sha256_file(staged),
                   metrics_version
                 ) do
```

`queue.ex:970-979` today (the store call runs inside the GenServer):

```elixir
    with seg when not is_nil(seg) <- s.segments[seg_id],
         {:ok, seg} <- Segment.publish(seg, island, lease, digest, state_hash) do
      :ok = Store.put(s.dir, digest, staged)
      {:reply, :ok, persist(put_in(s, [:segments, seg_id], seg))}
```

and `queue.ex:1002-1005`:

```elixir
    with seg when not is_nil(seg) <- s.segments[seg_id],
         {:ok, seg} <- Segment.publish_file(seg, island, lease, name, sha, metrics_version) do
      :ok = Store.put_blob(s.dir, sha, staged)
      {:reply, :ok, persist(put_in(s, [:segments, seg_id], seg))}
```

`store.ex:29-51` today (`intact?` reads and digests the whole stored object):

```elixir
  def put(dir, digest, staged) do
    dest = path(dir, digest)

    if intact?(dest, digest) do
      File.rm(staged)
    else
      File.mkdir_p!(Path.dirname(dest))
      File.rename!(staged, dest)
    end

    :ok
  end

  # The stored bytes still validate and still carry the digest they are filed under.
  defp intact?(dest, digest) do
    with {:ok, bin} <- File.read(dest),
         <<_::binary-size(12), step::little-32, _::binary>> <- bin,
         {:ok, info} <- Coordinator.Checkpoint.validate(bin, step) do
      Coordinator.Checkpoint.artifact_digest(info) == digest
    else
      _ -> false
    end
  end
```

`store.ex:59-70` today:

```elixir
  def put_blob(dir, sha, staged) do
    dest = blob_path(dir, sha)

    if File.exists?(dest) and sha256_file(dest) == sha do
      File.rm(staged)
    else
      File.mkdir_p!(Path.dirname(dest))
      File.rename!(staged, dest)
    end

    :ok
  end
```

`segment.ex:216-217`:

```elixir
  defp find_attempt(seg, kind, island, lease),
    do: Enum.find(seg.attempts, fn a -> a.kind == kind and Attempt.active?(a, island, lease) end)
```

The exemplar, `soup_controller.ex:74-90` (lease first, then stage):

```elixir
  def put_snapshot(conn, %{"id" => id, "lease" => lease}) when is_binary(lease) do
    island = conn.assigns.island

    case Soup.upload_target(id, island, lease) do
      {:ok, world, epoch} ->
        with_staged(conn, 64 + world["num"] * 64, fn staged ->
          ...
        end)

      {:error, why} ->
        conn |> put_status(409) |> json(%{error: why})
    end
  end
```

Facts to keep:

- `Store.put/3` and `Store.put_blob/3` have other users: `api_controller.ex:414` (`put_pick_log`) and `test/coordinator/store_test.exs`. **Keep both functions and their behaviour unchanged.**
- `test/coordinator/queue_test.exs` has a helper `upload/5` that calls `Queue.publish_checkpoint/6` with a staged file containing `"x"` and an arbitrary digest. `Queue.publish_checkpoint/6` and `Queue.publish_file/7` must keep their arity and keep working when the staged file is not a valid checkpoint.
- `test/coordinator_web/api_controller_test.exs:438-460` asserts these response shapes, which must not change: a garbage checkpoint under the **right** lease answers 409 with an error starting `"invalid checkpoint"`; a file PUT with a wrong lease answers 409 with exactly `%{"error" => "lease lost"}`.
- The Queue's own rule, from its moduledoc (`queue.ex:38-42`): nothing an island uploads is read or parsed inside the Queue process.
- Conventions for this app are in `apps/coordinator/AGENTS.md`. Read it before editing.

## Commands you will need

Run from `apps/coordinator/` in your worktree.

| Purpose | Command | Expected on success |
|---|---|---|
| Fetch deps (fresh worktree) | `mix deps.get` | exit 0 |
| Focused tests | `mix test test/coordinator/store_test.exs test/coordinator/segment_test.exs test/coordinator_web/api_controller_test.exs test/coordinator/queue_test.exs` | 0 failures |
| Full gate | `mix precommit` | exit 0 (warnings as errors, format, all tests) |

## Scope

**In scope** (the only files you should modify):

- `apps/coordinator/lib/coordinator/segment.ex`
- `apps/coordinator/lib/coordinator/queue.ex`
- `apps/coordinator/lib/coordinator/store.ex`
- `apps/coordinator/lib/coordinator_web/controllers/api_controller.ex`
- `apps/coordinator/test/coordinator/store_test.exs`
- `apps/coordinator/test/coordinator/segment_test.exs`
- `apps/coordinator/test/coordinator_web/api_controller_test.exs`
- `apps/coordinator/README.md` (one sentence, step 5)

**Out of scope** (do NOT touch):

- `Store.put/3` and `Store.put_blob/3` — other callers and tests depend on them as they are.
- `put_pick_log` in `api_controller.ex` — an admin-only route.
- `lib/coordinator/soup.ex`, `discovery.ex`, `garden.ex` and their controllers.
- `persist/1` in `queue.ex` and how often it runs — that is plan 008.
- `File.read!(staged)` in `put_checkpoint` (a whole-file read in the request process). It stays; after this plan only a lease holder can reach it.
- `packages/runner/src/island.ts` — the client must not need any change.

## Git workflow

- This repository is jj-colocated and other agent sessions share working copies. Work only in your own worktree.
- **Do not commit, create bookmarks, push or open a PR.** Leave the changes uncommitted in the worktree and report. The operator reviews (a Codex review comes before any commit in this repo) and commits.

## Steps

### Step 1: Add `Segment.run_lease?/3`

In `segment.ex`, directly after the `heartbeat/5` function, add a public function:

```elixir
  @doc "Whether `island`/`lease` is this segment's current run attempt, the only attempt that may upload."
  def run_lease?(seg, island, lease), do: find_attempt(seg, "run", island, lease) != nil
```

Add a test in `test/coordinator/segment_test.exs`, modelled on the existing tests in that file that build a segment and assign it: true for the assigned island and lease, false for a wrong lease, false for another island, false for a verify attempt's lease.

**Verify**: `mix test test/coordinator/segment_test.exs` → 0 failures.

### Step 2: Add `Queue.upload_target/3`

In `queue.ex`, next to `def segment(seg_id)` (line 487), add:

```elixir
  @doc "The segment `seg_id` if `island`/`lease` is its current run attempt. A read: nothing is staged or stored for a caller this refuses."
  def upload_target(seg_id, island, lease),
    do: GenServer.call(__MODULE__, {:upload_target, seg_id, island, lease})
```

Next to `def handle_call({:segment, id}, _from, s)` (line 1341), add the clause (all `handle_call` clauses must stay contiguous):

```elixir
  def handle_call({:upload_target, seg_id, island, lease}, _from, s) do
    reply =
      case s.segments[seg_id] do
        nil -> {:error, :unknown}
        seg -> if Segment.run_lease?(seg, island, lease), do: {:ok, seg}, else: {:error, "lease lost"}
      end

    {:reply, reply, s}
  end
```

It must not call `persist/1` and must not change state.

**Verify**: `mix compile --warnings-as-errors` → exit 0.

### Step 3: Check the lease first in both upload actions

In `api_controller.ex`:

`put_checkpoint/2`: replace `case Queue.segment(id) do` with `case Queue.upload_target(id, conn.assigns.island, lease) do` and handle three results:

- `{:error, :unknown}` → the existing 404 `%{error: "unknown segment"}`.
- `{:error, why}` → `conn |> put_status(409) |> json(%{error: "invalid checkpoint or lease: #{why}"})`.
- `{:ok, seg}` → the existing `with_staged(...)` body, unchanged for now.

`put_file/2`: keep the file-name check first. Replace the `Queue.segment(id) == nil` branch and the `true` branch with a `case Queue.upload_target(id, conn.assigns.island, lease)`:

- `{:error, :unknown}` → the existing 404.
- `{:error, why}` → `conn |> put_status(409) |> json(%{error: why})` (this yields exactly `"lease lost"`, which the existing test asserts).
- `{:ok, _seg}` → the existing `with_staged(...)` body.

The later `Queue.publish_checkpoint` / `Queue.publish_file` calls stay: they re-check the lease at publish time, which is still needed because the lease can be lost while the body streams.

**Verify**: `mix test test/coordinator_web/api_controller_test.exs` → 0 failures (existing tests unchanged).

### Step 4: Move the integrity check out of the Queue process

In `store.ex`, add four functions (keep `put/3`, `put_blob/3` and `intact?/2` as they are):

```elixir
  @doc """
  Removes the object stored under `digest` if it no longer validates. Reads and
  digests the stored bytes, so call it from the request process, never from
  `Coordinator.Queue`.
  """
  def drop_if_damaged(dir, digest) do
    dest = path(dir, digest)
    if File.exists?(dest) and not intact?(dest, digest), do: File.rm(dest)
    :ok
  end

  @doc "Moves `staged` into place under `digest` unless an object is already there. No read, no hash."
  def place(dir, digest, staged) do
    dest = path(dir, digest)

    if File.exists?(dest) do
      File.rm(staged)
    else
      File.mkdir_p!(Path.dirname(dest))
      File.rename!(staged, dest)
    end

    :ok
  end

  @doc "As `drop_if_damaged/2`, for a bundle file stored under its SHA-256."
  def drop_blob_if_damaged(dir, sha) do
    dest = blob_path(dir, sha)
    if File.exists?(dest) and sha256_file(dest) != sha, do: File.rm(dest)
    :ok
  end

  @doc "As `place/3`, for a bundle file."
  def place_blob(dir, sha, staged) do
    dest = blob_path(dir, sha)

    if File.exists?(dest) do
      File.rm(staged)
    else
      File.mkdir_p!(Path.dirname(dest))
      File.rename!(staged, dest)
    end

    :ok
  end
```

In `queue.ex`: change line 978 to `:ok = Store.place(s.dir, digest, staged)` and line 1004 to `:ok = Store.place_blob(s.dir, sha, staged)`. Change nothing else in those handlers.

In `api_controller.ex`:

- In `put_checkpoint/2`, inside the `with` chain, after `state_hash = ...` and before `Queue.publish_checkpoint(...)`, add the line `:ok = Store.drop_if_damaged(Queue.data_dir(), digest),` (as a `with` clause: `:ok <- Store.drop_if_damaged(Queue.data_dir(), digest),`).
- In `put_file/2`, compute the hash once into a variable (`sha = Store.sha256_file(staged)`), call `Store.drop_blob_if_damaged(Queue.data_dir(), sha)`, then pass `sha` to `Queue.publish_file`.

`Queue.data_dir/0` already exists and is already called by `with_staged/3`.

**Verify**: `mix test test/coordinator/store_test.exs test/coordinator/queue_test.exs test/coordinator_web/api_controller_test.exs` → 0 failures.

### Step 5: Document the order in one sentence

In `apps/coordinator/README.md`, find the section that describes island limits or the upload routes (search for `checkpoint` and `Island limits`). Add one sentence: an upload is refused with 409 before its body is read unless the island holds the segment's current run lease. Use plain present tense, no em dashes.

**Verify**: `grep -n "current run lease" apps/coordinator/README.md` → at least one match.

## Test plan

Add to `test/coordinator_web/api_controller_test.exs`, modelled on the existing test `"uploads need the current lease and a valid checkpoint"` (line 438), which shows how to create an experiment, join, take a task and PUT a body:

1. **Lease is checked before the body.** PUT `"garbage"` to `/api/segments/<seg>/checkpoint?island=<id>&lease=wrong` → 409 and the error ends with `"lease lost"`. (Before this plan the same request answered with a validation error, because the body was validated first. This is the regression test.)
2. **Another island cannot upload.** Join a second island. With the second island's token and id, PUT to the first island's segment using the first island's real lease → 409, error ends with `"lease lost"`.
3. **A refused upload never reaches the store.** Take a valid checkpoint body the way the existing tests build one (see how `bin1` is made in the test at line 505). PUT it with a wrong lease → 409. Then assert the store holds no object: `Path.wildcard(Path.join([Queue.data_dir(), "objects", "**", "*"]))` contains no regular file. (Check the store's directory name in `store.ex`'s `path/2` and use that.) Do not assert on the `tmp` directory: `with_staged/3` always removes its temp file, so that would pass before this change too.
4. **Unknown segment still answers 404** for both routes.
5. **File route**: wrong lease → 409 with exactly `%{"error" => "lease lost"}` (already asserted; keep it passing).

Add to `test/coordinator/store_test.exs`, modelled on the existing tests there (they have `staged/2` and `fixture/0` helpers):

6. `place/3` moves a staged file into place; a second `place/3` under the same digest leaves the first content and removes the second staged file.
7. `drop_if_damaged/2` leaves an intact object, removes an object whose bytes were overwritten out of band, and is a no-op when nothing is stored.
8. `place_blob/3` and `drop_blob_if_damaged/2`: the same three cases for a blob.

**Verification**: `mix precommit` → exit 0.

## Done criteria

- [ ] `cd apps/coordinator && mix precommit` exits 0.
- [ ] `grep -n "Store.put(" apps/coordinator/lib/coordinator/queue.ex` returns no matches, and `grep -n "Store.put_blob(" apps/coordinator/lib/coordinator/queue.ex` returns no matches.
- [ ] `grep -n "Queue.upload_target" apps/coordinator/lib/coordinator_web/controllers/api_controller.ex` returns exactly two matches.
- [ ] The tests in the test plan exist and pass.
- [ ] `git status --short` lists only files in the in-scope list.
- [ ] Your report states the status for this plan's row (the operator updates the index; see the header).

## STOP conditions

Stop and report back (do not improvise) if:

- Any excerpt in "Current state" does not match the live code.
- An existing test fails after step 3 or step 4 and the fix would change a response body or status the test asserts.
- `Queue.publish_checkpoint` or `Queue.publish_file` would need a different arity.
- You find another caller of `Store.put/3` or `Store.put_blob/3` inside `queue.ex` beyond lines 978 and 1004.
- A step's verification fails twice after a reasonable fix attempt.

## Maintenance notes

- A reviewer should check that `upload_target` neither persists nor mutates state, and that the publish calls still re-check the lease.
- `drop_if_damaged/2` deletes an object from the request process. It only deletes when the stored bytes fail their own digest, so an intact object can never be removed by an uploader. Two concurrent uploads of the same digest are safe: both renames carry identical bytes.
- Deferred, not in this plan: a cap on bytes or file count per attempt, an allowlist of bundle file names, and a collector for objects no accepted attempt references. Those need a design for what the collector must spare.
- Deferred: `put_checkpoint` still reads the whole staged file into memory (`File.read!`). Streaming validation would remove a 256 MB allocation per upload.
- Plan 008 edits `queue.ex` too. Land this plan first.
