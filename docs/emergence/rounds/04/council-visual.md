# council-visual · Claude Opus 5.5

Seat: visual design and aquarium experience. I looked at all eight frames and at `look.ts`.

## Why Shallows is worth watching

- **Silhouette carries the kind.** Banded deep-bodied fish, slim schoolers, a torpedo, jellies with bells and shrimp all read as different shapes even in grey.
- **Each kind has its own tempo.** Schools move together, the torpedo cruises, the bell pulses and the shrimp crawl.
- **The whole tank is used.** Life fills it from the surface to the sand, and sizes span about ten times.

The Gape frames show the opposite. Every body is the same template (`paint` in `look.ts`) at a different scale. Colour does most of the work, and it shows diet, which is the rule restated. The bottom two thirds of the tank are stage scenery. Day 400 (301) looks the same as day 200. The collapse (332 to 343) shows the gulpers going from many to few to none, but no gulper looks hungry on the way there. The tank simply empties. There's no starvation on screen.

## Proposal: anatomy as a gauge

Every drawn feature should be a smooth, steadily rising function of one quantity in the hashed state. No thresholds, because a threshold in the renderer is a species table.

| Feature | Driven by | Why |
|---|---|---|
| Length | cube root of oil (kept) | to scale, honest |
| Body shape: slim vs round | a long-window average of thrust per tick (a new hashed field, not the current short-lived `swum`) | Cruisers come out slim and drifters round. It integrates a life the rule doesn't fix. Gape's surface row would draw as round floaters and the plume-chasers as slim. |
| Belly swelling / pinched flanks, visible ribs | oil over adult size, and ticks since last meal | Starvation becomes visible. Day 332 would show a row of shrinking, hollow hunters. |
| Jaw: shape and how far it juts | gape (kept, made bolder) | It's the inherited trait, so it should dominate the head. |
| Tail and fin area | the same thrust average | Working swimmers grow fins, floaters lose them. |
| Diet | a small glow in the gut, not the whole body's colour | The diet signal stays, but it no longer drives the reading of form. |
| Band pattern and hue | the neutral `mark` | Relatives look alike, so a viewer can follow a lineage without a label. |

If round 4 adds any physical quantity (tissue, composition, extent, a sense), it gets its own drawn feature on the same terms. A quantity with no visual feature can't be seen; a feature with no quantity behind it is decoration.

Overlapping bodies must not be fanned out to look tidy. Bodies take up no room, so pile-ups stay drawn as pile-ups.

## What the author still chooses

- **The mappings: which quantity drives which feature, and the scales.** These decide how a difference looks, not whether it exists. Check: render `clone` and `no-prey` tanks. If shapes split into groups there, the renderer is making the kinds, and the mapping is wrong.
- **The window length for the averages.** Too short and the shape flickers with each burst of swimming; too long and the shape lags behind the body's life. I'd pick about a quarter of a median life, fixed before any panel runs.

## What this could show

A viewer shown unlabelled frames sorts bodies by silhouette alone, and those groups match the lineages counted by inherited numbers.

The baseline is the same sort run on tanks where nothing varies: `clone`, and mutation-off copies of the founders, to account for growth stage alone. Score both against assigned groups; a sort that only beats chance doesn't count. The groups must be in the same shuffled order in both cases.

In Gape I expect this to show one split, slim against round, and it would largely come from the steering rule. That's why the renderer alone can't rescue a world with one way of living. It can only make an honest second or third way visible, and make visible that it's missing.
