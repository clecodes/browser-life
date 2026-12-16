# plan-opus · Claude Opus 5.5

## Round 6 Bask: plan review

**What the plan would wrongly claim if it ran as written**

1. **"Lives on light alone."** About 90% of matter is in bodies, and a lit body can only convert spent matter within its reach. Light sets how fast a body grabs recycled exhaust. Matter is the scarce thing, not light. The honest name is "lives on recycled matter, caught at a rate set by light."
2. **"Arose" for two ways of living.** The founder (mouth 11) is already in the over-32 band. The only new thing is the narrow-mouthed light-livers, and rule 2 rewards narrowing directly. At day 300, the eaters are founder-type bodies that were carried over, not a way of living that arose.
3. **"Lost" as one verdict.** In spike seed 1 the wide line did not die; it narrowed its own mouth. "Eaters went extinct" and "eaters turned into light-catchers" are different results, and the outcome names merge them.

**What the rules already state**

- **Prediction 6, the film.** Oil floats, light is strongest at the top, spent matter is released where the body is, and shading is a no-op (`model.ts:386` adds shade after light is read). The round fails the "worth watching" test by construction, so it should not spend a panel finding that out.
- **The `free` half of the "kept" test.** In `free` a mouth costs no light (`model.ts:234`, `:568`), so nothing pays a body to leave the over-32 band. The spike confirms it: mouths stay at 10 to 12.
- **Much of `frozen`.** With mutation off, the eater line cannot narrow. `frozen` can then only show ecological extinction, so "kept only when nothing can change" partly restates the switch.

**Can each named outcome be decided from the measures?**

- **Lives on light alone, A film, invented vs carried over:** yes.
- **Kept / arose, not kept:** only roughly. Requiring ten eaters on every single day from 701 to 800 is brittle, because eating comes in bursts. Use a rolling 10-day share instead.
- **Evolution vs sorting:** this needs line fate. The data exists (each day-800 body's day-300 ancestor) but no outcome name uses it.

**Changes before the freeze, in priority order**

1. **Make shade work.** Apply shade before light is read; it is a one-line reorder. Crowded light-catchers would then pay a cost that rises with their numbers, which is the only route in this world to keeping both forms. Without it, the spike has already told you the answer: arose, not kept, as a film. Alternatively, drop rule 4 and say so.
2. **Split "not kept" using the ancestry ledger you already record.** Call it "eaters became light-catchers" if at least half of day-800 bodies descend from day-300 eaters, and "eaters died out" otherwise. Report `frozen` only as an ecological check.

**Light or the gut?** Light did remove the plants, but it swapped them for a contact rule and two tuned constants, and its picture is foretold. If change 1 is not made, stop here and run the gut. The spike already shows the likely panel result, and 32 tanks would mostly re-confirm it.
