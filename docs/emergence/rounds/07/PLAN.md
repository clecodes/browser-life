# Round 7 · Bud: the plan

14 December 2026. Written after the [selection](SELECT.md) and the development runs below, and before the panel. The panel runs once, from one frozen commit, on seeds nobody has run.

## The question

Every world since round 1 has supplied one rule nobody examined: a body divides into two equal halves. So everything born is half its parent, and nothing in either tank is between a one-unit scrap (16 wide) and a body of about 27 wide.

If the split is inherited, do young of other sizes appear and last? And does a tank with them keep more ways of living than a tank with the even split, in particular the eaters of bodies that Bask lost in 7 tanks of 8?

## The world

Bask, exactly as round 6 left it (no plants, no supplied food, a mouth costs light), with these changes. All arithmetic is integer.

1. **The share.** A tenth inherited number, `share`, from 1 to 8. When a body reaches its adult size it divides: the newborn takes `floor(oil × share / 16)` units and never less than one, and the parent keeps the rest. Founders have 8, which is the even split.
2. **How it mutates.** At each birth, with one chance in 16, the newborn's share is one more or one less than its parent's, kept within 1 to 8. The draw is from a stream of its own, so the other nine numbers mutate exactly as in round 6.
3. **Structure.** A body cannot burn its structure and dies below it. Structure is the largest of: one unit; a quarter of the most oil the body has held, counting no more than its adult size; and `floor(adult × had / (4 × even))`, where `had` is the oil it was born with and `even` is what an even split of its parent would have given it. Under the even split the third is a quarter of adult size and the second never exceeds it, so this is round 6's line. No body's share appears in its structure: it is worked out from the newborn's adult size, the oil it was born with and the oil its parent divided with, and from nothing else.
4. **A number that does nothing.** An eleventh inherited number, `mock`, starts where the share starts and mutates exactly as the share does, from a stream of its own. Nothing reads it. It shows where a number goes in the same tank when nothing depends on it, limits of the range included.
5. **Nothing else.** A newborn is a body like any other. It appears beside its parent, within its reach, as newborns always have. Anything with a mouth that fits may swallow it, its parent included.

With the share held at 8 the tank is round 6's `bask`, body for body and particle for particle. I checked that on development seed 1 for twelve days in both of round 6's worlds ([spike/same.ts](spike/same.ts)): 307 bodies and 626 births in each, and 326 and 1,794, with every other field equal. The test file repeats it.

**Why structure is worded this way.** It was changed twice before the freeze. My first version took the line from a body's own share. The advisor pointed out that a newborn whose share had just mutated down was then born further above its line than one whose share mutated up, and that a low share lowered the line for a body's whole life, so the share would fall for reasons that have nothing to do with the size of young. The second version took it from the parent's share. Sol's plan review showed that still gave bodies born with the same oil different lines. The wording above uses only sizes. What remains: a body born small can live small, and with so few units a line is often one unit whatever the rule says. Both are named here so a fall in the share is not read as more than it is.

## What the development runs found, and every setting tried

Development seeds 1, 2 and 3, 300 days, Bask ([spike/try.ts](spike/try.ts), logs beside it). No constant was tuned: the only choices are the range 1 to 8 and the founders' value.

| Run | What happened |
|---|---|
| First version of the rule, even founders, seeds 1 and 2, in Bask and in Veer's world (`logs/first/`) | All four alive. Share fell to between 5 and 8. No body under 4 units in Bask. 2,000 to 7,000 ticks a second. Superseded by the structure rule above. |
| Second version of the rule, even founders, seeds 1 to 3 | All alive. At day 300 most bodies have a share of 6 to 8 and a few have 5. Newborns are 8 units or more. |
| Rule off, seeds 1 and 2 | All alive, as round 6. |
| Second version of the rule, founders with a share of 2 and round 6's mouth, seeds 1 to 3 | All alive. For the first 60 days 290 to 600 young are born a day, each of 2 units, and nearly all are swallowed by bodies with the founders' own mouth (seed 1, days 41 to 60: 5,816 born, 5,810 swallowed). The tank holds 63 to 117 bodies on days 20 and 60, against 192 to 299 from even founders. The share then rises: by day 300 it is 5 to 8 on seeds 2 and 3 and 3 to 5 on seed 1. |

| Second version, founders with a mouth of 6 and a share of 2 (three seeds), 1, 4 and 8 (one or two seeds each) | All alive, 250 to 600 bodies at first, 700 to 3,000 ticks a second. From a share of 2, about half the bodies are under 4 units for the first hundred days. Mouths of 7 to 9 appear within 20 to 60 days and swallow young of 1 to 3 units. At day 300: seed 1 has gone to shares of 3 to 8 with wide mouths; seed 2 is still at a share of 2, with 160 bodies of mouth 9; seed 3 is at 3. |

The first founders with small young taught me something the rules already state and I had not seen: a founder's own mouth fits its 2-unit newborn, and the newborn appears within its reach. Both plan reviewers saw it too. So that arm was never a test of small young. The third arm now has founders whose mouths are too narrow to swallow anything. Round 6 taught that four development seeds do not forecast a panel. These runs are for knowing that founders live and that the measures can see small young and who swallows them. They can.

## What the rules already state

These follow from the rules and are not findings.

- A newborn of 2 units is 20 wide, of 4 units 25, of 8 units 32. A founder's gape runs from 17 at 4 units to 26 at 15, so a founder at 15 units can swallow any body from 1 to 4 units (a mouth takes what is no wider than itself and no narrower than half of itself).
- A body of 1 unit is 16 wide, the width of a scrap. Any mouth that takes scraps takes it.
- A body under 4 units with a founder's mouth has a gape under 16 and can swallow nothing. It lives on light alone until it has grown.
- A newborn appears within 64 units of its parent along the tank and across it, and within 32 up or down; a body of 16 units reaches 175. A parent whose mouth, at the size it is left with, fits its newborn can swallow it as soon as it is free to bite. With round 6's founder (mouth 11, adult size 16) that is a newborn of 1 to 3 units. The `low` founders' numbers (mouth 6, adult size 16) give a gape under 16 at every size, so they swallow nothing. A mouth of 6 with an adult size of 22 or more can take a one-unit body, and a mouth of 7 can at 16.
- What a parent keeps of its own young is oil it already had, less the quarter every meal loses.
- A parent with a small share stays near its adult size for life. A parent with the even split is half its adult size after each division.
- A mouth whose grown gape is 32 or less can swallow bodies of up to 8 units and nothing larger. That line is the one the particle's width draws; I use it to tell two classes of eater apart and it is not a finding.

## The panel

Seeds 701 to 708. Four arms, and a copy of every tank: 64 tanks, half of them 400 days long. A tank of this size runs 800 days in a few minutes.

| Arm | Founders | The split | Days |
|---|---|---|---|
| `bud` | Round 6's: mouth 11, even split | inherited | 800 |
| `half` | The same | stays even. This is round 6's `bask`. | 800 |
| `low` | Mouth 6, share 2 | inherited | 800 |
| `narrow` | Mouth 6, even split | stays even. The control for `low`. | 800 |
| each arm's `-frozen` | A copy of the tank on day 150, mutation off | | to day 550 |

`bud` against `half` asks whether small young are reached from where every earlier world started. `low` against `narrow` asks what a tank does when it starts with small young whose parents cannot swallow them: it tells "cannot be reached" from "loses".

**Why day 150.** Round 6 copied on day 300 and learned nothing, because by then most tanks had lost their eaters. There, every tank had ten wide eaters from between days 20 and 48 until at least day 170. A copy on day 150 holds whatever the tank holds while it is still there. The tables give the wide eaters in each tank on the day it was copied.

**Why copy `half` too.** Round 6 left a question open: did Bask lose its eaters because the bodies they ate evolved out of reach, or for a reason that needs no evolution? No fork was run then, by the owner's rule on pace. Stopping mutation is not the same as stopping the prey's escape alone, so the answer is of that kind and no finer.

Veer's world is not in the panel. The page offers the rule there.

## What is measured

**The unit is a grown body:** one that has divided at least once. Young are not counted in any class, so a brood of specks cannot make or unmake a count.

**A grown body's diet** is the oil it has itself kept since birth, by where it came from, leaving out what it kept from swallowing its own young (bodies it gave birth to). That oil was its own. With 8 units kept or more it is:

- a **light-catcher** if more than four fifths came from light;
- an **eater** if at least a fifth came from bodies not its own young: a **middle eater** if its grown gape is 32 or less, a **wide eater** if more.

A class is **present** on a day with ten or more grown bodies in it.

**What becomes of the young.** Every body born in the tank is followed until it is swallowed by its parent, swallowed by another body, starves, or divides. These are counted on the day they happen, by the size it was born (1, 2 to 3, 4 to 7, 8 to 15, 16 or more units), with the mean age at which it happened. This is the measure both plan reviewers asked for: it shows whether a new size of body is harvested by the mouths already there, recruits, or feeds some other kind.

Also every day, for every tank: bodies and grown bodies; how many bodies, and how many grown bodies, hold each share; how many hold each value of the number that does nothing; newborns by size; bodies swallowed by size and by whether the eater's grown gape is over 32; bodies starved by size; oil kept by source, and how much of it parents kept from their own young; bodies in the top tenth of the water; median adult size and mouth of each class. Every hundred days and at the end: mouths and adult sizes held.

**Two checks before two classes in one tank are called two ways.** Both can fail.

- Middle and wide eaters: over the window, the median size of body (not their own young) swallowed by grown bodies with a gape of 32 or less is under half the median swallowed by grown bodies with wider ones.
- Middle eaters and light-catchers: on the last day their median inherited mouths differ by 2 sixteenths or more. Without this, the two could be one kind of body with different luck.

## The counts

A window is a hundred days: days 701 to 800 for the tanks, days 451 to 550 for the copies, and for the tanks again on those days so each copy is compared with its own tank.

1. Alive at the end.
2. The median share on the last day, beside the median of the number that does nothing in the same tank.
3. Ten or more grown bodies with a share of 4 or less on every day of the window.
4. Wide eaters present on every day of the window.
5. Light-catchers, middle eaters and wide eaters all present on every day of the window, with both checks passed.

## Forecasts

Written from the development runs, which round 6 showed to be poor at this.

1. Every tank alive at the end, 64 of 64.
2. `bud`: the median share is at or above the number that does nothing in at least 6 tanks of 8. The share does not fall further than a number nobody uses.
3. `low`: the median share is 2 or more above the number that does nothing in at least 5 of 8. Small young lose even where their parents cannot swallow them, because other mouths come to.
4. Count 3 in `low` (ten grown bodies with a share of 4 or less through the last hundred days): at most 4 of 8.
5. Count 5 (three ways): at most 1 of 8 in every arm.
6. Count 4 (wide eaters kept to the end): `bud` within 2 tanks of `half`.
7. `half-frozen` keeps wide eaters through days 451 to 550 in at least 5 of 8, and `half` in at most 3 of 8 on the same days. That is, I expect Bask's loss of eaters to need evolution. I hold this one loosely: nothing has tested it.
8. Of all bodies born at 1 to 3 units in the eight `low` tanks over their 800 days, fewer than a tenth divide, and more are swallowed by another body than by their parent.

## What each outcome will be called

| Name | When |
|---|---|
| **Three ways of living**, in `bud` or in `low` | In at least 4 seeds of 8, count 5 holds for the tank on days 701 to 800 and for its own copy on days 451 to 550; and count 5 holds in at most 1 of 8 tanks of its control. |
| **Eaters kept** | Count 4 in at least 3 more `bud` tanks than `half` tanks. |
| **The tank keeps the even split** | In `bud`, the median share is at or above the number that does nothing in at least 6 of 8; and in `low` it is 2 or more above it in at least 6 of 8. The equal halves an author supplied would then be something the residents hold to. |
| **Small young take over** | In `bud`, the median share is 2 or more below the number that does nothing in at least 6 of 8. |
| **Small young last where a parent cannot swallow them** | In `low`, the median share is no more than 1 above the number that does nothing, and count 3 holds, each in at least 6 of 8. |
| **Bask loses its eaters by evolving** | `half-frozen` has wide eaters through days 451 to 550 in at least 6 of 8 and `half` in at most 2 of 8. |
| **Bask loses its eaters without evolving** | `half-frozen` has them in at most 2 of 8. |
| No name | Anything else. It is reported as counts. |

If "three ways" or "eaters kept" comes out, the first follow-up is already chosen: an arm in which newborns appear out of their parent's reach, to separate the size of young from where they are born. The pace rule allows it only then.

## What the plan reviewers said, and what I did

[Opus](plan-opus.md) and [Sol](plan-sol.md) reviewed the first version of this plan, alone ([brief](plan-brief.md)). The advisor had reviewed the rule before that.

| Who | What they said | What I did |
|---|---|---|
| Advisor | The first rule pushed the share down for reasons unrelated to the size of young | Structure reworded, twice (above) |
| Advisor | The spike never tested the premise: no body under 4 units | Founders with a small share run on development seeds; a third arm added |
| Advisor | Round 6's measures do not carry over: young swamp the counts, and one lineage changing diet as it grows is not two ways | Classes are of grown bodies only |
| Opus | A parent that swallows its own young would be counted as an eater of bodies | Oil kept from one's own young is left out of the diet, and reported |
| Opus | Count 3 counted broods | It counts grown bodies |
| Opus, Sol | Where young are born decides whether they are swallowed; the third arm's result was already stated by the rules | The third arm now has founders that cannot swallow anything, with a control of its own. Where young are born is unchanged and named as supplied |
| Opus | Founders start at the top of the range, and a share of 2 drifts upward with no selection | A number that does nothing, mutating the same way in the same tank; every share outcome is stated against it |
| Opus | Record what becomes of every newborn, by size | Done, with age |
| Sol | Bodies born with the same oil had different lines | Structure now uses sizes only |
| Sol | A tank and its copy could pass on different seeds | "Three ways" needs both in the same seed |
| Sol | For the Bask question, check eaters were there when the copy was made | The tables give wide eaters on the fork day beside each pair |
| Sol | Stopping all mutation does not isolate prey escape | Said so in the plan; the name claims only "by evolving" |
| Sol | Record the oil kept by kinship and class of eater | Kinship is recorded as own young or not. By class of eater it is not: the diet classes carry that |

Not done: Sol asked for young to be joined to their fate by cohort of birth. Fates are counted on the day they happen, with the number still waiting at the end, which answers the same question in a window of a hundred days.

## The code review before the freeze

One pass by Sol, as the owner's pace sets ([prefreeze-sol.md](prefreeze-sol.md)). It replayed round 6 against this model with the rule off and found them equal body for body and particle for particle in both worlds, and found no leak of matter or energy. It found nine things, four of which would have made the tables wrong. All nine were acted on before the freeze.

| # | Finding | What I did |
|---|---|---|
| 1 | The tables took the lower of two middle values as a median, which can flip the first check and the share outcomes | Medians from histograms are now the mean of the two middle values |
| 2 | Forecast 8 was worked out from fates in the last window, not from the young it names | It is worked out from every body born at 1 to 3 units in `low` over all 800 days, with births as the denominator and those still waiting reported |
| 3 | A missing arm could satisfy a named outcome | The tables name nothing unless every arm and copy is there, with the same seeds, days and source |
| 4 | An empty tank counted as a tie between the share and the number that does nothing | An empty tank has no median and counts for nothing |
| 5 | With the rule off, a founder written with a small share still split unevenly | Where the split cannot change it is even, whatever is written. The panel's `half` and `narrow` were never affected |
| 6 | The plan promised the same line for the same birth oil; the parent's oil at division also enters | The plan says what the line is worked out from |
| 7 | The plan's claims about a founder swallowing its newborn left out the parent's size after the split and its rest; a mouth of 6 can swallow at a larger adult size | Reworded |
| 8 | Ages were printed for two fates of four; the adult-size sample's middle value was not the median | All four printed, as means; the median is the median |
| 9 | Three tests could pass with the thing they name broken | The split test checks the books every tick and the size divided at; the mutation test starts mid-range and checks both directions and separate draws; the frozen-copy test checks every number of every newborn |

## Supplied, removed and added

- **Removed:** the equal split at division.
- **Added, written by an author:** the range of the share (a sixteenth to a half); its mutation rate, the same as every other number's; the wording of structure for a body born small.
- **Supplied all along and only now seen to matter:** a newborn appears beside its parent, inside its reach.
- **Still supplied in Bask:** everything in round 6's list ([SCAFFOLD.md](../../SCAFFOLD.md)).

## Kept for later

- A meal's leftovers leaving as one piece (two council seats).
- Shade that takes light (one seat).
- The visual seat's drawing changes, for the integrated tank.
