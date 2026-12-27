# Do the hunter swings repeat?

**Hunters and grazers coexisted on all six fresh seeds under the original
settings. None met the criterion for repeated swings.** On three seeds,
a large grazer peak preceded a large hunter peak at least once. No run
produced three such pairs with a grazer peak in the final 6,000 steps.
The evidence supports intermittent swings on some seeds. Regular,
sustained predator–prey cycles remain unproven.

[Replay seed 23306 in the local lab](http://localhost:5233/softroam3d/?size=hunt&food=drift100&seed=23306)
with `pnpm --filter @bl/lab dev --port 5233 --strictPort` running from this
branch. The CPU worker restarts at zero. Rendering needs WebGPU. Choose
**max** for the quickest playback. The replay rule fixed before the runs
selects the third of six full runs sorted by pair count and then seed.
This example has no qualifying pairs, although between steps 6,000 and
24,000 its grazers range from 786 to 1,581 and its hunters from 420 to 883.

## Results over 24,000 steps

All 24 CPU runs finished. Matter residual was exactly zero at all 5,784
censuses. Body labelling always converged. Coexistence means both roles
were present at every census from 6,000 through 24,000. A pair requires
a substantial rise and fall in **both** roles, with the hunter peak
500–1,500 steps later.

| Arm | Coexistence | Repeated swings | Total pairs | Time shifts matching or beating that total |
|---|---:|---:|---:|---:|
| Full | 6/6 | 0/6 | 7 | 0/35 |
| No steer | 6/6 | 1/6 | 11 | 1/35 |
| No drift | 6/6 | 0/6 | 2 | 6/35 |
| Half to reservoir | 6/6 | 1/6 | 10 | 1/35 |

Pair counts by matched seed follow. Bold entries meet the repeated-swing
rule, including its late peak requirement.

| Seed | Full | No steer | No drift | Half to reservoir |
|---|---:|---:|---:|---:|
| 23301 | 2 | **6** | 0 | 1 |
| 23302 | 2 | 2 | 0 | 1 |
| 23303 | 0 | 2 | 0 | 0 |
| 23304 | 0 | 1 | 0 | **6** |
| 23305 | 3 | 0 | 2 | 2 |
| 23306 | 0 | 0 | 0 | 0 |

In the full arm, the seven pairs outnumbered those in every time shift
(range 0–5). Hunter peaks lagged grazer peaks by 500 steps in four
pairs, 1,000 in one and 1,500 in two. This suggests some timing structure even though the swings
did not reliably persist. Removing drift reduced the pair count on three
seeds and left three tied. The two clearest runs occurred on different
seeds in different controls. Each contributed six pairs to its arm's total.
Six matched seeds cannot establish which setting drives the swings.
Feeding grounds also move on a schedule. These counts alone cannot
establish a self-sustaining oscillator or evolution of hunting.

At a looser 20% peak cutoff, the passing counts in table order were
1, 2, 0 and 1. At 30% only seed 23301 without steer passed.

The full run on seed 23305 shows why the cutoff and the observation window matter. Its
third matched pair straddled the late boundary (grazers at 17,500 and
hunters at 18,000). It misses the rule by one bin. The hunter count then dropped to
**one cell** at step 23,700 and ended at 11. Presence at every census
can include a near disappearance.

![Grazer and hunter counts in every seed and arm after step 6,000. Dots mark paired peaks.](hunter-panel.svg)

## Where this came from

[PR #233](https://github.com/clecodes/browser-life/pull/233) highlighted
seed 50. The Dec 3 scratch record (`runs/super3d/NOTE.md`, L4–L6, and the
saved job configs at `19870453`) described about four crashes and recoveries
there and weaker swings on 51. Both had already been used in a food study,
according to `runs/engine-search/2026-12-03-b/atlas.md`. The stack was
explored across several settings. L5 reran the selected L4 arm and compared
it with sight off and hunters off. L6 used 1 and 50 on the lab presets.
None of these are fresh evidence. The scratch files live outside Git.

I reran the full arm on both original seeds at the finer cadence.
Both G and H matched the saved counts at all 49 common time points on
each seed. At the fixed 25% cutoff, seed 50 had four qualifying G peaks
but just **two** matched pairs (17,000 → 18,000 and 21,000 → 21,500).
Seed 51 had one (13,000 → 13,500). Neither clears the three-pair rule.
For example, after the G peak at 9,000 in seed 50, H peaked at about
816 at 9,500. The lowest mean in the three preceding bins was about
629, above the 612 cutoff. A visible rise can miss this test.

## Panel and scoring

I fixed the panel and primary criterion before running fresh seeds on
2026-12-15. This is a small follow-up to a selected example. Seeds
**23301–23306** use the PR number and indices 01–06, outside the recorded
seed list. All four arms use the same six seeds without replacements.

The CPU reference starts the tank with 160 founders. L5 full uses kinds,
hunters, sight 6, drain 4, preyHi 16, seal 150, steer, wearShelter 3,
leakSide 1/16, leakCell 1/64 and eight feeding grounds. They slide a column
every 100 steps and jump every 8,000. The three comparisons each change
one thing.

- **No steer** omits `steer`. Cells still chase individually.
- **No drift** omits `groundsDrift`. Grounds still jump every 8,000 steps.
- **Half to reservoir** adds `corpseOut: 0.5`. Normally dead cells return
  their store to local water. This sends half (rounded down) to the
  reservoir instead. Matter stays in the tank.

The lab's `?size=hunt` defaults to the no-drift arm. Its existing
`food=drift` uses 256 and 1,000,000, a different schedule from L5.
The replay uses `food=drift100` to match L5. All other parameters follow
the tank and [§4.10 of the rules](CONTRACT-3D.md#410-reference-only-rules-hunters-corpseout-mouthdrag-optional-keys-2026-12-03-mouthdrag-2026-12-22).
No GPU simulation is involved.

1. Run 24,000 steps and sample every 100 from zero. Relabel live bodies
   at each census. H counts **all cells in bodies with at least one mouth**.
   G counts all remaining cells, including shells and young cells that
   might later grow mouths. The same lineage can contribute to both
   roles. The counts cannot identify species or confirm attacks.
2. **Coexistence** means G and H are both positive at all 181 censuses
   from step 6,000 through 24,000. This excludes the founding transient
   and does not imply continuous presence between samples.
3. **Repeated swings** require coexistence and at least three distinct
   grazer peaks followed by hunter peaks, with a matched grazer peak at
   or after 18,000. Average five censuses per bin from 6,000 through
   23,900 (36 bins). A peak must exceed both immediate neighbors and
   have a value at or below 75% of its height within three bins on
   **each** side. Match each G peak to the earliest H peak one to three
   bins later (500–1,500 steps). After a match, skip G peaks less than
   four bins after that G peak. No H peak can count twice.
4. As a secondary timing check, rotate the detected H peak indices by
   each of the 35 nonzero offsets around the 36 bins. Apply the same
   offset to all seeds. Count pairs identically, with no matches across
   the end, and total across all six runs regardless of coexistence.
   This keeps the spacing of H peaks on a circle while changing their
   alignment to G. The offsets share most of their data, and edges and
   trends matter. Treat the comparison as descriptive.
5. **Exploratory sensitivity.** After inspecting the historical reruns
   and the first fresh traces, I also scored 20% and 30% in place of
   25%, holding everything else fixed. Seed 50 passes at 20% (three
   pairs) and fails at 30% (two). Seed 51 passes neither.

## Reproduce

From this checkout with Deno 2.9.9, rescore the [archived counts](hunter-panel.jsonl)
without simulating. Each JSON line has the complete config, founder count,
G and H arrays from step zero at `every` steps, maximum absolute residual
and the final state digest after relabelling. Peak times in the report
are bin starts. The last sample checks coexistence only.

```sh
report=experiments/softroam/super3d-report.ts
data=docs/softroam-2026-11-25/hunter-panel.jsonl
deno run --no-lock --allow-read "$report" score "$data"
deno run --no-lock --allow-read "$report" plot "$data" > /tmp/hunter-panel.svg
```

To regenerate all 24 runs, use the same shell and variables. Reduce
`-P 8` for fewer concurrent CPUs. The runner checks conservation and
body labelling at every sample. Any failed check, missing run or
incomplete trace invalidates the panel.

```sh
set -eu
out=$(mktemp -d)
for seed in 23301 23302 23303 23304 23305 23306; do
  for arm in full noSteer noDrift corpseHalf; do echo "$seed $arm"; done
done | xargs -P 8 -n 2 sh -c '
  deno run --no-lock experiments/softroam/super3d-panel.ts "$1" "$2" > "$0/$1-$2.json"
' "$out"
deno run --no-lock --allow-read "$report" pack "$out" > "$out/panel.jsonl"
cmp "$data" "$out/panel.jsonl"
pnpm vitest run experiments/test/super3d-panel.test.ts
```

To check the two previously seen seeds separately, run the following.
The final digests after relabelling were `0398d8b3fde114aa` (50) and
`a6cf713177929af5` (51). Peak indices here are zero-based from 6,000,
in bins of 500.

```sh
for seed in 50 51; do
  deno run --no-lock experiments/softroam/super3d-panel.ts "$seed" full |
    deno eval --no-lock '
      import { score } from "./experiments/softroam/super3d-report.ts";
      const { seed, digest, rows } = await new Response(Deno.stdin.readable).json();
      const counts = { g: rows.map(r => r.g), h: rows.map(r => r.h) };
      for (const p of [20, 25, 30]) console.log(seed, digest, p, score(counts, p));
    '
done
```

The tests include the saved L5 census at step 500 on seed 50
(466 G and 154 H), exact control differences, agreement with the replay
preset, and example traces with and without repeated swings.
