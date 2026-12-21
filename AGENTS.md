# AGENTS.md

Guidance for every coding agent working in this repository (Claude Code reads it through `CLAUDE.md`, Codex and Gemini read it directly).

## Direction: one world, one rung

The owner's standing rules since 2026-11-23. Every agent follows them, delegated children included, until the owner changes them.

**Destination:** creatures you can watch that reproduce and evolve on their own into things nobody scripted, in worlds that can run for a long time and be shared.

1. **One world, the lowest missing rung.** The ladder in `apps/lab/src/story/ladder.ts` is the map, and its `LADDER_WORLD` names the one world. Research work (new mechanisms, probes, experiments) goes only on the lowest missing rung, in that world; maintenance, fixes and reviews are not limited by this rule. The rungs are: individuals that divide and die; heredity; selection between individuals; heredity that can invent (effects not picked from a list we wrote); creatures that visibly differ from their ancestors and between runs; it keeps going (arms races, niches). Start a new world only if a rung proves impossible in the current one, and only with the owner's yes. Side lines off the ladder also need that yes.
2. **Best-case sentence first.** Before a probe, write "if this works completely, you will see ___". The blank must be something a viewer can see on the page. If it is only a number on a dial we wrote, do not start the probe.
3. **Watch first.** A new mechanism goes on its lab page the same day, before any sweep. The owner's eye decides "interesting". Say when only an agent has watched a result.
4. **Explore loose, confirm once.** Exploring means seen seeds, a paragraph of intent and one day per probe, with no frozen plans, stop rules or long design documents. Confirm on unseen seeds only after the owner has watched and called the result interesting. Code review and exact conservation always stay.
5. **Tripwires: stop and report.** Stop and bring the owner a one-screen "where are we against the destination" when two results in a row are statistics rather than something visible, a follow-up of a follow-up is proposed, a week passes with nothing new to watch, or a probe runs past its day.

Paid compute, pushes, merges to `main` and deploys each need the owner's yes.

## What this is

An open-ended artificial-life ecology on WebGPU: closed in matter, open in energy, exact integer physics. Individuals, reproduction and heredity are *inferred* from local rules, never declared (no `Organism` class, no `reproduce()`). `docs/plan.md` records the lattice line's goal and milestones (M3 bootstrap → M4/M5 ensembles) through October 2026; the current direction is the ladder in `apps/lab/src/story/ladder.ts` and the results ledger in `apps/lab/src/experiments/ledger.ts`. Rules in prose plus the arithmetic-bounds argument: `docs/rules.md`. The Soft Roam 3D engine's rules are in `docs/softroam-2026-11-25/CONTRACT-3D.md`.

The repo is a pnpm workspace (TypeScript packages + Vite lab), a Deno toolchain for headless GPU runs, and a Phoenix app (`apps/coordinator`). It is jj-colocated with git (`.jj/`).

## Commands

```bash
pnpm install
pnpm dev                 # lab at http://localhost:5173 (/selftest.html, /island.html)
bin/dev                  # lab + coordinator together (PORT, LAB_PORT override 4000/5173)
pnpm typecheck           # tsc over packages/*/src, apps/lab/src, apps/lab/test, tests (excludes tests/deno)
node tools/ci/typecheck-tests.mjs   # typecheck packages/*/test, tools/test, experiments/test against a recorded baseline; fails on NEW errors only (--update re-records)
bin/verify               # typecheck, test-code typecheck, vitest in one go (--fast skips vitest); GPU, Playwright and mix stay separate
pnpm test                # vitest: apps/lab/test, packages/*/test, experiments/test, tools/test (4 workers locally; VITEST_MAX_WORKERS=8 or =50% to change)
pnpm vitest run packages/sim-ref/test/ref.test.ts -t "<name>"   # single test
deno run -A tests/deno/gpu_golden.ts    # GPU vs CPU reference, bit for bit (native WebGPU)
deno run -A --no-lock tests/deno/softroam3d_golden.ts   # Soft Roam 3D: GPU twin vs CPU reference, every step, plus selected pinned digests
npx playwright test      # browser golden (tests/e2e), Chrome with WebGPU flags; BL_ALL_ENGINES=1 adds firefox/webkit
BL_E2E_PORT=5241 npx playwright test   # a second worktree on its own port (default 5174; strictPort, never reuses a server)
cd apps/coordinator && mix test         # or `mix test test/coordinator/queue_test.exs`
cd apps/coordinator && mix precommit    # warnings-as-errors, format, test
pnpm gen:prereg          # frozen since 2026-09-27: refuses to rewrite the generated sections (see Pre-registration below)
pnpm gen:cards           # redraw the link-preview cards (site + one per world) with Chrome/WebGPU; then look at them
```

Run `pnpm install` before any `deno run` in a fresh checkout (deno 2.9 otherwise writes `workspaces` into package.json). Tests that start deno pass `--no-lock` (`tools/test/deno-no-lock.test.ts` checks; a launcher or coordinator a test starts that runs deno itself gets the PATH shim in `tests/deno/lib/no_lock_deno.ts`), but a top-level `deno run`, or a tool that starts deno, still writes a stale deno.lock: when package.json deps change, update it deliberately (`deno cache --frozen tools/stitch.ts` fails while it is stale).

`tests/deno/*.ts` are standalone scripts (not `Deno.test`); run each with `deno run -A tests/deno/<name>.ts`. Several need a real GPU; `coordinator_integration.ts` spawns `mix phx.server` against a scratch data dir.

Experiment CLIs (`tools/`, all Deno, native WebGPU): `run.ts` (write run bundles to `runs/<experiment>/<preset>/<condition>/seed-<n>/`), `analyze.ts` (ensemble analysis), `bootstrap.ts` (M3 MAP-Elites search), `retest.ts`, `calibrate.ts`, `island.ts` (headless island), `stitch.ts` (coordinator segments → bundles). Usage is in each file's header comment and in README.md. `runs/` is gitignored and can hold very large outputs.

## Architecture

**Package imports.** `@bl/*` resolve to `packages/*/src/index.ts` via four separate maps that must stay in sync: `tsconfig.json` paths, `vitest.config.ts` aliases, `deno.json` imports, and `apps/lab/vite.config.ts` aliases. There is no build step for packages.

**Two implementations of one rule set.**
- `packages/sim-ref/src/step.ts` is the executable specification (CPU).
- `packages/sim-gpu/src/shaders.ts` (WGSL) must match it bit for bit. `packages/sim-gpu/src/golden.ts` defines golden cases and runs on any WebGPU host (Deno, browser `/selftest.html`, Playwright).
- `packages/sim-ref/test/golden-hashes.test.ts` pins state hashes per `RULE_VERSION` (in `packages/schema/src/config.ts`). Any change to dynamics changes the hashes: an intended rule change bumps `RULE_VERSION` and re-pins deliberately. A change that isn't meant to alter dynamics must leave every pin untouched — new optional `WorldConfig` keys stay absent from `defaultConfig()` so existing configs hash identically.
- All arithmetic is integer (u32 matter, fixed-point controllers, counter-based PRNG keyed on seed/step/cell, stochastic rounding with remainders to the source). Conservation residual is exactly zero. Keep new arithmetic inside the bounds listed in `docs/rules.md` (`MATTER_MAX`, `POOL_MAX`, `mulShr` limits); `validateConfig`/`validateState` enforce them.

**A second engine with its own rule set: Soft Roam 3D.** The rules above govern the lattice only. The 3D engine is separate code under a separate version.
- `packages/softroam3d-ref/src/kernel.ts` is its executable specification (CPU). `packages/softroam3d-gpu` (WGSL in `src/wgsl.ts`, passes in `src/passes.ts`) must match it bit for bit.
- Its version is `R3_RULE_VERSION` in `packages/softroam3d-ref/src/layout.ts`, part of every digest. `packages/softroam3d-ref/test/pins.test.ts` pins state digests: an intended rule change bumps `R3_RULE_VERSION` and re-pins deliberately; any other change must leave every pin untouched. The lattice's `RULE_VERSION` and `golden-hashes.test.ts` say nothing about this engine.
- `deno run -A --no-lock tests/deno/softroam3d_golden.ts` compares GPU and CPU after every step and asserts the pinned digests of selected cases (not all: the mixed-chase case only compares the two engines), so after a change run it and `packages/softroam3d-ref/test/pins.test.ts` both (`--per-stage` narrows a mismatch to a stage).
- Rules and arithmetic bounds are stated in `docs/softroam-2026-11-25/CONTRACT-3D.md`. Where it and the code disagree the code is the specification, so a rule change updates that document in the same change.
- `tools/softroam3d.ts` runs it headless; the page is `apps/lab/softroam3d/` (code in `apps/lab/src/softroam3d/`).

**Packages.** `schema` (config, presets, layout, genome, worlds, checkpoint encoding, migration/exchange, M3 founder set) → `sim-ref`, `sim-gpu` → `metrics` (census, tracker, collectives, activity, complexity, stats; runs on readbacks) → `runner` (conditions, `runExperiment`, observers, stitching, island client) and `search` (MAP-Elites, gates). `lineage` (schema, sim-ref) is the lineage inspector's genotype core: keys, ancestry, mutation replay, the controller probe, and the mutation-edge store the lab keeps. `runner` code runs unchanged in browsers and Deno. `softroam3d-ref` and `softroam3d-gpu` are the Soft Roam 3D engine's CPU and WebGPU twins; they stand apart from the chain above (the GPU twin imports only `softroam3d-ref`).

**Checkpoints and replay.** A checkpoint artifact carries physics state and observer state together, under one digest. Segmented runs must equal a continuous run byte for byte (`tests/deno/segments.ts`, `tests/deno/stitch.ts`); this determinism is what makes distributed verification possible.

**Archipelago.** `apps/coordinator` (Phoenix, JSON API under `/api`, static status page `priv/static/index.html`) hands islands segment tasks. `Coordinator.Queue` does scheduling, `Coordinator.Segment` owns segment state transitions, and `Coordinator.Store` is content-addressed storage for checkpoints (`.blck`) and bundle files. A fraction of segments is re-run by a second island and compared by state hash. Islands are `apps/lab/island.html` (browser) or `tools/island.ts` (Deno), both via `packages/runner/src/island.ts`. `apps/coordinator/AGENTS.md` has Phoenix/Elixir/OTP conventions to follow there; everything between its `usage-rules` markers is generated by `mix usage_rules.sync` (config in `mix.exs`), so rerun that after dependency changes rather than editing the section. `mix usage_rules.search_docs "<term>" -p <pkg>` searches hexdocs for the coordinator's deps.

**Lab.** `apps/lab/src/sim.worker.ts` owns the WebGPU device, frame loop, rendering and OPFS storage. `apps/lab/src/execution.ts` owns census cadence, observer integrity, checkpoint settlement and replay traversal. State-changing messages run through `exclusive()`, which waits for in-flight frame execution; generation identity invalidates stale readbacks.

**Pre-registration.** `experiments/endpoints.ts` is the source of truth for primary endpoints, held-out observables and activity thresholds, and `tools/analyze.ts` executes it. The generated sections of `experiments/preregistration.md` (between `GENERATED` markers) come from `pnpm gen:prereg`, and `experiments/test/prereg-sync.test.ts` fails when they are stale. Edit `endpoints.ts` and regenerate; never hand-edit inside the markers. The doc is frozen (2026-09-27): its SHA-256 is recorded in `experiments/FROZEN`, `pnpm gen:prereg` now refuses to rewrite the generated sections, and every change goes in a dated amendment section.

**Analysis scale.** Run bundles can be hundreds of MB per run (for example `lineages.tsv`). Analysis tools stream per census rather than loading whole tables; keep new analysis code streaming.

## Codex reviews

Reviews by Codex use **Sol 6.2 at High effort**, not Astra (standing instruction; moved from Sol 6.1 to 6.2 on 2026-12-09, and Sol replaced the earlier `gpt-6-astra` policy on 2026-10-03). Run them read-only at phase boundaries and always before committing:

```bash
codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -s read-only -C <checkout> - < prompt.md > review.txt
```

Use `< /dev/null` when the prompt is an argument (otherwise codex waits on stdin) and `-o <file>` for the final message. Historical "Astra review" comments in the code are provenance for past reviews; leave them. Delegated agents and workspaces follow the same rule.
