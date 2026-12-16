# council-ecology · Claude Opus 5.5

## Ecology seat: a gut that leaks (the rate–yield trade-off)

**Mechanism.** Swallowing stops being instant digestion. A swallowed item goes into a gut that can hold a fixed share of the body's oil. Each tick the body takes ⌊k·remaining⌋ of the item's oil, rounded stochastically. Each body inherits one number, **retention r**: how many ticks an item stays before it is voided. Whatever is left in the item is voided where the body is, as a loose particle of the same substance. Its width is the cube root of what it still holds, measured on the same scale as bodies. A full gut cannot swallow. To make partial digestion possible, oil goes to 16 sub-units per particle.

**Trade-off.** A short r means many items a day, each giving a small part of its oil. A long r means few items, each nearly emptied. When food is crowded a short r wins; when it is sparse a long r wins. No body can do both, because the gut is the handling time. The tank already runs at the edge of matter, which is where this trade-off bites.

**What it could show that no rule states.** Fast feeders make food of many sizes. The leftovers are smaller than 16, so a mouth narrower than 16 now has something to eat. Gape is already inherited. If a lineage with gape below 16 and a long r lives on voided remains, that is a third way of living that no rule names. It would be a dung feeder whose food is made by another lineage's inherited number, not by the author.

**Through the glass.** Each body is drawn with its gut contents as an inner dot. Behind fast feeders lie trails of dimmer, smaller pellets, shaded by the oil they hold. Small bodies follow the fast feeders or work over the floor. What a body lives on becomes visible.

**Removes:** the single supplied food size, and digestion that is free and instant. **Keeps:** plants, the mouth window, steering, the hunters.

**Author choices.**
1. k, the share taken per tick. It decides whether anything worth eating is voided at all, so it decides the outcome. Set it once, before the panel, so that the founders' r extracts about half an item.
2. Gut capacity.
3. The sub-unit resolution.
4. The rule for the width of voided remains.

One new channel and one inherited number; no named foods or roles.

**Panel (unseen seeds).**
- `gut`: the full rule.
- `gut-mute`: r is inherited, but every body digests with the founders' r. This is the arm where the new thing cannot act, and it is the null: on my measure it should give mutational scatter only.
- `no-void`: leftovers go straight to the sediment. This is the one fork that removes the cross-feeding food.
- A mutation-off fork at day 400.
- A rarity arm: at day 400, remove all but five of each cluster, with their matter returned to the water and counted.

**Measure.** Clusters in the joint (gape, r) distribution, each with at least 10 bodies on every day of the late window and at least three quarters of children in their parent's cluster. First check the measure on a planted three-line tank.

**I am wrong if:**
- `gut` does not give 3 or more clusters in at least 8 of 12 tanks;
- `gut-mute` matches `gut`;
- `no-void` keeps the third cluster, in which case it is not cross-feeding;
- the cluster with gape below 16 fails to persist with mutation off, or does not return from five bodies.
