# Council answer, round 2: fable

Read-only pass over main at c093de25. Nothing was run. Where a number comes from session memory and not from a file in this snapshot, it says so.

## 0. Position, and the facts that decide it

**Where the hand sits.** The hand never writes a gene and never declares a creature. In Starter and Forking Paths it chooses who founds, which is a breeder's selection. In the other three it does not choose among lineages at all. My five are five distances from the creature, each a place round 1 did not use:

| # | Direction | The hand sits on | Rests on this finding |
|---|---|---|---|
| 1 | **Starter** | the moment a jar ends: which few bodies found the next, empty jar | empty jars come alive (probe 4); pipes into living jars fail (probe 2) |
| 2 | **Fallow** | empty space: where and when a living jar is cleared | 99% of matter locked in cells (probe 3) |
| 3 | **Preserve** | the law, by place: where one body may take from another | hunters and grazers coexist on 6 of 6 seeds but their swings do not repeat (HUNTER-PANEL) |
| 4 | **Cuttings** | the bonds inside a body: where bodies break | one body of 1,795 cells (probe 2); the bush plan never lets a daughter go |
| 5 | **Forking Paths** | history: which of several futures of a jar continues | determinism (snapshot, restore, replay) |

I stopped short of a sixth place, the genes themselves (crossing two cultures' growth plans). That is the Spore side of the line.

**Facts read in the code that every direction below uses.**

- **Three kinds of player action, by cost.**
  1. A *state edit between steps* on the CPU twin. Works today: `tapBodies`, `inlet` and `pourOutlet` in `apps/lab/src/jars/pipe.ts` do it, and the kernel's check (`checkRoam3dState`) accepts the result.
  2. A *recipe at founding*: any mix of rule keys per jar. Works today (`jarConfig`, `roam3dPageConfig`).
  3. A *rule changed mid-run* or a *new input table*. Does not work today: `restore()` refuses a snapshot made under another params key.
- **The phone view exists without WebGPU.** `/jars/` draws side views on plain 2D canvases from a CPU worker (`apps/lab/src/jars/page.ts`, header comment). Every direction below is specified for that first. The WebGPU 3D view is the desktop gain.
- **Speed.** Three tanks ran at about 23 steps a second in headless Chromium at 390 x 844 on a Mac (plan doc). The CPU reference alone does 69 steps a second at 3,774 cells on an M1 Max (NOTE-3D). So a phone gets one tank live, or a few smaller jars. The tests run a 32 x 32 x 16 world with 1,024 slots and 40,000 matter, so smaller jars are legal; whether a quarter tank (64 x 64 x 32, 2,048 slots) holds a lasting ecology is unmeasured.
- **The bush plan never releases a daughter** (`plans.ts`: three keep acts, then rest). The other four planted plans each have one release act. A bush colony spreads only when deaths split it or a copy error adds a release.
- **`die()` already repairs a broken body**: a cell that becomes a root restarts its plan at mode 0, and a mother who lost a daughter steps back to regrow her (`kernel.ts`, `die`).
- **No action log exists.** The `/jars/` worker takes live actions (band, outlet, pipe, rate) but saves and logs nothing. All five need the same small thing: seed, recipe and an ordered list of (step, action). I do not repeat this under each.

**Away time, said once.** A phone browser does not compute while closed (recall, not checked). "Deterministic" means a missed stretch can be computed later, at stepping speed: a 12,000-step tank year is about three minutes of CPU on an M1 Max (69 steps a second). So each direction offers the same three honest options: a bounded catch-up when the app opens, shown as a time-lapse; a desktop tab that runs the queue (the desktop is the power plant); or a hosted island, which costs money and needs the owner's yes.

---

## 1. STARTER

1. **Pitch.** Life runs in batches: pour a pinch of an old jar into a fresh empty one, again and again, and build the line of jars that turns a wild culture into one that blooms where the founders could not.

2. **Hand.** At the bottleneck between batches: when a jar ends and which few bodies found the next. **Not Jar Works:** Jar Works is a standing network that moves lineages between living jars, and probe 2 found arrivals end as 0 to 109 cells of about 3,700. Here every transfer goes into an empty jar, the old jar is retired, and the loop runs along time. It reuses the pipe code; it does not reuse the loop.
   **This is the borderline one of my five, and the reader should judge it.** The test I hold it to: there is no standing network, no jar is kept, nothing flows between two living jars, and the hand is on when a pinch is drawn and which bodies are in it, not on where a pipe runs. The plan doc's fallback ("pipes are for empty or harsh jars") points the same way; Starter takes that fallback and makes it the whole game.
   **Its other relative is Pond keeper**, the breeder game of the October brainstorm (section 5.1) on the older pond world. That is a grid of like ponds where the best-scoring ponds reseed the rest and the player picks the score. Starter differs in three ways: no score is chosen from a menu (the jar's recipe does the selecting, and the draw is by depth, size and time); the unit drawn is a few bodies from inside one jar, not a whole pond; and the jars in a line differ from each other. The desktop plate is the nearest thing to Pond keeper's grid.

3. **Places, evolves, produces.**
   - You place: jar slots, each with a recipe fixed at founding (size rules, food layout, lean or rich); a draw rule per jar (when it fires, which depth band, which body sizes, how many bodies); the order of jars in a line; a shelf of banked cultures.
   - Evolves alone: everything inside a jar, and so what a culture becomes over thirty batches.
   - The factory makes **cultures**. A culture is a handful of propagules (four genes and a 16-entry plan each), a few hundred bytes. You optimise batches per hour, and the thing a batch is judged by: how fast the culture fills a fresh jar, and whether it fills a jar the founders cannot.

4. **Loop.**
   1. Pour a culture from the shelf into an empty jar.
   2. Watch it bloom.
   3. When the bloom slows, drag the band and draw a pinch. The pinch founds the next jar. The old jar is retired; its matter never leaves it.
   4. Compare this bloom with the last five on the strip.
   5. Change one thing in the line: a recipe, the draw time, the band.
   6. Bank the culture, or send it to someone.

   **The puzzle.** Steps per second are the power supply, shared by every running jar: a longer line makes each jar slower. Draw too early and you breed fast single cells (the one-cell plan took 76 to 93% of a jar when it was among the founders, NOTE-3D and `plans.ts`). Draw too late and you spend power on a jar that has stopped changing. A smaller pinch selects harder and fails more often. And the order of recipes matters: a culture reaches a harsh jar only through jars that are a little less harsh.

   **Over weeks.** More slots, longer lines, a shelf of named cultures each with a passport (the recipes it passed through and the digest of each batch), cultures arriving from friends.

5. **Two minutes on the phone.** Open. Batch 14 in jar B has bloomed. Thumb drags the draw band to the top third; tap Draw. Eight dots fly to jar C, which starts to fill. Watch for a minute at double speed. Tap Bank and name it. Close.
   **Desktop adds:** a plate of 16 to 64 small jars running the same culture side by side (pick the wells to carry on), the WebGPU 3D view of any jar, tank and cube128 as large vats, a line editor, a pedigree across batches, and it runs the phone's queue.

6. **Away.** A batch is a fixed number of steps, so its cost is known before it starts. Queued batches compute on open or on the desktop. Because a batch is seed, recipe and the pinch, a batch computed anywhere can be checked by its digest. The CPU reference is integer-only, so I expect the same digest on any device; the GPU twin has only ever run on one GPU (CONTRACT 11).

7. **Against static.** By construction no jar is kept past its bloom. A jar going still is the cue to draw, never the end state. This rests on recorded results, not on the engulf probe:
   - Probe 4: the empty jar held 2,315 cells by step 2,738.
   - NOTE-3D: the share of cells in bodies of 3 or more is about 0.78 at step 2,000 and 0.50 to 0.57 by step 12,000. The early jar is the richer one.
   - Probe 2: depth sorts the lift gene, about -300 at the floor to +400 at the top. So a draw band is a sieve on a heritable trait, with no trait menu.
   - Outside this world: a cycle of bottleneck and selection is recorded as "the only visible, fast evolution in the project" (one trait moved about a hundredfold in 60 cycles, one seed, in the older pond world; `docs/evolution-game-brainstorm-2026-10-16.md`).
   - Against it: the same note records a later shell test on fresh seeds that gave "no evolutionary claim", and memory records "novelty picking bred nothing" (the second not checked in files).

8. **Kernel cost.** None for the first version.
   - Existing: `foundRoam3d(cfg, { founders: 0 })`, `found()`, `tapBodies`, `inlet`, every rule key as a per-jar recipe.
   - Path: state edits and founding only.
   - New keys: none.
   - Game layer: the batch runner, draw rules, shelf, passports. 100% game layer.
   - Live on a phone: one watched jar and one or two more, at quarter-tank size.

9. **Best case.** "If this works completely, you will see batch 40 fill a lean jar in a third of the time batch 1 took, with bodies of a shape batch 1 never had, and a friend's phone blooming the same culture from a link." Bloom time is measured, not set, and the shape is seen.

10. **Biggest risk.** Every batch blooms the same winner, so batch 30 looks like batch 1; or early draws grind the culture down to single cells. Also untested: a jar founded from a pinch of eight evolved bodies. Every tank starts as an empty jar seeded once, but with 160 cells of the planted plans; probe 4's jar was fed up to two arrivals every 100 steps. A pinch of eight may simply fail.
    **Cheapest first build (one to two days).** A headless script and a `/jars/` layout: 20 batches of 3,000 steps, a pinch of 8 bodies, three lines (drawn from the top band, the bottom band, at random), on two recipes. Look for: the bloom time falling across batches; the mean lift of the top-drawn and bottom-drawn lines moving apart; whether family or commonest plan differs between lines by batch 20; how often a pinch fails. Then watch batch 1 and batch 20 side by side.

11. **Sketches.**

```
+--------------------------------+
| STARTER        38 steps/s  [||]|
| line: [A rich]>[B lean]>[C  ]  |
+--------------------------------+
| jar B   batch 14   step 1,820  |
| 32|  .    o        .           |
|   | o8o     .  o               |
| 16|======= draw band =======   |  <- thumb drags the band
|   |   o   oo8o    .  o         |
|  0|__________________________  |
| bloom  b14 .:|#   b13 .:|      |
+--------------------------------+
| [ Draw 8 ]   [ Pour ]   [Bank] |
| shelf: Tall-3  Floor-9   +     |
+--------------------------------+
```

```
 shelf --pour--> [empty jar, recipe 1] --bloom--> draw rule (when, band, size, how many)
   ^                                                   |
   |                                     pinch: 8 bodies become 8 founder cells
   |                                                   v
   +--bank-- [jar, recipe 3] <--pinch-- [empty jar, recipe 2]
                 old jars are retired; no matter crosses
   steps per second = the power, shared by every running jar
```

---

## 2. FALLOW

1. **Pitch.** Keep one jar young: you decide where and when it is cleared, and the product is what grows back.

2. **Hand.** On empty space. **Not Tithe:** nothing is taken out or sold; cleared bodies fall as snow where they were. **Not Snow Line:** you place gaps, not food. Its nearest old relative is the hazard field in Reaper's Mill (filed under Tithe), which graded what survived a gauntlet. Here the clearing is total and what counts is the regrowth.

3. **Places, evolves, produces.**
   - You place: plots (boxes on the side view, cleared in rotation), a plough (a slab that sweeps across the jar at a set speed and depth band), hedges (bands never cleared, the seed stock).
   - Evolves alone: who reaches open water first, who holds old water, what a plot looks like at each age.
   - The factory makes **fresh growth**: births per 1,000 steps (the census already counts divisions and deaths), held up without the population falling through a floor. What you see is the spread of ages across the jar.

4. **Loop.**
   1. Watch the jar thicken and births fall.
   2. Drag across a plot and clear it. The matter becomes snow in place, exactly.
   3. Watch the gap fill.
   4. Read the age strip: steps since each plot was cleared and who holds it.
   5. Set a rotation and leave hedges.
   6. Life answers (bodies that sit where the plough does not reach, or that arrive first). Move the plough.

   **The puzzle.** Rotation length against regrowth time, and plot size against how far settlers travel. A hedge is a supply depot: a plot far from any hedge fills slowly, which gives first settlers longer before the old families arrive. Clear too often and the jar collapses; too seldom and it crusts over.

   **Over weeks.** More plots, a second plough, depth-specific ploughs, a choice of where cleared matter goes (stays, or back to the reservoir to fall on the feeding grounds), a bigger jar on desktop.

5. **Two minutes on the phone.** Open the side view. The age strip shows plot 3 is old and births are low. Drag across plot 3, tap Clear: a burst of snow. A minute later the first settlers show at its edges. Set "rotate every 2,000". Close.
   **Desktop adds:** the 3D view, many plots on a timeline, births and families by plot age, cube128.

6. **Away.** A rotation is a pure function of the step, so it replays exactly. On return: a time-lapse of the age strip.

7. **Against static.** The jar is never allowed to finish. Probe 3 found the jar "short of free matter, not of routing", with change at the pace cells die; here the player sets where that pace is fast. Probe 4 shows empty water is taken up. From another world in this repo: wounds raised births 2.1 to 7.3 times and changed the winning founder in 4 of 5 seeds; "it kept change" (`docs/evolution-game-brainstorm-2026-10-16.md`, citing `docs/sandbox-cells.md` screens 7 and 8). On one family winning, Fallow makes no promise. The hypothesis is that plans which release daughters reach new water before bush, which cannot release. Nobody has measured it.

8. **Kernel cost.** None for the first version.
   - Path: a state edit between steps, like `tapBodies`, with each store going into the water voxel under the cell, as `die` does.
   - Later, for the GPU twin, one optional key `clearings`: a short table of boxes with a period and phase, read in `die`; a cell inside an active box dies that step. Both twins; CPU first.
   - `corpseOut` (already a reference-only key) is the lever for sending freed matter to the reservoir.
   - Game layer: plots, rotation, age strip. About 90% game layer.
   - Live on a phone: one tank, or one quarter tank.

9. **Best case.** "If this works completely, you will see a jar that is a patchwork: bare water, a plot of darting single cells, a plot of small crosses, an old plot of branching colonies, each moving on a stage as the plough comes round, and the first settlers of a gap are never the family that holds the old water."

10. **Biggest risk.** The same winner at every age: bush pieces drift in and fill the gap, and the player is mowing a lawn. Turnover without a new picture.
    **Cheapest first build (one day).** One jar and an untouched copy. At step 6,000 clear half of it (x under 64 tiles, all depths). Print rows every 500 steps for 3,000 steps: family shares and mean body size in each half, births, time to refill. Go if, on 2 of 3 seeds, the cleared half's first 1,000 steps are led by another family or by bodies under half the size. Watch it on `/jars/`.

11. **Sketches.**

```
+--------------------------------+
| FALLOW    births/1k 212    [||]|
+--------------------------------+
| 32| o8o8o  .   .  .     8o8o8  |
|   | 8o8o8 . o .  . o    o8o8o  |
|   | o8o8o  .  o    .    8o8o8  |
|  0|__________________________  |
| age  old |  400 | 1,900 | old  |  <- steps since cleared
|     plot1  plot2  plot3  plot4 |
+--------------------------------+
| [Clear plot]  [Rotate: 2,000]  |
| [Hedge]    drag = a new plot   |
+--------------------------------+
```

```
 cells (99% of the matter) --clear--> snow in place --> floor --> reservoir --> snow
        ^                                 |
        |                          settlers eat it
        +-- old plot <-- young plot <-- first settlers <-- neighbours and hedges
            the plough comes round before a plot goes still
```

---

## 3. PRESERVE

1. **Pitch.** Draw where one body may take from another and where it may not, and build a food chain that keeps chasing.

2. **Hand.** On the law of who may eat whom, by place. **Not Waterworks:** nothing moves water or food. **Not Tithe:** you take nothing. Its nearest old relative is the nursery and predator pen in Reaper's Mill. The difference: a preserve is a permission on the creatures' own touch-feeding rule, and the product is a standing two-level chain, not graded specimens.

3. **Places, evolves, produces.**
   - The jar runs the hunt stack that is on main (the page's "Hunters eat at the edge of big bodies"): bodies with a mouth are hunters, they cannot graze, and they take matter by touch from grazer bodies. Eight feeding grounds drift across the jar.
   - You place: preserves (painted regions where no body can be taken from), and corridors (thin preserved lanes between them).
   - Evolves alone: grazers that stay in or near a preserve, hunters that work its edge, body sizes on both sides (a hunter takes from bodies between half and sixteen times its own size).
   - The factory makes **matter moving up the chain**: the census's `drained` count per 1,000 steps, with both levels still present. That is a number we wrote a counter for. What you watch is the border.

4. **Loop.**
   1. Start a jar on the hunt stack. Hunters and grazers both hold on; the numbers lurch and settle.
   2. Paint a preserve over a third of the jar. Grazers inside it cannot be taken from.
   3. The feeding grounds drift in and out of the preserve, and grazers follow the food out.
   4. Watch the border and read the chain meter: grazers, hunters, drained per 1,000 steps.
   5. Reshape: many small preserves give more edge and less safety; one large one the reverse.
   6. Life answers (grazers that never leave; hunters that wait at the line). Redraw.

   **The puzzle.** Edge against core. Hunters cannot graze, so the grazers that cross the line are their whole supply, and the inside of the preserve is where that supply is bred. Too much safety and the hunters starve out. Too little and the grazers crash and take the hunters with them (the panel saw hunters fall to one cell on one seed).

   **Over weeks.** More paint, preserves at chosen depths, feeding grounds you site yourself (an outlet is already a state edit), a bigger jar on desktop.

5. **Two minutes on the phone.** Top view. Paint a blob with the thumb (it snaps to 2-tile voxels). Switch to side view to see it as a band. Watch the edge for a minute: grazers out after a feeding ground, hunters along the line. Erase a corridor. Close.
   **Desktop adds:** painting in 3D by depth slice, many preserves, traffic counts per border, the 3D view once the hunter keys have a GPU twin.

6. **Away.** Preserves are standing. Replay needs the paint log.

7. **Against static.** A chase between two levels is the one back-and-forth this world has shown at all, and a refuge is the textbook way to keep a chase from dying down.
   - HUNTER-PANEL (recorded): hunters and grazers coexisted on 6 of 6 fresh seeds, and repeated swings were met on 0 of 6 in the full arm (seven matched grazer-then-hunter peaks in all). The chase starts and does not last. Whether a preserve makes it last is the experiment.
   - It does not answer "one family wins" directly. It puts two roles in one jar and keeps them trading places.
   - A second use, later and on weaker ground: preserves in a plain engulf jar, so one jar holds two laws. From session memory only (`winners.ts` is in the repo; its results are not), engulf on gives a few dozen bush colonies of 50 to 125 cells and engulf off gives the cross family as about 1,500 bodies of 2 or 3 cells, on seen seeds 3 to 5. If that holds, the two zones would hold two forms. Under engulf the large bodies also graze, so there is no starving back and no chase; it would be two forms side by side.

8. **Kernel cost.** The only one of my five that needs a kernel change before the first watch.
   - Existing: `kinds`, `drain`, `seal`, `sight`, `steer`, `grounds`, `groundsDrift`, and the `hunters` keys. The `hunters` keys are reference-only, so this runs on the CPU worker, which is what the phone uses anyway.
   - New: `preserve`, an input table with one bit per field voxel, set between steps and kept out of the params key. In `canAct(x, y)`, return false when y's voxel is marked. Touch and sight both go through `canAct`, so both obey it. Absent, the path is not taken and no digest moves. CPU first (about ten lines plus a setter and a check). The GPU twin needs the mask in the touch and sight passes.
   - It has to ride in the snapshot or the action log, or a restored jar forgets its law. That is a small format decision.
   - About 30% engine, 70% game layer.
   - Live on a phone: one tank on the CPU worker.

9. **Best case.** "If this works completely, you will see grazers pour out of a preserve after a feeding ground, hunters drift along its edge taking the stragglers, the grazers thin and pull back, the hunters starve down, and the grazers pour out again, no two rounds alike."

10. **Biggest risk.** The preserve is too safe: grazers never need to leave, the hunters starve out, and the jar is a grazer monoculture with a line drawn on it. Or it changes nothing and the swings still die down.
    **Cheapest first build (two to three days).** The mask on the CPU twin, then the panel's own runner and scorer (`experiments/softroam/super3d-panel.ts`, `super3d-report.ts`) on its six seeds, 24,000 steps, full arm, with a third of the jar preserved. The bar is the panel's rule, unchanged: repeated swings on more seeds than the recorded 0 of 6, with both roles present throughout. Those six seeds are now seen seeds. Watch the best seed on `/softroam3d/?size=hunt`.

11. **Sketches.**

```
+--------------------------------+
| PRESERVE     drained/1k 840    |
| grazers 1,120    hunters 610   |
+--------------------------------+
| . . . . . . . . . . . . . . .  |
| . ##########  . . 8o8 . . . .  |   # = preserve
| . #..o.o..o#  . .  8o8o . . .  |   * = feeding ground
| . #.o..o.o.# <-o o    *  . . . |
| . ##########  . . . . . . . .  |
+--------------------------------+
| [Paint]  [Erase]   brush [ 8 ] |
| view:  top | side              |
+--------------------------------+
```

```
 snow --> grazers, bred inside the preserve
               | they follow a feeding ground out
               v
           the border -- hunters take from them by touch --> hunters (cannot graze)
               ^                                                  |
               +------ fewer grazers out, hunters starve <--------+
           you move the line; they move across it
```

---

## 4. CUTTINGS

1. **Pitch.** Your tool is a blade: cut a colony and both pieces grow back, so the machines you build are places where bodies break and multiply.

2. **Hand.** On the bonds inside a body, never on its genes. It is the only direction, old or new, where the tool touches a body and leaves every cell alive (Fallow kills cells; Forking Paths dissolves one body per fork). Its nearest old relative is the size-sieve grate in Waterworks, which blocks by size. A blade cuts, and its product is more bodies.

3. **Places, evolves, produces.**
   - You place: a cut (swipe across a body), blades (a fixed line in the water that cuts any bond crossing it every so many steps), combs (rows of blades; the spacing sets the largest piece).
   - Evolves alone: which plans regrow well after a cut, where bodies sit relative to a blade, which families a blade helps.
   - The factory makes **bodies**: living pieces per 1,000 steps that are still alive 1,000 steps later.

4. **Loop.**
   1. Find the giant (the largest-body readout; tap to light it up).
   2. Swipe across it. Two bodies.
   3. Watch each piece regrow, or get drained by a neighbour twice its size.
   4. Set a blade where colonies gather.
   5. Tune the comb.
   6. Life answers. Move the blades.

   **The puzzle.** Under engulf a piece under half a neighbour's size is food. So the craft is cutting to keep sizes level: wide combs leave giants, narrow combs make dust. Regrowth is paid for in food, so a blade over poor water makes scraps.

   **Over weeks.** More blades, combs at several depths, a family tree of bodies by cut, a bigger jar.

5. **Two minutes on the phone.** Open. Largest body 612 cells, flagged. Swipe twice: three bodies. Watch them branch again at double speed. Drop a blade under a feeding ground. Close. Of the five, this has the most natural thumb gesture.
   **Desktop adds:** cutting planes in 3D, many blades, the size spectrum over time, the body family tree.

6. **Away.** Blades are standing orders applied at a fixed cadence to whatever is there, so they replay exactly.

7. **Against static.** It breaks the runaway that probe 2 recorded (jar A as one body of 1,795 cells on seeds 7 and 8) and gives the bush family, which never releases a daughter, a way to multiply that is not dying. Levelled sizes also blunt engulf, which needs a two-to-one size gap. If the memory-only engulf result holds, a blade shifts the balance between colonies and small bodies by place without changing a rule. The weakness is one I named in round 1 about Tide Table: this may be the player doing the world's work.

8. **Kernel cost.** None for the first version.
   - Path: a state edit. For each bond crossing the blade, clear the mother link or the brace pair, set the new root's mode to 0 and step the bereaved mother's mode back, which is what `die` does after a death.
   - The state check accepts it as I read it: links of -1, brace rest 0, roots still live cells that are their own root. The CPU relabels bodies at the start of every step; the GPU twin relabels on the first step after an upload (CONTRACT 4.2 and 10). Not run.
   - Later, for the GPU twin, one optional key `blades`: a table of planes and a pass that cuts crossing bonds. Both twins; CPU first.
   - About 85% game layer.
   - Live on a phone: one tank or quarter tank.

9. **Best case.** "If this works completely, you will see a colony drift into a comb, come apart into a dozen pieces, and every piece grow back into a colony; and weeks in, a family whose bodies come apart cleanly at the blade, because being cut is how it spreads."

10. **Biggest risk.** Pieces do not regrow. Only the new root restarts its plan; bush cells that have reached their resting mode stay resting, so a piece may be a still scrap. Or engulf eats every piece and a blade is a slow way to feed the giant. Two things make both worse, because cut pieces start out touching: a cell cannot divide into a spot with a live cell within 717 units, so regrowth toward the cut is blocked until the pieces drift apart; and the smaller piece is inside touch reach of the larger from the first step. A cut does not restart the 150-step seal that protects a new body, though the edit could set it (`since` takes any value).
    **Cheapest first build (one day).** A script: at step 6,000 cut the largest body through its middle and follow both pieces for 1,000 steps. Then a fixed blade at x = 64 tiles applied every 100 steps for 6,000 steps against an uncut copy: bodies, largest, mean size, family shares. Look for pieces that reach their parent's size again. Watch it on `/jars/`.

11. **Sketches.**

```
+--------------------------------+
| CUTTINGS  bodies 61  largest 612|
+--------------------------------+
| 32|      .      |     .        |
|   |  o8o8o8o8o8o|8o8o     o    |   | = blade
|   |   8o8o8o8o8o|o8            |
|  0|_____________|____________  |
| sizes  1 #  2-9 ##  10-99 #  100+ . |
+--------------------------------+
| swipe a body to cut it         |
| [Blade]    [Comb: 8 tiles]     |
+--------------------------------+
```

```
 colony --drifts into--> blade --> pieces --each new root restarts its plan--> colonies
    ^                                |
    |                                +--> a piece under half a neighbour's size is drained
    +------------------------ food pays for regrowth -----------------------------+
```

---

## 5. FORKING PATHS

1. **Pitch.** Each session you are shown four futures of your jar and keep one; the tree of kept futures is the thing you build and share.

2. **Hand.** On history: which future continues. It is the furthest of the five from the creature. **Not any of the old five:** no jar is linked, fed, shaped, harvested or bridged. Nothing inside the jar is placed at all.

3. **Places, evolves, produces.**
   - You place: forks (a snapshot copied four times, each copy given one different small nudge, such as one body dissolved), pick rules that choose for you ("keep the copy with the most families over 5%"), and the fork length.
   - Evolves alone: everything, untouched between picks.
   - The factory makes **a line of worlds**. Throughput is futures tried per day, which is compute. As a factory this is thin, and I say so.

4. **Loop.**
   1. Fork the jar four ways.
   2. Each copy runs 2,000 steps.
   3. Look at the four panes.
   4. Keep one with a tap.
   5. Repeat, or hand the choice to a pick rule.
   6. Publish a node of the tree; someone else forks from it.

   **The puzzle.** Fork length and nudge size: too short or too small and the four futures are the same picture; too long and you can afford few picks. Four jars share the phone's steps.

   **Over weeks.** A deeper tree, wider forks on desktop, pick rules chained ("most families, then most births"), other people's branches off your nodes.

5. **Two minutes on the phone.** Open. Four panes have finished. Three look alike; one has a second family holding the top. Tap it. Four new futures start. Watch one for a minute. Close. This is the cleanest two-minute session of the five.
   **Desktop adds:** forks 16 wide, the whole tree as a map, the 3D view of any node, replay of any path.

6. **Away.** The four futures are a fixed batch of steps: they finish on open, on the desktop or on a hosted island. A path is seed, recipe and a list of (step, nudge, pick), a few hundred bytes, so sharing and checking are nearly free. This is the best sharing story of the five.

7. **Against static.** The owner's own verdict becomes the selection: a future that has gone still is the one you do not keep. That is the whole mechanism (it is Pond keeper's "pick donors by eye" applied to whole histories), and the record leans against it: memory has "novelty picking bred nothing" from a first look at a picker in another world (not checked in files), and four futures that differ by one dissolved body may differ only by noise that does not carry forward. No probe result supports it.

8. **Kernel cost.** None.
   - Existing: `snapshot()`, `restore()` and one state edit. A restored world steps exactly as the one it came from (tested, CONTRACT 2).
   - New keys: none.
   - 100% game layer.
   - Live on a phone: four quarter tanks at once, which is the heaviest phone load of the five.

9. **Best case.** "If this works completely, you will see, forty picks deep, a jar still changing hands between families while its unpicked twin from pick 0 has sat still for 100,000 steps, and a friend's branch from your pick 23 that went somewhere else."

10. **Biggest risk.** The four panes always look the same, and the game is a coin toss with a nice tree.
    **Cheapest first build (one day).** A script: snapshot at step 6,000, four copies each with a different body dissolved, 2,000 steps each; print family shares, bodies and largest body. Do they differ by more than a few percent? Then ten rounds picking "most families over 5%" against ten rounds picking at random, on three seeds: does the picked path end with more families than the random one?

11. **Sketches.**

```
+--------------------------------+
| FORKING PATHS       pick 23    |
+---------------+----------------+
| A  families 3 | B  families 1  |
| .o8o.  o  .   | 8o8o8o8o8o8o   |
| o .  8o  .o   | o8o8o8o8o8o8   |
+---------------+----------------+
| C  families 2 | D  families 3  |
| 8o8 .  .  o   | .  o8 .  o .   |
| o8o8  .  .    | o .  .  8o8    |
+---------------+----------------+
| tap a pane to keep it          |
| [Auto: most families] [Share]  |
+--------------------------------+
```

```
 jar at pick n --snapshot--> 4 copies, each with one different small nudge
                                  | 2,000 steps each
                                  v
                       you keep one (or a pick rule does)
                                  |
                                  v
                       jar at pick n+1 --> the tree: seed + recipe + (step, nudge, pick)
                                           anyone can replay it or fork from any node
```

---

## Top two, and the one I would not build

**1. Starter. 2. Fallow.**

- **Starter** is built from the one thing the round-1 probes showed working (an empty jar comes alive) and drops the thing they showed failing (arrivals into a living jar). It is the only one of the five with a real production line: jars in sequence, a shared power supply, a product you can bank and hand to someone. Its sessions are batches, which is what a phone wants. And it has no steady state to go dull in. It costs no kernel work.
- **Fallow** goes straight at probe 3's finding (the jar is short of free matter) and has the best support in this repo for keeping a world changing (the wounds result, in another world). It is one day to a first watch on a page that already runs without WebGPU.
- They fit together: Fallow is what you do inside a jar, Starter is what you do between jars.
- **The trade Starter makes.** The owner wants worlds that run for a long time. Starter retires every jar after a few thousand steps, so what is long-lived is the culture and its passport, not a world. Fallow is the opposite: one jar kept going for as long as the player keeps it young. That is the main reason I pair them, and if only one is built and the long-running world matters most, it should be Fallow.

**Would not build: Forking Paths, as a game.** It is the thinnest factory, the only record on picking by eye is negative, and nothing in the probes supports it. Its parts are worth having in any of the others as the save system: fork a jar, replay a path, share a node.

**Caution on Preserve.** It has the best picture if it works and it is the dearest to try: a kernel change before the first watch, on rules that only the CPU reference has. Its footing is a recorded panel that says the chase does not last unaided, which is a reason to try a refuge and no promise that one works. Its second use (two laws in one engulf jar) rests on a probe whose results were never written down; record that probe before building on it.

**Cuttings** is a good one-day toy to watch and may be no more than that.

## Against Jar Works + Snow Line: switch the spine, keep the code

What the plan doc's own results say:
- "Pipes seed empty jars. They do not change populated ones."
- "Every jar favours the same winner, so 'life no single jar grows' is not met."
- "The outlet is a real lever, held back by how little matter is free."

So staying the course means building a pipe network whose pipes are known to do nothing between living jars. I would not stay.

**Switch the spine to Starter; put Fallow inside the jar; keep Snow Line's outlet as one recipe option.** This is closer to a pivot than a restart: `tapBodies`, `inlet`, `pourOutlet`, the `/jars/` page and its worker all carry over. Starter is Jar Works turned from space to time: the same heredity-only transfer, but always into an empty jar. Fallow is the plan doc's own unbuilt next probe ("a harvest step that returns matter from cells") made into the thing the player does, and it gives the outlet something to pour.

What I would not claim: that Starter beats Jar Works on producing different life. Both share the open problem that one family wins a jar. Starter only arranges that the player is never looking at the jar after that has happened.

Before any of it, the two cheapest things on the old plan are still undone and still worth doing: open `/jars/?jars=three` on the owner's phone, and watch it.

**An old direction that deserves a second look:** none as a game. But Jar Works' pipe has a later home: a hosted, shared sea where cultures bred in Starter are released into gaps that storms open. Arrivals only take hold in empty water, so the sea has to be cleared in places for anyone's release to matter, which is Fallow as weather. That is the shared, long-running world; it needs a hosted island and the owner's yes, and it is not a first build.

## Phone feasibility

**Checked in the repo.** The `/jars/` page draws on 2D canvases from a CPU worker and needs no WebGPU. Three tanks ran at about 23 steps a second in headless Chromium at 390 x 844 on a Mac (plan doc). The CPU reference does 69 steps a second at 3,774 cells and the page's CPU worker 52, on an M1 Max (NOTE-3D). The GPU twin takes 125 dispatches a step and 4.6 MiB of buffers for the tank, and has run on one GPU only (CONTRACT 11). Worlds down to 16 tiles wide and 256 slots are legal; the tests use 32 x 32 x 16.

**Not checked.** Nothing has run on a real phone. I did not re-check WebGPU support on phones; round 1 looked it up on 2026-12-10 (Safari on iOS 26, Chrome for Android from 121). Phone step rates, heat and battery are unknown; I would guess a current phone runs one tank at a few tens of steps a second on the CPU worker, and that is a guess. Whether a quarter tank keeps a lasting ecology is unmeasured. That mobile browsers stop a closed tab's worker is recall.

**What I would do about it.** Make the CPU twin with the 2D side view the phone product, and the WebGPU 3D view the desktop gain. Use quarter-tank jars on the phone. Show steps per second to the player as the power supply, since it is the real limit. Measure a quarter tank for a year on three seeds before designing around it.

## What in the brief is wrong or unsupported

1. **The engulf result is not in the plan doc.** "Engulf is what makes bush win", "cross wins with about 1,500 tiny bodies" and "kinds gives about 500 bodies of about 5" appear in no file of this snapshot. Commit 632e14a5 added `experiments/softroam/winners.ts` and nothing else. The numbers exist only in session memory, on seen seeds 3 to 5. I did not rerun it. Treat it as unrecorded until someone writes the table down.
2. **"Outlet depth moves the lift gene"** is two results joined. Probe 3 counted where cells are (17 to 33 times as many in the bottom quarter), not genes. The lift reading is probe 2's band table (about -300 at the floor to +400 at the top). `winners.ts` would print mean genes for a high and a low outlet, but those results are not recorded either.
3. **"A harvest step returning matter to the reservoir was never built"** is half true. `tapBodies` already sends a taken body's stores to its jar's reservoir. `corpseOut` (a share of a dead cell's store to the reservoir) is a rule on main in the CPU reference (CONTRACT 4.10). HUNTER-PANEL ran it at one half: coexistence 6 of 6, no clear effect. What was never done is using either as a lever in a jar probe.
4. **"Hunters with sight, merged since round 1."** Sight has had a GPU twin since Phase A, and steer has one now. What merged is the `hunters` keys and `corpseOut`, and they are reference-only: the GPU twin refuses them (`R3_CPU_ONLY_PARAMS`). And the panel's finding is that the swings do not repeat (0 of 6 in the full arm).
5. **"Every page control restarts the run"** is true of the world controls on `/softroam3d/` (world, kinds, size, food, seed, steer, backend). It is not true of `/jars/`: its worker takes band, outlet, pipe and rate changes live. So a player-action path exists on the CPU. What is missing is the log and the save.
6. **"A pipe can carry heredity, not matter"** is true of the probe as built, and I think it is a choice more than a wall. `restore()` compares the snapshot's params key as a string and checks the state against the receiving world's own params. A host that re-keys a snapshot could load it into a world of the same geometry with another matter total (reservoir adjusted) or another rule set. Then matter could cross with the pair's sum exact, and a rule could change mid-run. I read the check; I did not run this, and it would need its own tests and the owner's view on whether it is in the spirit of a sealed jar.
7. **Probe 4's jar was fed arrivals all along** (up to two bodies every 100 steps). One founding into empty water does work: every tank starts that way, from 160 single cells. What is not shown is a jar founded once from a handful of evolved bodies. Starter depends on that.
8. **"Move as a piece."** By default each cell chases its own scent slope; whole-body chasing is the optional `steer` key (round 1 said this too).

## Considered and left out

- **Crossing two cultures' plans** (the hand on heredity): the fastest source of new body shapes and the nearest to designing a creature. Not offered.
- **Instruments as the product** (a field station on a sea nobody touches): no hand on life at all, so it lives or dies on the world producing new things by itself, which is the thing not yet shown.
- **A rule book that grows over time** (unlock engulf, then kinds, then hunters): already proposed as "epochs" in the October brainstorm, and its best case is a dial we wrote.

## Summary

- Starter: batches into empty jars; the hand is on what carries over.
- Fallow: clearings and regrowth; the hand is on empty space.
- Preserve: where one body may take from another; the hand is on the law.
- Cuttings and Forking Paths: the hand on a body's bonds, and on which future is kept.
- Top two: Starter, then Fallow. Would not build as a game: Forking Paths.
