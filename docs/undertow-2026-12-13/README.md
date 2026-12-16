# Undertow · When should a bridge exist?

[Results](RESULTS.md) · [Council research](RESEARCH.md) · [Plan, reviews and follow-up](PLAN.md)

A separate CPU aquarium based on [Succession](../succession-2026-12-13/README.md). No changes to core WebGPU physics, the rule version or the frozen evolutionary study. This experiment supplies a local repertoire and an externally driven current. Controllers inherit six bits on real signals. No ring, partnership, ancestry or score is visible to the decision rule.

## Watch

From the root, run `pnpm install --frozen-lockfile` and `pnpm dev`. Open [Undertow](http://localhost:5173/undertow/). This is a development route. The standalone export below is self-contained.

- [One link, two decisions](http://localhost:5173/undertow/?case=decision) starts at tick 719. Press the previous arrow for the refusal at 672. Follow the two transfers with the next arrow. The circle locates the port and the highlighted row identifies the reading at the selected event.
- [Change one decision](http://localhost:5173/undertow/?case=single) shows seed 9015 at 567. Choose **One flip** to compare the same instant. Press **End** to compare the whole tank. This is a selected extreme. Try seed 9008 under the same control to see the other direction.
- [A bridge moves](http://localhost:5173/undertow/?case=move), [a brace takes the hit](http://localhost:5173/undertow/?case=brace), [letting go](http://localhost:5173/undertow/?case=release) and [better apart](http://localhost:5173/undertow/?case=loss) illustrate other outcomes.

Orbit with drag or arrow keys. Use the event menu to travel between observations. For a new trial, select a seed, current and comparison and choose **Run**. Switching worlds preserves the tick. The camera follows each world's own events. The colour key describes the two sides of a vertical port. The marker on the small strip shows its horizontal location. The floor shows rough water in amber. A glow after a discharge is a travelling signal. Charts below the viewer cover all seeds in a series and remain independent of the selected story.

## How it works

[The physical rules](../../apps/lab/src/undertow/tide.ts) extend Confluence's payment and messenger machinery. A smooth row and a rough row each contain an offer bit and a maintenance choice. At each signal birth, the winning signal's six bits can mutate. One quarter of births change a uniformly selected locus. The two offer loci flip. The two maintenance loci switch to one of the three alternatives. New unlit contacts and paid bridges start inactive. Labels follow actual copies and are used for observation. A regular offer asks two neighbours. For upkeep a single charged lateral neighbour nominates the action. A proposed move also needs the parallel side to consent at the destination.

The load band wraps over 18 columns. In exposed water there is an extra independent shear draw, with probability approximately 1/48 on each axial contact surviving ordinary wear and voluntary cuts. Bracing suppresses only this extra loss. The control labelled Always supplies willingness to make new paid connections. It neither pays for upkeep nor stops physical attrition. Blocked disables voluntary actions after mixing. Neither control prevents binding through ordinary signals. The two controls therefore bracket willingness, not all possible states of attachment.

[The observer](../../apps/lab/src/undertow/study.ts) uses [actual parent paths](../../apps/lab/src/confluence/tank.ts) and [transaction order](../../apps/lab/src/succession/history.ts). A payment can join a fragment without earning any traced pair credit. A vote is pivotal only after the draw passes, charge is available and the other end consents. The [one-reading diagnostic](interrupt.ts) uses ancestry solely to select a counterfactual replay. A second run receives just the tick, port and donor address for the altered reading.

## Reproduce

Use Bash or Zsh from the repository root.

```sh
d=docs/undertow-2026-12-13
out=$(mktemp -d)
pnpm typecheck
pnpm vitest run apps/lab/test/{undertow,undertow-tide,succession,confluence,wake}.test.ts
deno check --no-lock "$d"/*.ts
deno run --no-lock --allow-read="$d" "$d/audit.ts"
for name in main fork transfer interrupt
do
  deno run --no-lock --allow-read="$d" "$d/report.ts" "$d/$name.jsonl" > "$out/$name.json"
done
deno run --no-lock --allow-read="$d" "$d/charts.ts" > "$out/evidence.json"
cmp "$out/evidence.json" apps/lab/src/undertow/evidence.json
node "$d/export.mjs" "$out/Undertow.html"
```

With the development server running, use `playwright-cli open --browser=chromium http://localhost:5173/undertow/` and `playwright-cli run-code --filename=docs/undertow-2026-12-13/viewer.js` to exercise the replays.

Use the same shell for the next block to reuse the scratch directory and paths. Independent contiguous ranges can be run concurrently and concatenated in seed order. The two pilots use the same commands as main and fork with seeds 201–224. They are excluded from the measured series.

```sh
deno run --no-lock "$d/survey.ts" main 8101 8356 > "$out/main.jsonl"
deno run --no-lock "$d/survey.ts" fork 8501 8628 > "$out/fork.jsonl"
deno run --no-lock "$d/survey.ts" transfer 8701 8796 > "$out/transfer.jsonl"
deno run --no-lock "$d/interrupt.ts" 9001 9256 > "$out/interrupt.jsonl"
deno run --no-lock "$d/trail.ts" 8101 8356 > "$out/trail.jsonl"
(
  for name in main fork transfer interrupt trail
  do
    cmp "$d/$name.jsonl" "$out/$name.jsonl" || exit 1
  done
)
```

## Reading the archives

The main, fork, transfer and interrupt files contain one record per starting world. See [series.ts](../../apps/lab/src/undertow/series.ts) for controls. For two-letter fork names the first letter fixes the response, the second fixes the water. S is smooth and R is rough. The fixed and sensor arms in those trials also share the inherited prefix through tick 1,200. Spending includes this shared prefix.

- Each arm records late `rims`, exclusive-source `strict` copies, distinct `events`, `joint` discharges and `founders` represented. `deepest` and all yield counts include every depth. For the planned contrasts `depth` stores ten rows from zero through nine, each containing the number of sampled rings and the number of their links with different responses overall, when offering, and during upkeep. The denominator for a fraction is six times the ring count.
- `loads` contains action totals by physical load at the original port, smooth then rough. `ready` counts charge-ready observations before the time gate. `upkeep` counts nominations with a charged donor. `spent` excludes `withdrawn` voltage and film. The report gives opportunity-weighted rates and paired spending differences.
- `switches` and `continuous` count unique mutant labels. `same` counts reversals on a continuing donor at a fixed port. `traced` and `tracedOn` count distinct qualifying payments followed by joint discharge and the subset with another joint handoff. `movedPairs` and `movedOn` count verified redirects and their handoffs.
- `trail.jsonl` holds the inherited main histories. `versions` pairs a copied mutation ID with its six-bit code. `transmissions` rows give tick, receiving edge, mutation ID and source discharge ID (zero if unassigned). `actions` rows give tick, kind, destination or current edge, prior edge or zero, physical load and donor mutation IDs. For a failed move the destination was attempted. `same` rows give variant, birth tick, donor, port, first tick, initial load, initial decision and second tick. `traced` lists paid tick, port, donor variant, joint discharge and joint child or zero.
