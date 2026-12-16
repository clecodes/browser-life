# Round 2 · Lime · results

[Plan, written first](PLAN.md) · [All tables](tables.md) · [Journal](../../JOURNAL.md) · [Open the tank](http://127.0.0.1:5391/lime/) · Reviews: [science](review-science.md) · [code](review-code.md) · [eyes](review-eyes.md)

**Two inherited kinds of body lived side by side wherever lime was short, and nowhere else. The test written to show that they truly coexist was not passed.** Four of six criteria were met. The main one, that each type recovers when made rare, was met in 7 of 15 tanks where two thirds were needed. By the rules written before the panel this reads "slow replacement again", and I report it as a failure. Three reviewers agreed the failure is real. Checks made afterwards show the two types still together at day 400, with and without mutation, as a fast-breeding boneless prey and a slow bony predator. They do not show why, and they show the bony type doing worse when rare. Those checks are set out separately below.

The panel ran from commit `92100b09` on seeds 201 to 212, which nothing had run. No job failed. No tank died out.

## What happened in every tank

- Founders were boneless floaters. Within seven days, in every tank of the four lime arms, a body had swallowed a grain and a body had bitten another body (median day 2 for both). A leaf was bitten later (median day 8 to 11, at the latest day 29).
- All the lime was taken up wherever it was short: 100% in bone at 96 and 288 units, 98% at 864, 37% at 2,592.
- **At 96 units, all 12 tanks held both types on days 150, 175 and 200**: about 73 light bodies and 62 heavy. At 288 units, 5 of 12 did. At 864 and 2,592 units, none did: every body was heavy.
- Where bone only costs (`idle`), the heavy type averaged 20 bodies of 343 and reached a tenth of the tank in one seed (0.102).
- At 288 units the tanks split two ways before day 50 and stayed there. In seven, the light type was last seen between day 7 and day 49 and was at no later census. In five it fell to four bodies or fewer by day 28, came back, and settled at about 45 bodies beside about 88 heavy.
- At 96 units the light type also came close to vanishing early: in 10 of 12 tanks it fell to five bodies or fewer between days 21 and 112 (to none at one census in seed 204), then rose. Mutation was on, so a light body can be re-made from a heavy parent.
- Where lime was plentiful the tank looked like round 1: bony bodies low in the water (height 0.32 to 0.36), plants cropped to about half (1,580 to 1,690 against 3,000). Where lime was short the plants were nearly whole (2,810 to 2,960) and almost everybody lived near the surface (0.68 to 0.89).

## Against the plan

| Criterion | Asked for | Found | |
|---|---|---|---|
| Two types persist | Both types on three census days in 8 of 12 seeds, in `lime-1` or `lime-3` | 12 of 12 in `lime-1`, 5 of 12 in `lime-3` | Met |
| Not by mutation alone | At most 2 of 12 in `idle` | 0 of 12 | Met |
| Only in between | At least four fewer seeds in `lime-27` | 0 of 12, against 12 | Met |
| Mutual recovery | At least six tanks tested; two thirds pass both ways | 15 tested, 7 pass. Light recovers in 15, heavy in 7. | **Not met** |
| Types differ in what they do | Diet by type in `lime-3` at least 0.25 above shuffled | 0.09 (0.03 to 0.16) | **Not met** |
| Not one kind in two states | Type difference in `lime-3` larger than the state difference in `clone-k` | 0.09 (0.03 to 0.16) larger; state difference 0.00 | Met |
| Failure conditions | Three | None triggered | |

Two notes on the two that were missed, neither of which changes them:

- **The diet criterion was written on the wrong arm.** I expected `lime-3` to be where the two types lived. Seven of its twelve tanks had one type and score zero. In the five with two types the score was 0.19 to 0.27, and in `lime-1` it was 0.20 (0.17 to 0.22). One tank of the seventeen reached 0.25. In no tank did each type have a food of its own: everything the light type eats, the heavy type eats as well.
- **Mutual recovery failed on one side only**, and the post hoc look below says something about why. It does not rescue the criterion. The test was also looser than it looks in that direction: the marked light line all but died out in 38 of the 45 forks, so "outgrows the marked line" was nearly automatic.

## The two types

| | Light | Heavy |
|---|---|---|
| Recipe | No bone | Mostly 3 bone at 96 units of lime, 4 to 6 at 288 |
| Eats (`lime-1`) | 69% bloom, 31% scraps | 34% bloom, 27% scraps, 6% leaf, **33% other bodies** |
| Eats (`lime-3`, five tanks) | 69% bloom, 31% scraps | 30% bloom, 24% scraps, 12% leaf, **34% other bodies** |
| Height | 0.81 | 0.89 |

So the heavy type takes a third of its food from other bodies, and (found afterwards, below) nine tenths of that from the light type. Where lime was plentiful, bodies were 4 to 5% of the heavy diet and leaves about a third. Where it was short, bodies were a third and leaves a tenth or less. About 1,800 bodies were eaten alive in the last 28 days of each two-type tank, against 7 to 146 in the heavy-only tanks at the same lime level.

The types do not live at different depths. Both are near the surface.

## Found afterwards

None of this was planned and none of it is a criterion. The scripts ([posthoc.ts](posthoc.ts)) rerun the panel's own tanks: each rerun is checked against the panel's hash at day 200, and each rerun of a panel fork (check 2) against that fork's hash. The copies in check 4 are new, so only their parent tank is checked. The first two checks were made before the reviews, the last two because of them.

**1. The types held for another 200 days.** I ran every `lime-1` and `lime-3` tank on to day 400, because in round 1 this was what undid the hopeful reading. Here it did not. All 17 two-type tanks still had both types at day 400, and at every census on the way: light never below 16 bodies and heavy never below 32. In `lime-1` the medians went from 73 light and 58 heavy at day 225 to 82 and 54 at day 400. In three tanks the heavy type fell by a third or more over those days (99 to 53, 71 to 32, 59 to 37), so not every tank is level. The seven heavy-only tanks stayed heavy-only, with no light body at any census.

**2. What happened to the heavy survivors.** I reran the 45 forks where the heavy type was made rare and watched the eight survivors.

- *In 22 forks their line stayed at 6 to 9 bodies.* In 21 of these nobody was born. By day 10, four to eight of the survivors sat at the surface (height 0.98) holding their adult oil, short of bone, and so eating nothing. All the loose lime was on the sand at day 10. Later most of it had been lifted, and at no census was any of it in the top third of the water. The instrument is coarse: it counts all loose lime together and looks every ten days.
- *In 14 forks they grew (1.6 to 11.5 times) and the light type lived.*
- *In 9 forks they grew 10 to 18 times and the light type was gone within 60 days.* In six of these, all in `lime-1`, most of the line at the end carried a recipe of one bone (73 to 108 bodies): enough to bite a boneless body, too little to bite a leaf. A one-bone survivor was in the draw in all six, and also in 14 `lime-1` forks that did not end that way.

This is partly my test and partly the world. Scattering culled bone on the sand, together with rule 5 (a full body eats nothing), put the lime out of the survivors' reach. But the matched shams scatter bone on the sand too, and there the heavy type grew (0.8 to 3.6 times). Many heavy bodies keep lime in circulation near the surface. Eight cannot. **So the heavy type does worse when it is rare, which is the opposite of what coexistence needs**, and a fairer cull would not turn these forks into passes: when survivors did get going, two in five times they ended the light type.

One more thing these forks show, by accident. In the 22 where the heavy type stayed at eight, the light type rose to 152 to 295 bodies by day 60. Two things could do that: fewer hunters, and the oil of the culled bodies, which goes to the sediment and comes back as food. The matched shams separate them roughly. They free about as much oil (median 665 units against 732 in `lime-1`) and keep their bony bodies, and there the light type ended at 62 to 162 in `lime-1` and 27 to 103 in `lime-3`: lower than its paired predator-removal fork in 22 of 22 pairs. So both are at work, and fewer hunters is the larger part. The shams start with fewer light bodies, so the pairs are not perfectly matched.

**3. Who is born to whom, and who eats whom** (the last 28 days of the 17 two-type tanks, counted by recipe: none, one bone, two, three or more).

- *The light type breeds true.* Of 20,349 light births in `lime-1`, 40 had a bony parent. Of 9,398 in `lime-3`, none did.
- *The light type dies by being eaten*: 19,670 eaten against 704 starved in `lime-1`, 9,163 against 273 in `lime-3`.
- *Bony bodies eat mostly the light type.* Of the flesh they ate, 90% in `lime-1` and 94% in `lime-3` came from boneless bodies. No body with a boneless recipe ate flesh: the bite rule asks for bone held, and they hold none.
- *The two types live at very different speeds.* A `lime-1` tank had about 60 light births a day among 73 light bodies, so a light body lasts about a day. The class with three or more bone had under one birth a day among 45, so about 50 days. Both are rough: births over the window against the count on day 200.
- *The one-bone class does not replace itself in `lime-1`*: 1,207 births to one-bone parents and 642 to boneless parents, against 1,892 deaths, 1,832 of them eaten. Bodies with three or more bone did 1,053 of that killing.

**4. With mutation off and nothing else changed, both types still held to day 400.** Each two-type tank was copied at day 200 with mutation off and run for 200 days. All 17 kept both types at every census (light never below 13, heavy never below 34). The one-bone class was gone from all 17 by day 400.

Checks 3 and 4 rule out one explanation of check 1: from about day 173 on, the light type is not kept in the tank by being re-made from bony parents. They say nothing against mutation having put it there. In four of the 17 tanks (`lime-1` seed 204, `lime-3` seeds 209, 210 and 211) there was no light body at one early census, so the light line that lasted was re-made by mutation at least once. The split of `lime-3` into two outcomes may be no more than whether a re-made light line took hold before day 50. That is a guess.

**What I think is going on**, as a hypothesis for round 3 and not a result. Lime caps the number of bony bodies, because each must hold its recipe and all the lime is already in bone. A capped predator cannot eat out a prey that breeds fifty times faster. At 288 units the cap is three times higher, and in seven of twelve tanks the light type did not survive the first 50 days. (At 96 units it nearly did not either: five bodies or fewer at some census in ten tanks.) A one-bone body needs a third of the lime, so the same lime makes three times as many hunters; in the parent tanks three-bone bodies eat them, and in a fork where three-bone bodies are few they can run away and finish the prey. None of this has been tested by a planned experiment, and "the prey holds the predator's numbers" is not shown at all: the heavy type also eats bloom and scraps and may not need the light type.

## What the controls say

- **`lime-27` (no shortage):** one type, as in round 1. Two types were seen only under shortage. No arm had mutation on and no lime at all, so the panel shows the two-type outcome falling as lime rises, not a hump with a low side.
- **`idle`:** a recipe with bone in it that buys nothing stays rare. The heavy type is held by what bone does, not by mutation.
- **`clone` and `clone-k`:** with one recipe there is one type, and bodies short of bone eat the same as bodies with it (state score 0.00, scored in 12 of 12 tanks). This control is weaker than I planned. `clone-k` has no boneless bodies to eat, so a difference in flesh could not show there. Inside `lime-1`, heavy bodies short of half their recipe took 15% of their food as flesh and the others 39%, so a body's state does shape its diet where there is prey. That the light type is inherited rests better on check 3: it breeds true.
- **`shuffle`:** the light type vanished in all 12 tanks. Shuffling keeps selection by death, and the light type is the one that is eaten. This arm cannot say whether diets are inherited, and I draw nothing from it.

## What emerged, what is supplied, what failed

- **Emerged** (no rule states it, and the controls without the mechanism do not show it):
  - Recipes that settle by how much lime there is: about 3 bone at 96 units, 4 to 6 at 288.
  - The split of `lime-3` into two lasting outcomes from the same rules.
  - Where lime is short, two inherited types that breed true and live at very different speeds, together for 400 days with or without mutation. This last part was found after the panel.
- **Supplied:** predation. The bite rule lets a body with more bone and twice the mass eat another, and the steering rule heads for the nearest thing it can bite. The science reviewer's reading is that the heavy type is an opportunist using that rule: its flesh share follows the supply of prey (a third where light bodies exist, 4 to 5% where they do not). I agree that is all the panel shows. Also supplied: that bone bites and sinks, the two bite thresholds, how much lime there is, how fast grit sinks, that a full body stops eating, that a mouthful takes time in proportion to its size, the plants and the water.
- **Failed:** mutual recovery; a food of its own for each type (the heavy type eats everything the light type eats, plus the light type, which is round 1's ladder again with a cap on it); separation by depth, which the hypothesis expected and my own prediction doubted.

## What the reviews changed

Three reviewers read the draft independently ([science](review-science.md), [code](review-code.md), [eyes](review-eyes.md)).

- **Science** held that the failure is real and that my draft leaned on the cull flaw too much: the shams scatter bone too, so the heavy type's trouble when rare is a property of the world. It called "a type that lives by eating the first" supplied, and proposed that mutation re-makes the light type. I took the first two as written. The third I tested (checks 3 and 4) and it is wrong.
- **Code** found no leak and confirmed the post hoc jobs continue the panel's tanks. It corrected three of my counts, which I recounted and changed. It pointed out that nobody had measured who eats whom, which check 3 now does, and that the stall instrument cannot follow single grains or single bodies, which the text now says. It found one test that named a property it did not exercise; that test now does.
- **Eyes** could tell the three lime levels apart without the text, could not see a single bite, and found that my overlay recoloured whole bodies so that diet and recipe could never be read on one body. The overlay is now a ring only, which works: recipe and diet can be read on one body ([frame](../../evidence/r02-lime/lime-1-day200-rings.jpg)). A bite on another body is now drawn as a red stroke from the eater back to where it bit. I checked it in the page: 17 of 160 bodies had one at a given moment, but at whole-tank scale they are short and hard to pick out, so a viewer still cannot follow a hunt. That is not solved. Frames from before and after are both kept, the film was recorded again, and one Ballast frame confirms the shared ring overlay still reads there.

## Against my prediction

I predicted lime nearly all in bone at the two lower levels (yes), light floaters beside heavy bodies (yes at 96 units, in 5 of 12 at 288), heavy bodies carrying a small bone gene and sharing the upper water (yes: 3 bone, height 0.89), `lime-27` almost wholly heavy (wholly), and even odds on mutual recovery with **the heavy direction the likelier**. That last part was wrong: the light type recovered every time and the heavy type less than half the time. I did not predict predation as the heavy type's living, or the split outcome at 288 units.

## Limits

- **Coexistence is not shown.** The 400-day persistence is descriptive and was looked at after the panel. The planned test failed, partly through my test's design and partly for a real reason: the heavy type does worse when rare, and when its survivors did grow, the light type often ended.
- **Predator and prey are described, not demonstrated.** Who eats whom is now counted. Whether either type's numbers are held by the other is not: that needs a planned removal experiment, written before looking again at these tanks.
- **The post hoc checks came in two rounds**, the second prompted by reviewers who had seen the first. They are honest reruns of the panel's tanks, but nothing chosen after seeing data has the standing of the panel.
- **The rarity test was badly designed in one respect.** Scattering culled bone on the sand was meant to stop survivors feeding on their kin's carcasses. It also put the one thing the heavy type needs out of its reach. A fair version needs writing before it is run.
- **Forks ran with mutation off.** The one-bone class is fed by mutation in the parent tanks and dies out without it, so a fork is not the same world as its parent. Round 3's rarity test should run with mutation on.
- **One fault in the analysis script, which did not touch this panel.** The code reviewer found that `analyze.ts` could print a positive reading after a failure flag if a lime arm had gone extinct in four seeds. No failure condition was triggered here, so the reading above is unaffected. The script is left as frozen; round 3's will be written so that a failure can only be read as one.
- **One world, one lime physics.** I chose how fast grit sinks. Bodies in short-lime tanks live at the surface and grit is lifted to them only when the water turns over. A different grain would give a different tank.
- **The "at rest" gate was missed in development** on one seed, in a heavy-only tank. In the panel, heavy-only and plentiful-lime tanks were still growing in adult size (25.5 to 27.6 and 26.3 to 28.1 between days 150 and 200). Two-type tanks were steadier (18.7 to 19.4 in `lime-1`; adult size 18 to 22 at day 400).
- **Diet is by food type only.** Two types that eat the same four foods in different places would score nothing.
- **Tests.** Both emergence test files pass (25 tests) and the typecheck is clean. Three older tests that list the lab's pages fail in this checkout, all naming `/reef/`, with the same messages before and after this round; none names this work.
- **Twelve seeds.** The 5-of-12 split at 288 units could be 3 or 8 on another draw.
