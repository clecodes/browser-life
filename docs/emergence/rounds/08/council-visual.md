# council-visual · Claude Opus 5.5

I looked at the four Shallows frames and the nine r07 frames, and checked which fields a body carries in `model.ts`.

## Why Shallows is worth watching

- **Shapes you can tell apart at a glance.** There are five body plans: thin schooling darts, deep striped discs, a long barred hunter, bell-and-tentacle drifters and shrimp on the floor. Largest to smallest is about 10×, and you can tell them apart by outline alone.
- **Depth means something.** Schools sit high, the discs sit in the weed and the shrimp stay on the sand, so the eye reads the tank in layers.
- **You can see eating.** The `feed` frame shows a crowd converging and a counter. Cause and effect is visible.

The Bud frames lose all three. Every resident is the same green sailed fish at about the same scale. The tank is mostly a one-pixel band at the surface, and an eater differs only by a brownish tint. The most lively thing on screen is the column of spent matter, which reads as snow. Low 702 on days 400 and 800 is better because bodies fill the water, but everything in it is still one creature. The rings overlay adds clutter without saying what anyone eats.

## Drawing anatomy from real state

Draw everything from fields the body already has, and draw it only. Nothing feeds back into the simulation, so state hashes don't change.

| Drawn feature | Computed from | Why |
|---|---|---|
| Body length and size | `width(oil)` | Already true; widen the visual range so a 4-unit and a 60-unit body differ about 4×, not about 1.5× |
| Outline: torpedo vs deep disc | `work` (thrust over half a day) | Bodies that swim a lot get long and fork-tailed, idle ones round. That splits hunters from baskers without a label. |
| Tail fin | `pace` | Inherited push, seen as a fin |
| Sail / dorsal fin area | `frond(oil, mouth)` | The surface that actually catches light. A wide mouth shrinks the sail, so the trade-off is visible. |
| Jaw | the actual `gape`, drawn to scale and underslung when large | An eater's head becomes mostly mouth |
| Skin colour | `life` mix: light → green, scraps → sand, bodies → rust | Continuous, so a mixed feeder looks mixed. No thresholds or classes in the renderer. |
| Belly | `oil/adult` for roundness; a dark silhouette of the last prey, sized by its oil, fading over about 30 ticks after `lastMeal` | You can see who just ate whom |
| Starving | oil close to `need` → greyed out, ribs showing | |
| Birth | a bud that swells to `share × oil` before it splits off | Small young become visible |
| Eye position | `pitch` | Bodies that bite upward or downward look different |

**Camera:** stretch the top tenth of the water to about a third of the screen height, so the surface band becomes a layer you can actually see. Add an animated gulp with a puff of spent matter at each swallow.

**Check before anyone trusts the look:** show 24 unlabelled crops of bodies and ask a viewer to put them in order by measured share of oil from bodies. Drop the mapping if the viewer's order doesn't beat chance on two seeds.

## Round 8

Run the lineage-freeze test (stop mutation in one line or one inherited number at a time) on Bask's `half` tanks, with the full freeze as the control. Ship the anatomy layer as a render-only change, which needs no control. Tinting rust by descent from the day-150 wide eaters answers the open question on screen: whether eaters die out or their descendants narrow their mouths and grow sails. Drop the stop if it keeps wide eaters in no more tanks than plain `half`, which kept none.

**Rounds 9 and 10:**
- **If one stop keeps the eaters:** build round 9 around that, and make round 10 the integrated tank with this anatomy.
- **If only the full freeze keeps them:** build round 10 on Veer's world, where hunters lasted, and spend round 9 bringing light-catching into it.
