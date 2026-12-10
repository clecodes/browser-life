# Council answer: fable

Lens: game design and the core tension. Where the hand sits, and why each direction does not end up "pretty static".
I assume the other two members cover "place feeders and walls", so I stay away from both. Everything below is read from the snapshot; anything unverified is marked.

## 0. What the kernel gives a player (read, not recalled)

These facts decide where a hand can sit.

- **One resource, one loop.** Matter lives in four places: a reservoir, water food (snow), floor food and cell stores. `census().residual = matter - floorFood - waterFood - held - reservoir`. The loop is reservoir -> snow patch (every `patchEvery` steps) -> sinks (`sink` 1/32 a field layer a step) -> floor -> `recycle` back to the reservoir. Dead cells' stores return as snow. The only existing "where food enters" control is `grounds`/`groundsHold` (1 to 16 columns that jump).
- **There is no solid, no current and no light.** The only geometry is the torus in x and z, a floor and a lid. Walls, flows and light would each be new rules.
- **Depth is already a heritable niche.** A body's neutral height is `home = mean(lift gene + 512) * spanY >> 10`. Founder lift is drawn uniformly from -512 to 512, so founders are spread over the whole column (CONTRACT 4.3/5). Whether lineages visibly stratify in a long run is unmeasured. NOTE-6's controls only show that the off-floor share survives `--buoyancy off` (0.70 against 0.82).
- **Chase is signed.** `chase` runs from -512 to 512, so a negative-chase lineage flees the scent. That is a free sorting axis. It is not tested as a sorter.
- **Movement is load-bearing.** With thrust off, seed 11 ends the year with 184 cells instead of about 4,000 (NOTE-6). So bodies do move for a living. Whether you can see it by eye is still unmeasured, as you said.
- **Interventions do not exist in softroam3d on main.** I grepped the kernel for intervention, wound, lesion and inject and found nothing. What exists is `found(founders, slots)`, `snapshot()`, `restore()` and `census()`. A host-side edit (snapshot, change, restore) works on the CPU twin today. On the GPU it means readback and re-upload. At tank size that is cheap.
- **Speed.** Tank on an M1 Max: 217 steps/s on the GPU twin in the bench, 118 on the page. The CPU reference does 69 and the page's CPU worker 52, at about 3,500 cells (NOTE-3D). A 12,000-step "year" is therefore about 100 s on a Mac GPU. On cubes the CPU is about 0.25 s a step.

**The design consequence I care most about.** Factorio's late game is a steady state, and a steady state is exactly what the owner calls "pretty static". So the thing a player optimises here must never be the stability of the creatures. Either it is a flow that consumes change (harvest, migration), or it is a pressure the creatures keep evolving around. Each direction below says which.

**One shared engine idea, so I do not repeat it five times.** An **input log**: small, logged, between-step player writes, held as a read-only input buffer or uniform table and kept out of the snapshot. Replay is seed + config + log. With no log the code path is not taken and every digest is unchanged. That fits the brief's "optional key, digests untouched" rule better than new state arrays do. The brief's wording ("optional config key") does not quite fit things a player moves every minute. See section 3.

---

## Direction 1. STRATA

**Pitch.** A row of small jars, each holding a different habitat. You build the pipes and sieves between them, and each sieve picks lineages by where they live in the water. Life you could not breed in one jar turns up in the last.

**Where the hand sits.** On selection and migration, never on the creature. You set where a pipe's mouth sits in depth and which jar it feeds. You do not choose genes. Depth is a gene (lift), so a sieve at one height is a sieve on a heritable trait with no trait menu. Nothing is declared.

**Place / evolves / produces.**
- You place jars (each a tank-sized world with its own food setting: thin, rich, one feeding ground, many), taps (a depth band plus a footprint on a jar's wall), pipes (tap to jar, with a flow limit) and splitters (two taps at different heights, each leading somewhere else).
- Everything inside a jar evolves on its own.
- The factory makes a **stream of living propagules**. What you optimise is the delivery rate to the end jar of lineages that survive there. The end jar is deliberately hard, for example thin snow, so the output is "bodies that live where nothing you seeded could".

**Loop.**
1. Look at jar A. Find a band of depth where something new lives (the sidebar shows each depth band's census: cells, largest body, mouths and shells).
2. Place a tap on that band. It takes up to N bodies per 100 steps. Each is shipped as its root cell with its plan and genes; its matter goes through the ledger (below).
3. Route the pipe to a jar. Choose the arrival height too: inlets drop propagules at a depth, and lift pulls them to their own home.
4. Watch the new arrivals either fail, found a family, or beat the residents.
5. Move the tap, add a second source, or add a splitter. The end jar is the test.
6. Unlock bigger jars with matter you route (see Direction 3 for the currency idea, optional here).

**Puzzle.** Pipe throughput is capped, and the matter in a body has to be paid for. Taps starve the source, so over-tapping a jar kills the supplier. The network has a conserved matter budget: matter moves between jars, it is not created. The interesting problem is a topology problem: which jar feeds which, at which depth, and how much each can give before it collapses. It is a logistics puzzle, not a tuning dial.

**Phone, two minutes.**
```
+--------------------------+
| A  B  C  D     [matter]  |  jars as tall test tubes
| |  |  |  |                |  depth stretched 3x for portrait
| |~~|  |  |                |
| |  +--+  |   tap = a pin on the tube's ruler
| |~~|  |  |   drag a pin from one tube to another = pipe
| |  |  +--+                |
+--------------------------+
|  tube B  step 41,200     |
|  band 12-18: 310 cells   |
|  mouths 9  shells 0      |
| [Tap here]  [Seed again] |
+--------------------------+
```
You tap a tube, drag your thumb on its ruler to pick a band, press Tap here, then drag from the pin to another tube to lay a pipe. That is the whole two minutes. A badge on a tube says "something new arrived" when its census changes shape.

**Desktop adds.** Bigger jars (cube128), many pipes at once, a whole-network graph, copy-paste of a sub-network as a blueprint (blueprints hold topology and depths, never genomes), side-by-side camera on two jars, a family tree that crosses jars.

**Away time.** A coordinator island runs each jar at a paced rate with your pipes' log. This is server-side and not the phone: on-device catch-up runs at roughly real time and gains nothing (see phone paragraph). On return: a short dispatch. Which pipe delivered how many, which arrivals founded a family. Replay verification works because the log is part of the manifest. Only the M1 Max has ever run the GPU twin (CONTRACT 11), so cross-GPU determinism is unverified.

**Kernel cost.**
- Existing levers: `grounds`/`groundsHold`, `patchFood`/`patchEvery`, `sink`, `kinds`, `drain`, `wearShelter`, world presets, `found(founders, slots)`.
- New engine: nothing in the per-step rules. A **tap and an inlet are between-step host edits**: remove cells in a box, `found` single cells in another world. Add an **export ledger** (matter that left the jar and has not yet arrived) so `residual` stays exactly zero. CPU-only first via snapshot/restore. A GPU version is readback, edit, upload at tank size.
- Game layer: the network graph, flow limits, the jar roster, the dispatch.
- Engine versus game: about 70 percent game layer.
- Subtle part to check: a body's store can exceed a single cell's `cap4` (400), so a 12-cell body cannot ship its matter inside one cell. Ship the root plus a few cells, and let the remainder go back to the source reservoir through the ledger.

**Best-case.** "If this works completely, you will see a family of armoured, hunting bodies thriving in a thin jar that none of your three upstream jars could grow alone, with a family tree that crosses all four jars." Not a number on a dial.

**Biggest risk.** The single-winner problem moves up one level: the first jar to export dominates every downstream jar with its winner. Static failure: all four jars end holding clones of one family. Mitigation: arrival is always a trickle (a cap on propagules per 1,000 steps), and a jar with a strong resident can refuse, because migration succeeds only when the arrival fits the niche. That is also the case for the whole direction. It is the only design here that attacks the measured weakness (one founder family wins a run) with a mechanism the weakness cannot easily defeat.

**Cheapest first build (1 to 3 days).** Two tank jars on the CPU twin with different food settings, one hand-placed tap, one inlet, a ledger check. Run 6 seeds for 12,000 steps. Look for: (a) do bands at different depths differ in genes or plan (a stratification test nobody has run); (b) do arrivals ever found a family in a jar with a resident; (c) is the residual exactly 0 across 10,000 edits.

---

## Direction 2. TIDE TABLE

**Pitch.** You build time. A loop of tides decides when snow falls, and bodies end up riding it.

**Where the hand sits.** On the clock. The player authors a repeating pattern, a row of slots that are on or off, like a drum machine. The pattern says when patches may fall and at which height. Creatures are unscripted. The player never says where anything goes.

**Place / evolves / produces.** You place pulses (a slot in a loop of 8 to 16, each with an on/off and a layer band) and, later, sensors that gate a pulse. Bodies evolve their depth, chase and drive in answer. The factory produces **a rhythm of turnover**: how much matter cycles through bodies per loop. What you optimise is a ratio you can see, not a counter: how much of the fall is eaten before it reaches the floor.

**Loop.**
1. Set an 8-slot loop. Snow only falls on slots that are on.
2. Watch bodies follow the falling clouds down, then bob back up on lift.
3. Notice the dead time (food reaching the floor uneaten) and the crowding (food eaten by one family).
4. Shift or add a pulse (a second, higher one at half-phase) and see the bob frequency change.
5. Chase resonance: when the loop matches the population's natural bob period, bodies sweep up and down together.
6. Add a second layer of the loop when the first is tuned.

**Puzzle.** A timing puzzle. The sinking time in the rules is about 32 steps per field layer, so a surface-to-floor fall is about 500 steps. A loop shorter than that stacks clouds. A loop much longer starves the middle. You are tuning the period against a population that moves by its own gene. A circuit-network feel without a circuit: signal timing, phases and interference.

**Phone, two minutes.**
```
+--------------------------+
|   .  o o   .             |  jar, side view
|  o o   o  o .            |  falling snow shown as dots
|    o  o o   .           |
|~~~~~~~~~~~~~~~~~~~~~~~~~~|
| loop: [#][ ][#][ ][ ][#][ ][ ]|  tap slots
|        ^ playhead        |
| [layer: upper|mid]  x1 x2|
+--------------------------+
```
You tap slots in the row to toggle them, and a fat-thumb dial sets which height band each pulse uses. The playhead runs along the row. You watch the cloud ride.

**Desktop adds.** Several loops of different lengths layered (polyrhythm), a long timeline, a spectrum view of how bodies' mean height varies against your loop, a larger jar so the clouds do not wrap.

**Away time.** The loop keeps running on the island, so the pattern is the standing order. This is the best away-time story of the five: a loop is honest and cheap to describe. On return: a "what changed" tile (mean height swing, which family now sits in which phase).

**Kernel cost.**
- Existing levers: `patchEvery`, `patchFood`, `snowFrom`, `grounds`, lift and chase genes.
- New engine: one optional input in the snow stage: a pulse mask, `mask[(t / slotLen) mod N]` gating a patch and picking its layer band, from the input log. Absent means no change. Both twins; this is a few lines in `snow` (kernel.ts 2581) and its WGSL pass. It is the cheapest engine change in this document. CPU-only first is easy.
- Game layer: the loop editor, the playhead, the resonance readout.

**Best-case.** "If this works completely, you will see the whole population breathe up and down in time with your pattern, and re-time itself over a few hundred steps when you change it, with no rule asking it to." This is a hypothesis, and I did not verify that lift pulls bodies back fast enough to bob. It is the first thing to test.

**Biggest risk.** A strictly periodic forcing gives a periodic steady state. After the transient the picture repeats, which is the owner's verdict in another form. Only the player's edits add variety, so the player is doing the work, not the world. Mitigation: pulses fall at hashed places (so clouds differ each loop), and the puzzle adds a fixed matter allowance per loop that you must split between pulses. Honest reading: this fails static unless the creatures' adaptation takes many loops, and I do not know that it does.

**Cheapest first build.** The mask on the CPU twin, one tank, seeds 11, 23, 37, 58 (the NOTE-6 gate seeds are already "seen" after looking; use new ones), loop lengths of 250, 500 and 1,000 steps. Look for: a measured sinusoid in mean body height at the loop frequency, and whether its amplitude grows across 20 loops.

---

## Direction 3. TITHE

**Pitch.** A jar is a garden you take a share of. The matter you take buys bigger jars. The jar keeps changing because the net you cast is a pressure it evolves around.

**Where the hand sits.** On extraction and the ledger. Matter is the currency, and in this kernel it is exactly conserved, so there is no inflation to design. Taking matter out of a jar is the only way to found a bigger one.

**Place / evolves / produces.**
- You place nets (a footprint and a depth band, a catch limit per 100 steps), a press (turns netted bodies into ingots at a rate) and a silo (holds ingots, a cap), plus refeeds (your choice to put matter back in, through `grounds`).
- Bodies evolve by themselves in answer to where and what you net.
- The factory produces **ingots of matter**, which you spend on (a) refeeding a starved jar, (b) founding a new, bigger jar (tank matter is 600,000; cube128 needs 2,400,000; cube256 9,600,000).

**Loop.**
1. Cast a net on a band. Catch fills the press.
2. The press makes ingots at a fixed rate. The press is the bottleneck, so a big catch queues.
3. Check the jar's residual and population. Over-take and it collapses.
4. Refeed or rest the net so the jar recovers. Maximum sustainable yield is the puzzle.
5. Notice the catch thin in your band. Something has moved deeper or learned to stay out of reach.
6. Move the net, add a second, or spend ingots on a bigger jar.

**Puzzle.** Real logistics: nets, press rate, silo cap and refeed share one matter budget, and the jar is a stock you can draw down. The pressure is a real selective force, and what is selected depends on your net rule: a depth band selects on lift, a "big bodies only" net selects on size. A net that takes only large bodies pushes the world to single cells, which is the known failure (bodies shrink where size does not pay). That is the design's sharpest hazard, so the net rules the game offers must stay indifferent to size, such as depth and footprint only.

**Phone, two minutes.**
```
+--------------------------+
|  jar (side)   ~~~ net 12-18   |
|  silo [#####   ] 41%     |
|  press >>>>>>  x2        |
+--------------------------+
|  catch this loop: 310    |
|  jar health: green       |
| [Cast net] [Rest] [Refeed]|
+--------------------------+
```
You drag a band up or down on the ruler, tap Cast, and later tap Refeed when the health light turns amber.

**Desktop adds.** Many nets, a press line with an upgrade chain, several jars with a shared silo, a ledger table, a catch-by-lineage view.

**Away time.** The nets run on the island under a standing order (band, limit, a minimum health below which the net rests). On return you get a ledger: ingots made, what the jar looks like against when you left.

**Kernel cost.**
- Existing levers: `grounds`, the food parameters, world presets, `census`.
- New engine: a **harvest edit** (remove cells in a box, their matter to an export ledger) and a **refeed** (move matter from the ledger into the reservoir). Host-side on the CPU twin first with snapshot/restore. No per-step rule change at all. This is the cheapest "real" game of the five.
- Game layer: nets, press, silo, unlocks.

**Best-case.** "If this works completely, you will see, after many hauls, a jar whose bodies hug the floor in a layer your net never reaches, where armoured bodies are now common, and you will have to move the net." That is a form that evolved because of what you did.

**Biggest risk.** It makes life a resource. For an owner who "likes watching life grow" a game of netting bodies may feel cold. And it fails static in one way: the jar converges to a population sitting just outside the net, the net comes up empty, and the loop is "move net, wait, repeat". That is a Red Queen only if the creatures keep finding new refuges; otherwise it is a treadmill. Also the matter budget makes the early game a grind: 600,000 to 2,400,000 is a four-fold need. To keep it from being a grind, make the first jar-founding cheap.

**Cheapest first build.** The harvest edit and a depth-band net on one tank on the CPU twin, with and without nets, 6 seeds, 12,000 steps. Look for: whether the lift gene's distribution shifts away from the net's band (the one measurable prediction), and whether bodies shrink to singles under net pressure.

---

## Direction 4. DROVERS

**Pitch.** You do not feed or fence. You lay roads of smell, and herds of bodies follow them. You are moving living things across the water.

**Where the hand sits.** On attention. Bodies already climb the scent slope as one piece (`steer: true`), and scent is the one signal the kernel has. You paint scent that is not food. You add no matter and declare no creature.

**Place / evolves / produces.** You place lures (a point with a strength, joined into a road by a few nodes), and a few "stations" (feeding grounds that you decide to keep or move). Bodies are unscripted. The factory produces **herd traffic**: bodies delivered along a road to a place. What you optimise is how many bodies of a stream reach a station before they starve.

**The sorting effect, which I think is the real find.** Chase is a signed gene. The same lure pulls positive-chase lineages and pushes negative-chase lineages away. So a road is also a **sieve by an inherited trait**, with no trait menu and no declared filter. Put a road between two jars (Direction 1 with a lure instead of a tap) and only chasers cross.

**Loop.**
1. See a herd you want somewhere else (the dense cloud under a feeding ground).
2. Lay a road from it: tap points on the jar; each adds a lure.
3. The herd streams along. Bodies that chase move; bodies that do not stay.
4. A lure that leads to no food costs the herd energy (movement is paid, `moveCost`). Put real food at the end of the road, or the herd starves in transit.
5. Re-lay as the herd's chase gene drifts (they evolve to ignore false roads).
6. Split a herd: two roads from one feeding ground, one for chasers and one for the rest.

**Puzzle.** Road length against the herd's fuel. A road is a loan: it costs the herd energy now and repays only if there is food at the end. Roads can cross, merge or split, and the problem is a flow network with an energy toll.

**Phone, two minutes.**
```
+--------------------------+
|   o o                    |  jar from above (square)
|  o o o  . . . .          |
|   o o         . .  [food]|  dots = the road
|                     \    |
|                      \__ |
+--------------------------+
| [Draw road]  [Erase]     |
| strength [---|--]  herd 412 |
+--------------------------+
```
You press Draw road and drag a finger. The road snaps to field voxels. The strength slider sets how loud the smell is.

**Desktop adds.** Roads in 3D (up and down), splitting and merging junctions, a road library, many herds, a herd tracker that shows a stream's thickness along each road.

**Away time.** Roads are standing. The island runs the herd; you return to see who arrived and who did not.

**Kernel cost.**
- Existing levers: `steer: true`, chase and lift genes, `scentGain`, `scentIters`, feeding grounds.
- New engine: one optional **lure table** (at most K voxels with a strength) added into the scent source: `src[v] = min(water + floor + lure, 1023) * 4` (CONTRACT 4.6 scent). The table comes from the input log, not state. The CPU twin first, then the WGSL scent pass (the fused `scentPass2` computes sources on the fly, so a table read is a modest edit).
- Game layer: the road editor, the herd tracker.

**Best-case.** "If this works completely, you will see thousands of bodies stream as pieces along a road you drew, the non-chasers staying behind, and after a season two populations that no longer mix." The herd is visible.

**Biggest risk.** Evolution disarms it. Scent from a lure and from food is the same signal, so the cheapest escape is to evolve a lower chase gene. After many generations the roads stop working and the herd is a bunch of non-movers. That is "pretty static" in its purest form. Also: the default is each cell chasing its own slope, which pulls a body apart on two sides of a patch (the page says so). `steer: true` is not on by default and its effects are not measured.

**Cheapest first build.** A one-lure CPU experiment: a lure placed 30 tiles from a feeding ground, `steer: true`, 12,000 steps, 6 seeds. Look for: do bodies visibly move (the open question), by how much, and does mean chase gene fall over time. This is useful even if the game is never built, because it measures the single thing the brief says was never measured.

---

## Direction 5. GOVERNOR

**Pitch.** Sensors and actuators wired into a circuit that holds a jar in a state you want. Pure automation, like a circuit network.

**Where the hand sits.** On control logic. You place sensors that read the jar (cells in a box, mouths versus shells, mean height, floor food) and wire them to actuators (open or close a feeding ground, a tap, a pulse). The circuit is yours. The creatures are not.

**Place / evolves / produces.** You place sensors, comparators, and actuators from the other directions. Bodies evolve. The factory produces **a controlled flow**, for example "mouths per 1,000 steps held between two bounds".

**Loop.**
1. See a boom and bust.
2. Place a sensor on the predators' census.
3. Wire it to an actuator that shuts a feeding ground when predators exceed a bound.
4. Watch the oscillation damp.
5. Find the next failure (a second cycle hidden in the first).
6. Add a second circuit.

**Puzzle.** Real control: delay, gain, hysteresis, limit cycles. Sinking time is about 500 steps, so a controller that reads now and acts now is out of phase.

**Phone, two minutes.** A node graph is thumb-hostile. A phone gets a template list ("hold mouths under N") with one slider each.
```
+--------------------------+
| jar            [mouths 41] |
+--------------------------+
| IF mouths > [ 60 ]       |
| THEN ground 3  [ off ]   |
| ELSE            [ on  ]  |
| [+ rule]                 |
+--------------------------+
```

**Desktop adds.** The full wire graph, combinators, a scope that shows signals over time, blueprints.

**Away time.** Controllers keep running (they are deterministic functions of the census at a fixed cadence), so this is the best away story after Tide Table. That is also its trap: if it works, the jar sits at your setpoint.

**Kernel cost.** No per-step change. Sensors are censuses (the kernel already has `census`), read back every N steps, actuators are inputs from Directions 1 to 4. Mostly game layer. Sensor readback on the GPU costs a readback each N steps.

**Best-case.** "If this works completely, you will see a jar that boom-busts on its own held in a steady oscillation by your circuit, and later see the circuit overshoot because the population's genes drifted." The second half is a hypothesis and the first half is exactly the stability the owner dislikes.

**Biggest risk.** It rewards stability. The better the player, the more static the jar. Goodhart evolution (creatures adapting around the controller) would rescue it, but it needs many generations, and one tank year is about 12,000 steps. I have no evidence that selection acts that fast on a plan or a gene here.

**Cheapest first build.** A rule on the CPU twin that closes one feeding ground when mouth count is high. Look for: damping of a swing. It would only prove control works.

---

## Top two, and the one I would not build

**Build first: STRATA, then DROVERS as its measuring stick.**

- **Strata** is the only direction that answers the measured weakness (one family wins a run) with a mechanism: migration between habitats breaks a monoculture, and island biogeography is the oldest way to keep an ecology producing new things. The hand is on selection and routing, the creatures stay unscripted, and the jars are tank-sized so they run on a phone. It is the one that connects to "shared, long-running worlds" (a pipe could end in someone else's jar later) without promising that now. The puzzle is a real logistics network with a conserved matter ledger.
- **Drovers** is a better first experiment than a first game. Its cheapest build measures the one thing never measured (do bodies visibly move toward a signal as one piece), and it supplies a second sorter for Strata (the sign of chase). If bodies do not visibly move, I would want to know that before building anything that depends on it, including Strata's sieves.

**Do NOT build: GOVERNOR.** It is the most Factorio-like and therefore the most tempting, and it is the one whose success condition is the owner's verdict. A player who gets good at it makes the jar steadier. It also gives no day-one watch, since the first minutes are node wiring. Its useful parts (sensors) can be borrowed later by Strata's sieves.

Second-tier: Tithe is the cheapest honest game (no per-step rule changes) and its matter-as-currency ladder is the cleanest phone-to-desktop story. I rank it third because of the cold-resource risk and the size-selection hazard. Tide Table is the cheapest engine change and worth one experiment, but I expect it to settle into a loop.

**Composition.** Strata plus Drovers plus Tithe's ledger is one game: jars, roads and pipes, and a matter ledger that pays for bigger jars. I would not ship all of them at once.

---

## Phone feasibility (what I checked and what is recall)

**Checked in the repo.** The tank's GPU buffers total 4.6 MiB (CONTRACT 11). The page ran at 118 steps/s on the GPU and 52 on the CPU worker with about 3,500 cells, 60 fps, on an M1 Max (NOTE-3D). The twin takes 125 steady-state dispatches a step (CONTRACT 11), so about 7,500 dispatches a second at 60 steps/s. The default tank levels off at 3,500 to 4,300 cells of a cap of 8,192. Only the M1 Max has ever run the twin.

**Checked on the web.** Safari on iOS 26 and Chrome for Android (from 121, Android 12 and up, Qualcomm or ARM GPUs) support WebGPU. Firefox for Android does not yet. Sources: [web.dev](https://web.dev/blog/webgpu-supported-major-browsers), [caniuse](https://caniuse.com/webgpu), [gpuweb implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status).

**Recall, unverified.** Mobile steps/s: I would expect tens, not hundreds, with thermal throttling in minutes. A phone CPU worker perhaps 10 to 25 steps/s (a guess scaled from 52). WebGPU compute with 125 dispatches a step may be dispatch-bound on mobile drivers. Battery will be the real limit. Design consequences I would act on: cap the foreground pace, pause when hidden, and treat the phone as an **orders-and-viewing surface** while a server island does the bulk. On-device catch-up is real-time (a night at 60 steps/s is a night of compute), so "while away" must be server time, not phone replay.

## Things in the brief or summary that look wrong

1. **"Off main, CPU only: hunters with sight."** The snapshot's CONTRACT 4.7 has `sight` on main with a WGSL twin (the `sight` pass is in `passes.ts`), and the page offers "Kinds of cell" with mouths that steer by sight. What is off main is super3d's different rules (steer and drift variants, corpseOut), not sight itself.
2. **"The ladder is a natural phone-to-desktop axis."** The cap does not climb at the top: cube256 and cube512 both have cap 131,072; cube512 is the same cells spread over eight times the water. Both "need the GPU", and the cubes have only one unseen-seed GPU year (seed 11) and no gate study (CONTRACT 11). The honest phone rung is the tank; cube128 (cap 32,768) is a desktop or high-end rung until measured.
3. **"Any new rule must be an optional config key."** True for rules. Player-moved things (lures, pulse masks, taps) are not config; they are inputs, and they need a logged-input path that is not in the snapshot. That is a small design decision to make once, up front.
4. **No intervention API exists in softroam3d on main.** The brief reads as if Wound, Feed and Drain were available. They exist for older worlds, not here. Every player action in these directions is new work (host-side first).
5. **Away time.** "A deterministic sim that can be replayed or fast-forwarded" is true but fast-forward is only as fast as the stepping (about 100 s a year on an M1 Max GPU), so it does not make a night pass in a second. The only practical away time is a paced server island.
6. **Cross-device determinism.** "Bit for bit" is pinned between the CPU reference and the twin on one GPU. Verification across phone GPUs is untested.

Direction names: Strata, Tide Table, Tithe, Drovers, Governor. Top two: Strata, Drovers. Would not build: Governor.
