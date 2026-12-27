# Climb 4, step 2: trying to break the principles

Written 25 December 2026, before any new physics. The principles are in [PROMPT-4.md](PROMPT-4.md), section 2. Each test has its prediction first;
results are added under it when printed. Kept dishes only, seeds 1 to 4, copy errors off where cells are placed by hand. Nothing here is a score.

## Test A: count the shortages (principle 1)

For the kept dish of each climb, over 2,000 more steps: the share of all income by line (ground, light, recovered waste, digestion, leak, share),
and the kinds of worker held by 5% or more of all cells (main job, and whether the cell is free, joined or inside).

**Prediction:** in no dish are there more kinds of worker at 5% or more than income lines at 5% or more, counting "where it sits" as part of the kind
only when the same main job is held both inside and outside. If a dish has more kinds than lines, principle 1 is wrong as stated.

## Test B: is inside dominated? (principles 2 and 4)

In the mixed dishes of seeds 1 and 3 (climb 3's rules), copy errors off, every cell's digest set to 0. A marked half of the bodies gets one recovering
guest in each of its cells by hand; the other half gets nothing. A control run marks the same half and gives nothing. 20,000 steps.

**Prediction:** the marked half ends with a smaller share of outer cells than it has in the control run, on both seeds, and most of the guests are gone
or not passed on. If the marked half gains, inside is not dominated and the gap is somewhere else.

## Test C: does sharing waste through a body by itself drive the inner cells out? (principle 2, the one trusted least)

Climb 2's dish of seed 1 (`bodies.bin`: joined compound cells, no roles), carried on 30,000 steps twice: as it is, and with `bodyWaste` switched on.
Copy errors stay on, since the claim is about what evolution then does.

**Prediction:** with `bodyWaste` the outer cells holding an inherited guest fall to under half of what the unchanged run has at the end. If they hold,
substitution is not what removed them in climb 3 and principle 2 needs another reading (the `roles` rule would then be the suspect).

## Results, 25 December 2026

Output in `runs/softroam/eukaryote/climb4/` (`test-a.txt`, `test-b2.txt`); test C in the table below. Seen seeds, hand-placed where said, no score.

**Test A. The prediction failed as written, and the way it failed is the finding.** Every dish has three income lines at 5% or more (ground 5 to 9%,
light 23 to 28%, recovered waste 66 to 70%) and **two kinds of worker by main job, light and recover, in all four dishes**. Feed and swim are about 1% of
cells each. Counting where a cell sits, climbs 1 and 2 have four kinds (light and recover, each both outside and inside), which is more than three: so
"kinds are bounded by income lines" is not the right count. What the dishes show is narrower and sharper: **there is one trade in this world, light
for recovered waste**, and every arrangement that ever lasted is that one trade put somewhere: host and guest (climbs 1, 2) or neighbour and
neighbour (climb 3). Hosts were never feeders or swimmers.

**Two limits of Test A's readout (Codex review).** The income lines leave out what moves between host and guest, and in climbs 1 and 2 that is far
larger than the income itself (digestion and sharing each about 700% of it: the same matter goes round many times). The recovered line also adds a
cell's own waste to its partner's. So Test A shows two kinds by main job and three income lines; "one trade" is a reading of it, not a measurement.
The fourth dish in `test-a.txt` is a seed 3 mixed dish, not the seed 2 own-waste-first dish first planned.

**Test B. Held on three seeds of four for the share, four of four for the guests.** A recovering guest given to every cell of a marked half of the bodies
(the host pays for it), 20,000 steps, copy errors off, nobody digested. Marked share of outer cells at the end, with guests against the same marking
without: 3.0 against 25.3% (seed 1), 32.1 against 39.9 (2), 14.9 against 49.3 (3), 36.4 against 22.9 (4). The control drifts far by itself, so one
seed the other way is not much. The guests themselves were gone in every mixed dish (0, 0, 20 and 4 left of 557 to 664 placed). In climb 2's dish
marked hosts held 242 guests at the end, but that counts every guest in them: none of the cells placed by hand was still inside in any dish, climb
2's included, and the readout cannot say whether they left descendants. So the test shows that mixed dishes do not keep guests and climb 2's dish
does; it does not show what became of the placed ones. The first try of this test placed almost nothing (the reservoir could not pay) and is not used.

**Test C. The prediction failed.** (The raw output of the 30,000-step carry-on was not saved to a file; the numbers are as printed in the session.) Climb 2's dish carried on 30,000 steps: outer cells with an inherited guest were 61 unchanged and **75 with
`bodyWaste` on**. What fell was cells holding two kinds inside (36 against 15) and the bodies level 5 counts (17 against 9%). From founders the same
(climb 3's screen): `bodyWaste` alone keeps inherited guests on all four seeds (10.9, 14.1, 10.0, 11.5% of outer cells) and loses the two kinds
inside (0.3, 0.1, 3.1, 1.7%); guests go only when `roles` lets a body make the other kind of cell as a neighbour.

**What this does to the principles.**

- Principle 1 is restated: **one trade, one partner.** A cell needs the other side of a trade once. Whoever supplies it most cheaply stays, and any
  second supplier of the same thing goes. Level 6 needs two trades that do not stand in for each other, one that only works inside and one that works
  along bonds. This world has one.
- Principle 2 stands in that sharper form (tests B and C together): sharing waste did not remove inner cells; a neighbour of the other kind did.
- Principle 4 stands untested: nothing here has a reach yet.
- For the build: stage 1 as the brief drew it (store and waste, with a reach) still has one trade. It is close to climb 3's rejected "own waste first"
  rule, which brought inner cells back on three seeds but not into mixed bodies. So stage 1 is not expected to reach level 6 and is not worth a day
  by itself. The first build needs a second trade: at least two leftover forms with different reaches.

## The replacement principle: a trade for the outside and a trade for the inside (written before its first run)

Corrections to the above first. Test B's share comparison is confounded (the marked half paid a third of its store for the guests, the control paid
nothing), so only "the guests were lost on four seeds of four" stands from it. And `roles` alone already lost inner cells on seeds 3 and 4 (inherited
0.1 and 0.9% at the end of climb 3's screen) and delayed them on seed 1 until after step 150,000: with half of all job errors falling on the split
nothing works by, and plan errors flipping daughters onto it, the world is slower to leave its founders. That is a cost of the `roles` rule as written,
separate from any trade.

Where each living can be done today, and whether it pays:

| living | free | joined | inside | pays? |
|---|---|---|---|---|
| light | yes | yes | yes (the host's tile) | 23 to 28% of income, anywhere alike |
| recover | own waste only | the body's, with `bodyWaste` | the host's and its guests' | 66 to 70% of income |
| feed | yes | yes | no | 5 to 9% of income, about 1% of cells |
| swim | yes | moves the body | no | costs almost no points (`jobSwim` 16: three points give full thrust), about 1% of cells |

So the one trade that pays (light for waste) can be done anywhere, and the two livings tied to the outside pay nothing and do not get in each other's
way. The idea of the brief ("forms with a reach") aimed at giving the inside something of its own. This table says the nearer gap is the other half:
**the outside has no trade of its own.** A body whose outer cells feed and move, and trade along bonds, cannot be replaced by cells inside, because
cells inside can do neither; and light and waste can stay the trade of the inside, as in climbs 1 and 2.

**Test D, dials only, no new physics.** Climb 2's world with `roles`, more of the matter arriving as ground food (`patchEvery` 6), less as light
(`jobLight` 1), and moving made to cost points (`jobSwim` 2); with and without faster flow along bonds (`flow` 1/8) and `bodyWaste`. Seeds 1 to 4,
240,000 steps, `world` arm only: a screen.

**Prediction:** feed and swim are each the main job of 10% or more of outer cells on at least three seeds; outer cells holding an inherited guest stay
at 5% or more on at least three seeds; and with fast flow, bodies with a feeding kind and a moving kind are 5% or more of outer cells on at least two
seeds. If feed and swim still fade, the outside trade does not pay at these dials and the next step is the summit test by hand, to find the dial that
makes it pay. If they hold but inner cells go, the inside trade has lost its living and reach is needed after all.

**Result of Test D (founders, seeds 1 to 4, 240,000 steps, `runs/softroam/eukaryote/climb4/test-d.txt`): the prediction failed on every part.**
Ten of the twelve dishes fell to 162 to 198 lone cells whose main job is swimming (149 to 181 of them); an eleventh (first setting, seed 1) holds
303 outer cells, 184 recoverers and 111 swimmers, 53% of them joined. Feed is the main job of 1 to 8% of outer cells; no dish has an inherited guest. The twelfth (fast flow, shared waste, seed 4) grew climb 3's light and recover bodies instead
(1,583 cells, 68% in mixed bodies). Matter residual 0 in every run. No rule was changed, so this is a failed step 2 test, not a rejected mechanism.

**The slope test, placed by hand** (bodies dish of seed 1, the Test D dials with fast flow, copy errors off, 20,000 steps,
`slope-outside.txt`): half of the bodies were given a kind the dish never evolved.

| the given half | its share of outer cells, start to end |
|---|---|
| every cell half feed, half swim | 51% to 100% |
| feeders that keep swimmer daughters | 51% to 0% |
| every cell all feed | 51% to 0% |
| every cell all swim | 51% to 0% |

**What this does and does not show.** In every arm the cells in bodies of 4 or more fell from 156 to between 0 and 4 by step 5,000, the winner's
included (pairs and triples were not counted). So "feeders that keep swimmer daughters" was in fact lone feeders and lone swimmers, which die for the plain reason that one cannot move and
the other cannot eat. The test shows only that at these dials bodies dissolve and a lone generalist beats lone specialists and the evolved light and
recover cells. It does not test the outside trade, which needs a body: joined cells move as one piece (each cell thrusts, the links pull the rest),
so in a body a mover does hand a feeder something, its position. Test D likewise measured a crash with three dials moved at once, not a trade. The
replacement principle is **not yet tested**; the test that can refute it is the hand-placed one in dishes where bodies hold, one dial at a time.

## The replacement does badly by hand, without a clean summit test; the core idea stands untested

**The outside trade, placed by hand where bodies hold** (climb 3's mixed dishes, seeds 1 to 4, copy errors off, 20,000 steps, at the usual food rate
and at `patchEvery` 6; `runs/softroam/eukaryote/climb4/hand/sm-out-*.txt`). Half of the bodies were made feeder-and-swimmer bodies, or bodies of cells
that each half feed and half swim. The given half went from 44 to 53% of outer cells to 0% by step 5,000 in 16 of 16 runs, while the other half kept
311 to 880 cells in bodies of 4 or more. Matter residual 0. Together with Test D: where feeding pays, bodies dissolve; where bodies hold, feeding
pays nobody. **This is not counted as a rejection** (Codex review): the swimmer split went only to daughters kept after the start, no run checked
that feeder-and-swimmer bodies ever formed, and the tool then also rewrote the given bodies' guests. What stands: feeders and half-feed, half-swim
cells lose in mixed dishes. The replacement principle is dropped, not refuted; the core idea (forms of matter with a reach) has not been tested. The readings of tests A and B were withdrawn after review, as said above.

**The inside tests say nothing.** Guests placed by hand (recoverers, light catchers) vanished from the mixed dishes, but they vanished from climb 2's
dish too, where 1,200 guests live when left alone: the test fails its positive control. Setting digest to 0 in every cell and taking a third of each
host's store upsets the dish (all cells fell from 2,141 to 798 in 1,000 steps, nearly all of that guests; outer cells went from 541 to 509).

**What the untouched dishes show** (`guest-flux.ts`, `hand/fx-*.txt`, 6,000 steps, copy errors off). In climb 2's dishes about 1,150 to 1,450 inner
cells are held in a fast turnover: per 1,000 steps 670 to 1,490 come in by swallowing, 950 to 1,320 are born inside, 1,070 to 1,810 die inside and 460
to 960 are let out. In the mixed dishes there are 3 to 38 inner cells; 130 to 420 are still swallowed per 1,000 steps and as many die inside, with 9
to 50 births: what is swallowed dies inside about as fast as it comes in (the readout counts turnover; it does not say how they die). Mixed hosts' share number (what a host gives its guests) is 2.4 to 4.2 against 5 to 13 in climb 2, with
digest about the same, which fits a host that no longer feeds its guests once a neighbour does their work, but does not prove it.

**The pattern in climb 3's screens, read again.** Whole pooling of waste across a body: 1,150 to 1,330 cells and 0% outer cells with an inherited
guest, on every seed. No pooling or partial pooling: 270 to 880 cells and 7 to 20% with an inherited guest, bodies of compound cells at 14 to 29%, and
the level 6 value up to 18% on one seed (2 to 4% on the others). Guests go when outer neighbours can reach the same waste the guests live on. That is
the core idea's claim about reach, seen from the other side.

## The summit from the compound side: level 6 nearly stands once placed, and pooling is what takes it down

Climb 2's dishes (seeds 1 to 4, copy errors off, 30,000 steps, `hand/cs-*.txt`): half of the bodies were given a second kind of outer cell (a light
catcher's kept daughters recover, a recoverer's catch light); the control gives the same marks and no second kind. Values are the frozen scorer's, %
of outer cells in the whole dish, at 15,000 and 30,000 steps.

| | level 6 value (`kinds`), seeds 1, 2, 3, 4 | outer cells with an inherited guest |
|---|---|---|
| second kind, no pooling | 5.1, 3.5, 6.2, 4.6 then **5.8, 9.0, 3.9, 7.0** | 13 to 23% |
| control, no pooling | 0.0 on every seed, both times | 8 to 19% |
| second kind, waste pooled (`bodyWaste`) | 0.0, 0.0, 0.5, 0.0 | 10, 0, 2, 18% and falling where the given half wins |
| control, waste pooled | 0.0 on every seed | 7 to 24% |

Only half of the bodies were given the second kind, and its share of all outer cells fell (to 19 to 31%) while its share of the cells in bodies of 4
or more rose on three seeds (57, 92, 22, 66%). With pooling the given half takes the dish on seeds 2 and 3 (100%, 96%) and the guests go with it
(inherited 0 and 2%): **a body whose neighbours can reach its waste has no use for a guest.** Pooled controls keep their guests (7 to 24% inherited), so pooling
alone does not drive guests out; it does so where two kinds of outer cell are there to use it. That makes `bodyWaste` one barrier to level 6, not
proven the only one (`roles` alone from founders left seeds 3 and 4 at 0.1 and 0.9% inherited). The world to climb in next is climb 2's with `roles` alone.

**Why that world was slow from founders (climb 3's screen: 336 to 881 cells at the end of the run at step 240,000; climb 2's dishes hold about 1,600 to 1,840 cells there, guests included, guests late or absent on
seeds 3 and 4).** A guess to test: the split a cell does not work by takes copy errors like the other (chance 0.3, up to 16 points), with nothing
selecting it, so it is noise within a few divisions. Then every plan error that marks an entry makes daughters that work by noise.

**Mechanism 2, `rolesCopy`.** While a cell's plan has no marked entry that makes a daughter, the split it does not work by is a copy of the one it does. A second kind of
cell then starts as a copy of the first and drifts from it only once some cell works by it: duplication first, difference after. It names nothing
about holding, being held or being joined. **If it works completely you will see** bodies whose green and rose outer cells both carry cells inside.
**Prediction** (founders, seeds 1 to 4): at step 240,000 at least 1,000 cells (all cells, guests included, at the end of the run) and 5% or more inherited on four seeds, and the level 6 value at 5% or
more on at least two; `roles` alone at 360,000 steps stays under that. If populations are as small as with `roles` alone, the guess is wrong.

**The longer hand test (120,000 steps, `hand/cl-*.txt`).** On seeds 2 and 4 the two-kind half took every cell in bodies of 4 or more (from step 35,000
and 50,000) and the level 6 value stayed at 8 to 22% and 5 to 13% for the last 90,000 steps, with 10 to 27% of outer cells holding an inherited guest.
On seeds 1 and 3 it left the larger bodies and the value went to 0. The control's marked half, which differs in nothing, also went to 0% or 100% of
the larger bodies on three seeds: those bodies are 100 to 200 cells, a few lines, and which line holds them is largely chance. So level 6 stands
without pooling wherever a two-kind line holds the larger bodies; nothing here shows two kinds selected for or against.

**Result of mechanism 2, `rolesCopy`, with the rule as committed** (founders, seeds 1 to 4, `mech2-screen-fixed.jsonl`; the 240,000 and 360,000 rows
are the same four runs read twice, not eight samples; frozen reader, % of outer cells; residual 0).

| step | inherited | bodies of compound cells (level 5) | level 6 value |
|---|---|---|---|
| 240,000 | 12.7, 14.2, 11.2, 12.4 | 13.9, 14.2, 10.6, 10.5 | 1.4, **7.1**, 0.6, **6.2** |
| 360,000 | 12.1, 19.3, 11.1, 7.8 | 14.3, 21.3, 12.9, 6.1 | 1.1, **11.0**, 1.9, 4.6 |
| `roles` alone, 360,000 | 10.5, 6.3, 5.5, 0.7 | 4.1, 3.0, 0.1, 0.2 | 0.3, 1.5, 0.1, 0.0 |

**The prediction held** (all cells 1,592 to 1,661; inherited over 5% on four seeds; the level 6 value over 5% on two). The first screen, run before the
review fix, when a mark on an entry that makes no daughter still untied the spare split, gave 1.1, 3.8, 2.5, 0.0 at 240,000 and failed it. Kept by
screen; only a SCORE keeps it for good, and the score's world is `COPY_WORLD` (inner.ts), scored by `eukaryote-level6-score.ts`. The lowest seed is at
level 5. Seed 2's dish kept at 360,000 holds the value at 15.1% for 30,000 steps with all copy errors off.

**What the dishes are made of at 360,000** (`body-makeup.ts`): 71 to 84% of outer cells are joined but only 13 to 20% are in bodies of 4 or more; most
bodies are pairs. Outer cells are 70 to 80% recoverers and about 20% light catchers. Level 6 counts only bodies of 4 or more, so the stuck-on sentence
is: **bodies stay pairs, and few of the larger ones are of two kinds.**

## Mechanism 3: waste with a reach

**What stops it now.** In `COPY_WORLD` almost nothing crosses a bond: in the first score's `flow0` arm (nothing crosses) the bodies of compound cells
are still there on three seeds (7.5, 3.2, 18.7, 11.5% at 360,000 against 14.3, 21.3, 12.9, 6.1 in the world). Bodies pay by being safe from
swallowing, not by trade, so two kinds of outer cell gain little from each other, bodies stay pairs and the level 6 value rests on chance. Whole pooling
(`bodyWaste`) makes neighbours trade but hands them all the waste a guest lives on.

**The change, `wasteReach` q.** Only the part q of the waste an outer cell and its guests make reaches the rest of the body; the rest can be taken back
only where it was made. This is the core idea in its smallest form: one form of matter (waste) with a reach, part of it local to the cell and what is
inside it. It reads where a cell is only to find what it is bonded to and what it holds; it is cut by `armNoFlow` like the rest of `bodyWaste`.
Climb 3 screened the same rule without `rolesCopy` (level 6 value 0 to 18%, guests kept) and took it out.

**If it works completely you will see** larger bodies with green and rose outer cells, both kinds carrying cells inside.
**Prediction** (founders, seeds 1 to 4, read at 240,000 and 360,000): at one q of 0.1, 0.25, 0.5 the level 6 value is 5% or more on at least three
seeds in both readings, with inherited 5% or more on four. A q at which inherited falls under 5% on a seed has taken the guests' living.

**Result of mechanism 3 (`mech3-screen.jsonl`): the prediction failed at every q; rejected (1 of 3), rule taken out.** Level 6 value at 240,000 then
360,000, seeds 1 to 4: q 0.1: 1.8, 1.1, 2.3, 0.0 then 1.5, 0.9, 2.8, 16.7; q 0.25: 0.0, 0.0, 1.0, 0.8 then 13.2, 2.6, 3.7, 5.4; q 0.5: 0.4, 0.7, 7.4,
0.0 then 5.2, 1.0, 13.9, 0.0. Never more than two seeds over 5% in a reading and none in both. Guests were kept, at 15 to 22% inherited at 360,000 on
every seed and q, more than without. So a short reach for waste does not take the guests' living, and does not make two-kind bodies win either: the
value still follows which line happens to hold the larger bodies. Matter residual 0.

**The first SCORE of `COPY_WORLD` (`score1-complete.jsonl`): lowest level 3 (3, 5, 5, 5).** Seed 1's joined bodies of compound cells stay in the arm
where joined cells can be torn off and swallowed (7.9 and 12.6%), so levels 4 and 5 do not count there. Seed 2's level 6 value (7.1, 11.0%) fails in
both its arms but "says nothing": with nothing crossing bonds it has no bodies of compound cells.

**What the kept dishes of the score show** (step 360,000): of about 500 to 590 outer cells only 88 to 108 hold guests, about 11 to 13 each (a third
of them are full at the 24 there is room for); the other four fifths hold none. Hosts are mostly light catchers (42 to 59), then recoverers (17 to
38). Every level from 1 up is counted in hosts, so their small number caps the level 6 value before any question of kinds.
**Dial 1, `room`** (how many guests a cell can hold; 24 here, 8 by default): with less room the same guests need more hosts. **If it works you will
see** most cells of a body carrying a few cells inside, not one cell in five carrying a dozen. **Prediction:** at room 6, 10 or 16 inherited is 20% or more
on four seeds at 360,000 and the level 6 value is 5% or more on at least three seeds in both readings.

**Dials 1 and 2, rejected.** Room for guests at 6, 10, 16 went the wrong way: inherited fell to about 1% at room 6 (an inherited line needs room to keep
dividing). Room 32, room 32 with half the carrying cost, and swallowing tried twice as often (10 of 12 runs came back; no prediction was written
before that batch) left the level 6 value where it was. `COPY_WORLD` itself is at 5% or more in 3 of its 8 readings, and no screen since has done
better than that chance rate. The mark "kept" on `rolesCopy` rests on a screen: its first SCORE is level 3, under climb 2's 5.

**What the `wasteReach` dishes are made of** (step 360,000). 68 to 98% of joined outer cells are in bodies that hold both roles, but only 0 to 21% are
in bodies with two main jobs: the second kind is there and has rarely parted from the first. Where it parted, the level 6 value follows (two main
jobs 18, 21, 9% of outer cells with the value at 19, 21, 15%); elsewhere both are near 0. So the stuck-on sentence is: **nothing makes the best split
differ by role.** And waste alone has no window: whole pooling parts the kinds and costs the guests; part pooling keeps the guests and does not part
the kinds. At q 0.5 one dish became bodies of light catchers (701 of 799 outer cells) whose guests do the recovering: one trade, placed once.

This is the first principle of the brief again, now with its evidence: one trade fills one place. Division of work outside and inside at once needs
a second good, and one that only an outer cell can make.

**Dial 3, `jobSwim`: position as that good.** Joined cells move as one piece, guests do not thrust, and the light band and the food patches move, so
where a body is has worth for all its cells and only an outer cell can change it. But in this world moving is nearly free: at `jobSwim` 16 one point
of sixteen gives full thrust, so no cell has to be a mover. At `jobSwim` 1 full thrust takes all sixteen points; 2 and 4 are between. Only this dial
moves (Test D moved three at once and crashed). **If it works you will see** bodies with a few movers among light catchers, each kind carrying cells
inside. **Prediction** (founders, seeds 1 to 4): at one setting, swim is the main job of 10% or more of joined outer cells on three seeds, inherited is
5% or more on four, and the level 6 value is 5% or more on at least three seeds in both readings.

**Dial 3, rejected** (`dial3-jobswim.jsonl`). With moving made real work 7 of 12 dishes never grew (21 to 57 outer cells at 360,000, or late and
without guests). In the five that grew with guests, movers are 9 to 26% of outer cells but bodies of two main jobs are 2 to 15% and the level 6 value
1.4 to 7.0%. Position is shared by a body, but a cell that both moves a little and works does as well alone. Three dials in a row: the next change is
a mechanism.

## Mechanism 4: two forms of matter (`sugar`)

**The reasoning.** One trade fills one place. Light for recovered waste is a trade between a maker and a saver of the same matter, and the saver can
sit inside or beside: the world keeps one of the two. A second place needs a second good, and division of work between outer cells needs two things
that each can only be had from outside and that neither kind of cell can do without. That is the brief's core idea taken literally at its smallest:
**two forms of matter**. What light makes is sugar; everything else a cell holds is plain matter (from the ground, or sugar that left the cells and
came back as food). A cell, outer or inner, divides only when it holds enough of both. Sugar stays sugar when it moves between cells or is recovered
as waste; a cell spends plain matter first. Sugar and plain matter each even out along a bond, which `armNoFlow` cuts; between host and guest they
move with digestion, leak and share, which `armNoTrade` cuts. No rule reads whether a cell holds, is held, is joined or is unlike a neighbour.

What we wrote: the two forms and the need for both. What we did not write: who makes which, who sits where, or that anyone trades. The jobs are still
the four we named, so this is not yet rung 4 physics; it is the stage 1 test of whether a second form opens a second place.

**If it works completely you will see** bodies in which green light catchers sit joined to feeders of another colour, each kind carrying cells inside.
**Prediction, by hand first** (`hand/sugar-summit.txt`: the score's kept dishes of `COPY_WORLD` woken with the rule on, copy errors off, half the
bodies made light catchers that keep feeder daughters, 40,000 steps): the given half holds or gains its share of outer cells on at least three seeds
and the level 6 value is 5% or more there, above the control and above the same test with the old pair (light and recover). If the given half is
gone on three seeds, feeders do not pay a body even when both forms are needed, and the mechanism is rejected without a run from founders.

**The hand test of `sugar` was void** (`hand/sugar-summit.txt`, log row 19). The half given feeder daughters was gone on four of four seeds, but so was
the control: with nothing given the dishes fell to 0, 0, 163 and 12 outer cells. A dish grown without the rule wakes with no sugar anywhere and, with copy
errors off, cannot make feeders it does not have. The stop rule should have said "and the control lives". It is not counted as a rejection.

**Prediction for the screen from founders** (`COPY_WORLD` + `sugar` 0.25, 0.5, 0.75, seeds 1 to 4, read at 240,000 and 360,000). Kept if at one setting
the level 6 value is 5% or more in both readings on three seeds, with bodies of two main jobs on those seeds. Rejected if light catchers carry the feed
points themselves (one cell meets both needs alone) and bodies of two main jobs stay low, or if the dishes do not grow.

**Mechanism 4, rejected from founders** (`mech4-sugar-screen.jsonl`, `mech4-sugar-makeup.txt`, log row 20). The level 6 value is 0.0 on all 12 runs at
both readings. Two dishes are empty (`sugar` 0.75, seeds 2 and 3). Nine hold 89 to 173 outer cells (about 500 without the rule), nearly all single: 0 to 2%
joined, no inherited inner cell. One (`sugar` 0.25, seed 4) holds 373 with 69% joined, but its largest body is 4 cells and 369 of the 373 mainly catch
light. Feeding is the main job of 0 to 6 cells a dish. Matter residual 0. Needing two forms of matter did not make two kinds of cell; it made the world
smaller. How the light catchers get their plain matter was not measured. The rule is out of the kernel; its patch is `runs/softroam/eukaryote/climb4/sugar.patch`.

## Mechanism 5: near cells share the light (`shade`)

Every job pays in one kind of matter, so jobs stand in for each other, and a body of four light catchers is as good as any other body. What would make
the best split differ inside a body is that the cells of one body compete with each other more than with strangers. Today they do not: the cells of a body
sit about one tile apart and light is shared only within a tile (and `jobLightTile` is 64 here, so not even there). With `shade`, light is shared over a
cell's tile and the eight around it: the asks there are scaled down together once they pass `shade`. It reads where a cell is only to find what surrounds
it; it does not read joining, holding or jobs. A lone cell is untouched. A body of light catchers shades itself; a neighbour that feeds or recovers does not.

If this works completely, you will see bodies of two colours: green light catchers spaced apart with amber or rose cells between them, each with inner cells.

**Hand test, written before the run.** The score's dishes (`c4s-world-s1..4`) woken with `shade` 2.5 and 5, copy errors off, 40,000 steps. Half the
bodies keep daughters of a second kind (feeders; or the light-for-recovery swap), the other half differ in nothing. The control (`--give same`) must live:
its outer count is printed first, and a setting whose control falls under 150 outer cells on any seed says nothing. Passed, and so earns a run from
founders, if at one setting the given half holds more than 60% of the outer cells at the end on three seeds and the level 6 value is over 5% on three.
Failed (and then this is the third rejection in a row) if with a living control the given half is under 50% on three seeds at both settings.

**Hand test of `shade`** (`hand/shade-summit.txt`, `hand/shade-summit-2.txt`; five settings, matter residual 0 in all 60 runs). It did not pass at any
setting. At 2.5 and 5 the control fell under 150 outer cells on seed 1 (and 4), so by the rule those two say nothing; the same control lives without the
rule and at `shade` 64 (seed 1: 508 to 576-616 outer cells, inner cells kept), so the fall is the rule's strength, not the harness. At 2.5, 5 and 10
the half given the light-for-recovery swap takes 66 to 100% of outer cells on every seed, but those dishes hold no bodies of 4 or more that count and
almost no inherited inner cell: level 6 value 0. At 20 and 40 the inner cells live (inherited 9 to 27%) and the given half is under 50% on three or
four seeds in both arms. The half given feeder daughters ends at 0 to 45%, mostly 0. Where the shade bites, two kinds pay and the inner cells go; where
the inner cells live, two kinds do not pay. The fail clause as I wrote it ("under 50% on three seeds at both settings") is not met to the letter, since
the swap wins at 10, so the rule gets its run from founders at 10, 15 and 20 before a verdict. Kept if the level 6 value is 5% or more in both readings
on three seeds at one setting; otherwise rejected.

**Mechanism 5, rejected from founders** (`mech5-shade-screen.jsonl`, `mech5-shade-makeup.txt`, log rows 21 and 22). At `shade` 10, 15 and 20 the level 6
value is 0.0 on all 12 runs at 240,000 and 0.0 to 0.4 at 360,000. The world changed a great deal: 11 of 12 dishes hold 897 to 1,144 outer cells (about
500 without the rule), 86 to 93% of them joined, bodies up to 14 cells. But those bodies are of one main job (mixed 1 to 4%; light is the main job of
559 to 1,024 cells, recovery of 37 to 330, feeding of 2 to 7), and inherited inner cells are 0 to 44 cells a dish. Matter residual 0. Sharing the light
made more and larger bodies and neither two kinds of cell in a body nor cells inside cells. The rule is out of the kernel; its patch is
`runs/softroam/eukaryote/climb4/shade.patch`. This is the third mechanism rejected in a row since `rolesCopy` was kept: the climb ends stalled.

**Corrections after the fact-check of this record (Codex, 26 December).** The paragraphs above overstate in places; the files are right where they differ.
- "One trade fills one place" and "a second place needs a second good" are my reading, not a result: `wasteReach` 0.5 on seed 3 held inherited inner
  cells and a level 6 value over 5% at both readings. What the screens show is that no tested setting did so on three of four seeds.
- `sugar` hand test: the control counts 0, 0, 163 and 12 are at 0.5 only; 0.25 had no control. The test did not show why the controls fell.
- `shade` hand test: at the end the control was under 150 on seeds 1 and 4 at 2.5 and on seed 1 at 5. The control runs without the rule and at 64 were
  printed in the session and are not in the named files. At 10 the swap dishes did hold bodies of 4 or more (none that count for the score) and 4.2 and
  5.2% of outer cells with an inherited inner cell on seeds 1 and 3. At 20 and 40 inherited was 3.5 to 26.5%, the swap half reached 77% on seed 1 at 20,
  and four runs passed 5% on the level 6 value. So "where the shade bites the inner cells go" is a tendency across settings, not a rule without exception.
- `shade` from founders: "0 to 44" counts outer cells with an inherited inner cell; the twelfth dish held 328 outer cells, 81% joined.
- That `jobLightTile` 64 never binds, and that bodies of any make-up do equally well without these rules, were not measured.
