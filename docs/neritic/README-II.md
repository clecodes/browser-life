# Neritic II · What leaves the bed?

[Synthesis and next programme](SYNTHESIS-II.md) · [First ten worlds](README.md) · [Aquarium](Neritic.html) · [Field book](Fieldbook.html)

A second branch begins at e459f5eb. Each linked notebook contains the observation, reading, independent proposals, pre-run choices and criteria, measured outcomes and post-run objections. As before, two independent councils cover eight perspectives. Claude Opus covers ecology, development, the visible aquarium and dissent. Codex Sol 6.1 High covers inheritance, physics, computation and scientific validity. Each reviews the evidence independently and proposes a direction before the following selection. These are paraphrased records. Small paired panels are exploratory. Plans and results share the same commit.

## Start with a division

Open the aquarium, choose **Guide → Replay observation** and wait for day 41. Follow swimmer 676 through the cut. The enlarged side view shows four plates. Select **Follow offspring 732** to see the newly detached pearl. Its word retains two flexible ends. The [parent](plates/parent.jpg) and [fragment](plates/child.jpg) were captured from this replay. [The film](plates/20.mp4) shows the same event without inspection.

## Running and checking the work

Open [Neritic.html](Neritic.html) directly. **Gallery** switches among all twenty worlds. **Guide → Replay observation** loads the original seed just before the marked event. Tap the glass to leave inspection. Tap a swimmer or press N to inspect another life. H hides the controls, Space pauses, and the speed button cycles between ½× and 64×. The simulation starts over on reload. A background browser can suspend playback. [Fieldbook.html](Fieldbook.html) needs its neighbouring folders for films and data. Its second programme plots daily population, ancestry and anatomy, including failures, for individual conditions. The marks in the films are physical state or event cues. A clip lasts 42 simulation ticks and was selected to illustrate a mechanism. It cannot estimate frequency or cover a generation.

Use the project root with Node supporting TypeScript type stripping, pnpm dependencies, Chromium, ffmpeg and Python 3. These commands use study 17.

```sh
pnpm typecheck
pnpm vitest run apps/lab/test/neritic.test.ts apps/lab/test/shallows.test.ts
node tools/neritic/shore.ts 17 1701 16 live
node tools/neritic/replay-shore.mjs 17 live 1701
node tools/neritic/replay-shore.mjs 17
python3 tools/neritic/shore.py 17 builders relay relayRate lateBirths
python3 tools/neritic/pairs.py 17
python3 tools/neritic/audit-shore.py
```

The first Node command emits a single-line array. Omit the condition for every arm. The next two replay commands compare exact archived field values for one condition and for all seeds in that study. Every run checks the reserve-energy and matter ledgers after each step. Digests cover principal end state, including the water arrays. Use the same JS engine for exact replay. The legacy WebGPU rule version and its frozen endpoints are untouched. Use `bash tools/neritic/shore.sh ROUND DAYS COUNT` only to replace the corresponding archive, starting at seed 100 × round + 1.

Each line of an archive is one paired seed. Stocks are counts of integer units. The eight daily census columns are day, bodies alive, surviving founder families, cumulative powered births, deaths, deepest generation ever reached, distinct sail/vane strings among survivors and share of body observations in the bottom quarter. A pearl has the empty string. This is a crude anatomy index sensitive to abundance and to age. Occupancy samples all living bodies every 40 ticks. Two storms can affect many observations from one family. Seeds are the replicates. The four entries of meals and births run from the floor to the surface and cover just the final quarter. Meals use consumer height before motion. Birth height is the released child's position. Undefined ratios are null. Averages in the notebooks give each defined seed equal weight unless explicitly pooled. A paired screen is a decision to continue investigating, with no significance claim.

`live` transmits edited instructions. `clone` disables random edits. In fracture experiments, a cut can still change the word under that control. `redraw` mutates a fresh copy of the ancestor at each birth, and also removes local substring inheritance. `off` is the mechanism removal specified in the corresponding guide. The exception is study 19, where all four slots are paired transplant conditions with edits frozen. The UI labels them accordingly. Additional scientific controls are headless. The cap and replay conditions first produce their own paired source trajectory. The later runs keep older columns for continuity. Only interpret fields used by that round's protocol, particularly after the change of reproduction.

## Additional records

- [Cut audit](data/cuts.jsonl), [course of 159](data/passage.jsonl) and [extra sites](data/sites.jsonl) support studies 15, 18 and 19.
- [Repeated first appearances](data/witness.jsonl), [material transplants](data/material.jsonl) and the [extended watch](data/second-watch.jsonl) support [Lacewing](rounds/20.md). The extended [clip](plates/second-watch.mp4) centres on tick 160376 in day 168. The census includes the rest of the day.
- [Experiment runner](../../tools/neritic/shore.ts), [screen calculations](../../tools/neritic/pairs.py), [exact lineage witness](../../tools/neritic/witness.ts) and [browser model](../../apps/lab/src/neritic/model.ts) are the executable specifications. In the witness file the births array counts first appearances at nonfounder divisions. The panel's carried counter includes recurrence starting from a later sighting. Only the stricter witness check enters the screen.
- To reconstruct the supplementary data use `bash tools/neritic/sources.sh` before 19, then `bash tools/neritic/sites.sh`, `bash tools/neritic/witness.sh` and `bash tools/neritic/material.sh`. These overwrite their corresponding records. For the watch, `node tools/neritic/shore.ts 20 1 168 live` prints the archived array. Film with `node tools/neritic/film.mjs 20 1 160376 "file://$PWD/docs/neritic/Neritic.html" second-watch`. The aquarium does not need a server.
- After updating studies run `node tools/neritic/thumbs.mjs`, `node docs/programme/standalone.mjs docs/neritic/Neritic.html neritic` and `node tools/neritic/fieldbook.mjs`. Then `node tools/neritic/check.mjs docs/neritic/Neritic.html`, `node tools/neritic/check-fragment.mjs`, `node tools/neritic/check-fieldbook.mjs` and `python3 tools/neritic/bundle.py`. The last command writes a zip beside the checkout.

## Journal
- [11 · Shoal sand](rounds/11.md) — Tidal exchange sustained four tanks. Without exchange all emptied. Depletion alone did not free the upper water. [Record](plates/11.mp4) · [Data](data/11.jsonl)
- [12 · Sunspores](rounds/12.md) — Upper interceptions occurred. The relocation test failed. Try a heritable change to the outline. [Record](plates/12.mp4) · [Data](data/12.jsonl)
- [13 · Spindle](rounds/13.md) — Altered chains were rebuilt and inherited. Recurrent mutation alone made varied outlines. Test contact at the distal joint. [Record](plates/13.mp4) · [Data](data/13.jsonl)
- [14 · Crook](rounds/14.md) — Some leaves were uniquely reachable. The head did better overall. Remove distal feeding and test fracture. [Record](plates/14.mp4) · [Data](data/14.jsonl)
- [15 · Cleave](rounds/15.md) — Breaks propagated lineages. Of 937 breaks, just one occurred inside the assembled chain. [Record](plates/15.mp4) · [Data](data/15.jsonl)
- [16 · Amber joints](rounds/16.md) — Reinforced chains produced viable internal pieces in every tank. Late births fell by more than half in each pair. [Record](plates/16.mp4) · [Data](data/16.jsonl)
- [17 · Refrain](rounds/17.md) — A broken piece rebuilt beyond its template and shed a longer piece. Straight padding gave more frequent relays in all four pairs. [Record](plates/17.mp4) · [Data](data/17.jsonl)
- [18 · Ballast](rounds/18.md) — Feeding round trips occurred but never twice late in one live swimmer. Fixed negative response produced the most trips per body-day and four extinctions. [Record](plates/18.mp4) · [Data](data/18.jsonl)
- [19 · The crossing](rounds/19.md) — Positive reserve response won the paired donor test in nine of twelve gardens across four source populations. The prespecified stability and transfer test failed. [Record](plates/19.mp4) · [Data](data/19.jsonl)
- [20 · Lacewing](rounds/20.md) — Mixed materials increased turnover. Recurring patterns relied on whole-chain transfers. [Record](plates/20.mp4) · [Data](data/20.jsonl)
