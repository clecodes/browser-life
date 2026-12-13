# council-visual · Claude Opus 5.5

## Visual seat: round 3

**Why Shallows is worth watching.** You can sort its residents by silhouette from across the room: the torpedo, the deep disc, the bell and the shrimp all have different outlines. Size spans about five times. Each kind also has its own way of moving: schools in lanes, jellies pulsing and drifting, shrimp on the sand, big fish cruising mid-water. Each kind holds its own depth band, and the patterns are bold and high in contrast.

The Lime frames have none of this. Every body uses one fish outline at nearly one size, because length goes as cbrt(mass) with a small constant (`look.ts:33`). The plates and beak cues (`look.ts:96,133`) disappear at tank scale. Both types press into one strip under the surface. The rings frame shows that blue and orange bodies are mixed in that strip and look the same. Lime-27 reads as a different world only because the whole tank changed (bodies on the sand, plants cropped), not because the bodies differ.

**The proposal: anatomy drawn from measured state and its recent history, with no lookup by type.** Each mapping is continuous, has no thresholds, and is fixed in writing before the panel.

1. **Outline from how it moves.** An exponential running average (EMA) of speed sets the outline: fast bodies become long and thin with a forked tail, still bodies deep and round. The rate of turning sets the size of the side fins. Lift (oil against bone) tilts the posture, tail down when the body is heavy.
2. **Mouth from what it has eaten.** A lifetime EMA of diet shares shapes the head. A high flesh share gives a forward jaw and a pointed head. Bloom gives a small mouth that points up, leaf a downward beak, scraps chin barbels. A body only looks like a hunter if it has actually hunted.
3. **Colour from what it has eaten.** Bloom tints yellow-green, flesh red, leaf green, like a flamingo. Saturation follows how fast it is taking food in.
4. **Age as wear.** Age frays fins and dulls colour, and each bite survived leaves a scar. The light type lives about a day and would look small and fresh; the bony type lives about 50 days and would look large and weathered. That difference is already in the data and is invisible now.
5. **Size with real range.** Raise the length scale so that a 3:1 mass ratio reads at a glance.
6. **Bites as events on bodies.** The eater lunges with its jaw open, the prey bursts into oil drops, and the eater visibly takes them in. This replaces the red stroke, which viewers did not see.

**What the author still chooses:** every mapping and its gain. These choices do not touch the dynamics, but they do decide what is visible. A mapping can make continuous variation look like separate kinds. Two checks guard against that:
- **Clone arm.** Bodies in a clone tank must look alike.
- **Blind sort.** Viewers sort unlabelled frames, and their groups are compared with the inherited types. Count success only when they agree beyond chance.

**The constraint I'd hand the other seats:** the drawing can only show differences that exist in the state. A point with oil, bone and position has about three honest axes, and the two types already share depth. Round 3 should therefore give a body at least one inherited quantity that has a physical effect and is also drawn. An example is a split of each body's matter between fin, shell and gut: it would set drag and top speed, bite reach and what the body can digest, and it would also set the outline. Then the drawing is honest by construction. If two ways of living arise, they will look different, because the same number that sets how a body lives also draws it.
