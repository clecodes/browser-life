# Round 6 · Bask: the plan

Written 14 December 2026, after a spike on development seeds 1 to 4 and before any fresh seed was run. [Why light was chosen](SELECT.md) · [the council's nine reports](brief.md) · [the spike's scripts and logs](spike/)

## The question

Every tank so far has been fed by us: thirty plants turn spent matter into food particles, and bodies eat the particles and each other. Can that be taken away? And if a body must choose between a mouth and a surface that catches light, does one founder's descendants come to live in two ways, some on light and some on bodies, and do both ways last?

## The world

Bask is [Veer](../04/RESULTS.md) (round 4) with four changes. Nothing is added to what a body inherits.

1. **No plants and no supplied food.** The thirty plants, their bloom and the sediment they drew on are gone.
2. **What is not mouth catches light.** A body's `mouth` is an inherited number from 1 to 12: its mouth is that many sixteenths of its width. The rest of its surface, (16 − mouth) sixteenths of 16 × oil^(2/3), is lit. Each tick, with a chance of light where it is × lit surface × 16 in 2^22, it turns the nearest unit of spent matter within its reach into one unit of oil. With no spent matter in reach, nothing is made.
3. **Spent matter stays in the water.** Each unit a body burns is released where the body is, as before. It no longer sinks and settles: it drifts with the water and spreads up and down (up to 63 units a tick each way). A scrap that lies on the sand for 150 ticks becomes spent matter there.
4. **A lit surface shades the water below it.** This turns out to do nothing (see below).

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
- **A mouth cannot take a body near its own size.** The widest mouth is three quarters of the body's width, so a body can swallow only bodies under 0.42 of its own oil. A newborn is half its parent's adult size. So a line can eat another's young only while its adult size is at least 1.19 times the other's. Lines of equal adult size cannot eat each other's young, and eating between them stops by geometry.
- **A wide mouth catches less light.** That is rule 2.
- **Shading does nothing here.** The water's code takes a cell's light before that cell's shade is applied, and all bodies are in the top cells. Crowding costs no light.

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

Each day, for each of the three bands (by the grown gape a body inherited): how many bodies, the oil they made that day from light, scraps and bodies, and their median adult size. Each day: the height in the water above which 90% of bodies sit. At days 300 and 800: every mouth, and for `bask` the band at day 300 of each day-800 body's ancestor. Both ledgers are checked every day.

**Eaters** means bodies in the over-32 band on a day when that band took at least a fifth of its oil that day from bodies. **The rest** means all other bodies.

## Predictions

Written after seeing development seeds 1 to 4, so they are forecasts from the spike and not blind.

1. The tank lives without plants or supplied food: bodies alive at day 800 in all 8 `bask` tanks.
2. Two ways of living arise: at least ten eaters and ten of the rest on day 300 in at least 6 of 8 `bask` tanks, and in no `free` tank is there a group of ten outside the over-32 band.
3. They do not last: ten of each on every day from 701 to 800 in at most 2 of 8.
4. `frozen`: open. I do not know. If both last with mutation off where they do not with it on, the two-form tank is one that selection leaves; if they are lost anyway, the eaters eat themselves out.
5. From founders with mouth 6 no eaters arise: never ten eaters, in at least 6 of 8.
6. A film: 90% of bodies in the top tenth of the water on every sampled day in every tank of every arm.

## What each outcome will be called

Fixed now.

- **Lives on light alone**: prediction 1 holds in at least 7 of 8.
- **Two ways of living kept**: ten eaters and ten of the rest on every day 701 to 800 in at least 6 of 8 `bask` tanks, and no such tank in `free`.
- **Arose, not kept**: prediction 2's count holds and the line above fails. Then `frozen` says which: "kept only when nothing can change" if at least 6 of 8 frozen tanks hold ten of each through days 701 to 800, "lost either way" if at most 2 do, and "unclear" between.
- **Eaters invented from light-catchers**: ten eaters on some day in at least 6 of 8 `bask6` tanks. Otherwise the eaters of `bask` are called **carried over** from a founder that could already eat.
- **A film**: prediction 6 holds. A film fails the programme's test that the view is worth watching, whatever the counts say.
- Anything between is reported as counts with no name.

With eight seeds these lines are loose. A count of 6 of 8 is the least I will name, and 3 to 5 of 8 is "unclear".

## Supplied, removed and added

Removed: the plants (thirty sites, their growth, capacity and leaf), bloom, the sediment pool, sinking and settling of spent matter. Added by us: rule 2 (the surface that is not mouth catches light, and needs a unit of spent matter in reach), the yield of 16, the ±63 spread of spent matter, and that a scrap on the sand becomes spent matter in place. So the plants were swapped for a contact rule and two constants, not simply removed. Everything else is Veer's.

## Kept for later

The council's nine seats did not propose light. Two of them, independently, proposed a gut: an inherited time food stays in the body, with what is not taken up shed as smaller pellets. That is the first candidate for round 7. The plan reviewers are asked to attack the choice of light against it.
