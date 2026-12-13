# Round 2 · Lime · results

[Plan, written first](PLAN.md) · [All tables](tables.md) · [Journal](../../JOURNAL.md) · [Open the tank](http://127.0.0.1:5391/lime/) · Reviews: [science](review-science.md) · [code](review-code.md) · [eyes](review-eyes.md)

**Two inherited kinds of body lived side by side wherever lime was short, and nowhere else. The test written to show that they truly coexist was not passed.** Four of six criteria were met. The main one, that each type recovers when made rare, was met in 7 of 15 tanks where two thirds were needed. By the rules written before the panel this reads "slow replacement again", and I report it that way. What was found afterwards says the picture is neither that nor stable coexistence, and is set out separately below.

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
- **Mutual recovery failed on one side only**, and the post hoc look below says why. That explanation was not predicted and does not rescue the criterion.

## The two types

| | Light | Heavy |
|---|---|---|
| Recipe | No bone | Mostly 3 bone at 96 units of lime, 4 to 6 at 288 |
| Eats (`lime-1`) | 69% bloom, 31% scraps | 34% bloom, 27% scraps, 6% leaf, **33% other bodies** |
| Eats (`lime-3`, five tanks) | 69% bloom, 31% scraps | 30% bloom, 24% scraps, 12% leaf, **34% other bodies** |
| Height | 0.81 | 0.89 |

So the second type is largely a predator of the first. Where lime was plentiful, bodies were 4 to 5% of the heavy diet and leaves about a third. Where it was short, bodies were a third and leaves a tenth or less. About 1,800 bodies were eaten alive in the last 28 days of each two-type tank, against 7 to 146 in the heavy-only tanks at the same lime level.

The types do not live at different depths. Both are near the surface.

## Found afterwards

None of this was planned, none of it is a criterion, and the scripts ([posthoc.ts](posthoc.ts)) have been through code review only as part of this round's review. Each rerun was checked against the panel's hash at day 200, and each fork against the panel's fork hash.

**The types held for another 200 days.** I ran every `lime-1` and `lime-3` tank on to day 400, because in round 1 this was what undid the hopeful reading. Here it did not. All 17 two-type tanks still had both types at day 400, and at every census on the way: light never below 16 bodies and heavy never below 32. In `lime-1` the medians went from 73 light and 58 heavy at day 225 to 82 and 54 at day 400. In three tanks the heavy type fell by a third or more over those days (99 to 53, 71 to 32, 59 to 37), so not every tank is level. The seven heavy-only tanks stayed heavy-only, with no light body at any census.

**Why the heavy type did not recover.** In 22 of the 45 forks where it was made rare, the eight survivors neither bred nor died out (their line ended at 6 to 9 bodies). By day 10, four to eight of them sat at the surface (height 0.98) holding their adult oil, short of bone, and so eating nothing, while the lime their kin left behind lay where I had put it, on the sand. Two months later most of that lime had been lifted off the sand, and at no census had any of it been in the top third of the water. Rule 5 (a full body eats nothing), the weight I gave grit, and my choice to scatter culled bone on the sand together made a trap. The survivors' recipes were a little over half filled at the start, which is their usual state when lime is short.

**When the survivors did reach the lime, they did not return to sharing.** In 14 forks they grew (1.6 to 11.5 times) and the light type lived. In 9 they grew 10 to 18 times and the light type was gone within 60 days. In seven of those nine, most of the line at the end was a recipe of one bone (72 to 108 bodies): enough to bite a boneless body, too little to bite a leaf. In the parent tanks a bone gene of one is rare, about ten bodies a tank. A one-bone survivor was in the draw in all six `lime-1` takeovers, but also in 17 `lime-1` forks that did not end that way, so the draw alone does not decide it.

**A random cull was sometimes enough.** In 5 of the 90 sham forks, where bodies were removed at random and nothing was made rare, the light type also died out.

Put together, with the caution that this is a reading after the fact: there look to be three ranks, not two. Boneless bodies; one-bone bodies that hunt them; and three-bone bodies that hunt both and are capped by lime. The light type may persist because the hunters above it are themselves hunted, and because mutation keeps re-making it. What holds the one-bone line down in the parent tanks, and lets it loose in some forks where three-bone bodies are still present, I do not know. Round 3 should test this directly before building on it.

## What the controls say

- **`lime-27` (no shortage):** one type, as in round 1. Shortage is necessary.
- **`idle`:** a recipe with bone in it that buys nothing stays rare. The heavy type is held by what bone does, not by mutation.
- **`clone` and `clone-k`:** with one recipe there is one type, and bodies short of bone eat the same as bodies with it (state score 0.00, scored in 12 of 12 tanks). The two types are not one genotype in two states.
- **`shuffle`:** the light type vanished in all 12 tanks. Shuffling keeps selection by death, and the light type is the one that is eaten. This arm cannot say whether diets are inherited, and I draw nothing from it.

## What emerged, what is supplied, what failed

- **Emerged, within limits the rules supply:** a second inherited type that lives by eating the first, present only when lime is short; the level of bone each tank settled on; the split of `lime-3` into two lasting outcomes.
- **Supplied:** that bone bites and sinks, the two bite thresholds, how much lime there is, how fast grit sinks, that a full body stops eating, that a mouthful takes time in proportion to its size, the steering rule, the plants and the water. Predation itself is a written rule; what was not written is that one inherited type would make its living from it and another would not.
- **Failed:** mutual recovery; a distinct diet for each type; separation by depth, which the hypothesis expected and my own prediction doubted.

## Against my prediction

I predicted lime nearly all in bone at the two lower levels (yes), light floaters beside heavy bodies (yes at 96 units, in 5 of 12 at 288), heavy bodies carrying a small bone gene and sharing the upper water (yes: 3 bone, height 0.89), `lime-27` almost wholly heavy (wholly), and even odds on mutual recovery with **the heavy direction the likelier**. That last part was wrong: the light type recovered every time and the heavy type less than half the time. I did not predict predation as the heavy type's living, or the split outcome at 288 units.

## Limits

- **Coexistence is not shown.** The 400-day persistence is descriptive and was looked at after the panel. The planned test failed, for a reason that is partly my test's design and partly real: when the test did work mechanically, the outcome was often a takeover.
- **The rarity test was badly designed in one respect.** Scattering culled bone on the sand was meant to stop survivors feeding on their kin's carcasses. It also put the one thing the heavy type needs out of its reach. A fair version needs writing before it is run.
- **Forks ran with mutation off.** If the light type persists because rare recipes keep being re-made by mutation, a fork cannot show it.
- **One world, one lime physics.** I chose how fast grit sinks. Bodies in short-lime tanks live at the surface and grit is lifted to them only when the water turns over. A different grain would give a different tank.
- **The "at rest" gate was missed in development** on one seed, in a heavy-only tank. In the panel, heavy-only and plentiful-lime tanks were still growing in adult size (25.5 to 27.6 and 26.3 to 28.1 between days 150 and 200). Two-type tanks were steadier (18.7 to 19.4 in `lime-1`; adult size 18 to 22 at day 400).
- **Diet is by food type only.** Two types that eat the same four foods in different places would score nothing.
- **Twelve seeds.** The 5-of-12 split at 288 units could be 3 or 8 on another draw.
