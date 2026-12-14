# Round 3 · Gape · results

[Plan, written first](PLAN.md) · [All tables](tables.md) · [Journal](../../JOURNAL.md) · [Open the tank](http://127.0.0.1:5391/gape/) · Reviews: [science](review-science.md) · [code](review-code.md) · [eyes](review-eyes.md)

**From identical founders, all twelve tanks came to hold two inherited forms: a small body that sips particles and a large one that swallows the small ones whole. Every criterion written before the panel was met. Two things found afterwards limit what that means.** First, the two forms sit where my own rule puts them: the line between them is the slip ratio times the particle size, both of which I chose, and with a ratio of 3 the lower bound never acted at all. Second, run on to day 400, two of the twelve tanks died out completely, and in the other ten both forms were still growing in size. Copies of the same tanks with mutation switched off at day 200 all lasted. So this is a hunter and its prey in a size race that sometimes ends in collapse. It is not a settled coexistence, and I do not report it as one.

The panel ran from commit `db75770f` on seeds 301 to 312 (Lime reference: 321 to 332), which nothing had run. No job failed. No tank died out within the panel's 200 days.

## What happened in every tank

- Founders were 160 identical bodies: adult size 16, mouth 11 sixteenths of the body's width, feeding gape 26. A particle is 16 wide and slips from any mouth wider than 32.
- **A body swallowed another body within the first day in every tank.** The first body whose grown mouth is too wide for particles (a gulper) was born between day 4 and day 23. By day 10 the median tank held about 50 of them among 243 bodies.
- **The first gulpers were marginal ones**, with a feeding gape of 33 to 40. They sip while small and swallow bodies when grown: over days 150 to 200 half of what they ate, by matter, was bodies. Clear gulpers (over 40) first appeared between day 49 and day 159 and replaced them. Median tank: 71 sippers, 39 marginal and 20 clear at day 100; 59.5, 4 and 55 at day 130; 51, 2 and 58 at day 200.
- **At day 200 the gape distribution has two humps and a gap.** Pooled over the twelve tanks, 609 bodies have a feeding gape of 21 to 31, 677 have 41 to 47, 26 lie between, and none at all lies from 34 to 38. In `no-slip` the same count gives one hump: 1,004 of 1,348 bodies lie from 33 to 40.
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
| Not mutation alone | Gulpers above the most seen in any `no-prey` tank (6), in 8 of 12 | 12 of 12 | Met |
| Each breeds true | 90% of births of each type from that type, in 8 of 12 | 12 of 12 | Met |
| Two humps, not one cloud | At least 10 clear gulpers and fewer marginal than clear at day 200, in 8 of 12 | 12 of 12 | Met |
| The lower bound is why | `no-slip` meets forms and humps together in at least four fewer seeds | 1 of 12, against 12 | Met |
| Each recovers when rare | At least six tanks tested, two thirds pass both ways | 12 tested, 12 pass. 35 of 36 replicates in each direction | Met, **with a caution below** |
| A response no rule states | Sipper adult size on one side of the `no-prey` median (16) in 10 of 12 | Larger in 12 of 12 (20 to 28) | Met as written, **but see below** |
| A check on me | Two forms in 0 of 12 `clone` seeds | 0 of 12 | Met |
| Failure conditions | Three | None triggered | |
| The Lime reference | One of two written sentences | Neither applies | **Unclear** |

Three notes, none of which changes the table.

- **In the panel the rarity test passed everywhere it was run, so the panel alone could not say whether it is able to fail.** Both forms go from 8 bodies back to about 50 within ten days (median line at day 10: 48 for sippers, 53.5 for gulpers), against shams in which the same type mostly grows 1 to 2.5 times. But the Lime reference beside it also passed in every direction: bony 12 of 12 with bone left in place, 11 of 12 with bone moved to the sand, boneless 12 of 12. Round 2's version of the test had failed on Lime. Check 5 below settles this afterwards: the same rule fails in 9 of 12 Lime tanks when mutation is off and the bone is moved, so the test can tell cases apart. What it shows for Gape is a fast rebound over 60 days, and no more than that.
- **"A response no rule states" cannot tell being hunted from hunting.** Sippers swallow smaller sippers, and size helps any body that swallows bodies. `analyze.ts` says so beside the verdict, and the code review before the freeze made me withdraw a sharper test I had written. Check 1 below returns to it.
- **Short-term rebound did not protect the tanks.** One sham fork (seed 311) lost every body within 50 days, and two of twelve panel tanks did the same by day 400. See check 1.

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

A gulper with the widest mouth can take a particle only while it holds 20 units of oil or fewer. One with an adult size of 42 or more is born above that, so from birth it cannot sip unless it first starves down. The particles clear gulpers did take (46,635, a tenth of their food) fit that.

## Found afterwards

None of this was planned and none of it is a criterion. The scripts ([posthoc.ts](posthoc.ts), [posthoc2.ts](posthoc2.ts)) rebuild the panel's own tanks and check each against the panel's hash before doing anything; where a job reruns a panel fork it checks that hash too. Each script was committed before its results existed, and what would count as broken was written down before the first was read: either type reaching zero or a tank dying out, and sizes still climbing at day 400.

**1. Run on to day 400, two of twelve tanks died out, and sizes never settled.** ([posthoc.jsonl](posthoc.jsonl), job `long`.)

- Seed 312 had 30 sippers and 58 gulpers at day 275, no sippers and 55 gulpers at day 300, and no body at all from day 322. Seed 305 had 18 sippers and 55 gulpers at day 325 and no body from day 341.
- The other ten tanks held both forms at every census to day 400, but not comfortably: the fewest sippers on any day was 4 in one tank and 5 in another (12 to 28 in the other eight). Gulpers never fell below 22.
- Marginal gulpers disappeared: the median tank had none from day 250.
- **Both forms kept growing.** Median gulper adult size: 53 at day 200, 60 at day 250, 62 at day 300, 67 at day 350, 69.5 at day 400. Median sipper adult size: 24, 24, 26, 30, 31.5. The sippers' mouth share fell from 10 sixteenths to 8.5.
- The geometry says why size matters to both. A gulper with the widest mouth and adult size 46 can swallow a body of up to 19 units of oil; at 62, up to 25; at 70, up to 28; at 76, up to 32. A sipper with adult size 24 is born at 12 units and divides at 24, so near its full size it is already too big for a gulper of 46. And a body that grows must narrow its mouth to keep taking particles: a share of 11 sixteenths stops admitting a particle above 26 units of oil, 10 above 36, 9 above 50.

So the picture is a race: sippers grow out of reach and narrow their mouths to keep feeding, gulpers grow to follow. I wrote in the plan that sippers would "answer by growing, so that their young no longer fit", and that "a predator that cannot fall back on particles may also eat its prey down and starve". Both are what the numbers look like. Neither is shown by an intervention: no check here removes the hunting and watches the sippers shrink, and check 4 asks only whether the tanks last when nothing can change.

**2. The sippers' place lower in the water is not inherited.** ([posthoc.jsonl](posthoc.jsonl), job `calm`.) At day 200, in a copy of each tank with mutation off, every gulper died where it was. An untouched copy with mutation off ran beside it.

- Within one day the share of sippers in the top seventh of the water went from 40% to 82%, pooled, and it was 79% at day 20. In the untouched copies it stayed between 39% and 58%. It was higher with gulpers gone in 12 of 12 tanks at days 2, 5, 10 and 20.
- That is the same place sippers hold where nothing hunts: 85% in the top seventh in `no-prey`.
- Sippers went from 609 to 1,552 in a day and 2,356 at day 20, against 583 in the untouched copies. Gulpers hold sippers at about a quarter of what the tank would otherwise carry.

The same sipper lines fill the surface as soon as gulpers are gone, so the layering is made by where bodies are eaten, together with the buoyancy and steering I wrote. It is not a habit the sippers evolved. One caution: the dead gulpers' oil became scraps at the surface, which by itself draws sippers up for a while. The matter in a tank is closed, so that is a move and not an addition, and it cannot explain day 20 or the `no-prey` arm. It could explain part of day 1.

**3. Lime's bony type recovers with mutation off when the dead are left where they were.** ([posthoc.jsonl](posthoc.jsonl), job `limeoff`.) I had wondered whether Lime passed this round's test only because mutation was on and the rare line could change its recipe. It did not need to: with mutation off the bony line went from 8 to 40 to 54 bodies in 36 of 36 forks, and with mutation on its recipe barely moved (the line's median bone called for was 3 or 4 at day 60 in every fork). The job reproduced all 36 panel forks by hash first.

**4. Copies with mutation off all lasted to day 400.** ([posthoc2.jsonl](posthoc2.jsonl), job `still`.) Each tank was copied at day 200, once with mutation off and once with it on, on the same new stream of chance, and run to day 400. Written before it ran: if none of twelve without mutation dies out and several with it do, the growth in size is what ends the tanks; in between is "cannot say".

- **Mutation off: 0 of 12 lost either form on any day.** The fewest sippers on any day was 14 to 39 by tank. Sizes stayed where they were, as they must.
- **Mutation on: 3 of 12 copies lost every sipper** (days 284, 344 and 389). One was empty from day 335. The other two had 1 and 4 gulpers left at day 400. In the nine others the sizes went on as in the originals (median gulper adult size 70 at day 400).
- Once the last sipper is gone the gulpers go quickly: from about 55 to under 10 within ten days, with a last few lingering.
- Seed 305 lost its sippers in the original (empty by day 341) and in its copy (day 344). Seeds 304 and 311 did so only in the copy, seed 312 only in the original.

Taking originals and copies together, 5 of 24 runs with mutation on lost their sippers and 0 of 12 with it off. By the sentence I wrote the strict count is one copy died out, which is not "several", so the written reading is "cannot say". I think it leans plainly towards the size race, and the numbers are too small to be sure. One thing it does not show: sippers swing hard from day to day in every `gape` tank, with or without mutation (between 15 and 81 within four days in a copy that lasted, 3 and 81 on successive days before one that did not). Whether the swings grow as sizes grow I could not tell from these runs.

**5. What made round 2's rarity test fail on Lime: the bone moved to the sand, and mutation off, together.** ([posthoc2.jsonl](posthoc2.jsonl), job `limecull`; with check 3.) Bony type made rare (8 left), 12 Lime tanks, 3 replicates each, 60 days, scored by this round's rule.

| Where the dead bodies' bone went | Mutation on | Mutation off |
|---|---|---|
| Left where they died (oil too) | 12 of 12 tanks (panel) | 12 of 12 (check 3) |
| Moved to the sand, oil left in place | 11 of 12 (panel) | **3 of 12** |
| Round 2's cull: bone to the sand, oil to the sediment | 12 of 12 | **3 of 12** |

- With mutation off and the bone moved, the 36 forks went three ways whichever way the oil went: the line stuck at 6 to 12 bodies while the boneless type rose to between 140 and 319 (17 and 16 forks); the line grew past 110 and the boneless type was gone (8 and 9); or both lived and the line reached 31 to 55 (11 and 11). These are round 2's three outcomes again, on seeds it never saw.
- Where the oil goes makes no difference. Where the bone goes matters only with mutation off. With mutation on, no fork stalled and none lost the boneless type.
- So round 2's failure was real for the test as built, and it was built on a condition an untouched tank is never in: nobody new can be born bony, and the lime has been carried away from the eight that need it. I wrote in round 2 that "a fairer cull would not turn these forks into passes". For bone left in place that was wrong: 36 of 36 pass.
- I did not measure why mutation unsticks the survivors. New bony bodies born from boneless parents were alive in most of those forks (up to 43 of them), and one reading is that they bring lime back up. That is a guess.
- The plan's sentence about Lime still reads "unclear", because it expected the bone-on-sand arm to fail with mutation on and it did not. Round 2's files are left as they were; the journal carries a dated note.

**6. Forks that were not meant to test anything showed the collapse first.** In one sham fork of seed 311 (random deaths left 6 sippers and 18 gulpers) both forms were back above 50 by day 30; at day 40 there were no sippers and 4 gulpers, and at day 50 nothing. A second sham on the same seed ended at day 60 with 2 sippers beside 63 gulpers. These are 2 of 144 forks. Seed 311 was also the panel tank with the fewest sippers at day 200 (27).

**What I think is going on**, as a hypothesis for the next round and not a result. The lower bound does what the plan hoped: a mouth too wide for particles is forced to live on bodies, so the large form cannot also be the small one, and the middle is empty because a middling mouth loses particles before it can reliably swallow bodies. That much is close to restating the rule. What the rule does not state is what happens next. The gulper has no other food, the sipper's only defence is size, and nothing in this world lets either of them do anything else. A sipper cannot hide, a gulper cannot switch, and there is one size of particle. So the pair runs along the one axis it has until, in some tanks, the hunters take the last of the prey. More kinds of bodies would need more than one way to be out of reach.

## What the controls say

- **`no-slip` (a mouth takes anything no wider than itself):** one cloud of wide mouths that eat everything, as predicted. Two forms in 3 of 12 tanks, two humps in 2, both in 1. Bodies there get 14% to 21% of their food from other bodies and keep taking particles. The lower bound is what separates the forms.
- **`slip-3` (the ratio I chose, changed):** in 12 of 12 tanks no body that ever lived had a feeding gape over 48, the width a particle slips from at ratio 3 (widest: 39 to 43). So the lower bound never acted, and every one of those tanks is identical to its `no-slip` twin in daily census, births, deaths and listed genomes. **The ratio and the particle size decide the outcome.** At ratio 2 the line (32) is within a few steps of the founders (26). At ratio 3 it is out of reach in 200 days. This world shows two forms at one authored setting and none at the other.
- **`no-prey` (a body is never food):** 236 to 299 sippers, adult size 16 as the founders, and at most 6 gulpers in any tank on any day 150 to 200, which starve. Gulpers in `gape` are held by what they eat, not by mutation.
- **`clone` (mutation off):** 285 to 367 identical bodies. Clones do swallow smaller clones (6% of their food), so a body's stage of growth alone gives some eating of bodies and no second form.

## What emerged, what is supplied, what failed

- **Emerged** (no rule states it, and the controls without the mechanism do not show it):
  - Two inherited forms from one, breeding true, with an empty middle, in twelve tanks of twelve. Where the line falls is supplied; that a lineage crosses it, stays across it, and that the middle empties is not.
  - The order of events: marginal gulpers within three weeks, clear gulpers replacing them around day 100 to 130.
  - A hunter that has lost the ability to eat anything else, from birth, once its adult size passes 42.
  - Half of the layering. Sippers are thinned at the surface because that is where they are eaten; that is not inherited and no rule says it (check 2). The other half is mine: a grown gulper cannot take a particle, so by the steering rule it smells nothing, and its oil floats it to the surface, where it waits in a row.
  - Found afterwards: a size race in both forms that had not stopped at day 400, and tanks that end when the hunters finish the prey.
- **Supplied:** that a body is food for any mouth it fits. That a body closes on the nearest thing it can swallow within one water cell, follows the smell of particles only if it can take one, and otherwise wanders. So "the large form eats the small form" is my rule, not a finding, and a gulper that rebounds among plentiful prey is close to hunter and prey by construction. Also supplied: the slip ratio and the one particle size, which together place the line; the three-quarter cap on the mouth; width as the cube root of oil; a whole swallow; buoyancy, with no bone here to weigh anything down, which puts most bodies under the surface; that leaves cannot be bitten; one-step mutation at 1 in 16; the plants and the water.
- **Failed, or not shown:**
  - Lasting coexistence. Two of twelve tanks were empty by day 400 and none had settled.
  - The Lime reference, which reads "unclear" by the sentence I wrote for it.
  - Gate 3 of development, as worded: 940 of 33,000 feeding states are decided by rounding, and I kept the whole-number geometry and said so in the plan.
  - More than two forms. Nothing in the tanks suggests a third.

## Against my prediction

I gave one chance in three that `gape` would meet "two forms", "not mutation alone" and "two humps" together in 8 of 12 tanks. It met them in 12 of 12. I expected "the easy outcome", one cloud across the line; that is what `no-slip` did and `gape` did not. I expected marginal gulpers within 100 days (yes, within 23), sippers to answer by growing (they grew; whether as an answer is not shown), both types to recover from rarity if the forms separated (yes), and one cloud in `no-slip` (yes: two forms and two humps together in only 1 of 12). I wrote that a predator with no fallback "may also eat its prey down and starve". That happened, but after the panel's 200 days, where my criteria could not see it. A 200-day window was too short for this world, and I should have made the day-400 run part of the plan after round 1 taught the same lesson.

## Limits

- **One authored setting.** Two forms at slip ratio 2 with particles of size 16, none at ratio 3. I have not run other particle sizes, a mix of sizes, or ratios between.
- **Persistence is not shown.** 12 of 12 to day 200 by plan; 10 of 12 to day 400, looked at afterwards, with sizes still moving. With mutation on, 5 of 24 runs had lost their sippers by day 400.
- **The rarity test was run in Gape with mutation on only.** The rebound takes ten days, which is too fast to be mutation's doing, and sippers boom with mutation off in check 2. But I did not run the gulper direction with mutation off.
- **Hunter and prey are counted, and one direction is now tested by removal** (check 2: sippers rise fourfold without gulpers). The other direction is not: no check removes sippers entirely and watches gulpers. The collapsed tanks suggest the answer.
- **The size race is a description.** The traits move the way the geometry rewards. No intervention shows that hunting drives the sippers' growth.
- **The types are read from two inherited numbers at fixed lines I chose** (32 and 40). The gap in the distribution does not depend on those lines; the head counts do.
- **Most of the action is in one layer.** With nothing heavy in this world, 93% of swallows happen in the top seventh of the water.
- **Post hoc checks are post hoc.** Each was committed before its results and hash-checked against the panel, but I chose them after seeing the panel.
