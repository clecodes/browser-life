# reflect-opus · Claude Opus 5.5

## Council critic: round 2 reflection

**The main obstacle: edibility is still a ladder.** The bite rule orders bodies along one axis, bone. Each step up adds foods and loses none. The heavy type eats everything the light type eats, plus the light type. Diet by type was only 0.09 above shuffled, and no type has a food of its own. Lime didn't break the ladder. It limited how many bodies can stand on the upper steps.

What holds the two types together, then, is the tank's lime supply, not anything about the two types themselves. Check 2 points the same way: the heavy type does worse when rare, because a few bodies can't keep lime circulating near the surface. Coexistence that depends on the predator being common is the opposite of protection when rare. Changing locomotion or steering on top of this ladder would only produce better climbers. That was round 1's diagnosis, and round 2 confirmed it from a new angle.

**The next discriminating change is candidate 2, built around a trade-off rather than size for its own sake.** Make edibility a size window set by one inherited integer, gape:

- A body can swallow an item only if the item is no wider than its gape.
- The mouth's mesh grows with its gape, so particles smaller than about gape/4 pass through uneaten. A wide mouth loses the bloom.
- Gape needs bone to hold it open, which keeps lime meaningful.
- Bodies take up space in proportion to their mass and push each other apart, so being large costs room and a small body can escape by being somewhere else.

**The control is the same world without the lower bound** (mesh fixed at 1), where a large mouth still eats small food and the ladder comes back. Gape is supplied, so that alone wouldn't make an outcome emergent; the claim is only that the lower bound is the cause. The call would be: emergent only if the windowed arm shows diet by type at least 0.25 above shuffled **and** mutual recovery in two thirds of tanks, and the control shows neither.

Sized bodies also answer the eyes review: types would be visible without an overlay.

**Candidate 1 is worth doing, but not as the round.** Even a clean result only describes a mechanism we supplied. Run it as a pre-registered reference arm on frozen Lime (mutation on, culled matter left in place), so the "lime caps the predator" hypothesis gets a fair test at little cost.

**Candidate 3 comes too early.** Evolved steering on a ladder gives an arms race along one axis, hunting and fleeing that are faster but still not niches. It should come after a trade-off exists for steering to exploit.

**The roadmap order should change:**

1. Round 3 takes mouth geometry and body extent from round 4.
2. Embodied locomotion with evolved steering moves to round 4.
3. Morphogenesis from tiles moves to round 5.
4. The rest shifts by one round.

This also addresses the "retire point bodies" exit condition: one specialist advantage was shown, mutual invasion was not.
