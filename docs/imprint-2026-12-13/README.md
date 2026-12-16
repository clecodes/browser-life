# Imprint · Environmental memory

[Results](RESULTS.md) · [Plan and review decisions](PLAN.md) · [Council research](RESEARCH.md) · [Traced handoffs](audit.json)

Run `pnpm dev` from this checkout and open [Imprint](http://localhost:5173/imprint/). Like [Undertow](../undertow-2026-12-13/README.md), this is a development page with an offline export. The site ledger, production inputs and the main integer ecology are unchanged.

## Things to try

- [A lesson crosses the water](http://localhost:5173/imprint/?case=lesson) opens at the child's first forecast. Press **Replay handoff** to watch the parent discharge. The selected signal travels one face per tick. At birth the child has had no personal updates. Click **Parent learns** to see where the association began.
- [A bridge 75 ticks sooner](http://localhost:5173/imprint/?case=early) opens at the join. Toggle **Inherit** and **Reset one** at tick 613. Use the event arrows to see reinforcement, impacts and the eventual second-world agreement at 688. Each world has its own stops.
- [A one-tick bridge](http://localhost:5173/imprint/?case=build) opens at tick 652. Step once. The coral ghost marks the missing contact. Only these two paired decision examples clear one specified contact at birth.
- [A bridge breaks under load](http://localhost:5173/imprint/?case=bridge) follows accumulated experience through another generation. The selected contact joins at 814 and the bridge breaks at 912.
- [When the colours reverse](http://localhost:5173/imprint/?case=wrong) shows old advice failing at tick 1,206. Watch the child's update at 1,253 erase that association, then the one at 1,301 establish the opposite sign.

Switch to **Whole tank** to see unrelated activity. Drag to rotate, scroll to zoom, use arrow keys on the tank for rotation and space for playback. Select a live link to follow its address and birth time. A later occupant has a different identity. During the first 72 ticks, mixing physically translates intact assemblies. A pin follows an address, so the original link may be elsewhere during mixing. The trace markers for the parent and the travelled packet path are retrospective aids. The actual links, signals, feedback, charges and losses are read from the simulation. A single forecast with zero substituted uses the same keyed guess at that instant. Switching a world can change its subsequent physical history.

The timeline shows the full run. Its three rows count scheduled updates, assembly, and losses including discharges in small time bins. Activity totals refer to the trailing 16 ticks. The fixed results below the controls summarize other worlds. The control form starts a new run. Stable comparisons begin at the start. In changing water both sides copy through tick 1,200 and learn thereafter with frozen genomes.

## Implementation

[Memory](../../apps/lab/src/imprint/memory.ts) extends Undertow through two protected hooks for voting and inheritance. The base camera in Wake accepts an optional observation layer. Baseline physics and views keep their defaults. The charged contact stores a signed weight in −3…3. Prediction, collection loss, scheduled feedback and emission occur in that order. An action on an update tick still uses the pre-update weight. The actual winning packet carries the emitter's updated value. New bare contacts begin blank. The two-unit error cost cannot exceed the supported income. Film's existing loss ledger accounts for it. Every survey run checks material, charge, film, contact counts, bridge payments and active packet lifetimes. The rule receives no identity, lineage score or future state.

[Study](../../apps/lab/src/imprint/study.ts) uses Tank's sampled discharges. [Replay](../../apps/lab/src/imprint/replay.ts) looks ahead only to locate events and the comparison curve. A fresh deterministic run advances to the cursor. A backward seek rebuilds the selected run. The viewer is separate from all population measurements.

## Reproduce

Run from the checkout root with dependencies installed. The checked-in JSONL files each contain one row per seed. Regenerate into a scratch directory first.

```sh
d=docs/imprint-2026-12-13
out=$(mktemp -d)
deno check --no-lock "$d"/*.ts
deno run --no-lock "$d/survey.ts" main 10001 10256 > "$out/main.jsonl"
deno run --no-lock "$d/survey.ts" fork 10301 10428 > "$out/fork.jsonl"
deno run --no-lock "$d/survey.ts" relearn 10501 10628 > "$out/relearn.jsonl"
deno run --no-lock "$d/survey.ts" sensitivity 10651 10714 > "$out/sensitivity.jsonl"
for group in main fork relearn sensitivity
do
  cmp "$d/$group.jsonl" "$out/$group.jsonl"
  deno run --no-lock --allow-read="$out" "$d/report.ts" "$out/$group.jsonl" > "$out/$group.json"
  cmp "$d/$group.json" "$out/$group.json"
done
deno run --no-lock --allow-read="$d" "$d/audit.ts" > "$out/audit.json"
cmp "$d/audit.json" "$out/audit.json"
pnpm typecheck
pnpm vitest run apps/lab/test/imprint*.test.ts apps/lab/test/undertow*.test.ts
node "$d/export.mjs" "$out/Imprint.html"
```

The [audit](audit.ts) checks raw aggregates, reruns the first held-out seed in every arm, follows all five physical packet paths and verifies the two individual reset cases. [viewer.js](viewer.js) is an async function for Playwright's `run-code`. Start it on the default story at 1440 × 1010.

## Archive fields

- `rims`, `strict`, `events`, `joint` and `founders` count sampled late rings, exclusive-source rings, distinct discharges, discharges shared by different founders and distinct founders. `depth` stores pairs of ring count and receiver-on side count at depths 0–9. Later generations remain in the yields. `gap / gaps` is the mean elapsed time between sampled parent and child discharges across all depths.
- `births` counts signal births strictly after tick 480 or the common-past fork. `first` counts those that reached a supported harvest, including links with zero weight. `carriers` counts first forecasts with nonzero memory. `correct` and `zero` are actual and zero-substituted successes on those same observations.
- `oneUpdate` and `threeUpdates` count scheduled opportunities on this cohort, including sham observations in frozen controls. `sent` counts cohort members that emitted with positive power. `youngSent` counts those emitting before the first opportunity. `pairs` is the subset with two scheduled predictions. `before`, `after` and `afterZero` count successes at the first, second and zero-substituted second. Only local-only arms test individual acquisition without inherited evidence.
- `due` includes scheduled forecasts on all contacts after the series start, even pre-existing ones. `early` and `late` restrict those to the two 600-tick windows after 1,200. Suffix `Correct` counts successes. The relearning contrast uses the change with updating minus the change with updates frozen.
- `total` and `recruited` count post-480 new contacts and distinct grains used in them. `occupied` is final occupancy. `exposed` counts rough-water hazard opportunities. `mutations` counts construction code changes. `paid` counts post-480 joins including redirected ones. `spent` includes reinforcement. `lost` counts charge lost on wrong forecasts. `pivotal` and `changed` refer to open-port votes with a willing partner. Whole-run counts include the shared history.
