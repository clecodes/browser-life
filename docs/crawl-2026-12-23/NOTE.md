# Crawl: bodies that learn to move

23 December 2026. A new world, started with the owner's yes after the Roam climb stopped ("I'm ready for a totally
different angle"). First look only: seen seeds, and nobody but an agent has watched it yet.

**If this works completely, you will see** limp blobs drift for a while, then one lineage flop, then crawl, then its
descendants outrun everything else, moving differently in every run.

## The world

Soft bodies on a strip of seabed, seen from the side: points joined by springs that can squeeze. Inherited wires carry
"always on", "this point touches the ground" or "that spring is squeezed" to a spring. The founder has no wires. There is
no clock, no gait, no named part and no reward for distance. Food rains down thinly and piles up where nobody is.
Squeezing and staying alive cost food. A daughter is laid down where her mother is, so being born carries a family
nowhere (beyond settling into shape, up to about half a unit). Matter is counted in whole units and always adds up.

A body here is a declared thing with a declared birth, unlike the lattice world, where bodies are inferred.

## What happened

| Seed | When crawling took hold | Middle speed soon after | Middle speed at 1,000,000 steps |
|---|---|---|---|
| 1 | between 200,000 and 300,000 | 4.3 | 6.0 |
| 2 | before 100,000 | 2.1 | 7.3 |
| 3 | not in 1,000,000 | | |
| 4 | about 500,000 | 1.1 | 7.2 |

Speeds are units per 1,000 steps; the founder is 2 units long. The founder's own mutants crawl about 1 time in 75 after
one to three copy errors. The usual first wire is "when this foot touches down, squeeze this spring".

**Is it real crawling?** At the end of each run every traveller was laid down alone. The middle speed was 6.7 to 7.6 as
they were, and 0 with their wires cut or with no grip on the ground. Earlier the same day, with friction switched off for
whole worlds, nobody travelled on any of four seeds and two of the worlds died out.

**What was wrong on the way.** The first version could make energy from nothing when many springs met at one point. The
Codex review found it, and it is fixed and tested. Two other corrections (paying for all spring work, and a fair order at
shared food) changed the histories, so the four seeds ran three times: 4, 3 and 3 of 4 learned to crawl. Only the last
set is in the table. The gravity, squeeze strength and spring speed were chosen because first steps are commoner there;
at the first settings tried they were about 1 in 600.

## Not shown

- Fresh seeds.
- Whether it keeps going. Speed was still rising at a million steps, but this may only be one skill getting better.
- Whether ways of moving replace each other, or different ones live side by side.

## See it

`pnpm dev`, then `/crawl/`. Tools are in `experiments/crawl/`: `mutants.ts` (can the founder take a first step), `pays.ts`
(does crawling pay), `look.ts` (one world with the controls) and `film.mjs`.
