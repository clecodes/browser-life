# council-physics · Sol 6.2 (High)

## Round 8 · Limit how fast bodies can turn light into oil

Use **Bask with equal fission**. Replace the supplied rule that light-driven oil production keeps increasing with body surface. Model a transport bottleneck: as a body gets thicker, absorbed energy takes longer to reach its interior. In the existing uptake calculation, use `min(area16[oil], area16[16]) × (16 − mouth)`, rounded down after dividing by 16, for the productive surface. Sixteen oil is the proposed crossover. Keep actual surface for shading, the existing light field and spent-matter drift, and the inherited mouth, adult size, and steering. A successful uptake still converts exactly one nearby spent unit into one oil unit, using the existing deterministic draw. Whole swallowing and its fit rule stay.

A light specialist can divide small and devote more surface to production. A hunter needs both bulk and a wide mouth: an eight-oil newborn fits even the widest mouth only once its pursuer reaches 20 oil. Past 16 oil, adding bulk buys gape but cannot buy back the light lost to a wide mouth, while upkeep keeps rising. A hunter can pay that difference with meals. This is a hypothesis about coexistence. If prey shrink enough for one small form to harvest light and eat them efficiently, the trade-off has failed.

Through the glass, I’d expect recurring divisions among small, tall-sailed bodies, with larger, short-sailed bodies moving among them and visibly swallowing young. Both should still be visible late in the run.

**Test.** On eight unseen seeds, fork Bask at day 150. Apply the cap to one copy and leave the other on Bask’s original uptake rule. Keep mutation on in both. On every day from 451 to 550, require at least ten grown light-catchers and ten grown eaters by round 7’s diet thresholds, pooling eater gape classes. Log actual non-offspring meals and prey sizes. Drop the mechanism unless at least five capped tanks pass and the cap produces at least three more passes than control.

If it passes, use round 9 to test assembly from Bask founders with the cap active from tick one, then build round 10 around the validated tank with visible uptake and swallowing. If it fails, use round 9 to retest Veer’s coexistence with mutation on and build round 10 around Veer’s resident lineages.
