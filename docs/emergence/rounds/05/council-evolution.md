# council-evolution · Claude Opus 5.5

# Bites and latching: a mouth that is too small gets a second use

**Diagnosis.** Each round so far has had one food axis: particles of one size, and bodies sorted by mouth width. One axis divides once, so it gave two forms. There is also a dead zone. A mouth narrower than half of a body's width can do nothing to that body. That empty region is where I would add a third way of living.

## Rule (one change to the fit rule, plus one gene)

- **Bite.** When a mouth touches a living body more than twice its own width, it takes a bite of oil: mouth³ ÷ *k*, sent to the eater exactly in integers. The bitten body survives unless the bite takes it below a quarter of its adult size. Then it dies by the existing rule.
- **Latch.** This is a new inherited integer, L, from 0 to 8, with founders at 0. After a bite, the biter stays latched with chance L/8 per tick. While latched it copies the host's position, pays no thrust, takes a bite every T ticks, and cannot sip particles or swallow anything.

This removes one supplied behaviour: "a body is food only whole". It keeps everything else from Veer: the senses, the weights, splitting, the single particle size and the fit rule.

## Trade-off that blocks a generalist

A latched body can't eat particles and is carried wherever its host goes, which is usually the hunters' layer near the surface. Bite hard and the host dies, so the biter falls off and must find a new host. Bite gently and it grows slowly. Its body must also stay narrower than half the host's gape, or the host can swallow it. This is the classic virulence trade-off, and nothing in the rule says which way it should resolve.

## What a viewer would see

Small bodies clinging to big ones and moving with them, while the hosts thin. Clinging is a relationship that is not "swallows", and it shows without overlays.

## Author's choices (four parts: bite, latch state, L, T)

- ***k* (bite size).** This decides whether biting is just predation in pieces, so I would run two values.
- **T (time between bites).** Secondary.
- **Range of L.** Not decisive.
- **Speed.** Latching costs O(1) per body and reuses the existing touch test.

## Claim, written first

At 500 or more generations, at least 8 of 12 tanks hold a class that takes at least half its matter from bites. In that class, at least half of the latch episodes end with the host still alive. Latched time is above the `shadow` arm's by a margin fixed beforehand.

## Forks and controls

- **`shadow`:** L is inherited but latching never happens, so bites stay incidental. I expect bite-feeding there to be a few percent, with no class reaching half.
- **`no-bite`:** this is Veer itself, with only the bite rule removed.
- **`scramble-L`:** each newborn's L is drawn from a random living body. This tests whether latching has to run down a line.
- **Check on the measure:** first, a tank with a planted L=8 strain, to show the measure detects host-sparing feeding.

## How I'd be shown wrong

- The `shadow` arm grows an equal bite-feeding class: biting alone is the cause, not latching.
- L stays at 0, or latch episodes kill their hosts more often than in `shadow`: what evolved is micropredation, and "swallows" just comes in pieces.
- The latchers are the existing small-mouthed lineage switching between sipping and biting: that is a generalist, not a third form.
- The class disappears by generation 500.

Any of these would be a negative result.
