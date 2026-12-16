# Round 6 · Bask: the plan

Written 14 December 2026, after a spike on development seeds 1 to 4 and before any fresh seed was run. [Why light was chosen](SELECT.md) · [the council's nine reports](brief.md) · [the spike's scripts and logs](spike/)

## The question

Every tank so far has been fed by us: thirty plants turn spent matter into food particles, and bodies eat the particles and each other. Can that be taken away? And if a body must choose between a mouth and a surface that catches light, does one founder's descendants come to live in two ways, some on light and some on bodies, and do both ways last?

## The world

Bask is [Veer](../04/RESULTS.md) (round 4) with four changes. Nothing is added to what a body inherits.

1. **No plants and no supplied food.** The thirty plants, their bloom and the sediment they drew on are gone.
2. **What is not mouth catches light.** A body's `mouth` is an inherited number from 1 to 12: its mouth is that many sixteenths of its width. The rest of its surface is lit. In the model's whole numbers: lit surface is the table value of 16 × oil^(2/3), times (16 − mouth), divided by 16 and rounded down. Each tick a number is drawn from 0 to 2^22 − 1, and if it is under light where the body is × lit surface × 16, the body turns the nearest unit of spent matter within its reach into one unit of oil. With no spent matter in reach, nothing is made.
3. **Spent matter stays in the water.** Each unit a body burns is released where the body is, as before. It no longer sinks and settles: it drifts with the water at half its speed and each tick also moves by a whole number drawn evenly from 63 down to 64 up. That draw is lopsided by one, which is a mean rise of half a unit a tick, or about an eighth of the water's depth in a day. It is how the spike ran, so I have left it and state it here. A scrap that lies on the sand for 150 ticks becomes spent matter there.
4. **A lit surface shades the water below it**, by an eighth of its lit surface. This changes no body's light while bodies sit in the top cells (see below). It is not nothing: the water's warmth and flow are worked out from the light, so shade moves the currents a little. The code reviewer measured 2,254 units of oil made by day 2 on seed 1 with it and 2,195 without. I have left it in, so that the spike, the development run and the panel are one world.

Matter is closed, as always: every unit is in a body, a scrap or the water. Energy comes in only as light on bodies. The `inert` arm of the same code is Veer's world, body for body (checked by a test through day 12).

## What the spike found, and every setting tried

All on development seeds, so none of it is a result.

| Step | Setting | What happened |
|---|---|---|
| 1 | A separate inherited number, `leaf` (0 to 8 eighths of surface catch light, the mouth that much narrower). Spent matter spread ±3 a tick. Yields 1, 2, 4, 8 on seed 1 | All died by days 11 to 33. Bodies float at the top; the spent matter pooled low. |
| 2 | The same, spread ±63 a tick | Died at yields 1, 2, 4. At 8, alive at day 150, all on light, `leaf` gone from 4 to 7 or 8 and no body eating. |
| 3 | **`leaf` removed.** The mouth itself sets what is left to catch light, so nothing new is inherited. Founder mouth 11, yields 4 to 32 on seed 1 | Died at 4. Alive at 8, 16, 32. |
| 4 | Yields 8 and 16 on seeds 1 to 4, to day 300 | At 8, seeds 2 and 3 died. At 16 all four lived. **Yield 16**, by the rule stated before the spike: the smallest power of two at which founders last to day 100 on all four development seeds. |
| 5 | Founder mouth 6 at yield 16, seeds 1 to 4 | All lived. No body took any oil from another body at any sample. Two tanks went to mouth 1. |
| 6 | `free` first gave every body its whole surface for light. That is not a matched control (a founder would have 16 sixteenths against 5), so it was changed: in `free` every body has a founder's 5 sixteenths, whatever its mouth | Seeds 1 and 2 to day 1,000: every mouth stays at 10 to 12. |
| 7 | Founder mouth 11 at yield 16, seeds 1 and 2, to day 1,000 | See below. |

I did not look for a spread between ±3 and ±63, and will not. Both the spread and the yield are constants I set to make founders live, and they are listed as supplied.

**What the long tanks did.** By day 150 to 300, both tanks held two groups: bodies with mouths of 4 to 8 sixteenths living wholly on light, and bodies with a mouth of 12 and a larger adult size taking 30 to 40% of their oil from other bodies. By day 800 no body in either tank had a mouth wide enough to take only bodies. In seed 1 the wide-mouthed line did not die out: three quarters of the bodies alive at day 800 descend from it. It grew, outnumbered the small-mouthed bodies (81 to 25 at day 600), and then narrowed its own mouth. In seed 2 its descendants narrowed to mouth 9 and are a tenth of the tank. In `free`, where a mouth costs no light, eating fell to 1 to 3% of oil on seed 1 and stayed near 13% on seed 2. So the cost of a mouth is not the only thing that ends eating.

**What the glass showed.** Every body sits in the top layer of the water in every sample and every frame ([day 150](../../evidence/r06-bask/bask-1-day150.jpg)). Oil floats, the light is brightest at the top, and spent matter is returned where the burner is, so nothing a body needs lies anywhere else. The tank is a film at the surface. The tank is also short of matter, not light: about 90% of all matter is in bodies, and a lit body at noon could make a unit every four ticks if it had the matter.

## What the rules already state

These are not findings, whatever the panel shows.

- **Three bands of mouth.** A grown body whose gape is under 16 can swallow nothing. From 16 to 32 it takes a unit particle. Over 32 a particle slips out and it takes only bodies. That is the particle's width and the rule that a mouth loses what is less than half its width. Groups that sit in those bands are the bands.
- **A mouth cannot take a body near its own size.** The widest mouth is three quarters of the body's width, so a body can swallow only bodies under about 0.42 of its own oil (up to 0.44 at some sizes, since widths are whole numbers: a mouth-12 body of 27 oil can take one of 12). A newborn is half its parent's adult size. So a line can eat another's newborns only while its adult size is about 1.2 times the other's or more. Lines of equal adult size cannot eat each other's newborns, though a body that has starved down to a small size can still be taken.
- **The founder is one step from the widest mouth but is not a wide eater.** Its mouth is 11 sixteenths and its grown gape is 26, in the middle band: it takes unit particles and small bodies. The over-32 band is reached by one step of mouth and a few of adult size. The narrow band is five or more steps of mouth away.
- **A wide mouth catches less light.** That is rule 2.
- **Shading costs no body any light here.** The water's code takes a cell's light before that cell's shade is applied, and in the spike all bodies were in the top cells. Crowding costs no light.

What the rules do not state: whether both bands are occupied at once, what each lives on, how long that lasts, and whether it lasts when nothing can change.

## The panel

Eight fresh seeds, 601 to 608, never run before. Small by the owner's decision of 14 December ([roadmap](../../ROADMAP.md)).

| Arm | What it is | Days |
|---|---|---|
| `bask` | The world. Founder mouth 11, as in Veer | 800 |
| `frozen` | Each `bask` tank copied at day 300 and run on with mutation off | 300 to 800 |
| `free` | The control: every body catches light with a founder's 5 sixteenths, whatever its mouth | 800 |
| `bask6` | The world from founders with mouth 6, which start on the light side | 500 |

Thirty-two tanks. `frozen` is part of the panel, not a later fork. Not run: `scramble`, `both` and `inert` (the code keeps them), a second founder for `free` (it is matched to founder 11 only), and thinning a form to five bodies, which is owed only if both forms last.

## What is measured

Each day, for each of the three bands (by the grown gape a body inherited): how many bodies, the oil they kept that day from light, scraps and bodies, and their median adult size. Each day: the share of bodies in the top tenth of the water. At days 300 and 800: every mouth, and for `bask` and `frozen` the band at day 300 of each last-day body's ancestor. Both ledgers are checked every day.

A body's way of living is read from what it has kept in its own life, which is handed to no one, once that is 8 units. An **eater** has at least a fifth of it from other bodies. A **light-catcher** has more than four fifths of it from light. A **wide eater** is an eater in the over-32 band, and a **narrow light-catcher** is a light-catcher in the other two bands. "Ten of each" below means ten wide eaters and ten narrow light-catchers on that day. The same counts are made in every arm. (Changed after the plan review, before the freeze: the first draft counted a whole band as eaters on any day the band took a fifth of its oil from bodies, so one hunter could qualify ten bodies.)

## Predictions

Written after seeing development seeds 1 to 4, so they are forecasts from the spike and not blind.

1. The tank lives without plants or supplied food: bodies alive at day 800 in all 8 `bask` tanks.
2. Two ways of living are present together: ten of each on day 300 in at least 6 of 8 `bask` tanks, and in at most 2 of 8 `free` tanks.
3. They do not last: ten of each on every day from 701 to 800 in at most 2 of 8 `bask` tanks.
4. `frozen`: open. I do not know. With mutation off the wide line cannot narrow its mouth, so this arm can only show whether the two forms last as they stood on day 300, by numbers alone.
5. From founders with mouth 6 no wide eaters arise: never ten on any day, in at least 6 of 8.
6. A film: at least nine in ten bodies in the top tenth of the water on every day from 101, in most tanks of every arm. One development tank (seed 2) had its median body at 0.63 of the height on day 800, so not all.

**A development run made after these forecasts were written.** While testing the runner I ran development seeds 1 and 2 at full length through it by mistake (the rehearsal flag was not passed on to the jobs). It is kept as [dev.jsonl](dev.jsonl) with [its tables](dev.md), and it is not the panel. It already goes against forecast 6: in both `bask6` tanks, and in `bask` on seed 2 for 198 of 700 days, fewer than nine in ten bodies were in the top tenth of the water, and the inherited number for up had gone negative. I have left the forecast as I wrote it.

## What each outcome will be called

Fixed now.

- **Lives with no plants and no supplied food**: bodies alive at day 800 in at least 7 of 8 `bask` tanks. Not "lives on light": matter is the scarce thing, and light sets how fast a body takes back what was burnt.
- **Two inherited ways of living kept**: ten of each on every day 701 to 800 in at least 6 of 8 `bask` tanks, and in at most 2 of 8 `free` tanks.
- **Present together, not kept**: ten of each on day 300 in at least 6 of 8 `bask` tanks and at most 2 of 8 `free` tanks, and ten of each through days 701 to 800 in at most 2 of 8 `bask` tanks. With 3 to 5 the round is "unclear". Both forms are new on day 300 in the sense that no founder is either. The wide eaters are close to the founder (one step of mouth, a few of adult size) and the narrow light-catchers are far from it.
- **How the wide line ends**, for each `bask` tank, from the band on day 300 of each last-day body's ancestor: "turned to light" if at least half of the last day's bodies descend from the over-32 band of day 300, "died out" if none do, "shrank" between. Reported as counts.
- **`frozen`** is read only as a check on numbers: "lasts when nothing can change" if at least 6 of 8 frozen tanks hold ten of each through days 701 to 800, "lost either way" if at most 2 do, "unclear" between. Each seed's pair is tabled.
- **Eaters invented from light-catchers**: ten wide eaters on some day in at least 6 of 8 `bask6` tanks. If not, that is left open, since those founders also start with twice the lit surface.
- **A film**: at least nine in ten bodies in the top tenth on every day from 101, in at least 6 of 8 tanks of `bask`. A film fails the programme's test that the view is worth watching, whatever the counts say.
- Anything between is reported as counts with no name.

With eight seeds these lines are loose. A count of 6 of 8 is the least I will name.

## What the plan reviewers said, and what I did

Both reviews are kept as written: [Opus](plan-opus.md), [Sol](plan-sol.md). They did not see each other's.

- **Both said: stop Bask and run the gut.** Sol outright. Opus unless shading is made to work, since the spike has already shown a film and eaters that are not kept. I am running the panel anyway, once, because it is built, it takes about a quarter of an hour, and a spike on four development seeds is not a result. The gut is round 7.
- **Opus: make shade act on a body's own cell.** Not done. The light a body gets is about fifty times what it can use at this yield, so a cost in light of a few percent would change nothing, and making it bite means lowering the yield, which is tuning a constant I said I would not tune. Rule 4 stays and is listed as doing nothing.
- **Opus: "lives on light alone", "arose" and "lost" each say too much.** Taken: the three names above were rewritten, and the wide line's fate is now read from ancestry.
- **Sol: count each body by what it has itself kept, and use the same diet test in `free`.** Taken (see What is measured).
- **Sol: the tank starts with 1,600 units of oil in founders and 2,720 units of spent matter that we put there.** True, and listed below.
- **Sol: daily shares for the film, a rule for empty tanks, the runtime recorded, paired tables for `frozen`.** Taken.

## The code review before the freeze

One pass by the Codex reviewer, as the owner asked: [its fourteen findings](prefreeze-sol.md). All were acted on before the freeze.

- **Three were the plan's words not matching the code** (shade is not inert, the spread of spent matter is lopsided by one, the lit surface is rounded down before the draw). The code is as the spike ran it, so the words above were corrected and the code left.
- **Six were in the runner and tables**: an empty tank stopped early and would have left its `frozen` copy out; the film line was tested after rounding; a `frozen` tank's film count skipped days 101 to 300; a tank that emptied was not counted as its wide line dying out; medians took the lower of two middle values; the day-300 mouths were not tabled. All fixed.
- **The rest**: the tables now state each named outcome; two sentences about the founder and about how small a body a mouth can take were wrong and are corrected above; four tests that could have passed with the thing broken were made stricter; the page's tally now counts oil kept, not swallowed.

## Supplied, removed and added

Removed: the plants (thirty sites, their growth, capacity and leaf), bloom, the sediment pool, sinking and settling of spent matter. Added by us: rule 2 (the surface that is not mouth catches light, and needs a unit of spent matter in reach), the yield of 16, the ±63 spread of spent matter, and that a scrap on the sand becomes spent matter in place. So the plants were swapped for a contact rule and two constants, not simply removed. Every tank starts with 160 founders of 10 oil and 2,720 units of spent matter placed through the water by us. Everything else is Veer's.

## Kept for later

The council's nine seats did not propose light. Two of them, independently, proposed a gut: an inherited time food stays in the body, with what is not taken up shed as smaller pellets. That is the first candidate for round 7. The plan reviewers are asked to attack the choice of light against it.
