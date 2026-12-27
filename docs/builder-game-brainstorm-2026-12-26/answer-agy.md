# Council Answer, Round 2: A Builder Game on Soft Roam 3D

Everything below is grounded in the repo snapshot (`main` at `c093de25`), the round-1 brainstorm and probe results (`docs/builder-game-brainstorm-2026-12-10.md`, `docs/builder-game-plan-2026-12-10.md`), the 3D contract (`docs/softroam-2026-11-25/CONTRACT-3D.md`), the hunter panel (`docs/softroam-2026-11-25/HUNTER-PANEL.md`), and the kernel/page code. Nothing was modified or executed.

**Position on the core tension.** The round-1 probes narrowed the design space sharply: (1) populated jars reject piped arrivals, while empty jars come alive; (2) changing food rate, life, flow, or cost does not stop the `bush` monoculture — only changing the *rules of interaction* (`engulf` off, or `kinds`/hunters on) changes who wins; (3) ~99% of matter locks up inside living cells, starving any food-routing game. A builder game on Soft Roam 3D must therefore put the player's hand on **spatial rule regimes, matter turnover, physical work, empty-start co-culture, or population compartmentalization** — never on editing creatures (the Spore trap) and never on passive observation.

---

## Direction 1: LAWFIELD

### 1. Name and one-sentence pitch
**LAWFIELD** — Stamp overlapping zones of local ecological rules onto one continuous 3D tank so bodies swim across open borders, transform between niches, and keep a living multi-stage conversion chain running.

### 2. Where the hand sits
On the **local laws of survival** in regions of one continuous water column — not on pipes, food, currents, harvesting, or sockets. It is not any of the old five because there are no separate jars or pipes (Jar Works), no food routing (Snow Line), no physical walls or currents (Waterworks), no extraction currency (Tithe), and no circuits to bridge (Living Span).

### 3. What you build, what evolves, and what the factory produces
- **Player places:** **Field Beacons** snapped to a coarse 2D/3D column grid, each projecting a radius where one existing Soft Roam 3D rule-regime applies:
  - **Sanctuary Pad** (`engulf` off, `kinds` off): fast small bodies (`cross`, swimmers) multiply freely without being eaten.
  - **Engulf Pad** (`drain: 1`, `seal: 150`, `wearShelter: 3`): large branching bodies (`bush`, mats) dominate and grow big.
  - **Maw Pad** (`kinds: true`, `hunters: true`, `drain: 4`, `sight: 6`): mouths hunt grazers and shells armour up.
  - **Crucible Pad** (elevated `wearQ32` + `corpseOut: 0.75`): strips old growth and flushes dead-cell matter back to the shared reservoir so snow keeps falling.
- **Evolves on its own:** Growth plans, buoyancy (`gLift`), chase/drive, and shell/mouth ratios inside every zone and across the seams between them.
- **Factory produces (throughput to optimise):** **Sustained cross-border morphological conversion** — bodies entering a Maw or Engulf zone from an adjacent Sanctuary, surviving long enough to grow into large or armoured forms, and feeding a Crucible zone that keeps reservoir turnover high enough to supply the whole tank.

### 4. Core loop, bottleneck puzzle, and multi-week growth
1. Watch the continuous tank; spot where one form (e.g., `bush`) is locking up matter or where hunters are starving.
2. Tap to place or resize a **Field Beacon** (Sanctuary, Engulf, Maw, or Crucible) on the column.
3. Watch bodies drift and swim across the glowing zone borders and immediately face different survival rules.
4. Diagnose the bottleneck: a Sanctuary too close to a Maw gets raided empty; an Engulf zone too large locks 99% of matter in immortal mats and starves snow; a Crucible too wide crashes biomass.
5. Re-balance zone radii, depths, and adjacency to sustain a multi-stage living loop (Sanctuary → Engulf/Maw → Crucible → snow).

**Multi-week growth:** Start with 2 beacon slots in a `tank` (`128×128×32`); unlock higher-tier multi-zone contracts (e.g., sustaining simultaneous hunter, armoured-shell, and large-body guilds for a full 12,000-step year), then expand to deeper `cube128` columns where vertical stratification (`gLift`) lets you stack 3D rule-layers instead of just 2D columns.

### 5. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** The tank renders in a clean side/oblique cut with soft tinted volumes showing each active Lawfield. At step 18,400, a yellow badge pulses on the Maw zone: *"Hunters low."* With your thumb, you tap the **Sanctuary** beacon beside it, drag its radius slider one notch wider to widen the prey buffer, then drag the **Crucible** pad slightly deeper so sinking old mats get recycled faster. You watch fresh small bodies spill across the border into the Maw zone and close the app.
- **Desktop adds:** Full 3D multi-layer beacon placement (`x, y, z` spheres/slabs in `cube128`/`cube256`), a live **Border Flux Overlay** showing which families and body sizes cross each seam per 1,000 steps, and shareable layout blueprints (beacon coordinates and laws only, never genomes).

### 6. Away-from-phone time
Beacons are standing spatial laws. Solo mobile pauses on close and offers a bounded catch-up burst (e.g., 2,000 steps in a few seconds on CPU/GPU) stopping early if any guild goes extinct; a hosted island advances continuously on the deterministic action log and delivers a short "Border Report" plus a replay clip of the step a guild crashed or broke through.

### 7. How it fights "one family wins and it goes static"
Directly exploits the `winners.ts` probe finding: food rate, life, flow, and cost did not change the winner, whereas **switching `engulf` off vs. `engulf` on vs. `kinds` on** produced three genuinely different winning ecologies (`cross` tiny bodies, `bush` large mats, and mixed shell/mouth bodies). By putting those regimes *side by side* in one continuous tank with a Crucible turnover pad, no single plan is optimal everywhere: a giant bush that drifts into a Maw or Crucible zone breaks apart, and a tiny swimmer that drifts into an Engulf zone gets eaten unless it adapts or skirts the edge.

### 8. Kernel cost
- **Existing levers used:** `engulf` (`drain`, `seal`), `wearShelter`, `kinds`, `hunters`, `sight`, `corpseOut`, `grounds`, `steer`.
- **New optional rule key:** `lawZones` (a small fixed table of up to 8 axis-aligned boxes or field-voxel zone IDs `zoneMap[fieldIdx]`, supplied via a logged player-action stream; absent = untouched digests). In `touch`, `upkeep`, `die`, and `eatWater`/`sight`, each cell reads its field voxel's 2-bit regime tag (`0=sanctuary, 1=engulf, 2=maw, 3=crucible`) to pick which already-implemented rule branch applies.
- **CPU-only first?** Yes — `hunters` and `corpseOut` are currently CPU-only (`CONTRACT-3D.md` §4.10), so the first playable runs cleanly on the CPU twin; GPU port later requires porting `hunters`/`corpseOut` plus one `u32` zone-table uniform.
- **Engine vs. game layer:** ~30% engine (branching existing rules on a per-voxel zone tag + logged input actions), ~70% game layer (beacon editor, border-flux census, contracts, UI).

### 9. Best-case sentence
> "If this works completely, you will see dense branching bushes growing inside your Engulf zone, getting chewed along the glowing seam by crimson-jawed hunters spilling out of your Maw zone, while swarms of small fast bodies breed in your Sanctuary and old mats dissolve back into falling snow inside your Crucible."

Visible on the page; not a dial.

### 10. Biggest risk & cheapest first build (1–3 days)
- **Biggest risk:** Bodies ignore borders and one generalist family (e.g., a medium armoured body) quietly dominates all four zones anyway, or the `kinds`-vs-`engulf` boundary creates degenerate edge-camping.
- **First build (2 days, CPU twin):** One `tank` split into two fixed halves — left half `engulf + wearShelter`, right half `kinds + hunters` (no UI editor yet, just a 2-zone split + side view). Run 3 seeds for 12,000 steps.
- **What to look for:** Do visibly different body sizes and families persist on the two sides of the seam, and do you see active turnover along the border rather than one side swallowing the other?

### 11. ASCII sketches

```text
Phone (portrait, one thumb):
+------------------------+
| LAWFIELD  Step 18,400  |
| [Res: 0]  Snow: 14%    |
+------------------------+
| .  o  o  | @@@  |  ><  |
|  o  o .  | @@@@ | ><   |
|  SANCT   |ENGULF| MAW  |
|..........+------+......|
|  ~~~~  CRUCIBLE  ~~~~  |
|   . .  (dissolving)    |
+------------------------+
| Selected: [SANCTUARY]  |
| Width:  [====o---]     |
| Depth:  [==o-----]     |
+------------------------+
| [Add] [Move] [Flux] [>]|
+------------------------+

Loop / flow:
 [Place / Resize Law Beacons]
              |
              v
 (Bodies swim across open seams)
   Sanctuary -> Engulf -> Maw
       ^                  |
       |                  v
   [Fresh Snow] <--- [Crucible]
   (matter freed from old mats)
```

---

## Direction 2: BURNLINE

### 1. Name and one-sentence pitch
**BURNLINE** — Lay sweeping disturbance beams and floor digestors across a choked tank to break up immortal old growth, unlock trapped matter, and drive rolling waves of ecological succession.

### 2. Where the hand sits
On **mortality, disturbance, and decomposition** — the death-and-return half of the matter cycle. It is not any of the old five because nothing is harvested as currency (Tithe), you never route incoming food (Snow Line), there are no pipes or jars (Jar Works), no water currents or baffles (Waterworks), and no sockets to bridge (Living Span).

### 3. What you build, what evolves, and what the factory produces
- **Player places:**
  - **Sweep Beams** (moving vertical or horizontal curtains of accelerated `wear` + suppressed `wearShelter` that travel across the tank on a player-set speed, width, and phase — like controlled forest burns).
  - **Digestor Beds** (floor pads that boost `corpseOut` and `recycle`, turning falling dead cells back into reservoir snow fast instead of letting them sit on the floor).
  - **Refuge Anchors** (small quiet pockets where beams automatically dim, preserving seed stock).
- **Evolves on its own:** Dispersal speed (`gDrive`, `gChase`), body size/plan (fast colonizers vs. slow sheltered mats), and depth preference (`gLift`) in response to the sweep cadence.
- **Factory produces (throughput to optimise):** **Matter velocity and live succession waves** — keeping free reservoir matter high enough that snow falls continuously and every sweep leaves a visible trailing bloom of fast re-colonizers, mid-size growers, and mature bodies behind it.

### 4. Core loop, bottleneck puzzle, and multi-week growth
1. Open the tank and see old sheltered mats locking up 95–99% of matter while snow slows to a trickle.
2. Place a **Sweep Beam** across the column and set its travel speed and intensity.
3. Watch the amber beam cut a clean gap through the canopy; corpses burst into water snow, and Digestor Beds below convert them into reservoir pressure.
4. Watch fast colonizers rush into the freshly cleared wake behind the beam, followed by larger bodies as the gap matures.
5. Tune beam speed, spacing, and Digestor placement: too fast and nothing matures before the next burn (biomass crashes); too slow and sheltered mats seal shut behind it, freezing the reservoir again.

**Multi-week growth:** Start with 1 slow vertical beam and 2 Digestor pads in a `tank`; expand to counter-rotating dual beams, depth-staggered horizontal sweeps, and larger `cube128` tanks where you orchestrate intersecting waves of succession across a deep column.

### 5. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** Side view of the tank with a glowing amber **Burnline** sweeping left-to-right. A dark choked mat is building ahead of it while the reservoir bar at the top drops to 3%. You tap the beam, drag its **Speed** thumb-slider slightly faster and tap a floor tile to drop a **Digestor Bed** right beneath the thickest mat. Immediately you see dead cells flash into rising snow dots and a fresh green wake of small bodies bloom behind the line.
- **Desktop adds:** Multi-beam phase timelines (synchronizing 4–6 beams across `cube128`), a **Matter-Age Heatmap** showing which parts of the tank are stagnant vs. turning over, and side-by-side comparison of succession waves.

### 6. Away-from-phone time
Beams sweep deterministically on their phase clocks. On return, a short deterministic catch-up (or hosted island run) advances the tank and flags if a beam either **over-burned** (biomass dropped below threshold) or **stalled** (reservoir froze below 2%), opening directly on a replay of the wake.

### 7. How it fights "one family wins and it goes static"
Directly attacks Probe 3's #1 failure mode: **99% of matter locked inside long-lived sheltered cells**, which makes the tank "pretty static" because nothing dies fast enough to recycle matter. It also directly builds the unbuilt next step suggested at the bottom of `builder-game-plan-2026-12-10.md` (*"a harvest step that returns matter from cells to the reservoir, so the outlet has something to pour and the winner has something to lose"*). Because the beam strips `wearShelter` as it passes, giant sheltered `bush` mats lose their immortality advantage inside the burn zone, creating a permanent spatial gradient of freshly cleared gaps (favouring fast dispersers) and quiet zones (favouring big growers).

### 8. Kernel cost
- **Existing levers used:** `life` (`wearQ32`), `wearShelter`, `corpseOut`, `recycle`, `grounds`, `engulf`.
- **New optional rule key:** `burnBeams` (up to 4 deterministic moving slabs `{axis, width, period, wearMult, stripShelter}` evaluated in `die`, plus `digestorTiles` boosting local `corpseOut`/`recycle` in `die` and `fieldsStep`). Absent = zero change to digests.
- **CPU-only first?** Yes — `corpseOut` is already CPU-only, and modifying `die` + `fieldsStep` takes ~30 lines of integer math in `kernel.ts`. Easy to port to WGSL later because it adds no new per-cell state and no new hash channel (reuses `WEAR` and `RECYCLE` draws with higher thresholds).
- **Engine vs. game layer:** ~20% engine, ~80% game layer.

### 9. Best-case sentence
> "If this works completely, you will see a glowing amber line sweep steadily across a dense tank, leaving a bright trail of dissolving snow behind it where swarms of tiny fast bodies rush in and grow into bigger forms before the line comes back around."

Visible on the page on day one; not a dial.

### 10. Biggest risk & cheapest first build (1–3 days)
- **Biggest risk:** Instead of creating a multi-species succession wake, the burn simply thins `bush` and `bush` regrows fastest behind the beam too — turning the game into lawn-mowing one species.
- **First build (1–2 days, CPU twin):** One moving vertical wear-beam (stripping `wearShelter`, 8× wear rate, width 16 tiles, period 2,000 steps) + `corpseOut: 0.5` on `tank` (engulf + shelter + grounds), 3 seeds, 12,000 steps, with a side-view canvas.
- **What to look for:** Does free reservoir matter stay >10% (instead of ~1%), and do non-bush families visibly colonize the wake behind the beam?

### 11. ASCII sketches

```text
Phone (portrait, one thumb):
+------------------------+
| BURNLINE   Step 9,200  |
| Free Matter: [####---] |
+------------------------+
|  . o  |#|  @@@@ @@@    |
| o  o  |#| @@@@@@ @@    |
|  o .  |#|   @@@@@      |
|   .   |#|   . .        |
|=======[DIGEST]=========|
|    wake ^  ^ burnline  |
+------------------------+
| Beam 1: [Speed ===o--] |
| Power:  [====o-------] |
+------------------------+
| [Beam] [Digest] [Refug]|
+------------------------+

Loop / flow:
  [Tune Sweep Beam & Digestors]
               |
               v
 (Beam strips shelter & kills old mats)
               |
               v
 (Digestor flushes corpses -> reservoir)
               |
               v
 (Fresh snow falls -> fast colonizers bloom)
               |
               +--> mats regrow -> next sweep
```

---

## Direction 3: BIOMILL

### 1. Name and one-sentence pitch
**BIOMILL** — Build passive paddle wheels, turnstiles, and counterweight lifts inside a living tank so swimming and growing bodies physically push your machinery to power the tank's own matter pumps.

### 2. Where the hand sits
On **creature-driven mechanical powertrains** — shafts, rotors, gears, and pumps powered by physical contact with living bodies. It is not any of the old five because the causality is reversed from Waterworks (bodies push *your* moving machines rather than player currents pushing bodies), it uses macroscopic mechanical collisions rather than static mother-link electrical circuits (Living Span), and involves no pipes/jars (Jar Works), food routing (Snow Line), or harvesting currency (Tithe).

### 3. What you build, what evolves, and what the factory produces
- **Player places:**
  - **Paddle Wheels / Impellers** (rotating cross-blades pinned to a shaft; cells pushing a blade impart integer torque).
  - **Gearboxes & Shafts** (connecting rotors to **Upwelling Pumps** that recycle settled floor detritus back to the reservoir — the tank's natural `recycle` is set near zero, so **snow only falls when your mills turn**!).
  - **One-Way Turnstiles & Flywheels** (storing rotational momentum to bridge lean lulls).
- **Evolves on its own:** Thrust (`gDrive`, `gChase`), body mass/rigidity (`plan0..7`, braces), and buoyancy (`gLift`) as bodies crowd around spinning blades and upwelling plumes.
- **Factory produces (throughput to optimise):** **Mechanical shaft power (torque × RPM) converted into recycled snow**, keeping a self-sustaining thermodynamic loop alive: living motion → rotor torque → pump lift → falling snow → fed bodies → living motion.

### 4. Core loop, bottleneck puzzle, and multi-week growth
1. Place a light **Impeller** near an active swimming band and couple it to a **Floor Pump**.
2. Watch swimming bodies bump the paddles, nudge the wheel into motion, and trigger pulses of snow from the pump.
3. Hit the bottleneck: heavy slow mats **jam** a light impeller (boxed contacts cancel out), while tiny fast swimmers cannot turn a high-torque heavy wheel.
4. Re-gear: pair a fast light rotor in the upper swimmer band with a high-torque flywheel lower down, and clear jams by shifting shaft resistance.
5. Expand into a multi-shaft millhouse driving several regional pumps across the column.

**Multi-week growth:** Start with 1 wooden-feel impeller + 1 pump in a `tank`; unlock flywheels, clutches, differential gears, and multi-stage turbines in `cube128`.

### 5. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** Side view of the tank with two glowing brass-tinted rotors turning slowly amid drifting bodies. Rotor 2 flashes *"STALLED"* — a giant bush has wedged against its upper blade. You tap Rotor 2, flip its **Gear Ratio** down one notch (lower resistance) and tap **Reverse Kick** (spends stored flywheel energy to nudge it free). The blade frees, bodies spill past, the shaft spins back up, and fresh snow begins falling again.
- **Desktop adds:** Full shaft-and-gear routing overlay across 3D depths, torque/RPM vs. biomass graphs, and multi-turbine networks in `cube128`.

### 6. Away-from-phone time
Rotors and flywheels are pure integer state (`angle`, `angularVel`), stepped deterministically inside `mechanicsSubstep`. On return, a bounded catch-up runs until either the window completes or a primary pump stalls for 500 steps, reopening on the exact jam.

### 7. How it fights "one family wins and it goes static"
A static mat that stops swimming or wedges itself in place produces **zero torque**, which immediately stalls the pump, cuts off new snow, and starves the static mat until mobile swimmers or smaller bodies slip in and restart the wheel. Movement is already load-bearing in Soft Roam 3D (`NOTE-6.md`: thrust off drops population from ~4,000 to 184); BIOMILL turns that locomotion directly into the tank's power source.

### 8. Kernel cost
- **Existing levers used:** `kWall`, `thrustMax`, `vMax`, `steer`, `recycle` (set near 0), `grounds`.
- **New optional rule key:** `rotors` (up to 4 rigid 2D/3D blade-assemblies with integer `angle`, `omega`, `inertia`, `load`; in `mechanicsSubstep`, cell-blade collisions apply equal-and-opposite integer impulse to the cell and torque to the rotor; rotor work drives `recycle` transfers from `floorFood` to `reservoir`). Absent = untouched digests.
- **CPU-only first?** Strictly CPU-only first. Porting deterministic rotor-cell collisions and torque reductions to WGSL is substantial engine work.
- **Engine vs. game layer:** ~65% engine (new rigid-body collision/torque physics + determinism), ~35% game layer.

### 9. Best-case sentence
> "If this works completely, you will see a slow paddle wheel turning under the steady press of swimming bodies, lifting plumes of snow back to the top of the tank until a massive branching colony wedges a blade and you have to re-gear before the water goes dark."

Visually unforgettable if the physics cooperates.

### 10. Biggest risk & cheapest first build (1–3 days)
- **Biggest risk:** Soft Roam 3D bodies do not generate enough coherent directional push (`thrustMax = 240`, high drag `keep = 192/256`, and `boxed` zeroes thrust when normals cancel) to turn a wheel reliably — they just pile up and jam it, or the wheel jitters randomly from thermal noise.
- **First build (2–3 days, CPU twin):** One fixed-pivot 4-blade paddle wheel in a `tank` with `steer: true` and a glowing food plume just past one side of the wheel. Measure net rotational work over 5,000 steps vs. random jitter.
- **What to look for:** Sustained one-way rotation driven by bodies swimming past the blades, without jamming solid in 500 steps.

### 11. ASCII sketches

```text
Phone (portrait, one thumb):
+------------------------+
| BIOMILL   RPM: 4.2     |
| Pump Lift: 380/k  [OK] |
+------------------------+
|   ...snow from pump... |
|      o o    \  /       |
|    o o o  ---(O)---    |
|       o     /  \  @@   |
|              ||        |
|        =====[PUMP]==== |
+------------------------+
| Rotor 1: [Low|Med|Hi]  |
| Flywheel: [######---]  |
+------------------------+
| [Rotor] [Gear] [Pump]  |
+------------------------+

Loop / flow:
  [Bodies swim & push blades]
               |
               v
    (Rotor torque -> shaft)
               |
               v
   [Pump lifts floor -> snow]
               |
               v
   (Snow feeds mobile bodies) --+
               ^                |
               +--- (Static mat jams rotor -> starves!)
```

---

## Direction 4: BROTHWORKS

### 1. Name and one-sentence pitch
**BROTHWORKS** — Run a rack of empty-reset batch reactors where you bottle wild evolved lineages into Starter Vials and automate multi-strain co-inoculation chains to brew stable living consortia.

### 2. Where the hand sits
On **strain banking and empty-start co-inoculation recipes** — bottling wild survivors between batches and wiring automated batch-flush/re-seed schedules. It is not Jar Works (which runs continuous pipes between *populated* jars using depth taps, a loop Probe 2 showed fails because residents crush arrivals); here every reactor flushes to **empty**, there are no depth taps or continuous pipes, and you combine bottled Starter Vials on equal footing at step 0 of each batch. It is also not Snow Line, Waterworks, Tithe, or Living Span.

### 3. What you build, what evolves, and what the factory produces
- **Player places:**
  - **Batch Reactors** (small `64×64×32` or `tank` vats, each set to a fixed batch length like 4,000 steps and an existing regime: `kinds`, `engulf`, `hunters`, `drift`).
  - **Inoculum Feeders** (wiring 2–3 upstream **Starter Vials** or upstream reactor outputs into a downstream empty reactor's start recipe, with integer founder ratios like 60% Strain A / 40% Strain B).
  - **Starter Shelf** (limited slots holding bottled wild lineages — their unmodified `plan0..7` and genes captured from a finished batch; never hand-edited).
- **Evolves on its own:** Inside every 4,000-step batch, the co-inoculated strains grow, mutate, hunt, armour up, and compete completely unscripted.
- **Factory produces (throughput to optimise):** **Certified living consortia per batch cycle** — e.g., a finished vat at step 4,000 holding *both* active hunters and armoured prey, or *two* distinct body plans each above 25% share — which supplies fresh inoculum for higher-tier reactors before its Starter Vial loses viability (or drifts too far).

### 4. Core loop, bottleneck puzzle, and multi-week growth
1. Run an upstream **Isolation Vat** (e.g., `engulf` off, or `hunters` on) for 4,000 steps; watch who emerges.
2. Tap a surviving body at batch end to **Bottle** its wild lineage into a **Starter Vial** on your shelf.
3. Wire two Starter Vials (say, a fast `cross` grazer + a fierce `mouth` hunter) into an empty **Co-Culture Vat** and set their starting ratio (e.g., 80/20).
4. Run the batch and watch the race from step 0: too many hunters and they eat all prey by step 1,200 and starve; too few and prey armour up before hunters establish.
5. Automate the chain: Vat 1 brews Prey → Vat 2 brews Hunters → both auto-seed empty Vat 3 on synchronized 4,000-step cycles, while you swap in newly mutated Survivor Vials when a strain drifts.

**Multi-week growth:** Start with 2 small vats and 4 vial slots; expand into a multi-tier fermentation plant (6–12 vats) breeding specialized wild strains (high-lift grazers, low-leak shells, agile hunters) and trading Starter Vial codes (tiny deterministic strings!) with other players.

### 5. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** You see 3 glass beaker cards stacked vertically with batch progress rings. Beaker 3 (*Co-Culture*) just finished at step 4,000 with an amber flag: *"Hunters extinct at 2,400."* You tap Beaker 3 to scrub its 5-second timelapse, see prey out-running hunters, tap the **Inoculum Ratio** pill to shift from `85/15` to `70/30`, tap **Swap Vial** to plug in a faster hunter vial you bottled yesterday, and hit **Brew Next Batch**.
- **Desktop adds:** Full multi-tier fermentation flowsheet (up to 16 synchronized reactors), side-by-side 3D inspection of two co-culture batches from the same vials at different ratios, a **Phylogeny / Strain Shelf** comparing every bottled lineage's plan outline, and community Vial sharing.

### 6. Away-from-phone time
Batch cycles are discrete and bounded (4,000 steps each). Solo mobile runs one pending batch on reopen (~30–60s on Mac CPU, or a few seconds on GPU for a `64×64×32` vat); a hosted island runs continuous batch cycles overnight and saves only the final snapshot + 1-line outcome of each batch, pausing a line automatically if a batch fails its consortium check.

### 7. How it fights "one family wins and it goes static"
Directly exploits **Probe 4** (*empty jars come alive*) and completely bypasses **Probe 2** (*arrivals fail in populated jars*). Because every vat flushes to empty at the end of its batch, no monoculture can squat forever in a 99%-locked-matter equilibrium. Even better, `HUNTER-PANEL.md` showed hunters and grazers coexist reliably through a batch window (6/6 on fresh seeds) even when long-term repeated swings don't persist — BROTHWORKS turns that exact transient coexistence window into the game's core craft!

### 8. Kernel cost
- **Existing levers used:** `found(founders)` (already supports arbitrary founder plans/genes!), `kinds`, `hunters`, `engulf`, `wearShelter`, `grounds`, `steer`, `roam3dDims` (already supports `64×64×32` micro-vats).
- **New optional rule keys:** **ZERO.** Every reactor runs the unmodified, pinned CPU/GPU kernel!
- **CPU-only first?** Works on CPU immediately (and GPU too for all non-`hunters` regimes).
- **Engine vs. game layer:** ~5% engine (none in kernel; just a deterministic vial serializer around `found()`), ~95% game layer (batch scheduler, vial shelf, co-culture validator, timelapse viewer).

### 9. Best-case sentence
> "If this works completely, you will see an empty glass vat spring to life from two wild starter vials you bottled, race through a chaotic bloom of grazers and chasing hunters, and finish the batch with a thriving armoured-and-predator consortium that neither vial could produce alone."

Visible on day one; not a dial.

### 10. Biggest risk & cheapest first build (1–3 days)
- **Biggest risk:** Starting ratio tuning becomes repetitive spreadsheet optimization, or wild mutations during a 4,000-step batch don't produce visibly different enough Starter Vials to make bottling exciting.
- **First build (1–2 days, CPU twin):** Two `64×64×32` vats + 1 co-culture vat using existing `found()` and `/jars/`'s Canvas 2D renderer. Bottle a surviving grazer from a `nosize` vat and a hunter from a `hunt` vat; co-inoculate an empty vat at 3 ratios (`90/10`, `75/25`, `50/50`) for 4,000 steps.
- **What to look for:** Does ratio visibly decide coexistence vs. crash, and do bottled survivors from batch 1 behave noticeably differently in batch 2?

### 11. ASCII sketches

```text
Phone (portrait, one thumb):
+------------------------+
| BROTHWORKS  Cycle #14  |
+------------------------+
| [VAT 1: Prey]   4000/4k|
|  o o oo  o  [Bottle +] |
+------------------------+
| [VAT 2: Hunt]   4000/4k|
|  ><  >< o   [Bottle +] |
+------------------------+
| [VAT 3: Co-Culture]    |
|  Vial A (70%) + B (30%)|
|  o o >< oo  [Step 1800]|
+------------------------+
| Shelf: [vA][vB][vC][+] |
| [Ratio] [Brew] [Watch] |
+------------------------+

Loop / flow:
 [Bottle Wild Strains from Vats]
                |
                v
  [Set Co-Inoculation Recipe]
   (Vial A + Vial B -> Empty Vat)
                |
                v
   (4,000-step Unscripted Batch)
                |
        +-------+-------+
        v               v
   [Consortium!]    [Collapse]
   (feeds Tier 2)   (tune ratio /
                     swap vial)
```

---

## Direction 5: CHAMBERLOCK

### 1. Name and one-sentence pitch
**CHAMBERLOCK** — Partition one 3D tank with player-controlled airtight bulkheads to trap living biomass, incubate diverging populations in isolation, and open doors to trigger full-scale invasion fronts.

### 2. Where the hand sits
On **spatial compartmentalization and timed airlock cycling** — opening and closing solid partitions inside one conserved tank. It is not Jar Works (one tank; whole populations of 1,000+ cells collide face-to-face across wide open doors instead of 1-cell pipe trickles) and not Waterworks (there are no currents, water layers, sieves, or baffles shaping fluid flow; the hand is purely on isolating rooms, cycling airlocks to transport matter inside living bodies, and staging mass invasions). Not Snow Line, Tithe, or Living Span.

### 3. What you build, what evolves, and what the factory produces
- **Player places:**
  - **Bulkhead Walls** (vertical/horizontal planes aligned to coarse 2-tile bucket boundaries that block cells and snow when closed, and vanish when open).
  - **Airlock Cycles** (paired doors with an automated open/close cadence, e.g., inner door open 1,000 steps → shut → outer door open 1,000 steps).
- **Evolves on its own:** Isolated rooms diverge in body plan, buoyancy (`gLift`), and density; when a bulkhead opens, the two populations physically compete, engulf, or hunt each other across the doorway.
- **Factory produces (throughput to optimise):** **Living-carrier matter transport and active colonization fronts.** Snow falls *only* in the Core Room; outer rooms have zero snow. Because tank matter is conserved, the **only way** to move matter into outer chambers is **living bodies swimming into an airlock, shutting the inner door behind them, and opening the outer door** — turning living organisms into the literal conveyor belts of your station!

### 4. Core loop, bottleneck puzzle, and multi-week growth
1. Snow falls only in the Core Chamber. Build a **Bulkhead + Airlock** adjoining an empty outer chamber.
2. Open the inner door and wait for dense living bodies to swim into the airlock vestibule.
3. Shut the inner door (trapping that exact living matter) and open the outer door so bodies spill into the outer chamber.
4. Keep two outer wings sealed to let their trapped populations diverge under different crowding/starvation pressures (e.g., Wing A packed dense, Wing B sparse).
5. Open the connecting door between Wing A and Wing B and watch a 1,000-cell invasion front sweep across the threshold.

**Multi-week growth:** Start with 2 rooms and 1 manual door in a `tank`; expand into a 6-to-12-chamber station with automated airlock timers, pressure-balanced matter relays, and multi-floor decks in `cube128`.

### 5. Two-minute phone session & desktop expansion
- **Phone (one thumb, portrait):** Top-down or side architectural cut of a 4-room tank. The Core Room glows bright with snow; Airlock B is packed with swimming bodies (`420 cells trapped`). You tap the glowing green **Inner Door** to snap it shut, tap the **Outer Door** to slide it open, and watch the cloud of bodies surge into dark Chamber 3 like a wave. You set Airlock B to **Auto-Cycle (1,500 steps)** and pocket the phone.
- **Desktop adds:** Multi-deck 3D station layout in `cube128`, synchronized multi-door timing charts (like Factorio train schedules, but for airlock phases), and a **Chamber Matter Ledger** showing exact conserved matter trapped in each sealed room.

### 6. Away-from-phone time
Automated door schedules are pure functions of `step mod period`. Deterministic catch-up or a hosted island cycles the airlocks on schedule, pausing and flagging a replay if an outer chamber goes extinct or an airlock cycles empty three times in a row.

### 7. How it fights "one family wins and it goes static"
Directly fixes **Probe 2's arrival failure** (*single-cell pipe arrivals got crushed 0–3% by residents*). When a bulkhead opens, hundreds of full-grown, bonded bodies enter a neighbouring room at once — enough mass to establish a real spatial front. Furthermore, because outer chambers receive zero snow and depend entirely on airlock deliveries, you can create harsh lean chambers and boom-bust waves without ever letting the whole tank freeze into one uniform mat.

### 8. Kernel cost
- **Existing levers used:** `kWall` (already enforces solid boundaries at `y = 0` and `y = spanY`), `grounds` (restricted to Core Chamber), `engulf`, `wearShelter`, `kinds`, `steer`.
- **New optional rule key:** `bulkheads` (up to 8 axis-aligned planes `{axis, pos, open}` aligned to field-voxel boundaries; when closed, `mechanicsSubstep` applies `kWall` repulsion on both sides of the plane, `fieldsStep` treats it as closed for scent diffusion, and `divide` blocks spots across it). Absent = untouched digests.
- **CPU-only first?** Yes, ~40 lines in `mechanicsSubstep`, `divide`, and `scent`. Clean to port to WGSL later because the bulkhead list is a tiny uniform array (8 planes).
- **Engine vs. game layer:** ~35% engine, ~65% game layer.

### 9. Best-case sentence
> "If this works completely, you will see an airlock fill with swimming bodies, snap shut behind them, open onto a dark outer chamber, and unleash a visible wave of living organisms colonizing the new room — and later colliding head-on with a differently evolved population when you open the far bulkhead."

Visually dramatic on day one; not a dial.

### 10. Biggest risk & cheapest first build (1–3 days)
- **Biggest risk:** Without a scent gradient leading *out* of the Core Room, bodies may have no reason to swim into a dark snowless airlock, leaving airlocks mostly empty (or only catching random drift).
- **First build (2 days, CPU twin):** One vertical bulkhead splitting a `tank` in half, with `grounds` only on the left half, open for 2,000 steps and shut for 2,000 steps.
- **What to look for:** Do bodies meaningfully stream across the open door into the snowless half, and do the two halves diverge visibly when sealed?

### 11. ASCII sketches

```text
Phone (portrait, one thumb):
+------------------------+
| CHAMBERLOCK  Step 7400 |
+------------------------+
|  CORE  |LOCK|  WING 2  |
|  .oo.  | oo |          |
| .@@@@  |o o |   o  o   |
|  .oo.  |    |    oo    |
|  snow  |====| (no snow)|
|       [SHUT] [OPEN]    |
+------------------------+
| Door A: [CLOSED]  Auto |
| Door B: [OPEN  ] 1200t |
+------------------------+
| [Wall] [Cycle] [Ledger]|
+------------------------+

Loop / flow:
 [Snow in Core -> Bodies Crowd Airlock]
                  |
                  v
    [Close Inner / Open Outer Door]
                  |
                  v
 (Living bodies carry matter to Wing 2)
                  |
                  v
 [Seal to Diverge] -> [Open Far Door -> Invasion Front]
```

---

## Verdict: Top Two, and Which One NOT to Build

### Top Two
1. **LAWFIELD** — The strongest overall direction. `winners.ts` proved that changing food, life, flow, or cost does not break the `bush` monoculture — **only changing the rule regime (`engulf` vs. `no-engulf` vs. `kinds`/`hunters`) does**. LAWFIELD puts the player's hand directly on that proven lever inside one continuous 3D aquarium. Every underlying rule already exists in `kernel.ts`; you get visibly distinct ecologies colliding across open borders on day one, with a genuine spatial logistics puzzle (balancing Sanctuary, Engulf, Maw, and Crucible zones under conserved matter).
2. **BURNLINE** — The best fast-win / complementary bet. Probe 3 showed that **99% of matter locks up in cells**, which is why the world goes static. BURNLINE turns clearing old growth and accelerating matter turnover into an immediately legible, tactile one-thumb toy (dragging a glowing sweep beam and floor digestors) with minimal kernel cost (~30 lines on CPU) and zero risk of the "populated jar rejects arrivals" failure.

### Would NOT Build: BIOMILL
It is the most imaginative concept of the five, and I would not build it. First, it carries by far the highest engine cost and determinism risk (adding rigid-body rotational physics and swept collisions to an integer 4-substep particle kernel). Second, Soft Roam 3D's bodies have high drag (`keep = 192/256`) and contact-normal boxing (`unitOf` zeroes thrust when contacts cancel), so there is a strong chance unscripted bodies simply wedge against a paddle wheel and stall it rather than generating clean torque. Do not pay a heavy physics-engine tax before proving bodies can even push a light gate.

---

## Comparison Against Jar Works + Snow Line: Switch, Combine, or Stay?

**Switch the spine from Jar Works to LAWFIELD, fold in BURNLINE's Crucible/turnover mechanic, and keep Snow Line's outlet as a secondary tool inside it.**

Here is the honest comparison against the Probe 2–4 evidence:
- **Why not stay on Jar Works as the spine:** Probe 2 showed populated jars crush single-cell pipe arrivals (0–3% share), and `winners.ts` showed jars with the same rules grow the same `bush` winner. Fixing Jar Works requires (a) giving jars different rule regimes AND (b) mostly piping into empty jars — at which point you're fighting the pipe metaphor instead of using it.
- **Why LAWFIELD wins:** Putting those same contrasting rule regimes inside **one continuous tank** solves both problems at once: hundreds of full-grown bodies cross open borders instead of 1-cell straws, and a phone screen shows **one rich 3D world** instead of three cramped 2D strips.
- **Where Snow Line still fits:** Probe 3 proved the movable outlet *works* (17–33× more cells in the bottom quarter), but was starved because 99% of matter sat locked in cells. Pair LAWFIELD's **Crucible zone** (or BURNLINE's digestors) with a movable Snow Line outlet, and suddenly the outlet has real free matter to pour.
- **One condition before switching:** The owner has still not watched `/jars/` with their own eyes. Spend five minutes watching `/jars/` first; if the stacked tubes immediately spark joy, keep the multi-vat framing (perhaps pivoting it to **BROTHWORKS**'s empty-start co-culture batches). Otherwise, switch to **LAWFIELD**.

---

## Phone Feasibility (Checked vs. Recall)

**Checked in the repo:** A `tank` (`128×128×32`, cap 8,192) needs only **4.6 MiB** of compute buffers (`CONTRACT-3D.md` §11, max binding 1.44 MiB), well inside WebGPU defaults, and runs **125 steady-state compute dispatches per step** (81 compiled pipelines). On an Apple M1 Max — the *only* GPU ever tested — `tank` runs at 118 GPU steps/s / 52 CPU-worker steps/s on the page (60 FPS, ~3,500 cells; `NOTE-3D.md`), while `/jars/` (three CPU tanks + plain Canvas 2D side views) ran at ~23 steps/s headless at `390×844` on that Mac (`builder-game-plan-2026-12-10.md`). The 3D renderer on `/softroam3d/` requires WebGPU with no WebGL2 fallback, and `hunters`/`corpseOut` are currently **CPU-only** (`CONTRACT-3D.md` §4.10). **Recall (unverified here):** iOS Safari 26 and Chrome Android (121+, Android 12+ on Qualcomm/ARM) ship WebGPU, but mobile tile-based GPUs can easily become dispatch-bound at ~3,750 compute dispatches/sec (30 steps/s × 125) and thermally throttle under raymarched haze + bloom. **Design consequence:** Run Probe 0 on a real phone first; target one `tank` (or portrait `64×64×64`) capped at 15–30 steps/s with a lightweight side/oblique view (Canvas 2D fallback or stripped WebGPU without haze/bloom), pause when backgrounded, and treat away-time as hosted-island compute or a short bounded catch-up.

---

## Anything in the Brief Found to Be Wrong or Imprecise

1. **"Merged since round 1: hunters with sight on the hunt stack."** Plain `kinds` + `drain` + `sight` (`ROAM3D_HUNT_OVERRIDES`) was already on `main` in both CPU and GPU twins during round 1 (`CONTRACT-3D.md` §4.7). What merged since round 1 is the **CPU-only `hunters` stack** (`hunters: true`, `preyHi`, `hunterThrust`, `hunterLeak`, `corpseOut`, plus `drift100`), which the GPU twin currently refuses (`R3_CPU_ONLY_PARAMS`). Also, `HUNTER-PANEL.md` found 6/6 coexistence on fresh seeds but **0/6 repeated swings** on the full arm.
2. **"Move as a piece."** Only heading (`yaw`/`pitch`) and contact projection are per-body by default; scent chasing is cell-by-cell unless optional `steer: true` is enabled (`page.ts` defaults to `cell`). Growth plans are also still a **2D flat sheet** (`gx, gy`) tilting in 3D, not volumetric 3D growth (`CONTRACT-3D.md` §7).
3. **"Every page control restarts the run from step 0; there is no logged player-action path yet."** True for simulation controls on `/softroam3d/` (view controls like `look`, `peel`, `slice`, `haze`, `glow`, `skin`, `glass`, and camera presets do not restart). However, `/jars/` (`apps/lab/src/jars/page.ts`) *does* now have live mid-run controls (dragging depth bands, moving the outlet, toggling pipes without restarting), though they are not yet recorded to a deterministic replay log.
4. **"Pipes only seed empty or harsh jars."** Probe 4 tested an **empty** jar (`jar C`); a populated `lean` jar in Probe 2 still rejected arrivals (0–3%). Unpopulated/empty jars are verified; "harsh" populated jars are not.
5. **Unverified probe numbers in committed docs:** `experiments/softroam/winners.ts` exists on `main` with all the listed conditions (`nosize`, `kinds`, `flow`, `costly`, etc.), but its recorded output table ("cross ~1,500 tiny bodies", "kinds ~500 bodies of ~5") is not written into `docs/builder-game-plan-2026-12-10.md`, so those exact figures are accepted from the brief rather than independently verified in committed logs.
6. **"All integer arithmetic."** True for dynamics and determinism, with three documented exact-integer float shortcuts on the CPU (`isqrtFast`, `div12` in `CONTRACT-3D.md` §8.11, and `corpseOut`'s `< 2^48` product in §4.10).

---

**Five-line summary**
1. **LAWFIELD** — Stamp local rule-zones (Sanctuary, Engulf, Maw, Crucible) onto one continuous 3D tank.
2. **BURNLINE** — Sweep disturbance beams and floor digestors to unlock the 99% matter trapped in cells.
3. **BIOMILL** — Build passive paddle wheels and pumps physically driven by swimming 3D bodies.
4. **BROTHWORKS** — Bottle wild lineages into Starter Vials and automate empty-start batch co-cultures.
5. **CHAMBERLOCK** — Cycle airtight bulkheads to transport living matter and stage mass invasion fronts. **Top two: LAWFIELD and BURNLINE.**
