# Reproduce Neritic V

## Watch without installing anything

Open [Estuary](Estuary.html) for 42–50, [Neritic](Neritic.html) for 1–41, or [Tidebook](Tidebook.html) for this programme's films and paired census plots. The field kit includes a standalone Shallows reference. Unzip the folder before opening Start.html. Keep the film and data directories beside the books. The aquariums themselves each work as single files.

In Estuary open Gallery to choose a study and Experiment for its conditions. Guide replays a selected moment. In 49 compare the link to 159 open and sealed. In 50 compare the two days of interrupted charging to continuous seasonal light, or follow the second observed fork of 1842 on day 96. Both comparisons reset the seed. The long seek simulates from tick zero. H hides controls, Space pauses, O draws connections, N selects a cell and L follows it close up. Cells can die while under inspection.

## Verify from the project checkout

Use the checked-out pnpm workspace, recent Node with native TypeScript stripping (tested on Node 26), Python 3, ffmpeg and Playwright Chromium. The field kit contains study source for reading. Building the lab requires the full project. None of these studies changes the frozen GPU rules or endpoints.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm vitest run apps/lab/test/estuary.test.ts --testTimeout=600000
python3 -B tools/neritic/audit-v.py
python3 -B tools/neritic/daybreak.py
python3 -B tools/neritic/replay-v.py
python3 -B tools/neritic/replay-v.py --all
```

The audit checks census arithmetic, final balances, references and matched fork summaries. The replay compares parsed output, ignoring only the watch caption and film start, and defaults to the first seed or source of each series. Every simulation checks both ledgers on each tick. The equal-state digests are diagnostics for selected fields, not serialized restart files. Simulation time is 960 ticks per day. All interventions replay deterministically from the specified initial state. Unlabelled cell observations and the live display use the same CPU model.

| Data | Days | Reproduction of first row |
|---|---:|---|
| 41 | 12 | `node tools/neritic/turnover.ts 4101` |
| 42–47 | 12 | `node tools/neritic/estuary.ts 42 4201 12` |
| 48 | 16 | `node tools/neritic/estuary.ts 48 4801 16` |
| 48-detached | 16 | `node tools/neritic/estuary.ts 48 4801 16 live detached` |
| 49 | 20 | `node tools/neritic/estuary.ts 49 4901 20` |
| 50 | 48 | `node tools/neritic/estuary.ts 50 5001 48` |
| 50-clear | 48 | `node tools/neritic/estuary.ts 50 5001 48 live clear` |
| 50-gardens | 12 or 24 | `node tools/neritic/gardens-v.mjs 4901` |
| fifth-watch | 96 | `node tools/neritic/estuary.ts 50 1 96 live` |

For numbered panels use seeds 100 times the study number plus 1 through 4. One JSONL row contains four runs in live, off, clone, redraw order. These are slots. The actual interventions are named in [the gallery catalogue](../../apps/lab/src/estuary/studies.ts) and in the numbered notes. Supplemental twins each store a single-element array. The full count is 160 main runs plus four detached, four uninterrupted, 48 garden trials and one watch. The counterfactual edge checks in 49 are embedded partial replays excluded from those totals. The 4,000 days count complete protocols, including shared burn-in periods.

## Measurements

- **41** records the exact cohort, plate serials, releases and two three-day descents. See [Turnover](rounds/41.md) for the eight columns. Its census records day, movers, births, deaths, plates held and cumulative builds.
- **42–50** use a 13 by 7 slice of the water array, each tile 512 units wide. Height increases from the bottom. A cell contributes three material units plus its stock. A free grain contributes one, a stored shell contributes three. In every Estuary arm, initial matter is 546 and initial chemical energy 47,700. The balance array records initial and final matter, initial chemical energy, acquired energy, dissipation and final energy. Sunlight charges particles. The imposed flow, elastic displacements and heat bath are outside the chemical budget. Integer positions and reserves are updated with rounded local forces. This is a reduced mechanical model.
- **Census** records day, living count, founder labels, cumulative cell births, cumulative deaths, deepest generation ever born, five counts for −2 through +2, free particles, shells, cumulative spending and cumulative new charge. The terminal cell arrays store ID, kind, family, generation, fuel, stock, position, velocity, neighbours, then previous water velocity from 47 and permeability from 49. Events store tick, parent, child, parent and child types, child coordinates, family, generation, then both pore values in 50.
- **Late** is the final quarter. Mean mass and occupancy sample every 40 ticks. Bed is the lowest quarter. Upper is the upper half. Wall counts samples in any outer tile. Interior meals use eater positions outside that band before motion. Food rows group negative, zero and positive types. Entries are meal count, mean meal height, retained energy, positive-grain meals, number of feeding family labels, and mean occupancy height. The log accumulates amounts when present, so gold and blue there count fuel, not meals.
- **Mechanism checks.** In 43 the post-switch cohort stays type-fixed. In 44 pair windows use surviving isolated pairs. In 45 settle and legacy mark new cells and meals on the same tile as at least one old shell. In 46 and 47 passive dye has the cell transport integrator without interactions. From 48 a stable fork holds the same three neighbours for 960 further ticks. Depth profiles count charged grains in seven layers at each day end. Open rows in 49–50 record genetically positive count, living fuel and pore-two count. An expression override can leave these counts unchanged. The live 49 challenge records tick, donor, recipient, their fuel in recipient-first order, then recipient fuel one day later in the intact and focal-sealed replays. Zero means absent. In 50 challengeDay counts charged particles, singles and cells with directly linked opposite signs.
- **Path accounting.** See the [analysis script](../../tools/neritic/daybreak.py). Each window reports eligible end cells, end cells with a child within four days, and first appearances among those productive paths. Three successive individuals in a descent line must each have been born after day 12. Each key is the three ordered type and permeability pairs. Follow-up may cross windows. No denominator includes endpoints from the last four days.
- **Gardens.** Twelve open terminal carriers per source are ordered by a keyed draw. Each supplies two triplets with identical type and either retained or closed pores. At equal frequency the two placements reverse paired slots. At low frequency begin with all pores closed or all positive, settle for twelve days, then visit cells in keyed or reversed order following local links until about a tenth have switched. The two day-12 observations surround this intervention. Records contain day, total living mass, fuel, open count, tagged mass, tagged fuel, tagged generation two or deeper, and the corresponding untagged count for equal-frequency trials only. Compare pooled daily masses and descendant counts over the last three censuses. These are 16 matched combinations per treatment, crossing four sources, two environments and two placements.

## Build and capture

```sh
node tools/neritic/thumbs.mjs
node docs/programme/standalone.mjs docs/neritic/Neritic.html neritic
node docs/programme/standalone.mjs docs/neritic/Estuary.html estuary
node tools/neritic/tidebook.mjs
node tools/neritic/check.mjs docs/neritic/Neritic.html 41 41
node tools/neritic/check-estuary.mjs
RELEASE=1 node tools/neritic/check-tidebook.mjs
python3 -B tools/neritic/bundle.py
```

For browser captures run `pnpm --filter @bl/lab dev --host 127.0.0.1 --port 5853`. In a second terminal use e.g. `node tools/neritic/film.mjs 50 5001 26013 http://127.0.0.1:5853/estuary/ lens50 601`. Omit the last two arguments to film the tank. Use the guide tick plus 15 as the event tick, except for 41 where the episode already stores the event tick. Use /neritic/ for that study. The recovery movie uses `NERITIC_STEP=80 NERITIC_FRAMES=108 node tools/neritic/film.mjs 50 5001 22336 http://127.0.0.1:5853/estuary/ passage50`. The fifth watch uses seed 1, event tick 91332 and stem fifth-watch. Filming replaces the named files. Canvas output can differ across browsers.
