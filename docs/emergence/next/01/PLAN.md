# The mirror arm: plan

Written on 15 December 2026, before the panel. The first experiment of the [proposal for what comes next](../../NEXT.md), asked for by the owner. [What I looked at first](look.md) · [round 10's plan](../../rounds/10/PLAN.md) and [results](../../rounds/10/RESULTS.md)

## The question

Round 10 found that founders who cannot swallow one another make hunters when everything they inherit may change, and make none when everything may change but the mouth. It did not run the mirror of that: **founders with a mouth of 9, and only the mouth free to change.** Is the mouth enough?

## No rule changes

The world is Kin's, which is round 9's Veer world: plants, one size of particle, no light-catching, a lift of 16 for every body. The model file is round 9's. What is new is one arm, built from the stop on mutation that round 8 made, and one count in the runner.

## Arms

Eight fresh seeds, 1101 to 1108. 160 founders with a mouth of 9 in every tank, placed as before, each starting with 10 units of oil. Every tank runs to day 550 and is copied on day 300 with mutation off. The window is days 451 to 550. That is 24 jobs and 48 lines.

| Arm | What may change at a birth |
|---|---|
| `mirror` | the mouth, and nothing else |
| `narrow` | everything a body inherits (Kin's own arm, the same object) |
| `locked` | everything but the mouth (Kin's own arm, the same object) |

`mirror` holds every inherited number the model lists except the mouth: the dividing size, the pace, the mark, the five steering weights, and two numbers this world does not use. The list is worked out from the model's own table, not typed. The mark is read by nothing in the model. The drawing takes a body's family colour and stripes from it, so in `mirror` every body carries the founders'.

As in `locked`, every draw is still made and a held number's draw is not used. So the three arms on one seed are the same tank until the first birth at which some number changes in one of them and not in another.

## What the first look showed, and what it does to the proposal's two lines

Two development seeds, not a panel ([look.md](look.md)). With only the mouth free:

- Hunters came in both tanks, ninety-nine and a hundred and four at the most on one day.
- They did not stay. Each tank had five or six separate spells of ten hunters or more after day 100, and 94 and 146 days with two or fewer. Neither had Q: the fewest hunters in the window was 0 in both.
- The tank's median mouth went up to 11 or more and came back down to 9 or less, once in one tank and four times in the other. It reached 12 and 8 in both.
- The copies, where nothing mutates after day 300, each settled on one mouth (11 in one, 12 in the other) and kept ten hunters or more on every day after that.

The proposal wrote two lines for this experiment: Q in 5 of 8 or more means "the second way of living is one number moving two steps", and 2 of 8 or fewer means "dividing size has to move too". Both need changing before the panel, and the changes are made here:

- **"Keeps hunters and sippers" means Q**, as in round 10: ten hunters and ten sippers on every day of the window, in the tank and in its copy.
- **Making and keeping are counted apart.** The look says a tank can make hunters many times and keep none. A single count of Q would call that "not enough" and hide it.
- **The line for 2 of 8 or fewer claimed too much.** This arm also holds the pace and the steering. If it fails, what is shown is that the mouth alone does not keep hunters, not that the dividing size is the number that has to move. An arm with the mouth and the dividing size free is owed and is not in this panel.
- **The line for 5 of 8 or more would be small**, and the plan says how small now. Every body in `mirror` inherits the founders' dividing size, so its hunters cannot be a second inherited size, as Kin's are. In both development copies the hunters and the sippers had the same inherited mouth as well.

## Measures

Round 10's, unchanged: a grown body is one that has divided; with 8 units kept in its own life, leaving out its own young, a **hunter** has a fifth or more from bodies and a **sipper** more than four fifths from particles and scraps.

- **Q** and **H**, as in round 10, each needing the tank and its copy. The fewest hunters and sippers of the window are printed for every tank and copy.
- **Makes hunters**: in the living tank, 30 days or more with ten hunters or more, counted over days 101 to 550. The first hundred days are left out because every tank is still starting.
- **In waves**: makes hunters, also has 30 days or more with two hunters or fewer over the same days, and has a day of that second kind between two days of the first (they came, went and came again). Days on which a tank has no body in it are left out of all three. Set from the look and from round 10's own tanks: all sixteen of round 10's `usual` and `narrow` tanks had no day with two or fewer at all, and the two development tanks of `mirror` had 94 and 146 and came back.
- **The swallowing rate**: bodies swallowed that were not the eater's own young, per hundred body-days of the window, in the living tank.
- **Held numbers found moved** (new): bodies alive at each day's end, and children at each birth, carrying a number the arm holds still that is not the founders', in tank and copy. It must be 0 everywhere.
- **Children unlike their parent** (new): births at which the child differs from its parent in any inherited number. In a copy it must be 0.
- **Mouths not the founders'** (new): bodies at each day's end whose mouth is not 9.
- Reported, and not counts: the first day a body not the eater's young was swallowed; the first day with ten hunters; the most hunters on any one day; separate spells of ten hunters or more; the lowest and highest daily median mouth after day 100; the middle daily median mouth over the days with ten hunters or more, and over the days with two or fewer; bodies with each mouth on the last day, in the tank and in the copy; the hunters' and sippers' median mouth and dividing size; the share of kept oil from bodies; size alone; wide by inheritance.
- **Parentage**, as in round 10: read in the copy on the last day, the share of hunters and of sippers whose parent was a hunter when it bore them.

## Names, fixed now

Every name needs a whole panel: every arm on every seed, tank and copy, from one clean commit. A difference between arms is read only at three tanks or more.

| Name | Given when |
|---|---|
| The stops held | No body is ever found with a held number moved, at any day's end or any birth, in any tank or copy; no child born in any copy differs from its parent; and on some day some body's mouth is not 9 in 8 of 8 `mirror` tanks. **If this fails, nothing else is named** |
| The reference holds | Q in at least 5 of 8 `narrow` tanks. **If this fails, nothing that compares `mirror` or `locked` with `narrow` is named**: the three panels so far gave 6, 4 and 7 of 8, so the bar is close |
| The mouth alone makes hunters | At least 5 of 8 `mirror` tanks make hunters. Does not need the reference |
| The mouth alone keeps both ways of living | The reference holds, Q in at least 5 of 8 `mirror` tanks, and no more than 2 below `narrow` |
| The mouth alone does not keep them | The reference holds, and Q in at most 2 of 8 `mirror` tanks |
| With only the mouth free, hunters come in waves | In waves in at least 5 of 8 `mirror` tanks and in at most 2 of 8 `narrow` tanks. Does not need the reference: it reads `narrow`'s own days, not its Q |
| Round 10's "the mouth is needed" repeats | The reference holds, Q in at most 2 of 8 `locked` tanks, H in at most 2 of 8, and the swallowing rate in `locked` under half of `narrow`'s on at least 6 of 8 seeds. Round 10's own line, with H added so that this and the next name cannot both be given. A tank with no body in its window has no rate and is not counted among the six |
| Counts against round 10's reading | H in at least 3 of 8 `locked` tanks. The proposal said "`locked` making hunters (3 or more of 8)" without saying by which count. H is the easier of the two to meet, so it is the harder on round 10's claim. Does not need the reference |
| In `mirror` (and, apart, in `narrow`), a hunter is a kind | Needs the stops and not the reference. Round 10's line: in at least 6 seeds of the arm with H whose copy has hunters and sippers of known parentage, four fifths or more of the hunters had a hunter for a parent and one fifth or fewer of the sippers did. If fewer than 6 such seeds, not called |
| In `mirror` (and in `narrow`), a hunter is a stage of life | In at least 6 such seeds with hunters of known parentage, fewer than half of the hunters had a hunter for a parent. If fewer than 6, not called |

Q in 3 or 4 of 8 `mirror` tanks is between the two lines: "whether the mouth alone keeps both ways of living is not settled by eight tanks".

## What the page will say, fixed now

The Kin page gets the mirror tank as a fifth choice before the panel, so that it can be watched. It still opens on Kin's own tank. After the panel its notes gain one paragraph, by these branches:

- **Makes, in waves, does not keep** (what I expect): "With only the mouth free to change, the tank still makes hunters, but it does not keep them. They come, go and come again. On the days a tank had ten or more, its middle mouth was W. On the days it had two or fewer, it was T. Keeping hunters and sippers side by side took more than the mouth. Which other number it took is not shown." W and T are the ranges over the eight tanks of the two middle mouths in the table. If the two ranges overlap, the two sentences with W and T are left out.
- **Makes and keeps**: "With only the mouth free to change, the tank makes hunters and keeps them. Every body there inherits the founders' dividing size, so its hunters are not a second inherited size, as Kin's are."
- **Makes, and the reference did not hold**: the first sentence of whichever applies, without "but it does not keep them" or "and keeps them", and then "whether it keeps them cannot be said: the tank where everything may change kept both in only N of 8 on these seeds".
- **Does not make**: "With only the mouth free to change, the tank made hunters that lasted a month in N of 8 tanks", with the count.
- **Anything between**: the counts, and "not settled by eight tanks".
- If `locked` counts against round 10's reading, the page's sentence "With only the mouth held still, no tank ever had more than one hunter at a time" is kept as round 10's and followed by this panel's count.

The mirror tank the page links to is the lowest-numbered `mirror` seed with Q, or seed 1101 if none has it.

## Forecasts

1. Q in at least 5 of 8 `narrow` tanks. (Round 10: 7 of 8 on other seeds.)
2. At least 6 of 8 `mirror` tanks make hunters.
3. Q in at most 2 of 8 `mirror` tanks.
4. Hunters come in waves in at least 5 of 8 `mirror` tanks and at most 2 of 8 `narrow` tanks.
5. Q in at most 2 of 8 `locked` tanks, swallowing there under half of `narrow`'s on at least 6 of 8 seeds, and no `locked` tank makes hunters. (Round 10 on other seeds.)
6. In at least 5 of 8 `mirror` tanks the daily median mouth is 9 or less on some day after day 100 and 11 or more on another.
7. In at least 5 of 8 `mirror` copies, where nothing mutates, there are ten hunters on every day of the window.
8. No tank and no copy is empty at day 550. Read on any whole panel, whether or not the stops held.

Forecasts 2, 3, 4, 6 and 7 are what the two development tanks did. They are forecasts and not checks because two tanks are a thin basis and one of the two copies held its ten hunters by exactly ten.

## What would change the page, and the proposal

Given above. Besides:

- If the mouth alone keeps both ways of living, "made" in round 10 is one number, and the next programme's first question stays "what does a mouth cost".
- If it makes hunters in waves and does not keep them, the next cheap arm is the mouth and the dividing size free together, and why mouths narrow again becomes a question of its own. I do not know why they do. The look shows it and explains nothing.
- If `locked` counts against round 10's reading, round 10's "the mouth is needed" is withdrawn on the page and in the synthesis.

## Through the glass, after the panel

- Frames of the page's mirror tank at four days chosen from its own record: a day with many hunters, a day with none, and the days between; plain and with rings.
- A recording across one coming or going of the hunters, if one can be caught in a recording of that length.
- The same check as round 10's last: that the page's tank is the panel's tank, at the end of four days.
- No blind sort. Round 10's showed that the kinds are seen by our colours, and this arm changes nothing a viewer sees but the mouth.

## Limits, known before the panel

- Eight seeds, 550 days, one world. A wave that takes two hundred days is seen two or three times in a tank.
- `mirror` holds ten numbers at once. A failure to keep hunters cannot say which of them is missing.
- The reference bar is close to where `narrow` and `usual` have landed three times. If `narrow` has Q in 4 of 8, nothing is compared, and the write-up says so and stops.
- "Makes" and "in waves" are lines of 30 days set from two development tanks and round 10's panel. They are mine.
- Q asks the copy too. A `mirror` tank can fail Q in the living tank and hold hunters in its copy, as both development tanks did; the table prints both so the reason can be read.
- A copy is taken on day 300 whatever the tank is doing then. A copy taken in a trough starts with few wide mouths and one taken at a crest with many, so what the copies do depends on a day I chose before knowing about waves. Forecast 7 is exposed to that.
- Parentage is read on the bodies alive on the last day, and the two kind-or-stage names need six seeds with H. If `mirror` rarely has H they will not be called, and that is expected.
- The reading of a hunter by diet lets a few sippers count (round 10: a tank of one sipper genome showed 2 to 10). Ten is the bar.
- No arm frees the mouth and the dividing size together, by the limit on arms.

## What the code review changed

One [Sol pass](prefreeze-sol.md) before the freeze. It found seven things it called blockers, all in the tables script and in this plan's wording, and none in the arm. All seven are fixed:

1. **Kind and stage were gated by the reference though they are read inside one arm.** They now need only the stops.
2. **A failed reference printed "nothing about the mouth is named" beside rows that were named.** The sentence now says what it covers, and the page has a sentence fixed for that case.
3. **A damaged file of the right length could earn names.** The last day's bodies are now counted three ways that must agree (the mouths, the mouths that are not the founders', the hunters and sippers of known parentage against the day's own counts).
4. **A `mirror` tank that emptied would have failed the stops and hidden the forecast about emptying.** Whether the mouth moved is now read over every day, and forecast 8 is read on any whole panel.
5. **An empty window counted as a swallowing rate of nothing, and an empty tank's days as days with few hunters.** A window with no body in it now has no rate, and days with no body are left out of the coming and going.
6. **The page was to say mouths widen, hunters come, mouths narrow and hunters go, from counts that carry no order.** "In waves" now needs a day with few between two days with many, and the page's sentence states the mouths on the two kinds of day and no sequence.
7. **The sentence for "makes and keeps" said hunters there are the same size with a wider mouth.** A shared dividing size is not a shared size, and the development copies had one mouth for hunters and sippers alike. Reworded.

From its notes: a child is now checked at its birth as well as at the day's end, so one that is born and dies within a day is seen; a copy's children are checked against their parents; the tables refuse a file whose lines come from more than one version of deno; "repeats" and "counts against" can no longer both be given; three tests that could have passed with the arm broken were tightened (the list of held numbers is no longer the test's own oracle, the same-luck test always reaches its equality, and the copy is checked for places and for what it holds). It also confirmed that round 10's arms, runner, tables script, tests and panel are untouched and that round 10's tables come out byte for byte from its panel file.

Not changed: a verdict worked out on unrounded numbers can sit beside a printed number that rounds onto the line. The seeds behind each verdict are listed, as in round 10.

## Pace

The owner's lean pace: eight fresh seeds, three arms, one code review before the freeze, no fork after the panel unless the result is positive. No council: the proposal had already chosen and specified this experiment.
