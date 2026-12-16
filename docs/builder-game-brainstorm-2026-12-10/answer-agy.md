# Council Proposal: Mobile-First Builder Game on Soft Roam 3D

## Position on the Core Tension (and the One-Thumb 3D Problem)

A factory game puts your hand on **routing, constraints, and throughput**. Soft Roam 3D puts evolution in charge of **morphology, swimming, and ecology** under exact integer matter conservation. The way to fuse them without falling into the Spore trap (designing creatures) or the screensaver trap (only tweaking global sliders) is to make **conservation of matter and spatial bottlenecks** the factory floor, while **unscripted lineages** are the unruly, self-modifying workforce that either exploits your infrastructure, clogs it, or evolves around it.

Designing **phone-first** sharpens this further. Free 3D placement with one thumb on a portrait screen is miserable—depth ambiguity, thumb occlusion, and camera fights kill flow in thirty seconds. Every direction below solves one-thumb 3D interaction by **collapsing placement to a 2D gesture** (a pipe schematic, a thumb-driven depth-slice rail, a surface/floor flip, a press-drag-lift field, or a snap-to-peg trellis) and by **rethinking world geometry**: Soft Roam 3D's default `tank` (`128×128×32`) is a wide 4:1 slab suited to a desktop monitor, whereas `roam3dDims` already allows **portrait-native tall columns** (`64×64×128`) and **micro-vats** (`32×32×32`, `64×64×32`) that fit a vertical phone screen and a mobile thermal budget.

What makes someone open the game tomorrow is not a timer or energy bar—it is **evolutionary suspense**. When you close the app after re-routing a pipe, opening a sieve, or shifting a snow rail, you genuinely do not know whether your lineages adapted to the new pressure, broke through a filter, or starved a downstream tank. Deterministic fast-forward gives you an honest, verifiable morning shift report and a 5-second highlight replay of what happened while you were gone.

---

## Direction 1: CONDUIT (The Multi-Vat Living Logistics Network)

### 1. Name and one-sentence pitch
**CONDUIT** — A Factorio-style closed-loop pipe network connecting many small, unmodified 3D Soft Roam vats where each vat's ecology is an evolving "machine" and you route living bodies, food, and detritus between them.

### 2. Player hand, what evolves, and what the factory produces
- **What the player builds:** Vats (each initialized with a chosen regime of *existing* Soft Roam 3D levers: e.g., high-snow Nursery, `wearShelter`+`engulf` Crucible, `kinds: true` Hunting Vat, `grounds` Nomad Vat), **Matter Pipes** (pumping floor detritus/reservoir matter between vats), **Live Siphons** (extracting bodies from a depth band in Vat A and injecting them into Vat B), **Strainers/Splitters** (filtering transfers by inferred body size, shell count, or mouth count), and **Buffer/Sanctuary Vats**.
- **What evolves on its own:** Everything inside every vat. Lineages evolve body plans, buoyancy (`gLift`), swimming (`gChase`/`gDrive`), shells, and mouths locally—and migrants exported through your siphons invade downstream vats and hybridize the ecological web.
- **What the factory produces (throughput to optimise):** **Continuous steady-state delivery of refined biological grades to Export Vats** (e.g., *sustained bodies ≥12 cells/min*, *armoured shell biomass/min*, or *self-sustaining predator-prey output*) under strict **factory-wide matter conservation**. Matter you pipe out of a Nursery must eventually return from downstream detritus pipes, or upstream breeding stalls.

### 3. Core loop and bottleneck puzzle
1. **Place & tune vats** with distinct physical niches (Nursery → Crucible → Predator Vat → Detritus Recycler).
2. **Route pipes & siphons** on the 2D schematic, setting depth taps (surface/mid/floor) and size/kind strainers.
3. **Watch live 3D vats** to see if bodies actually reach your siphon depth and survive transplant into the next regime.
4. **Diagnose ecological bottlenecks** (starved upstream reservoir, downstream predators wiping out prey, or Nursery lineages evolving into tiny single-cell specks that slip past your `≥6 cell` strainer).
5. **Refactor the network**—add parallel nurseries, split detritus return ratios, drop in a Sanctuary backup vat, or splice a mutant clade from Vat 4 back into Vat 1.

**The bottleneck puzzle:** *Ecological impedance matching under closed-loop conservation.* Unlike Factorio assemblers with fixed recipes, your "machines" drift. If your Crucible Vat breeds bodies that sink below your midwater siphon, throughput drops to zero—not because a belt jammed, but because `gLift` evolved downward.

### 4. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** You open to the **Pipe Board**—4 to 6 glowing glass cylinders on a clean dark 2D canvas connected by animated pulsing tubes. A red pulse on Pipe 3 shows the Predator Vat is starving. You **tap Vat 2 (Crucible)**; it expands seamlessly into a live 3D `64×64×32` snowglobe you spin with one thumb. You see thick colonies hugging the upper water while your siphon sits near the bottom. You drag the siphon's **depth tab** on the right bezel up to the bright band, swipe down to return to the Pipe Board, drag a **Return Detritus** branch from Vat 3 back to Vat 1 to balance matter, watch the flow meters turn green, and pocket your phone.
- **Desktop expansion (same save):** The save is a lightweight JSON graph + deterministic vat states/logs. Open it on desktop and: (1) the facility canvas expands from 4–6 micro-vats to **16–64 vats**, including docking **`tank` (128×32) and `cube128` "Mega-Vats"** directly into the same pipe network; (2) **4 to 9 vats render live in 3D simultaneously**; (3) a **Throughput & Clade-Flow Dashboard** graphs matter/step on every pipe and tracks which founder families migrated across which pipes; (4) **Module Blueprints** let you copy-paste whole self-stabilizing 3-vat loops and take any single sub-cluster back to your phone.

### 5. Away-from-phone time
When closed, the phone does not burn battery. On reopen, the app runs a deterministic **Shift Catch-Up** (e.g., 2,000–6,000 steps across your vats in 3–6 seconds on GPU/worker, or pulls the latest verified checkpoint if your desktop ran as an archipelago worker overnight). You get a **3-line Morning Shift Log** ("Vat 2 output −62% at step 18,400: bodies drifted above siphon"; "New 14-cell armoured clade crossed Pipe 4"; "Vat 1 reservoir low") with a one-tap **"Watch the Break"** replay that scrubs straight to the step a pipe stalled.

### 6. Kernel cost
- **Existing levers used:** *All of them*, simultaneously in different vats (`grounds`, `engulf`, `wearShelter`, `kinds`, `drain`, `sight`, `steer`, `life`, `sink`, `recycle`).
- **New optional kernel keys needed:** **ZERO for v1!** Every vat runs the unmodified, pinned CPU/GPU twin (`packages/softroam3d-ref` and `packages/softroam3d-gpu`).
- **Game-layer work outside the kernel:** Deterministic **Boundary Transfer** (every `N = 200` steps, modeled on 2D's `packages/schema/src/exchange.ts`): moves exact integer matter between vats' `reservoir`/`floorFood`, and transplants complete connected bodies (preserving `mother`, `brace0..3`, `plan0..7`, genes, and exact `store`, relabeling slots via `found()` + `restore()`). Conservation residual across the entire multi-vat graph stays strictly `0`.
- **Optional future kernel key (not needed at launch):** `siphonZones` (gentle suction force toward a vat's exit port in `mechanicsSubstep`) so players can visually watch bodies get pulled into the tube.

### 7. Best-case sentence
> "If this works completely, you will see a glowing pipeline of specialized 3D aquariums where fast grazing colonies breed in a bright nursery, get siphoned into a turbulent crucible that forces them to armour up, and feed a predator tank whose dead-cell rain recycles back to fuel the nursery—until a mutant lineage slips through a strainer and hijacks a downstream vat."

### 8. Biggest risk & how it fails toward "pretty static"
- **Biggest risk:** Vat transfers feel like abstract teleportation rather than physical life moving, or micro-vats (`32×32×32`, cap 1,024) are too small for stable ecology and suffer frequent stochastic extinctions.
- **How it fails toward "pretty static":** If pipe transfer rates are too gentle, each vat settles into its own isolated winning family and the pipes just move numbers; if too violent, all vats homogenize into one bland generalist species. **Mitigation:** Vats must have strongly contrasting physical regimes (`grounds` vs. `kinds` vs. `engulf`) and strainers that force directional trait flow.

### 9. Cheapest first thing to build and watch (1–3 days)
A headless + simple web harness running **3 linked `64×64×32` vats (cap 2,048 each)** on `packages/softroam3d-ref`: Vat A (dense snow, plain cells), Vat B (`wearShelter` + `engulf`, sparse snow, receiving bodies ≥4 cells from Vat A every 200 steps), Vat C (`kinds: true` hunters, receiving bodies ≥8 cells from Vat B and pumping floor detritus back to Vat A).
- **What to look for:** Does Vat B sustain significantly larger bodies than an isolated control? Does matter conservation stay `0` across 20,000 steps? Can you visually break and fix Vat C's predator survival purely by changing the siphon depth and transfer cadence? If all three vats stabilize with zero ecological dependence on the pipes, the concept fails.

### 10. ASCII sketches

**Phone screen (9:16 portrait — Pipe Board & Vat Lens):**
```text
+-----------------------------------+
| CONDUIT  Step 42,800   Res: 0     |
| Throughput: 14.2 Shell/k  [>>]    |
+-----------------------------------+
|   +-----------+   +-----------+   |
|   | NURSERY 1 |==>| CRUCIBLE 2|   |
|   | [3D mini] |>=4| [3D mini] |   |
|   | 1,420 cel |   |  890 cel  |   |
|   +-----------+   +-----+-----+   |
|         ^               | >=8     |
|         | detritus      v         |
|   +-----+-----+   +-----------+   |
|   | RECYCLER  |<==| HUNTERS 3 |   |
|   |  410 cel  |   | ! STARVED |   |
|   +-----------+   +-----------+   |
+-----------------------------------+
|  VAT 2 TAP:  Depth [===o----] 62% |
|  Filter: [Size >= 8 v]  Rate: 1/2 |
+-----------------------------------+
| [Pipes] [Vats] [Orders]  [Play >] |  <- Thumb zone
+-----------------------------------+
```

**Core loop diagram:**
```text
 [Build / Re-route Pipes & Strainers]
                  |
                  v
    (Vats run deterministic 3D sim)
                  |
                  v
   [Bodies evolve & cross siphons] ---> (Clade drifts depth / shrinks / crashes)
                  |                                    |
                  v                                    v
   [Closed matter loops back to Vat 1] <--- [Diagnose bottleneck in 3D Vat Lens]
```

---

## Direction 2: STRATA WORKS (Hydro-Architecture Inside One Tall Column)

### 1. Name and one-sentence pitch
**STRATA WORKS** — A vertical 3D hydro-engineering factory where you build current jets, size-sorting sieves, snow nozzles, and harvest weirs inside a single tall water column to channel and sort evolving 3D life.

### 2. Player hand, what evolves, and what the factory produces
- **What the player builds:** Inside one tall water column (`64×64×128` on phone, cap 8,192), snapped to field voxels (`2×2×2` tiles):
  - **Snow Nozzles** (redirecting conserved `reservoir` snow to specific coordinates instead of random drops),
  - **Current Jets** (localized directional water currents pushing cells and drifting snow),
  - **Baffles & Size-Sieves** (solid walls or grates that pass single cells/snow while blocking bodies above `N` cells),
  - **Harvest Weirs** (extraction intakes that convert qualifying bodies touching them back into `reservoir` matter and score their yield).
- **What evolves on its own:** Bodies evolve buoyancy (`gLift`), body geometry (`plan0..7`), sheltering, and swimming (`gChase`/`gDrive`/`steer`) to ride your updrafts, shelter in calm eddies behind baffles, slip through grates, or fight currents to stay near nozzles.
- **What the factory produces (throughput to optimise):** **Spec-graded biological throughput** (units of matter/1,000 steps harvested in specific forms: *Large Intact Colonies ≥10 cells*, *Armoured Shells*, *Deep-Dwelling Detritus Grazers*) without depleting the breeding biomass in the column.

### 3. Core loop and bottleneck puzzle
1. **Slide the Depth Plane** up and down the tall column to inspect where snow falls and where lineages congregate.
2. **Stamp hydro-parts** (Nozzle, Jet, Baffle, Sieve, Weir) onto the 2D depth slice.
3. **Watch the water respond immediately**—snow plumes bend into streams, bodies tumble through chutes, big colonies catch on your sieve while specks wash through.
4. **Hit the evolutionary bottleneck**—e.g., over-harvesting large bodies leaves only fast-reproducing specks clogging the feeding eddy, or the dominant lineage mutates `gLift` to float *above* your weir intake.
5. **Re-engineer the plumbing**—add a bypass chute that flushes specks into a predator alcove (`kinds: true`), shift a thermal updraft to counter the lineage's buoyancy drift, and balance nozzle output against weir extraction.

**The bottleneck puzzle:** *Fluid retention vs. extraction vs. adaptive escape.* Too much current washes life out before it grows large; too little lets single cells monopolize food; too aggressive a weir either kills your breeding stock or selects for bodies that actively avoid the weir.

### 4. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** The tall `64×64×128` column fills 75% of the vertical screen like a luminous bioluminescent lava lamp. Your thumb rests on the **right-edge Depth Rail**—sliding it smoothly moves a glowing translucent horizontal cutting plane up and down through the tank (reusing the renderer's `peel`/`slice` aesthetic). Tap a tool at the bottom (`Jet`, `Sieve`, `Nozzle`, `Weir`), then tap directly on the glowing cutting plane to snap-place it; drag on the plane to aim a Jet's vector. One tap toggles `Side Elevation` / `Top-Down Slice` / `Spin 3D`.
- **Desktop expansion (same save):** Open the exact same column save on desktop to unlock: (1) **Dual Split-Viewport** (live 3D perspective beside an orthogonal side-cutaway with 3D flow streamlines and matter-flux heatmaps); (2) **Blueprint Stamps** (save and rotate 3D baffle-and-jet assemblies—like a "Centrifuge Separator" or "Sheltered Nursery Alcove"—and sync them back to your phone's quick-bar); (3) **Multi-Column Wing Expansion** (bolt additional `64×64×128` towers side-by-side via wall sluice ports, letting phone tend one tower at a time while desktop views the whole interconnected refinery).

### 5. Away-from-phone time
When you reopen the app, it runs a deterministic **Night Shift Burst** (e.g., 5,000 steps) with an **Auto-Shutter Valve**: if live biomass drops below 15% (an accidental extinction crash), the Harvest Weirs automatically close and the sim logs the exact step of the near-crash so your tank survives until morning. You greet a 4-second timelapse of snow streams and migrating swarms, plus a **"Drift Alert"** showing how mean body size and mean depth (`y`) shifted while you slept.

### 6. Kernel cost
- **Existing levers used:** `snow`, `sink`, `recycle`, `lift`, `steer`, `wearShelter`, `engulf` / `kinds`, exact `reservoir` ledger.
- **New optional kernel keys needed:**
  1. `hydroVoxels` (Uint32Array over `fieldCount` voxels): packs static cell type (empty, solid baffle, sieve with min-body-size `1..15`, weir intake with grade filter) + quantized current vector `(fx, fy, fz)` in `[-64, 64]`. Read in `mechanicsSubstep` (adds current push to `v` and reflects/blocks cells hitting baffles/sieves) and in `fieldsStep` (advects `waterFood` horizontally with current).
  2. `nozzles` (compact uniform list, e.g. up to 16 `(vx, vy, vz, radius, share)`): replaces random `PATCH` column in `snow` while still drawing strictly from `reservoir`.
  3. `harvestWeir`: in `die` or a post-`upkeep` pass, any body whose cells overlap a matching weir voxel dissolves its store back into `reservoir` and increments a census yield counter (zero conservation residual).
- **CPU-first feasibility:** Very clean to prototype **CPU-only** in `packages/softroam3d-ref/src/kernel.ts` (one extra lookup per cell per substep + nozzle override in `snow`) before porting the same 3 small passes to WGSL. All UI, orders, blueprints, and shift logs live strictly in the game layer.

### 7. Best-case sentence
> "If this works completely, you will see luminous streams of marine snow curling around your glass baffles while big translucent colonies gather in calm sheltered eddies, tumble through a current chute onto a size-sorting grate that drops single cells to a bottom scavenger basin, and occasionally outsmart your whole setup by evolving the buoyancy to ride the return updraft instead."

### 8. Biggest risk & how it fails toward "pretty static"
- **Biggest risk:** Soft Roam 3D's spring/repulsion mechanics (`mechanicsSubstep`) could cause bodies pressed against solid voxel baffles to bunch up into dense buckets—triggering the known **O(n²) per-bucket pair scan** (`CONTRACT-3D.md §4.1, §11`) and tanking frame rate!
- **How it fails toward "pretty static":** Bodies wedge permanently into one corner behind a baffle and form an immovable pile, OR currents overpower weak swimming (`thrustMax = 240`), turning living creatures into passive passive-drift confetti where evolution doesn't matter. **Mitigation:** Baffles must exert smooth repulsive pressure (like existing `kWall`) with a hard cap on current velocity well below `thrustMax`, so evolved swimming can genuinely fight or cross currents.

### 9. Cheapest first thing to build and watch (1–3 days)
Prototype CPU-only on a **`64×64×128` column (cap 4,096)** in `softroam3d-ref`: add just **one horizontal current jet band**, **one solid mid-water baffle shelf**, and **two fixed snow nozzles**. Render the baffle/jet as simple wireframe boxes in `apps/lab/src/softroam3d/`.
- **What to look for:** (1) Do bodies visibly surf, shelter behind, and swim against the current without jamming into O(n²) corner piles? (2) Does the population split into two visible depth/behavior niches (e.g. sheltered large bodies behind the baffle vs. fast drifters in the jet) over 12,000 steps? If bodies just pile into a single stalled blob in a corner, stop and fix baffle repulsion before adding weirs or UI.

### 10. ASCII sketches

**Phone screen (9:16 portrait — Tall Column + Depth Rail):**
```text
+-----------------------------------+
| STRATA WORKS   Yield: 840/k  [>>] |
| Order: >=8-cell colonies (64%)    |
+-----------------------------------+
| +-------------------------+  TOP  |
| |     *  * (Nozzle)       |   |   |
| |   ~~~~>  oOo   ~~~~>    |   |   |
| |   ======[Baffle]======  |   # <-+ Depth
| |  ~ ~ ~ (Active Plane) ~ |   |   | Rail
| |    oOoO  |   ooo        |   |   | (1 thumb)
| |  -------[Sieve >=8]---  |   |   |
| |       [Weir]   . . .    |   |   |
| |   . . (Floor detritus)  |  BOT  |
| +-------------------------+       |
+-----------------------------------+
| [Side] [Top] [3D]   Layer: y=76   |
+-----------------------------------+
| [Nozzle] [Jet] [Sieve] [Weir] [X] | <- Thumb zone
+-----------------------------------+
```

**Core loop diagram:**
```text
  [Slide Depth Rail & Place Hydro Parts]
                    |
                    v
   [Currents bend snow & sort bodies]
                    |
                    v
   [Weirs harvest spec -> Reservoir] ---> (Lineages drift buoyancy / clog grates)
                    |                                    |
                    v                                    v
     [Nozzles re-emit matter as snow] <--- [Tune jets, sieves & bypass chutes]
```

---

## Direction 3: DRIFT FEEDER (Closed-Loop Snow Logistics & Herd Migration)

### 1. Name and one-sentence pitch
**DRIFT FEEDER** — A supply-chain logistics game where you never touch the water or the creatures—you build floor dredges, lift pipes, and sequenced surface snow-beacons to herd migrating ecosystems across a 3D ocean.

### 2. Player hand, what evolves, and what the factory produces
- **What the player builds:** Exclusively **boundary matter infrastructure** on the roof and floor of the tank:
  - **Floor Dredges** (sucking settled detritus and dead-cell rain off specific floor zones faster than passive recycling),
  - **Vertical Lift Pipes & Surface Conduits** (moving dredged matter from floor stations to surface drop beacons with finite capacity and travel delay),
  - **Sequenced Snow Beacons** (timed emitters that pulse marine snow down into the water—player-controlled `grounds`!),
  - **Survey Buoys** (passive checkpoints that measure migrating body traffic and can trigger beacon relays).
- **What evolves on its own:** Migratory swarms! Inspired directly by the repo's finding that **moving feeding grounds** made 56% of cells sit in bodies of 8+ in Cube 512 (vs <1% with uniform snow), bodies evolve `gChase`, `gDrive`, `gTurn`, `gLift`, and large cohesive body plans (`steer: true`, `engulf`, `wearShelter`) to track your moving food waves—while ambush predators (`kinds: true`) evolve to lurk along your predictable corridors.
- **What the factory produces (throughput to optimise):** **Migratory Bloom Flux**—sustained multi-cell living biomass passing through a closed circuit of Survey Buoys per cycle, funded 100% by the conserved matter you successfully dredge back up from the swarm's wake.

### 3. Core loop and bottleneck puzzle
1. **Lay a Snow Circuit** across the surface (e.g., 4 beacons firing in a rotating clock) so food never sits still long enough to breed static carpets or specks.
2. **Place Floor Dredges behind the wave**—accounting for `sink` time as uneaten snow and dying cells fall to the bottom—and pipe that matter forward to the *next* beacon in the ring.
3. **Watch the living herd chase the rain** across the 3D volume (and watch stragglers starve or get engulfed).
4. **Hit the logistics bottleneck**—your ring moves too fast and loses the heavy multi-cell colonies (leaving only tiny specks), OR your dredge falls behind the sink lag so Beacon 3 runs dry and the herd collapses mid-crossing!
5. **Upgrade & branch the network**—add parallel figure-eight routes to shake off ambush predators, add buffer tanks on the surface conduits, and tune pulse timing to match your evolved lineages' actual cruise speed.

**The bottleneck puzzle:** *Closed-loop phase lag (Train-like logistics with living cargo).* Snow takes time to sink (`sink = 1/32`), bodies take time to eat and swim, dead cells take time to hit the floor, and pipes take time to pump matter back up. Your factory is a **living thermodynamic flywheel**: lose phase synchronization and the reservoir starves.

### 4. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** Oblique top-down view of the tank where the glowing surface pipe network floats cleanly over translucent water. Tap a one-thumb toggle (`ROOF` / `FLOOR`) to snap interaction between the surface beacons and the bottom dredges—zero 3D depth guessing. Tap-drag from Beacon A to Beacon B to link a timed pulse; tap a Beacon to adjust its beat (`4k` / `8k` / `12k` steps); flip to `FLOOR` and drag a Dredge sweep directly over the glowing blue detritus trail left behind your swarm.
- **Desktop expansion (same save):** On phone you run a `tank` (`128×128×32`) with a 4-to-8 beacon loop. On desktop, the same deterministic rule set unlocks: (1) **Combinator / Circuit Triggers** (fire Beacon 4 only when Survey Buoy 3 counts ≥25 multi-cell bodies *and* Floor Dredge 2 holds ≥3,000 matter); (2) **Ghost-Trail & Phase Scope** (overlaying the last 16,000 steps of herd centroids, snow sink lag, and pipe pressure on one timeline); (3) **Oceanic Megabase Scale**—exporting your evolved nomadic lineages as founders into a `cube256` or `cube512` ocean to run continental multi-herd migration networks with splitting and merging rain tracks.

### 5. Away-from-phone time
When closed, the herd is paused cleanly. On reopen, the app fast-forwards **1 to 2 full circuit cycles** (e.g., 8,000–16,000 steps) and draws a **Migration Radar Map** of the overnight laps: glowing colored arcs showing where your herds actually went versus where your snow fell, highlighting the exact beacon where the herd split in two or where a dredge clogged.

### 6. Kernel cost
- **Existing levers used:** `grounds` (generalized!), `sink`, `recycle`, `steer: true`, `wearShelter`, `engulf`, `kinds`, `scent`, `reservoir`.
- **New optional kernel keys needed:**
  1. `beaconSchedule` (compact array of active surface drop emitters `(vx, vz, layer, radius, amount, startStep, period)` drawing from `reservoir` or per-beacon integer matter buffers): generalizes contract §4.9 `grounds` in `snow`.
  2. `dredgeMask` (floor tile boost map): multiplies local `recycleQ16` on dredged floor tiles and credits the recycled integer matter into the connected pipe's buffer (or global `reservoir`), preserving exact `residual == 0`.
- **CPU-first vs. GPU:** Tiny kernel footprint—only touches `snow` and `settle/recycle`, leaving mechanics, hashing, labeling, and division 100% untouched! Easy to prototype CPU-only in a day and trivial to mirror in WGSL (just 2 small passes). Pipe buffers, circuit triggers, buoy counters, and ghost trails live entirely in the game layer.

### 7. Best-case sentence
> "If this works completely, you will see a ribbon of bioluminescent multi-cell bodies streaming continuously across the water column from one falling snow plume to the next, trailing a diagonal curtain of sinking detritus straight into your floor dredges—while a rival clade splits off to ambush the figure-eight intersection."

### 8. Biggest risk & how it fails toward "pretty static"
- **Biggest risk:** **We have never measured whether Soft Roam 3D bodies actually swim visibly across long distances!** (`BRIEF.md`; `steer: true` was only checked for reduced shivering on seeds 1–2.) If bodies cannot swim fast enough to track a moving beacon, "migration" collapses into *local boom-and-bust*: life dies at Beacon 1 and dormant spores/stragglers slowly re-sprout at Beacon 2—which looks dead and dull when watched!
- **How it fails toward "pretty static":** If beacons overlap too closely, the whole tank becomes a uniform soup; if too spaced out, nothing migrates and only floor scavengers survive.

### 9. Cheapest first thing to build and watch (1–3 days)
Before building *any* pipe UI, modify `snow` in a scratch CPU run (`tank`, `steer: true`, `wearShelter: 3`, `drain: 1`, `seal: 150`) to move a **single snow column slowly around a circle of radius 30 tiles** at 3 speeds (1 tile per 200, 500, and 1,000 steps).
- **What to look for:** Record body centroid tracks and watch in `/softroam3d/`. Do individual bonded bodies *physically swim* behind the moving snow plume as a visible herd? If yes, you immediately have a killer core mechanic; if bodies just starve in place and re-seed from background specks, **kill or pivot this direction immediately** (or tune `thrustMax`/`scentGain` first).

### 10. ASCII sketches

**Phone screen (9:16 portrait — Surface/Floor Switch):**
```text
+-----------------------------------+
| DRIFT FEEDER  Lap 14   Flow: 92%  |
| Herd: 184 bodies (avg 9.2 cells)  |
+-----------------------------------+
|      .---[B1: ON]------>[B2]      |
|     /     * * *          |        |
|    |    oOo oOoO         | (pipe) |
|    ^    (swarm!)         v        |
|   [B4]<---(dry!)-------[B3]       |
|       \               /           |
|        `-[Dredge #2]-' (floor)    |
|                                   |
|  [3D translucent tank view under] |
+-----------------------------------+
| Layer: (*ROOF* | FLOOR)  Beat: 8k |
| Pipe Buffer: [#######---] 71%     |
+-----------------------------------+
| [Beacon] [Pipe] [Dredge] [Buoy]   | <- Thumb zone
+-----------------------------------+
```

**Core loop diagram:**
```text
  [Surface Beacons pulse snow along circuit]
                      |
                      v
    [Swarms chase scent plumes across 3D]
                      |
                      v
  [Waste & dead cells sink to floor wake] ---> (Lag too long? Next beacon dries!)
                      |                                       |
                      v                                       v
   [Floor Dredges pump detritus back up] <--- [Re-time beats & move dredge tracks]
```

---

## Direction 4: REAPER'S MILL (Continuous Spatial Selection Refinery)

### 1. Name and one-sentence pitch
**REAPER'S MILL** — A real-time evolutionary refinery inside one 3D tank where you build spatial hazard fields, lures, and extraction gates to continuously breed and harvest lineages that survive increasingly brutal gauntlets.

### 2. Player hand, what evolves, and what the factory produces
- **What the player builds:** Compact 3D **Field Projectors** placed directly inside one continuous tank:
  - **Nursery Feeders** (safe, low-wear food zones that supply constant genetic variation),
  - **Hazard Fields** (localized high-wear radiation spheres, turbulent shear zones, or predator pens),
  - **Lures** (artificial scent beacons pulling chasing clades *into* a gauntlet),
  - **Spec Extraction Gates** (3D rings that harvest any body passing through that meets a verifiable structural spec—e.g., `size >= 10`, `>= 4 shells`, or `age >= 400`—converting its matter back to the reservoir and banking a Specimen Credit).
- **What evolves on its own:** Trait-specialized lineages crossing your spatial gradient—thick sheltered clusters that survive high-wear fields, armoured shells that traverse predator zones, fast chasers that leap between lures, or sly generalists that cheat your gate.
- **What the factory produces (throughput to optimise):** **Qualified Specimen Throughput (Specimens/1,000 steps)** across escalating refinery Contracts, unlocking higher-tier projectors and multi-lane chambers—without collapsing your safe Nursery feedstock or letting a "cheater" lineage hijack the tank.

### 3. Core loop and bottleneck puzzle
1. **Anchor a safe Nursery** on one side of the tank so mutation supply never dies.
2. **Build a spatial Gauntlet** leading from the Nursery to an Extraction Gate (e.g., Nursery → High-Wear Tunnel → Scent Lure → Gate).
3. **Watch lineages physically attempt the crossing**—and tap any survivor to ride beside it in `inside` camera mode and inspect its body plan.
4. **Fight Goodhart's Law:** Evolution finds the cheapest cheat around your gauntlet (e.g., drifting passively around the edge of a Hazard Field, or mutating into bare specks that flood the Nursery and starve your target clade).
5. **Tighten & balance the mill**—reshape hazard overlap, add a culling sweep for specks, or split the tank into two parallel refinery lanes feeding one shared predator arena.

**The bottleneck puzzle:** *Mutation Supply vs. Selection Lethality.* Crank hazard fields too strong or close to the Nursery and you trigger extinction (the repo's measured storm-lethality failure); tune them too soft and cheap generalists clog your Extraction Gate with zero yield.

### 4. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** **Press-Drag-Lift placement** solves 3D zones with one thumb: press a Projector tool (`Hazard`, `Lure`, `Gate`), press-and-hold on the tank to drop its `(x, z)` footprint, slide your thumb straight up/down along a pop-up depth bar to set its height `y`, and release. Tap any glowing creature to **Ride-Along** (`inside` camera preset locked onto its body centroid) with a tiny badge showing `12 cells · 5 shells · age 620`.
- **Desktop expansion (same save):** Open the save on desktop to get: (1) **Plan & Gene Diff Inspector** (click any harvested specimen to see the exact `plan0..7` mutation and gene shift that cracked your gauntlet); (2) **Counterfactual Twin Runner** (fork the deterministic save at step `T`, shift a Hazard Field 10 tiles left, fast-forward both twins headless side-by-side for 5,000 steps, and keep the higher-throughput timeline!); (3) **Multi-Lane Cube Scale** (take your top evolved lineages into a `cube128` refinery running three simultaneous Contract lanes).

### 5. Away-from-phone time
Reopening triggers an **Overnight Generation Run** (5,000–10,000 steps, fast-forwarded). Because gauntlets are lethal by design, the game automatically drops a hidden checkpoint every 1,000 steps; if your Nursery crashed overnight, you wake up to **"Extinction at step 31,400 — Rewind 1,000 steps?"** plus a **Specimen Mugshot** of the weirdest qualifying body that passed your gate while you slept.

### 6. Kernel cost
- **Existing levers used:** `wear`, `wearShelter`, `kinds`, `drain`, `sight`, `engulf`, `scent`, `steer`, `reservoir`.
- **New optional kernel keys needed:**
  1. `fieldZones` (up to 16 spheres/cylinders `(x, y, z, r, type, param)`):
     - `HAZARD`: scales local `wearQ32` inside the zone in `die` (using sheltered wear math so thick/shelled bodies still hold an advantage).
     - `LURE`: adds synthetic scent source inside the zone during `fieldsStep` (no matter created!).
     - `GATE`: checks bodies overlapping the zone after `upkeep`; qualifying bodies dissolve into `reservoir` and increment per-gate harvest counters.
- **CPU-first vs. GPU:** Very compact uniform array (16 zones × 8 ints = 512 bytes!), easy to prototype CPU-only and straightforward to add to 3 existing WGSL passes (`die`, `scent`, `upkeep`/post-upkeep). Contracts, Ride-Along camera, mugshots, Plan Diff Inspector, and Counterfactual Twins are 100% game-layer work.

### 7. Best-case sentence
> "If this works completely, you will see a glowing nursery cloud spawning swarms of drifting mutants toward a red radiation barrier, where wispy bodies dissolve into sinking snow while dense, pale-armoured clusters push straight through the hazard to pop into your extraction ring—until a sly new lineage figures out how to dive under the barrier and forces you to seal the floor."

*(Honest caveat: If contracts reduce to tweaking a red sphere until a "Specimens/min" dial goes up, this slips close to optimizing a number we wrote—the magic only holds if you visibly see distinct body shapes surviving distinct gauntlets.)*

### 8. Biggest risk & how it fails toward "pretty static"
- **Biggest risk:** Soft Roam 3D's 16-mode growth plans and 4 genes (`gChase`, `gDrive`, `gTurn`, `gLift`) may not have enough morphological breadth to produce visibly different solutions to different gauntlets—making every contract look like "grow bigger and float at height `y`."
- **How it fails toward "pretty static":** Once one hardy, sheltered, high-`gLift` clade conquers your gauntlet, it dominates the tank forever and every subsequent contract either already passes or causes total extinction. **Mitigation:** Contracts must rotate conflicting pressures (e.g., *Armoured* vs. *Fast & Light* vs. *Predator-Resistant*), forcing you to re-architect the refinery rather than farm one solved species.

### 9. Cheapest first thing to build and watch (1–3 days)
CPU-only prototype on `tank` (`128×128×32`, `wearShelter: 3`, `kinds: true`): add **one static vertical `HAZARD` wall** (4× wear rate across the middle band `x ∈ [54, 74]`) separating a food-rich West half from a food-rich East half (or a `LURE` on the East side).
- **What to look for:** Over 20,000 steps, do bodies on the East side become measurably more sheltered / larger / higher-shell-fraction than the West nursery, and can you *see* bodies attempting and failing the crossing? If the West and East populations look identical (or East stays empty), spatial gauntlets don't separate traits cleanly enough.

### 10. ASCII sketches

**Phone screen (9:16 portrait — Press-Drag-Lift & Ride-Along):**
```text
+-----------------------------------+
| REAPER'S MILL   Quota: 38/50 [>>] |
| Spec: >=10 cells + >=3 shells     |
+-----------------------------------+
| +-------------------------------+ |
| | (Nursery)  :::::  [(((GATE)))]| |
| |  oOo ooo   :::::    oOoO      | |
| |   ooOo    :HAZARD:   ==>      | |
| |  oOo  --> : 4x wear:   (Lure) | |
| |   o       :::::               | |
| +-------------------------------+ |
| [Riding #4812: 11 cel | 4 shell ] |
+-----------------------------------+
| Selected: HAZARD #1  Depth: [==o] |
| Power: [====o--]  Radius: [===o-] |
+-----------------------------------+
| [Feed] [Hazard] [Lure] [Gate] [>] | <- Thumb zone
+-----------------------------------+
```

**Core loop diagram:**
```text
 [Nursery spawns diverse mutant bodies]
                   |
                   v
    [Lures pull clades into Gauntlet]
                   |
                   v
 [Hazard kills weak; survivors hit Gate] ---> (Cheater clade dodges hazard!)
                   |                                     |
                   v                                     v
   [Gate recycles matter + banks Spec] <--- [Reshape fields & tighten specs]
```

---

## Direction 5: BIO-SPAN (Living Conduits & Symbiotic Trellis)

### 1. Name and one-sentence pitch
**BIO-SPAN** — A bio-industrial puzzle builder where you place inert anchor pylons, gentle nutrient spigots, and collector taps in 3D space, and **evolved bonded bodies themselves become the living conveyor belts** that conduct matter across gaps via Soft Roam's native bond-flow rule.

### 2. Player hand, what evolves, and what the factory produces
- **What the player builds:** Passive 3D **Trellis Infrastructure** snapped to a readable 3D peg grid:
  - **Source Spigots** (slowly bleeding conserved reservoir matter into adjacent water),
  - **Sink Taps** (gently sipping store from any living cell touching the tap, banking Factory Output and returning the matter to the reservoir),
  - **Anchor Pylons** (sticky nodes that passing bodies can physically latch/brace onto so living chains don't drift away),
  - **Shelter Hoods** (protective canopies lowering local wear on tethered trunks).
- **What evolves on its own:** Bonded body plans (`line`, `bush`, `plate`, and mutants) that physically grow across the span between a Spigot and a Tap, conducting nutrient pulses cell-to-cell through Soft Roam 3D's native `flow` stage—plus swimming couriers that bridge wide untethered gaps, and roving parasites/mouths that chew through exposed living cables unless the cables evolve thick sheltered trunks or outer `shell` insulation!
- **What the factory produces (throughput to optimise):** **Conducted Bio-Flux (matter/1,000 steps delivered through living tissue from Sources to Sinks)** across expanding multi-branch 3D grids.

### 3. Core loop and bottleneck puzzle
1. **Place a Source Spigot and a Sink Tap** separated by empty water, with 1–2 Anchor Pylons in between.
2. **Wait for growing chains/bushes** to latch onto the pylons and physically bridge the gap—lighting up `render.ts`'s existing nutrient-pulse bond ribbons (`k-strand`) like a glowing biological power line.
3. **Dial up the Sink Tap's draw rate** to extract higher throughput.
4. **Hit the living-wire bottleneck:** Pull too fast and you drain the bridge cells below `minStore`, snapping your own wire! Leave the wire thin and unshielded, and wear or roving predators sever the trunk mid-span.
5. **Reinforce & scale:** Add Shelter Hoods over high-stress junctions, place parallel pylon spans for redundancy, or design wide open chasms where swimming couriers ferry bursts of matter between tethered relay islands.

**The bottleneck puzzle:** *Conductance vs. Biological Fragility.* Every cell in a living wire pays upkeep (`leakSide`, `leakCell`) and wears out (`life`). A longer bridge loses more matter in transit and breaks more often; you must optimize topology (span length, pylon spacing, draw rate, shelter placement) for an evolving medium that heals its own holes (via Soft Roam's mother-regrowth rule!) but refuses to stay fixed.

### 4. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** The tall tank shows a subtle, crisp 3D constellation of snap-points (a 4×4×6 trellis lattice) so your thumb never guesses coordinates. Slide a left/right depth-rung picker or tap any glowing node directly to attach a `Spigot`, `Pylon`, `Hood`, or `Tap`. Seeing pulsing gold strands physically connect two pylons and snap when you get greedy with the Tap slider is instant tactile feedback.
- **Desktop expansion (same save):** Open the save on desktop to expand into a **3D Bio-Grid Workbench** (`cube128`): render real-time per-bond `flow` thickness across hundreds of living bridges, wire **vertical bio-elevators** lifting matter from floor spigots to upper-water taps against gravity, and attach **Auto-Throttles** on Sink Taps that automatically back off draw when a bridge's cell store dips near `minStore`.

### 5. Away-from-phone time
When closed, your living grid pauses. On reopen, a deterministic **Growth Night** fast-forward (4,000–8,000 steps) runs and greets you with a **Grid Health Scan**: green glowing spans that thickened into armored trunks overnight, amber flickering spans that barely held, and red broken spans with a 3-second replay showing whether wear or a predator snapped the line.

### 6. Kernel cost
- **Existing levers used:** `flow` (along mother links!), `wearShelter`, `kinds` (shells as insulation, mouths as wire-chewing parasites), `heal`/regrowth (`made` mode step-back on daughter death), `reservoir`.
- **New optional kernel keys needed:**
  1. `anchors`: fixed 3D peg positions that exert a spring-like grip force on nearby cells (or allow a brace slot to bind to a static peg—note: grip was deliberately deferred from Phase A, `CONTRACT-3D.md §7`).
  2. `spigots` & `taps`: voxels/points that inject reservoir matter into water (`spigot`) and drain up to `drawRate` store from touching live cells back into `reservoir` (`tap`, crediting flux).
  3. **Physics tuning caveat (critical):** Default `flow = 1/64` (`flowQ10 = 16`, max `1/8`) is diffusive and very slow compared to `leakSide = 1/64` + `leakCell = 1/256`; conducting meaningful matter across a 10+ cell chain likely requires a new optional **higher/directed `flow` key** (e.g. `flowMax` up to `1/2` or active gradient pumping), which must respect the `matter * flowQ10 <= 2^32 - 1` bound (`CONTRACT-3D.md §1`).
- **Engine vs. game layer:** Anchor springs, spigot/tap transfers, and higher flow are real kernel work (CPU + WGSL parity). Grid telemetry, auto-throttles, and contracts are game-layer.

### 7. Best-case sentence
> "If this works completely, you will see thick, pulsing, shell-crusted living cables self-assembling between your anchor pylons, visibly pumping streams of golden nutrient pulses from spigot to tap and regenerating holes when roving red-jawed predators bite chunks out of the trunk."

### 8. Biggest risk & how it fails toward "pretty static"
- **Biggest risk (severe):** **The math of Soft Roam 3D's current `flow` and `upkeep` actively fights long living wires.** Diffusive flow at `1/64` (even at the config max `1/8`) attenuates exponentially down a chain while every cell leaks upkeep and rolls wear (`life = 2000`). Without a major physics overhaul (active transport + anchoring/grip), bridges will either starve after 4 cells or snap constantly and frustrate the player.
- **How it fails toward "pretty static":** Even if you fix the physics so anchored bridges thrive, the optimal state of BIO-SPAN is a **frozen coral pipe** that stops moving and stops evolving once it spans the gap—directly clashing with the owner's repeated verdict against static worlds.

### 9. Cheapest first thing to build and watch (1–3 days)
CPU-only physics sanity test on `packages/softroam3d-ref`: pin a 12-cell `line` and a `bush` between one high-food voxel (Spigot) and one draining voxel (Tap) at `flow = 1/8` (current max) and `wearShelter = 3`.
- **What to look for:** Measure steady-state matter arriving at the Tap per 1,000 steps and how many steps the bridge survives without snapping. If net conducted flux is near zero (eaten entirely by upkeep along the chain) or bridges snap every 500 steps before ever stabilizing, the premise is broken under current rules.

### 10. ASCII sketches

**Phone screen (9:16 portrait — Snap-Peg Trellis):**
```text
+-----------------------------------+
| BIO-SPAN   Flux: 310/k  [Play >]  |
| Spans: 2 live  1 snapped!         |
+-----------------------------------+
|   .       [SPIGOT]       .        |
|           /  ||  \                |
|   .    oOo   ||   oOo    .        |
|        ||  [PYLON]  x (snapped!)  |
|   .   [HOOD] ||     .    .        |
|         ||   ||                   |
|   .    [TAP 1]  [TAP 2: 0/k]      |
|                                   |
|  (Glowing strands pulse gold =>)  |
+-----------------------------------+
| Selected: TAP 1   Draw: [===o---] |
| Bridge health: 82%   Rung: [3/6]  |
+-----------------------------------+
| [Spigot] [Pylon] [Hood] [Tap] [X] | <- Thumb zone
+-----------------------------------+
```

**Core loop diagram:**
```text
 [Place Spigots, Pylons, Hoods & Taps]
                  |
                  v
 [Bonded bodies bridge gaps via growth]
                  |
                  v
 [Native bond `flow` conducts matter] ---> (Over-draw or predator snaps wire!)
                  |                                      |
                  v                                      v
 [Taps harvest flux -> Reservoir] <------- [Add hoods, relays & dial draw]
```

---

## Verdict: Top Two & Which One NOT to Build

### Top Pick #1: CONDUIT (Multi-Vat Living Logistics Network)
1. **Zero kernel risk on Day 1, maximum evolutionary payoff:** It runs on the exact, bit-verified Soft Roam 3D engine *as it stands today*. Better still, connecting isolated vats with contrasting physical regimes (`grounds`, `engulf`, `wearShelter`, `kinds`) structurally solves the repo's #1 failure mode (one founder family winning and freezing a run)—spatial isolation plus controlled migration is literally allopatric speciation.
2. **Best phone-first experience:** Placing pipes on a 2D schematic with one thumb is effortless, and tapping any vat zooms straight into a smooth, small 3D snowglobe (`64×64×32`, cap 2,048) that runs cleanly even on modest mobile hardware.
3. **Best same-save desktop growth:** You never have to "resize" a tank (which breaks `fieldTiles` physics). A phone save of 4–6 small vats opens verbatim on desktop and grows horizontally to 16–64 vats—including docking `tank` and `cube128` mega-vats into the same pipe graph—with multi-vat live rendering and blueprintable loops.
4. **Truest Factorio soul:** Closed-loop matter balancing, splitters, ratios, backpressure, buffer tanks, and refactoring—except every machine is an evolving 3D world.

### Top Pick #2: STRATA WORKS (Hydro-Architecture Inside One Tall Column)
1. **Unbeatable day-one watchability:** The owner judges by watching. A tall portrait water column (`64×64×128`) with curling snow plumes, current jets, translucent colonies piling onto size-sorting grates, and bodies swimming against eddies gives unmistakable 3D motion and visual drama in the first 30 seconds.
2. **Solves one-thumb 3D placement cleanly:** The right-edge **Depth-Plane Rail** turns 3D architecture into effortless 2D slicing—and even builds naturally on the renderer's existing `peel`/`slice` visualization.
3. **Pairs with CONDUIT long-term:** If both ideas prove out, STRATA WORKS is eventually what happens *inside* a single Mega-Vat of CONDUIT.

### Which One I Would NOT Build: BIO-SPAN (Living Conduits & Symbiotic Trellis)
Even though "bodies *are* the conveyor belts" sounds cleverest in a pitch deck, **I would not build it**:
1. **The kernel physics actively fight it:** Under `CONTRACT-3D.md`, bond `flow` is slow passive diffusion (`1/64`, max `1/8`), every cell leaks upkeep (`leakSide = 1/64`, `leakCell = 1/256`) and wears out (`life = 2000`), and grip/anchoring does not exist in Phase A (`CONTRACT-3D.md §7`). Making living wires conduct net matter across 10+ cells requires rewriting transport, adhesion, and wear economics—a huge speculative physics bet.
2. **Its win state is "pretty static":** The moment a tethered trunk successfully bridges a Spigot to a Tap and stops breaking, your reward is a motionless biological pipe. That runs straight against the owner's core dislike of worlds that settle down and stop changing.

*(Runner-up caution on **DRIFT FEEDER**: do the 1-day circular-snow movement check before committing, since long-range swimming of bonded bodies has never been measured here.)*

---

## Phone Feasibility

**What I checked in the repo:** Memory is *not* the blocker—`roam3dGpuNeeds` totals just **4.6 MiB** for `tank` (`128×128×32`, cap 8,192) and **18.1 MiB** for `cube128` (`CONTRACT-3D.md §11`), with max single storage bindings of 1.44 MiB and 5.75 MiB, all within WebGPU's default limits (`limits.ts`). However, the compute step issues **125 steady-state compute dispatches per step** across 81 compiled passes (`CONTRACT-3D.md §11`), the renderer runs an `rgba16float` volumetric raymarch (`ROAM3D_MAX_RAY_STEPS = 256`) plus dual-scale HDR bloom (`render.ts`), every benchmark in the repo is desktop-only (Apple M1 Max: 217 steps/s GPU, 118 steps/s in Chrome at 60 FPS, 52–69 steps/s CPU at ~3,500–3,774 cells, `NOTE-3D.md`), and **the renderer is WebGPU-only**—there is no WebGL2 fallback for `/softroam3d/` today (`apps/lab/softroam3d/index.html`, `NOTE-6.md`). **What I checked via web search (2025–2026 browser status):** WebGPU with compute shaders is now shipped in **iOS/iPadOS Safari 26** (Metal) and **Android Chrome** (Android 12+ on Adreno and Mali GPUs), leaving roughly ~10% of phones (older OSes, restricted webviews, some niche drivers like certain Xclipse setups) without WebGPU. **What is recall / unmeasured estimate:** On a modern iPhone or flagship Android, `tank` (4.6 MiB) or a portrait `64×64×128` column (cap 4,096–8,192) should plausibly run at 30–60 FPS and 15–30 sim steps/s if mobile defaults cap canvas DPR to `1.5`, cut raymarch `detail` to `0.5`, and disable HDR bloom—**but** 125 compute dispatches/step on tile-based mobile GPUs will be dispatch-latency and thermal/battery bound, likely throttling after 3–5 minutes if run uncapped (`pace = max`). For the CPU-worker fallback (`@bl/softroam3d-ref`), a `tank` at 4,000 cells will likely dip to ~10–25 steps/s on a phone JS thread, whereas small `CONDUIT` micro-vats (`32×32×32`–`64×64×32`, cap 1,024–2,048) will run smoothly on CPU *provided* we add a lightweight **WebGL2 instanced-billboard renderer** so phones without WebGPU can still play.

---

## Anything in the Brief or Summary Found to Be Wrong

1. **"move as a piece"** — Not true by default. Cells share one heading (`yaw`, `pitch`), but by default (`steer` absent/false) each cell chases its *own* local scent slope, which makes cells on opposite sides of a food patch pull a body apart so it shivers (`CONTRACT-3D.md §4.3`, `apps/lab/softroam3d/index.html`). Only optional `steer: true` averages scent chase across a body. Also, bodies are still **flat 2D sheets `(gx, gy)`** tilting in 3D space—volumetric 3D lattices are unbuilt Phase B (`CONTRACT-3D.md §7`).
2. **"The page can run either (GPU compute, or a CPU worker)"** — Critically incomplete for phones: the *simulation* can fall back to a CPU worker (for `tank` and `cube128` only; `cube256`/`cube512` set `allowCpu: false` in `presets.ts`), **but the 3D renderer itself requires WebGPU** (`apps/lab/softroam3d/index.html`, `NOTE-6.md`). A phone without WebGPU cannot run `/softroam3d/` on CPU today—it hits `#gpu-banner` and is told to visit 2D `/softroam/`.
3. **"`tank` → `cube128` → `cube256` → `cube512` looks like a natural phone-to-desktop axis"** — Two structural catches for "the same save grows onto desktop": (a) `restore()` strictly refuses snapshots with any differing geometry (`size`, `height`, `cap`, `fieldTiles`) or `paramsKey` (`CONTRACT-3D.md §2`), and scaling `fieldTiles` (`2 → 4 → 8`) changes scent reach (`13 → 26 → 52` tiles) and patch width (`10 → 20 → 40` tiles), so you cannot seamlessly scale a single running tank up the preset ladder without changing its physics; (b) `tank` (`128×128×32`) is a wide 4:1 landscape slab that wastes vertical phone screen space, whereas `roam3dDims` already supports portrait-friendly tall columns (`64×64×128`) and micro-vats (`32×32×32`, `64×64×32`).
4. **Levers & touch controls today:** `engulf` and `kinds` (shells/mouths) are mutually exclusive (`CONTRACT-3D.md §4.7`, `worker-protocol.ts`), **every lever is start-of-run only** (changing any control on `/softroam3d/` re-founds from step 0; there is no mid-run intervention system in 3D yet), and `apps/lab/src/softroam3d/page.ts` only implements single-pointer orbit drag + mouse `wheel`—there is **no pinch-to-zoom** touch gesture yet.
5. **"results are on seen seeds only"** — Slightly overstated: the Phase A off-floor gate *did* pass on 4 unseen seeds (`11, 23, 37, 58`, `NOTE-6.md`), and all three cubes completed 12,000-step GPU runs on unseen seed 11 (`CONTRACT-3D.md §10`). What is single-seed or seen-seed only is the `engulf` + `wearShelter` + `grounds` size-survival result (one seed in `cube512`), `steer: true` (seeds 1–2), and the buoyancy/thrust controls (seeds 11, 23). (Also minor doc drift: `NOTE-3D.md` still says 198 dispatches/step from Phase A, whereas post-cube `CONTRACT-3D.md §11` is 125 steady-state dispatches/step.)
