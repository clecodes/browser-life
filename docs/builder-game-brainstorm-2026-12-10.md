# A builder game on Soft Roam 3D: brainstorm (2026-12-10)

Status: **exploratory, a brainstorm and not a plan.** Nothing here is registered, nothing was
built or run, and no physics, checkpoint format or golden pin changes. It answers the question
asked on 2026-12-10: what would a mobile-first game with a desktop expansion look like if it
crossed a factory-building game with Soft Roam 3D? Three models (Fable, Codex Sol 6.2 and
Antigravity) each read `origin/main` at 01c0ea7d and proposed five directions; this note and its
page merge them into five.

- The page with the diagrams: `docs/builder-game-brainstorm-2026-12-10.html`
- The brief, the three full answers and the script that draws the page:
  `docs/builder-game-brainstorm-2026-12-10/`

## The five directions

Each one puts the player's hand in a different place and leaves the life itself alone.

| # | Direction | Where the hand sits | Council |
|---|---|---|---|
| 1 | **Jar Works** | Between jars: taps and pipes move matter and lineages from one sealed jar to the next | Top pick of Fable (Strata) and Antigravity (Conduit); Codex proposed a variant (Detritus Freight) |
| 2 | **Snow Line** | On the food: the player routes and times the food snow inside one jar | Top pick of Codex (Snowworks); Antigravity third (Drift Feeder); Fable's second pick, Drovers (scent roads), and Tide Table belong here |
| 3 | **Waterworks** | On the water: baffles, currents and layers shape the column | Antigravity's second pick (Strata Works); needs the most new kernel work |
| 4 | **Tithe** | On what leaves: the player harvests life as the currency | All three proposed a variant; nobody put it in their top two |
| 5 | **Living Span** | Sockets that life must bridge to close a circuit | Codex's second pick; Antigravity said do not build |

Control circuits (Fable's Governor, Codex's Tide Logic) were rejected by the models that proposed
them. They survive only as a possible desktop layer.

## Recommendation

Build Jar Works as the spine, with Snow Line as what the player builds inside each jar.

1. A watch first: do bodies visibly follow moving food? About one day.
2. Then two to three days: three small linked jars on the CPU twin, one tap, and a matter ledger
   that shows nothing is minted.

## Found after the page was drawn

- **The first watch may already exist.** The `claude/super3d` branch has drifting feeding grounds
  (`groundsDrift`) with whole-body steering on the CPU twin, wired to that branch's page. Neither is
  on `origin/main`. Opening that page may answer step 1 without new code.
- **Depth taps rest on an unmeasured premise.** Jar Works assumes lineages sort by depth. The one
  control on record leans against the lift gene mattering much: with buoyancy off, 70% of cells
  still sat off the floor, against 82% with it on. The linked-jars watch should look at this first.
- **Different jars may grow look-alikes.** Antigravity doubted that four genes and flat sheet plans
  give visibly different body forms.

## What the council found in the engine

- Soft Roam 3D has no way to act on a running jar. Every page control starts the run again from
  step 0. A game needs a logged player-action path (seed, config and action log), kept out of the
  snapshot so the pins do not move.
- The renderer needs WebGPU. Only the simulation falls back to a CPU worker.
- `restore()` refuses a different geometry, so a save grows by adding jars, not by resizing one.
- Phone speed is unmeasured. Every number on record comes from one M1 Max.
- A 12,000-step year takes about 100 seconds on that machine, so away time needs a hosted island or
  a bounded catch-up window.
- Whether two different GPUs give the same bits is untested.

## Decisions for the owner

- Is the jar network the spine, or should a single living column (Snow Line or Waterworks) be the
  whole game?
- Should the moving-food watch run first?
- Is harvesting life as a currency in the spirit of the garden, or too cold?
- Is away time worth a hosted island from the start, or should version one pause?
