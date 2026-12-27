# Five new builder games for Soft Roam 3D

**My pick is Refuge Yard.** Give the player a way to protect part of one living tank and keep the rest exposed to competition. The first question is whether two visibly different populations can persist side by side. Round one showed why that is worth trying before laying more pipes. Of 202 successful introductions into each of two populated receivers, arrival descendants ended at 28 of 3,759 and 109 of 3,698 cells. The empty receiver filled, mostly from one hop. Lowering the outlet eventually shifted where cells lived, but roughly 99% of the matter was held in cells. [Round-one results](/Users/nicholas/develop/browser-life-builder2/docs/builder-game-plan-2026-12-10.md:109)

I checked the sources and recorded results at `c093de25`. I found the later winner-probe script and verified its comparisons. I could not independently verify its reported outputs for cross, kinds, or the tuning changes, so I use those as leads. The five first watches below are proposals. I ran and watched none of them. [Winner-probe script](/Users/nicholas/develop/browser-life-builder2/experiments/softroam/winners.ts:30)

## 1. Refuge Yard

**Pitch.** Build a chain of safe nursery patches inside one crowded tank, then keep young swimmers alive as they venture into open water.

**Where the hand sits.** On where organisms can take matter from one another by touch. The buildable footprint changes which encounters are dangerous. The production loop is raising local cohorts through exposure.

**Build and output.** Snap down protection tiles with a limited total coverage budget. Bodies cross the boundaries freely. Growth, release, and mutation follow their inherited plans. The yard produces **established broods**. A released daughter that starts in cover counts once if it leaves and survives a fixed window in open water.

1. Follow a young swimmer until you see where it was attacked.
2. Place a tile over the approach to that spot.
3. Watch the next brood leave cover.
4. Move one tile from a quiet nursery to the exposed stretch that loses the most young.
5. Expand into another depth band and share the coverage budget across both nurseries.

A broad refuge keeps juveniles safe, but the same budget might carry more of them through the exposed stretch if split into stepping stones. Over weeks, grow a yard with several nurseries and different routes out of cover.

**Two minutes on a phone.** In a fixed portrait side cut, tap **Replay loss**, then tap the next empty slot beside the nursery. Tap **Place** and watch the next encounter at the tile edge. Desktop opens simultaneous cuts through the same yard and lets you compare two layouts from one checkpoint.

**Away.** Pause on close. On return, offer one bounded brood window and replay the first successful exit or loss.

**Against stasis.** The reported engulf-off change is the strongest lead on what broke bush dominance. Give small bodies some of that protection inside the same world while exposed bodies still face the original contact rule. Start before the first sweep, because the populated receivers showed how poorly late arrivals compete. Free movement could still let bush take both regions. The comparison to watch is sustained local recovery and different shapes or motion on either side of the boundary.

**Kernel cost.** Reuse `drain` and `seal` with kinds off for the first watch. Add optional `refugeTouch`, CPU-first, enabling a bounded field-voxel mask that suppresses a drain pair if either endpoint is in cover. Apply it consistently when selecting and granting contacts. The engine owns that rule and emits release events. The game owns the mask layout, budget, and survival observer. Feeding and motion follow the existing rules. [Contact rule](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/CONTRACT-3D.md:382)

**Best case.** If this works completely, you will see a stream of small swimmers leave a nursery in bursts, duck through successive patches of cover, and establish a second nursery beside a stand of branching bodies.

**Biggest risk and first watch.** Relative safety may produce a crowd of identical dots. Spend one day on a CPU lab view with one fixed tile, a matched uncovered run, and actual contact drains drawn as flashes. Look for young bodies getting through the same stretch where they previously disappeared.

```text
+--------------------+
| Nursery   Open     |
| [ooo]   o-->   YYY |
| [###]    .     YYY |
|        [ + ]       |
| [Replay] [Place]   |
+--------------------+
Tile -> safer contact -> brood exits -> see losses -> move tile
```

## 2. Sounding Line

**Pitch.** Build an underwater freight service whose shuttles yield to living traffic, then find routes that keep deliveries moving as the tank changes.

**Where the hand sits.** On the timetable and capacity of machine freight. The player ships sealed instrument cases between docks and builds around where life actually moves.

**Build and output.** Place docks, lane segments, and passing bays. Shuttles carry an inventory of game-layer cargo. A shuttle waits if live cells occupy its next clearance box. The creatures continue to grow and move under the tank rules. The factory produces **cases delivered to their destination per shift**.

1. Connect a loading dock to a service berth.
2. Dispatch two shuttles and see where the queue forms.
3. Replay the first obstruction to see whether it was a passing crowd or a persistent colony.
4. Add a passing bay or route loaded shuttles through a second depth.
5. Give a new berth a delivery window without blocking the existing service.

Short lanes save travel time. A longer lane with a passing bay absorbs interruptions, but extra vehicles can fill the bay and jam both directions. Over weeks, add interchange docks and overlapping deliveries that share the same ramps.

**Two minutes on a phone.** Tap the stalled lead shuttle, then **Show blockage**. The camera marks the actual cells in its path. Tap **Bypass**, tap the upper snap point, and watch one shuttle get through while the old lane is still waiting. Desktop adds a dispatch timetable, linked side and top views, and queue inspection across the same network.

**Away.** Run a finite dispatch batch on return. Stop at the first missed delivery window or at the end of the batch, with the obstructing frame available to replay.

**Against stasis.** Round one measured very different vertical occupancy after the outlet moved, even though depth mostly failed to sort form or family. This game uses occupancy itself. A single clade can still create traffic worth routing around if it moves or grows across lanes. Try the existing drifting grounds and measure actual blockages. A fixed carpet with one permanently clear bypass solves the map. The freight loop can survive a single winner, but it gives the ecosystem no new reason to diversify. [Outlet and depth results](/Users/nicholas/develop/browser-life-builder2/docs/builder-game-plan-2026-12-10.md:136)

**Kernel cost.** No new keys. Reuse cell positions, buoyancy, and optionally `groundsDrift` with `steer`. CPU-first for cheap access to positions. The game owns integer clearance checks at fixed sim steps, dispatch, and cargo. A later GPU path can report small occupancy summaries.

**Best case.** If this works completely, you will see a moving shoal halt a loaded convoy, an empty shuttle pull into a bay, and three waiting deliveries fan out through the new route.

**Biggest risk and first watch.** Creatures could feel like animated traffic lights. Spend one day on two shuttles, two routes, and a single live obstruction. Watch whether a player can point to the biological cause of a delay and predict which detour will help.

```text
+--------------------+
| Dock A ----< B     |
|   \---[Bay]---/    |
|      ooooo         |
| Shuttle waiting    |
| [Replay] [Bypass]  |
+--------------------+
Load -> dispatch -> clearance check -> wait or pass -> unload
```

## 3. Field Station

**Pitch.** Build an automated observation station that turns fleeting births, hunts, and inherited changes into replay exhibits other players can inspect.

**Where the hand sits.** On instruments and the recording line. The player builds coverage, allocates capture slots, and assembles evidence from events the tank generates.

**Build and output.** Place fixed cameras, short rolling buffers, and a recorder with limited concurrent jobs. The tank evolves independently. The station produces **complete replay exhibits per recording window**. A brood exhibit includes the actual release and a later sighting of the same daughter. A heredity exhibit needs linked descendants and visible repeat behavior or form.

1. Pick an exhibit request and place a camera where its opening event might happen.
2. Arm a second view for the follow-up sighting.
3. Watch candidate clips queue while unfinished clips occupy recorder capacity.
4. Replay a rejected clip and move the camera that lost the subject.
5. Publish a complete sequence to the station’s exhibit wall.

A wide camera sees more candidates, while a close cut makes an event readable. Holding every lead fills the buffers. Over weeks, add specialist stations and share exhibit links with collaborators who can replay the same evidence from another angle.

**Two minutes on a phone.** Tap **Lost daughter** on an incomplete clip, tap the neighboring depth slot, and assign the spare camera. Watch it pick up a later brood. Desktop adds synchronized views, an event timeline, and side-by-side playback of matched runs from the same save.

**Away.** Arm a recording window before closing. On return, advance that bounded window and show the first complete exhibit or the first recording gap.

**Against stasis.** A hundred sightings of the same bush posture fill one exhibit slot. Compare fixed recipes that already suggest distinct behavior, and give the player something to investigate when apparent action turns out to be a look-alike. The hunter panel reported hunter and grazer coexistence on all six full-stack seeds and repeated swings on zero. A recorded pursuit that ends in an actual transfer is a better exhibit than a pair of population peaks. This direction makes stasis visible and gives the player places to look. The station itself exerts zero selection. [Hunter panel](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/HUNTER-PANEL.md:18)

**Kernel cost.** No new rule keys. Use a CPU observer for birth events with parent and daughter serials, and actual touch grants for hunt exhibits. Keep tracking state and clips in the game save. Start with release exhibits on the ordinary config. The existing `hunters` stack is CPU-only if used later. [Birth implementation](/Users/nicholas/develop/browser-life-builder2/packages/softroam3d-ref/src/kernel.ts:2459) · [Hunter rules](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/CONTRACT-3D.md:433)

**Best case.** If this works completely, you will see one camera catch a daughter peeling away and another catch her descendants repeating a shape their ancestors never grew.

**Biggest risk and first watch.** Camera placement can become a one-time setup followed by passive viewing. Spend one day on two cameras sharing one buffer and one release-and-resighting job. Look for a missed shot that makes the player immediately want to reposition a camera.

```text
+--------------------+
| Cam A  oOo -> o    |
|                ?   |
| Cam B  [move here] |
| Clip: release seen |
| [Move] [Replay]    |
+--------------------+
Capture -> buffer -> match events -> exhibit -> fill coverage gap
```

## 4. Treadle Mill

**Pitch.** Put machinery in the path of swimming bodies and turn their pushes into a factory that stalls when you ask too much of it.

**Where the hand sits.** On the placement, orientation, and load of mechanical equipment. The player converts motion into discrete machine strokes from single-sided contacts.

**Build and output.** Snap down a yielding paddle and connect it to an exposed ratchet and press. A paddle resists motion along one axis and yields under sufficient pressure. Bodies feed, move, and reproduce under load. The press produces **finished parts from completed strokes** in the game economy.

1. Place a light paddle where swimmers already pass.
2. Watch a body push it and see the ratchet take a step.
3. Connect a press and see whether its load stalls the paddle.
4. Change its angle or combine several light paddles on the same ratchet.
5. Add a second press and decide which contacts to reserve for heavier jobs.

Small swimmers may provide many weak pushes. A large colony may give one strong stroke and then sit against the paddle. Over weeks, add parallel rows, visible stroke queues, and jobs that reward different load profiles.

**Two minutes on a phone.** Tap a stalled paddle, tap **Light**, and watch the ratchet take its first step. Tap the open slot beside it to add a second paddle. Desktop shows the full drive layout and overlays the contact pulses from different depths.

**Away.** Advance one bounded work order. Return to a short replay of the first stall or the push that finished the batch.

**Against stasis.** The reported bush-to-cross switch suggests a real contrast to test: sparse strong contacts versus frequent weak contacts. A bush that dominates by cell count still has to move the paddle. The unverified ecological bet is that localized mechanical load favors different heritable motion or form from adjacent open water. If all the output comes from a single body leaning on a pad, the design fails its watch.

**Kernel cost.** Reuse thrust, `steer`, and the CPU mechanics stage. Add optional `treadleLoad`, CPU-first, enabling a bounded, axis-aligned pad overlay. Apply a capped integer resistance to the contacting cell’s motion and report actual pad displacement. Settle pads and contacts in a fixed order. The game owns the ratchet, press, and parts ledger. A held paddle earns zero strokes. [Mechanics contract](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/CONTRACT-3D.md:253)

**Best case.** If this works completely, you will see little swimmers turn a row of light paddles in quick succession while a broad body pushes a heavier press through one slow stroke.

**Biggest risk and first watch.** Useful contacts may be too rare, or the pad may pin bodies. Spend one day on one yielding pad with two loads and an exposed ratchet. Watch whether the light setting completes recurring strokes from bodies that then swim away.

```text
+--------------------+
|   oo -> / Paddle  |
|          |         |
|       ratchet >    |
|         [Press]    |
| [Rotate] [Light]   |
+--------------------+
Swimmer pushes -> pad moves -> ratchet indexes -> press cycles
```

## 5. Return Works

**Pitch.** Build a recycling plant around natural die-off and keep the tank’s ordinary snow supply running through lean stretches.

**Where the hand sits.** At decomposition. The player decides which local death releases get processed before they mix into the water. The tank distributes new snow under its existing recipe.

**Build and output.** Place fixed recycler heads over small catchments. Each head can return a limited amount of newly dead cell store directly to the common reservoir per interval. Excess follows the usual local-water path. The plant produces **usable reservoir returns across successive feeding windows**, with a premium for keeping those windows supplied during a lean stretch.

1. Watch a natural die-off and see where the released matter goes.
2. Place a recycler head where successive releases overlap.
3. Watch a large event overwhelm it and the next quiet window leave it idle.
4. Move one head to cover a different source of turnover, or raise the first head’s capacity.
5. Extend coverage across depth bands so steady returns can carry the plant between rare large events.

The tradeoff is reliable supply versus burst capacity. Over weeks, expand a plant with several catchments that experience turnover at different times, all serving the same reservoir.

**Two minutes on a phone.** Tap **Last die-off**, tap the bottom catchment marker, then tap **Install**. The next natural releases draw their actual path to the reservoir or the water. Desktop shows synchronized depth cuts and lets the player compare return reliability across the same installed plant.

**Away.** Advance one finite recycling interval on return. Replay the biggest overflow or the first missed feeding window.

**Against stasis.** The reported 99% held in cells makes this a bet on turnover, not a source of extra stock. Sending some death returns through the normal snow cycle can weaken the immediate benefit a dominant patch gets from its own local dead. The existing half-to-reservoir hunter arm recorded repeated swings on one of six seeds. Whether recycling preserves distinct families or speeds the next sweep is open. [Matter bottleneck](/Users/nicholas/develop/browser-life-builder2/docs/builder-game-plan-2026-12-10.md:167) · [Hunter controls](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/HUNTER-PANEL.md:18)

**Kernel cost.** Reuse `corpseOut` for a global comparison. Add optional `localCorpseReturn`, CPU-first, enabling a bounded coverage table and capacity budgets at `die()`. Debit each dead cell’s store once and pay the reservoir plus local water exactly as the existing death split does. The game owns placement, capacity, and turnover replays. [Death stage](/Users/nicholas/develop/browser-life-builder2/packages/softroam3d-ref/src/kernel.ts:2255)

**Best case.** If this works completely, you will see a dying patch give way to scattered new feeding and growth around the tank as its matter returns through the ordinary snow.

**Biggest risk and first watch.** The player may see only a better reservoir graph. Spend one day on a marked recycler over a naturally thinning patch and a matched copy without it. Look for a visible difference in where the next growth happens. This is the weakest best-case sentence of the five because several steps stand between the placement and what the viewer sees.

```text
+--------------------+
|    . . snow .      |
|  oo        YYY     |
|       * debris     |
|      [Recycler]   |
| [Replay] [Move]    |
+--------------------+
Natural death -> head or bypass -> reservoir or water -> growth
```

## What I’d build

1. **Refuge Yard first.** It takes the most promising reported winner change and turns it into one thumb-sized decision with a visible consequence. I’d start with a tile placed before dominance and watch whether its edge separates two ways of living. If the only visible result is a higher survival count, it has missed the point.
2. **Field Station second.** It gives the owner a way to find, keep, and share something that really happened. The phone puzzle is small enough to test without new physics. Its weakness is that the world must already produce enough distinct events worth automating.

I would leave **Return Works** unbuilt. Natural death sets the maximum feed to the plant. The existing `corpseOut` control can establish whether there is a visible recycling effect before a game takes on that bottleneck.

**Switch the next prototype from Jar Works + Snow Line to Refuge Yard.** Have the owner watch the existing `/jars/` page alongside that decision. Jar Works still has the stronger literal production network, and an empty receiver coming alive is a good payoff. Its repeatable job on present evidence is commissioning empty space, while resident populations resist incoming lineages and outlet changes work slowly. Refuge Yard makes the winner itself part of what the player can affect. I’d keep the first comparison to one tank and one tile so the owner has a clean read on what the new interaction buys. [Jar probes](/Users/nicholas/develop/browser-life-builder2/docs/builder-game-plan-2026-12-10.md:122)

## Phone feasibility

I checked two real rendering paths in source. `/softroam3d/` needs WebGPU to draw even when a CPU worker steps the world. `/jars/` draws the 3D simulation as a plain Canvas 2D projection. Its report of roughly 23 steps/s for three jars came from desktop Chromium at a 390 × 844 viewport. The worker’s displayed rate times stepping and edits, outside frame packing and drawing. I’d start the phone product with one focused tank, a fixed cut, and large snap targets. Keep the same geometry and save on desktop, with more views, denser tools, and parallel comparisons. Save the config, checkpoint, ordered actions at settled steps, and pending jobs for exact replay. Pause when closed and offer bounded catch-up on return. Phone speed, battery, thermals, readability, and current browser coverage are unverified. [3D page](/Users/nicholas/develop/browser-life-builder2/apps/lab/src/softroam3d/page.ts:564) · [Jar renderer](/Users/nicholas/develop/browser-life-builder2/apps/lab/src/jars/page.ts:124) · [Jar worker timing](/Users/nicholas/develop/browser-life-builder2/apps/lab/src/jars/jars.worker.ts:150)

## Corrections to the brief

- The world is 3D, with horizontal wrap and a bounded vertical axis. Growth plans use a **two-dimensional lattice that tilts in 3D**. Bonds couple motion and bodies share a heading. Cell-by-cell scent chase is the default. `steer` averages scent thrust when the body lacks an aim. [Geometry and motion](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/CONTRACT-3D.md:53) · [Growth lattice](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/CONTRACT-3D.md:475)
- **Engulf is a recipe** using `drain` without `kinds`. The probe’s `kinds` arm also enables mouth feeding and sight, so its reported result belongs to that recipe. The dedicated `hunters` rule further changes diet and the eligible prey sizes. `hunters` and `corpseOut` are CPU-only. The pinned CPU/GPU comparisons cover supported configurations, with device results documented on the M1 Max. The stated tank and cube caps are correct. [Page recipes](/Users/nicholas/develop/browser-life-builder2/apps/lab/src/softroam3d/worker-protocol.ts:26) · [GPU guard](/Users/nicholas/develop/browser-life-builder2/packages/softroam3d-gpu/src/wgsl.ts:34) · [Verification](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/CONTRACT-3D.md:538)
- The matched outlet script measures **cell occupancy by height**. Depth-band reporting in the pipe probe describes existing lift differences by height, and the later winner script prints mean lift for its outlet conditions. A causal outlet-depth effect on inherited lift remains unverified here. [Outlet script](/Users/nicholas/develop/browser-life-builder2/experiments/softroam/outlet.ts:21) · [Winner-probe readout](/Users/nicholas/develop/browser-life-builder2/experiments/softroam/winners.ts:83)
- Conservation fixes each jar’s total under its config. An equal, bounded exchange can preserve both totals. The implemented pipe dissolves the source body locally and pays for the new founder from the destination’s reservoir. The proposed live-cell harvest-to-feed mechanic is still a proposal. Existing `corpseOut` already returns a share from **cells that die naturally**. [Restore validation](/Users/nicholas/develop/browser-life-builder2/packages/softroam3d-ref/src/kernel.ts:3069) · [Pipe implementation](/Users/nicholas/develop/browser-life-builder2/apps/lab/src/jars/pipe.ts:99) · [Natural death return](/Users/nicholas/develop/browser-life-builder2/docs/softroam-2026-11-25/CONTRACT-3D.md:444)
- On `/softroam3d/`, rule and seed changes refound the run. Pace, playback, and view controls operate on the current run. `/jars/` already accepts live outlet, band, and pipe changes in its worker, with no saved action log. The plan records `/jars/` as unwatched on December 10. I found no later record of the owner watching it. [3D controls](/Users/nicholas/develop/browser-life-builder2/apps/lab/src/softroam3d/page.ts:681) · [Jar controls](/Users/nicholas/develop/browser-life-builder2/apps/lab/src/jars/jars.worker.ts:161) · [Watch status](/Users/nicholas/develop/browser-life-builder2/docs/builder-game-plan-2026-12-10.md:109)

Refuge Yard — **Top pick**  
Sounding Line  
Field Station — **Second pick**  
Treadle Mill  
Return Works