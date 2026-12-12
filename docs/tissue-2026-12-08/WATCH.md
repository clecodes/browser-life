# Tissue world: what to watch (2026-12-09, pass 3)

**Verdict: both claims refuted. This is a watched probe, not a gate run. No rung is passed.**
(A) "separate round cells, one nucleus each" is not what the world is. (B) "mortar locks cells into clusters with enclosed chambers that the no-mortar world lacks" is not what the world does.

## Open it
```
cd /Users/nicholas/develop/browser-life-tissue/apps/lab && PATH=$HOME/.nvm/versions/node/v24.2.0/bin:$PATH pnpm exec vite --port 5297 --strictPort
```
Then http://localhost:5297/tissue/ (dev server only; not in the build). Default seed 21. Stop the server when done.

## What to look at
- **Left pane (full world: route-2 dials, mortar on).** Round-ish blue blobs, each with a red/orange nucleus fleck, as pairs and chains of 3 to 5; a red/orange slab on the left wall; an empty strip on the right. Over the left two thirds, dark violet specks and short threads ("pepper"). Look for: anything bigger than a chain, anything walled in by the dark threads. I saw neither.
- **Right pane, "No mortar" (default).** The same field, clean. Blobs look slightly more worm-like. The only difference you will see is the pepper.
- **Right pane, "No core repulsion".** Almost the same; a little more chained and tangled.
- **Right pane, "No food".** Blank: no food, no cells. That part is real.
- **Does it keep changing?** Yes. In both arms about 30% of the occupied area differs between snapshots 1,000 steps apart, at 6k, 12k and 20k. Mortar does not freeze it.
- **Mortar view:** drawn near-black violet.

## Numbers (my own script, runs/tissue/skeptic3/sk.ts, not measure.ts; 20,000 steps; full / no-mortar)
Residual 0 and the per-site capacity of 8 held at every step of all 14 runs. 32 tests pass. Probe seeds 21, 22, 23; fresh seeds 41, 42, 51, 52 (41, 42 were last used on the old dials). My bodies are 8-connected sites with 4+ of 8 units non-water, so they run bigger than measure.ts bodies.

| | full | no mortar |
|---|---|---|
| bodies at 20k | 17 to 32 | 23 to 33 |
| nuclei at 20k | 107 to 125 | 103 to 134 |
| share of body area in bodies with 2+ nuclei (12k and 20k) | 85 to 94% | 85 to 95% |
| largest body (sites; the seeded droplet is about 49) | 1,200 to 3,000 | 1,100 to 2,900 |
| nucleated splits per run | 200 to 296 | 210 to 255 |
| of those, split pair fuses again within 1,000 steps | about 50% (106 to 155) | about 45% (94 to 116) |

- **A, against last pass** (93 to 96% multi-nucleus, 80 to 107 re-merges): the share improved slightly (85 to 95%), but it is the same picture. Most area sits in bodies holding several nuclei, and about half of all splits fuse back. With the spec's own body measure (base sitting) only 9 to 20% of body area is in single-nucleus bodies. By eye the nuclei look separate; the cell bodies around them are not.
- **B, sum of M over T0:** 0.006 at 4k, 0.021 at 8k, 0.036 at 12k, 0.049 at 16k, 0.060 at 20k, on all 7 seeds. A straight ratchet of 0.3% of T0 per 1,000 steps with no sink. At most 2 to 40% of the ring around a body holds any mortar (mean about 20%), so it is grit, not a coat or a mat. Entombed bodies: 0 on 6 of 7 seeds, 1 on seed 41.
- **B, clusters:** with mortar links (a body and another within 2 sites of the same mortar patch), all 7 seeds end as ONE cluster of 13 to 32 bodies, close to a mat. Without any mortar, plain nearness (gap of 2 sites or less) already gives one cluster of 18 to 25 bodies, plus 0 or 1 small one, on every seed. So the clusters are contact and crowding, not mortar.
- **B, chambers:** enclosed holes of 6 to 300 sites bounded by bodies alone: 0 to 4 in full, 0 to 4 without mortar. Counting any mortar speck as wall gives 31 to 42 in full, but that is a loose count and I did not test persistence. measure.ts counts 0 persistent lumens. The chambers that exist are made by droplet contact and exist without mortar.
- **B, do cluster cells stay alive and divide?** Yes: 85 to 95% of splits had a parent in the big cluster, but that cluster holds most bodies, so it is at chance. They are the same budding and re-fusing as without mortar, not division of a mortared body. It is not a fossil.
- **Flank rule amendment:** not scripting. The spec cid rule was kept, with no dial moved (BUILD-LOG, sitting 2a). Two softer points: the hold time (`lockAge` 40) is a new kernel key added after the first tuning, and the mortar dials were tuned on seeds 11 to 13 (4 of 5 rounds).
- **Where I disagree with measure.ts:** (1) cluster counts: measure.ts finds 1 to 3 clusters of 3 or more with a mat only on seed 23; my looser link finds one mat on all seeds. (2) Splits: measure.ts "divisions" 26 to 41 per run, my splits 200 to 320 (same gap as last pass; it counts balanced splits only). (3) Body counts differ with the body rule; nucleus counts agree to within a few.
- **Mortar-off hash test:** it really compares steps 500 and 2,000 on seeds 11 to 13 with BASELINE-pass3.json. That file was written before the mortar edit, but the pre-mortar kernel is not committed, so I could not re-derive it.

## What failed or stalled
- Cells did not become single round cells; they bud, chain and re-fuse (extrusion growth rule, as in the pass-2 note, WATCH-pass2.md).
- Mortar does not reduce merging (net merges 166 to 232 per run in both arms against a limit of 9). The criterion is unreachable on this base.
- Tuning on seeds 11 to 13 gave clusters on 3 of 3, but on the probe seeds 1 of 3. It did not carry over. Probe criteria 3 and 6 and 7 fail everywhere; criterion 2 passes on 1 seed of 3.
- Not built: flow, erosion, vessels. Erosion would also give mortar its missing sink.

## Weakest point
The mortar is laid in gaps at deposition (95% of events) but ends as sparse grit, and the "clusters" it supposedly makes are the same crowd of touching blobs the world has without it.

## Open decisions for the owner
1. Stop at cells and mortar, or build erosion (the mortar sink) to test whether anything holds.
2. Fix what a cell is: require one nucleus and no re-fusion within a set time before building anything above cells.
3. Seeds 1, 2, 3 remain unspent; spend them only if you want a gate run despite the above.
4. `/tissue/` stays private (no build entry).
