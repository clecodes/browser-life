# council-wildcard · Claude Opus 5.5

# Wildcard: break the ladder, not the space

## The premise I'd challenge

Rounds 1 and 2 did not fail for lack of space or of body shape. They failed because **every inherited trait that matters is monotone**. Bone is both weapon and armour. More bone means more you can eat and less that can eat you. A single ordered trait always gives a ladder: one winner, or at best a capped predator above a fast prey, which is exactly what Lime found.

The obvious round 3 gives bodies size and extent in space. That keeps the order: bigger still bites smaller. Bodies may sort by depth, but the top of the ladder can follow its prey there. Nothing in that plan gives the prey **something the predator cannot take**. Prey currently have no defence that isn't also offence.

## Proposal: a lock-and-key bite

Keep the Lime world. Replace "may bite if more bone and twice the mass" with this: a body may bite another only if it has the bone and the mass, **and** its inherited *key* (8 bits) is within Hamming distance *t* of the target's inherited *lock* (8 bits, a separate string). Both strings mutate one bit at 1/16 at birth. Plants and loose particles stay open to every mouth.

- **Why rarity pays:** hunters drift toward the common lock, so a rare lock is safe. That is negative frequency dependence from a matching rule (Holland's Echo, host–parasite models), not from a diet table.
- **Why a viewer can tell types apart:** draw the lock as the body's pattern or hue. It is real state, and it is the trait that decides who can bite whom. The existing red bite strokes then join one pattern to another, so the food web shows on the glass with no overlay.
- **Why it is not tuning:** it adds a new representation of interaction, and with it a second axis of heredity that is not ordered.

## What the author still chooses, and whether it decides the outcome

- **Width and distance (8 bits, *t*):** these set the upper limit on how many lock classes can exist, roughly 256 divided by the size of the match ball. That is authored, and it bounds the diversity. **Say so.**
- **Frequency dependence:** the matching rule makes rarity favourable by design. "Rare locks recover" is therefore half-supplied.

## What no rule states

- How many lock classes actually persist.
- Whether lock classes **then diverge** in depth, recipe or diet: does a safe lock let a boneless line climb to leaves?
- Whether recovery holds in both directions for *ecological* types, not just colours.
- Cycles versus steady states.

## Clearly better than the obvious plan if

Pre-register three arms on unseen seeds:

1. **Lock-and-key.**
2. **Keyless bite** (the Lime rule): predicted ladder.
3. **Keys re-drawn at random each birth** (no heredity): predicted no structure.

The proposal wins if arm 1 shows at least three persistent pattern classes and two-way recovery in at least two thirds of tanks, both arms 2 and 3 fail, **and** diet by pattern beats shuffled by at least 0.25. That last bar is the real finding: patterns becoming niches. If the classes differ only in colour, that's a Red Queen of labels, and I'd report it as a failure.

## On the programme

"Recovers when rare" assumes discrete types. If the classes blur into one another, measure the turnover of lock classes over time as well.
