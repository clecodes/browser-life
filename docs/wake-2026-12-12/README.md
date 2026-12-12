# Wake

[Results](RESULTS.md) · [Research](RESEARCH.md) · [Plan and review amendments](PLAN.md) · [Local physics](../../apps/lab/src/wake/physics.ts) · [Observer](../../apps/lab/src/wake/watch.ts)

Wake is a dev-only CPU experiment. It keeps Nacre's triangular lattice geometry and shared patches, the four-ring graph from Tidepool, and the distinction between shape and occupancy. It replaces the external bath schedule with local electrical excitation, fast conduction, signal transport and cooling. It does not change the main WebGPU rule version or add a production route.

## Watch a handoff

Run `pnpm install` and `pnpm dev`. On the printed lab URL open one of these paths.

| Path | Example |
|---|---|
| `/wake/?wild` | No planted bonds. In this selected example the camera picks up a 15-link assembly before tick 601 and follows its arrangement through ticks 722 and 825. **Start** returns to the completely loose initial state. |
| `/wake/?tick=181` | Two four-ring stacks made using the wake of a single prior stack. Use **Replay** to see the split. The focused branch is coral. The other is blue. |
| `/wake/?mode=edited` | Change one bridge in the middle stack just before tick 202. Compare the third entry with and without the manual edit. |
| `/wake/?wild&mode=muted` | Let the spontaneous middle assembly dissolve but suppress its packets. **Check site** visits the position and time of the original third assembly. |

The seed link below the controls restores the current frame through tick 12,000. It omits zoom, camera, pause speed and presentation settings. A frame link opens paused. **Whole tank** widens the field of view. Drag to orbit, scroll to zoom, or use arrows and Space while the canvas has focus. The tank wraps horizontally. A link can disappear at the cut in this view. The simulation continues past the observation window. Search results in the sidebar describe only the stated window.

The viewer runs a separate deterministic observation first to find examples worth following. The main simulation then advances from the initial state. Interventions take place only when selected. For planted 22 in cycling water it follows the first editable successor, as in the survey. In other planted conditions it prefers a successful relay when available. Loose water shows the largest verified triple by link count, falling back to a verified pair. Turquoise, coral and lime correspond to the selected discharges. Other assemblies appear in blue. The large dots are bound grains, small drifting dots are loose grains, and gold marks show packets and patches. Cooling grains are counted separately and omitted from the picture. Visual offsets keep co-located loose grains visible. Only the camera, highlights, event buttons and playback speed use advance knowledge.

## One tick

1. On the periodic 18 × 12 × 6 triangular prism grid, a face holds one scalar with maximum 40. Decrease each positive value by one. Each flying packet moves one face in its heading. After four moves it deposits its power by maximum, then disappears. A patch stores no contact or source. Its triangle or rectangle touches several possible edges.
2. Start with one grain at each site and a keyed allocation of the remaining stock. At most one loose grain per nonempty site moves each tick. Three in sixteen direction draws follow the current. Others pick a neighbour. Cooling grains walk without binding for 255 ticks and then become loose again. A first contact consumes one local grain. The last contact breaking releases it. Grain identifiers enable accounting. No binding choice reads an identifier.
3. A bond counts adjacent contacts at its ends. Without support it cannot charge. Otherwise add 1, the support count, the light level shifted right eight bits, and a keyed integer from 0 to 3. Wear can interrupt this process. Isolated, exposed and interior contacts have wear thresholds 970, 100 and 1 per 65,536, plus 0–2 from lagged heat. Light has period 337 ticks. Current changes between six headings over 191 ticks. Steady water fixes light and temperature at 512 and the flow at heading 0.
4. At excitation 860 a pulse starts. A lateral contact favours its own axis downstream. A vertical one follows the current. A junction with four adjacent links can also send an opposite stream on six of sixteen keyed values. A pulse carries priority and heading information up to 18 contact hops in synchronous substeps. The strongest arriving priority wins. Before dissolving, fired contacts each excite packets from every adjacent face with power equal to excitation shifted right three bits, capped at 40. There is no search for a completed ring, a group or a parent in the solver.
5. Local grain collisions with all incident faces charged have binding threshold 13,800 + 5 × light per 65,536. Charged proposals use fixed edge order. On two of 32 keyed draws per tick a bare contact is proposed at one random edge in the tank. Random extension from an end without charge has threshold 27 per 1,024. One vertical and two non-acute lateral ports per site. Saturation of a patch can alias several different writers. See [limits](RESULTS.md).

The maximum charge increment is 12. An excited bond fires below 872, well inside its 16-bit field. Trace values and degrees fit in eight bits. Site, edge and grain indices are below 6,000. Arrays use integers. Motion, release and encounter decisions use the original Tidepool integer key and fixed sine table. Energy is externally supplied. Bound, cooling and loose material sum to exactly 2,400. `audit.ts` independently visits the pool lists and checks every identity and degree.

## Reproduction of the measurements

From the repository root, run the following in Bash or Zsh. The long and open-water runs take longer than the planted examples.

```sh
d=docs/wake-2026-12-12
out=$(mktemp -d)
deno check --no-lock "$d"/{survey,loose,long}.ts
deno run --no-lock "$d/survey.ts" > "$out/stack.jsonl"
deno run --no-lock "$d/survey.ts" sea > "$out/sea.jsonl"
deno run --no-lock "$d/loose.ts" > "$out/loose.jsonl"
deno run --no-lock "$d/long.ts" > "$out/long.jsonl"
for name in stack sea loose long; do cmp "$d/$name.jsonl" "$out/$name.jsonl"; done
python3 "$d/report.py"
uv run "$d/verify.py"
pnpm vitest run apps/lab/test/wake.test.ts
```

For browser checks, open the page in a Playwright CLI session. Run `playwright-cli run-code --filename=docs/wake-2026-12-12/viewer.js` in that session. Survey bounds can be supplied as `survey.ts stack 101 101`, `survey.ts sea 201 201` or `long.ts 201 201`.

`stack.jsonl` stores event totals, decoded stacks, chain IDs and intervention results. `sea.jsonl` stores measured opportunities and exact matches, with the complete edge lists of candidate triples. `loose.jsonl` records paired interventions from those verified triples. `long.jsonl` stores the late-run window summaries. Event IDs are local to a run. `first` and `last` are the earliest and latest formation times among the actual links present just before firing. `directions` records pulse headings before any imposed scatter, and `parent` is zero when unassigned. The independent NetworkX check reconstructs the positive graphs, spatial translations and material separation. It cannot independently infer causal labels from endpoint records. Rerun the simulation and the intervention tests to check those.
