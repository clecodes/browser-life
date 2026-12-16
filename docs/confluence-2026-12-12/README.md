# Confluence · Can separate loops discover cooperation?

[Findings and limits](RESULTS.md) · [Council and primary sources](RESEARCH.md) · [Plan, pilot and amendments](PLAN.md)

This is a standalone 3D phase of [Endowment](../endowment-2026-12-12/README.md). The tank starts with 2,400 grains, 48 of them bound into eight separated hexagons. A short current brings some within reach. Each site can spend charge from a local link to join a neighbour. A working connection affects motion, charging, shared film and the route of a discharge. The code identifying partners, shapes and descendants is downstream of the physics. The main WebGPU reference, rule version and frozen experiment are unchanged.

## Watch

Start `pnpm dev` from the repository root after `pnpm install --frozen-lockfile`. Open [Confluence](http://localhost:5173/confluence/) on the development server. Use **Start apart** and **Play** to see the whole encounter. **Connection** jumps to the first relevant link. The release buttons stop one tick before a discharge, while the bonds are still visible. Use **Step** to see the signal leave. Drag to orbit. Switch sides at any tick. The bars below the tank show the archived ensemble.

| Example | What to look for |
|---|---|
| [Four loops join](http://localhost:5173/confluence/?case=four) | Five connectors survive two reconstructions after paid joining ends. This rare example uses calm water. |
| [Both partners](http://localhost:5173/confluence/?case=pair) | The first paid offer gets one working connection. Switch to **Tether only** and try **Pay only** in the comparison menu. At **End**, check the two original partners separately from the tank total. |
| [Inactive at the start](http://localhost:5173/confluence/?case=storm) | Select **Show adhesion** to watch local variation during the first 72 ticks. |
| [A branching trio](http://localhost:5173/confluence/?case=overlap) | Compare exact assemblies and surviving rims when discharges overlap. |
| [A mutation travels](http://localhost:5173/confluence/?case=trait) | See how a new bit propagates in a mixed founding population. |
| [Going alone wins](http://localhost:5173/confluence/?case=loss) | More rings reach the second handoff when adhesion is blocked. |
| [From loose grains](http://localhost:5173/confluence/?case=loose) | All grains begin unbound. The score switches to activity in the water. |

## Reproduce

The scripts use local TypeScript imports and Python's standard library. Run from the repository root. The report validates the seed lists, checks the archived counts against the viewer and prints the paired intervals. The audit compares full trajectories with the early stopping rule on six seeds across all 20 arms, checks replay after rewinding, verifies the positions of 192 tethered pairs through mixing and reruns three complete noise trials. Short runs stop only when every original rim has been lost and all possible handoffs have been ruled out.

```sh
d=docs/confluence-2026-12-12
out=$(mktemp -d)
pnpm typecheck
pnpm vitest run apps/lab/test/confluence.test.ts
deno check --no-lock "$d"/*.ts
python3 "$d/report.py"
for arm in mix neutral storm
do
  deno run --no-lock "$d/sensitivity.ts" "$arm"
done
deno run --no-lock --allow-read="$d" "$d/audit.ts"
node "$d/export.mjs" "$out/Confluence.html"
```

The export is self-contained and works offline. For a browser smoke test with the development server running, use `playwright-cli open http://localhost:5173/confluence/` followed by `playwright-cli run-code --filename=docs/confluence-2026-12-12/viewer.js`.

To regenerate all 8,984 trajectories in a scratch directory and compare them byte for byte, keep the same `d` and `out` variables. Each command also accepts a shorter inclusive seed range.

```sh
deno run --no-lock "$d/survey.ts" 2001 2384 > "$out/confirmation.jsonl"
deno run --no-lock "$d/loose.ts" 3001 3012 > "$out/loose.jsonl"
deno run --no-lock "$d/storm.ts" 4001 4256 > "$out/storm.jsonl"
for f in "$out"/*.jsonl
do
  cmp "$f" "$d/$(basename "$f")" || exit 1
done
```

## Read the records

Each line is one seed across matched treatments. [survey.ts](survey.ts) defines the arm names. [tank.ts](../../apps/lab/src/confluence/tank.ts) implements event attribution. [adhesion.ts](../../apps/lab/src/confluence/adhesion.ts) contains the local rule and [drift.ts](../../apps/lab/src/confluence/drift.ts) the motion constraint.

- `a`, `b` and `c` count original rims and successive handoffs. `hits` lists the corresponding founder indices at C, including repeated branches. `represented` counts different founders. `distinct` counts discharges.
- `strict` and `sampled` narrow C to unique sources or to the packet that actually supplied each trait. `paidA`, `exactB` and `exactC` count whole discharges of acquired assemblies. `exactRims` counts the participating founder rims at C. `largest` is the maximum number of those rims in one exact C.
- `ports`, `ready`, `offers` and `meet` concern mixing only. A paid offer may be inert. `meet` counts offers between disconnected intact founders. `pair` and `time` identify the **first** paid offer if it connected separate founders, even after mixing. `joint` checks for that pair in a single C.
- `aOn`, `bOn` and `cOn` classify by the founding state. `bitsB` and `bitsC` measure actual active links. `retained` counts C rims carrying at least one B variant on a packet sampled from that B discharge. `copied` counts such links. The [noise trial](storm.ts) additionally traces the two donor labels. The [loose start](loose.ts) checks for disconnected cyclic components without founder labels.
