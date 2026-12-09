# Plan 010: The discovery validator runs without the coordinator's secrets and without blanket Deno permissions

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
> (`git worktree add ../bl-plan-010 origin/main`), never in a checkout another
> session is using.
>
> **Drift check (run first)**:
> `git diff --stat 45840520..HEAD -- Dockerfile.coordinator apps/coordinator/lib/coordinator_web/controllers/discovery_controller.ex tools/test/coordinator-image.test.ts tools/lib/discovery-pin.ts`
> If any of these changed, compare the "Current state" excerpts against the
> live code before proceeding; on a mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S (step 1), M with the image work (steps 2–4 need Docker)
- **Risk**: MED. Both parts change how every validator run starts, and a validator that cannot start fails quietly: results simply stay unaccepted. Step 1 therefore has an end-to-end check, not only unit tests
- **Depends on**: none
- **Category**: security
- **Planned at**: commit `45840520`, 2026-12-06

## Why this matters

When a discovery worker uploads a result, the coordinator checks it by running
a TypeScript validator as a child process. That validator parses and replays
files the worker supplied. Today the child is started with `deno run -A`
(every permission: all files, network, environment, subprocesses) and it
inherits the coordinator's whole environment, which holds the cookie signing
key, the admin token and the discovery join token. A parsing or replay bug
that a worker's upload can reach would therefore be able to read those secrets
and send them anywhere.

After this plan the child receives only the environment variables it needs,
and in the production image it may only read its own files and start one
known program.

## Current state

- `apps/coordinator/lib/coordinator_web/controllers/discovery_controller.ex` — `run_validator/1` (lines 229–290) copies the uploaded files into a temp directory under the discovery data dir and runs the validator command on them.
- `Dockerfile.coordinator` — line 34 sets the validator command for the image.
- `apps/coordinator/config/runtime.exs:165-177` — reads `BL_DISCOVERY_VALIDATOR`; without it, in a source checkout, falls back to `deno run -A <repo>/tools/discovery.ts check-attempt`.
- `tools/discovery.ts` — `checkAttemptCmd` (lines 570–588) is the validator. It reads the manifest, case, optional initial artifact and the attempt directory given on the command line, and calls `validateAttempt(..., pinnedValidator(REPO))`.
- `tools/lib/discovery-pin.ts` — `pinCall` (lines 77–99) starts a **child Deno process** to run the pinned case script.
- `tools/test/coordinator-image.test.ts` — the image gate. Lines 366–383 run the validator inside the built image.

`discovery_controller.ex:264` today (no `env:` option, so the child inherits everything):

```elixir
          task = Task.async(fn -> System.cmd(cmd, argv, stderr_to_stdout: false) end)
```

`Dockerfile.coordinator:33-34` today:

```dockerfile
ENV HOME=/app PHX_SERVER=true PORT=4000 BL_DATA_DIR=/data BL_DISCOVERY_DATA_DIR=/data-discovery \
    BL_DISCOVERY_VALIDATOR="/usr/local/bin/deno run -A --cached-only --lock=/opt/browser-life/discovery-validator.lock --frozen --config /opt/browser-life/deno.json /opt/browser-life/tools/discovery.ts check-attempt"
```

Also from `Dockerfile.coordinator` (lines 23–24, 30): `COPY --from=deno /deno /usr/local/bin/deno`, `ENV DENO_DIR=/opt/browser-life/.deno DENO_NO_UPDATE_CHECK=1`, and the validator's sources and module cache all live under `/opt/browser-life`.

`tools/lib/discovery-pin.ts:77-84` today (the child the validator starts):

```ts
export async function pinCall<T>(repoRoot: string, verb: string, request: unknown, timeoutMs = 0): Promise<T> {
  const root = resolve(repoRoot);
  const child = new Deno.Command(Deno.execPath(), {
    args: ["run", "--allow-read", `--config=${join(root, PIN_DIR, "deno.json")}`, "--no-lock", "--no-remote", "--no-npm", join(root, PIN_SCRIPT), verb],
    cwd: root,
    stdin: "piped",
    stdout: "piped",
    stderr: "piped",
  }).spawn();
```

`tools/test/coordinator-image.test.ts:373` today (this line assumes the command contains `-A`; it must change with the Dockerfile):

```ts
      const flags = command.slice(command.indexOf("-A") + 1, command.indexOf("/opt/browser-life/tools/discovery.ts"));
```

What the validator needs, as read from the code at planning time:

- **Read**: `/opt/browser-life` (sources, the vendored pin, the Deno cache in `DENO_DIR`) and the temp directory `run_validator/1` creates, which is `<discovery data dir>/tmp/val-…` (in the image: under `/data-discovery`).
- **Run**: the Deno binary itself (`Deno.execPath()`, `/usr/local/bin/deno` in the image), for `pinCall`. Deno's documentation says `Deno.execPath()` needs read permission, so the binary's path belongs in the read list as well as the run list.
- **Write, network**: none. The verdict is one JSON line on stdout.
- **Environment**: the `check-attempt` path reads no variable itself (`Deno.env.get` in `tools/discovery.ts` appears only in `freeze` at line 107 and in the admin helpers at line 592). Deno itself uses `DENO_DIR` and `DENO_NO_UPDATE_CHECK`, read by the runtime, not by script permission.

The names of the secret variables (values never appear in this plan and must never be written into code, tests or logs): `SECRET_KEY_BASE`, `BL_ADMIN_TOKEN`, `BL_DISCOVERY_JOIN_TOKEN`, `BL_GARDEN_ISLAND_TOKEN`. They are set in `compose.dokploy.yaml`.

Conventions: Elixir conventions for this app are in `apps/coordinator/AGENTS.md`; read it first. The image gate's own description is in `deploy/README.md`, section "Coordinator image gate".

## Commands you will need

| Purpose | Command (from) | Expected on success |
|---|---|---|
| Fetch deps | `mix deps.get` (`apps/coordinator/`) | exit 0 |
| Coordinator gate | `mix precommit` (`apps/coordinator/`) | exit 0 |
| JS deps | `pnpm install` (repo root) | exit 0 |
| Image gate (needs Docker) | `BL_REQUIRE_COORDINATOR_IMAGE=1 <image id variable>=<id> pnpm vitest run tools/test/coordinator-image.test.ts` (repo root) | all pass, none skipped |

The image gate does not build the image itself: it tests an image you built and name by its ID. Before running it, read the header of `tools/test/coordinator-image.test.ts` (lines 1–40) for the name of the environment variable that carries the image ID and its required form, and `.github/workflows/coordinator-image.yml` for the exact build and test commands CI uses (`docker build --file Dockerfile.coordinator --iidfile …`). `BL_REQUIRE_COORDINATOR_IMAGE=1` turns a missing or invalid ID into a failure instead of a skip; always set it, so a skipped run cannot pass for a green one. If `pnpm` fails with a Node library error on this machine, prefix commands with `PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH`.

## Suggested executor toolkit

- Deno's permission flags changed across 2.x. Before writing step 2, check the exact syntax for path-scoped `--allow-read` and program-scoped `--allow-run` for Deno 2.9 in the Deno documentation (use the `context7` documentation tool if you have it), and confirm with `deno run --help` inside the image.

## Scope

**In scope** (the only files you should modify):

- `apps/coordinator/lib/coordinator_web/controllers/discovery_controller.ex`
- `apps/coordinator/test/coordinator_web/discovery_validator_env_test.exs` (create)
- `Dockerfile.coordinator`
- `tools/test/coordinator-image.test.ts`
- `deploy/README.md` (the "Coordinator image gate" section only)

**Out of scope** (do NOT touch):

- `tools/discovery.ts`, `tools/lib/discovery-pin.ts`, `tools/discovery-pin-case.ts`, anything under `vendor/` and `deploy/discovery-validator.lock`. These are covered by a source-closure digest and a vendored pin; changing them changes what recorded discovery results were validated against.
- The development fallback in `apps/coordinator/config/runtime.exs:171-176` (`deno run -A` in a source checkout). Step 1's environment scrub covers it; its flags stay.
- `compose.dokploy.yaml`.
- The validator's 300 s timeout and verdict parsing.

## Git workflow

- This repository is jj-colocated and other agent sessions share working copies. Work only in your own worktree.
- **Do not commit, create bookmarks, push or open a PR**, and do not push or deploy any image. Leave the changes uncommitted and report. The operator reviews (a Codex review comes before any commit in this repo) and commits.

## Steps

### Step 1: Give the child an allowlisted environment

In `discovery_controller.ex`, add a public, documented, pure function and use it in `run_validator/1`:

```elixir
  # The only variables the validator's process sees. Everything else the
  # coordinator was started with, its secrets included, is cleared: the
  # validator replays files a worker uploaded.
  @validator_env_keep ~w(PATH HOME LANG LC_ALL TMPDIR DENO_DIR DENO_NO_UPDATE_CHECK)

  @doc false
  def validator_env(env \\ System.get_env()) do
    for {name, _} <- env, name not in @validator_env_keep, do: {name, nil}
  end
```

`System.cmd/3`'s `:env` option takes a list of `{name, value}` pairs, and a `nil` value removes that variable from the child's environment. Change line 264 to:

```elixir
          env = validator_env()
          task = Task.async(fn -> System.cmd(cmd, argv, stderr_to_stdout: false, env: env) end)
```

Create `apps/coordinator/test/coordinator_web/discovery_validator_env_test.exs` (`use ExUnit.Case, async: true`) with:

1. `validator_env(%{"PATH" => "/bin", "SECRET_KEY_BASE" => "x", "BL_ADMIN_TOKEN" => "y", "BL_DISCOVERY_JOIN_TOKEN" => "z", "BL_GARDEN_ISLAND_TOKEN" => "w", "DENO_DIR" => "/d"})` returns a list that contains `{"SECRET_KEY_BASE", nil}`, `{"BL_ADMIN_TOKEN", nil}`, `{"BL_DISCOVERY_JOIN_TOKEN", nil}`, `{"BL_GARDEN_ISLAND_TOKEN", nil}` and contains no entry for `"PATH"` or `"DENO_DIR"`.
2. An end-to-end check that a child really cannot see a cleared variable: `System.put_env("BL_PLAN_010_PROBE", "present")` (remove it in `on_exit`), then `System.cmd("sh", ["-c", "printf %s \"${BL_PLAN_010_PROBE-absent}\""], env: CoordinatorWeb.DiscoveryController.validator_env())` returns `{"absent", 0}`.

Use the dummy strings above exactly; never a real value.

**Verify (unit)**: `cd apps/coordinator && mix test test/coordinator_web/discovery_validator_env_test.exs` → 2 tests, 0 failures. Then `mix precommit` → exit 0.

**Verify (end to end, required)**: the unit tests do not show that a real validator still starts with the reduced environment. `tests/deno/discovery_plane.ts` does: it starts a real coordinator from the source checkout, which runs the validator through this code path, and drives a campaign through it. Its header gives the command:

```
pnpm build:discovery && deno run -A --no-lock tests/deno/discovery_plane.ts --no-browser
```

Run it from the repository root (it needs `deno`, `mix` and a few minutes; `--no-browser` skips the Chrome part; `--no-lock` keeps it from rewriting `deno.lock`, and if the script refuses that flag, run it as its header says and then restore `deno.lock` with `git checkout -- deno.lock`). It must pass. If it fails with results left unaccepted or a validator error, the allowlist is missing a variable the validator needs: find its name in the error, and treat it as the STOP condition below rather than adding it yourself. If this machine cannot run the script at all (no `deno`, no `mix`), report step 1 as unverified end to end; do not call the plan done.

**Steps 2–4 need Docker.** If Docker is not available, finish step 1, mark this plan `BLOCKED (step 1 done; image steps need Docker)` in the index and report.

### Step 2: Replace `-A` in the image

In `Dockerfile.coordinator` line 34, replace `-A` with scoped permissions: read access to `/opt/browser-life`, `/data-discovery` and the Deno binary `/usr/local/bin/deno` (for `Deno.execPath()`), and run access to `/usr/local/bin/deno` only. No `--allow-net`, `--allow-write`, `--allow-env`, `--allow-ffi` or `--allow-sys`. With the flag syntax confirmed in the toolkit step, the intended shape is:

```
/usr/local/bin/deno run --allow-read=/opt/browser-life,/data-discovery,/usr/local/bin/deno --allow-run=/usr/local/bin/deno --cached-only --lock=... (rest unchanged)
```

Keep every other flag and the order of the remaining arguments unchanged. The command is split on single spaces by `runtime.exs:169`, so no flag value may contain a space.

**Verify**: `docker build --file Dockerfile.coordinator --tag bl-plan-010 .` → exit 0.

### Step 3: Update the image gate

Read these parts of `tools/test/coordinator-image.test.ts` first: the helper `deno(name, script, extra, cached)` at lines 206–212, and the test `"validator runs from the image's cache"` at lines 366–383. The helper is:

```ts
  function deno(name: string, script: string, extra: string[] = [], cached = false) {
    const env = cached ? [] : ["-e", "DENO_DIR=/tmp/deno-probe"];
    const lock = extra.some((f) => f.startsWith("--lock")) ? [] : ["--no-lock"];
    return d(["exec", "-i", ...env, name, "/usr/local/bin/deno", "run", ...lock, "-A", ...extra, "-"], 90_000, script);
  }
```

It always passes `-A` itself, so it cannot be used to test scoped permissions. `d([...docker args], timeoutMs, stdin)` is the lower-level call; use it directly for the new checks.

1. **Line 373.** Today: `const flags = command.slice(command.indexOf("-A") + 1, command.indexOf("/opt/browser-life/tools/discovery.ts"));`. Replace with two lists taken from the command between `"run"` and the script path: `allow` = the entries starting with `--allow-`, and `flags` = the rest (the `--cached-only`, `--lock=…`, `--frozen`, `--config …` entries, in order). The two existing helper checks after it (lines 374 and 380) keep using `flags` and must still pass unchanged.
2. **Assert the shape of the command**, in the same test: it contains neither `-A` nor `--allow-all`; `allow` has exactly one `--allow-read=` entry and one `--allow-run=` entry; nothing in `allow` starts with `--allow-net`, `--allow-write`, `--allow-env`, `--allow-ffi` or `--allow-sys`.
3. **New test: the scoped flags deny the environment.** In the same `describe`, run a probe under the validator's own flags, with `d` directly:

```ts
      const probe = d(["exec", "-i", primary, "/usr/local/bin/deno", "run", ...allow, ...flags, "-"], 90_000,
        `try { Deno.env.get("BL_ADMIN_TOKEN"); console.log("readable"); } catch { console.log("denied"); }`);
```

   Expect exit status 0 and output ending in `denied`. The container already has that variable set to a synthetic value (see how `secretList` is built near the top of the file); never print or assert on its value.
4. **New test: the pinned case runs through `pinCall` under the scoped flags.** The existing checks never reach the child process `pinCall` starts when the validator itself is sandboxed. Add:

```ts
      const viaPin = d(["exec", "-i", primary, "/usr/local/bin/deno", "run", ...allow, ...flags, "-"], 90_000,
        `import { pinCall } from "file:///opt/browser-life/tools/lib/discovery-pin.ts"; console.log(JSON.stringify(await pinCall("/opt/browser-life", "freeze-check", { cases: [] })));`);
```

   Expect exit status 0 and the last output line to parse to `{ checks: [] }` (the same request and reply the existing direct check at line 380 uses). This is the test that proves `--allow-run` and the read list are sufficient for a real validation's subprocess.

**Verify**: the image gate command from "Commands you will need" → all tests pass and none is skipped, including the existing "validator runs from the image's cache" and the two new ones.

### Step 4: Run a real validation in the image, if the tooling allows

Steps 1 and 3 together cover the path: step 1's end-to-end run exercises a full validation with the reduced environment, and step 3's `pinCall` test exercises the subprocess under the scoped flags. One combination is still untested: a full validation under the scoped flags. If `tests/deno/discovery_plane.ts` leaves an attempt directory on disk with `--keep` (read its header), copy one attempt's `manifest.json`, `case.json`, `initial.blck` and `attempt/` into the running test container under `/data-discovery/tmp/plan-010/` and run the image's validator command on them. A printed verdict line `{"valid":true,…}` is the pass condition. If the script keeps nothing usable, say so in your report and list this as the one unverified combination; do not invent a fixture.

**Verify**: your report states which of the two happened, with the verdict line if there was one.

### Step 5: Document

In `deploy/README.md`, section "Coordinator image gate", in the bullet "Started as deployed", add to the list of what is checked: the validator runs with read access to its own tree and the discovery volume and may start only Deno, with no network, write or environment access, and the coordinator clears its own environment (secrets included) from the validator's process. Plain present tense, no em dashes.

**Verify**: `grep -n "clears" deploy/README.md` → at least one match in that section.

## Test plan

- `apps/coordinator/test/coordinator_web/discovery_validator_env_test.exs`: the two tests in step 1.
- `tools/test/coordinator-image.test.ts`: the added assertions and the two new tests in step 3 (environment denied; `pinCall` works under the scoped flags). Model them on the surrounding tests in the same `describe` block.
- Existing tests that must stay green: all of `mix precommit`; the whole image gate.

## Done criteria

- [ ] `cd apps/coordinator && mix precommit` exits 0.
- [ ] `grep -n "env: env" apps/coordinator/lib/coordinator_web/controllers/discovery_controller.ex` returns one match.
- [ ] `grep -c -- " -A " Dockerfile.coordinator` prints `0`.
- [ ] The image gate passes with the skip-to-failure variable set.
- [ ] `tests/deno/discovery_plane.ts --no-browser` passed after step 1 (or the report says plainly that it could not be run).
- [ ] Step 4's outcome is in the report.
- [ ] `git status --short` lists only files in the in-scope list.
- [ ] No secret value appears in any changed file (`git diff` shows only variable names).
- [ ] Your report states the status for this plan's row (the operator updates the index; see the header).

## STOP conditions

Stop and report back (do not improvise) if:

- The excerpts in "Current state" do not match the live code.
- Under the scoped flags the validator fails with a permission error that names something outside this list: read of `/opt/browser-life` or `/data-discovery`, run of `/usr/local/bin/deno`. Report the exact denied permission; do not widen the flags beyond one named path or program, and never add `--allow-env` without a list, `--allow-net`, or `-A`.
- Making the child process work would require editing `tools/lib/discovery-pin.ts`, `tools/discovery.ts` or anything under `vendor/`.
- The validator needs an environment variable that is not in `@validator_env_keep`. Report its name instead of adding it.
- `tests/deno/discovery_plane.ts` passes on untouched `origin/main` and fails after step 1.

## Maintenance notes

- A reviewer should check that the allowlist in `@validator_env_keep` contains no secret-bearing name, and that nothing prints the child's environment.
- Deno documents that a program started through `--allow-run` is not itself sandboxed. Here the only runnable program is Deno, and `pinCall` starts it with `--allow-read` only, so the child is narrower than its parent. If `pinCall`'s arguments ever change, review this again.
- If the validator ever needs a new input location (for example a second data directory), add that one path to `--allow-read` and to this plan's list in `deploy/README.md`.
- The development fallback in `runtime.exs` still uses `-A`. With the environment cleared it can no longer read the coordinator's secrets from its environment, but it can read files. That is acceptable for a developer's machine and was left alone on purpose.
