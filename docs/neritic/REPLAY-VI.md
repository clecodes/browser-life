# Replaying experiments 51–60

[Open the estuary](Estuary.html) · [Weirbook](Weirbook.html) · [Journal](README-VI.md) · [Synthesis](SYNTHESIS-VI.md)

## Two versions of the same encounter

Extract the field kit, open Start.html, enter the estuary and open **Guide** in Sounding. Or use the direct links below. Each seek runs the deterministic simulation from its initial seed. The links pause only if you add `&paused=1`.

* [Follow 456](Estuary.html?round=60&seed=6001&tick=17435&lens=456) begins 15 ticks before the transfer from 410. Look for the third stored unit. Cell 456 buds at 17,471.
* [Block one transfer](Estuary.html?round=60&seed=6001&tick=17435&lens=456&morsel=miss) omits that single transaction. Later events, including subsequent contacts between the same cells, remain enabled. The first subsequent bud of 456 comes at 18,380. The identifier of a later bud may change.
* [Day 96](Estuary.html?round=60&seed=1&tick=91290) visits a separate live run. The [watch clip](plates/sixth-watch.mp4) records a short interval, and [the watch data](data/sixth-watch.jsonl) cover the entire run. The day counter starts at one.

Click a cell to inspect it. N cycles selection, L magnifies, O shows links, H hides the controls and Space pauses when the aquarium has focus. The browser draws explanatory colours, transfer glints and motion traces. The films and the guide use selected events. They do not sample treatment prevalence. Weirbook compares the four displayed histories for one seed at a time. Keep its films, data and notebooks in their relative locations.

## Protocols

One day is 960 updates. Read each row of a numbered JSONL file as a four-element array. The keys `live`, `off`, `clone`, `redraw` are stable slots. Use their experimental meanings below. For 51–59, the four seeds run from round × 100 + 1 through round × 100 + 4. Sounding uses 6001–6008.

| Round | Days | live | off | clone | redraw |
|---|---:|---|---|---|---|
| [51](data/51.jsonl) | 12 | Mutual joining | No joining | Inert contact | Sealed contact links |
| [52](data/52.jsonl) | 12 | Neighbour converts | Discard | Eater converts | Neighbour uses eater chemistry |
| [53](data/53.jsonl) | 12 | Break longest | Refuse | Unattached bud when full | Break random link |
| [54](data/54.jsonl) | 16 | Traffic refreshes | Fixed expiry | Random refresh | No joining |
| [55](data/55.jsonl) | 16 | Outward | Passive | Pay without force | Inward |
| [56](data/56.jsonl) | 24 | Inherited sign | Masked | Pay without force | Donor sign |
| [57](data/57.jsonl) | 20 | Placement A | B | C | Paid sham A |
| [58](data/58.jsonl) | 20 | Declining light | Silent | Dimmest | Scrambled |
| [59](data/59.jsonl) | 20 | Stroke and stripping | Stroke | Stripping | Neither |
| [60](data/60.jsonl) | 48 | Continue | Stop stripping | Silence | Random receiver |

In 57, B and C carry a nested `twin` for the corresponding paid sham. In 59 the live slot includes a random-receiver twin. In 60 the first, second and fourth slots contain twins with edits stopped after day 24. All four main histories share the first 16 days. They are paired simulations, as are reverse assignments made in the same environment.

## Verify in the project checkout

Run at the project root with pnpm, Node with native TypeScript stripping (tested with 26.15.0), Python 3.10+ and Playwright Chromium for browser checks. The field kit includes the research sources and observations. It works offline without installing the development toolchain.

```sh
pnpm typecheck
pnpm vitest run apps/lab/test/estuary.test.ts --testTimeout=600000
python3 -B tools/neritic/audit-vi.py
python3 -B tools/neritic/sounding.py
python3 -B tools/neritic/replay-vi.py --all --jobs 3
```

The [audit](../../tools/neritic/audit-vi.py) checks archived accounting and the [analysis](../../tools/neritic/sounding.py) computes the paired screens. [Replay](../../tools/neritic/replay-vi.py) without `--all` runs the first seed of each panel and the watch. With `--all` it compares every generated record, ignoring just the watch's editorial caption and film tick. A range such as `59 60 --all --watch` limits the check. [Lagoon](../../tools/neritic/lagoon.ts) prints one complete panel line, for example `node tools/neritic/lagoon.ts 60 6001 48`. To regenerate just the watch, use `node tools/neritic/lagoon.ts 60 1 96 live`.

Two separate checks reproduce [the placement contests](data/60-contest.jsonl) and [the selected ablation](data/60-morsel.jsonl). Each command compares its output directly with the archive.

```sh
for seed in 6001 6002 6003 6004 6005 6006 6007 6008
do
  node tools/neritic/match.ts "$seed"
done | cmp - docs/neritic/data/60-contest.jsonl
node tools/neritic/morsel.ts | cmp - docs/neritic/data/60-morsel.jsonl
```

The 213 numbered and watch histories, including nested controls, span 5,456 simulated days. Another 32 competitions run 32 days each. Two versions of the ablation run 18,410 ticks each. That totals 247 trajectories and 6,257,620 updates, including shared prefixes. This is computational effort. The final paired comparison has eight independent seed environments.

## Reading the records

* `census` rows give day, living cells, founding labels, cumulative births, cumulative deaths, deepest generation reached, five counts by chemistry from −2 through +2, free grains, reefs, cumulative dissipation and received light energy.
* `balance` holds initial matter, final matter, initial charge, input, dissipation and final charge. Both matter entries must equal 546. Initial charge plus input must equal dissipation plus final charge. [The simulation](../../apps/lab/src/estuary/pool.ts) checks these ledgers every step. This test excludes mechanical energy in the imposed flow.
* `all` and `late.log` sum the value supplied for each event. A missing event key means zero. A transfer amount can exceed one. `late` covers the final quarter. Living mass is the mean of final-quarter samples every 40 ticks, summing three units per cell and its stored matter. Upper, wall, group and mixed are cell-weighted sample averages. Wall means within 512 of the edge. Motor shares use the pre-step cell-ticks recorded in the log, including cells that never fire.
* `events` rows give tick, parent and bud IDs, their chemistry, bud position, root, generation, both pore settings and, from 56 onward, both motor signs. `marks` are study-specific. In 59 and 60 they give tick, receiver and donor IDs, fuel, both drives, both roots and receiver position. Each such transfer includes one matter unit. A separate `meet` table in the joining trials records contacts, with survival and bond retention appended when 480 ticks of follow-up are available.
* `cut`, `fork`, `pause` and `digest` are SHA-256 checks of recorded state at day four, day 16, day 24 and the end where applicable. They are fingerprints of selected fields. Full replay compares the records too. In 60, `designs` are daily unlabelled trees including singletons and `motors` count inward, silent and outward settings. A tree is encoded from every possible root with sorted child strings and the lexically smallest representation retained.
* In [the competitions](../../tools/neritic/match.ts) each line orders stripping on, then off, each with the two opposed placements. The primary `mass` entries sum living mass at descent depth ≥2 from each assignment in 96 late samples. Divide by samples and the number assigned per side. [The ablation](../../tools/neritic/morsel.ts) records both trial histories, with mark type 0 for transfer and 1 for birth.

## Rebuild and inspect

```sh
node docs/programme/standalone.mjs docs/neritic/Estuary.html estuary
node tools/neritic/weirbook.mjs
node tools/neritic/check-estuary.mjs docs/neritic/Estuary.html
RELEASE=1 node tools/neritic/check-weirbook.mjs
python3 -B tools/neritic/bundle.py
```

The [film script](../../tools/neritic/film.mjs) records browser frames using Chromium and ffmpeg. With the lab already running, a sample capture is `node tools/neritic/film.mjs 60 6001 17450 http://localhost:5173/estuary/ example60 456`. Omit the final cell ID for the tank view. Use the final revision for 59 and 60. The earlier Ransom commit used an unreliable estimate of pre-contact positions at walls. The [round notes](rounds/60.md) explain the correction.
