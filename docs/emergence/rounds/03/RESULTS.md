# Round 3 · Gape · results

[Plan, written first](PLAN.md) · [All tables](tables.md) · [Journal](../../JOURNAL.md) · [Open the tank](http://127.0.0.1:5391/gape/) · Reviews: [science](review-science.md) · [code](review-code.md) · [eyes](review-eyes.md)

**From identical founders, all twelve tanks came to hold two inherited forms: a small body that sips particles and a large one that swallows the small ones whole. Every criterion written before the panel was met. Three things limit what that means.** First, the two forms sit where my own rule puts them: the line between them is the slip ratio times the particle size, both of which I chose, and with a ratio of 3 the lower bound never acted at all. Second, several of the criteria were easy to meet once a body can be food, and what each form eats is the rule restated. Third, run on to day 400, two of the twelve tanks died out completely: the sippers were eaten out and the gulpers starved. In the other ten the gulpers were still growing. This is not a settled coexistence, and I do not report it as one.

What I count as emerged is narrower than the headline: a lineage crosses an authored line, stays across it and breeds true, and the middle empties, in twelve tanks of twelve against one of twelve without the lower bound.

The panel ran from commit `db75770f` on seeds 301 to 312 (Lime reference: 321 to 332), which nothing had run. No job failed. No tank died out within the panel's 200 days.

## What happened in every tank

- Founders were 160 identical bodies: adult size 16, mouth 11 sixteenths of the body's width, feeding gape 26. A particle is 16 wide and slips from any mouth wider than 32.
- **A body swallowed another body within the first day in every tank.** The first body whose grown mouth is too wide for particles (a gulper) was born between day 4 and day 23. By day 10 the median tank held about 50 of them among 243 bodies.
- **The first gulpers were marginal ones**, with a feeding gape of 33 to 40. They sip while small and swallow bodies when grown: over days 150 to 200 half of what they ate, by matter, was bodies. Clear gulpers (over 40) first appeared between day 49 and day 159 and replaced them. Median tank: 71 sippers, 39 marginal and 20 clear at day 100; 59.5, 4 and 55 at day 130; 51, 2 and 58 at day 200.
- **At day 200 the gape distribution has two humps and a gap.** Pooled over the twelve tanks, 609 bodies have a feeding gape of 21 to 31, 677 have 41 to 47, 26 lie between, and none at all lies from 34 to 38. In `no-slip` the same count gives one hump: 1,004 of 1,348 bodies lie from 33 to 40. This gap is the real evidence for two forms. The criterion I wrote ("two humps") only compares two head counts.
- **Both forms were present on every day from 150 to 200 in all twelve tanks.** The fewest sippers on any of those days was 18 to 41 by tank, the fewest gulpers 36 to 51. At day 200: 27 to 67 sippers, 0 to 7 marginal gulpers, 36 to 69 clear gulpers.
- **Each breeds true.** Over days 150 to 200, 93% to 100% of gulper births had a gulper parent, and all but 4 of 33,347 sipper births had a sipper parent.
- **Clear gulpers live on bodies**: 91% of what they ate, by matter. They swallowed 30,433 sippers, 828 marginal gulpers and 8,324 of their own kind. Sippers took 1.4 million particles and 253 bodies (0.1% by matter).
- **Sippers die by being eaten** (33,470 eaten, 18 starved). Clear gulpers die mostly by being eaten by other gulpers (8,409 eaten, 616 starved).
- **The two forms sit at different heights.** At day 200, 665 of 677 clear gulpers were in the top seventh of the water, with 244 of 609 sippers. Of 43,224 swallows over days 150 to 200, 40,336 happened there.
- Lives are short: a median of 160 generations in 200 days.

## Against the plan

| Criterion | Asked for | Found | |
|---|---|---|---|
| Two forms arise and persist | At least 10 of each on every day 150 to 200, in 8 of 12 `gape` seeds | 12 of 12 | Met |
| Not mutation alone | Gulpers above the most seen in any `no-prey` tank (6), in 8 of 12 | 12 of 12 | Met, a low bar |
| Each breeds true | 90% of births of each type from that type, in 8 of 12 | 12 of 12 | Met, a low bar |
| Two humps, not one cloud | At least 10 clear gulpers and fewer marginal than clear at day 200, in 8 of 12 | 12 of 12 | Met; the gap is the better evidence |
| The lower bound is why | `no-slip` meets forms and humps together in at least four fewer seeds | 1 of 12, against 12 | Met |
| Each recovers when rare | At least six tanks tested, two thirds pass both ways | 12 tested, 12 pass. 35 of 36 replicates in each direction | Met; mostly what the rule supplies |
| A response no rule states | Sipper adult size on one side of the `no-prey` median (16) in 10 of 12 | Larger in 12 of 12 (20 to 28) | Met as written; **shows less than its name** |
| A check on me | Two forms in 0 of 12 `clone` seeds | 0 of 12 | Met |
| Failure conditions | Three | None triggered | |
| The Lime reference | One of two written sentences | Neither applies | **Unclear** |
| The wildcard's premise (an ordered trait cannot give two protected types) | A written sentence | Reads "wrong for a trait with a window" | **Undecided**: the sentence leans on recovery, and the forms did not last |

**How hard these bars were.** The science reviewer went through them one at a time, and I agree with each point.

- *Not mutation alone* compares against `no-prey`, where a gulper has nothing to eat and starves. Any tank where bodies are food and mouths vary clears a bar of 6 (`clone`, where nothing varies, does not).
- *Breeds true* follows from the arithmetic of mutation. A child differs from its parent by one step at most in each inherited number (more than one number can move in a birth), and sippers sit several steps below the line. The count says a line is rarely crossed in one birth. It says nothing about selection.
- *Two humps* compares two counts. The gap in the distribution, which I did not write a criterion for, is what shows two forms.
- *Recovery* is mostly release. Eight gulpers among fifty sippers are surrounded by food, and eight sippers freed of most of their hunters boom: sippers go from 609 to 1,552 in one day when gulpers are removed (check 2). The plan said a gulper recovering among plentiful prey is "close to predator and prey by construction", and that is what the test found. The sham kills both types at random, so it controls for how crowded the tank is, not for which type is the rare one. Both forms go from 8 back to about 50 within ten days (median line at day 10: 48 for sippers, 53.5 for gulpers). That is a fast rebound over 60 days and no more than that.
- *A response no rule states* does not show a response to being hunted. Sippers in `gape` are larger than in `no-prey` in every tank, but hunted sippers are also few (51 a tank against 261), so each gets more food, and that alone could favour a larger adult size. Sippers also swallow smaller sippers, though rarely (0.1% of their food).

Short-term rebound did not protect the tanks either. One sham fork (seed 311) lost every body within 50 days, and two of twelve panel tanks did the same by day 400 (check 1).

## The two forms

| | Sipper | Clear gulper |
|---|---|---|
| Read from | Feeding gape at most 32 | Feeding gape over 40 |
| Adult size, day 200 | 20 to 28 by tank (median 24) | 46 to 60 (median 53) |
| Mouth, sixteenths of width | Mostly 8 to 11 (median 10) | 12, the widest allowed |
| Feeding gape | 21 to 31 | 41 to 47 |
| Food by matter, days 150 to 200 | 99.9% particles | 91% bodies |
| Dies by | Being eaten (33,470 of 33,488) | Being eaten by gulpers (8,409 of 9,025) |
| Where | Spread through the water; 40% in the top seventh | 98% in the top seventh |
| When rare (8 left) | Back to about 48 in ten days | Back to about 53 in ten days |

A gulper with the widest mouth can take a particle only while it holds 20 units of oil or fewer. A child of a parent whose adult size is 42 or more is born above that, so from birth it cannot sip unless it first starves down. (A narrower mouth share moves these numbers, and a child whose own adult size mutated up to 42 can still start at 20.) The particles clear gulpers did take (46,635, under a tenth of their food) fit that.

## Found afterwards

None of this was planned and none of it is a criterion. The scripts ([posthoc.ts](posthoc.ts), [posthoc2.ts](posthoc2.ts)) rebuild the panel's own tanks and check each against the panel's hash before doing anything. Where a job reruns a panel fork it checks that fork's hash at day 60, which ties the end state and not the counts my script took on the way; forks that have no twin in the panel (every fork with mutation off, and every sham in these scripts) have only their parent tank checked. Each script was committed before its results existed. What would count as broken was written down before the first was read ([note](checks/posthoc-broken.txt)): either type reaching zero or a tank dying out, and sizes still climbing at day 400. The small scripts that checked these files against the panel and recounted the numbers on this page that [tables.md](tables.md) does not carry are kept as they ran in [checks/](checks/).

**1. Run on to day 400, two of twelve tanks died out, and the gulpers never stopped growing.** ([posthoc.jsonl](posthoc.jsonl), job `long`.)

- Seed 312 had 30 sippers and 58 gulpers at day 275, no sippers and 55 gulpers at day 300, and no body at all from day 322. Seed 305 had 18 sippers and 55 gulpers at day 325 and no body from day 341.
- The other ten tanks held both forms at every census to day 400, but not comfortably: the fewest sippers on any day was 4 in one tank and 5 in another (12 to 28 in the other eight). Gulpers never fell below 22.
- Marginal gulpers disappeared: the median tank had none from day 250.
- **Gulper adult size rose in all twelve tanks**, from 46 to 60 at day 200 to 62 to 76 at the last census. Median: 53 at day 200, 60 at day 250, 62 at day 300, 67 at day 350, 69.5 at day 400.
- **Sipper adult size rose in eight of the ten tanks that lasted**, stayed at 26 in one and fell from 24 to 18 in one. Median: 24, 24, 26, 30, 31.5. The sippers' mouth share fell from 10 sixteenths to 8.5.

What the geometry allows, as arithmetic and not as a finding: a gulper with the widest mouth and adult size 46 can swallow a body of up to 19 units of oil; at 62, up to 25; at 70, up to 28; at 76, up to 32. A sipper with adult size 24 is born at 12 units and divides at 24, so near its full size it is too big for a gulper of 46. And a larger body must have a narrower mouth share to keep taking particles (a share of 11 sixteenths stops admitting a particle above 26 units of oil, 10 above 36, 9 above 50), so the sippers' falling mouth share is what any larger sipper needs and is not a second response.

**I had called this a size race. That is a story told from two trends, and the reviews were right to say so.** At least three other things could move the sizes, and nothing here separates them:

1. Gulpers eat gulpers (8,324 swallows in 50 days). That alone favours a larger gulper, with no sipper involved.
2. Thinned sippers each get more food, which could favour a larger adult size with nothing to escape from.
3. The sipper trend is not uniform: one tank went the other way.

The plan predicted that sippers would "answer by growing" and that "a predator that cannot fall back on particles may also eat its prey down and starve". The second happened. The first is not shown.

**2. Where sippers sit depends on gulpers being there.** ([posthoc.jsonl](posthoc.jsonl), job `calm`.) At day 200, in a copy of each tank with mutation off, every gulper died where it was. An untouched copy with mutation off ran beside it.

- Within one day the share of sippers in the top seventh of the water went from 40% to 82%, pooled, and it was 79% at day 20. In the untouched copies it stayed between 39% and 58%. It was higher with gulpers gone in 12 of 12 tanks at days 2, 5, 10 and 20.
- That is about where sippers sit when nothing hunts them: 85% in the top seventh in `no-prey`.
- Sippers went from 609 to 1,552 in a day and 2,356 at day 20, against 583 in the untouched copies. With gulpers present there are about a quarter as many sippers as without.

There is no inherited number for depth in this world, so a body's height can only follow from its size, its pace and where it is eaten. This check shows the sippers' lower position goes away when the gulpers do. It does not isolate the cause. The dead gulpers' oil became scraps at the surface, which draws sippers up and feeds them, and that confounds the first days. Twenty days is some sixteen generations, so which sipper variants are common could also have shifted with mutation off. And it is one snapshot, taken at day 200.

**3. Lime's bony type recovers with mutation off when the dead are left where they were.** ([posthoc.jsonl](posthoc.jsonl), job `limeoff`.) I had wondered whether Lime passed this round's test only because mutation was on and the rare line could change its recipe. With mutation off the bony line went from 8 to between 40 and 54 bodies in 36 of 36 forks, and with mutation on its recipe barely moved (the line's median bone called for was 3 or 4 at day 60 in every fork). The job reproduced the end state of all 36 panel forks by hash first.

**4. Copies with mutation off all lasted to day 400. By the sentence I wrote first, this cannot say why tanks end.** ([posthoc2.jsonl](posthoc2.jsonl), job `still`.) Each tank was copied at day 200, once with mutation off and once with it on, on the same new stream of chance, and run to day 400. Written before it ran: if none of twelve without mutation dies out and several with it do, the growth in size is what ends the tanks; in between is "cannot say".

- **Mutation off: 0 of 12 lost either form on any day.** The fewest sippers on any day was 14 to 39 by tank. Sizes shifted a little in the first 25 days as existing variants sorted (in one tank the median gulper went from 60 to 64) and then moved little (that tank's median read 64, 62, 64 over the later censuses).
- **Mutation on: 3 of 12 copies lost every sipper** (days 284, 344 and 389). One was empty from day 335. The other two had 1 and 4 gulpers left at day 400.
- Once the last sipper is gone the gulpers go quickly: from about 55 to under 10 within ten days, with a last few lingering.
- Seed 305 lost its sippers in the original (empty by day 341) and in its copy (day 344). Seeds 304 and 311 did so only in the copy, seed 312 only in the original.

One copy died out, which is not "several", so the reading is **cannot say**, and it stands. Three against none in twelve pairs is one chance in four of arising with no real difference (a two-sided sign test on the three pairs that differ). An original and its copy share 200 days of history, so the two originals cannot be added to the three copies as if they were five separate tanks. And switching mutation off stops everything that changes, not only size: no new gulpers are made from sippers, and no misfit mouths are born to starve. So even a clear difference would not have pointed at size. What the check does show is narrower: a tank frozen as it was at day 200 lasted another 200 days in twelve cases of twelve.

Sippers swing hard from day to day in every `gape` tank, with or without mutation (between 15 and 81 within four days in a copy that lasted, 3 and 81 on successive days before one that did not).

**5. Round 2's cull, used again on Lime.** ([posthoc2.jsonl](posthoc2.jsonl), job `limecull`; with check 3.) Bony type made rare (8 left), 12 Lime tanks on this round's seeds, 3 replicates each, 60 days, scored by this round's rule. This is round 2's instrument for removing bodies. It is not a replay of round 2's test, which matched its shams by head count, marked both lines and scored recovery by a different rule.

| Where the dead bodies' bone went | Mutation on | Mutation off |
|---|---|---|
| Left where they died (oil too) | 12 of 12 tanks (panel) | 12 of 12 (check 3) |
| Moved to the sand, oil left in place | 11 of 12 (panel) | **3 of 12** |
| Round 2's cull: bone to the sand, oil to the sediment | 12 of 12, against a sham run with mutation off; no sham with mutation on was run | **3 of 12** |

- With mutation off and the bone moved, the 36 forks went three ways: the line stuck at 6 to 12 bodies while the boneless type rose to between 140 and 319 (17 forks with the oil left, 16 with it moved); the line grew to 110 or more and the boneless type was gone (8 and 9); or both lived and the line reached 31 to 55 (11 and 11). These are the three outcomes round 2 described.
- The totals are the same wherever the oil goes. Fork by fork they are not: 10 of the 36 pairs end in a different one of the three outcomes. So the oil's place does not change how often the line recovers, and these runs cannot say it changes nothing.
- With mutation on, no fork stalled and none lost the boneless type, wherever the bone went.
- I did not measure why. New bony bodies born from boneless parents were alive at day 60 in most forks with mutation on (up to 43 of them), and one reading is that they bring lime back up to the survivors. That is a guess.

What this is worth. In the panel the rarity rule passed everywhere it was run, so the panel alone could not show it is able to fail. Here it fails in 9 of 12 tanks, under a condition Gape never ran (mutation off, a scarce element carried away). So the rule can fail somewhere. That does not show it can tell cases apart in Gape, where nothing is carried away and a rare gulper sits among its food. For Lime: in round 2 I wrote that "a fairer cull would not turn these forks into passes". On these seeds, by this round's rule, with the bone left in place, 36 of 36 forks pass with mutation off. That is a look made afterwards with a different rule on different seeds, and the plan's own sentence about Lime still reads "unclear", because it expected the bone-on-sand arm to fail with mutation on and it did not. Round 2's files and verdict are left as they were. The journal carries a dated note.

**6. Forks that were not meant to test anything showed the collapse first.** In one sham fork of seed 311 (random deaths left 6 sippers and 18 gulpers) both forms were back above 50 by day 30; at day 40 there were no sippers and 4 gulpers, and at day 50 nothing. A second sham on the same seed ended at day 60 with 2 sippers beside 63 gulpers. These are 2 of 144 forks. Seed 311 was also the panel tank with the fewest sippers at day 200 (27).

**What I think is going on**, as a hypothesis for the next round and not a result. The lower bound does what the plan hoped: a mouth too wide for particles is forced to live on bodies, so the large form cannot also be the small one, and the middle is empty because a middling mouth loses particles before it can reliably swallow bodies. That much is close to restating the rule. What the rule does not state is what happens next. The gulper has no other food, the sipper has nowhere to go, and nothing in this world lets either of them do anything else. A sipper cannot hide, a gulper cannot switch, and there is one size of particle. So in some tanks the hunters take the last of the prey. More kinds of bodies would need more than one way to be out of reach.

## What the controls say

- **`no-slip` (a mouth takes anything no wider than itself):** one cloud of wide mouths that eat everything, as predicted. Two forms in 3 of 12 tanks, two humps in 2, both in 1. Bodies there get 12% of their food from other bodies, pooled (14% and 21% for the two wide-mouthed classes), and keep taking particles. The cloud settles at 33 to 40, which is just past the line at 32. So the lower bound does not create a new place for mouths to go: it cuts in two a cloud that goes there anyway.
- **`slip-3` (the ratio I chose, changed):** in 12 of 12 tanks no body that ever lived had a feeding gape over 48, the width a particle slips from at ratio 3 (widest: 39 to 43). So the lower bound never acted, and every one of those tanks is identical to its `no-slip` twin in daily census, births, deaths and listed genomes. This arm therefore says nothing about a second working setting. **The result holds at one point in a space of two constants I chose, and at that point the line lies where mouths go anyway.** At ratio 2 the line (32) is a few steps from the founders (26). At ratio 3 it is out of reach in 200 days.
- **`no-prey` (a body is never food):** 236 to 299 sippers, adult size 14 to 18 by tank (median 16, as the founders), and at most 6 gulpers in any tank on any day 150 to 200, which starve.
- **`clone` (mutation off):** 285 to 367 identical bodies. Clones do swallow smaller clones (6% of their food), so a body's stage of growth alone gives some eating of bodies and no second form.

## Through the glass

Frames from panel seed 305 at [days 1, 50, 100 and 200](../../evidence/r03-gape/), plain and with the inherited-mouth ring, and a [short film](../../evidence/r03-gape/gape-305-day200.webm).

At day 200 the frame splits cleanly without any overlay: a row of large red bodies under the surface, and smaller yellow-green bodies working the bloom plumes below. The ring frame agrees almost body for body. The visual reviewer could tell the two forms apart without the ring, as the plan asked, and then took apart what carries that:

- **Colour** is the strongest cue, and it shows diet. A gulper must eat bodies, so red mostly repeats my rule.
- **Height** is the next. The row at the surface is my buoyancy and my steering rule, and the sippers' lower place goes away when the gulpers do (check 2).
- **Size** is the only cue that is an inherited form, and it is modest: red bodies are about 1.3 to 1.5 times as long.

So the most striking picture in the round, a line of hunters waiting under the surface, is mostly authored. It reads as an ambush the bodies evolved, and it is not one.

**The end of a tank is on screen too**, because the visual reviewer pointed out that the frames stopped at day 200 and hid the round's main caution. Seed 305: [day 300](../../evidence/r03-gape/gape-305-day300.jpg), [326](../../evidence/r03-gape/gape-305-day326.jpg), [332](../../evidence/r03-gape/gape-305-day332.jpg), [336](../../evidence/r03-gape/gape-305-day336.jpg), [343](../../evidence/r03-gape/gape-305-day343.jpg). At day 332 no sipper is left in view: a row of gulpers hangs under a tank filling with bloom that none of them can eat. At day 336 the row is thinner and its bodies smaller. At day 343 there are plants and drifting particles and nobody.

![Day 332, seed 305: gulpers with nothing left to swallow](../../evidence/r03-gape/gape-305-day332.jpg)

Two frames I had chosen badly are fixed. The `no-slip` frame from seed 305 shows the one tank of twelve that met both criteria there; a typical one is [seed 301](../../evidence/r03-gape/no-slip-301-day200-mouths.jpg). And a swallowed body used to be drawn as a disc at the eater's mouth, which read as a large particle; it is now drawn as a small body going in ([frame](../../evidence/r03-gape/look-follow.jpg)). The seed-305 frames for days 1 to 200, every frame on seed 2 except the `look-` ones, and both films were taken before that change and still show the disc. The `look-` frames the visual reviewer saw were taken again afterwards, so the ones in the folder are not the ones reviewed.

## What emerged, what is supplied, what failed

- **Emerged** (no rule states it, and the control without the mechanism does not show it):
  - An empty middle, and two lineages that breed true on either side of an authored line, in twelve tanks of twelve, against one of twelve in `no-slip` that met both census criteria. Where the line falls is supplied. That lineages cross it and come to hold the far side (in four tanks the first gulpers died out and the line was crossed again), and that the middle empties, is not. Continuous descent from one crossing was not measured, and this holds at the one setting tried.
  - The order of events: marginal gulpers within 23 days, clear gulpers replacing them around day 100 to 130.
  - A hunter that from birth cannot eat anything else, once its adult size passes 42.
- **Supplied:**
  - What each form eats. A body is food for any mouth it fits, so "the large form eats the small form" is my rule.
  - Where the line falls: the slip ratio and the one particle size.
  - That a rare hunter rebounds among plentiful prey, and rare prey among few hunters.
  - That gulpers gather at the surface. A body closes on the nearest thing it can swallow within one water cell, follows the smell of particles only if it can take one, and otherwise wanders; a grown gulper smells nothing and its oil floats it up.
  - Also: the three-quarter cap on the mouth; width as the cube root of oil; a whole swallow; no bone, so nothing is heavy; leaves that cannot be bitten; one-step mutation at 1 in 16; the plants and the water.
- **Failed, or not shown:**
  - Lasting coexistence. Two of twelve tanks were empty by day 400 and none had settled.
  - Robustness to the slip ratio. Nothing happened at ratio 3.
  - An evolved response to being hunted.
  - That the rarity test discriminates in this world.
  - The Lime reference, which reads "unclear" by the sentence I wrote for it.
  - Gate 3 of development, as worded: 940 of 33,000 feeding states are decided by rounding, and I kept the whole-number geometry and said so in the plan.
  - More than two forms. Nothing in the tanks suggests a third.

## What the reviews changed

Three reviewers read the draft independently ([science](review-science.md), [code](review-code.md), [eyes](review-eyes.md)). All three accepted that two forms arose and that the cautions were not overdone. Each found the draft too confident somewhere.

- **Science** showed that four of my criteria were low bars and that recovery is mostly what the fit rule supplies; that section is now in "Against the plan". It called the size race "a story told from two trends" and named three alternatives I had not ruled out. The draft's first paragraph said "a hunter and its prey in a size race"; it no longer does. It held me to my own pre-written reading of check 4 ("cannot say"), where the draft had said the result "leans plainly" towards size, and pointed out that originals and copies are not independent and that mutation off stops more than size. It said check 5 shows the rarity rule can fail only under a condition Gape never ran. All taken as written.
- **Code** found no leak in the swallow path and reproduced the post hoc counts. It found that check 5 was described as a replay of round 2 when it uses round 2's cull with this round's scoring, that its mutation-on arm had no sham of its own, and that 10 of 36 paired forks change outcome with the oil's place; the text and table now say all three. It caught a wrong sentence of mine, that with mutation off sizes "stayed where they were, as they must": existing variants still sort. It pointed out that one tank's sippers shrank, that a fork's hash ties its end state only, and that check 2 cannot rule out a shift among existing variants. In the page it found the ring's legend and two field notes said "outgrows particles" under the rule where nothing slips; those now say what is true there. Left as they are, since the world is frozen: fresh scraps add to the smell bodies follow a few ticks before they can be eaten, and there is no test that feeds made-up fork tracks to the recovery rule.
- **Eyes** found that the control frame I had chosen for `no-slip` was the one tank of twelve that met both criteria, the least typical there is; a typical one (seed 301) is now beside it. It asked for the collapse to be on screen next to the day-200 frame, which it now is, and showed that a swallowed body was drawn as a disc and read as a large particle; it is now drawn as a small body going in tail last. It also noticed that clones stack on top of one another at the surface. They do: bodies here have a width for their mouths and take up no room. That is a limit of this world and is listed below.

## Against my prediction

I gave one chance in three that `gape` would meet "two forms", "not mutation alone" and "two humps" together in 8 of 12 tanks. It met them in 12 of 12, and the review has since shown two of those three were low bars. I expected "the easy outcome", one cloud across the line; that is what `no-slip` did and `gape` did not. I expected marginal gulpers within 100 days (yes, within 23), sippers to answer by growing (they are larger; that it is an answer is not shown), both types to recover from rarity if the forms separated (yes), and one cloud in `no-slip` (yes: two forms and two humps together in only 1 of 12). I wrote that a predator with no fallback "may also eat its prey down and starve". That happened, but after the panel's 200 days, where my criteria could not see it. A 200-day window was too short for this world, and I should have made the day-400 run part of the plan after round 1 taught the same lesson.

## Limits

- **One authored setting.** Two forms at slip ratio 2 with particles of size 16, nothing at ratio 3. I have not run other particle sizes, a mix of sizes, or ratios between.
- **Persistence is not shown.** 12 of 12 to day 200 by plan; 10 of 12 to day 400, looked at afterwards. Gulpers were larger at the last census than at day 200 in all twelve tanks, and still rising at the last step in five.
- **Why tanks end is not known.** The check written to ask reads "cannot say".
- **The size trends are descriptions.** No intervention shows what drives either.
- **The rarity test was run in Gape with mutation on only**, and it measures a rebound the rule largely supplies.
- **Hunter and prey are counted, and one direction was looked at by removal** (check 2: about four times as many sippers without gulpers, confounded in its first days). The other direction is not tested: no check removes sippers and watches gulpers. The emptied tanks suggest the answer.
- **The types are read from two inherited numbers at fixed lines I chose** (32 and 40). The gap in the distribution does not depend on those lines; the head counts do.
- **Bodies take up no room.** A body has a width for what its mouth can take and for being swallowed, and none for where it can be. Bodies overlap freely, and identical ones stack.
- **Most of the action is in one layer.** With nothing heavy in this world, 93% of swallows happen in the top seventh of the water.
- **Post hoc checks are post hoc.** Each was committed before its results and tied to the panel by hash, but I chose them after seeing the panel, and the reviews found two of the five carried more weight in my draft than they can bear.
