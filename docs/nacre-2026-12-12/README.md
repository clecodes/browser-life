# Nacre

An isolated, CPU-based 3D experiment in passing architecture through a temporary environmental field. [Results](RESULTS.md) · [Research](RESEARCH.md) · [Plan and amendments](PLAN.md) · [Code](../../apps/lab/src/nacre)

## Watch

From the checkout, run `pnpm install` and `pnpm dev`. Open the following paths on the printed lab URL. The production entry list and main CPU/GPU rules stay unchanged.

| Path | What to watch |
|---|---|
| `/nacre/` | A stack from Tidepool writes a field. Stop at **Empty 1**. All 24 starting grains are sealed away. Follow the new colours through three replacements. |
| `/nacre/?edit` | Starts at the first replacement, with a bridge moved by hand. Jump to **Second** and **Third**. Undo the move and repeat. Compare the two numbers in the ring diagrams. |
| `/nacre/?after` | Two views of the same unprepared water at tick 400. Click **Replay removal**. In the empty interval each tank has the same charge distribution by height and face type, in different positions. Drag either view to orbit both. |
| `/nacre/?water` | Two staged replacements of a loose-grain network. Turn off the wall adjustment. **Return to open water** continues from the source. **Test this network** repeats the assay at any later time. |

Drag or use arrow keys to turn. Scroll to zoom. Space on a focused canvas toggles playback. The seed link below the controls captures the committed simulation state. Paused frames also update the address in the web app. Link reconstruction replays from the beginning and accepts up to 20,000 open-water ticks. The simulation can keep running beyond that. Zoom, camera and layer are local presentation choices.

The chamber shows a projection of 3D lattice locations. Loose grains are small dots with a fixed display offset to separate grains on the same site. Gold diamonds mark shared charge. A broken rim gets a dash. The two little diagrams inspect the expected middle layers at the current pose. The graph score sees all bonded sites, including stray links elsewhere.

## Rules and accounting

- [lattice.ts](../../apps/lab/src/nacre/lattice.ts) builds 366 sites, 1,241 possible edges and 1,356 shared patches on a radius-four triangular lattice with six levels. Each triangular or rectangular patch can be excited by any of its bounding links. All light and agitation are external, with periods of 320 and 157 ticks.
- [kernel.ts](../../apps/lab/src/nacre/kernel.ts) stores one integer charge per patch. Each tick subtracts one down to zero. Saturation is 132. Each existing bond can write charge to its incident faces. A prospective link counts adjacent patches with charge at least 16. The [plan](PLAN.md) gives the fixed rates and controls. Collisions run in cyclic edge order from a keyed starting offset, so earlier successful contacts can block later ones. One grain may make one vertical contact and up to two lateral contacts with no acute bend. No graph code enters this calculation.
- On a fluid tick, at most one loose unit per site moves simultaneously to a neighbour, with a reversing vertical bias. Transfers use a signed buffer bounded by −1 and +8. Each first contact at an unoccupied site consumes one local loose unit. Losing the last contact releases it. A site can hold at most the bath's 460 units, so 16-bit counts have room. Degree is at most three. Ages saturate at 65,535. Random decisions reuse Tidepool's integer key and sine helpers. All survey matter sums are below 6,000.
- [protocol.ts](../../apps/lab/src/nacre/protocol.ts) allocates fresh stock at the start of the experiment. The invariant is **bound + loose + sealed + retired = initial allocation**. Charge has no mass. A staged replacement takes 158 displayed ticks. It holds connectivity fixed during 18 ticks of exposure, retires the entire volume, waits 16 ticks empty, adds 460 fresh units, permits assembly for 92 ticks and clears every patch. The 32 ticks before measurement allow motion and weak wear. The delay control advances an extra 140 dry ticks at retirement. Receiver motion starts at its own time zero. Surviving connections write the next field. Charge transported outside the finite volume is counted as clipped and discarded.
- In open water, motion, wear, assembly and writing overlap. Wear per 65,536 is 45 plus 230 at a free end and the absolute tide shifted right four bits. Links older than 540 ticks dissolve. Far below full patch coverage, bare contact rates per 65,536 are 5, 98 and 560 for zero, one or two already bound endpoints. From age six a bond adds nine to neighbouring patches when a keyed 11-bit draw is at most the light level. No schedule forces the tank to renew. [after.ts](../../apps/lab/src/nacre/after.ts) performs the single removal intervention using its current unsaturated or saturated charges as they stand.
- [source.ts](../../apps/lab/src/nacre/source.ts) reconstructs Tidepool seed 1, tick 204, group containing grain 20. [graph.ts](../../apps/lab/src/nacre/graph.ts) finds bridges and removes them. Each remaining block must be a single six-cycle and the blocks must form one path. For the internal rings it reads shortest junction distances up to reversal. We preserve this undirected topology in a new embedding. Grains carry no family labels. The editor and playback cache are outside the solver.

## Reproduce

From the repo root, these commands compare fresh deterministic outputs to the records here. The development seeds were 1 and 2. The main survey uses seeds 11–74, the exploratory single removal uses 101–164.

```sh
d=docs/nacre-2026-12-12
out=$(mktemp -d)
deno check --no-lock "$d"/{survey,walls,glass,natural}.ts
deno run --no-lock "$d/survey.ts" > "$out/runs.jsonl"
deno run --no-lock "$d/glass.ts" > "$out/glass.jsonl"
deno run --no-lock "$d/natural.ts" > "$out/natural.jsonl"
for file in runs glass natural; do cmp "$out/$file.jsonl" "$d/$file.jsonl"; done
python3 "$d/report.py"
deno run --allow-read="$d" --no-lock "$d/walls.ts"
uv run "$d/verify.py"
pnpm vitest run apps/lab/test/nacre.test.ts
```

For a short run, `survey.ts 11 11` restricts both bounds to seed 11. For the browser check, open the dev page in a Playwright CLI session and run `playwright-cli run-code --filename=docs/nacre-2026-12-12/viewer.js` in that session.

In `runs.jsonl`, each `series`, `edited` or `sham` observation lists graph code or null, vertex count, link count, intact ring blocks, component count, cumulative charge clipped, and undirected edge pairs. The edit series start at replacement two. Ineligible pairs remain in the file as identical unedited branches. In the water rows and `glass.jsonl`, `start` is the original edge list and each `overlap` lists source size, output size, intersection, cumulative clipping and the output list. The independent checker verifies the staged graph codes and water overlaps. The separate `natural.jsonl` records counts at the end of the single-removal test. Regenerate it to verify those counts.
