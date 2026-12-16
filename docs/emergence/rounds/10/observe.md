# Round 10: what I looked at first

Development seeds 1 and 2 only. Nothing here is a panel. Made with [observe.ts](observe.ts) and [kin.ts](kin.ts); the raw censuses are in [spike/](spike/).

Round 9's rule chose the base for the last tank: Veer's world as it was (thirty plants, one-unit particles, no light-catching, a lift of 16 for every body). Both critics then said the thing nine rounds have not asked is whether Veer's hunters are made by the tank or handed to it. So the first look is at the founders.

## Which founders can swallow their own kind

From the model's integer tables, for a body with the founders' adult size of 16, which lives between 4 and 16 units of oil. A mouth takes what is no wider than itself and no narrower than half of itself; a particle is 16 wide.

| Founder mouth, sixteenths of the body's width | Takes a particle at oils | Pairs of its own kind that fit (eater's oil > eaten's oil) |
|---|---|---|
| 7 | 13 to 15 | none |
| 8 | 8 to 15 | none |
| 9 | 6 to 15 | none |
| 10 | 5 to 15 | none |
| 11 (every tank since round 3) | 4 to 15 | 13>4 14>4 15>4 |
| 12 (the top of the range) | 4 to 15 | eleven pairs |

A body at 16 divides before it feeds, so the table stops at 15. (The first version of this table counted 16, as the skeptic seat pointed out; that listed one pair for a mouth of 10 and two more for 11.)

So the founders every tank has started from can swallow their own starving kin once they have grown to 13 units. Founders with a mouth of 10 or less cannot swallow each other at any size.

## What tanks do from each founder

Veer's world, 600 days, mutation on unless said. "Hunter" and "sipper" are read from what a grown body kept in its own life (a fifth or more from bodies not its own young; four fifths or more from particles and scraps). 

| Founder mouth | Seed | First body swallowed that was not the eater's young | First day with ten hunters | Day 100: hunters, sippers | Day 300 | Day 600 | Median mouth at day 600 | Hunters' and sippers' median adult size at day 600 | Share of kept oil from bodies, days 551 to 600 |
|---|---|---|---|---|---|---|---|---|---|
| 11 | 1 | day 1 | day 2 | 35, 103 | 18, 131 | 19, 100 | 12 | 40 and 20 | 17% |
| 11 | 2 | day 1 | day 3 | 41, 103 | 27, 114 | 15, 123 | 11 | 44 and 20 | 15% |
| 9 | 1 | day 4 | day 116 | 2, 185 | 29, 104 | 27, 103 | 12 | 32 and 20 | 14% |
| 9 | 2 | day 5 | day 44 | 42, 123 | 17, 121 | 26, 106 | 12 | 40 and 20 | 16% |
| 8 | 1 | day 4 | day 7 | 23, 159 | 33, 111 | 23, 108 | 12 | 42 and 20 | 16% |
| 8 | 2 | day 8 | day 50 | 11, 171 | 23, 128 | 22, 118 | 12 | 34 and 18 | 13% |
| 9, mutation off from the first tick | 1 | none | none | 0, 165 | 0, 172 | 0, 179 | 9 | – and 16 | 0% |
| 9, mutation off from the first tick | 2 | none | none | 0, 144 | 0, 155 | 0, 165 | 9 | – and 16 | 0% |

Bodies with each mouth, founders with a mouth of 9, mutation on (mouths of 7 or less, 8, 9, 10, 11, 12):

| Seed | Day 50 | Day 100 | Day 150 | Day 200 | Day 300 | Day 600 |
|---|---|---|---|---|---|---|
| 1 | 1, 22, 226, 117, 4, 0 | 0, 4, 82, 213, 67, 12 | 0, 0, 21, 40, 87, 232 | 0, 0, 0, 8, 38, 222 | 0, 0, 1, 1, 50, 197 | 0, 0, 0, 12, 54, 178 |
| 2 | 0, 1, 107, 137, 32, 70 | 0, 0, 46, 105, 42, 131 | 0, 6, 41, 91, 81, 89 | 0, 0, 26, 46, 63, 122 | 0, 1, 6, 73, 36, 153 | 0, 0, 1, 7, 26, 226 |

## What the look says, on two seeds

- **With the usual founders there are ten hunters by day 2 or 3.** Nothing had to evolve first. That fits "given".
- **Founders with a mouth of 9 live, and with mutation off nobody is ever swallowed.** About 300 sippers for 600 days, every one with a mouth of 9. This is the tank without hunters that no round has had.
- **With mutation on, the same founders make hunters.** The first swallow of a body that was not the eater's young is on day 4 or 5, ten hunters by day 116 and day 44, and from about day 200 the tank reads like Veer's: about 20 to 45 hunters with an adult size of 30 to 40 beside about a hundred sippers with an adult size of 20.
- **Every mouth goes to the top of the range.** By day 600 the median mouth is 12 in five tanks of six, hunters and sippers alike. So the two ways of living differ in adult size and not in mouth, and the distance from founders who cannot hunt to a tank with hunters is two or three steps of one inherited number.
- **A mouth of 8 also lives**, and does the same. Seed 2 from a mouth of 8 is the slowest of the six: hunters' adult size is still 34 at day 600.
- **"First day with ten hunters" is noisy early.** A young body that has kept 8 units and swallowed one starving neighbour counts. The window count (ten on every day of the last hundred) is the one to trust.

## A look the council asked for: is a hunter a kind, or a stage of life?

Asked for by the wildcard seat, run before the plan was written, on the same two development seeds ([clone.ts](clone.ts)). The tank from founders with a mouth of 9 was run to day 600. The median inherited numbers of its grown sippers and of its grown hunters were taken, field by field. Two new tanks were then started on the same seed, each from 160 founders of one of those two genomes, with mutation off, for 600 days.

| Seed | The sippers' genome | The hunters' genome | The source tank at day 600: hunters, sippers | A tank of the sippers' genome alone: bodies; hunters and sippers by diet, days 50 to 600 | A tank of the hunters' genome alone |
|---|---|---|---|---|---|
| 1 | mouth 12, divides at 20 | mouth 12, divides at 32 | 27, 103 | about 310; 4 to 10 hunters, about 150 sippers | about 100 bodies, none of which ever divides |
| 2 | mouth 12, divides at 20 | mouth 12, divides at 40 | 26, 106 | about 305; 2 to 5 hunters, about 150 sippers | 84 bodies falling to 70, none of which ever divides |

- **Mostly a kind.** One genome of sippers gives a few bodies that count as hunters by diet, because a grown sipper with a mouth of 12 can swallow a starving one. It gives 2 to 10 of them where the living tank has about 26. So most of a living tank's hunters are there because of what they inherited.
- **The hunters' genome cannot live alone, and does not die either.** A body that divides at 32 or 40 with a mouth of 12 can take a particle only while it holds 20 units or less. Above that a particle slips out and only a body fits. Alone, these bodies hang at about that size for 600 days. None reaches the size to divide, so by the panel's rule none is "grown" and none counts as anything. Nothing ages in this world, which is why they are still there.
- Two seeds, one genome per class taken as a median. This is a look and stays one.
