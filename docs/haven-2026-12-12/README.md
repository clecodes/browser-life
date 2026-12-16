# Haven

A separate CPU experiment on [Wake](../wake-2026-12-12/RESULTS.md)'s 3D lattice. The hypothesis is that a temporary change in the water can make the arrangement that caused it more likely to recur. The apparatus uses finite exposure, changing currents and fixed material. No rule recognizes a family. No counter gives a bonus to a descendant.

[Research and council proposals](RESEARCH.md) · [Plan and review changes](PLAN.md) · [Results and limitations](RESULTS.md)

## See the comparison

Run `pnpm install --frozen-lockfile` and `pnpm dev` from this checkout. Open [/haven/](http://localhost:5173/haven/) on the reported dev port. This research route is outside the site's production inputs. The public WebGPU world, coordinator and frozen endpoints are unchanged.

| View | What to inspect |
|---|---|
| `?case=duel` | The selected stack breaks apart at tick 98. Compare 27 links with 26 at 182. Drag either tank to see the missing bridge. |
| `?case=strand` | A free assembly from seed 903. Remove only shelter, then only diversion. |
| `?case=delay` | A 16-link structure. Remove both flow effects together, then each separately. |
| `?case=fork` | A seven-link case from a fresh seed. Material retention and current diversion each matter. |
| `?case=gate` | A seven-link middle builder. Compare removing site protection with removing shelter. |
| `?case=garden` | Choose either stack, any seed from 1 to 999999, the comparison field, reach, effect and stress. |

Each replay opens paused at a point of interest. Start rewinds, Play runs to Compare, and Play again continues to the end. The timeline shows live contacts at the first destination, including later reuse by other structures. The readouts separately check actual handoffs. The two cameras follow the same locations. The coral dash is a comparison guide for up to four missing links. Violet rings in continuous runs isolate the original builder's contribution available to the selected effects, with no inferred boundaries around other structures. They use launch sites and times reconstructed for display. In the prepared comparison they show each full preloaded field. Turn the overlay off to inspect links.

## Rules and accounting

- Sites stay on Wake's 18 × 12 × 6 periodic prism lattice. A stored grain, a free grain or a cooling grain is always the same integer ID. `audit` checks all 2,400 exactly once, endpoint occupancy and the degree limit of three.
- Before the next physical tick, every three-contact site launches five field units on the current heading. Each follows the corresponding straight path for two through six steps. Direction is fixed at launch. Arrival adds to a scalar depth. Exactly 160 ticks later the deposit expires. Even if every potential origin sent all five units along every possible heading for 160 ticks, local depth is bounded by 6 × 5 × 160 = 4,800, within Uint16. The local response saturates at 32. At most six headings per distance can reach the site. The separate narrow control sends five units to a single distance.
- Shelter reduces local link wear by the sum of the two endpoint depths divided by 64, rounded down, with residual wear at least one. Added shear applies only to vertical links. Diversion samples another neighbour and can redirect the existing moving unit toward greater protection. Retention can instead keep that unit at home. Guarding can veto spontaneous nucleation or uncharged growth from a free end. It cannot veto charged assembly.
- The scalar changes matter transport and hazards. Its units represent an imposed environmental response with no energetic price. All material transfers use the existing finite supply. Extra effects use disjoint random-key ranges. Ordinary Wake has an overlap between cooling and contact proposals. A separate cooling namespace and a second sensitivity with individual cooling keys check for dependence on that overlap.
- `wake/physics.ts` accepts an optional medium, `wake/watch.ts` passes it through, and `wake/lens.ts` accepts an optional display overlay. The solver never receives information on who emitted the signal. Observer records, seeded arrangements, erasures and scoring are experimental apparatus. The raw field retains origin and launch time for counterfactual removal. Erasure takes place after a complete discharge and before the next tick. Existing changes to the water and to matter remain. In a partial erasure both fields receive identical new emissions from that branch’s evolving state.

## Reproduce

From the repository root, the only survey dependencies are Deno and Python 3. The scripts stream one row per seed. Use any subset of each interval for a quick check. These commands generate new files in a temporary directory, compare them to the checked-in evidence, then analyse the checked-in rows.

```sh
d=docs/haven-2026-12-12
out=$(mktemp -d)
deno run --no-lock "$d/survey.ts" garden 301 444 > "$out/garden.jsonl"
deno run --no-lock "$d/survey.ts" race 601 696 > "$out/race.jsonl"
deno run --no-lock "$d/survey.ts" long 901 912 > "$out/long.jsonl"
deno run --no-lock "$d/survey.ts" long 913 924 > "$out/replication.jsonl"
deno run --no-lock "$d/forks.ts" 601 696 > "$out/forks.jsonl"
deno run --no-lock "$d/wild.ts" 901 924 > "$out/wild.jsonl"
deno run --no-lock "$d/channels.ts" > "$out/channels.jsonl"
for f in "$out"/*.jsonl; do cmp "$f" "$d/$(basename "$f")" || exit 1; done
python3 "$d/report.py"
```

- `garden` has 23 arms per incoming shape. `hit` and `form` are first ticks, or zero. `best` is the peak count of target links. `full` counts complete releases with every link born after the controlled first tick. `other` means no exclusive verified path to the donor. `deeper` counts verified indirect releases. `stock` and `empty` are summed across 240 site observations. `cover` is the initial capped sum on six junctions. `peak` is the largest raw depth.
- `race` records 460 ticks. `a` is the intact founder release, `b` direct translated releases and `c` exact second handoffs. `cost` is total field emitted, including inert fields in controls. `split` uses a separate site-key range. `forks` clones the shared state and records [lost, gained] event counts matched by tick and location. `grain` uses individual cooling keys. Both tests include failed starts.
- `long` and `replication` count qualifying discharges and chains by 2,400-tick window. `wild` deduplicates individual handoffs within overlapping triples, then forks them. `same` gives the new discharge tick at the original destination. `total` counts all eligible destinations. `channels` is a post hoc factorial check for the three failures and one delay. Array index is the bit mask of effects losing access to the builder's deposits. Add 1 for wear protection, 2 for retention, 4 for site protection and 8 for diversion. A zero outcome means no matching handoff.
- `pnpm typecheck`, `pnpm vitest run apps/lab/test/haven.test.ts apps/lab/test/wake.test.ts` and `pnpm build` cover the main code paths. With the viewer already open in playwright-cli, run `playwright-cli run-code --filename=docs/haven-2026-12-12/viewer.js` for controls, selective erasure, rewind and layout checks.

## Review record

Separate council work investigated sources, proposed causal controls and piloted a different wear model. Plan review broadened the plume, added rotation, fixed common exposure and required a no-shear baseline. Implementation review led to shared-state forks, full-footprint and shifted-field controls, separate accounting for uncertain ancestry, alternate cooling keys and explanations tied to the actual replay. The first large loose-water case prompted the additional 12 seeds and selective effect tests. All later analyses are exploratory.
