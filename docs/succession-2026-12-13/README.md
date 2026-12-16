# Succession · Can descendants keep rebuilding?

[Results](RESULTS.md) · [Research council](RESEARCH.md) · [Plan, reviews and follow-up](PLAN.md)

This 3D experiment extends [Confluence](../confluence-2026-12-12/README.md) beyond two handoffs. The eight rings start apart and genetically inactive. Temporary adhesion during mixing provides a shared starting opportunity. A local trait can then appear through mutation at charged contacts. Repeated shear cuts across depth layers. All impulses, binding, drift and payment decisions use physical state. Observers alone identify the families.

## Watch

From the repository root run `pnpm install --frozen-lockfile` and `pnpm dev`. Open the development server's [Succession page](http://localhost:5173/succession/). The standalone export below also works offline.

- [A third ring joins](http://localhost:5173/succession/?case=family) opens on a three-ring assembly at tick 948. Use the event menu to return to 785. Step once to see the shear. The arrows jump between the paid repair, the new partner, and later losses in the same family.
- [A different port](http://localhost:5173/succession/?case=port) shows a new connection beside the dashed line marking the old one.
- [A long lineage](http://localhost:5173/succession/?case=late) reaches eleven transfers. [Better apart](http://localhost:5173/succession/?case=loss) loses most of its copies when joining is allowed.

These are selected development seeds. The two live columns count all sampled paths through the current tick. Choose a control, then **Run**. Switching the tank keeps time fixed. Each camera chooses its own history. Drag to orbit, use the film overlay to see shelter or select the gene view to see active links. Results beneath the tank are fixed across replays.

## Reproduction

The app and Deno call the same [simulation](../../apps/lab/src/succession/study.ts). [Weather](../../apps/lab/src/succession/weather.ts) implements the intervention boundaries and keyed draws. [History](../../apps/lab/src/succession/history.ts) reconstructs connectivity immediately before each transaction and follows specific discharged rims through the next handoff. This is a standalone CPU experiment. No change to the main WebGPU rules or the frozen study.

Use a scratch directory for reports and the offline page.

```sh
d=docs/succession-2026-12-13
out=$(mktemp -d)
pnpm typecheck
pnpm vitest run apps/lab/test/succession.test.ts apps/lab/test/confluence.test.ts
deno check --no-lock "$d"/*.ts
for name in pilot main context shared
do
  deno run --no-lock --allow-read="$d" "$d/report.ts" "$d/$name.jsonl" > "$out/$name.json"
done
deno run --no-lock --allow-read="$d" "$d/audit.ts" "$d"/{pilot,main,context,shared}.jsonl
deno run --no-lock "$d/check-repairs.ts" 5001 5320
deno run --no-lock --allow-read="$d" "$d/charts.ts" > "$out/evidence.json"
node "$d/export.mjs" "$out/Succession.html"
```

The audit checks identical histories through intervention boundaries and sham equivalence in both mutation regimes. It replays three seeds in each archive across every recorded arm in segments. For a browser check with the development server running, use `playwright-cli open --browser=chromium http://localhost:5173/succession/` and `playwright-cli run-code --filename=docs/succession-2026-12-13/viewer.js`.

The archives contain one JSON record per seed. Regenerate all 6,304 simulations using the same variables. The CLI takes an inclusive seed range. Splitting by contiguous subranges and concatenating in ascending order is equivalent.

```sh
deno run --no-lock "$d/survey.ts" 101 132 inherit blocked transient revert redraw fixed > "$out/pilot.jsonl"
deno run --no-lock "$d/survey.ts" 5001 5320 inherit blocked transient revert freeze shuffle redraw fixed > "$out/main.jsonl"
deno run --no-lock "$d/survey.ts" 6001 6096 inherit blocked inert resetLinks resetSignals calm calmOff full fullOff fast fastOff unsplit unsplitOff > "$out/context.jsonl"
deno run --no-lock "$d/survey.ts" 7001 7256 --shared inherit blocked transient revert freeze shuffle redraw independent independentOff > "$out/shared.jsonl"
for name in pilot main context shared
do
  cmp "$d/$name.jsonl" "$out/$name.jsonl" || exit 1
done
```

## Reading the records

- `rims`, `strict`, `events`, `joint` and `founders` are late observations with transfer depth at least four. `immediate` counts all transfers in ticks 1,025–1,500. `deepest` is the greatest sampled transfer depth. Each founder ID is a label attached to one initial six-link rim. It is never a group identifier available to the physics.
- `exposure` counts all vertical contacts present at the pulses. `broken` counts additional shear losses beyond ordinary wear and `rebound` counts immediate ordinary rebindings. `ports` and `ready` count eligible and jointly willing observations after the switch. `offers` includes inert payments. `cost` tracks the two 16-unit debits separately from the usual one-unit binding input.
- `joins` counts surviving payments between disconnected, complete descendant rims of different founder IDs. `transmitted` requires the exact two nonzero paying variant labels among the labels sampled from the respective parent rims. A shuffle can move labels deliberately, so interpret this statistic only on unimpaired transmission paths. `survived` is a rediscovery with a joint child and `extended` is an extension with a joint child. The [plan](PLAN.md) defines the remaining structure counts.
- `depth` covers depths 0–9. The first pair gives discharging rims and active links. The next pair restricts parents to those firing by tick 2,000. The last pair gives the same parents weighted by their observed children. In the shared follow-up, three additional values give represented founders, the sum of their individual mean active link counts and the number of fully active rims. Every rim has six links. The report uses the maximum of `deepest` across seeds via `maxDepth`.
