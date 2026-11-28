# Soft Roam 3D, Phase A: life off the floor in a water column (28 Nov 2026)

Label: **Measured**. A bar set before the data, four seeds nobody had looked at, one year and one history each. Rules we wrote.

## What was asked

NOTE-5 gave Soft Roam three levels, and the floor held 80 to 88% of cells all year. Phase A of `PLAN-3D-WEBGPU.md` takes the
world into a real water column (128 × 128 tiles, 32 deep) and asks one question with a bar written down first: across a full
seasonal year (12,000 steps) on at least four unseen seeds, do at least 30% of live cells stay off the floor (more than 2 tiles
up), with no hunger-dive rule and the matter residual exactly zero?

The rules are in `CONTRACT-3D.md`: bodies of cells joined by springs, food that enters the upper water as marine snow and sinks,
and a buoyancy gene each body inherits that pulls it toward its own neutral height (the controls below find the gene is not
needed to keep life up on one seed). The CPU reference
(`packages/softroam3d-ref`) and the WebGPU twin (`packages/softroam3d-gpu`) give the same bits every step
(`tests/deno/softroam3d_golden.ts`: 21 cases, 2,548 steps, digests and body labels equal).

## The bar

Fixed on 2026-11-28 before any unseen seed ran (`tools/softroam3d.ts`, header): a run passes when its final off-floor share and
its mean share over the second half of the year are both at least 0.30. The Phase A verdict is every one of the four runs
passing. Seeds 11, 23, 37 and 58 were chosen before looking; seeds 1 and 2, used to tune the defaults, are refused.

```
deno run -A --no-lock tools/softroam3d.ts phase-a --seeds 11,23,37,58
```

## Result

Pass on all four seeds.

| Seed | Final off-floor share | Second-half mean | Lowest at any evaluation | Cells in bodies of 3+ | Release-only cells at step 12,000 | Residual |
|---|---|---|---|---|---|---|
| 11 | 0.847 | 0.824 | 0.354 | 0.533 | 0 | 0 |
| 23 | 0.831 | 0.831 | 0.322 | 0.544 | 2 | 0 |
| 37 | 0.838 | 0.835 | 0.395 | 0.570 | 0 | 0 |
| 58 | 0.835 | 0.836 | 0.304 | 0.509 | 0 | 0 |

The run was made twice by the session that built the twin, on the code before and after its second round of review fixes, and
gave the same numbers both times, and once more on the code this page ships (base 5706f64c, kernel unchanged since 69517330),
where every row above came out identical. That last run also printed the stricter verdict: PASS, with the lowest share after
step 1,000 at 0.489, 0.418, 0.465 and 0.414 on seeds 11, 23, 37 and 58. Live cells at the end: 4,094, 4,184, 3,968 and 4,300.

## What this does not say

- **Not why, and not the gene.** Three one-year controls ran after the gate, on seed 11 alone (so on a seed now looked at), with
  the tool's control switches, at commit 69517330 (kernel identical to the code this page ships):

  | Control (seed 11) | Final off-floor share | Second-half mean | Lowest after step 1,000 | Live cells at the end | Residual |
  |---|---|---|---|---|---|
  | none (gate run above) | 0.847 | 0.824 | 0.489 | 4,094 | 0 |
  | `--buoyancy off` | 0.700 | 0.678 | 0.224 | 4,017 | 0 |
  | `--founders floor` | 0.827 | 0.829 | 0.453 | 4,080 | 0 |
  | `--thrust off` | 0.918 | 0.926 | 0.819 | 184 | 0 |

  All three pass the per-run bar. With the buoyancy gene switched off, 70% of cells still end the year off the floor, so the
  bar does not show the gene matters. Nor does swimming: with thrust off the survivors stay up too. So on seed 11 none of the
  three switches is needed to keep most life off the floor at the year's end. What does keep it up is not tested: no run took
  the falling food away or changed where it enters. Without buoyancy the share dips lower on the way (0.22 after the founding transient), which is a hint the gene
  steadies it, on one seed, unjudged. Without thrust the world ends the year with 184 cells, against about 4,000 in the other two controls; why it is so much smaller was not looked into.

  ```
  deno run -A --no-lock tools/softroam3d.ts gate --seed 11 --steps 12000 --every 2000 --buoyancy off
  deno run -A --no-lock tools/softroam3d.ts gate --seed 11 --steps 12000 --every 2000 --founders floor
  deno run -A --no-lock tools/softroam3d.ts gate --seed 11 --steps 12000 --every 2000 --thrust off
  ```
- **One year.** 12,000 steps, one history per seed. Where the world settles after that is not known.
- **The low point.** In the four gate runs every seed stayed at or above 0.30 at every evaluation, but seed 58 only just (0.304),
  inside the first 1,000 steps while the founders settle. After that every seed stayed at 0.41 or more, so the plan's stricter
  reading also passes; it was not the pre-stated bar.
- **Not evolution.** Seed 23 had two or three "release-only" cells late in the year, out of about 4,100: cells from whose
  current plan no keep act is reached walking the plan forward (the tool's definition). That walk leaves out the step back a
  plan takes when a daughter dies, so such a cell can still keep a daughter. It is a bounded count of plan copies that changed,
  not a statement that any lineage lost the ability to grow a body.
- **Not 2D Soft Roam.** The 2D levels world and this column differ in more than depth (continuous height, falling food, a
  buoyancy gene), so 80 to 88% on the floor there and about 16% here are not one change apart.

## Where to see it

`/softroam3d/` on the site: the same world on WebGPU, stepping on the GPU or on the CPU in a worker, with a button that checks
the GPU state against the CPU. It needs WebGPU to draw; a browser without it is pointed to `/softroam/`.
