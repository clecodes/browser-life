# Round 5 · a second fork: do the hunters replace themselves?

[Results](RESULTS.md) · [The first fork](FORK.md) · [Looks made afterwards](checks/after.md)

Written on 14 December 2026, before it was run on any seed.

## Why

After the panel I counted, in every long arm, that the large-mouthed form's own births fall short of its deaths, and that wide-mouthed children of small-mouthed parents make up the difference. I wrote that the hunters "do not replace themselves" and are "kept up by mutation", called it the round's real finding, and handed it to both critics as a fact.

A reviewer of the closing records pointed out that the count cannot show that. Any form that holds a steady number while new members arrive from outside must have births below deaths, by exactly what arrives: the count is an identity. Checked against my own table it is one (`shadow`, days 201 to 400: 5.9 arrivals a day over a standing 551 bodies is 0.011 a body a day, and the shortfall I reported is 0.011). It says nothing about whether the form would last with no arrivals. A form that sustains itself and a form fed by mutation give the same count.

## The fork

`shadow`, which is Veer's world, on the panel's seeds 501 to 512. Each tank is replayed from its seed to the end of day 400 and forked there with mutation switched off, by the fork the world already has (`tank.fork(0, { mutate: false })`). From then on every child is an exact copy of its parent, so no small-mouthed parent can bear a wide-mouthed child. The fork runs to the end of day 800. Nothing else is changed and no body is removed.

The replay's census for days 1 to 400 must equal the panel's for the same tank, day for day, or nothing is read.

## The reading, fixed now

The count is the one used throughout: tanks of twelve with at least ten large-mouthed bodies (middle and large mouths together) on every day from 701 to 800. With mutation on, the panel's `shadow` tanks gave 12 of 12 on those days.

| With mutation off | Reading |
|---|---|
| 10 or more | The large-mouthed form replaces itself. Births below deaths was the arithmetic of arrivals, and "kept up by mutation" is withdrawn. |
| 3 or fewer | The large-mouthed form is kept up by mutation: without new wide-mouthed children it dies out. |
| 4 to 9 | It replaces itself in some tanks and not in others. The count is given and neither sentence is used. |

A form with a shortfall of 0.011 a body a day and no arrivals would halve about every 63 days, so 300 to 400 days is long enough for the two to come apart.

Also reported: the median number of large-mouthed bodies at days 400, 500, 600, 700 and 800 with mutation off and on; tanks with none at day 800; and whether the small-mouthed form kept ten on every day (if it did not, the tank is named, since hunters with no prey say nothing about replacement).

## What this cannot show

Whether the form recovers when made rare. The world of this round has no way to remove bodies from a tank, and I am not adding one after the panel. Switching mutation off also stops the small-mouthed form from changing, so a hunter that lasts here lasts against prey that cannot evolve away from it. One world, twelve seeds, one day for the switch.

## What it found

Run on 14 December 2026 from the commit this plan was made in (`903cb102`; the checkout was at `c1b399e1`, which changes no file the fork reads). [Counts](checks/alone.md). The replay's census equals the panel's on every one of days 1 to 400 in all twelve tanks.

**Tanks with ten large-mouthed bodies on every day from 701 to 800: 11 of 12 with mutation off.** By the table above: the large-mouthed form replaces itself, births below deaths was the arithmetic of arrivals, and "kept up by mutation" is withdrawn.

| | Day 400 | 500 | 600 | 700 | 800 |
|---|---|---|---|---|---|
| Median large-mouthed bodies, mutation off | 47.5 | 37.5 | 35.5 | 37 | 33 |
| Mutation on (the panel) | 47.5 | 44 | 42.5 | 40.5 | 37 |

- The tank that failed the count (seed 501) dipped to 9 and ended with 19. No tank had none at day 800.
- The small-mouthed form had at least 40 bodies in every tank on every day after the switch.
- Each tank sorted down from 131 to 158 exact kinds of body at day 400 to between 2 and 4 by day 800, and on no later day were there more kinds than at day 400, which is the check made that mutation was off.
- In two tanks the hunters rose: 502 from 48 at day 400 to 78 at day 800 (114 at the most), 508 from 51 to 73 (162 at the most).
- The worked example under "Why" used end-of-day headcounts. Per body-day lived, `shadow` over days 201 to 400 had 0.0106 arrivals and a shortfall of 0.0108, and 27 fewer hunters at the end.
- The first launch ran no tank: the command that starts the jobs failed before any began. It was relaunched with a different launcher and the same script.

What stays unknown is in [the results](RESULTS.md#a-second-fork-do-the-hunters-replace-themselves): this is one arm, one switch day, census only, with prey that could gain no new inherited variant, and it does not test recovery from rarity. Rounds 2 and 3 had made the same kind of copy for Lime and Gape, for 200 days.
