# Neritic · Ten experiments after Shallows

[Open the offline aquarium](Neritic.html) · [Explore the films and censuses](Fieldbook.html) · [Findings, remaining scaffolding and next experiments](SYNTHESIS.md)

**13 December 2026** · Starting point [Shallows](../shallows/README.md), commit `9459bbae`. The [previous programme](../programme/HISTORY.md) and the original aquarium are preserved. Neritic is an independent browser experiment in the same water. The reference CPU/GPU rules, golden hashes and frozen endpoints are unchanged.

For the latest aquarium, open [Meadow](Estuary.html) and choose **Guide → Compare at day 24**. [Experiment 61](rounds/61.md) follows successful buds as the food patches move. [Life between strangers](README-VI.md) covers experiments 51–60.

## Watching

This is the historical guide to the first release. The current [second programme](README-II.md) keeps all ten original tanks in a twenty-world gallery. The bundled aquarium now opens in Lacewing. The First programme selector in the field book returns to the original observations.

Open **Neritic.html** locally in a modern browser. It contains the ten playable worlds, renderer, controls, thumbnails and font. It starts in Afterlight on seed 1. **Gallery** opens a different experiment from its first day. **Guide → Replay observation** starts just before a recorded event on its original seed. Compare a bud in Driftling, a graze in Bristle and a connected pair in Tandem. Tap a swimmer or press **N** to inspect a life. Tap open water to leave. **H** clears the glass, a tap restores the controls, **F** switches full screen where available and **Space** pauses with the glass focused. Drag to pan on small screens.

**Experiment** shows population and material counts. Enter a seed and select inheritance, no mutation, redraw at birth or the round-specific removal. Changing worlds retains the seed and restores inheritance. The speed button cycles through 1×, 4×, 16×, 64× and ½×. One day is 960 ticks or 80 seconds at 1× when the page can keep up. Background tabs may pause. Reloading restarts the simulation. Use the headless replay tools for uninterrupted runs.

Keep **Fieldbook.html** beside the plates and data in this directory. It plays all eleven short silent films, links to the corresponding worlds and lets you explore 37 long runs. Select a seed, condition and census measure, then drag the day slider. Seed 1 is a separate development run with no paired controls. The reference image lives in the adjacent Shallows directory.

## Cumulative journal

Each row links to an observation, original research, council alternatives and objections, pre-run criteria, actual measurements, review and the decision that followed. The films are selected examples, not estimates of how often an event occurs.

| World and notebook | Evidence that redirected the work | Record |
|---|---|---|
| [01 · Holdfast](rounds/01.md) | Mutated descendants persisted. Family diets failed the repeatability test. Remove free swimming. | [Still](plates/01.jpg) · [Film](plates/01.mp4) · [Runs](data/01.jsonl) |
| [02 · Oar](rounds/02.md) | Four powered populations died out. Examine the energy supply and rejected food. | [Still](plates/02.jpg) · [Film](plates/02.mp4) · [Runs](data/02.jsonl) |
| [03 · Glassleaf](rounds/03.md) | Direct light capture worked. Pigment extremes were hard to see and did not meet the persistence screen. Give the surface physical form. | [Still](plates/03.jpg) · [Film](plates/03.mp4) · [Runs](data/03.jsonl) |
| [04 · Sail](rounds/04.md) | Clones grew varied outlines. Newborns already had working fins. Test reconstruction. | [Still](plates/04.jpg) · [Film](plates/04.mp4) · [Runs](data/04.jsonl) |
| [05 · Driftling](rounds/05.md) | Young rebuilt fins across generations. More became parents when assembly was disabled. Postpone sensing and test feeding geometry. | [Still](plates/05.jpg) · [Film](plates/05.mp4) · [Runs](data/05.jsonl) |
| [06 · Sweep](rounds/06.md) | Extra reach intercepted food. Swinging it lacked a consistent benefit over a rigid surface. Restore 05 geometry. | [Still](plates/06.jpg) · [Film](plates/06.mp4) · [Runs](data/06.jsonl) |
| [07 · Bristle](rounds/07.md) | Repeat donors and recipients appeared. Stronger role criteria weakened the effect. Trace the fate of waste. | [Still](plates/07.jpg) · [Film](plates/07.mp4) · [Runs](data/07.jsonl) · [Matched](data/07-matched.jsonl) |
| [08 · Lace](rounds/08.md) | Retained matter outlived its maker. Juvenile retention failed. Test direct dependence. | [Still](plates/08.jpg) · [Film](plates/08.mp4) · [Runs](data/08.jsonl) |
| [09 · Tandem](rounds/09.md) | Links carried energy both ways. Sealing a focal pair rarely altered survival. Leave links out of the integration. | [Still](plates/09.jpg) · [Film](plates/09.mp4) · [Runs](data/09.jsonl) |
| [10 · Afterlight](rounds/10.md) | Descendants displaced ancestors. Movement and life concentrated near the bed. The controller failed its attribution test. | [Still](plates/10.jpg) · [Film](plates/10.mp4) · [Runs](data/10.jsonl) · [Depth](data/habitat.jsonl) |
| [364-day follow-up](rounds/10.md) | Generation 120, one surviving ancestry, declining production of new fertile combinations. | [Still](plates/overnight.jpg) · [Film](plates/overnight.mp4) · [Run](data/overnight.jsonl) |

Claude Opus and Codex Sol 6.1 High worked independently. Their briefs divide perspectives across ecology, development, the unaided view and dissent, and evolution, physics, feasibility and skeptical validity. The initial proposals preceded selection. After each trial the evidence review also solicited independent proposals for the next round. Separate plan reviews challenged the chosen mechanism. The journal paraphrases these contributions, retaining alternatives and negative results. This is a two-model council with multiple perspectives. The five-of-six thresholds are exploratory decision rules. Plans and results share a round commit and have no independent preregistration timestamp.

## Reproduce

Run from the worktree root with Node 26 and pnpm. The browser tools use Playwright Chromium. Film generation also uses ffmpeg. Python 3 reads the summaries. No accelerator is required for Neritic.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm vitest run apps/lab/test/neritic.test.ts apps/lab/test/shallows.test.ts
node tools/neritic/check.mjs docs/neritic/Neritic.html
node tools/neritic/check-fieldbook.mjs
python3 tools/neritic/summary.py
node tools/neritic/verify.mjs
```

The verifier reruns the nine short panels, the contact subsampling, the long panel, placement swaps, sensory and trait assays, and seed 1. It writes no data. Pass a seed slot from 1 to 6 for a subset. For example `node tools/neritic/verify.mjs 2` checks 102, 202, …, 1002 and associated gardens. Slot 1 includes the 364-day run. For a separate height replay use `node tools/neritic/habitat.ts 1001`. Its daily totals are checked against the archive.

For development run `pnpm dev --port 5847` and open [the gallery](http://localhost:5847/neritic/) or [an exact scene](http://localhost:5847/neritic/?round=7&seed=701&tick=10517&paused=1&quiet=1). The same query fields work on the offline file. Large tick offsets simulate the entire prefix before the first frame. Recording uses deterministic ticks and 42 frames at 12 fps from 15 ticks before to 26 after the chosen observation. The still is six ticks after it. Display interpolation can vary with frame timing.

The following commands **replace the corresponding archives**. Run in a scratch copy to regenerate them. The panel scripts dispatch separate processes by seed.

```sh
for r in 1 2 3 4 5 6 7 8 9; do bash tools/neritic/run.sh "$r"; done
for s in 701 702 703 704 705 706; do node tools/neritic/rarefy.ts "$s"; done > docs/neritic/data/07-matched.jsonl
bash tools/neritic/long.sh
bash tools/neritic/reset.sh reset sensory
bash tools/neritic/habitat.sh
node tools/neritic/film.mjs 1 104 2148
node tools/neritic/thumbs.mjs
node docs/programme/standalone.mjs docs/neritic/Neritic.html neritic
node tools/neritic/fieldbook.mjs
```

The film command above is an example and requires the local development page. See [episodes](../../apps/lab/src/neritic/episodes.ts) for the ten event anchors. The extended recording uses `node tools/neritic/film.mjs 10 1 349405 http://localhost:5847/neritic/ overnight`.

## Data conventions

- Short panels contain one JSON array per seed, six seeds per round, 100 × round + 1 through 6. Each arm covers 24 days. Read condition names from `mode`. Census columns are day, swimmers, founding families, cumulative births, cumulative deaths, mean buoyancy and mean adhesion. An empty mean is stored as zero. Late meal windows split the second half equally. `node tools/neritic/panel.ts 2 201` writes one complete array. `python3 tools/neritic/show.py 2 meals` summarizes that measurement.
- [Long runs](data/10.jsonl) contain one row per seed and arm. Census columns are day, swimmers, founding families, cumulative births and deaths, highest generation ever reached, cumulative distinct trait sets, distinct lobe strings present, and positive and negative light-gain counts. `forms` in quarterly summaries is a sum over days. Divide by 28 or 91 for a daily mean. `productive` requires a first carrier to bud within four days. Exclude the last four days of each quarter from eligibility.
- The fresh competitions embedded in `gardens` use swapped placements. [Single-trait resets](data/reset.jsonl) and [within-pool controller comparisons](data/sensory.jsonl) store both orders and their arithmetic mean. [Habitat](data/habitat.jsonl) stores bottom-to-top counts in four equal height bands per quarter. Occupancy is sampled every 40 ticks. Contact meals use the consumer’s location before motion and births use the bud’s location.
- Each dated Git commit preserves its original schema. Added dormant fields change serialization in historical SHA-256 digests. The verifier compares all recorded fields except those historical digests for 01–09 and includes the digests for 10. Digests cover terminal physical arrays and fluxes. They are regression aids, not resumable checkpoints.

## Release check

The final worktree passed TypeScript checking and 20 focused tests across the Neritic and Shallows files. The six verifier slots reproduced all archived observations in 306 short-panel arms, the matched contact follow-up, 36 long arms, 60 ancestor competitions, 72 trait-reset placements, 36 within-pool sensory placements and the 364-day development run under Node 26.15.0. Historical digest exceptions are described above. The separate habitat runs reproduced the relevant daily and quarterly totals.

Chromium ran the standalone gallery with networking disabled. Tests exercised each replay and removal, compared population and matter totals against Node, and opened a study at mobile width. The field book played all eleven films and switched between its 37 runs. The extracted kit also passed the gallery and field book checks and opened the Shallows field guide offline. These are scoped checks. They do not establish identical rendering across browsers or uninterrupted operation in a background tab.

Run `python3 tools/neritic/bundle.py` to export the kit beside the repository, or pass a destination ZIP path. Extract the folder and open **Start.html**. The two self-contained aquariums can also be copied out individually.
