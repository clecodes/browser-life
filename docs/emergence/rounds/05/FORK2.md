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
