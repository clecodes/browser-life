# Endowment

[Findings](RESULTS.md) · [Research](RESEARCH.md) · [Design and amendments](PLAN.md) · [Lab source](../../apps/lab/src/endowment)

An experimental, deterministic 3D branch of Wake. The question is whether the ability to invest in the surrounding water can be transmitted by a travelling signal and give a connected structure a higher yield per founding grain. This is a separate lab page. It uses Wake's CPU model and leaves the main GPU simulation, rule version, preregistration, and production site inputs alone.

## See the handoff

Run `pnpm dev` and visit `/endowment/` at the lab address. The initial scene is paused just before the first stack discharge. Select **See stack**, then **Next release**, or play through the whole sequence. Drag or use arrows to orbit. **End** shows the counts at tick 1,500. The animation replays actual simulated frames. Guided view isolates relevant structures. Switch to the full view to see other bonds. Examples include a loop victory, a travelling mutation and an unplanted run. The comparison chart can switch between trained rates and equal starting rates with mutation. Both show recorded results independent of the current replay. The report checks the chart data against the archived runs.

To see what matters after release, keep the opening seed and run it with the film rinsed once and then with renewal stopped. Both keep charging investors. These tank-wide interventions happen just after the first intact stack release. A stack that never releases triggers neither.

## Local law

- In [film.ts](../../apps/lab/src/endowment/film.ts), each contact can spend 0–4 voltage per tick. It pays in full if it will have at least one unit left. Each voltage leaves one half-unit at each endpoint for six ticks. All payments precede wear. The local depth at a site includes the same column one layer above and below where present, capped at Q. The extra wear threshold is the nearest integer to `hazard × (1 − (depthA + depthB)/(2Q))` out of 65,536, in addition to Wake's ordinary wear. Every site uses the same law.
- Each signal carries its emitting link's rate. A face retains the rate associated with the strongest remaining trace, resolving ties by keyed priority. A charged new link samples one face. Optional mutation moves the copied rate one step with probability 1/32, reflecting at the boundaries. Unprompted links draw a fresh rate. A reset experiment redraws even at charged births. Variant labels are for observation.
- [tank.ts](../../apps/lab/src/endowment/tank.ts) keeps separate records for exclusive, overlapping and purely spatial evidence. [Wake's observer](../../apps/lab/src/wake/watch.ts) infers the complete discharges. No lineage membership, shape score or measured outcome enters the normal local law. The rinse and drain interventions use the observer to time a one-off experimental change.
- Matter remains 2,400 grains. The voltage audit checks that initial charge plus harvest plus one unit per new bond equals stored charge plus payments plus charge removed at discharge or wear. The film audit counts both endpoints and expiry. Light and other forcing supply energy.

## Reproduce

Run from the checkout root with Deno and Python 3. The report reads the adjacent JSONL files. Each line holds one seed, including both placements where applicable. `scores` is ordered stack then loops. In `fleet.jsonl` lines are ordered by founder rate, and each event records the rate sum, new and repeated mutation counts, event and parent IDs, current and sampled rates in edge order, and nonzero variant IDs. Elapsed ticks are integers.

```sh
d=docs/endowment-2026-12-12
python3 "$d/report.py"
deno run --no-lock "$d/audit.ts"
pnpm vitest run apps/lab/test/endowment.test.ts apps/lab/test/wake.test.ts apps/lab/test/haven.test.ts
pnpm typecheck
deno check --no-lock "$d"/*.ts
```

The full rebuild below writes to a new directory. The selection script reads the checked-in training rows and the competition drivers read the checked-in policies. Compare both inputs before proceeding. The audit checks aggregate scores and charge totals for 48 early-stopped versus full-length paid races on the training seeds. It covers both Q levels. Other layouts and the renewal interventions are outside that audit. It does not compare every frame. In headless trials a line can close once the original bonds or every possible successor have been ruled out and founder accounting is complete.

```sh
set -e
d=docs/endowment-2026-12-12
out=$(mktemp -d)
deno run --no-lock "$d/train.ts" 1001 1024 >"$out/train.jsonl"
cmp "$out/train.jsonl" "$d/train.jsonl"
python3 "$d/select_rates.py" >"$out/policies.json"
cmp "$out/policies.json" "$d/policies.json"
deno run --no-lock "$d/survey.ts" 1101 1172 >"$out/confirmation.jsonl"
deno run --no-lock "$d/survey.ts" 1301 1420 mixture >"$out/mixture.jsonl"
deno run --no-lock "$d/survey.ts" 1801 1848 challenge >"$out/challenge.jsonl"
deno run --no-lock "$d/fleet.ts" 1601 1700 >"$out/fleet.jsonl"
deno run --no-lock "$d/loose.ts" 1501 1512 >"$out/loose.jsonl"
deno run --no-lock "$d/renew.ts" 1101 1172 >"$out/renew.jsonl"
for f in "$out"/*; do
  cmp "$f" "$d/$(basename "$f")"
done
```

For the browser check, open the lab page with `playwright-cli open http://localhost:5173/endowment/` (adjust the port to match Vite), then run `playwright-cli run-code --filename=docs/endowment-2026-12-12/viewer.js`. It checks example scores, both post-release controls, rewind, custom seeds, chart values and layout at seven widths.
