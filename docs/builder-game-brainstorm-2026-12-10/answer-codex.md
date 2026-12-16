# Five builder games for Soft Roam 3D

The player builds something the life has to work with: a supply network, a pair of sockets, a collection gate, a freight timetable, or a pump controller. Cells keep their inherited plans and genes. Birth, death, and what counts as a joined body still come from the simulation. The opening scenario in each game should start from a real, visibly active checkpoint with a problem you can spot in seconds. Label the starting conditions. A first-session result can show behavior or growth. A claim that something evolved needs evidence across descendants.

## 1. Snowworks

**Pitch.** Build a pipeline above a living water column, then keep its feeding districts supplied as drifting snow and changing populations pull demand out of balance.

**What you build and produce.** Place splitters, pipes and snow outlets at different depths. The inhabitants inherit and vary their body shapes, food chase and buoyancy. Your finished product is food actually eaten in separately supplied districts per delivery window. A routed patch that drops past the inhabitants is a delivery miss. Each district has a capped contribution to an order, so feeding the same successful patch forever leaves work unfinished.

**Loop and bottleneck**

1. Watch a snow plume fall through the slice and see which district fed.
2. Connect an empty district to the trunk and pick an outlet depth.
3. Give its branch a share of the next scheduled patch.
4. Watch for interception, floor loss and the losing branch when the trunk saturates.
5. Move an outlet, widen a branch or change who gets first pick. Serve both districts through a lean window.

The same matter comes around again, so a thriving upper outlet can starve the lower outlet or tie up matter in stores while the supply reservoir runs low.

**Two minutes.** In portrait, tap the blinking empty pipe stub, tap the lower district to snap in an outlet, then tap its branch and choose Half. Tap Lower one band with your thumb and watch snow pass into the band where the cells are feeding. The side slice is the build surface, with oblique view one tap away. Desktop adds simultaneous cuts through the same district, copyable manifolds and a cube with more districts. A cube is a new scenario, since dimensions change its physics and snapshot compatibility.

**While away.** Solo freezes at the last settled step. On return, an optional short headless delivery window runs the installed network and stops at its first failed two-district order. A hosted factory can complete those same windows while the phone is closed. Show the failed branch and replay the plume.

**Kernel and game layer.** Reuse `patchEvery`, `patchFood`, `patchRadius`, `snowFrom`, `sink`, `recycle`, `scentIters`, `scentGain` and optionally `steer`. Proposed optional `snowPorts` is a bounded port count that enables the routed branch of `snow()` / WGSL `snow`. Read a resolved integer allocation in outlet-ID order, use explicit field-voxel centres in the patch spread, debit the reservoir by the actual total, and leave undelivered units there. Keep the existing scheduled eligibility test and keep `startPatches` on its founding path. Make `snowPorts` and the `grounds`/`groundsHold` pair mutually exclusive at config validation. `fieldsStep`, `commands` and feeding keep their existing rules. Count actual district bite grants at `eatWater` / `eatFloor`; outlet allocations alone only measure the plumbing. The host validates the pipe graph, resolves integer edge budgets and priorities, and logs actions such as `SetSplit(edgeId, leftWeight, rightWeight)`. A CPU-only prototype touches one physical stage. On GPU a bounded allocation table lives on the device or uploads when edited, so ordinary snow needs no host readback.

**Best case.** If this works completely, you will see a plume split, swimmers intercept the lower branch, then a family of broad bodies establish a feeding front in a district that used to let its snow fall straight through.

**Static failure.** One branch attracts a universal grazer and the obvious winning layout becomes a permanent full-feed setting. Watch both lean and rich districts and vary what must be delivered. If those changes only relocate the same carpet, the pipe game has outgrown its ecology.

**First watch, 1–2 days.** One trunk, two scripted outlets, one tap to swap their allocation and an A/B from the same checkpoint without the swap. Look for the player spotting where food was lost and moving an outlet to change what the inhabitants actually capture. Use standard and whole-body steering in separate runs to see how much depends on net movement.

```text
+----------------------+
| Snowworks     Cut  2 |
| trunk==========+     |
|  upper   o.... |     |
|  lower     o<==+     |
| [Higher] [Lower]     |
| [Split]  [Watch]     |
+----------------------+

floor -> recycle -> reservoir -> trunk -> outlets -> snow
  ^                                                   |
  +-------------- leftover food <- feeding districts <-+
```

## 2. Living Span

**Pitch.** Put down two sockets and grow a working conduit out of whatever life manages to join across them.

**What you build and produce.** Place an inlet and a collection socket across a narrow gap. Choose the spacing and inlet rate. Bonded cells grow wherever their plans and the local conditions permit. The factory produces matter that actually travelled down a mother–daughter link from an inlet cell to an outlet cell. Tuned spans earn room to build parallel sockets. They can fail when the tissue turns, breaks or outgrows the fitting.

**Loop and bottleneck**

1. Put an inlet beside a visibly growing edge and place an outlet one cell away.
2. Open the inlet and watch which links carry store.
3. Diagnose no contact, a weak store gradient, or a working join with too little capacity.
4. Shift the outlet or back off the draw until growth can keep pace.
5. Add a socket beside a working branch and see whether its descendants can carry the second load.

The throughput limit is a living bottleneck. More suction can leave the outlet cell too poor to grow. A brace can hold the shape without helping move any food.

**Two minutes.** Tap a growth edge, tap Inlet, and tap one snap point beside it for the outlet. A dead link goes dark when one of its cells wears out. Tap Hold to pause the draw for a short interval, watch a replacement daughter grow, and reopen when the link lights. Desktop adds side-by-side source and outlet views, graph overlays of mother links, parallel spans and checkpoint comparisons.

**While away.** Run a bounded unattended order with the last socket layout. Stop the catch-up at the first prolonged break and reopen on the broken span. A hosted tank can keep going into a recovery window and retain the two clips. Every window advances the real simulation.

**Kernel and game layer.** Reuse `flow`, `birthStore`, `minStore`, `leakCell`, `leakSide`, `life`, `wearShelter` and `planMut`. Proposed optional `spanPorts` bounds the number of paired sockets and enables two stages around existing `flow`. After `upkeep` and optional `touch`, an inlet transfers a bounded amount of reservoir matter to cells inside it, capped by remaining room up to `cap4`. During `flow` / WGSL `flowMove`, record the granted integer on directed mother links whose donor and receiver are in paired sockets. After `flowApply` and before `die`, the outlet may take up to that grant from the receiver, bounded by socket capacity and store above `minStore`, and return it to the reservoir. Grant contested capacity in socket-ID and CID order from a snapshot. Start with disjoint, single-link-wide sockets. `die` and `divide` then respond naturally. No new tissue type or transport along brace links is needed. The game places sockets, sets their integer rate (`SetSocketRate`) and draws the measured flows. CPU first. GPU needs per-link grants and reductions plus matching behavior when a link or slot dies or is reused. The launch mechanic can use parallel short spans. Certifying the origin of a unit across several links would require a tracer.

**Best case.** If this works completely, you will see a growing edge find a socket, turn a single trembling bridge into two working paths, and grow one path back after it tears.

**Static failure.** One posed founder shape works and every useful fitting becomes a permanent clamp. The other failure is that the default `flow` floors small differences to zero and the join is just alive, with no useful export. An inherited preference for a working shape is a later result to measure, with the same outlet available to other founders.

**First watch, 2–3 days.** Use a disclosed planted two- or three-cell fixture with a few real neighbors, one port pair and a CPU link overlay. Let wear break the connection, then look for ordinary division restoring an export path. Run a disconnected socket control with the same food budget. Stop if export can only be made legible by forcing cells to stay attached.

```text
+----------------------+
| Living Span    Side  |
|   [in]o-o---o[out]   |
|       o       |      |
|       new bud v      |
| [Move out] [Hold]    |
+----------------------+

reservoir -> inlet cell --mother link--> outlet cell
     ^                                      |
     +-------------- collected -------------+
```

## 3. Runway Harvest

**Pitch.** Build collection gates that skim food from living couriers which find their own way up through the tank.

**What you build and produce.** Site a harvesting gate inside a vertical run, choose a bond-size filter and set a collection quota. Creatures carry their own stored food as they feed, swim and grow. The product is collected matter per window from cells that rise through the gate. Bypass lanes preserve breeders and can satisfy a second size-class order elsewhere.

**Loop and bottleneck**

1. Follow a group long enough to see where it feeds and whether it actually rises.
2. Place the gate across part of that run. Leave a gap alongside.
3. Set the screen for a minimum body size and a small bite.
4. Watch departures, full arrivals and a run going empty as brood stock thins.
5. Raise the gate for better-loaded couriers or lower the quota and move it to a channel that can replace losses.

The puzzle is replenishment. A gate that fills a short order may empty the next run. Size is one choice the player can read off a moving body, and collecting from larger bodies changes who has enough store to divide.

**Two minutes.** Follow a highlighted rising group in side view. Tap Gate, tap a point on the bright run and choose Joined. When the full cells cross, see the gate blink and watch the first arrivals continue through it. Tap Light skim if the next group arrives but stalls. Desktop adds several vertically stacked crossings, depth layers and marked trajectory histories through multiple gates.

**While away.** Contracts advance for a fixed number of windows when hosted, or run on return with headless catch-up. Pause at the first missed shipment for a solo save. The receipt opens on the last successful crossing and the waiting empty run after it.

**Kernel and game layer.** Reuse `steer`, `lift`, `liftMax`, `thrustMax`, `snowFrom`, `grounds`/`groundsHold`, `birthStore` and `minStore`. A new optional `harvestGates` bounds gate count and enables an arming check after `labelBodies`/`bodyStats` and before mechanics. Save eligibility from those body sizes. A cell must be observed in a lower band to arm, then cross the upper plane within the aperture after mechanics to qualify once per excursion. Track readiness by gate ID and cell CID, never by root slot. Add the debit after the last mechanics substep and before `eatWater`; remove no more than current store above `minStore`, summed against the remaining gate quota, and credit the reservoir. Process gates and cells in fixed ID order, reset arming on a layout change, and retire dead CIDs. Growth and mortality use the existing later stages. The game layer owns gate placement, `SetHarvestQuota`, payout and route history. CPU first. GPU will need deterministic candidate compaction and a quota allocation pass; the arming state and quota counter last across checkpoint boundaries.

**Best case.** If this works completely, you will see regular loaded bodies work a vertical route until collection thins that route, then a smaller or differently shaped cohort starts arriving up the neighboring lane.

**Static failure.** Bodies may rise very little while whole-body steering mostly makes them shake less. A gate then pays out rarely or rewards oscillation at one height. Wide bands, genuine upward displacement and counts of unique crossing CIDs catch both failures. Movement alone is still enough to test the loop. A replacement family has to demonstrate repeat crossing before we infer adaptation.

**First watch, 1–2 days.** Put a transparent gate and an afterimage on a small active checkpoint. First record arrivals without debiting, then try a fixed CPU skim. Watch the same CIDs across mechanical motion, births and slot reuse. Kill the direction if crossing lines mostly come from appearance, contact jostling or bodies wobbling in place.

```text
+----------------------+
| Runway Harvest       |
|   =====[GATE]===     |
|        oo ^  gap     |
|      ooo  ^          |
|  ....snow....        |
| [Move] [Light skim]  |
+----------------------+

snow -> grazers load -> upward crossing -> skim -> reservoir
                              |
                              +--> bypass -> growth and birth
```

## 4. Detritus Freight

**Pitch.** Link specialized tanks with scheduled freight runs, and keep a small industrial coast alive by moving settled food to the jars that need it.

**What you build and produce.** Place docks and schedule routes between independently evolving jars. A source has settled floor food. The receiving dock exchanges it for an equal amount of its own reservoir stock, allowing a timed delivery into a precise layer of the water. The product is fresh food delivered and eaten at docks on time. Each jar has its own genes, inhabitants and local matter budget. The player's factory is the timetable and route network.

**Loop and bottleneck**

1. Spot a floor-freight surplus and a downstream feeding gap.
2. Assign a one-load ferry to both docks and pick its first service slot.
3. Watch whether the detritus lasts until pickup and which inhabitants gather at the outlet.
4. Change route order or skip a service before two docks promise the same stock.
5. Add a second source so that one thin window cannot idle the receiving jar.

The puzzle is inventory at rendezvous. Each source's local grazers and recycling compete with your pickup. The receiver needs reservoir stock to make the swap. Adding vessels increases possible service, while adding a viable source changes the risk.

**Two minutes.** The portrait view shows three tank cards. Tap the amber dock, tap the hungry tank, then tap next service. Open its side slice to see the plume and a crowded approach to the dock. Tap the missed-service flag to give its next slot to a nearer source. Desktop adds a map, parallel tank views and repeating schedules across different tank depths. A late desktop jar can use a cube when the device can sustain it.

**While away.** One shared network clock advances all linked jars to the next rendezvous. Solo can freeze or batch a few service slots on return. A hosted schedule can run continuously and clip the first missed pickup in each chain. Sleeping jars sleep as a group until their next authoritative boundary.

**Kernel and game layer.** No new `Roam3dConfig` key. Reuse `floorFood`, `reservoir` and `waterFood` at settled boundaries, with `sink`, `recycle` and `patchEvery` shaping the freight competition. At a rendezvous the host, in route-ID order, resolves `q = min(bookedUnits, sourceFloor, destinationReservoir)` over a bounded set of dock bins. Atomically move `q` from source floor to destination water and `q` from destination reservoir to source reservoir. Every jar remains at its configured `matter`, with each inbound amount funded. Both edits commit in the same network checkpoint. Before arrival a service is a queued booking, and the manifest can show that it is still exposed to consumption. `fieldsStep` refreshes scent on the following step, so there is no special scent write. The CPU can edit validated snapshots between steps. For GPU, start with infrequent settled readback/validate/upload or add a bounded transfer pass after profiling. Routes, missed-trade logic and out-of-stock handling live above the kernel. Log `BookService(routeId, units, intervalTicks)` once and derive its repeated arrivals. This is scheduled food logistics among autonomous jars, with no island reseeding cycle or animal transplantation.

**Best case.** If this works completely, you will see one tank's empty dock strand a shipment, then two different feeding communities track the revised arrivals at different depths as the new schedule starts to hold.

**Static failure.** Two identical jars settle on the same grazer and the single cheapest schedule runs forever. Distinct depths and different source risks should make the choice visible. If the clip only shows food appearing after a booking, the network has become a supply spreadsheet.

**First watch, 2–3 days.** Two small CPU tanks, one fixed swap, two service periods and a side-by-side receipt at both docks. Watch a source that misses pickup because local life used its floor stock, and watch a destination visibly intercept the successful drop. No server needed for that test.

```text
+----------------------+
| Detritus Freight     |
| [Shelf]   floor full |
|       \ next slot    |
|        > [Deep]  low |
| [Lagoon]  standby    |
| [Book]  [Watch dock] |
+----------------------+

schedule -> both jars step -> rendezvous
                 ^             |   |
                 |       floor A -> water B
                 |       reserve B -> reserve A
                 +---------- next slot
```

## 5. Tide Logic

**Pitch.** Build a controller that catches falling food at one depth or lets it through to another, using the lives in the column as feedback.

**What you build and produce.** Wire an upper or floor feeding meter to a two-speed settling pump. Pumps cover a few marked columns. The player builds feedback, delay and hysteresis. The groups feeding at each depth keep evolving in the same water column. The factory provides reliable dual-depth feeding, measured as units actually eaten at both levels over rolling windows, with a physical pulse of food the player can watch travel between them.

**Loop and bottleneck**

1. Check which layer missed a feeding window.
2. Connect a feeding meter to a pump and give it a low and high threshold.
3. Run a supply pulse and see how long it takes to get past the upper grazers.
4. Widen the dead band or change the hold time when the pump flips or overfeeds one layer.
5. Stack a second controller in a different district and see whether both survive a sparse patch window.

The puzzle is lag. The pump has one control and two users. A meter signals a failure well after the supply that caused it went by, so an aggressive controller oscillates.

**Two minutes.** Tap Floor hungry on a bottom card, then tap the pump and choose Release snow. Tap the hold tile to keep that decision through the next reading. See white flecks drop from the upper band to the floor, then watch feeding pick up. Desktop adds neighboring columns, waveforms tied to replay, controller templates and side-by-side runs under the same food schedule.

**While away.** The controller reads the same signals at the same step boundaries while advancing, whether a host advances it live or solo catches up in a bounded batch. It stores the last completed sample, hold timers and pump state. Reopen on the missed or recovered interval with the visible pulse available to replay.

**Kernel and game layer.** Reuse `sink`, `recycle`, `patchEvery`, `snowFrom`, `scentIters`, and `eatWater`/`eatFloor` for measured feed. Proposed optional `sinkZones` bounds a table of disjoint pump zones. `fieldsStep` / WGSL `sinkSettle` selects that voxel's current allowed integer `sinkQ10` instead of the global rate. Preserve the existing down-transfer, settlement and hashed remainder rules. Validate the matter product against the highest permitted rate. Counters at `eatApplyW` and `eatApplyF` provide exact sampled grants. Game-layer logic samples completed integer windows, evaluates the wiring in fixed node order and latches rates for the next window. `SetPumpRule(zoneId, low, high, holdTicks)` is a player action. The resulting switches are derived events and can be displayed as receipts. CPU first. The GPU port should use reduced meter readbacks at control boundaries, rather than copying the complete water field.

**Best case.** If this works completely, you will see the upper group intercept a pulse, the controller let the next pulse through, and the returning floor grazers turn a bare strip into a distinct moving feeding front.

**Static failure.** A constant middle rate wins, or a controller keeps the same fixed population tuned forever. One scripted sequence of regime changes would hide that failure. The interesting case requires a changing local need that the player can see and diagnose.

**First watch, 1–2 days.** One CPU pump, two coarse sample bands and two fixed thresholds. Put automatic switching beside the best constant-rate arm from the same checkpoint. Look for a visibly different recovery after the same lean pulse and a discernible delay between switch and feeding.

```text
+----------------------+
| Tide Logic    Cut  1 |
| upper meter   oo    |
|    [pump]     :::   |
|               vvv   |
| floor meter   ooo   |
| [Hold] [Thresholds] |
+----------------------+

bites in last window -> meter -> latch + hold -> sink rate
          ^                                       |
          +------ next feeding <- falling snow <--+
```

## Which to build

1. **Snowworks.** A thumb can make a choice with an immediate visible result. The supply graph can already offer real bottlenecks while you learn what the life contributes. It is the shortest route to playable footage with one small physical rule.
2. **Living Span.** This is the strongest bigger bet. If bodies take shape, do measured work and regrow an interrupted connection, the evolution and the factory are in the same object. Watch the two-socket fixture before putting a campaign around it.

I would leave **Tide Logic** unbuilt as a standalone game. A fixed setting has a plausible path to winning, and the controller work can occupy the screen before the inhabitants earn their place there.

## Replay, saves and sharing

Use a game manifest that binds the rule version and enabled variant version, geometry, canonical config and params key, scenario or genesis snapshot hash, seed, and versions of game policies. An append-only record carries an absolute tick, global sequence, action kind and a canonical integer payload. For example:

```json
{"tick":"12480","seq":"91","op":"placeOutlet","args":{"id":12,"field":[19,9,4]}}
{"tick":"12480","seq":"92","op":"setSplit","args":{"edgeId":3,"weights":[2,1]}}
```

A host or local authority acknowledges each action once and assigns it to a completed boundary before that tick's `labelBodies`; tick here is the number of completed steps since founding the scenario. Use decimal strings for monotonic ticks and sequences, and pass only tick modulo 2³² to the existing kernel clock with the scenario's starting offset. Snap camera picks to integer coordinates before logging. Apply same-tick actions in sequenced order, validate bounds and target existence against that state, and persist the accepted prefix atomically with checkpoint metadata. Stop GPU batches at the next action, control or freight boundary and handle them before the next batch. Automatic yields, arrivals and controller switches derive from state using integer budgets, fixed order and completed-step readings. Browser frame timing, asynchronous readbacks and current wall time stay outside replay. Hosted clock events authorize a target boundary. Solo catch-up likewise records the target tick it advanced to.

Hash each checkpoint over a canonical encoding of the manifest identity, base state, cumulative action hash and all persistent game inputs: layout, counters, arming, timers and bookings as applicable. Commit linked jars together and use the existing `roam3dDigest` as the physics comparison inside that envelope. A pure observer clip can be rebuilt from the recorded interval. Bring up any proposed option on the CPU first. In an absent-key run, omit the extra stages and params-key entries, keep the base snapshot format and historical pins, and domain the added state under a separate game version. Before shipping a gameplay rule on GPU, compare the same action stream between twins, including a checkpoint/restart at an edit, same-tick contention, stock exhaustion, slot reuse where relevant, and u32 clock wrap. Validate zero matter residual at each transition. Test the continuous run against segmented replay and the network against reapplying an already-committed rendezvous.

## Phone feasibility

Apple documents WebGPU shipping on iOS with Safari 26, and Chrome documented its Android rollout starting at Chrome 121 on Android 12+ with Qualcomm and Arm GPUs. Compatibility remains device-dependent, so probe adapter, required limits and pipeline creation on a real phone. I checked the page, renderer startup and the repo's desktop report. On the M1 Max, the original tank page reportedly drew 60 FPS at about 3,500 live cells with 118 GPU steps/s or 52 CPU-worker steps/s. The headless numbers at 3,774 live cells were 217 and 69 steps/s. The later contract reports about 4.6 MiB of tank compute buffers before renderer targets. These are desktop results. Phone FPS, sustained step rate, throttling and battery drain are unmeasured here. I'd target a responsive portrait build slice at 30 FPS with an independently capped 15–30 steps/s, then measure touch latency, steps/s, render time and battery over a sustained session and dense plume. Strip the expensive haze and bloom from the first phone build, keep periodic readbacks small, and stop heavy work while hidden. Today's CPU worker can replace compute on the tank and cube128 while drawing through WebGPU. For a phone without a WebGPU device, a compact Canvas 2D or WebGL2 side slice driven by the CPU worker would be new work. There is no phone benchmark from recall in these claims. [Apple release notes](https://webkit.org/blog/17340/webkit-features-in-safari-26-0/#webgpu) · [Chrome Android rollout](https://developer.chrome.com/blog/new-in-webgpu-121#support-webgpu-on-android)

## Checks against the brief

- The named sizes and caps match. The tank is the measured start. Both large cubes are GPU-only in the lab UI, although the CPU reference can run them headlessly. Cube food grids use 4- or 8-tile voxels in the larger worlds, so a two-tile-port blueprint cannot be copied across them with the same physical geometry. The contract records a full GPU year for all three cubes on one unseen seed each. Cube-wide conclusions about population dynamics are still open.
- The page defaults layer engulf, shelter and feeding grounds over plain presets. Its engulf mode uses `drain: 1` and `seal: 150` with kinds off, and shelter uses `wearShelter: 3`. Switching from engulf to the page's HUNT setting enables `kinds: true`, `drain: 4`, `sight: 5` and `shellBite: 0.5`. Mouth hunting with sight is therefore already in both twins on main under the twice-size and shell restrictions. The separate CPU-only branch and its reported predator/prey swings were outside the supplied snapshot and remain unverified.
- There was an unseen-seed tank test. Four tank seeds finished a 12,000-step year with 82–85% of cells off the floor and zero residual. The one-seed buoyancy-off control finished near 70%. These results establish off-floor occupancy. Coherent long-distance movement, persistence of body size and an ongoing succession of families need their own evidence. The page's example of large bodies under the feeding-ground combination is one Cube 512 seed. Its whole-body-steering comparison was also an early seen-seed look. Source notes report different exact speck founder shares from their tuning runs, so I would use that as evidence of a strong single-cell advantage in those runs without quoting one merged estimate.
- Bodies are connected components of mother links and braces. Growth plans lay out a sheet in a moving 3D frame. `flow` uses mother links only, and current motion rules have floor/surface boundaries and horizontal wrap. Existing controls change the seed or options by re-founding, including a backend switch. They offer no live building edit or persistence contract.

Source snapshot: [contract, stages and bounds](docs/softroam-2026-11-25/CONTRACT-3D.md) · [measured off-floor result](docs/softroam-2026-11-25/NOTE-6.md) · [engineering measurements](docs/softroam-2026-11-25/NOTE-3D.md) · [CPU kernel](packages/softroam3d-ref/src/kernel.ts) · [worlds](packages/softroam3d-ref/src/presets.ts) · [growth plans](packages/softroam3d-ref/src/plans.ts) · [GPU stages](packages/softroam3d-gpu/src/gpu.ts) · [current controls](apps/lab/softroam3d/index.html) · [page startup and event handlers](apps/lab/src/softroam3d/page.ts) · [page options](apps/lab/src/softroam3d/worker-protocol.ts) · [earlier evolution brainstorm](docs/evolution-game-brainstorm-2026-10-16.md) · [earlier shared garden brainstorm](docs/shared-garden-brainstorm-2026-10-09.md)

