# council-evolution · Claude Opus 5.5

## Proposal: Gut residence, where what one body leaves is food for another

**Rule.** Every loose item carries **oil** plus **bulk**, an inert matter that plants draw from the sediment along with oil. A swallowed item enters a gut whose capacity is set by the body's width. Each tick the gut takes oil out of its contents at a fixed integer rate, using stochastic rounding. One new inherited integer, **residence `r`**, sets how many ticks an item stays in. When it leaves, the bulk and any oil not yet taken out are shed as a **pellet**: an ordinary item that sinks and keeps its width. Two costs come with a long `r`. A body cannot swallow while its gut is full. And the mass in the gut adds to swimming cost, with the same integer drag the body's own oil already pays.

**Why one generalist should not win.** This is the gut-processing trade-off (Sibly; Penry and Jumars). Fresh particles are a race: each one is eaten within about an eighth of a day, so the winners are slim, fast bodies with a short `r` that skim the oil off and pass the rest. Pellets lie on the sand with no race for them, but they are dilute, so they only pay a heavy, slow body with a long `r`. Neither body can do the other's job: a long gut loses the race, and a short gut starves on pellets. Hunters, which eat oil-dense bodies, should settle at their own `r`. No rule names three levels. The number of rungs on that ladder, if any form, is something the tank decides.

**What an author still chooses** (one new substance, one new number):
- **The bulk-to-oil ratio of plant particles.** This choice decides the outcome: at zero bulk, pellets are worthless. I would pre-register it and run a second value.
- **The extraction rate.**
- **The gut-drag coefficient.**
- **How fast pellets sink.**

Pellets are not a named food. They are what bodies happen to leave.

**What a viewer sees.** Every item is drawn from its real oil-to-bulk ratio: bloom pale, pellets brown, and darker the more depleted they are. Each body's gut contents are drawn as a dark core. Slim, empty-bellied bodies race through mid-water. Pot-bellied, slow bodies sit on the sand among brown pellets. Red hunters stay above. For the first time a viewer could see what everything lives on.

**What it removes and keeps.** It removes the supplied single food quality and the rule that a wider diet costs nothing, which caused all three earlier offers to fail. It also returns the 450 ash-like specks of dead matter to the food web. It keeps the plants, gape, Veer's steering, and the rule that only light brings energy in.

**How it could be shown wrong** (12 unseen seeds per arm):
- **`gut`:** the full rule.
- **`inert`:** `r` is inherited but the gut always uses the founders' `r`. This is the "inherited and cannot act" arm, run as long as the world. It is also the neutral score: three or more modes appearing there means my measure is just picking up drift.
- **`nopellet`:** what leaves the gut goes straight to the sediment, counted. This removes the named cause.
- **Mutation off from day 400, and a handful test:** keep five members of a mode and return the rest of that mode's matter to the water through the instrument.

**The measure.** Count modes in the joint spread of `r`, gape and diet share (bloom, pellet, body) with a gap rule fixed in advance. Check it first on a tank with three planted `r` lines.

**I am wrong if:**
- `gut` shows no more modes than `inert`;
- `nopellet` keeps the same modes;
- a pellet-eating mode fails to last with mutation off or fails to come back from five bodies.

The gut is a fixed-length per-body queue, a few integer operations a tick, so it fits the speed budget.
