# Soft Roam 3D, Phase A: what was built and what was measured

Date: 2026-11-28. Plan: `PLAN-3D-WEBGPU.md`. Rules: `CONTRACT-3D.md`. One day, one machine. The public write-up of the
gate is `NOTE-6.md`; this note is the engineering record.

All measurements below are on rule version 2 (commit 25033436), which corrects how very short vectors are normalised
(birth frames, spring directions, the chase aim; `CONTRACT-3D.md` section 1). Version 1 results are noted where they differ.

## What exists

- `packages/softroam3d-ref`: the CPU reference of a 3D integer particle world, 128 × 128 × 32 tiles, 8,192 cell slots.
- `packages/softroam3d-gpu`: the same rules as WebGPU compute passes (198 dispatches a step).
- `apps/lab/src/softroam3d` and `apps/lab/softroam3d/`: a WebGPU renderer and the page `/softroam3d/`, which is in the
  site build and linked from chapter 9 of the story, the journal and `/softroam/`.
- `tools/softroam3d.ts`: the gate. `tests/deno/softroam3d_golden.ts`, `softroam3d_bench.ts`, `softroam3d_render.ts`:
  the GPU checks. They need a real GPU and are not part of `pnpm test`.

Phase A only. Phases B and C of the plan are not started.

## Left out of Phase A

Light and leaves, shell cracking and toughness, grip, fear, pace, the pulse network, steering extras, and 3D growth
lattices (a body's plan is still a flat sheet that tilts with the body). Mouths, touch feeding and sight are in, as
optional keys that are off in the default world. The one-cell "speck" plan is not among the default founders (see below).

## CPU and GPU give the same bits

`deno run -A --no-lock tests/deno/softroam3d_golden.ts`, Apple M1 Max (Metal), the only GPU it has run on:

```
PASS softroam3d_golden: 22 cases, 2558 steps compared (digest and labels every step) in 78.7 s
```

The digest covers every cell field in every slot, the three resource fields and the scalars. Cases include the default
aquarium, the hunting keys, a pair across the wrap, a 64-cell single-bucket pile, an 8,192-cell chain, death and slot
reuse in one step, 1,775 brace requests granted at cap 1,024, the step counter crossing 2^32, lattice coordinates at
both ends of the i32 range, births and repulsion from vectors one or two units long, and two fuzz cases from extreme
accepted states.

## Speed

`deno run -A --no-lock tests/deno/softroam3d_bench.ts`, same machine, default aquarium advanced to 3,774 live cells,
600 steps, no readback:

| | steps/s |
|---|---|
| GPU twin | 217 |
| CPU reference | 69 |

In Chrome on the page (reported by the agent that built it, default aquarium, seed 1, 60 frames a second throughout):
GPU 118 steps/s and CPU worker 52 steps/s at about 3,500 cells; about level (171 and 178) at about 550 cells.

The plan's Phase A target is 60 to 120 steps/s at 4,000 cells. The default world levels off near 3,500 to 4,300 cells.

## The off-floor gate

Bar, fixed on 2026-11-28 before the unseen seeds were run: over 12,000 steps on four seeds, live cells at every
evaluation, residual exactly 0, and the share of live cells above 2 tiles at least 0.30 at the last step and as the
mean over the second half. A stricter reading (at least 0.30 at every evaluation from step 1,000 on) is printed
beside it. Seeds 11, 23, 37 and 58 were chosen before any of them was run. Defaults were tuned on seeds 1 and 2 only.

`deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58`:

| seed | live cells | final share | second-half mean | lowest from step 1,000 | lowest from step 0 | cells in bodies of 3+ | residual |
|---|---|---|---|---|---|---|---|
| 11 | 4,059 | 0.819 | 0.831 | 0.489 | 0.354 | 0.549 | 0 |
| 23 | 4,160 | 0.847 | 0.836 | 0.418 | 0.322 | 0.526 | 0 |
| 37 | 3,996 | 0.840 | 0.836 | 0.465 | 0.395 | 0.567 | 0 |
| 58 | 4,300 | 0.836 | 0.834 | 0.414 | 0.304 | 0.497 | 0 |

Both verdicts: pass. On rule version 1 both also passed (final shares 0.847, 0.831, 0.838, 0.835). The lows came
out the same on both versions on all four seeds. Where the versions first differ on these seeds was not measured; on
seed 1, a tuning seed, they are equal cell for cell through step 7,089.

### Controls

Founders start at their own neutral heights, so about 0.89 to 0.96 of them are above 2 tiles at step 0. To see whether
the result is only that, founders were started half a tile above the floor (share 0 at step 0), with buoyancy and
thrust each on or off. Seeds 11 and 23, 12,000 steps:

| buoyancy | thrust | final share (s11 / s23) | live cells (s11 / s23) |
|---|---|---|---|
| on | on | 0.827 / 0.835 | 4,080 / 4,185 |
| off | on | 0.658 / 0.704 | 4,058 / 4,078 |
| on | off | 0.739 / 0.908 | 153 / 185 |
| off | off | 0.193 / 0.231 | 507 / 363 |

A population started on the floor climbs to the same share as the default runs. With the restoring force off, swimming
toward food still puts 0.66 to 0.70 off the floor at the end, though the share dips to about 0.23 on the way. Without thrust the population stays near its founding size, so those
two rows say little. There is no gravity term: a cell without buoyancy does not sink by itself, which limits what
"buoyancy off" can show.

## Caveats

- Bodies persist because the one-cell plan was taken out of the default founders. With it in, it held 92 to 93% of
  cells by the end of the year on seeds 1 and 2. The share of cells in bodies of 3+ is still falling through the year
  (about 0.78 at step 2,000, 0.50 to 0.57 at step 12,000). Copy errors can rebuild a plan that reaches no keep act: on
  rule version 1, seed 23 had 2 such cells of 4,184 at step 12,000; on version 2 the four gate runs had none at any
  census line. One year cannot tell lasting bodies from a slow re-invasion.
- Almost all matter ends up held in cells; floor food is a fraction of a percent.
- Three GPU passes grow with the square of their counts (rank within a bucket, division winners, brace grants). They
  do not change results. They are the first thing to replace before Phase C (`CONTRACT-3D.md` section 11).
- Cap 65,536 and 128 × 128 × 128 have never run on a device.
- The page's failure paths (lost device, failed compile, worker error) are tested with fakes, not in a live browser.

## Reviews

Four adversarial reviews by Codex `gpt-6.2-astra` at medium effort, at the user's request for this task (the standing
rule is Sol 6.1 High): after the CPU twin, after GPU parity, before the PR, and a re-check. Findings were fixed after
each; the last re-check's findings were fixed and not reviewed again. CodeRabbit then raised 34 threads on the pull
request: 33 fixed (the short-vector one as rule version 2), one declined and kept as a documented quirk (a body's
contact-normal sum wraps past 2^21 pressing contacts; `CONTRACT-3D.md` section 12). The commits that address them,
rule version 2 included, have had no independent review.
