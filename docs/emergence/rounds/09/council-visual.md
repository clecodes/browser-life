# council-visual · Claude Opus 5.5

# Round 9: visual design and the aquarium seat

I looked at seven Shallows frames, live and `both` for seed 805, the live lines view, and Veer 404 on day 900.

## What makes Shallows worth watching

- **You can tell what a fish does from its outline, even at thumbnail size.** The silverside is a sliver. The grazer is a deep disc. The lancer is a torpedo with a forked tail. The jelly is a pulsing bell and the shrimp is a squiggle on the sand. Diet and depth can be read straight off the shape.
- **Sizes differ by about ten times.** The lancer is roughly 8 silversides long. In every emergent frame, bodies differ by perhaps 2 times.
- **Each depth is a place with its own residents.** Schools sit in the middle water, grazers in the weed, shrimp on the sand.
- **There are events.** A school turns, a mouth closes, a body follows a meal.

The tanks we have use one striped green disc for every body, tinted a little. In `live` 805 on day 550, about 150 identical discs are spread over the depth. In `both` they sit in a strip under the surface above a column of falling matter. A viewer cannot tell an eater from a light-catcher: the rings were needed to see that, and even the rings showed lineage rather than diet.

## Drawing a body from its own state

Each part of the drawing should be a smooth, deterministic function of fields the body already has (`model.ts` Body). It needs no class, no threshold and no table, and it changes no rule.

1. **Size, exaggerated.** Screen length ∝ oil^0.6 instead of the cube root. In Veer the two ways of living differ by adult size rather than mouth (observation note), so size contrast is the main cue there. A hunter at 40 to 120 oil should look 3 to 4 times a sipper at about 20.
2. **Outline from thrust.** Elongation (from about 1.0 to 2.5) comes from `work` divided by width. Tail fork and tail area come from `pace`. Bodies that thrust hard become torpedoes; drifters become discs and bells.
3. **Jaw from gape.** The head opening is mouth × width, drawn to the same scale as everything else. Its angle comes from `pitch`: upturned if bites come from above, underslung if from below. This one cue would show the dive toward food that evolved in Veer.
4. **Skin from what it has eaten over its life.** Use the four shares in `life` (bloom/scrap/light/flesh), blended continuously:
   - light: translucent green fins, plus a dorsal sail whose area is the share of surface that is not mouth;
   - particles: silver with speckles;
   - flesh: dark back, pale belly, a red gill bar;
   - scrap: brown mottling.

   A mixed diet gives mixed skin, which fits plants-and-light, where most bodies eat a mix.
5. **Condition.** Belly roundness comes from oil/adult. A pinched waist appears near division and a gaunt outline near the starvation line. A brief gut glow from `ate` shows a meal, and a visible gulp when a body is swallowed shows predation directly.

## Tests that the drawing tells the truth

- **Blind sort.** Give a reviewer 24 unlabelled crops and ask for two groups. The grouping should match diet split at the median flesh share above chance.
- **Uniform tank.** A `stop` copy of a tank with a single way of living must look uniform. If the renderer still shows variety there, the variety is the renderer's, not the tank's.

## Rounds 9 and 10

**Round 9:** run plants-and-light against Veer alone, 8 fresh seeds, founders with mouth 11. Plants-and-light is the only arm with bodies through the whole depth and mixed skins.
- **Drop it** if its wide eaters do not last with mutation on and in a mutation-off copy (under ten on any day from 451 to 550) in at least 5 of the 8 tanks where Veer's do.

**Round 10:** stake it on Veer today, with this drawing layer. Veer's plants give the tank places and its two forms already last; the drawing makes them visible.
- **Without an overlay, a viewer should see** big torpedoes with wide, underslung jaws diving on clouds of small silver sippers among the plants, and bellies filling and splitting.
- **If plants-and-light passes,** use it instead and add green sails.
