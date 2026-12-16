# Round 9 · Deep: plan

Written before the panel. [Selection](SELECT.md) · [observation](observe.md) · [development-seed looks](spike/)

## The question

Two things, in one panel.

1. **Does lift that falls with a body's size give the tank places?** Every world so far gives every body the same upward drift, 16 units a tick, whatever its size. That is a depth handed to everyone, and in Veer's world the hunters take it: they sit under the surface (median height 98% of the water on two development seeds) while the sippers work the middle. Here lift falls as a body grows, so the largest bodies no longer get the top for nothing.
2. **What should the last tank be made of?** Round 10 is one integrated tank. Its candidates are Veer's world, Veer's world with bodies that also catch light, and each of those with the falling lift. This panel is the only time the four are run side by side on the same seeds.

## What is known

The librarian's reading ([sources](council-librarian.md)): predators last where the young predator lives on the prey's own food (Hin and others, 2011). That is Veer's hunter, a sipper that grew. Mixed feeders beat specialists only where food is scarce and slow (Ward and others, 2011), which argues that light added to Veer's world gives a mixed feeder and not a third way of living. Nothing in the reading is about lift.

## The rule

With the rule on, a body's lift each tick is half of what its width falls short of two particles' widths:

`lift = (2 × 16 − width) >> 1`, where width is 16 times the cube root of its oil.

That is 3 upward at 4 units of oil, nothing at 8, 4 downward at 16, 8 downward at 27 and 16 downward at 64. A founder starts with 10 units of oil, where the lift is 1 downward and its top swimming speed is 20; its young are born at 8, where the lift is nothing, and divide at 16. So bodies drift down from the first day: the rule is in force at once, and not only for bodies that have grown large. Nothing charges a body for holding its depth as such. It pays only for the thrust it chooses, by the rule that has always charged thrust, and how hard it swims upward is its inherited weight on up. No matter is made or lost. No depth and no diet is named. With the rule off the model is round 8's, body for body, and a test holds it to that.

**The rule is two changes in one.** It makes lift fall with size, and it lowers lift for every body: no body under it gets the 16 the plain arms give. This panel cannot tell the slope from the level. Every name below is about "the falling lift as built".

**What I changed from the seat's proposal, and why.** The evolution seat put the still point at three particles' widths, which is 27 units of oil. On two development seeds nearly every body in both worlds is under 27 units, hunters included (median adult size 20 to 30). Under that rule nobody sinks; every body only floats a little less. The seat's own premise is that a body large enough to eat bodies sinks out of the light, and at three widths that is not so. I moved the still point to two widths, the size of a founder's newborn, so that the rule acts on every grown body. That move came after looking at size by depth on those two seeds, so it is tuning with a reason, and the size-by-depth count below is kept only as a check that the rule acts and never as a finding. The looks at three widths are kept in [spike/](spike/). The still point is a number I wrote, and it is the round's one new constant.

## Arms

Eight fresh seeds, 901 to 908. Founders as in every world since round 3 (160 bodies, mouth 11, adult size 16). The even split. Mutation on. Each tank runs to day 550 and is copied once on day 300 with mutation off; the copy runs to day 550.

| Arm | Plants | Bodies catch light | Lift |
|---|---|---|---|
| `veer` | yes | no | 16 for everyone |
| `veer-deep` | yes | no | falls with size |
| `sun` | yes | yes | 16 for everyone |
| `sun-deep` | yes | yes | falls with size |

`veer` is round 4's world and the control for both questions. `sun` is the model's plants-and-light arm, never panelled. That is 32 tanks and 32 copies.

## Measures

Every day, in every tank and copy, a check that matter is conserved and that births and deaths account for every body.

**A body's way of living**, read after the day's last tick. Of grown bodies (ones that have divided) that have kept 8 units or more in their own lives, not counting what they kept from their own young:

- **hunter**: a fifth or more of what it kept came from bodies other than its own young;
- **light-catcher**: not a hunter, and more than four fifths came from light;
- **sipper**: not a hunter, and more than four fifths came from particles and scraps;
- **mixed**: any other.

**Counts**, over days 451 to 550. "Kept" always means in the tank and in its copy with mutation off, which is the standing rule.

- **H, hunters kept**: ten hunters on every day.
- **Q, two ways kept**: H, and ten of one specialist way beside them on every day: light-catchers, or sippers, the same one in the tank and in the copy. Mixed bodies do not count as the second way. A tank of hunters and mixed feeders has H and not Q.
- **L, hunters beside light-catchers**: ten hunters and ten light-catchers on every day. Only the sun arms can have it.
- **T, three ways**: ten hunters, ten light-catchers and ten sippers on every day.
- **Where the hunters are**: for each tank, the median over the window of the hunters' median height, as a share of the water's height. **The hunters moved down** on a seed if that figure in the deep tank is lower than in the plain tank of the same world by a quarter of the water's height or more. A seed where either tank had no hunters in the window is not counted as moved.
- **Killing**: bodies swallowed that were not the eater's own young, per hundred body-days of the window. This tells a tank that lost its hunters from one where hunters' diets were diluted by other food.

**Checks that the rule acts**, reported and never named:

- the median over the window of (median oil in the bottom third of the water) over (median oil in the top third), and the same for inherited adult size;
- the median inherited weight on up, of hunters and of everyone else, on the last day. A weight on up that rises in the deep arms is an evolved answer to sinking; size sorted by depth without it is sorting.

Reported beside these: bodies, the four ways' fewest numbers on any day of the window, the share of bodies in each third of the height, the share of hunters whose gape is too wide for a particle, median mouth and adult size, where the oil kept in the window came from, empty tanks, and for each pair of arms the seeds where one has H and the other does not.

## Names, fixed now

Round 8 showed that a gap of two tanks in eight can have nothing behind it. So a difference between arms is read only at three tanks or more. Every name about the lift is about the rule as built, which lowers lift for all and more for the large.

| Name | Given when |
|---|---|
| Veer holds | Q in at least 6 of 8 `veer` tanks |
| Light erodes the hunters | H in at most 2 of 8 `sun` tanks and at least 5 of 8 `veer` tanks |
| Light joins without loss | H in at least 5 of 8 `sun` tanks and no more than 2 below `veer` |
| The falling lift raises the tanks that keep hunters, in the light | H in at least 5 of 8 `sun-deep` tanks, and at least 3 more than `sun` |
| The falling lift costs hunters (each world) | H in the deep arm at least 3 below its plain arm |
| The falling lift moves the hunters down (each world) | The hunters moved down on at least 6 of 8 seeds |
| Hunters beside light-catchers | L in at least 5 of 8 tanks of a sun arm |
| Three ways of living | T in at least 5 of 8 tanks of any arm |
| Sinking kills (each world) | 3 or more of 8 tanks of the deep arm empty by day 550 |

A name is given only on a whole panel: every arm on every seed, tank and copy, from one clean commit.

## How the panel chooses round 10's base

Fixed now, so that the choice cannot follow my taste after the fact. The arm chosen is always an arm that itself met the test, never its neighbour.

1. **The base is Veer's world unless a sun arm earns light its place.** A sun arm earns it if its own H is at least 5 and no more than 2 below `veer`'s, and its own L holds in at least 3 tanks: that is, it keeps the hunters and adds a way of living a viewer could find on the sand. If both sun arms earn it, the one with the higher L; a tie goes to `sun`, which has one rule fewer.
2. **If light does not earn its place, the falling lift joins Veer's world only if it does no harm and can be seen**: H in `veer-deep` is no more than 2 below `veer`, and the hunters moved down on at least 6 of 8 seeds. It also joins if H in `veer-deep` is 3 or more above `veer`.
3. If `veer` itself has H in fewer than 5, the base is the arm with the highest H; ties go in the order `veer`, `veer-deep`, `sun`, `sun-deep`, fewest rules first. The write-up then says the tank every seat staked on did not hold.

Whatever the base, the glass is looked at before round 10 is planned, and a tank that passes these counts and is dull to watch is said to be so.

## Forecasts

From two development seeds, which have misled me in rounds 6 and 8.

1. Q in at least 6 of 8 `veer` tanks.
2. H in at most 2 of 8 `sun` tanks: light erodes the hunters.
3. H in `sun-deep` is no more than 2 above `sun`: the falling lift does not save them.
4. H in `veer-deep` is within 2 of `veer`.
5. The hunters moved down on at least 6 of 8 seeds in Veer's world.
6. No tank is empty at day 550.
7. T holds in no tank, and L in at most 2 tanks of either sun arm.

If all seven hold, the round's finding is that the falling lift moves the hunters off the surface and the counts cannot show it doing anything else, and the base is Veer's world with it, by rule 2.

## What would make me drop the rule

- H in a deep arm 3 or more below its plain arm.
- Three or more deep tanks of an arm empty.
- The hunters not moved down on 6 of 8 seeds in either world: a rule about size and depth that leaves the largest bodies where they were has no reason to stay.

## Limits, known before the panel

- **One constant**, the still point, set at two particles' widths after a look on two seeds. No other value is run in the panel, and another still point might give another result.
- **Slope and level are bundled.** The rule lowers lift for every body as well as making it fall with size. Opus's review asked for a fifth arm with one flat, lower lift for everyone, to tell them apart. I have not added it: four arms is already one more than the owner's pace allows for, and round 10 needs to know whether the rule as built belongs in the tank more than which half of it works. If the rule is kept, that arm is the first thing owed.
- **In the sun arms the light is not only at the top.** A body turns light into oil only from spent matter in its reach. Where there are plants, spent matter is shed where bodies are, sinks, and gathers on the sand. No rule says light is used there; on the development seeds the light-catchers' median height was within a twentieth of the sand. The panel measures where they are. So the falling lift does not simply take large bodies out of the light.
- **Round 1's ballast was a cousin**: weight a body could inherit. It ended as one type on the sand. Here weight is not inherited apart from size.
- **The physics is a story.** A drop of oil in water rises faster the larger it is. "Lift with the skin, weight with the bulk" is a rule I chose because it is simple and the same for everyone.
- **Hunters are counted by diet and not by gape**, which differs from rounds 3 to 5, where forms were counted by mouth. `veer` here is not a replication of round 5's count.
- **Eight seeds.** Differences under three tanks are not read.
- **The copy is taken on day 300**, later than rounds 7 and 8 (day 150), because in the light arms the eaters dwindle slowly and a day-150 copy would freeze a tank that still has them.

## What the plan review changed

Two reviewers read the plan before the runner existed ([Opus](plan-opus.md), [Sol](plan-sol.md)).

| Finding | From | What I did |
|---|---|---|
| The depth count and the three-ways count were already decided by the development seeds, so light could never earn its place | Opus, Sol | Replaced. Light now earns its place by keeping hunters and adding light-catchers beside them (L), which the looks leave open. |
| "Mixed" was an escape hatch: with it as the second way, two ways means hunters alone | Opus | Mixed does not count. Hunters alone is its own count, H. |
| Q can fail because the partner way thins out while the killing goes on | Sol | H is counted apart from Q, the partner must be the same in tank and copy, and kills per hundred body-days are reported. |
| Size sorted by depth is the rule doing what it was built to do, and its threshold sat where the looks already were | Opus | Demoted to a check, with inherited adult size and the weight on up beside it. The name is now "moves the hunters down", paired by seed. |
| The rule lowers everyone's lift as well as sloping it; add a flat-lift arm | Opus (Sol: or describe the effect as bundled) | Described as bundled, in the rule and in every name. The arm is not added and is owed if the rule is kept. |
| Moving the still point after a look is tuning | Opus, Sol | Said so, with the reason, and the still point's limits. |
| The base rule could credit one sun arm and choose the other; ties were not ordered | Sol | The arm chosen is the arm that met the test; ties are ordered. |
| "Every grown body sinks unless it swims" overstated what is charged; founders sink from birth | Opus | Reworded. |
| Runner semantics to pin: unsalted copy after day 300, classes read after the tick, own young subtracted, flows counted for bodies that later die, a missing third fails the size check | Sol | Done in the runner. |
| Light is not at the top in the sun arms | mine, from the rehearsal | Corrected in the question and in the limits. |

## What the code review changed

One pass by the Codex reviewer before the freeze ([ten findings](prefreeze-sol.md)). It found the model sound: with the rule off it is round 8's, the rule changes only the lift, and a copy carries it. The findings were in the tables, the tests and this plan's wording.

| # | Finding | What I did |
|---|---|---|
| 1 | A short or malformed panel could pass as whole | Every line must cover the plan's days, with every daily array whole, a hash, and a copy whose fork hash matches its tank's. A line that fails is set aside and named. |
| 2 | A drop of exactly a quarter of the height could count as none, by rounding | Compared in the model's whole units. |
| 3 | A partial panel, or a rehearsal, still got a proposed base and verdicts | Names, forecasts and the base are given only on a whole panel that is not a rehearsal. |
| 4 | A file changed and restored during a job would not show in the source stamp | The panel is run from a second checkout that holds only the frozen commit and is not edited. |
| 5 | Kills per body-day could read zero where bodies died within a day | Body-days are counted tick by tick in the runner. |
| 6 | Two of the six pairs of arms were missing from the list of discordant seeds | All six are listed. |
| 7 | Days with an empty third were hidden inside a median | Counted and shown; any such day fails the size check. |
| 8 | Founders start at 10 units, not 8 | Corrected above. |
| 9 | The plan said light is used on the sand; the model has no such rule | Corrected above: it is where spent matter gathers, and the depth is measured. |
| 10 | The tests would pass with a flat lift, or with a copy that lost the rule | A test now drifts large and small founders that do not steer and finds the large ones lower only under the rule; the copy's settings are asserted. |

