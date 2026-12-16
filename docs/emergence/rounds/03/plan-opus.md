# plan-opus · Claude Opus 5.5

# Round 3 plan review: experimental scientist's seat

**Verdict:** the design is sound, and the death-in-place cull and survivor-line counting fix round 2's flaws. My main worry is that the type labels are fixed by the slip boundary, so several criteria can pass without anything having emerged.

## Revisions, in priority order

1. **Rule out mutation as the source of "two types".** The sipper/gulper line at adult gape 32 is a cut through a continuous trait, and mutation (1 in 16, one step) keeps pushing bodies across it. A single cloud of gape values sitting across 32 would meet "both present on three census days". Round 2 had an `idle` arm for this; round 3 does not.
   - Add a `no-prey` arm: bodies are never food, so gulpers exist only through mutation.
   - Require each type to stay above that arm's 95th percentile count.
   - Require a dip in the adult-gape histogram at the boundary (two humps, not one cloud).

2. **Drop `shuffle` as the inheritance test.** Taking a random living body's numbers copies whatever mix the tank already has, so it mixes up inheritance with recycling the current frequencies. Round 2 already admitted it "cannot say". The birth ledger can answer directly: require each type to breed true (for example, at least 90% of births come from same-type parents), compared with what mutation alone would give.

3. **Say what is supplied, and test something that isn't.** By definition a gulper cannot eat particles as an adult, so it is a predator that must eat bodies by rule.
   - A gulper recovering when its prey is plentiful, and a sipper recovering on particles that gulpers cannot touch, is close to textbook predator–prey by construction. Mutual recovery is therefore weak evidence.
   - Pre-register one response the rule does not state: sippers evolving a larger birth width than in `no-prey` (escaping by size), or more than two distinct gape classes. Today both are only "reported, with no bar".

4. **Compare rarity forks with random removal, not only the sham.** Culled bodies turn into scraps. Culled sippers feed only young gulpers, while culled gulpers feed every sipper, so the extra food is uneven. The random-removal fork matches the freed matter in each direction, so recovery should beat it.

5. **Derive the type line separately for each arm.** Under `slip-3` the particle boundary is 48, not 32. Under `no-slip` the label "gulper" has no meaning. State a boundary based on the rule (or the histogram gap) for each arm before running.

6. **Guard against an empty-tank equilibrium.** If gulpers eat sippers down and then starve, the tank goes back to sippers only. Persistence on census days can hide repeated crash and re-creation by mutation. Count how many times the gulper line is founded again (only survivor-descended gulpers should count toward persistence), and treat repeated re-founding as failure, not coexistence.

7. **Visual check.** A young gulper sips and so looks like a sipper. Add to the eyes check that adult gulpers and adult sippers can be told apart without the ring at the same tick.

## What is already right

- Diet is excluded as a finding.
- Removal is a death in place.
- Mutation stays on during forks.
- Recovery is counted only in descendants of the survivors.
- Failure conditions are checked first.
