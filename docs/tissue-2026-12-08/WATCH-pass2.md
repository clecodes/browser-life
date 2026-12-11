# Tissue world: what to watch (2026-12-09)

**Verdict: the claim is refuted.** Only rung 1 (cells) was built, and it did not pass. Rungs 2 (mortar, clusters) and 3 (flow, erosion, vessels) do not exist: the kernel throws if their flags are set.

## Open it
```
cd /Users/nicholas/develop/browser-life-tissue/apps/lab && PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH pnpm exec vite --port 5297 --strictPort
```
Then http://localhost:5297/tissue/ (dev server only; the page is not in the production build). The seed is set with the seed box; `?seed=` is ignored.

## What to look at
- **Left pane, full world, phases view (default).** Blue worm-like chains and blobs, most with red/orange nuclei dots along them, drifting for the first ~12,000 steps (about 20 s). A red/orange slab sits on the left wall; the right quarter is empty. It looks like a spotted labyrinth, not a set of separate cells.
- **Right pane, "No food".** Goes blank within a few thousand steps. This is the only ablation offered (mortar, flow and erosion are listed "not offered").
- **Food and waste view.** Left: ghost blobs on faint green. Right: uniform pink (waste). The flow speed and pressure choice is disabled because that rung is not built.
- **Does it keep changing?** Yes. Between snapshots 1,000 steps apart, about a third of the body area and 55 to 65% of the nucleus area differ (seeds 41, 42, steps 6,000 to 12,000). It is churn, not freezing.

## Measures, seen and unseen seeds (12,000 steps, working dials, my own script, not measure.ts)
Matter residual is 0 and the per-site capacity holds at every step, on all runs. The 19 tests pass; they assert residual 0 every step (500 to 600 steps, not the full 12,000) and determinism.

| seed | bodies at 12k | nuclei | bodies with 2+ nuclei | largest body (sites) | my splits / balanced / persistent / re-merged | merges |
|---|---|---|---|---|---|---|
| 1 | 22 | 132 | 16 | 1480 | 110 / 40 / 43 / 89 | 340 |
| 2 | 32 | 135 | 22 | 2219 | 122 / 43 / 62 / 83 | 313 |
| 3 | 23 | 132 | 14 | 1819 | 111 / 27 / 43 / 80 | 314 |
| 41 | 31 | 146 | 20 | 2575 | 136 / 52 / 49 / 107 | 357 |
| 42 | 33 | 137 | 20 | 1493 | 132 / 40 / 58 / 92 | 364 |

Seeds 1, 2, 3 were never gated with these dials (and 41, 42 are fresh), so none of this is a gate result.

## Is "division" real? No.
- measure.ts and my script disagree on counts (measure.ts: 12 / 27 / 18 divisions on seeds 1-3; mine: 110-136 splits). They agree on the picture: most splits are small buds (about 60%) and most split pairs (80 to 107 of 110 to 136) fuse again within 1,000 steps, while merges run at 313 to 364 per run.
- Daughters keep nuclei, but bodies are not cells: 93 to 96% of body area sits in bodies with two or more nuclei, up to 6+ in the big ones, and the largest body is 1,500 to 2,500 sites (the seeded droplet is about 49).
- The cause is the amendment's extrusion rule. With `extrudeMax 0` the same seeds stay at exactly 36 frozen droplets of about 44 sites, no splits at all. With it, droplet material rises from about 12,000 to about 51,600 units. The growth is real; what it grows is chains that bead, bridge, break and re-fuse. The spec's own rule ("a body whose neck thins with a core fleck each side") was not met, which is why the gate was withheld.
- The amendment is also a tuned rule set: a new virtual-water wall rule (not in the review's routes), two dead route keys left at 0, about 14 calibration rounds against a cap of 6, and dials that collapse the grid into fused blobs if A0, kSynH16 or extrudeMax move by one step. Calibration was on seen seeds 11 to 13 and the cells criteria passed on only 2 of 3 of them.

## Ablations and seeding
- **No food:** every shell body is gone by step ~6,000 on all five seeds. Food does matter, so this part is real.
- **No extrusion:** nothing divides (above). This is the cause of everything above.
- **Blank start (no seeded droplets), full dials:** zero bodies on all five seeds. All structure descends from the 36 seeded droplets; nothing self-assembles.
- **Mortar, flow, erosion:** not built, so no ablation exists.

## Weakest point
Division is counted on a 36-droplet seeded grid, from a growth rule added after the first gate failure, in a world whose bodies fuse back almost as often as they split. Nothing larger than a droplet-chain exists, and no level above cells was built.

## Open decisions for the owner
1. Withhold or run the second cells gate on seeds 1, 2, 3. A run would probably pass on the counts and still look like beading, not cell division. Seeds 1, 2, 3 stay unspent until you say.
2. Tighten the division rule to require a single-body neck pinch (and no re-merge within a set time), or accept chain fragmentation as division.
3. Whether to stop here, or spend more on a route-2 colony world (the roundest result) before building mortar.
4. Keep `/tissue/` private, as it is (no vite build entry).
